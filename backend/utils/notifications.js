const twilio = require('twilio');
const { sendEmail: defaultSendEmail } = require('./emailService');

const isPlaceholder = (val) => !val || /PLACEHOLDER|example\.com|replace-me|your-/i.test(String(val));

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatInr = (amount) => `₹${Number(amount || 0).toLocaleString('en-IN')}`;

function resolveAdminRecipients(env = process.env) {
  for (const raw of [env.ORDER_ALERT_EMAIL, env.ADMIN_EMAIL, env.SMTP_USER]) {
    if (!raw) continue;
    const recipients = String(raw)
      .split(',')
      .map((entry) => entry.trim())
      .filter((entry) => entry && !isPlaceholder(entry) && entry.includes('@'));
    if (recipients.length) return [...new Set(recipients)];
  }
  return [];
}

function getOrderSplitDetails(order) {
  const grandTotal = Number(order.grandTotal || 0);
  const advAmount = Number(order.advancePayment?.amount || 0);
  const balAmount = Number(order.balancePayment?.amount || 0);
  const fallbackAdvancePercent = grandTotal > 0 ? Math.round((advAmount / grandTotal) * 100) : 30;
  const fallbackBalancePercent = grandTotal > 0 ? Math.round((balAmount / grandTotal) * 100) : 70;

  return {
    totalStr: formatInr(grandTotal),
    advStr: formatInr(advAmount),
    balStr: formatInr(balAmount),
    advancePercent: Number(order.advancePayment?.percent ?? fallbackAdvancePercent),
    balancePercent: Number(order.balancePayment?.percent ?? fallbackBalancePercent),
  };
}

function buildItemsSummaryHtml(order) {
  const items = Array.isArray(order.items) ? order.items : [];
  if (!items.length) return '<p><i>No line items recorded.</i></p>';
  const rows = items
    .map((item) => {
      const name = escapeHtml(item.name || item.sku || 'Item');
      const sku = item.sku ? ` (${escapeHtml(item.sku)})` : '';
      const qty = escapeHtml(item.quantity ?? 0);
      const unit = item.unit ? ` ${escapeHtml(item.unit)}` : '';
      const lineTotal = escapeHtml(formatInr(item.lineTotal));
      return `<li><b>${name}</b>${sku} — Qty: ${qty}${unit} · ${lineTotal}</li>`;
    })
    .join('');
  return `<ul>${rows}</ul>`;
}

function buildBuyerDetailsHtml(user, order) {
  const addr = order.shippingAddress || {};
  const location = [addr.city, addr.state, addr.pincode].filter(Boolean).map(escapeHtml).join(', ');
  return `
    <p>
      <b>Buyer:</b> ${escapeHtml(user?.ownerName || 'N/A')} (${escapeHtml(user?.businessName || 'N/A')})<br/>
      <b>Email:</b> ${escapeHtml(user?.email || 'N/A')} · <b>Phone:</b> ${escapeHtml(user?.phone || 'N/A')}<br/>
      ${user?.gstin ? `<b>GSTIN:</b> ${escapeHtml(user.gstin)}<br/>` : ''}
      ${location ? `<b>Ship To:</b> ${location}` : ''}
    </p>`;
}

const footerSignature = `<hr style="border:none;border-top:1px solid #e2e8f0;margin:16px 0;" />
  <p style="font-size:12px;color:#475569;">
    <b>BulkSetu Private Limited</b> · Kasna, Greater Noida, Uttar Pradesh - 201310, India<br/>
    Order Support: support@bulksetu.in · +91 8527552956 · General Inquiries: info@bulksetu.in
  </p>`;

function createNotificationService({
  sendEmail = defaultSendEmail,
  env = process.env,
  twilioFactory = twilio,
  logger = console,
} = {}) {
  let twilioClient = null;

  function getTwilioClient() {
    if (
      isPlaceholder(env.TWILIO_ACCOUNT_SID) ||
      isPlaceholder(env.TWILIO_AUTH_TOKEN) ||
      isPlaceholder(env.TWILIO_FROM_NUMBER)
    ) {
      return null;
    }
    if (!twilioClient) {
      twilioClient = twilioFactory(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN);
    }
    return twilioClient;
  }

  async function sendSms({ to, body }) {
    const client = getTwilioClient();
    if (!client) {
      return { queued: false, placeholder: true };
    }
    try {
      const formattedTo = to.startsWith('+') ? to : `+91${to.replace(/\D/g, '')}`;
      const msg = await client.messages.create({
        from: env.TWILIO_FROM_NUMBER,
        to: formattedTo,
        body,
      });
      return { queued: true, sid: msg.sid };
    } catch (err) {
      const code = /^[A-Z0-9_]+$/i.test(String(err.code || '')) ? err.code : 'SMS_SEND_FAILED';
      logger.error(`[Twilio SMS] Delivery failed (${code}).`);
      return { queued: false, error: code };
    }
  }

  async function notifyAdminOrderEvent({ user, order, eventType, extraNote = '' }) {
    if (!order) return { sent: false, skipped: 'missing_order' };
    const recipients = resolveAdminRecipients(env);
    if (!recipients.length) return { sent: false, configured: false };

    const { totalStr, advStr, balStr, advancePercent, balancePercent } = getOrderSplitDetails(order);
    const orderNo = escapeHtml(order.orderNumber);
    const noteHtml = extraNote ? `<p><b>Details:</b> ${escapeHtml(extraNote)}</p>` : '';
    const buyerHtml = buildBuyerDetailsHtml(user, order);
    const itemsHtml = buildItemsSummaryHtml(order);

    const adminTemplates = {
      ADVANCE_PAID: {
        subject: `[BulkSetu Admin] New Paid Order ${order.orderNumber} (${advStr} Advance)`,
        text: `New order ${order.orderNumber} from ${user?.businessName || user?.email || 'Buyer'}. ${advancePercent}% advance (${advStr}) received; Total ${totalStr}. Review & approve in Admin Dashboard.`,
        html: `<h2>New Order Request Received — ${orderNo}</h2>
          <p><b>${advancePercent}% Advance Received:</b> ${escapeHtml(advStr)} (Remaining ${balancePercent}% Balance: ${escapeHtml(balStr)} · Total incl. GST: <b>${escapeHtml(totalStr)}</b>)</p>
          ${buyerHtml}
          <p><b>Order Items:</b></p>${itemsHtml}
          <p>Action required: Review and approve this order in the Admin Dashboard to unlock the remaining balance.</p>`,
      },
      INVENTORY_REVIEW: {
        subject: `[BulkSetu Admin — ACTION REQUIRED] Paid Order ${order.orderNumber} Needs Inventory Reconciliation`,
        text: `URGENT: Advance payment (${advStr}) captured for ${order.orderNumber}, but inventory was unavailable. Reconcile or refund in Admin Dashboard.`,
        html: `<h2>Action Required: Inventory Reconciliation — ${orderNo}</h2>
          <p>Advance payment of <b>${escapeHtml(advStr)}</b> was captured for order <b>${orderNo}</b> (Total: ${escapeHtml(totalStr)}), but stock was unavailable at confirmation time.</p>
          ${buyerHtml}
          <p><b>Order Items:</b></p>${itemsHtml}
          <p>Please reconcile stock or process a refund in the Admin Dashboard.</p>`,
      },
      BALANCE_PAID: {
        subject: `[BulkSetu Admin] Order ${order.orderNumber} Paid in Full (${totalStr})`,
        text: `Balance payment (${balStr}) received for ${order.orderNumber} from ${user?.businessName || user?.email || 'Buyer'}. Order is now PAID IN FULL (${totalStr}).`,
        html: `<h2>Balance Payment Received — ${orderNo}</h2>
          <p><b>${balancePercent}% Balance Received:</b> ${escapeHtml(balStr)} · Total Order Value: <b>${escapeHtml(totalStr)}</b> (<b>PAID IN FULL</b>)</p>
          ${buyerHtml}
          <p><b>Order Items:</b></p>${itemsHtml}`,
      },
      CANCEL_REQUESTED: {
        subject: `[BulkSetu Admin] Cancellation Requested — Order ${order.orderNumber}`,
        text: `Buyer ${user?.businessName || user?.email || ''} requested cancellation for ${order.orderNumber}. Reason: ${extraNote}`,
        html: `<h2>Cancellation Request — ${orderNo}</h2>
          <p>Order Total: <b>${escapeHtml(totalStr)}</b> · Current Status: <b>${escapeHtml(order.status)}</b></p>
          ${buyerHtml}${noteHtml}
          <p>Please review and approve/reject in the Admin Dashboard.</p>`,
      },
      RETURN_REQUESTED: {
        subject: `[BulkSetu Admin] Return Requested — Order ${order.orderNumber}`,
        text: `Buyer ${user?.businessName || user?.email || ''} requested return for ${order.orderNumber}. Reason: ${extraNote}`,
        html: `<h2>Return Request — ${orderNo}</h2>
          <p>Order Total: <b>${escapeHtml(totalStr)}</b> · Current Status: <b>${escapeHtml(order.status)}</b></p>
          ${buyerHtml}${noteHtml}
          <p>Please review and approve/reject in the Admin Dashboard.</p>`,
      },
    };

    const tpl = adminTemplates[eventType];
    if (!tpl) return { sent: false, skipped: 'unsupported_event' };

    return sendEmail({
      to: recipients.join(', '),
      subject: tpl.subject,
      html: `${tpl.html}${footerSignature}`,
      text: tpl.text,
    });
  }

  async function notifyOrderEvent({ user, order, eventType, extraNote = '' }) {
    if (!user || !order) return;
    const { totalStr, advStr, balStr, advancePercent, balancePercent } = getOrderSplitDetails(order);

    const ownerName = escapeHtml(user.ownerName);
    const businessName = escapeHtml(user.businessName);
    const orderNumber = escapeHtml(order.orderNumber);
    const invoiceNumber = escapeHtml(order.invoiceNumber);
    const noteSafe = escapeHtml(extraNote);

    const templates = {
      ADVANCE_PAID: {
        subject: `BulkSetu Order ${order.orderNumber} — ${advancePercent}% Advance Received (${advStr})`,
        sms: `BulkSetu: Order ${order.orderNumber} placed! ${advancePercent}% advance (${advStr}) received. Request sent to Admin to confirm & unlock ${balancePercent}% balance (${balStr}).`,
        html: `<h2>Order Request Received — ${orderNumber}</h2>
          <p>Dear ${ownerName} (${businessName}),</p>
          <p>We received your ${advancePercent}% advance payment of <b>${escapeHtml(advStr)}</b> for Order <b>${orderNumber}</b> (Total incl. GST: <b>${escapeHtml(totalStr)}</b>).</p>
          <p>Your order request has been forwarded to the BulkSetu Admin team for approval. Once approved, your remaining ${balancePercent}% balance (${escapeHtml(balStr)}) will be unlocked so you can pay before or after delivery.</p>`,
      },
      BALANCE_UNLOCKED: {
        subject: `BulkSetu Order ${order.orderNumber} Approved — ${balancePercent}% Balance Unlocked`,
        sms: `BulkSetu: Order ${order.orderNumber} approved by Admin! Your ${balancePercent}% balance (${balStr}) is now unlocked. Pay anytime before or after delivery in My Orders.`,
        html: `<h2>Order Approved & ${balancePercent}% Payment Unlocked — ${orderNumber}</h2>
          <p>Dear ${ownerName},</p>
          <p>Great news! Your Order <b>${orderNumber}</b> has been confirmed by our team.</p>
          <p>The remaining ${balancePercent}% balance of <b>${escapeHtml(balStr)}</b> is now unlocked in your <b>My Orders</b> dashboard. You may settle it before or after delivery via Razorpay.</p>`,
      },
      BALANCE_PAID: {
        subject: `BulkSetu Order ${order.orderNumber} — Paid in Full & GST Invoice Ready`,
        sms: `BulkSetu: ${balancePercent}% balance (${balStr}) received for ${order.orderNumber}. Order Paid in Full! Download your GST Tax Invoice from My Orders.`,
        html: `<h2>Payment Complete — ${orderNumber}</h2>
          <p>Dear ${ownerName},</p>
          <p>We received your ${balancePercent}% balance payment of <b>${escapeHtml(balStr)}</b>. Order <b>${orderNumber}</b> (${escapeHtml(totalStr)}) is now <b>PAID IN FULL</b>.</p>
          <p>Your GST Tax Invoice (<b>${invoiceNumber}</b>) is ready for PDF download in My Orders.</p>`,
      },
      CANCEL_UPDATED: {
        subject: `BulkSetu Order ${order.orderNumber} — Cancellation Update`,
        sms: `BulkSetu: Cancellation update for ${order.orderNumber}: ${order.status}. ${extraNote}`,
        html: `<h2>Cancellation Update — ${orderNumber}</h2>
          <p>Status: <b>${escapeHtml(order.status)}</b></p><p>${noteSafe}</p>`,
      },
      RETURN_UPDATED: {
        subject: `BulkSetu Order ${order.orderNumber} — Return Request Update`,
        sms: `BulkSetu: Return request update for ${order.orderNumber}: ${order.returnRequest?.status}. ${extraNote}`,
        html: `<h2>Return Request Update — ${orderNumber}</h2>
          <p>Return Status: <b>${escapeHtml(order.returnRequest?.status)}</b></p><p>${noteSafe}</p>`,
      },
      REFUND_PROCESSED: {
        subject: `BulkSetu Refund Processed — Order ${order.orderNumber}`,
        sms: `BulkSetu: Refund of ₹${(order.refund?.amount || 0).toLocaleString('en-IN')} initiated for ${order.orderNumber}. Ref: ${order.refund?.razorpayRefundId || 'N/A'}.`,
        html: `<h2>Refund Processed — ${orderNumber}</h2>
          <p>A refund of <b>${escapeHtml(formatInr(order.refund?.amount || 0))}</b> has been processed for Order <b>${orderNumber}</b>.</p>
          <p>Reference ID: <b>${escapeHtml(order.refund?.razorpayRefundId || 'Manual Settlement')}</b></p><p>${noteSafe}</p>`,
      },
    };

    const tpl = templates[eventType];
    if (!tpl) return;

    const tasks = [
      sendEmail({ to: user.email, subject: tpl.subject, html: `${tpl.html}${footerSignature}`, text: tpl.sms }),
      sendSms({ to: user.phone, body: tpl.sms }),
    ];

    if (eventType === 'ADVANCE_PAID' || eventType === 'BALANCE_PAID') {
      tasks.push(notifyAdminOrderEvent({ user, order, eventType, extraNote }));
    }

    await Promise.allSettled(tasks);
  }

  return {
    sendEmail,
    sendSms,
    notifyOrderEvent,
    notifyAdminOrderEvent,
    resolveAdminRecipients: () => resolveAdminRecipients(env),
  };
}

const defaultService = createNotificationService();

module.exports = {
  sendEmail: defaultService.sendEmail,
  sendSms: defaultService.sendSms,
  notifyOrderEvent: defaultService.notifyOrderEvent,
  notifyAdminOrderEvent: defaultService.notifyAdminOrderEvent,
  createNotificationService,
  resolveAdminRecipients,
};
