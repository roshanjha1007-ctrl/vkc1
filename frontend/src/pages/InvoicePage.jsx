import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../api/client';

export default function InvoicePage() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/orders/${id}`).then((r) => setOrder(r.data.order)).catch((e) => setError(e.response?.data?.error || 'Could not load this invoice.'));
  }, [id]);

  if (!order) {
    return (
      <div className="container mt-3">
        <div className={error ? 'alert alert-err' : 'panel'} role={error ? 'alert' : undefined}>{error || 'Loading GST Tax Invoice...'}</div>
        {error && <Link to="/orders" className="btn btn-navy mt-1">Back to My Orders</Link>}
      </div>
    );
  }

  const isPaidFull = order.paymentStatus === 'PAID_IN_FULL';
  const advancePercent = Number(order.advancePayment.percent ?? (order.grandTotal ? order.advancePayment.amount / order.grandTotal * 100 : 40));
  const balancePercent = Number(order.balancePayment.percent ?? (100 - advancePercent));

  return (
    <div className="container mt-3" style={{ maxWidth: 920 }}>
      <div className="panel" style={{ padding: 28 }}>
        <div className="between" style={{ paddingBottom: 16, borderBottom: '2px solid var(--dark)' }}>
          <div className="flex">
            <span className="logo-mark">B</span>
            <div>
              <div className="logo-word">
                <span className="nb">Bulk</span>
                <span className="no">Setu</span>
              </div>
              <div className="mut" style={{ fontSize: 11.5 }}>
                {order.sellerSnapshot.businessName} · {order.sellerSnapshot.email}
              </div>
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <b className="dk" style={{ fontSize: 18 }}>
              TAX INVOICE
            </b>
            <div className="mut" style={{ fontSize: 11.5 }}>
              Original for Recipient
            </div>
          </div>
        </div>

        <div className="grid-3 mt-2" style={{ paddingBottom: 14, borderBottom: '1px dashed var(--line)', fontSize: 12.5 }}>
          <div>
            <b className="mut" style={{ fontSize: 10, letterSpacing: 1 }}>
              SELLER
            </b>
            <div>
              <b className="dk">{order.sellerSnapshot.businessName}</b>
              <br />
              GSTIN: {order.sellerSnapshot.gstin}
              <br />
              {order.sellerSnapshot.address}
              <br />
              State: {order.sellerSnapshot.state}
            </div>
          </div>
          <div>
            <b className="mut" style={{ fontSize: 10, letterSpacing: 1 }}>
              BUYER / BILL TO
            </b>
            <div>
              <b className="dk">{order.shippingAddress.businessName}</b>
              <br />
              GSTIN: {order.shippingAddress.gstin || 'Unregistered'}
              <br />
              {order.shippingAddress.line1}, {order.shippingAddress.city}, {order.shippingAddress.state} -{' '}
              {order.shippingAddress.pincode}
            </div>
          </div>
          <div>
            <b className="mut" style={{ fontSize: 10, letterSpacing: 1 }}>
              INVOICE META
            </b>
            <div>
              Invoice: <b className="dk">{order.invoiceNumber}</b>
              <br />
              Order: {order.orderNumber}
              <br />
              Date: {new Date(order.createdAt).toLocaleDateString('en-IN')}
              <br />
              Supply: {order.gstType === 'INTRA_STATE' ? 'Intra-State (CGST+SGST)' : 'Inter-State (IGST)'}
            </div>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="table mt-2" style={{ border: '1px solid var(--line)' }}>
            <thead>
              <tr>
                <th>#</th>
                <th>Item &amp; Pack</th>
                <th>HSN</th>
                <th>Qty</th>
                <th>Rate</th>
                <th>GST %</th>
                <th>Tax Amt</th>
                <th style={{ textAlign: 'right' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((it, idx) => (
                <tr key={idx}>
                  <td>{idx + 1}</td>
                  <td>
                    <b className="dk">{it.name}</b>
                    <div className="mut" style={{ fontSize: 11 }}>
                      {it.packSize}
                    </div>
                  </td>
                  <td>{it.hsnCode}</td>
                  <td>
                    {it.quantity} {it.unit}
                  </td>
                  <td>₹{it.unitPrice}</td>
                  <td>{it.gstRate}%</td>
                  <td>₹{it.totalGst.toLocaleString('en-IN')}</td>
                  <td style={{ textAlign: 'right', fontWeight: 800 }}>
                    ₹{it.lineTotal.toLocaleString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid-2 mt-2" style={{ alignItems: 'center' }}>
          <div style={{ border: '1px solid var(--line)', borderRadius: 8, overflow: 'hidden', fontSize: 12.5 }}>
            <div className="between" style={{ padding: '10px 14px', borderBottom: '1px dashed var(--line)' }}>
              <span>{advancePercent}% Advance ({order.advancePayment.status})</span>
              <b>₹{order.advancePayment.amount.toLocaleString('en-IN')}</b>
            </div>
            <div className="between" style={{ padding: '10px 14px', borderBottom: '1px dashed var(--line)' }}>
              <span>{balancePercent}% Balance ({order.balancePayment.status})</span>
              <b>₹{order.balancePayment.amount.toLocaleString('en-IN')}</b>
            </div>
            <div className="between" style={{ padding: '10px 14px', background: '#F7F8FA', fontWeight: 900 }}>
              <span>Grand Total (incl. GST)</span>
              <span>₹{order.grandTotal.toLocaleString('en-IN')}</span>
            </div>
          </div>

          <div style={{ textAlign: 'center' }}>
            <span
              style={{
                display: 'inline-block',
                border: `3px solid ${isPaidFull ? 'var(--navy)' : 'var(--org)'}`,
                color: isPaidFull ? 'var(--navy)' : 'var(--org-d)',
                fontWeight: 900,
                fontSize: 16,
                letterSpacing: 2,
                padding: '10px 20px',
                borderRadius: 8,
                transform: 'rotate(-6deg)',
              }}
            >
              {isPaidFull ? 'PAID IN FULL' : order.paymentStatus.replace(/_/g, ' ')}
            </span>
          </div>
        </div>

        <div className="flex mt-3" style={{ flexWrap: 'wrap' }}>
          <a
            href={`${import.meta.env.VITE_API_URL || '/api'}/orders/${order._id}/invoice-pdf`}
            target="_blank"
            rel="noreferrer"
            className="btn btn-org"
          >
            Download PDF Invoice
          </a>
          <Link to="/orders" className="btn btn-navy">
            Back to My Orders
          </Link>
        </div>
      </div>
    </div>
  );
}
