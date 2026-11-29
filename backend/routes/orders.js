const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const Order = require('../models/Order');
const Product = require('../models/Product');
const User = require('../models/User');
const StoreSettings = require('../models/StoreSettings');
const { protect } = require('../middleware/auth');
const { paymentLimiter } = require('../middleware/security');
const validate = require('../middleware/validate');
const { calculateOrderTotals } = require('../utils/gstCalculator');
const {
  createRazorpayOrder,
  findRazorpayOrderByReceipt,
  verifyCapturedPayment,
  verifyWebhookSignature,
} = require('../utils/razorpay');
const { notifyOrderEvent } = require('../utils/notifications');
const { streamGstInvoicePdf } = require('../utils/pdfInvoice');
const { INDIAN_STATES_AND_UTS } = require('../utils/india');
const { getQuantityIncrement } = require('../utils/priceSlabs');
const { hashRequest, validateIdempotencyKey } = require('../utils/idempotency');
const WebhookEvent = require('../models/WebhookEvent');

const router = express.Router();

const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid product ID'),
        quantity: z.number().int().positive(),
      })
    )
    .min(1, 'Cart cannot be empty'),
  shippingAddress: z.object({
    businessName: z.string().min(2).max(150),
    contactName: z.string().min(2).max(100),
    phone: z.string().min(10).max(20),
    line1: z.string().min(4).max(250),
    landmark: z.string().max(120).optional().default(''),
    city: z.string().min(2).max(80),
    state: z.enum(INDIAN_STATES_AND_UTS),
    pincode: z.string().regex(/^[1-9][0-9]{5}$/, 'Invalid 6-digit Indian pincode'),
    gstin: z.string().max(15).optional().default(''),
  }),
  deliverySpeed: z.enum(['standard', 'express']).optional().default('standard'),
  poNumber: z.string().max(60).optional().default(''),
  deliveryInstructions: z.string().max(400).optional().default(''),
});

const previewSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().regex(/^[a-f\d]{24}$/i),
        quantity: z.number().int().positive(),
      })
    )
    .min(1),
  buyerState: z.enum(INDIAN_STATES_AND_UTS).optional().default('Maharashtra'),
  deliverySpeed: z.enum(['standard', 'express']).optional().default('standard'),
});

const verifyPaymentSchema = z.object({
  razorpayOrderId: z.string().min(4),
  razorpayPaymentId: z.string().min(4),
  razorpaySignature: z.string().min(4),
  method: z.string().max(40).optional().default('Razorpay'),
});

const reasonSchema = z.object({
  reason: z.string().min(5, 'Please provide a clear reason (min 5 chars)').max(500),
});

function formatExistingRazorpayOrder(orderId, amountInr) {
  return {
    id: orderId,
    amount: Math.round(Number(amountInr) * 100),
    currency: 'INR',
    mockMode: String(orderId).startsWith('order_mock_'),
    keyId: process.env.RAZORPAY_KEY_ID || '',
  };
}

async function startOrResumePayment({ orderId, buyerId, leg }) {
  const { order, outcome } = await Order.beginPaymentIntent({ orderId, buyerId, leg });
  const payment = leg === 'advance' ? order.advancePayment : order.balancePayment;
  if (outcome.kind === 'PAID') return { order, razorpay: null, alreadyPaid: true };
  if (outcome.kind === 'EXISTING') {
    return { order, razorpay: formatExistingRazorpayOrder(payment.razorpayOrderId, payment.amount) };
  }
  if (outcome.kind === 'IN_PROGRESS') return { order, processing: true };

  if (outcome.kind === 'RECONCILE') {
    let providerOrder;
    try {
      providerOrder = await findRazorpayOrderByReceipt(outcome.intent.receipt);
    } catch {
      return { order, processing: true, reconciliationRequired: true };
    }
    if (!providerOrder) return { order, processing: true, reconciliationRequired: true };
    await Order.attachPaymentProviderOrder({ orderId, leg, intentId: outcome.intent.id, providerOrder });
    return { order: await Order.findById(orderId), razorpay: formatExistingRazorpayOrder(providerOrder.id, payment.amount) };
  }

  let providerOrder;
  try {
    providerOrder = await createRazorpayOrder({
      amountInr: outcome.amount,
      receipt: outcome.intent.receipt,
      notes: {
        orderNumber: order.orderNumber,
        leg: leg === 'advance' ? 'ADVANCE_PERCENT' : 'BALANCE_PERCENT',
        buyerId: String(buyerId),
        paymentIntentId: outcome.intent.id,
      },
    });
  } catch (err) {
    await Order.markPaymentIntentUnknown({ orderId, leg, intentId: outcome.intent.id, error: err.message });
    return { order: await Order.findById(orderId), processing: true, reconciliationRequired: true };
  }
  try {
    await Order.attachPaymentProviderOrder({ orderId, leg, intentId: outcome.intent.id, providerOrder });
    return { order: await Order.findById(orderId), razorpay: providerOrder };
  } catch (err) {
    if (err.code === 'ORDER_STATE_CHANGED') throw err;
    await Order.markPaymentIntentUnknown({ orderId, leg, intentId: outcome.intent.id, error: err.message });
    return { order: await Order.findById(orderId), processing: true, reconciliationRequired: true };
  }
}

async function loadAndValidateLineItems(itemsInput, checkStock = true) {
  const quantities = new Map();
  for (const item of itemsInput) {
    quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
  }
  const ids = [...quantities.keys()];
  const products = await Product.find({ _id: { $in: ids }, isActive: true });
  const productMap = new Map(products.map((p) => [String(p._id), p]));

  const lineInputs = [];
  for (const [productId, quantity] of quantities) {
    const product = productMap.get(productId);
    if (!product) {
      const err = new Error('One or more products are unavailable.');
      err.statusCode = 400;
      throw err;
    }
    if (quantity < product.moq) {
      const err = new Error(
        `Minimum order quantity (MOQ) for ${product.name} is ${product.moq} ${product.unit}.`
      );
      err.statusCode = 400;
      throw err;
    }
    const quantityIncrement = getQuantityIncrement(product);
    if ((quantity - product.moq) % quantityIncrement !== 0) {
      const err = new Error(`Quantity for ${product.name} must increase in packs of ${quantityIncrement} ${product.unit} from its MOQ of ${product.moq}.`);
      err.statusCode = 400;
      throw err;
    }
    const availableStock = Number(product.stockQty) - Number(product.reservedQty || 0);
    if (checkStock && quantity > availableStock) {
      const err = new Error(
        `Insufficient stock for ${product.name}. Available: ${Math.max(0, availableStock)} ${product.unit}.`
      );
      err.statusCode = 400;
      throw err;
    }
    lineInputs.push({ product, quantity });
  }
  return lineInputs;
}

/**
 * POST /api/orders/preview
 * Live GST (CGST/SGST vs IGST) + slab price + configured payment split preview
 */
router.post('/preview', validate(previewSchema), async (req, res, next) => {
  try {
    const settings = await StoreSettings.getSettings();
    const lineInputs = await loadAndValidateLineItems(req.body.items, true);
    const summary = calculateOrderTotals(
      lineInputs,
      req.body.buyerState,
      req.body.deliverySpeed,
      settings
    );
    res.json({ summary, sellerState: settings.state });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/orders
 * Creates order & Razorpay advance payment order.
 * No coupons or promo codes supported.
 */
router.post('/', protect, paymentLimiter, validate(createOrderSchema), async (req, res, next) => {
  try {
    const idempotencyKey = req.get('Idempotency-Key');
    if (!validateIdempotencyKey(idempotencyKey)) {
      return res.status(400).json({ error: 'A valid Idempotency-Key header is required for checkout.' });
    }
    const requestHash = hashRequest(req.body);
    const settings = await StoreSettings.getSettings();
    // The row-locked reservation below is authoritative; checking available stock here
    // would reject a retry whose original order already reserved that stock.
    const lineInputs = await loadAndValidateLineItems(req.body.items, false);

    const calc = calculateOrderTotals(
      lineInputs,
      req.body.shippingAddress.state,
      req.body.deliverySpeed,
      settings
    );

    const claim = await Order.beginCheckoutRequest({ buyerId: req.user._id, key: idempotencyKey, requestHash });
    if (claim.status === 'COMPLETED') {
      const order = await Order.findById(claim.orderId);
      if (!order || String(order.buyer) !== String(req.user._id)) {
        return res.status(409).json({ error: 'The prior checkout result needs reconciliation.' });
      }
      return res.json({ order, razorpay: claim.responseData?.razorpay });
    }
    if (claim.status !== 'STARTED') {
      return res.status(409).json({ error: 'Checkout with this key is already being processed. Retry shortly with the same key.' });
    }

    const seq = `${Date.now().toString().slice(-5)}${crypto.randomInt(10, 99)}`;
    const year = new Date().getFullYear();
    const orderNumber = `BS-${year}-${seq}`;
    const invoiceNumber = `${settings.invoicePrefix || 'BS/26/'}${seq}`;

    try {
      const rzpOrder = await createRazorpayOrder({
        amountInr: calc.advanceAmount,
        receipt: `${orderNumber}-ADV`,
        notes: { orderNumber, leg: 'ADVANCE_PERCENT', buyerId: String(req.user._id) },
      });

      const order = await Order.createWithInventoryReservation({
      orderNumber,
      invoiceNumber,
      buyer: req.user._id,
      shippingAddress: req.body.shippingAddress,
      sellerSnapshot: {
        businessName: settings.businessName,
        gstin: settings.gstin,
        address: settings.address,
        state: settings.state,
        email: settings.supportEmail,
        phone: settings.supportPhone,
      },
      deliverySpeed: req.body.deliverySpeed,
      poNumber: req.body.poNumber,
      deliveryInstructions: req.body.deliveryInstructions,
      items: calc.items,
      gstType: calc.gstType,
      subtotal: calc.subtotal,
      totalCgst: calc.totalCgst,
      totalSgst: calc.totalSgst,
      totalIgst: calc.totalIgst,
      totalGst: calc.totalGst,
      deliveryFee: calc.deliveryFee,
      grandTotal: calc.grandTotal,
      advancePayment: {
        percent: calc.advancePercent,
        amount: calc.advanceAmount,
        status: 'PENDING',
        unlocked: true,
        razorpayOrderId: rzpOrder.id,
      },
      balancePayment: {
        percent: calc.balancePercent,
        amount: calc.balanceAmount,
        status: 'LOCKED',
        unlocked: false, // Unlocked by Admin after approving the order request
      },
      paymentStatus: 'UNPAID',
      status: 'AWAITING_ADVANCE',
      auditLog: [
        {
          action: 'ORDER_CREATED',
          actor: req.user.email,
          note: `Awaiting ${calc.advancePercent}% advance payment of ₹${calc.advanceAmount}`,
        },
      ],
      }, 20, {
        buyerId: req.user._id,
        key: idempotencyKey,
        requestHash,
        responseData: { razorpay: rzpOrder },
      });

      return res.status(201).json({ order, razorpay: rzpOrder });
    } catch (err) {
      await Order.failCheckoutRequest({ buyerId: req.user._id, key: idempotencyKey, requestHash });
      throw err;
    }
  } catch (err) {
    next(err);
  }
});

router.post('/:id/create-advance-payment', protect, paymentLimiter, async (req, res, next) => {
  try {
    const result = await startOrResumePayment({ orderId: req.params.id, buyerId: req.user._id, leg: 'advance' });
    if (result.alreadyPaid) return res.json({ order: result.order, alreadyPaid: true });
    if (result.processing) {
      return res.status(202).json({
        order: result.order,
        paymentProcessing: true,
        reconciliationRequired: Boolean(result.reconciliationRequired),
        message: 'The payment order is being reconciled. Refresh this order shortly before retrying.',
      });
    }
    return res.json({ order: result.order, razorpay: result.razorpay });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/orders/:id/verify-advance
 * Verifies the Razorpay advance and submits the order request to Admin.
 */
router.post(
  '/:id/verify-advance',
  protect,
  paymentLimiter,
  validate(verifyPaymentSchema),
  async (req, res, next) => {
    try {
      const order = await Order.findById(req.params.id);
      if (!order) return res.status(404).json({ error: 'Order not found.' });
      if (String(order.buyer) !== String(req.user._id)) {
        return res.status(403).json({ error: 'Forbidden.' });
      }
      if (order.advancePayment.status === 'PAID') {
        if (order.advancePayment.razorpayPaymentId !== req.body.razorpayPaymentId) {
          return res.status(409).json({ error: 'A different captured advance payment is already recorded; contact support for reconciliation.' });
        }
        return res.json({ order, message: 'Advance already verified.' });
      }
      if (order.advancePayment.razorpayOrderId !== req.body.razorpayOrderId) {
        return res.status(400).json({ error: 'Razorpay order ID mismatch.' });
      }

      const valid = await verifyCapturedPayment({
        ...req.body,
        expectedAmountInr: order.advancePayment.amount,
      });
      if (!valid) {
        return res.status(400).json({ error: 'Invalid payment signature.' });
      }

      const result = await Order.recordAdvancePayment({
        orderId: order._id,
        payment: req.body,
        actor: req.user.email,
      });
      if (!result.alreadyPaid) {
        if (!result.inventoryReview) notifyOrderEvent({ user: req.user, order: result.order, eventType: 'ADVANCE_PAID' });
      }
      res.status(result.inventoryReview ? 202 : 200).json({
        order: result.order,
        ...(result.inventoryReview ? { inventoryReview: true, message: 'Payment received. Inventory is unavailable; our team must reconcile this order.' } : {}),
        ...(result.alreadyPaid ? { message: 'Advance already verified.' } : {}),
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/orders/:id/create-balance-payment
 * Buyer initiates the balance payment (payable before or after delivery once Admin unlocks it).
 */
router.post('/:id/create-balance-payment', protect, paymentLimiter, async (req, res, next) => {
  try {
    const result = await startOrResumePayment({ orderId: req.params.id, buyerId: req.user._id, leg: 'balance' });
    if (result.alreadyPaid) return res.json({ order: result.order, alreadyPaid: true });
    if (result.processing) {
      return res.status(202).json({
        order: result.order,
        paymentProcessing: true,
        reconciliationRequired: Boolean(result.reconciliationRequired),
        message: 'The payment order is being reconciled. Refresh this order shortly before retrying.',
      });
    }
    return res.json({ order: result.order, razorpay: result.razorpay });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/orders/:id/verify-balance
 * Verifies Razorpay balance payment -> marks order PAID_IN_FULL.
 */
router.post(
  '/:id/verify-balance',
  protect,
  paymentLimiter,
  validate(verifyPaymentSchema),
  async (req, res, next) => {
    try {
      const order = await Order.findById(req.params.id);
      if (!order) return res.status(404).json({ error: 'Order not found.' });
      if (String(order.buyer) !== String(req.user._id)) {
        return res.status(403).json({ error: 'Forbidden.' });
      }
      if (!order.balancePayment.unlocked) {
        return res.status(400).json({ error: 'Balance payment is not unlocked yet.' });
      }
      if (order.balancePayment.status === 'PAID') {
        if (order.balancePayment.razorpayPaymentId !== req.body.razorpayPaymentId) {
          return res.status(409).json({ error: 'A different captured balance payment is already recorded; contact support for reconciliation.' });
        }
        return res.json({ order, message: 'Balance already verified.' });
      }
      if (order.balancePayment.razorpayOrderId !== req.body.razorpayOrderId) {
        return res.status(400).json({ error: 'Razorpay order ID mismatch.' });
      }

      const valid = await verifyCapturedPayment({
        ...req.body,
        expectedAmountInr: order.balancePayment.amount,
      });
      if (!valid) {
        return res.status(400).json({ error: 'Invalid payment signature.' });
      }

      const result = await Order.recordBalancePayment({
        orderId: order._id,
        payment: req.body,
        actor: req.user.email,
      });
      if (!result.alreadyPaid) {
        notifyOrderEvent({ user: req.user, order: result.order, eventType: 'BALANCE_PAID' });
      }
      res.json({ order: result.order, ...(result.alreadyPaid ? { message: 'Balance already verified.' } : {}) });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/orders/webhook/razorpay
 * Production webhook verification endpoint
 */
router.post('/webhook/razorpay', async (req, res, next) => {
  try {
    const sig = req.headers['x-razorpay-signature'];
    const rawBody = req.rawBody || JSON.stringify(req.body);
    if (!verifyWebhookSignature(rawBody, sig)) {
      return res.status(400).json({ error: 'Invalid webhook signature' });
    }

    const id = await WebhookEvent.enqueue(req.body, rawBody);
    WebhookEvent.processPending(10).catch((err) => console.error('[Webhook immediate processing] Failed:', err.message));
    return res.status(202).json({ status: 'PENDING', eventId: id });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/orders/my
 */
router.get('/my', protect, async (req, res, next) => {
  try {
    const orders = await Order.find({ buyer: req.user._id })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/orders/:id
 */
router.get('/:id', protect, async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id).populate('buyer', 'businessName ownerName email phone gstin');
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    if (String(order.buyer._id) !== String(req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to view this order.' });
    }
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/orders/:id/invoice-pdf
 * Streams downloadable B2B GST Tax Invoice PDF
 */
router.get('/:id/invoice-pdf', protect, async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id).lean();
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    if (String(order.buyer) !== String(req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to download this invoice.' });
    }
    return streamGstInvoicePdf(order, res);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/orders/:id/cancel
 * Buyer requests cancellation (allowed before delivery)
 */
router.post('/:id/cancel', protect, validate(reasonSchema), async (req, res, next) => {
  try {
    const { order } = await Order.requestCancel({
      orderId: req.params.id,
      buyerId: req.user._id,
      actor: req.user.email,
      reason: req.body.reason,
    });
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/orders/:id/return
 * Buyer requests return on delivered/completed order
 */
router.post('/:id/return', protect, validate(reasonSchema), async (req, res, next) => {
  try {
    const { order } = await Order.requestReturn({
      orderId: req.params.id,
      buyerId: req.user._id,
      actor: req.user.email,
      reason: req.body.reason,
    });
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
