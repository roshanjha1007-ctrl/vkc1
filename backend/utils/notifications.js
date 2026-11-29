const nodemailer = require('nodemailer');
const twilio = require('twilio');

const isPlaceholder = (val) => !val || val.includes('PLACEHOLDER') || val.includes('example.com');

// ============================================================
// Email Transport (Nodemailer SMTP — configured via .env)
// ============================================================
let mailTransporter = null;
function getMailTransporter() {
  if (
    isPlaceholder(process.env.SMTP_HOST) ||
    isPlaceholder(process.env.SMTP_USER) ||
    isPlaceholder(process.env.SMTP_PASS)
  ) {
    return null;
  }
  if (!mailTransporter) {
    mailTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return mailTransporter;
}

// ============================================================
// SMS Client (Twilio — configured via .env; WhatsApp excluded)
// ============================================================
let twilioClient = null;
function getTwilioClient() {
  if (
    isPlaceholder(process.env.TWILIO_ACCOUNT_SID) ||
    isPlaceholder(process.env.TWILIO_AUTH_TOKEN) ||
    isPlaceholder(process.env.TWILIO_FROM_NUMBER)
  ) {
    return null;
  }
  if (!twilioClient) {
    twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
  }
  return twilioClient;
}

async function sendEmail({ to, subject, html, text }) {
  const transporter = getMailTransporter();
  if (!transporter) {
    console.log(`[Email Placeholder] To: ${to} | Subject: ${subject}`);
    return { queued: false, placeholder: true };
  }
  try {
    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject,
      text,
      html,
    });
    return { queued: true, messageId: info.messageId };
  } catch (err) {
    console.error('[Email Error]', err.message);
    return { queued: false, error: err.message };
  }
}

async function sendSms({ to, body }) {
  const client = getTwilioClient();
  if (!client) {
    console.log(`[Twilio SMS Placeholder] To: ${to} | Body: ${body}`);
    return { queued: false, placeholder: true };
  }
  try {
    const formattedTo = to.startsWith('+') ? to : `+91${to.replace(/\D/g, '')}`;
    const msg = await client.messages.create({
      from: process.env.TWILIO_FROM_NUMBER,
      to: formattedTo,
      body,
    });
    return { queued: true, sid: msg.sid };
  } catch (err) {
    console.error('[Twilio SMS Error]', err.message);
    return { queued: false, error: err.message };
  }
}

async function notifyOrderEvent({ user, order, eventType, extraNote = '' }) {
  if (!user || !order) return;
  const totalStr = `₹${order.grandTotal.toLocaleString('en-IN')}`;
  const advStr = `₹${order.advancePayment.amount.toLocaleString('en-IN')}`;
  const balStr = `₹${order.balancePayment.amount.toLocaleString('en-IN')}`;
  const advancePercent = Number(order.advancePayment.percent ?? 40);
  const balancePercent = Number(order.balancePayment.percent ?? (100 - advancePercent));

  const templates = {
    ADVANCE_PAID: {
      subject: `BulkSetu Order ${order.orderNumber} — ${advancePercent}% Advance Received (${advStr})`,
      sms: `BulkSetu: Order ${order.orderNumber} placed! ${advancePercent}% advance (${advStr}) received. Request sent to Admin to confirm & unlock ${balancePercent}% balance (${balStr}).`,
      html: `<h2>Order Request Received — ${order.orderNumber}</h2>
        <p>Dear ${user.ownerName} (${user.businessName}),</p>
        <p>We received your ${advancePercent}% advance payment of <b>${advStr}</b> for Order <b>${order.orderNumber}</b> (Total incl. GST: <b>${totalStr}</b>).</p>
        <p>Your order request has been forwarded to the BulkSetu Admin team for approval. Once approved, your remaining ${balancePercent}% balance (${balStr}) will be unlocked so you can pay before or after delivery.</p>`,
    },
    BALANCE_UNLOCKED: {
      subject: `BulkSetu Order ${order.orderNumber} Approved — ${balancePercent}% Balance Unlocked`,
      sms: `BulkSetu: Order ${order.orderNumber} approved by Admin! Your ${balancePercent}% balance (${balStr}) is now unlocked. Pay anytime before or after delivery in My Orders.`,
      html: `<h2>Order Approved & ${balancePercent}% Payment Unlocked — ${order.orderNumber}</h2>
        <p>Dear ${user.ownerName},</p>
        <p>Great news! Your Order <b>${order.orderNumber}</b> has been confirmed by our team.</p>
        <p>The remaining ${balancePercent}% balance of <b>${balStr}</b> is now unlocked in your <b>My Orders</b> dashboard. You may settle it before or after delivery via Razorpay.</p>`,
    },
    BALANCE_PAID: {
      subject: `BulkSetu Order ${order.orderNumber} — Paid in Full & GST Invoice Ready`,
      sms: `BulkSetu: ${balancePercent}% balance (${balStr}) received for ${order.orderNumber}. Order Paid in Full! Download your GST Tax Invoice from My Orders.`,
      html: `<h2>Payment Complete — ${order.orderNumber}</h2>
        <p>Dear ${user.ownerName},</p>
        <p>We received your ${balancePercent}% balance payment of <b>${balStr}</b>. Order <b>${order.orderNumber}</b> (${totalStr}) is now <b>PAID IN FULL</b>.</p>
        <p>Your GST Tax Invoice (<b>${order.invoiceNumber}</b>) is ready for PDF download in My Orders.</p>`,
    },
    CANCEL_UPDATED: {
      subject: `BulkSetu Order ${order.orderNumber} — Cancellation Update`,
      sms: `BulkSetu: Cancellation update for ${order.orderNumber}: ${order.status}. ${extraNote}`,
      html: `<h2>Cancellation Update — ${order.orderNumber}</h2>
        <p>Status: <b>${order.status}</b></p><p>${extraNote}</p>`,
    },
    RETURN_UPDATED: {
      subject: `BulkSetu Order ${order.orderNumber} — Return Request Update`,
      sms: `BulkSetu: Return request update for ${order.orderNumber}: ${order.returnRequest?.status}. ${extraNote}`,
      html: `<h2>Return Request Update — ${order.orderNumber}</h2>
        <p>Return Status: <b>${order.returnRequest?.status}</b></p><p>${extraNote}</p>`,
    },
    REFUND_PROCESSED: {
      subject: `BulkSetu Refund Processed — Order ${order.orderNumber}`,
      sms: `BulkSetu: Refund of ₹${(order.refund?.amount || 0).toLocaleString('en-IN')} initiated for ${order.orderNumber}. Ref: ${order.refund?.razorpayRefundId || 'N/A'}.`,
      html: `<h2>Refund Processed — ${order.orderNumber}</h2>
        <p>A refund of <b>₹${(order.refund?.amount || 0).toLocaleString('en-IN')}</b> has been processed for Order <b>${order.orderNumber}</b>.</p>
        <p>Reference ID: <b>${order.refund?.razorpayRefundId || 'Manual Settlement'}</b></p><p>${extraNote}</p>`,
    },
  };

  const tpl = templates[eventType];
  if (!tpl) return;

  await Promise.allSettled([
    sendEmail({ to: user.email, subject: tpl.subject, html: tpl.html, text: tpl.sms }),
    sendSms({ to: user.phone, body: tpl.sms }),
  ]);
}

module.exports = { sendEmail, sendSms, notifyOrderEvent };
