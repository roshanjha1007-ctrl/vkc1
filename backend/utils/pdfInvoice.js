const PDFDocument = require('pdfkit');

const fmt = (n) => `Rs. ${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Streams a B2B Indian GST Tax Invoice PDF directly to the Express response.
 */
function streamGstInvoicePdf(order, res) {
  const doc = new PDFDocument({ size: 'A4', margin: 40 });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="BulkSetu-Invoice-${order.orderNumber}.pdf"`
  );
  doc.pipe(res);

  // Header band
  doc.rect(40, 36, 515, 58).fill('#0B2A63');
  doc.fillColor('#FFFFFF').fontSize(20).font('Helvetica-Bold').text('BulkSetu', 54, 48);
  doc.fillColor('#F97316').fontSize(9).font('Helvetica-Bold').text('DIRECT B2B WHOLESALE', 54, 72);
  doc
    .fillColor('#FFFFFF')
    .fontSize(15)
    .font('Helvetica-Bold')
    .text('TAX INVOICE', 360, 48, { width: 180, align: 'right' });
  doc
    .fontSize(8.5)
    .font('Helvetica')
    .text('Original for Recipient', 360, 68, { width: 180, align: 'right' });

  doc.fillColor('#0F172A');

  const seller = order.sellerSnapshot || {};
  const sellerName = seller.businessName || 'BulkSetu Private Limited';
  const sellerAddress = seller.address || 'Kasna, Greater Noida, Uttar Pradesh - 201310, India';
  const sellerState = seller.state || 'Uttar Pradesh';
  const sellerEmail = seller.email || 'support@bulksetu.in';
  const sellerPhone = seller.phone || '+91 8527552956';
  const sellerGstinLine = seller.gstin ? `GSTIN: ${seller.gstin}\n` : '';

  // Seller & Buyer info blocks
  let y = 112;
  doc.fontSize(9).font('Helvetica-Bold').fillColor('#0B2A63').text('SELLER DETAILS', 40, y);
  doc.text('BUYER / BILL TO', 225, y);
  doc.text('INVOICE DETAILS', 410, y);

  y += 14;
  doc.font('Helvetica-Bold').fillColor('#0F172A').fontSize(9);
  doc.text(sellerName, 40, y, { width: 175 });
  doc.text(order.shippingAddress.businessName, 225, y, { width: 175 });
  doc.text(`Invoice: ${order.invoiceNumber}`, 410, y, { width: 145 });

  doc.font('Helvetica').fontSize(8.2).fillColor('#475569');
  doc.text(`${sellerGstinLine}${sellerAddress}\nState: ${sellerState}\n${sellerEmail} | ${sellerPhone}`, 40, y + 13, { width: 175 });
  doc.text(
    `GSTIN: ${order.shippingAddress.gstin || 'Unregistered / B2B'}\n${order.shippingAddress.line1}\n${order.shippingAddress.city}, ${order.shippingAddress.state} - ${order.shippingAddress.pincode}\nPh: ${order.shippingAddress.phone}`,
    225,
    y + 13,
    { width: 175 }
  );
  doc.text(
    `Order ID: ${order.orderNumber}\nDate: ${new Date(order.createdAt).toLocaleDateString('en-IN')}\nSupply: ${order.gstType === 'INTRA_STATE' ? 'Intra-State (CGST+SGST)' : 'Inter-State (IGST)'}\nPO No: ${order.poNumber || '—'}`,
    410,
    y + 13,
    { width: 145 }
  );

  // Table Header
  y = 212;
  doc.rect(40, y, 515, 22).fill('#F4F7FC');
  doc.fillColor('#0B2A63').font('Helvetica-Bold').fontSize(8);
  doc.text('#', 46, y + 7);
  doc.text('Product & Pack', 64, y + 7, { width: 170 });
  doc.text('HSN', 238, y + 7, { width: 42 });
  doc.text('Qty', 284, y + 7, { width: 48, align: 'right' });
  doc.text('Rate', 336, y + 7, { width: 55, align: 'right' });
  doc.text('GST %', 395, y + 7, { width: 38, align: 'right' });
  doc.text('Tax Amt', 436, y + 7, { width: 52, align: 'right' });
  doc.text('Total', 492, y + 7, { width: 58, align: 'right' });

  y += 26;
  doc.font('Helvetica').fontSize(8).fillColor('#222222');

  order.items.forEach((item, idx) => {
    if (y > 680) {
      doc.addPage();
      y = 50;
    }
    doc.text(String(idx + 1), 46, y);
    doc.font('Helvetica-Bold').text(item.name, 64, y, { width: 170 });
    doc.font('Helvetica').fillColor('#666666').fontSize(7.2).text(item.packSize, 64, y + 10, { width: 170 });
    doc.fillColor('#222222').fontSize(8);
    doc.text(item.hsnCode, 238, y, { width: 42 });
    doc.text(`${item.quantity} ${item.unit}`, 284, y, { width: 48, align: 'right' });
    doc.text(fmt(item.unitPrice), 336, y, { width: 55, align: 'right' });
    doc.text(`${item.gstRate}%`, 395, y, { width: 38, align: 'right' });
    doc.text(fmt(item.totalGst), 436, y, { width: 52, align: 'right' });
    doc.font('Helvetica-Bold').text(fmt(item.lineTotal), 492, y, { width: 58, align: 'right' });
    doc.font('Helvetica');

    y += 24;
    doc.moveTo(40, y - 3).lineTo(555, y - 3).strokeColor('#E0E0DC').lineWidth(0.5).stroke();
  });

  // Totals & GST Summary Box
  y += 10;
  const sumX = 330;
  const addRow = (label, val, bold = false) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 9.5 : 8.5).fillColor('#222222');
    doc.text(label, sumX, y, { width: 130 });
    doc.text(val, sumX + 130, y, { width: 95, align: 'right' });
    y += bold ? 18 : 14;
  };

  addRow('Taxable Subtotal', fmt(order.subtotal));
  if (order.gstType === 'INTRA_STATE') {
    addRow('CGST', fmt(order.totalCgst));
    addRow('SGST', fmt(order.totalSgst));
  } else {
    addRow('IGST', fmt(order.totalIgst));
  }
  addRow('Delivery Freight', order.deliveryFee === 0 ? 'FREE' : fmt(order.deliveryFee));
  doc.moveTo(sumX, y - 2).lineTo(555, y - 2).strokeColor('#0B2A63').lineWidth(1).stroke();
  y += 4;
  addRow('Grand Total (INR)', fmt(order.grandTotal), true);

  // Payment Settlement Ledger
  y += 14;
  doc.rect(40, y, 515, 76).strokeColor('#CBD5E1').lineWidth(1).stroke();
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#0B2A63').text('PAYMENT SETTLEMENT LEDGER', 52, y + 10);
  const advancePercent = Number(order.advancePayment.percent ?? (order.grandTotal > 0 ? Math.round((order.advancePayment.amount / order.grandTotal) * 100) : 30));
  const balancePercent = Number(order.balancePayment.percent ?? (order.grandTotal > 0 ? Math.round((order.balancePayment.amount / order.grandTotal) * 100) : 70));
  doc.font('Helvetica').fontSize(8.5).fillColor('#0F172A');
  doc.text(
    `${advancePercent}% Advance (${order.advancePayment.status}): ${fmt(order.advancePayment.amount)}  |  Ref: ${order.advancePayment.razorpayPaymentId || 'Pending'}`,
    52,
    y + 28
  );
  doc.text(
    `${balancePercent}% Balance (${order.balancePayment.status}): ${fmt(order.balancePayment.amount)}  |  Ref: ${order.balancePayment.razorpayPaymentId || 'Pending'}`,
    52,
    y + 44
  );

  // Stamp
  const isPaidFull = order.paymentStatus === 'PAID_IN_FULL';
  const stampText = isPaidFull ? 'PAID IN FULL' : order.paymentStatus.replace(/_/g, ' ');
  doc
    .save()
    .rect(418, y + 20, 122, 34)
    .lineWidth(2)
    .strokeColor(isPaidFull ? '#0B2A63' : '#F97316')
    .stroke();
  doc
    .fillColor(isPaidFull ? '#0B2A63' : '#F97316')
    .font('Helvetica-Bold')
    .fontSize(10.5)
    .text(stampText, 418, y + 32, { width: 122, align: 'center' })
    .restore();

  // Footer
  doc
    .fillColor('#64748B')
    .font('Helvetica')
    .fontSize(7.5)
    .text(
      `This is a computer-generated GST Tax Invoice from ${sellerName}. Support: ${sellerEmail} | ${sellerPhone}`,
      40,
      780,
      { width: 515, align: 'center' }
    );

  doc.end();
}

module.exports = { streamGstInvoicePdf };
