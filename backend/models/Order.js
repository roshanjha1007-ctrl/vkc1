const { createModel } = require('./store');
const { pool } = require('../config/db');
const crypto = require('crypto');
const { getOrderQuantityError } = require('../utils/quantityValidation');

const Order = createModel('Order', 'app_orders');

Order.beginCheckoutRequest = async ({ buyerId, key, requestHash, retentionHours = 24 }) => {
  const result = await pool.query(
    `INSERT INTO app_checkout_requests
       (buyer_id, idempotency_key, request_hash, status, expires_at)
     VALUES ($1, $2, $3, 'PROCESSING', NOW() + ($4::text || ' hours')::interval)
     ON CONFLICT (buyer_id, idempotency_key) DO NOTHING
     RETURNING status`,
    [String(buyerId), key, requestHash, retentionHours]
  );
  if (result.rowCount) return { status: 'STARTED' };

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query(
      'SELECT * FROM app_checkout_requests WHERE buyer_id = $1 AND idempotency_key = $2 FOR UPDATE',
      [String(buyerId), key]
    );
    if (!existing.rowCount) {
      await client.query('ROLLBACK');
      return Order.beginCheckoutRequest({ buyerId, key, requestHash, retentionHours });
    }
    const row = existing.rows[0];
    if (new Date(row.expires_at).getTime() <= Date.now()) {
      await client.query(
        `UPDATE app_checkout_requests SET request_hash = $3, status = 'PROCESSING', order_id = NULL,
           response_data = NULL, updated_at = NOW(), expires_at = NOW() + ($4::text || ' hours')::interval
         WHERE buyer_id = $1 AND idempotency_key = $2`,
        [String(buyerId), key, requestHash, retentionHours]
      );
      await client.query('COMMIT');
      return { status: 'STARTED' };
    }
    if (row.request_hash !== requestHash) {
      const err = new Error('Idempotency-Key was already used with a different checkout payload.');
      err.statusCode = 409;
      throw err;
    }
    if (row.status === 'PROCESSING' && new Date(row.updated_at).getTime() < Date.now() - 5 * 60 * 1000) {
      await client.query("UPDATE app_checkout_requests SET status = 'PROCESSING', updated_at = NOW() WHERE buyer_id = $1 AND idempotency_key = $2", [String(buyerId), key]);
      await client.query('COMMIT');
      return { status: 'STARTED' };
    }
    if (row.status === 'FAILED') {
      await client.query("UPDATE app_checkout_requests SET status = 'PROCESSING', updated_at = NOW() WHERE buyer_id = $1 AND idempotency_key = $2", [String(buyerId), key]);
      await client.query('COMMIT');
      return { status: 'STARTED' };
    }
    await client.query('COMMIT');
    return { status: row.status, orderId: row.order_id, responseData: row.response_data };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

Order.failCheckoutRequest = async ({ buyerId, key, requestHash }) => {
  await pool.query(
    `UPDATE app_checkout_requests SET status = 'FAILED', updated_at = NOW()
     WHERE buyer_id = $1 AND idempotency_key = $2 AND request_hash = $3 AND status = 'PROCESSING'`,
    [String(buyerId), key, requestHash]
  );
};

Order.expireCheckoutRequests = async (batchSize = 500) => {
  const result = await pool.query(
    `WITH expired AS (
       SELECT buyer_id, idempotency_key FROM app_checkout_requests
       WHERE expires_at <= NOW() ORDER BY expires_at LIMIT $1 FOR UPDATE SKIP LOCKED
     )
     DELETE FROM app_checkout_requests c USING expired e
     WHERE c.buyer_id = e.buyer_id AND c.idempotency_key = e.idempotency_key`, [batchSize]
  );
  return result.rowCount;
};

Order.createWithInventoryReservation = async (input, reservationMinutes = 20, checkout = null) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const quantities = new Map();
    for (const item of input.items || []) {
      quantities.set(String(item.product), (quantities.get(String(item.product)) || 0) + Number(item.quantity));
    }
    const productIds = [...quantities.keys()].sort();
    const result = await client.query(
      'SELECT id, data FROM app_products WHERE id = ANY($1::varchar[]) ORDER BY id FOR UPDATE',
      [productIds]
    );
    const products = new Map(result.rows.map((row) => [row.id, row.data]));
    for (const [productId, quantity] of quantities) {
      const product = products.get(productId);
      const available = product ? Number(product.stockQty) - Number(product.reservedQty || 0) : 0;
      if (!product || !product.isActive) {
        const err = new Error(`Insufficient available stock for product ${productId}.`);
        err.statusCode = 409;
        throw err;
      }
      const quantityError = getOrderQuantityError(product, quantity, available);
      if (quantityError) {
        const err = new Error(quantityError.message);
        err.statusCode = quantityError.statusCode === 400 ? 409 : quantityError.statusCode;
        throw err;
      }
    }
    for (const [productId, quantity] of quantities) {
      const product = products.get(productId);
      product.reservedQty = Number(product.reservedQty || 0) + quantity;
      product.updatedAt = new Date().toISOString();
      await client.query(
        'UPDATE app_products SET data = $1, updated_at = $2 WHERE id = $3',
        [product, product.updatedAt, productId]
      );
    }

    input.inventoryReserved = true;
    input.reservationExpiresAt = new Date(Date.now() + reservationMinutes * 60 * 1000).toISOString();
    const order = await Order.create(input, client);
    if (checkout) {
      const completed = await client.query(
        `UPDATE app_checkout_requests SET status = 'COMPLETED', order_id = $3, response_data = $4,
           updated_at = NOW()
         WHERE buyer_id = $1 AND idempotency_key = $2 AND request_hash = $5 AND status = 'PROCESSING'`,
        [String(checkout.buyerId), checkout.key, String(order._id), checkout.responseData, checkout.requestHash]
      );
      if (completed.rowCount !== 1) throw new Error('Checkout idempotency claim was lost before order commit.');
    }
    await client.query('COMMIT');
    return order;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

// A database-side claim prevents two application instances from refunding one order at once.
Order.claimRefund = async (orderId) => {
  const result = await pool.query(
    `UPDATE app_orders
       SET data = jsonb_set(data, '{refund,status}', '"PROCESSING"'::jsonb, true),
           updated_at = NOW()
     WHERE id = $1
       AND data->>'status' IN ('CANCELLED', 'RETURNED', 'INVENTORY_REVIEW')
       AND COALESCE(data #>> '{refund,status}', 'NONE') NOT IN ('PROCESSING', 'PROCESSED')
     RETURNING id`,
    [String(orderId)]
  );
  return result.rowCount === 1;
};

Order.reserveRefund = async ({ orderId, amount, note, actor }) => Order.mutateLocked(orderId, (order) => {
  if (!['CANCELLED', 'RETURNED', 'INVENTORY_REVIEW'].includes(order.status)) {
    const err = new Error('Refunds are only allowed for cancelled, returned, or inventory-review orders.'); err.statusCode = 409; throw err;
  }
  const refunds = Array.isArray(order.refunds) ? order.refunds : [];
  if (Number(order.refund?.amount || 0) > 0 && refunds.length === 0) {
    const err = new Error('This order has a legacy refund record; reconcile it before issuing another refund.'); err.statusCode = 409; throw err;
  }
  if (refunds.some((r) => ['SUBMITTING', 'UNKNOWN', 'PROCESSING', 'PENDING'].includes(String(r.status).toUpperCase()))) {
    const err = new Error('A refund is already processing or needs reconciliation.'); err.statusCode = 409; throw err;
  }
  const legs = [
    { name: 'balance', payment: order.balancePayment }, { name: 'advance', payment: order.advancePayment },
  ].filter(({ payment }) => payment?.status === 'PAID' && payment.razorpayPaymentId).map(({ name, payment }) => {
    const refunded = refunds.filter((r) => r.paymentId === payment.razorpayPaymentId && !['FAILED'].includes(String(r.status).toUpperCase())).reduce((sum, r) => sum + Number(r.amount || 0), 0);
    return { name, paymentId: payment.razorpayPaymentId, remaining: Math.max(0, Number(payment.amount) - refunded) };
  }).filter((leg) => leg.remaining > 0);
  const maximum = legs.reduce((sum, leg) => sum + leg.remaining, 0);
  const refundAmount = amount === undefined ? maximum : Number(amount);
  if (!Number.isFinite(refundAmount) || refundAmount < 1 || refundAmount > maximum) {
    const err = new Error(`Refund amount must be between ₹1 and collected amount ₹${maximum}.`); err.statusCode = 400; throw err;
  }
  const intentId = crypto.randomUUID();
  const plan = []; let left = refundAmount;
  for (const leg of legs) {
    if (left <= 0) break;
    const part = Math.min(left, leg.remaining);
    const refund = { intentId: `${intentId}-${plan.length}`, paymentLeg: leg.name, paymentId: leg.paymentId, amount: part, status: 'SUBMITTING', note: String(note || 'Admin refund').slice(0, 250), createdAt: new Date().toISOString() };
    refunds.push(refund); plan.push(refund); left = Math.round((left - part) * 100) / 100;
  }
  order.refunds = refunds;
  order.refund = { ...(order.refund || {}), status: 'PROCESSING', requestedAmount: refundAmount };
  order.auditLog ||= [];
  order.auditLog.push({ action: 'REFUND_REQUESTED', actor, note: `Refund intent ${intentId} for ₹${refundAmount}.`, at: new Date().toISOString() });
  return { plan, intentId, amount: refundAmount };
});

Order.updateRefundIntent = async ({ intentId, providerRefund, status, error }) => {
  const found = await pool.query(`SELECT id FROM app_orders WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(data->'refunds','[]'::jsonb)) r WHERE r->>'intentId' = $1) LIMIT 1`, [intentId]);
  if (!found.rowCount) return null;
  return Order.mutateLocked(found.rows[0].id, (order) => {
    const refund = (order.refunds || []).find((r) => r.intentId === intentId);
    if (!refund) return;
    if (providerRefund?.id) refund.razorpayRefundId = providerRefund.id;
    refund.status = status || String(providerRefund?.status || 'pending').toUpperCase();
    if (error) refund.error = String(error).slice(0, 300);
    refund.updatedAt = new Date().toISOString();
    const active = order.refunds.some((r) => ['SUBMITTING', 'UNKNOWN', 'PROCESSING', 'PENDING'].includes(String(r.status).toUpperCase()));
    const done = order.refunds.filter((r) => !['FAILED'].includes(String(r.status).toUpperCase())).reduce((sum, r) => sum + Number(r.amount || 0), 0);
    const collected = (order.advancePayment?.status === 'PAID' ? Number(order.advancePayment.amount || 0) : 0) + (order.balancePayment?.status === 'PAID' ? Number(order.balancePayment.amount || 0) : 0);
    order.refund.status = active ? 'PROCESSING' : done >= collected ? 'PROCESSED' : done ? 'PARTIAL' : 'FAILED';
    order.refund.amount = done;
    order.paymentStatus = active ? 'REFUND_PENDING' : done >= collected ? 'REFUNDED' : done ? 'PARTIALLY_REFUNDED' : order.paymentStatus;
  });
};

Order.recordAdvancePayment = async ({ orderId, payment, actor }) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const orderResult = await client.query(
      'SELECT data FROM app_orders WHERE id = $1 FOR UPDATE',
      [String(orderId)]
    );
    if (!orderResult.rowCount) {
      const err = new Error('Order not found.');
      err.statusCode = 404;
      throw err;
    }
    const order = orderResult.rows[0].data;
    if (order.advancePayment?.status === 'PAID') {
      if (order.advancePayment.razorpayPaymentId !== payment.razorpayPaymentId) {
        const err = new Error('A different captured payment is already recorded for this advance; manual refund reconciliation is required.');
        err.statusCode = 409;
        throw err;
      }
      await client.query('COMMIT');
      return { order, alreadyPaid: true };
    }
    if (!['AWAITING_ADVANCE', 'EXPIRED'].includes(order.status) || order.advancePayment?.status !== 'PENDING' ||
        order.advancePayment?.razorpayOrderId !== payment.razorpayOrderId) {
      const err = new Error('Order is no longer awaiting this advance payment.');
      err.statusCode = 409;
      throw err;
    }

    const quantities = new Map();
    for (const item of order.items || []) {
      quantities.set(String(item.product), (quantities.get(String(item.product)) || 0) + Number(item.quantity));
    }
    const productIds = [...quantities.keys()];
    const productResult = await client.query(
      'SELECT id, data FROM app_products WHERE id = ANY($1::varchar[]) ORDER BY id FOR UPDATE',
      [productIds]
    );
    const productById = new Map(productResult.rows.map((row) => [row.id, row.data]));
    let inventoryAvailable = true;
    for (const [productId, quantity] of quantities) {
      const product = productById.get(productId);
      if (!product || (!order.inventoryReserved && !product.isActive)) {
        inventoryAvailable = false;
        break;
      }
      if (order.inventoryReserved) {
        if (Number(product.reservedQty || 0) < quantity || Number(product.stockQty) < quantity) {
          inventoryAvailable = false;
          break;
        }
      } else if (Number(product.stockQty) - Number(product.reservedQty || 0) < quantity) {
        inventoryAvailable = false;
        break;
      }
    }
    for (const [productId, quantity] of inventoryAvailable ? quantities : []) {
      const product = productById.get(productId);
      product.stockQty = Number(product.stockQty) - quantity;
      product.reservedQty = Math.max(0, Number(product.reservedQty || 0) - (order.inventoryReserved ? quantity : 0));
      product.soldCount = Number(product.soldCount || 0) + quantity;
      product.updatedAt = new Date().toISOString();
      await client.query(
        'UPDATE app_products SET data = $1, updated_at = $2 WHERE id = $3',
        [product, product.updatedAt, productId]
      );
    }

    const now = new Date().toISOString();
    order.advancePayment.status = 'PAID';
    order.advancePayment.razorpayPaymentId = payment.razorpayPaymentId;
    order.advancePayment.razorpaySignature = payment.razorpaySignature;
    order.advancePayment.method = payment.method;
    order.advancePayment.paidAt = now;
    const noBalanceDue = Number(order.balancePayment?.amount || 0) === 0;
    if (noBalanceDue) {
      order.balancePayment.status = 'PAID';
      order.balancePayment.method = 'INCLUDED_IN_ADVANCE';
      order.balancePayment.paidAt = now;
      order.balancePayment.unlocked = true;
      order.balancePayment.unlockedAt = now;
    }
    order.paymentStatus = noBalanceDue ? 'PAID_IN_FULL' : 'ADVANCE_PAID';
    order.inventoryReserved = false;
    order.inventoryDeducted = inventoryAvailable;
    order.reservationExpiresAt = null;
    order.status = inventoryAvailable ? 'PENDING_ADMIN_APPROVAL' : 'INVENTORY_REVIEW';
    order.auditLog ||= [];
    order.auditLog.push({
      action: 'ADVANCE_PAID',
      actor,
      note: inventoryAvailable
        ? `${order.advancePayment.percent ?? (order.grandTotal > 0 ? Math.round(order.advancePayment.amount / order.grandTotal * 100) : 30)}% advance (₹${order.advancePayment.amount}) verified. Request sent to Admin.`
        : `Advance payment verified, but inventory is unavailable; manual reconciliation is required.`,
      at: now,
    });
    order.updatedAt = now;
    await client.query(
      'UPDATE app_orders SET data = $1, updated_at = $2 WHERE id = $3',
      [order, now, String(orderId)]
    );
    await client.query('COMMIT');
    return { order, alreadyPaid: false, inventoryReview: !inventoryAvailable };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

Order.expireUnpaidInventoryReservations = async (batchSize = 25) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `SELECT id, data FROM app_orders
       WHERE data->>'status' = 'AWAITING_ADVANCE'
         AND data->>'inventoryReserved' = 'true'
         AND (data->>'reservationExpiresAt')::timestamptz <= NOW()
       ORDER BY created_at
       LIMIT $1
       FOR UPDATE SKIP LOCKED`,
      [batchSize]
    );
    for (const row of result.rows) {
      const order = row.data;
      const quantities = new Map();
      for (const item of order.items || []) {
        quantities.set(String(item.product), (quantities.get(String(item.product)) || 0) + Number(item.quantity));
      }
      for (const [productId, quantity] of [...quantities.entries()].sort(([a], [b]) => a.localeCompare(b))) {
        const productResult = await client.query('SELECT data FROM app_products WHERE id = $1 FOR UPDATE', [productId]);
        if (!productResult.rowCount) continue;
        const product = productResult.rows[0].data;
        product.reservedQty = Math.max(0, Number(product.reservedQty || 0) - quantity);
        product.updatedAt = new Date().toISOString();
        await client.query(
          'UPDATE app_products SET data = $1, updated_at = $2 WHERE id = $3',
          [product, product.updatedAt, productId]
        );
      }
      const now = new Date().toISOString();
      order.status = 'EXPIRED';
      order.inventoryReserved = false;
      order.reservationExpiresAt = null;
      order.updatedAt = now;
      order.auditLog ||= [];
      order.auditLog.push({ action: 'UNPAID_RESERVATION_EXPIRED', actor: 'system', note: 'Unpaid inventory reservation expired.', at: now });
      await client.query('UPDATE app_orders SET data = $1, updated_at = $2 WHERE id = $3', [order, now, row.id]);
    }
    await client.query('COMMIT');
    return result.rowCount;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

Order.recordBalancePayment = async ({ orderId, payment, actor }) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      'SELECT data FROM app_orders WHERE id = $1 FOR UPDATE',
      [String(orderId)]
    );
    if (!result.rowCount) {
      const err = new Error('Order not found.');
      err.statusCode = 404;
      throw err;
    }
    const order = result.rows[0].data;
    if (order.balancePayment?.status === 'PAID') {
      if (order.balancePayment.razorpayPaymentId !== payment.razorpayPaymentId) {
        const err = new Error('A different captured payment is already recorded for this balance; manual refund reconciliation is required.');
        err.statusCode = 409;
        throw err;
      }
      await client.query('COMMIT');
      return { order, alreadyPaid: true };
    }
    if (!order.balancePayment?.unlocked || order.balancePayment?.status !== 'PENDING' ||
        order.balancePayment?.razorpayOrderId !== payment.razorpayOrderId ||
        ['AWAITING_ADVANCE', 'PENDING_ADMIN_APPROVAL', 'EXPIRED'].includes(order.status)) {
      const err = new Error('Order is no longer eligible for this balance payment.');
      err.statusCode = 409;
      throw err;
    }
    const now = new Date().toISOString();
    order.balancePayment.status = 'PAID';
    order.balancePayment.razorpayPaymentId = payment.razorpayPaymentId;
    order.balancePayment.razorpaySignature = payment.razorpaySignature;
    order.balancePayment.method = payment.method;
    order.balancePayment.paidAt = now;
    const refunds = Array.isArray(order.refunds) ? order.refunds : [];
    const processedRefunds = refunds
      .filter((refund) => ['processed', 'success'].includes(String(refund.status).toLowerCase()))
      .reduce((sum, refund) => sum + Number(refund.amount || 0), 0);
    const legacyProcessedRefund = refunds.length === 0 && String(order.refund?.status || '').toUpperCase() === 'PROCESSED'
      ? Number(order.refund.amount || 0)
      : 0;
    const activeRefund = refunds.some((refund) => ['SUBMITTING', 'UNKNOWN', 'PROCESSING', 'PENDING'].includes(String(refund.status).toUpperCase()));
    const capturedTotal = (order.advancePayment?.status === 'PAID' ? Number(order.advancePayment.amount || 0) : 0) + Number(order.balancePayment.amount || 0);
    const refundedTotal = processedRefunds + legacyProcessedRefund;
    order.paymentStatus = activeRefund ? 'REFUND_PENDING' : refundedTotal >= capturedTotal ? 'REFUNDED' : refundedTotal > 0 ? 'PARTIALLY_REFUNDED' : 'PAID_IN_FULL';
    if (order.status === 'DELIVERED') order.status = 'COMPLETED';
    order.auditLog ||= [];
    order.auditLog.push({
      action: 'BALANCE_PAID',
      actor,
      note: `Balance payment (₹${order.balancePayment.amount}) verified${['CANCEL_REQUESTED', 'CANCELLED', 'RETURN_REQUESTED', 'RETURNED', 'INVENTORY_REVIEW'].includes(order.status) ? ' while order requires cancellation, return, or inventory reconciliation.' : '. Order Paid in Full.'}`,
      at: now,
    });
    order.updatedAt = now;
    await client.query(
      'UPDATE app_orders SET data = $1, updated_at = $2 WHERE id = $3',
      [order, now, String(orderId)]
    );
    await client.query('COMMIT');
    return { order, alreadyPaid: false };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

Order.recordRefundWebhook = async ({ refundId, intentId, status }) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const lookup = await client.query(
      `SELECT id, data FROM app_orders
       WHERE EXISTS (
         SELECT 1 FROM jsonb_array_elements(COALESCE(data->'refunds', '[]'::jsonb)) AS refunds(item)
         WHERE item->>'razorpayRefundId' = $1 OR ($2::text IS NOT NULL AND item->>'intentId' = $2)
       ) FOR UPDATE`,
      [refundId, intentId || null]
    );
    if (!lookup.rowCount) {
      await client.query('COMMIT');
      return null;
    }
    const order = lookup.rows[0].data;
    const refund = (order.refunds || []).find((entry) => entry.razorpayRefundId === refundId || (intentId && entry.intentId === intentId));
    if (!refund || refund.status === status) {
      await client.query('COMMIT');
      return order;
    }
    refund.status = status;
    refund.razorpayRefundId = refundId;
    refund.updatedAt = new Date().toISOString();
    const collected =
      (order.advancePayment?.status === 'PAID' ? Number(order.advancePayment.amount) : 0) +
      (order.balancePayment?.status === 'PAID' ? Number(order.balancePayment.amount) : 0);
    const refunded = order.refunds
      .filter((entry) => String(entry.status).toLowerCase() !== 'failed')
      .reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
    const pending = order.refunds.some((entry) => !['processed', 'success', 'failed'].includes(String(entry.status).toLowerCase()));
    const fullyRefunded = refunded >= collected;
    order.refund ||= { status: 'NONE', amount: 0 };
    order.refund.status = pending ? 'PENDING' : fullyRefunded ? 'PROCESSED' : refunded ? 'PARTIAL' : 'FAILED';
    order.refund.amount = refunded;
    order.paymentStatus = pending ? 'REFUND_PENDING' : fullyRefunded ? 'REFUNDED' : refunded ? 'PARTIALLY_REFUNDED' : order.paymentStatus;
    order.auditLog ||= [];
    order.auditLog.push({
      action: `REFUND_${status.toUpperCase()}`,
      actor: 'razorpay-webhook',
      note: `Razorpay refund ${refundId} status updated to ${status}.`,
      at: refund.updatedAt,
    });
    order.updatedAt = refund.updatedAt;
    await client.query(
      'UPDATE app_orders SET data = $1, updated_at = $2 WHERE id = $3',
      [order, order.updatedAt, lookup.rows[0].id]
    );
    await client.query('COMMIT');
    return order;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

async function resolveInventoryRequest({ orderId, requestType, decision, actor, adminNote }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query('SELECT id, data FROM app_orders WHERE id = $1 FOR UPDATE', [String(orderId)]);
    if (!result.rowCount) {
      const err = new Error('Order not found.');
      err.statusCode = 404;
      throw err;
    }
    const order = result.rows[0].data;
    const field = requestType === 'cancel' ? 'cancelRequest' : 'returnRequest';
    const expectedStatus = requestType === 'cancel' ? 'CANCEL_REQUESTED' : 'RETURN_REQUESTED';
    if (order.status !== expectedStatus || order[field]?.status !== 'PENDING') {
      const err = new Error(`There is no pending ${requestType} request for this order.`);
      err.statusCode = 409;
      throw err;
    }
    const now = new Date().toISOString();
    order[field].status = decision;
    order[field].resolvedAt = now;
    order[field].adminNote = adminNote;

    const approved = decision === 'APPROVED';
    const previousStatus = order[field].previousStatus;
    order.status = approved
      ? requestType === 'cancel' ? 'CANCELLED' : 'RETURNED'
      : previousStatus || (requestType === 'cancel'
        ? order.balancePayment?.unlocked ? 'CONFIRMED' : 'PENDING_ADMIN_APPROVAL'
        : order.paymentStatus === 'PAID_IN_FULL' ? 'COMPLETED' : 'DELIVERED');

    const legacyDeducted = order.inventoryDeducted === undefined &&
      order.advancePayment?.status === 'PAID' && previousStatus !== 'INVENTORY_REVIEW';
    const shouldRestore = approved && (order.inventoryDeducted === true || legacyDeducted);
    if (shouldRestore) {
      const quantities = new Map();
      for (const item of order.items || []) {
        quantities.set(String(item.product), (quantities.get(String(item.product)) || 0) + Number(item.quantity));
      }
      const ids = [...quantities.keys()].sort();
      const products = await client.query(
        'SELECT id, data FROM app_products WHERE id = ANY($1::varchar[]) ORDER BY id FOR UPDATE',
        [ids]
      );
      const productById = new Map(products.rows.map((row) => [row.id, row.data]));
      for (const [productId, quantity] of quantities) {
        const product = productById.get(productId);
        if (!product) continue;
        product.stockQty = Number(product.stockQty || 0) + quantity;
        product.soldCount = Math.max(0, Number(product.soldCount || 0) - quantity);
        product.updatedAt = now;
        await client.query('UPDATE app_products SET data = $1, updated_at = $2 WHERE id = $3', [product, now, productId]);
      }
    }
    if (approved) {
      order.inventoryDeducted = false;
      order.inventoryReserved = false;
      order.reservationExpiresAt = null;
    }
    order.auditLog ||= [];
    order.auditLog.push({
      action: `${requestType.toUpperCase()}_${decision}`,
      actor,
      note: adminNote || `${requestType} ${decision}`,
      at: now,
    });
    order.updatedAt = now;
    await client.query('UPDATE app_orders SET data = $1, updated_at = $2 WHERE id = $3', [order, now, result.rows[0].id]);
    await client.query('COMMIT');
    return order;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

Order.resolveCancelRequest = (args) => resolveInventoryRequest({ ...args, requestType: 'cancel' });
Order.resolveReturnRequest = (args) => resolveInventoryRequest({ ...args, requestType: 'return' });

Order.mutateLocked = async (orderId, mutate) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query('SELECT id, data FROM app_orders WHERE id = $1 FOR UPDATE', [String(orderId)]);
    if (!result.rowCount) {
      const err = new Error('Order not found.');
      err.statusCode = 404;
      throw err;
    }
    const order = result.rows[0].data;
    const outcome = await mutate(order, client);
    const now = new Date().toISOString();
    order.updatedAt = now;
    await client.query('UPDATE app_orders SET data = $1, updated_at = $2 WHERE id = $3', [order, now, result.rows[0].id]);
    await client.query('COMMIT');
    return { order, outcome };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

Order.approveAndUnlock = (args) => Order.mutateLocked(args.orderId, (order) => {
  if (order.status !== 'PENDING_ADMIN_APPROVAL' || order.advancePayment?.status !== 'PAID') {
    const err = new Error('Only orders with a paid advance awaiting admin approval can be approved.');
    err.statusCode = 409;
    throw err;
  }
  order.status = 'CONFIRMED';
  order.balancePayment.unlocked = true;
  order.balancePayment.unlockedAt = new Date().toISOString();
  if (order.balancePayment.status === 'LOCKED') order.balancePayment.status = 'PENDING';
  if (args.adminNotes) order.adminNotes = args.adminNotes;
  order.auditLog ||= [];
  order.auditLog.push({
    action: 'ADMIN_APPROVED_UNLOCKED_90',
    actor: args.actor,
    note: 'Order approved by Admin; balance payment unlocked.',
    at: new Date().toISOString(),
  });
});

Order.transitionStatus = (args) => Order.mutateLocked(args.orderId, (order) => {
  const allowed =
    (args.status === 'CONFIRMED' && order.status === 'PENDING_ADMIN_APPROVAL' && order.advancePayment?.status === 'PAID') ||
    (args.status === 'DELIVERED' && order.status === 'CONFIRMED' && order.advancePayment?.status === 'PAID') ||
    (args.status === 'COMPLETED' && order.status === 'DELIVERED' && order.paymentStatus === 'PAID_IN_FULL');
  if (!allowed) {
    const err = new Error(`Cannot move order from ${order.status} to ${args.status}.`);
    err.statusCode = 409;
    throw err;
  }
  order.status = args.status;
  if (args.adminNotes !== undefined) order.adminNotes = args.adminNotes;
  if (args.status === 'DELIVERED' && !order.balancePayment.unlocked) {
    order.balancePayment.unlocked = true;
    order.balancePayment.unlockedAt = new Date().toISOString();
    if (order.balancePayment.status === 'LOCKED') order.balancePayment.status = 'PENDING';
  }
  order.auditLog ||= [];
  order.auditLog.push({ action: `STATUS_${args.status}`, actor: args.actor, note: args.adminNotes || `Order marked ${args.status}`, at: new Date().toISOString() });
});

Order.requestCancel = (args) => Order.mutateLocked(args.orderId, (order) => {
  if (String(order.buyer) !== String(args.buyerId)) {
    const err = new Error('Forbidden.');
    err.statusCode = 403;
    throw err;
  }
  if (!['PENDING_ADMIN_APPROVAL', 'CONFIRMED', 'INVENTORY_REVIEW'].includes(order.status)) {
    const err = new Error('Orders can only be cancelled before delivery. Use Return Request for delivered orders.');
    err.statusCode = 409;
    throw err;
  }
  const previousStatus = order.status;
  order.status = 'CANCEL_REQUESTED';
  order.cancelRequest = { reason: args.reason, requestedAt: new Date().toISOString(), status: 'PENDING', previousStatus };
  order.auditLog ||= [];
  order.auditLog.push({ action: 'CANCEL_REQUESTED', actor: args.actor, note: args.reason, at: new Date().toISOString() });
});

Order.requestReturn = (args) => Order.mutateLocked(args.orderId, (order) => {
  if (String(order.buyer) !== String(args.buyerId)) {
    const err = new Error('Forbidden.');
    err.statusCode = 403;
    throw err;
  }
  if (!['DELIVERED', 'COMPLETED'].includes(order.status)) {
    const err = new Error('Returns can only be requested on delivered or completed orders.');
    err.statusCode = 409;
    throw err;
  }
  const previousStatus = order.status;
  order.status = 'RETURN_REQUESTED';
  order.returnRequest = { reason: args.reason, requestedAt: new Date().toISOString(), status: 'PENDING', previousStatus };
  order.auditLog ||= [];
  order.auditLog.push({ action: 'RETURN_REQUESTED', actor: args.actor, note: args.reason, at: new Date().toISOString() });
});

Order.beginPaymentIntent = async ({ orderId, buyerId, leg }) => Order.mutateLocked(orderId, (order) => {
  if (String(order.buyer) !== String(buyerId)) {
    const err = new Error('Forbidden.');
    err.statusCode = 403;
    throw err;
  }
  const payment = leg === 'advance' ? order.advancePayment : order.balancePayment;
  if (!payment) {
    const err = new Error('Payment leg not found.');
    err.statusCode = 400;
    throw err;
  }
  if (payment.status === 'PAID') return { kind: 'PAID', payment };

  if (leg === 'balance' && Number(payment.amount) === 0) {
    if (order.advancePayment?.status !== 'PAID') {
      const err = new Error('A zero-value balance cannot be paid before the advance is verified.'); err.statusCode = 409; throw err;
    }
    payment.status = 'PAID';
    payment.method = 'INCLUDED_IN_ADVANCE';
    payment.paidAt ||= new Date().toISOString();
    payment.unlocked = true;
    order.paymentStatus = 'PAID_IN_FULL';
    return { kind: 'PAID', payment };
  }

  // Preserve associations written by an earlier release: retry a known Razorpay
  // order rather than replacing its ID and orphaning a late capture webhook.
  if (payment.status === 'FAILED' && payment.razorpayOrderId) {
    payment.status = 'PENDING';
    if (payment.initiation) payment.initiation.status = 'PENDING';
    return { kind: 'EXISTING', payment };
  }

  if (leg === 'advance') {
    const expiresAt = new Date(order.reservationExpiresAt || 0).getTime();
    if (order.status !== 'AWAITING_ADVANCE' || !order.inventoryReserved || expiresAt <= Date.now()) {
      const err = new Error('This unpaid order has expired or is no longer eligible for advance payment.');
      err.statusCode = 409;
      throw err;
    }
  } else {
    if (!payment.unlocked || ['CANCELLED', 'RETURNED', 'CANCEL_REQUESTED', 'RETURN_REQUESTED', 'INVENTORY_REVIEW'].includes(order.status)) {
      const err = new Error('This order is not eligible for balance payment.');
      err.statusCode = 409;
      throw err;
    }
  }

  if (payment.status === 'PENDING' && payment.razorpayOrderId) return { kind: 'EXISTING', payment };
  const current = payment.initiation;
  if (current?.status === 'CREATING' && Date.now() - new Date(current.createdAt).getTime() < 30_000) return { kind: 'IN_PROGRESS', intent: current };
  if (current?.status === 'CREATING') current.status = 'UNKNOWN';
  if (current?.status === 'UNKNOWN') return { kind: 'RECONCILE', intent: current };

  const intentId = crypto.randomUUID();
  const receipt = `${String(order.orderNumber).slice(0, 22)}-${leg === 'advance' ? 'ADV' : 'BAL'}-${intentId.slice(0, 8)}`;
  payment.initiation = { id: intentId, receipt, status: 'CREATING', createdAt: new Date().toISOString() };
  payment.razorpayOrderId = undefined;
  payment.status = 'CREATING';
  return { kind: 'STARTED', intent: payment.initiation, amount: payment.amount };
});

Order.attachPaymentProviderOrder = ({ orderId, leg, intentId, providerOrder }) => Order.mutateLocked(orderId, (order) => {
  const payment = leg === 'advance' ? order.advancePayment : order.balancePayment;
  const expectedPaise = Math.round(Number(payment?.amount) * 100);
  if (!providerOrder?.id || providerOrder.currency !== 'INR' || Number(providerOrder.amount) !== expectedPaise ||
      providerOrder.receipt !== payment?.initiation?.receipt) {
    const err = new Error('Provider payment order does not match the persisted payment intent amount, currency, or receipt.');
    err.statusCode = 409;
    throw err;
  }
  if (payment?.initiation?.id !== intentId || !['CREATING', 'UNKNOWN'].includes(payment?.initiation?.status)) {
    const err = new Error('Payment intent changed before the provider order could be attached.');
    err.statusCode = 409;
    throw err;
  }
  const validState = leg === 'advance'
    ? order.status === 'AWAITING_ADVANCE' && order.inventoryReserved && new Date(order.reservationExpiresAt || 0).getTime() > Date.now()
    : payment.unlocked && !['AWAITING_ADVANCE', 'PENDING_ADMIN_APPROVAL', 'EXPIRED', 'CANCEL_REQUESTED', 'CANCELLED', 'RETURN_REQUESTED', 'RETURNED', 'INVENTORY_REVIEW'].includes(order.status);
  if (!validState) {
    const err = new Error('Order state changed while the provider order was being created.');
    err.statusCode = 409;
    err.code = 'ORDER_STATE_CHANGED';
    throw err;
  }
  payment.razorpayOrderId = providerOrder.id;
  payment.status = 'PENDING';
  payment.initiation.status = 'PENDING';
  payment.initiation.providerOrderId = providerOrder.id;
  payment.initiation.updatedAt = new Date().toISOString();
  return { kind: 'ATTACHED' };
});

Order.markPaymentIntentUnknown = ({ orderId, leg, intentId, error }) => Order.mutateLocked(orderId, (order) => {
  const payment = leg === 'advance' ? order.advancePayment : order.balancePayment;
  if (payment?.initiation?.id === intentId && payment.initiation.status === 'CREATING') {
    payment.initiation.status = 'UNKNOWN';
    payment.initiation.lastError = String(error || 'Provider response was ambiguous.').slice(0, 300);
    payment.initiation.updatedAt = new Date().toISOString();
    payment.status = 'UNKNOWN';
  }
});

Order.recordPaymentFailure = async ({ providerOrderId }) => {
  const result = await pool.query("SELECT id FROM app_orders WHERE data #>> '{advancePayment,razorpayOrderId}' = $1 OR data #>> '{balancePayment,razorpayOrderId}' = $1", [providerOrderId]);
  if (!result.rowCount) return null;
  return Order.mutateLocked(result.rows[0].id, (order) => {
    for (const payment of [order.advancePayment, order.balancePayment]) {
      if (payment?.razorpayOrderId === providerOrderId && payment.status !== 'PAID') {
        // Keep the provider order reusable: a failed attempt does not prove that a
        // later retry or out-of-order captured event cannot succeed for this order.
        payment.lastFailureAt = new Date().toISOString();
      }
    }
  });
};

Order.recordPaymentCaptured = async ({ providerOrderId, paymentId, amountPaise, method = 'Razorpay' }) => {
  const lookup = await pool.query(
    `SELECT id, data FROM app_orders
     WHERE data #>> '{advancePayment,razorpayOrderId}' = $1
        OR data #>> '{balancePayment,razorpayOrderId}' = $1 LIMIT 1`, [providerOrderId]
  );
  if (!lookup.rowCount) return null;
  const order = lookup.rows[0].data;
  const isAdvance = order.advancePayment?.razorpayOrderId === providerOrderId;
  const payment = isAdvance ? order.advancePayment : order.balancePayment;
  if (Number(amountPaise) !== Math.round(Number(payment.amount) * 100)) {
    const err = new Error('Captured payment amount does not match the order.'); err.statusCode = 409; throw err;
  }
  return isAdvance
    ? Order.recordAdvancePayment({ orderId: lookup.rows[0].id, payment: { razorpayOrderId: providerOrderId, razorpayPaymentId: paymentId, razorpaySignature: '', method }, actor: 'razorpay-webhook' })
    : Order.recordBalancePayment({ orderId: lookup.rows[0].id, payment: { razorpayOrderId: providerOrderId, razorpayPaymentId: paymentId, razorpaySignature: '', method }, actor: 'razorpay-webhook' });
};

module.exports = Order;
