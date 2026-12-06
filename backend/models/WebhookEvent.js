const crypto = require('crypto');
const { pool } = require('../config/db');
const Order = require('./Order');
const User = require('./User');
const { notifyOrderEvent, notifyAdminOrderEvent } = require('../utils/notifications');

function permanentError(message) {
  const err = new Error(message);
  err.permanent = true;
  return err;
}

function eventKey(event, rawBody) {
  return String(event?.id || crypto.createHash('sha256').update(rawBody).digest('hex'));
}

async function processWebhookEvent(payload) {
  const event = payload?.event;
  if (event === 'payment.captured') {
    const payment = payload?.payload?.payment?.entity;
    if (!payment?.id || !payment.order_id || payment.status !== 'captured' || payment.currency !== 'INR') throw permanentError('Invalid captured payment event.');
    const result = await Order.recordPaymentCaptured({ providerOrderId: payment.order_id, paymentId: payment.id, amountPaise: payment.amount, method: payment.method || 'Razorpay' });
    if (!result) throw new Error(`No order is associated with provider order ${payment.order_id}.`);
    if (!result.alreadyPaid) {
      const buyer = await User.findById(result.order.buyer);
      if (result.inventoryReview) {
        notifyAdminOrderEvent({ user: buyer, order: result.order, eventType: 'INVENTORY_REVIEW' }).catch(() => {});
      } else if (buyer) {
        notifyOrderEvent({ user: buyer, order: result.order, eventType: result.order.advancePayment?.razorpayOrderId === payment.order_id ? 'ADVANCE_PAID' : 'BALANCE_PAID' });
      }
    }
    return;
  }
  if (event === 'payment.failed') {
    const payment = payload?.payload?.payment?.entity;
    if (!payment?.order_id) throw permanentError('Invalid failed payment event.');
    const result = await Order.recordPaymentFailure({ providerOrderId: payment.order_id });
    if (!result) throw new Error(`No order is associated with provider order ${payment.order_id}.`);
    return;
  }
  if (event === 'refund.processed' || event === 'refund.failed') {
    const refund = payload?.payload?.refund?.entity;
    if (!refund?.id) throw permanentError('Invalid refund event.');
    const result = await Order.recordRefundWebhook({ refundId: refund.id, intentId: refund.notes?.refundIntentId, status: event === 'refund.processed' ? 'processed' : 'FAILED' });
    if (!result) throw new Error(`Refund ${refund.id} is not associated with a persisted refund intent yet.`);
  }
  // Unsupported valid event types remain durably recorded as IGNORED.
}

async function enqueue(payload, rawBody) {
  const id = eventKey(payload, rawBody);
  await pool.query(
    `INSERT INTO app_webhook_events (id, event_type, payload, status)
     VALUES ($1, $2, $3, 'PENDING') ON CONFLICT (id) DO NOTHING`,
    [id, String(payload?.event || 'unknown').slice(0, 100), payload]
  );
  return id;
}

async function processPending(limit = 20) {
  const client = await pool.connect();
  let claimed;
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `WITH picked AS (
         SELECT id FROM app_webhook_events
         WHERE ((status = 'PENDING' AND next_attempt_at <= NOW()) OR (status = 'PROCESSING' AND claimed_at < NOW() - INTERVAL '2 minutes'))
         ORDER BY received_at LIMIT $1 FOR UPDATE SKIP LOCKED
       )
       UPDATE app_webhook_events e SET status = 'PROCESSING', claimed_at = NOW(), attempts = attempts + 1
       FROM picked WHERE e.id = picked.id RETURNING e.id, e.payload, e.event_type`, [limit]
    );
    claimed = result.rows;
    await client.query('COMMIT');
  } catch (err) { await client.query('ROLLBACK'); throw err; }
  finally { client.release(); }

  for (const row of claimed) {
    try {
      await processWebhookEvent(row.payload);
      const ignored = !['payment.captured', 'payment.failed', 'refund.processed', 'refund.failed'].includes(row.event_type);
      await pool.query(`UPDATE app_webhook_events SET status = $2, processed_at = NOW(), claimed_at = NULL, last_error = '' WHERE id = $1`, [row.id, ignored ? 'IGNORED' : 'PROCESSED']);
    } catch (err) {
      await pool.query(
        `UPDATE app_webhook_events SET status = $3, processed_at = CASE WHEN $3 = 'FAILED' THEN NOW() ELSE NULL END,
         claimed_at = NULL, last_error = $2,
         next_attempt_at = NOW() + LEAST(3600, POWER(2, LEAST(attempts, 10))::int) * INTERVAL '1 second' WHERE id = $1`,
        [row.id, String(err.message || err).slice(0, 1000), err.permanent ? 'FAILED' : 'PENDING']
      );
    }
  }
  return claimed.length;
}

module.exports = { enqueue, processPending };
