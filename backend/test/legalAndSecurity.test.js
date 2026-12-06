const test = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_LEGAL_PAGES } = require('../utils/legalDefaults');
const { calculateOrderTotals } = require('../utils/gstCalculator');
const errorHandler = require('../middleware/errorHandler');

test('default legal pages include Terms, DPDP Privacy Policy, and Refund Policy with real BulkSetu details', () => {
  const bySlug = Object.fromEntries(DEFAULT_LEGAL_PAGES.map((p) => [p.slug, p]));
  assert.ok(bySlug.terms);
  assert.ok(bySlug['privacy-policy']);
  assert.ok(bySlug['refund-policy']);

  assert.match(bySlug.terms.content, /BulkSetu Private Limited/);
  assert.match(bySlug.terms.content, /Gautam Buddha Nagar/);
  assert.match(bySlug.terms.content, /30% upfront/);
  assert.match(bySlug.terms.content, /70% balance/);
  assert.match(bySlug.terms.content, /30\/70/);
  assert.doesNotMatch(bySlug.terms.content, /10% upfront|90% balance|10\/90/);

  assert.match(bySlug['privacy-policy'].content, /Data Fiduciary/);
  assert.match(bySlug['privacy-policy'].content, /DPDP Act/);
  assert.match(bySlug['privacy-policy'].content, /Vivek Bhardwaj/);
  assert.match(bySlug['privacy-policy'].content, /info@bulksetu\.in/);
  assert.match(bySlug['privacy-policy'].content, /Razorpay/);

  assert.match(bySlug['refund-policy'].content, /24–48 hours/);
  assert.match(bySlug['refund-policy'].content, /5–7 business days/);
  assert.match(bySlug['refund-policy'].content, /30% upfront/);
  assert.doesNotMatch(bySlug['refund-policy'].content, /10% upfront/);
  assert.match(bySlug['refund-policy'].content, /support@bulksetu\.in/);
  assert.match(bySlug['refund-policy'].content, /\+91 8527552956/);
});

test('GST calculator defaults seller state to Uttar Pradesh (UP=CGST+SGST, out-of-state=IGST)', () => {
  const product = {
    _id: 'p1',
    slug: 'wheat-atta',
    sku: 'BS-TEST-1',
    name: 'Wheat Atta',
    images: [{ url: '/images/products/wheat-atta.jpg' }],
    packSize: '50 kg',
    unit: 'kg',
    moq: 10,
    hsnCode: '1101',
    gstRate: 5,
    priceSlabs: [{ minQty: 10, maxQty: null, price: 100 }],
  };
  const intra = calculateOrderTotals([{ product, quantity: 10 }], 'Uttar Pradesh', 'standard', {});
  assert.equal(intra.gstType, 'INTRA_STATE');
  assert.equal(intra.totalCgst, 25);
  assert.equal(intra.totalSgst, 25);
  assert.equal(intra.totalIgst, 0);
  assert.equal(intra.items[0].slug, 'wheat-atta');
  assert.deepEqual(intra.items[0].images, [{ url: '/images/products/wheat-atta.jpg' }]);

  const inter = calculateOrderTotals([{ product, quantity: 10 }], 'Maharashtra', 'standard', {});
  assert.equal(inter.gstType, 'INTER_STATE');
  assert.equal(inter.totalIgst, 50);
  assert.equal(inter.totalCgst, 0);
});

test('production error handler redacts 500 and PostgreSQL error details', () => {
  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    let status;
    let body;
    const res = {
      status(code) { status = code; return this; },
      json(payload) { body = payload; return this; },
    };
    errorHandler({ statusCode: 500, code: '42P01', message: 'relation "app_secret" does not exist' }, {}, res, () => {});
    assert.equal(status, 500);
    assert.equal(body.error, 'An unexpected error occurred. Please try again.');
    assert.equal(body.stack, undefined);
  } finally {
    process.env.NODE_ENV = prevEnv;
  }
});
