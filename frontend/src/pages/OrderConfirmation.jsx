import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../api/client';
import { getOrderSplitPercentages } from '../utils/paymentSplit';

export default function OrderConfirmation() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/orders/${id}`).then((r) => setOrder(r.data.order)).catch((e) => setError(e.response?.data?.error || 'Could not load order confirmation.'));
  }, [id]);

  if (!order) {
    return (
      <div className="container mt-3">
        <div className={error ? 'alert alert-err' : 'panel'} role={error ? 'alert' : undefined}>{error || 'Loading order confirmation...'}</div>
        {error && <Link to="/orders" className="btn btn-navy mt-1">Go to My Orders</Link>}
      </div>
    );
  }

  const { advancePercent, balancePercent } = getOrderSplitPercentages(order);

  const inventoryReview = order.status === 'INVENTORY_REVIEW';

  return (
    <div className="container mt-3" style={{ maxWidth: 720 }}>
      <div className="panel" style={{ textAlign: 'center', padding: 32 }}>
        <div
          style={{
            width: 60,
            height: 60,
            borderRadius: '50%',
            border: '3px solid var(--navy)',
            color: 'var(--navy)',
            fontSize: 28,
            fontWeight: 900,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 14px',
          }}
        >
          ✓
        </div>
        <h1 className="dk" style={{ fontSize: 22, fontWeight: 900 }}>
          {inventoryReview ? 'Payment Received — Inventory Review Required' : `${advancePercent}% Advance Paid — Order Request Submitted!`}
        </h1>
        <p className="mut mt-1">
          Order ID <b className="dk">{order.orderNumber}</b>.
          {inventoryReview ? (
            <><br />Your payment was verified, but stock changed before fulfillment. Our team must reconcile this order; do not submit another payment.</>
          ) : (
            <><br />Our Admin team will review and approve your request to unlock the {balancePercent}% balance payment.</>
          )}
        </p>

        <div
          className="mt-2"
          style={{
            border: '1px solid var(--line)',
            borderRadius: 8,
            textAlign: 'left',
            overflow: 'hidden',
          }}
        >
          <div className="between" style={{ padding: '12px 16px', borderBottom: '1px dashed var(--line)' }}>
            <span>{advancePercent}% Advance Paid ({order.advancePayment.method})</span>
            <span>
              <b>₹{order.advancePayment.amount.toLocaleString('en-IN')}</b>{' '}
              <span className="chip chip-ok">PAID ✓</span>
            </span>
          </div>
          <div className="between" style={{ padding: '12px 16px', borderBottom: '1px dashed var(--line)' }}>
            <span>Remaining Balance</span>
            <span>
              <b>₹{order.balancePayment.amount.toLocaleString('en-IN')}</b>{' '}
              {order.balancePayment.status === 'PAID' ? (
                <span className="chip chip-ok">{order.balancePayment.amount === 0 ? 'INCLUDED IN ADVANCE' : 'PAID'}</span>
              ) : <span className="chip chip-org">{order.balancePayment.unlocked ? 'UNLOCKED — PAY NOW' : 'AWAITING ADMIN APPROVAL'}</span>}
            </span>
          </div>
          <div className="between" style={{ padding: '12px 16px', background: '#F8F9FB', fontWeight: 900 }}>
            <span>Order Grand Total (incl. ₹{order.totalGst.toLocaleString('en-IN')} GST)</span>
            <span>₹{order.grandTotal.toLocaleString('en-IN')}</span>
          </div>
        </div>

        <div className="flex mt-3" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to="/orders" className="btn btn-navy">
            Go to My Orders
          </Link>
          <Link to={`/invoice/${order._id}`} className="btn">
            View GST Invoice
          </Link>
          <Link to="/products" className="btn">
            Continue Shopping
          </Link>
        </div>
      </div>
    </div>
  );
}
