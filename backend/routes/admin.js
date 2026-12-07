const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const Order = require('../models/Order');
const Product = require('../models/Product');
const User = require('../models/User');
const StoreSettings = require('../models/StoreSettings');
const LegalPage = require('../models/LegalPage');
const { protect, requireAdmin } = require('../middleware/auth');
const { paymentLimiter } = require('../middleware/security');
const validate = require('../middleware/validate');
const { createRazorpayRefund, findRazorpayRefundByIntent } = require('../utils/razorpay');
const { notifyOrderEvent } = require('../utils/notifications');
const { INDIAN_STATES_AND_UTS } = require('../utils/india');
const { inspectPriceSlabs } = require('../utils/priceSlabs');
const { calculateDashboardMetrics } = require('../utils/dashboardMetrics');
const { pool } = require('../config/db');

const router = express.Router();

// All admin routes require authenticated admin role
router.use(protect, requireAdmin);

router.get('/webhook-events/unresolved', async (_req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, event_type AS "eventType", status, attempts, last_error AS "lastError", received_at AS "receivedAt", next_attempt_at AS "nextAttemptAt"
       FROM app_webhook_events WHERE status IN ('PENDING', 'PROCESSING', 'FAILED') ORDER BY received_at LIMIT 100`
    );
    res.json({ events: rows });
  } catch (err) { next(err); }
});

router.get('/refunds/unresolved', async (_req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, data FROM app_orders WHERE EXISTS (
         SELECT 1 FROM jsonb_array_elements(COALESCE(data->'refunds', '[]'::jsonb)) r
         WHERE upper(COALESCE(r->>'status', '')) IN ('SUBMITTING', 'UNKNOWN', 'PROCESSING', 'PENDING')
       ) ORDER BY updated_at DESC LIMIT 100`
    );
    res.json({ refunds: rows.map(({ id, data }) => ({ orderId: id, orderNumber: data.orderNumber, status: data.refund?.status, refunds: (data.refunds || []).filter((r) => ['SUBMITTING', 'UNKNOWN', 'PROCESSING', 'PENDING'].includes(String(r.status).toUpperCase())).map(({ intentId, paymentLeg, amount, status, razorpayRefundId, error, updatedAt }) => ({ intentId, paymentLeg, amount, status, razorpayRefundId, error, updatedAt })) })) });
  } catch (err) { next(err); }
});

router.post('/refunds/reconcile', paymentLimiter, async (_req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, data FROM app_orders WHERE EXISTS (
         SELECT 1 FROM jsonb_array_elements(COALESCE(data->'refunds', '[]'::jsonb)) r
         WHERE upper(COALESCE(r->>'status', '')) IN ('SUBMITTING', 'UNKNOWN', 'PROCESSING', 'PENDING')
       ) ORDER BY updated_at LIMIT 50`
    );
    let reconciled = 0;
    for (const { id, data } of rows) {
      for (const refund of (data.refunds || []).filter((entry) => ['UNKNOWN', 'SUBMITTING', 'PROCESSING', 'PENDING'].includes(String(entry.status).toUpperCase()))) {
        try {
          const providerRefund = await findRazorpayRefundByIntent(refund.paymentId, refund.intentId);
          if (providerRefund) {
            await Order.updateRefundIntent({ intentId: refund.intentId, providerRefund });
            reconciled += 1;
          }
        } catch {
          // Leave unresolved intents locked; the response is surfaced in the unresolved list.
          console.warn(`[Refund reconciliation] ${id}/${refund.intentId} failed.`);
        }
      }
    }
    res.json({ reconciled });
  } catch (err) { next(err); }
});

const productSchema = z.object({
  sku: z.string().min(2).max(40),
  name: z.string().min(2).max(180),
  slug: z.string().min(2).max(180).optional(),
  category: z.enum([
    'Rice & Grains',
    'Pulses & Dal',
    'Edible Oils & Ghee',
    'Spices & Masala',
    'Sugar & Salt',
    'Flour & Besan',
  ]),
  description: z.string().max(2000).optional().default(''),
  unit: z.enum(['kg', 'litre']).default('kg'),
  packSize: z.string().min(2).max(80),
  moq: z.number().int().min(1).refine(Number.isSafeInteger, 'MOQ must be a safe whole number.'),
  basePrice: z.number().positive(),
  priceSlabs: z
    .array(
      z.object({
        minQty: z.number().int().min(1).refine(Number.isSafeInteger, 'Slab quantity must be a safe whole number.'),
        maxQty: z.number().int().min(1).refine(Number.isSafeInteger, 'Slab quantity must be a safe whole number.').nullable().optional(),
        price: z.number().positive(),
      })
    )
    .min(1),
  hsnCode: z.string().min(4).max(12),
  gstRate: z.number().min(0).max(28),
  stockQty: z.number().int().min(0).refine(Number.isSafeInteger, 'Stock must be a safe whole number.'),
  images: z.array(z.union([
    z.string().min(1).max(2048),
    z.object({ url: z.string().min(1).max(2048).optional(), src: z.string().min(1).max(2048).optional(), alt: z.string().max(300).optional() })
      .passthrough()
      .refine((image) => Boolean(image.url || image.src), 'Each product image needs a URL or source.'),
  ])).max(10).optional(),
  imageUrl: z.string().max(2048).optional(),
  image: z.string().max(2048).optional(),
  isFeatured: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
}).superRefine((product, ctx) => {
  for (const message of inspectPriceSlabs(product.priceSlabs, product.moq)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['priceSlabs'], message });
  }
});

const settingsSchema = z.object({
  businessName: z.string().min(2).max(150),
  founderName: z.string().min(2).max(100).optional().default('Vivek Bhardwaj'),
  gstin: z
    .string()
    .max(15)
    .optional()
    .default('')
    .refine(
      (v) => !v || /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/i.test(v),
      'Invalid 15-character Indian GSTIN format'
    ),
  address: z.string().min(5).max(300),
  state: z.enum(INDIAN_STATES_AND_UTS),
  supportEmail: z.string().email(),
  infoEmail: z.string().email().optional().default('info@bulksetu.in'),
  supportPhone: z.string().min(8).max(25),
  advancePercent: z.number().min(5).max(100),
  freeDeliveryThreshold: z.number().min(0),
  standardDeliveryFee: z.number().min(0),
  expressDeliveryFee: z.number().min(0),
  invoicePrefix: z.string().min(2).max(20),
  storefrontCopy: z
    .object({
      announcementText: z.string().max(240).optional().default(''),
      heroBadge: z.string().max(80).optional().default(''),
      heroTitle: z.string().max(180).optional().default(''),
      heroSubtitle: z.string().max(400).optional().default(''),
      footerAbout: z.string().max(400).optional().default(''),
    })
    .optional(),
});

const approveUnlockSchema = z.object({
  adminNotes: z.string().max(400).optional().default(''),
});

const orderStatusSchema = z.object({
  status: z.enum(['CONFIRMED', 'DELIVERED', 'COMPLETED']),
  adminNotes: z.string().max(400).optional().default(''),
});

const decisionSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  adminNote: z.string().max(400).optional().default(''),
});

const legalPageSchema = z.object({
  title: z.string().min(3).max(160),
  content: z.string().min(20).max(50000),
  lastUpdated: z.string().min(4).max(40).optional(),
});

const refundRequestSchema = z.object({
  amount: z.number().positive().finite().optional(),
  note: z.string().max(250).optional(),
});

/**
 * GET /api/admin/dashboard
 * Overview KPIs for Admin Dashboard
 */
router.get('/dashboard', async (_req, res, next) => {
  try {
    const [orders, productCount, buyers] = await Promise.all([
      Order.find().lean(),
      Product.countDocuments(),
      User.find({ role: 'buyer' }).select('role isActive').lean(),
    ]);
    const kpis = calculateDashboardMetrics(orders, productCount, buyers);

    res.json({
      kpis,
      metricDefinitions: {
        totalGmv: 'Gross value of orders with a paid advance that are not in a final excluded state; pending cancellation/return review remains included until approved.',
        totalOrders: 'All application orders, including unpaid and expired orders.',
        paidGmvOrders: 'Count of orders included in totalGmv.',
        totalCollected: 'Captured payment legs less refunds confirmed as processed.',
        activeBuyers: 'Buyer accounts with isActive=true.',
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/admin/orders
 */
router.get('/orders', async (req, res, next) => {
  try {
    const filter = { status: { $ne: 'AWAITING_ADVANCE' } };
    if (req.query.status && req.query.status !== 'ALL') {
      filter.status = req.query.status;
    }
    const orders = await Order.find(filter)
      .populate('buyer', 'businessName ownerName email phone gstin')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/admin/orders/:id/approve-unlock
 * Core workflow: Admin approves the advance-paid order request and unlocks the balance payment.
 * so the buyer can pay before or after delivery.
 */
router.post('/orders/:id/approve-unlock', validate(approveUnlockSchema), async (req, res, next) => {
  try {
    const { order } = await Order.approveAndUnlock({
      orderId: req.params.id,
      actor: req.user.email,
      adminNotes: req.body.adminNotes,
    });
    const buyer = await User.findById(order.buyer);
    notifyOrderEvent({ user: buyer, order, eventType: 'BALANCE_UNLOCKED' });
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/admin/orders/:id/status
 * Admin updates order fulfillment status (CONFIRMED, DELIVERED, COMPLETED)
 */
router.patch('/orders/:id/status', validate(orderStatusSchema), async (req, res, next) => {
  try {
    const { status, adminNotes } = req.body;
    const { order } = await Order.transitionStatus({
      orderId: req.params.id,
      status,
      adminNotes,
      actor: req.user.email,
    });
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/admin/orders/:id/cancel-decision
 */
router.post('/orders/:id/cancel-decision', validate(decisionSchema), async (req, res, next) => {
  try {
    const { decision, adminNote = '' } = req.body;
    const order = await Order.resolveCancelRequest({
      orderId: req.params.id,
      decision,
      actor: req.user.email,
      adminNote,
    });
    const buyer = order.buyer ? await User.findById(order.buyer) : null;

    notifyOrderEvent({
      user: buyer,
      order,
      eventType: 'CANCEL_UPDATED',
      extraNote: adminNote,
    });
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/admin/orders/:id/return-decision
 */
router.post('/orders/:id/return-decision', validate(decisionSchema), async (req, res, next) => {
  try {
    const { decision, adminNote = '' } = req.body;
    const order = await Order.resolveReturnRequest({
      orderId: req.params.id,
      decision,
      actor: req.user.email,
      adminNote,
    });
    const buyer = order.buyer ? await User.findById(order.buyer) : null;

    notifyOrderEvent({
      user: buyer,
      order,
      eventType: 'RETURN_UPDATED',
      extraNote: adminNote,
    });
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/admin/orders/:id/refund
 * Processes Razorpay refund for cancelled/returned order
 */
router.post('/orders/:id/refund', paymentLimiter, validate(refundRequestSchema), async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id).populate('buyer');
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    const reserved = await Order.reserveRefund({ orderId: order._id, amount: req.body.amount, note: req.body.note, actor: req.user.email });
    for (const intent of reserved.outcome.plan) {
      try {
        const rzpRefund = await createRazorpayRefund({
          paymentId: intent.paymentId, amountInr: intent.amount,
          notes: { orderNumber: order.orderNumber, paymentLeg: intent.paymentLeg, reason: req.body.note || 'Admin refund', refundIntentId: intent.intentId },
        });
        await Order.updateRefundIntent({ intentId: intent.intentId, providerRefund: rzpRefund });
      } catch (providerError) {
        // A timeout is ambiguous; keep the intent locked for reconciliation instead of resubmitting.
        const definiteClientRejection = Number(providerError.statusCode) >= 400 && Number(providerError.statusCode) < 500;
        await Order.updateRefundIntent({ intentId: intent.intentId, status: definiteClientRejection ? 'FAILED' : 'UNKNOWN', error: providerError.message });
        throw providerError;
      }
    }
    const updated = await Order.findById(req.params.id).populate('buyer');
    notifyOrderEvent({ user: updated.buyer, order: updated, eventType: 'REFUND_PROCESSED', extraNote: req.body.note || 'Refund submitted to Razorpay.' });
    return res.json({ order: updated });
  } catch (err) {
    next(err);
  }
});

/**
 * Product Image Upload (stored in PostgreSQL app_media so uploads work across all deployments)
 */
const mediaUploadSchema = z.object({
  dataBase64: z.string().min(16).max(3800000),
});

function detectImageMimeType(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png';
  }
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
    bytes.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

router.post('/media', validate(mediaUploadSchema), async (req, res, next) => {
  try {
    const raw = req.body.dataBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
    const buffer = Buffer.from(raw, 'base64');
    if (!buffer.length || buffer.length > 2 * 1024 * 1024) {
      return res.status(400).json({ error: 'Image must be non-empty and at most 2 MB.' });
    }
    const mimeType = detectImageMimeType(buffer);
    if (!mimeType) {
      return res.status(400).json({ error: 'Unsupported image format. Upload a JPEG, PNG, or WebP file.' });
    }
    const id = crypto.randomBytes(12).toString('hex');
    await pool.query(
      'INSERT INTO app_media (id, mime_type, data, created_by) VALUES ($1, $2, $3, $4)',
      [id, mimeType, buffer, req.user.email]
    );
    return res.status(201).json({ url: `/api/products/media/${id}`, mimeType });
  } catch (err) {
    next(err);
  }
});

/**
 * Product Catalog CRUD — Everything editable from Admin Dashboard
 */
router.get('/products', async (_req, res, next) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 }).lean();
    res.json({
      products: products.map(({ supplierName: _sn, supplierLocation: _sl, supplierState: _ss, supplierType: _st, verifiedSupplier: _vs, ...rest }) => ({
        ...rest,
        fulfilledBy: 'BulkSetu Private Limited',
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/products', validate(productSchema), async (req, res, next) => {
  try {
    const slug =
      req.body.slug ||
      req.body.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
    const product = await Product.create({
      ...req.body,
      slug,
      fulfilledBy: 'BulkSetu Private Limited',
      dispatchOrigin: 'Kasna, Greater Noida, Uttar Pradesh',
    });
    res.status(201).json({ product });
  } catch (err) {
    next(err);
  }
});

router.put('/products/:id', validate(productSchema), async (req, res, next) => {
  try {
    const product = await Product.updateCatalogItem(req.params.id, {
      ...req.body,
      fulfilledBy: 'BulkSetu Private Limited',
      dispatchOrigin: 'Kasna, Greater Noida, Uttar Pradesh',
    });
    res.json({ product });
  } catch (err) {
    next(err);
  }
});

router.delete('/products/:id', async (req, res, next) => {
  try {
    const product = await Product.updateCatalogItem(req.params.id, { isActive: false });
    res.json({ message: 'Product archived from the storefront.' });
  } catch (err) {
    next(err);
  }
});

/**
 * Store & GST Settings Editor
 */
router.get('/settings', async (_req, res, next) => {
  try {
    const settings = await StoreSettings.getSettings();
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

router.put('/settings', validate(settingsSchema), async (req, res, next) => {
  try {
    const settings = await StoreSettings.findOneAndUpdate(
      { singletonKey: 'GLOBAL_SETTINGS' },
      { ...req.body, companyProfileVersion: 1 },
      { new: true, upsert: true, runValidators: true }
    );
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

/**
 * Legal Pages Editor (PostgreSQL)
 */
router.get('/legal', async (_req, res, next) => {
  try {
    const pages = await LegalPage.getAllPages();
    res.json({ pages });
  } catch (err) {
    next(err);
  }
});

router.put('/legal/:slug', validate(legalPageSchema), async (req, res, next) => {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    if (!LegalPage.VALID_SLUGS.includes(slug)) {
      return res.status(404).json({ error: 'Unknown legal page slug.' });
    }
    await LegalPage.ensureDefaults();
    const page = await LegalPage.findOneAndUpdate(
      { slug },
      {
        $set: {
          title: req.body.title,
          content: req.body.content,
          lastUpdated: req.body.lastUpdated || new Date().toISOString().slice(0, 10),
          updatedBy: req.user.email,
        },
      },
      { new: true }
    );
    return res.json({ page });
  } catch (err) {
    next(err);
  }
});

/**
 * Buyers Directory
 */
router.get('/users', async (_req, res, next) => {
  try {
    const users = await User.find({ role: 'buyer' }).select('-password').sort({ createdAt: -1 }).lean();
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

router.patch('/users/:id/activation', validate(z.object({ isActive: z.boolean() })), async (req, res, next) => {
  try {
    const user = await User.setActivation(req.params.id, req.body.isActive);
    if (!user) {
      return res.status(404).json({ error: 'Buyer not found.' });
    }
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
