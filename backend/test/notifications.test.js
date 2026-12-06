const test = require('node:test');
const assert = require('node:assert/strict');
const { createNotificationService, resolveAdminRecipients } = require('../utils/notifications');

const sampleUser = {
  ownerName: 'Asha Verma',
  businessName: 'Verma Traders',
  email: 'buyer@example.test',
  phone: '9876543210',
  gstin: '09ABCDE1234F1Z5',
};

const sampleOrder = {
  orderNumber: 'BS-2026-10001',
  invoiceNumber: 'BS/26/10001',
  status: 'ADVANCE_PAID',
  grandTotal: 11800,
  advancePayment: { percent: 30, amount: 3540 },
  balancePayment: { percent: 70, amount: 8260 },
  shippingAddress: { city: 'Noida', state: 'Uttar Pradesh', pincode: '201301' },
  items: [
    { name: 'Cotton Yarn', sku: 'CY-10', quantity: 50, unit: 'kg', lineTotal: 11800 },
  ],
};

test('resolveAdminRecipients prefers ORDER_ALERT_EMAIL, deduplicates, and ignores placeholders', () => {
  assert.deepEqual(
    resolveAdminRecipients({
      ORDER_ALERT_EMAIL: 'orders@bulksetu.in, info@bulksetu.in, orders@bulksetu.in',
      ADMIN_EMAIL: 'admin@bulksetu.in',
    }),
    ['orders@bulksetu.in', 'info@bulksetu.in']
  );

  assert.deepEqual(
    resolveAdminRecipients({
      ORDER_ALERT_EMAIL: '',
      ADMIN_EMAIL: 'info@bulksetu.in',
      SMTP_USER: 'orders@bulksetu.in',
    }),
    ['info@bulksetu.in']
  );

  assert.deepEqual(
    resolveAdminRecipients({
      ORDER_ALERT_EMAIL: 'orders@example.com',
      ADMIN_EMAIL: '',
      SMTP_USER: 'orders@bulksetu.in',
    }),
    ['orders@bulksetu.in']
  );
});

test('notifyOrderEvent sends both buyer and admin emails for ADVANCE_PAID and BALANCE_PAID', async () => {
  const sent = [];
  const svc = createNotificationService({
    env: { ORDER_ALERT_EMAIL: 'orders@bulksetu.in' },
    sendEmail: async (payload) => {
      sent.push(payload);
      return { sent: true, messageId: `msg-${sent.length}` };
    },
  });

  await svc.notifyOrderEvent({ user: sampleUser, order: sampleOrder, eventType: 'ADVANCE_PAID' });
  assert.equal(sent.length, 2);
  assert.equal(sent[0].to, 'buyer@example.test');
  assert.equal(sent[1].to, 'orders@bulksetu.in');
  assert.match(sent[1].subject, /\[BulkSetu Admin\] New Paid Order BS-2026-10001/);
  assert.match(sent[1].html, /Cotton Yarn/);

  sent.length = 0;
  await svc.notifyOrderEvent({ user: sampleUser, order: sampleOrder, eventType: 'BALANCE_PAID' });
  assert.equal(sent.length, 2);
  assert.equal(sent[0].to, 'buyer@example.test');
  assert.equal(sent[1].to, 'orders@bulksetu.in');
  assert.match(sent[1].subject, /Paid in Full/);
});

test('notifyOrderEvent sends only buyer email for admin-triggered BALANCE_UNLOCKED', async () => {
  const sent = [];
  const svc = createNotificationService({
    env: { ORDER_ALERT_EMAIL: 'orders@bulksetu.in' },
    sendEmail: async (payload) => {
      sent.push(payload);
      return { sent: true };
    },
  });

  await svc.notifyOrderEvent({ user: sampleUser, order: sampleOrder, eventType: 'BALANCE_UNLOCKED' });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, 'buyer@example.test');
});

test('notifyAdminOrderEvent sends alerts for inventory review, cancel, and return requests and escapes HTML', async () => {
  const sent = [];
  const svc = createNotificationService({
    env: { ORDER_ALERT_EMAIL: 'orders@bulksetu.in, info@bulksetu.in' },
    sendEmail: async (payload) => {
      sent.push(payload);
      return { sent: true };
    },
  });

  await svc.notifyAdminOrderEvent({ user: sampleUser, order: sampleOrder, eventType: 'INVENTORY_REVIEW' });
  await svc.notifyAdminOrderEvent({
    user: { ...sampleUser, businessName: '<script>alert(1)</script>' },
    order: sampleOrder,
    eventType: 'CANCEL_REQUESTED',
    extraNote: 'Wrong qty <b>entered</b>',
  });
  await svc.notifyAdminOrderEvent({
    user: sampleUser,
    order: sampleOrder,
    eventType: 'RETURN_REQUESTED',
    extraNote: 'Damaged cartons',
  });

  assert.equal(sent.length, 3);
  assert.equal(sent[0].to, 'orders@bulksetu.in, info@bulksetu.in');
  assert.match(sent[0].subject, /Inventory Reconciliation/);
  assert.match(sent[1].subject, /Cancellation Requested/);
  assert.doesNotMatch(sent[1].html, /<script>/);
  assert.match(sent[1].html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(sent[1].html, /Wrong qty &lt;b&gt;entered&lt;\/b&gt;/);
  assert.match(sent[2].subject, /Return Requested/);
});
