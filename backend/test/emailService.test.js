const test = require('node:test');
const assert = require('node:assert/strict');
const { createEmailService } = require('../utils/emailService');

const smtpEnv = {
  SMTP_HOST: 'smtp.example.test',
  SMTP_PORT: '465',
  SMTP_SECURE: 'true',
  SMTP_USER: 'sender@example.test',
  SMTP_PASS: 'test-only-secret',
  SMTP_FROM: 'BulkSetu <sender@example.test>',
};

test('SMTP email service passes settings to Nodemailer and sends with configured sender', async () => {
  let transportOptions;
  let message;
  const service = createEmailService({
    env: smtpEnv,
    logger: { warn() {}, error() {} },
    createTransport: (options) => {
      transportOptions = options;
      return { sendMail: async (mail) => { message = mail; return { messageId: 'mock-message-id' }; } };
    },
  });
  const result = await service.sendEmail({ to: 'buyer@example.test', subject: 'Order', html: '<p>Order</p>', text: 'Order' });
  assert.deepEqual(transportOptions, {
    host: 'smtp.example.test', port: 465, secure: true,
    auth: { user: 'sender@example.test', pass: 'test-only-secret' },
  });
  assert.equal(message.from, smtpEnv.SMTP_FROM);
  assert.equal(message.to, 'buyer@example.test');
  assert.equal(result.sent, true);
  assert.equal(result.messageId, 'mock-message-id');
});

test('SMTP is a no-op when credentials are placeholders', async () => {
  let invoked = false;
  const service = createEmailService({ env: { SMTP_HOST: 'smtp.gmail.com', SMTP_USER: 'sender@gmail.com', SMTP_PASS: 'your-google-app-password' }, logger: { warn() {}, error() {} }, createTransport: () => { invoked = true; } });
  assert.deepEqual(await service.sendEmail({ to: 'buyer@example.test', subject: 'Order' }), { sent: false, configured: false });
  assert.equal(invoked, false);
});

test('SMTP send failures are caught and return a safe error code', async () => {
  const logMessages = [];
  const service = createEmailService({
    env: smtpEnv,
    logger: { warn() {}, error: (message) => logMessages.push(message) },
    createTransport: () => ({ sendMail: async () => { const error = new Error('contains private connection details'); error.code = 'EAUTH'; throw error; } }),
  });
  assert.deepEqual(await service.sendEmail({ to: 'buyer@example.test', subject: 'Order' }), { sent: false, configured: true, error: 'EAUTH' });
  assert.deepEqual(logMessages, ['[SMTP] Email delivery failed (EAUTH).']);
});

test('invalid SMTP ports are caught without leaking settings', async () => {
  const service = createEmailService({ env: { ...smtpEnv, SMTP_PORT: '0' }, createTransport: () => { throw new Error('should not construct'); } });
  const result = await service.sendEmail({ to: 'buyer@example.test', subject: 'Order' });
  assert.equal(result.sent, false);
  assert.equal(result.error, 'SMTP_SEND_FAILED');
});
