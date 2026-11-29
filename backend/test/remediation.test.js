const test = require('node:test');
const assert = require('node:assert/strict');
const { inspectPriceSlabs } = require('../utils/priceSlabs');
const { getOrderQuantityError, validateOrderLineItems } = require('../utils/quantityValidation');
const { calculateDashboardMetrics } = require('../utils/dashboardMetrics');
const { hashRequest, validateIdempotencyKey } = require('../utils/idempotency');
const csrfProtection = require('../middleware/csrf');
const { createCsrfToken, isValidCsrfToken } = csrfProtection;
const { resolveSlabPrice, calculateOrderTotals } = require('../utils/gstCalculator');
const { getPaymentSplitUpgrade } = require('../utils/paymentSplit');

const assertThrowsMatching = (fn, statusCode, messagePattern) => {
  assert.throws(fn, (err) => err.statusCode === statusCode && messagePattern.test(err.message));
};

test('price slabs require contiguous, non-overlapping MOQ coverage and an open final tier', () => {
  assert.deepEqual(inspectPriceSlabs([
    { minQty: 10, maxQty: 19, price: 12 }, { minQty: 20, maxQty: null, price: 10 },
  ], 10), []);
  assert.ok(inspectPriceSlabs([{ minQty: 10, maxQty: 20, price: 12 }, { minQty: 20, price: 10 }], 10).length);
  assert.ok(inspectPriceSlabs([{ minQty: 11, maxQty: null, price: -1 }], 10).length);
  assert.ok(inspectPriceSlabs([{ minQty: 10, maxQty: null, price: 0 }], 10).length);
  assert.ok(inspectPriceSlabs([{ minQty: 10, maxQty: null, price: 1 }], Number.MAX_SAFE_INTEGER + 1).length);
});

test('price lookup uses inclusive slab boundaries and rejects invalid legacy gaps', () => {
  const product = { moq: 10, basePrice: 99, priceSlabs: [{ minQty: 10, maxQty: 19, price: 12 }, { minQty: 20, maxQty: null, price: 10 }] };
  assert.equal(resolveSlabPrice(product, 19), 12);
  assert.equal(resolveSlabPrice(product, 20), 10);
  assert.throws(() => resolveSlabPrice({ ...product, priceSlabs: [{ minQty: 10, maxQty: 15, price: 12 }, { minQty: 17, maxQty: null, price: 10 }] }, 16), { statusCode: 409 });
});

test('30/70 default split and 100 percent advance create consistent payment totals', () => {
  const product = { _id: 'p1', sku: 'SKU', name: 'Bulk Rice', packSize: '10 kg', unit: 'kg', moq: 10, hsnCode: '1006', gstRate: 5, priceSlabs: [{ minQty: 10, maxQty: null, price: 100 }] };
  const baseSettings = { state: 'Maharashtra', freeDeliveryThreshold: 0, standardDeliveryFee: 0, expressDeliveryFee: 0 };
  const full = calculateOrderTotals([{ product, quantity: 10 }], 'Maharashtra', 'standard', { ...baseSettings, advancePercent: 100 });
  assert.equal(full.advanceAmount, full.grandTotal);
  assert.equal(full.balanceAmount, 0);
  const normal = calculateOrderTotals([{ product, quantity: 10 }], 'Maharashtra', 'standard', baseSettings);
  assert.equal(normal.advancePercent, 30);
  assert.equal(normal.balancePercent, 70);
  assert.equal(normal.advanceAmount, Math.round(normal.grandTotal * 0.3 * 100) / 100);
  assert.equal(normal.balanceAmount, Math.round(normal.grandTotal * 0.7 * 100) / 100);
  assert.equal(normal.advanceAmount + normal.balanceAmount, normal.grandTotal);
});

test('payment split migration upgrades both old defaults and preserves custom percentages', () => {
  assert.deepEqual(getPaymentSplitUpgrade({ paymentSplitVersion: 1, advancePercent: 10 }), { paymentSplitVersion: 3, advancePercent: 30 });
  assert.deepEqual(getPaymentSplitUpgrade({ paymentSplitVersion: 2, advancePercent: 40 }), { paymentSplitVersion: 3, advancePercent: 30 });
  assert.deepEqual(getPaymentSplitUpgrade({ paymentSplitVersion: 2, advancePercent: 25 }), { paymentSplitVersion: 3 });
  assert.equal(getPaymentSplitUpgrade({ paymentSplitVersion: 3, advancePercent: 30 }), null);
});

test('PostgreSQL prefer mode permits TLS without a CA; other modes verify certificates', async () => {
  const fs = require('fs');
  const os = require('os');
  const path = require('path');
  const crypto = require('crypto');
  const originalUrl = process.env.DATABASE_URL;
  const originalCa = process.env.DATABASE_SSL_CA_FILE;
  const caPath = path.join(os.tmpdir(), `bulksetu-ca-${crypto.randomBytes(6).toString('hex')}.pem`);
  fs.writeFileSync(caPath, 'test CA contents');
  process.env.DATABASE_URL = 'postgresql://user:pass@127.0.0.1:5432/bulksetu_test?sslmode=prefer';
  delete process.env.DATABASE_SSL_CA_FILE;
  const modulePath = require.resolve('../config/db');
  delete require.cache[modulePath];
  const database = require('../config/db');
  try {
    assert.equal(database.getPoolConfig().ssl.rejectUnauthorized, false);
    process.env.DATABASE_URL = 'postgresql://user:pass@127.0.0.1:5432/bulksetu_test?sslmode=require';
    assert.equal(database.getPoolConfig().ssl.rejectUnauthorized, true);
    process.env.DATABASE_SSL_CA_FILE = caPath;
    process.env.DATABASE_URL = 'postgresql://user:pass@127.0.0.1:5432/bulksetu_test?sslmode=prefer';
    const verified = database.getPoolConfig().ssl;
    assert.equal(verified.rejectUnauthorized, true);
    assert.equal(verified.ca, 'test CA contents');
  } finally {
    await database.pool.end();
    delete require.cache[modulePath];
    if (originalUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalUrl;
    if (originalCa === undefined) delete process.env.DATABASE_SSL_CA_FILE;
    else process.env.DATABASE_SSL_CA_FILE = originalCa;
    fs.unlinkSync(caPath);
  }
});

test('MOQ is a minimum validation rule, not an increment or rounding rule', () => {
  const product = { _id: 'p45', name: 'Sunflower Oil', unit: 'litre', moq: 45, quantityIncrement: 50, stockQty: 100 };
  for (const quantity of [1, 20, 44]) {
    const error = getOrderQuantityError(product, quantity, product.stockQty);
    assert.equal(error.statusCode, 400);
    assert.match(error.message, /\(MOQ\) of 45 litre/);
  }
  for (const quantity of [45, 46, 50, 100]) {
    assert.equal(getOrderQuantityError(product, quantity, product.stockQty), null);
  }
  assert.equal(getOrderQuantityError({ ...product, moq: 1 }, 1, 100), null);
});

test('order quantity validation rejects malformed, fractional, unsafe, and over-stock quantities', () => {
  const product = { _id: 'p1', name: 'Rice', unit: 'kg', moq: 1, stockQty: 45 };
  for (const quantity of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(getOrderQuantityError(product, quantity, product.stockQty).statusCode, 400);
  }
  assert.equal(getOrderQuantityError(product, 46, product.stockQty).statusCode, 400);
  assert.equal(getOrderQuantityError({ ...product, moq: 0 }, 1, 45).statusCode, 409);
  assert.equal(getOrderQuantityError({ ...product, moq: 'invalid' }, 1, 45).statusCode, 409);
  assert.equal(getOrderQuantityError({ ...product, moq: '1' }, 1, 45).statusCode, 409);
  assert.equal(getOrderQuantityError({ ...product, moq: true }, 1, 45).statusCode, 409);
  assert.equal(getOrderQuantityError({ ...product, moq: undefined }, 1, 45).statusCode, 409);
  assert.equal(getOrderQuantityError(product, 1, -1).statusCode, 409);
  assert.equal(getOrderQuantityError({ ...product, stockQty: '45' }, 1, 45).statusCode, 409);
});

test('server validates combined cart lines against database products, ignoring buyer-supplied MOQ', () => {
  const product = { _id: 'p45', name: 'Oil', unit: 'litre', moq: 45, stockQty: 100, isActive: true };
  assertThrowsMatching(() => validateOrderLineItems([
    { productId: 'p45', quantity: 44, moq: 1 },
  ], [product]), 400, /\(MOQ\) of 45 litre/);
  assert.deepEqual(validateOrderLineItems([
    { productId: 'p45', quantity: 20, moq: 1 },
    { productId: 'p45', quantity: 26, moq: 1 },
  ], [product]).map((line) => line.quantity), [46]);
  assertThrowsMatching(() => validateOrderLineItems([{ productId: 'missing', quantity: 45 }], [product]), 400, /unavailable/);
  assertThrowsMatching(() => validateOrderLineItems([{ productId: 'p45', quantity: 101 }], [product]), 400, /Insufficient stock/);
  assertThrowsMatching(() => validateOrderLineItems([{ productId: 'p45', quantity: 1.5 }], [product]), 400, /positive whole number/);
});

test('multiple product quantities are validated independently and duplicate lines are combined', () => {
  const products = [
    { _id: 'p45', name: 'Oil', unit: 'litre', moq: 45, stockQty: 100, isActive: true },
    { _id: 'p10', name: 'Rice', unit: 'kg', moq: 10, stockQty: 100, isActive: true },
  ];
  assertThrowsMatching(() => validateOrderLineItems([
    { productId: 'p45', quantity: 46 },
    { productId: 'p10', quantity: 9 },
  ], products), 400, /\(MOQ\) of 10 kg/);
  const lines = validateOrderLineItems([
    { productId: 'p45', quantity: 20 }, { productId: 'p45', quantity: 26 },
    { productId: 'p10', quantity: 10 },
  ], products);
  assert.deepEqual(lines.map((line) => [line.product._id, line.quantity]), [['p45', 46], ['p10', 10]]);
  assertThrowsMatching(() => validateOrderLineItems([
    { productId: 'p45', quantity: Number.MAX_SAFE_INTEGER }, { productId: 'p45', quantity: 1 },
  ], products), 400, /supported limit/);
});

test('dashboard excludes unpaid, expired, cancelled and inactive buyers', () => {
  const orders = [
    { status: 'PENDING_ADMIN_APPROVAL', advancePayment: { status: 'PAID', amount: 100 }, balancePayment: { status: 'PENDING', amount: 900 }, grandTotal: 1000 },
    { status: 'AWAITING_ADVANCE', advancePayment: { status: 'PENDING', amount: 100 }, grandTotal: 1000 },
    { status: 'EXPIRED', advancePayment: { status: 'PENDING', amount: 100 }, grandTotal: 1000 },
    { status: 'CANCELLED', advancePayment: { status: 'PAID', amount: 100 }, grandTotal: 1000 },
    { status: 'RETURNED', balancePayment: { status: 'PAID', amount: 500 }, refunds: [{ amount: 500, status: 'processed' }], grandTotal: 500 },
    { status: 'CANCEL_REQUESTED', advancePayment: { status: 'PAID', amount: 20 }, grandTotal: 200 },
  ];
  const metrics = calculateDashboardMetrics(orders, 4, [
    { role: 'buyer', isActive: true }, { role: 'buyer', isActive: false }, { role: 'admin', isActive: true },
  ]);
  assert.equal(metrics.totalOrders, 6);
  assert.equal(metrics.paidGmvOrders, 2);
  assert.equal(metrics.unpaidOrders, 1);
  assert.equal(metrics.expiredOrders, 1);
  assert.equal(metrics.totalGmv, 1200);
  assert.equal(metrics.totalCollected, 220);
  assert.equal(metrics.returnedOrders, 1);
  assert.equal(metrics.openRequests, 1);
  assert.equal(metrics.activeBuyers, 1);
});

test('checkout idempotency uses stable payload hashes and rejects malformed keys', () => {
  assert.equal(hashRequest({ b: 2, a: 1 }), hashRequest({ a: 1, b: 2 }));
  assert.equal(validateIdempotencyKey('client-123456789012'), true);
  assert.equal(validateIdempotencyKey('short'), false);
});

test('CSRF tokens are signed and tampering is rejected', () => {
  const token = createCsrfToken();
  assert.equal(isValidCsrfToken(token), true);
  const finalChar = token.at(-1);
  assert.equal(isValidCsrfToken(`${token.slice(0, -1)}${finalChar === '0' ? '1' : '0'}`), false);
});

test('CSRF middleware accepts valid cookie-authenticated writes and rejects missing or invalid tokens', () => {
  const token = createCsrfToken();
  const invoke = (req) => {
    let nextCalled = false;
    let statusCode = 200;
    const res = {
      cookie() {},
      status(code) { statusCode = code; return this; },
      json() { return this; },
    };
    csrfProtection(req, res, () => { nextCalled = true; });
    return { nextCalled, statusCode };
  };
  const base = { method: 'POST', originalUrl: '/api/orders', cookies: { bs_token: 'auth-cookie', bs_csrf: token }, get: (name) => name === 'X-CSRF-Token' ? token : undefined };
  assert.deepEqual(invoke(base), { nextCalled: true, statusCode: 200 });
  assert.equal(invoke({ ...base, get: () => undefined }).statusCode, 403);
  const tampered = `${token.slice(0, -1)}${token.at(-1) === '0' ? '1' : '0'}`;
  assert.equal(invoke({ ...base, get: () => tampered }).statusCode, 403);
  assert.deepEqual(invoke({ ...base, cookies: {}, get: () => undefined }), { nextCalled: true, statusCode: 200 });
});
