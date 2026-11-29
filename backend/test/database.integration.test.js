const test = require('node:test');
const assert = require('node:assert/strict');

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
let pool;
let adminPool;
let Order;
let User;
let WebhookEvent;
let StoreSettings;
let connectDB;
let testSchema;

if (testDatabaseUrl) {
  const parsed = new URL(testDatabaseUrl);
  const host = parsed.hostname.toLowerCase();
  const isLoopback = host === 'localhost' || host === '::1' || host === '[::1]' || /^127(?:\.\d{1,3}){3}$/.test(host);
  if (!isLoopback || !/(?:^|[_-])test(?:[_-]|$)/i.test(decodeURIComponent(parsed.pathname.slice(1)))) {
    throw new Error('Refusing integration tests: use a disposable PostgreSQL database on loopback with a test-marked database name.');
  }
  if (process.env.TEST_DATABASE_DISPOSABLE !== 'true') {
    throw new Error('Refusing integration tests: set TEST_DATABASE_DISPOSABLE=true only after confirming this local database is disposable.');
  }
  const fs = require('fs');
  const path = require('path');
  const dotenv = require('dotenv');
  const backendEnvPath = path.join(__dirname, '..', '.env');
  const backendEnv = fs.existsSync(backendEnvPath) ? dotenv.parse(fs.readFileSync(backendEnvPath)) : {};
  const configuredAppUrl = process.env.DATABASE_URL || backendEnv.DATABASE_URL;
  if (configuredAppUrl) {
    const appUrl = new URL(configuredAppUrl);
    const sameDatabase = appUrl.hostname === parsed.hostname &&
      (appUrl.port || '5432') === (parsed.port || '5432') &&
      decodeURIComponent(appUrl.pathname) === decodeURIComponent(parsed.pathname);
    if (sameDatabase) throw new Error('Refusing integration tests: TEST_DATABASE_URL resolves to the application DATABASE_URL database.');
  }
  const { Pool } = require('pg');
  adminPool = new Pool({ connectionString: testDatabaseUrl, max: 1, connectionTimeoutMillis: 3000 });
  testSchema = `bulksetu_it_${require('crypto').randomBytes(8).toString('hex')}`;
  const isolatedUrl = new URL(testDatabaseUrl);
  isolatedUrl.searchParams.set('options', `-c search_path=${testSchema}`);
  process.env.DATABASE_URL = isolatedUrl.toString();
  ({ pool } = require('../config/db'));
  ({ connectDB } = require('../config/db'));
  Order = require('../models/Order');
  User = require('../models/User');
  WebhookEvent = require('../models/WebhookEvent');
  StoreSettings = require('../models/StoreSettings');
}

const integration = (name, fn) => test(name, { skip: !testDatabaseUrl && 'Set TEST_DATABASE_URL to a loopback disposable database, plus TEST_DATABASE_DISPOSABLE=true.' }, fn);

test.before(async () => {
  if (!pool) return;
  await adminPool.query(`CREATE SCHEMA "${testSchema}"`);
  await connectDB();
});

integration('additive database setup creates idempotency and webhook tables and indexes', async () => {
  const result = await pool.query(`
    SELECT tablename, indexname FROM pg_indexes
    WHERE schemaname = current_schema()
      AND tablename IN ('app_checkout_requests', 'app_webhook_events')
  `);
  const indexes = new Set(result.rows.map((row) => `${row.tablename}:${row.indexname}`));
  assert.ok(indexes.has('app_checkout_requests:app_checkout_requests_pkey'));
  assert.ok(indexes.has('app_checkout_requests:app_checkout_requests_expiry_idx'));
  assert.ok(indexes.has('app_webhook_events:app_webhook_events_pkey'));
  assert.ok(indexes.has('app_webhook_events:app_webhook_events_retry_idx'));
});

integration('store settings upgrade old default splits to 30/70 and preserve explicit custom splits', async () => {
  await StoreSettings.create({ singletonKey: 'GLOBAL_SETTINGS', advancePercent: 10, paymentSplitVersion: 1 });
  const settings = await StoreSettings.getSettings();
  assert.equal(settings.advancePercent, 30);
  assert.equal(settings.paymentSplitVersion, 3);

  await StoreSettings.findOneAndUpdate(
    { singletonKey: 'GLOBAL_SETTINGS' },
    { $set: { advancePercent: 40, paymentSplitVersion: 2 } },
    { new: true }
  );
  const fromLastDefault = await StoreSettings.getSettings();
  assert.equal(fromLastDefault.advancePercent, 30);
  assert.equal(fromLastDefault.paymentSplitVersion, 3);

  await StoreSettings.findOneAndUpdate(
    { singletonKey: 'GLOBAL_SETTINGS' },
    { $set: { advancePercent: 25, paymentSplitVersion: 2 } },
    { new: true }
  );
  const custom = await StoreSettings.getSettings();
  assert.equal(custom.advancePercent, 25);
  assert.equal(custom.paymentSplitVersion, 3);
});

integration('database row locks serialize payment-intent initiation and preserve unrelated order fields', async () => {
  const id = require('crypto').randomBytes(12).toString('hex');
  const buyer = require('crypto').randomBytes(12).toString('hex');
  const now = new Date();
  const data = {
    _id: id, buyer, orderNumber: `TEST-${id}`, status: 'CONFIRMED', adminNotes: 'keep me',
    balancePayment: { amount: 900, status: 'PENDING', unlocked: true },
    advancePayment: { amount: 100, status: 'PAID', razorpayPaymentId: `pay_${id}` },
  };
  await pool.query('INSERT INTO app_orders (id,data,created_at,updated_at) VALUES ($1,$2,$3,$3)', [id, data, now]);
  const results = await Promise.all([
    Order.beginPaymentIntent({ orderId: id, buyerId: buyer, leg: 'balance' }),
    Order.beginPaymentIntent({ orderId: id, buyerId: buyer, leg: 'balance' }),
  ]);
  assert.deepEqual(results.map((result) => result.outcome.kind).sort(), ['IN_PROGRESS', 'STARTED']);
  await Promise.all([
    Order.mutateLocked(id, (order) => { order.adminNotes = 'updated by admin'; }),
    Order.mutateLocked(id, (order) => { order.auditLog = [{ action: 'concurrent update' }]; }),
  ]);
  const current = (await pool.query('SELECT data FROM app_orders WHERE id=$1', [id])).rows[0].data;
  assert.equal(current.adminNotes, 'updated by admin');
  assert.equal(current.auditLog[0].action, 'concurrent update');
  assert.equal(current.balancePayment.initiation.status, 'CREATING');
  const intent = results.find((result) => result.outcome.kind === 'STARTED').outcome.intent;
  await Order.markPaymentIntentUnknown({ orderId: id, leg: 'balance', intentId: intent.id, error: 'simulated provider timeout' });
  const retry = await Order.beginPaymentIntent({ orderId: id, buyerId: buyer, leg: 'balance' });
  assert.equal(retry.outcome.kind, 'RECONCILE');
  assert.equal(retry.outcome.intent.receipt, intent.receipt);
  await Order.attachPaymentProviderOrder({ orderId: id, leg: 'balance', intentId: intent.id, providerOrder: { id: `order_${id}`, amount: 90000, currency: 'INR', receipt: intent.receipt } });
  const repeated = await Order.beginPaymentIntent({ orderId: id, buyerId: buyer, leg: 'balance' });
  assert.equal(repeated.outcome.kind, 'EXISTING');
  assert.equal(repeated.order.balancePayment.razorpayOrderId, `order_${id}`);
});

integration('a balance capture racing with cancellation remains linked and reviewable', async () => {
  const crypto = require('crypto');
  const id = crypto.randomBytes(12).toString('hex');
  const buyer = crypto.randomBytes(12).toString('hex');
  const now = new Date().toISOString();
  const data = {
    _id: id, buyer, orderNumber: `TEST-${id}`, status: 'CONFIRMED', paymentStatus: 'ADVANCE_PAID', auditLog: [],
    advancePayment: { amount: 100, status: 'PAID', razorpayPaymentId: `pay_adv_${id}` },
    balancePayment: { amount: 900, status: 'PENDING', unlocked: true, razorpayOrderId: `order_${id}` },
  };
  await pool.query('INSERT INTO app_orders (id,data,created_at,updated_at) VALUES ($1,$2,$3,$3)', [id, data, now]);
  const results = await Promise.allSettled([
    Order.requestCancel({ orderId: id, buyerId: buyer, actor: 'buyer', reason: 'Changed purchase requirement' }),
    Order.recordBalancePayment({ orderId: id, payment: { razorpayOrderId: `order_${id}`, razorpayPaymentId: `pay_bal_${id}`, method: 'test' }, actor: 'payment-test' }),
  ]);
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 2);
  const current = (await pool.query('SELECT data FROM app_orders WHERE id=$1', [id])).rows[0].data;
  assert.equal(current.status, 'CANCEL_REQUESTED');
  assert.equal(current.balancePayment.status, 'PAID');
  assert.equal(current.paymentStatus, 'PAID_IN_FULL');
});

integration('concurrent reservations cannot oversell stock and expiry releases reserved units once', async () => {
  const crypto = require('crypto');
  const productId = crypto.randomBytes(12).toString('hex');
  const orderIds = [crypto.randomBytes(12).toString('hex'), crypto.randomBytes(12).toString('hex')];
  const buyers = [crypto.randomBytes(12).toString('hex'), crypto.randomBytes(12).toString('hex')];
  const now = new Date().toISOString();
  const product = { _id: productId, stockQty: 5, reservedQty: 0, soldCount: 0, isActive: true, updatedAt: now };
  await pool.query('INSERT INTO app_products (id,data,created_at,updated_at) VALUES ($1,$2,$3,$3)', [productId, product, now]);
  const reservations = await Promise.allSettled(orderIds.map((orderId, index) => Order.createWithInventoryReservation({
    _id: orderId, orderNumber: `TEST-${orderId}`, invoiceNumber: `TEST-${orderId}`, buyer: buyers[index],
    items: [{ product: productId, quantity: 5 }], advancePayment: { amount: 10, status: 'PENDING' }, balancePayment: { amount: 90, status: 'LOCKED' },
  }, 20)));
  assert.equal(reservations.filter((entry) => entry.status === 'fulfilled').length, 1);
  assert.equal(reservations.filter((entry) => entry.status === 'rejected' && entry.reason.statusCode === 409).length, 1);
  const allocated = (await pool.query('SELECT data FROM app_products WHERE id=$1', [productId])).rows[0].data;
  assert.equal(allocated.reservedQty, 5);
  const expiredOrderId = reservations.find((entry) => entry.status === 'fulfilled').value._id;
  const expiredOrderBuyer = buyers[orderIds.indexOf(expiredOrderId)];
  const paymentIntent = await Order.beginPaymentIntent({ orderId: expiredOrderId, buyerId: expiredOrderBuyer, leg: 'advance' });
  assert.equal(paymentIntent.outcome.kind, 'STARTED');
  await pool.query(`UPDATE app_orders SET data = jsonb_set(data, '{reservationExpiresAt}', to_jsonb($2::text), true) WHERE id=$1`, [expiredOrderId, new Date(Date.now() - 60_000).toISOString()]);
  assert.equal(await Order.expireUnpaidInventoryReservations(), 1);
  assert.equal(await Order.expireUnpaidInventoryReservations(), 0);
  await assert.rejects(Order.attachPaymentProviderOrder({
    orderId: expiredOrderId, leg: 'advance', intentId: paymentIntent.outcome.intent.id,
    providerOrder: { id: `order_${expiredOrderId}`, amount: 1000, currency: 'INR', receipt: paymentIntent.outcome.intent.receipt },
  }), { code: 'ORDER_STATE_CHANGED' });
  const released = (await pool.query('SELECT data FROM app_products WHERE id=$1', [productId])).rows[0].data;
  assert.equal(released.reservedQty, 0);
  await pool.query('DELETE FROM app_orders WHERE id = ANY($1::varchar[])', [orderIds]);
  await pool.query('DELETE FROM app_products WHERE id=$1', [productId]);
});

integration('persistent checkout key allows one concurrent claimant and rejects payload reuse', async () => {
  const buyer = require('crypto').randomBytes(12).toString('hex');
  const key = `integration-${require('crypto').randomBytes(16).toString('hex')}`;
  const firstHash = 'a'.repeat(64);
  try {
    const claims = await Promise.all([
      Order.beginCheckoutRequest({ buyerId: buyer, key, requestHash: firstHash }),
      Order.beginCheckoutRequest({ buyerId: buyer, key, requestHash: firstHash }),
    ]);
    assert.deepEqual(claims.map((claim) => claim.status).sort(), ['PROCESSING', 'STARTED']);
    await assert.rejects(Order.beginCheckoutRequest({ buyerId: buyer, key, requestHash: 'b'.repeat(64) }), { statusCode: 409 });
    await pool.query('UPDATE app_checkout_requests SET expires_at = NOW() - INTERVAL \'1 second\' WHERE buyer_id=$1 AND idempotency_key=$2', [buyer, key]);
    assert.equal(await Order.expireCheckoutRequests(10), 1);
    assert.equal((await Order.beginCheckoutRequest({ buyerId: buyer, key, requestHash: 'b'.repeat(64) })).status, 'STARTED');
  } finally {
    await pool.query('DELETE FROM app_checkout_requests WHERE buyer_id=$1 AND idempotency_key=$2', [buyer, key]);
  }
});

integration('buyer activation commands are idempotent, serialized, and revoke sessions on suspension', async () => {
  const crypto = require('crypto');
  const id = crypto.randomBytes(12).toString('hex');
  const now = new Date(Date.now() - 5000).toISOString();
  const buyer = { _id: id, role: 'buyer', isActive: true, tokenVersion: 0, createdAt: now, updatedAt: now };
  await pool.query('INSERT INTO app_users (id,data,created_at,updated_at) VALUES ($1,$2,$3,$3)', [id, buyer, now]);
  const staleDoc = await User.findById(id);
  const suspensions = await Promise.all([User.setActivation(id, false), User.setActivation(id, false)]);
  assert.equal(suspensions.every((entry) => entry.isActive === false), true);
  await Promise.all([User.setActivation(id, true), User.setActivation(id, true)]);
  const current = (await pool.query('SELECT data FROM app_users WHERE id=$1', [id])).rows[0].data;
  assert.equal(current.isActive, true);
  assert.equal(current.tokenVersion, 1);
  staleDoc.businessName = 'Stale document overwrite';
  await assert.rejects(staleDoc.save(), { statusCode: 409 });
  const afterStaleSave = (await pool.query('SELECT data FROM app_users WHERE id=$1', [id])).rows[0].data;
  assert.equal(afterStaleSave.isActive, true);
  assert.equal(afterStaleSave.tokenVersion, 1);
  await pool.query('DELETE FROM app_users WHERE id=$1', [id]);
});

integration('refund reservation is atomic; duplicate and malformed webhook deliveries remain auditable', async () => {
  const crypto = require('crypto');
  const id = crypto.randomBytes(12).toString('hex');
  const buyer = crypto.randomBytes(12).toString('hex');
  const now = new Date();
  const data = { _id: id, buyer, orderNumber: `TEST-${id}`, status: 'CANCELLED', refunds: [], refund: { status: 'NONE', amount: 0 }, advancePayment: { amount: 100, status: 'PAID', razorpayPaymentId: `pay_${id}` }, balancePayment: { amount: 0, status: 'LOCKED' }, auditLog: [] };
  await pool.query('INSERT INTO app_orders (id,data,created_at,updated_at) VALUES ($1,$2,$3,$3)', [id, data, now]);
  const attempts = await Promise.allSettled([
    Order.reserveRefund({ orderId: id, amount: 100, actor: 'integration' }),
    Order.reserveRefund({ orderId: id, amount: 100, actor: 'integration' }),
  ]);
  assert.equal(attempts.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(attempts.filter((result) => result.status === 'rejected' && result.reason.statusCode === 409).length, 1);
  const refundIntent = attempts.find((result) => result.status === 'fulfilled').value.outcome.plan[0];
  const payload = { id: `evt_${id}`, event: 'integration.unhandled' };
  const key = await WebhookEvent.enqueue(payload, JSON.stringify(payload));
  await WebhookEvent.enqueue(payload, JSON.stringify(payload));
  const malformed = { id: `evt_bad_${id}`, event: 'payment.captured', payload: {} };
  const malformedKey = await WebhookEvent.enqueue(malformed, JSON.stringify(malformed));
  const unknownPayment = { id: `evt_unknown_${id}`, event: 'payment.captured', payload: { payment: { entity: { id: `pay_unknown_${id}`, order_id: `order_unknown_${id}`, status: 'captured', currency: 'INR', amount: 1000 } } } };
  const unknownPaymentKey = await WebhookEvent.enqueue(unknownPayment, JSON.stringify(unknownPayment));
  const refundEvent = { id: `evt_refund_${id}`, event: 'refund.processed', payload: { refund: { entity: { id: `rfnd_${id}`, notes: { refundIntentId: refundIntent.intentId } } } } };
  const refundEventId = await WebhookEvent.enqueue(refundEvent, JSON.stringify(refundEvent));
  await WebhookEvent.processPending(10);
  const event = await pool.query('SELECT status, count(*) OVER() AS count FROM app_webhook_events WHERE id=$1', [key]);
  assert.equal(event.rows[0].status, 'IGNORED');
  assert.equal(Number(event.rows[0].count), 1);
  const failed = await pool.query('SELECT status FROM app_webhook_events WHERE id=$1', [malformedKey]);
  assert.equal(failed.rows[0].status, 'FAILED');
  const unmatched = await pool.query('SELECT status, attempts FROM app_webhook_events WHERE id=$1', [unknownPaymentKey]);
  assert.equal(unmatched.rows[0].status, 'PENDING');
  assert.equal(unmatched.rows[0].attempts, 1);
  const refundRow = await pool.query('SELECT status FROM app_webhook_events WHERE id=$1', [refundEventId]);
  assert.equal(refundRow.rows[0].status, 'PROCESSED');
  const refundOrder = (await pool.query('SELECT data FROM app_orders WHERE id=$1', [id])).rows[0].data;
  assert.equal(refundOrder.refunds[0].razorpayRefundId, `rfnd_${id}`);
  await pool.query('DELETE FROM app_webhook_events WHERE id = ANY($1::varchar[])', [[key, malformedKey, unknownPaymentKey, refundEventId]]);
});

test.after(async () => {
  if (!pool) return;
  try {
    await pool.end();
    if (testSchema) await adminPool.query(`DROP SCHEMA IF EXISTS "${testSchema}" CASCADE`);
  } finally { await adminPool.end(); }
});
