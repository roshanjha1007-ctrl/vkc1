const nodemailer = require('nodemailer');

const isPlaceholder = (value) => !value || /PLACEHOLDER|example\.com|replace-me|your-/i.test(value);

function createEmailService({ env = process.env, createTransport = nodemailer.createTransport, logger = console } = {}) {
  let transporter;

  function getTransporter() {
    if (isPlaceholder(env.SMTP_HOST) || isPlaceholder(env.SMTP_USER) || isPlaceholder(env.SMTP_PASS)) return null;
    if (!transporter) {
      const port = Number(env.SMTP_PORT || 587);
      if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('SMTP_PORT must be a valid TCP port.');
      transporter = createTransport({
        host: env.SMTP_HOST,
        port,
        secure: String(env.SMTP_SECURE).toLowerCase() === 'true',
        auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
      });
    }
    return transporter;
  }

  async function sendEmail({ to, subject, html, text }) {
    try {
      const transport = getTransporter();
      if (!transport) {
        logger.warn('[SMTP] Email skipped because SMTP credentials are not configured.');
        return { sent: false, configured: false };
      }
      const info = await transport.sendMail({
        from: env.SMTP_FROM || env.SMTP_USER,
        to,
        subject,
        html,
        text,
      });
      return { sent: true, messageId: info.messageId };
    } catch (error) {
      // SMTP errors can include server responses; return only a safe machine code.
      const code = /^[A-Z0-9_]+$/i.test(error.code || '') ? error.code : 'SMTP_SEND_FAILED';
      logger.error(`[SMTP] Email delivery failed (${code}).`);
      return { sent: false, configured: true, error: code };
    }
  }

  return { sendEmail };
}

module.exports = { createEmailService, sendEmail: createEmailService().sendEmail };
