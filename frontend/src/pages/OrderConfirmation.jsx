import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, CheckCircle2 } from 'lucide-react';
import api from '../api/client';
import { getOrderSplitPercentages } from '../utils/paymentSplit';

export default function OrderConfirmation() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get(`/orders/${id}`)
      .then((r) => setOrder(r.data.order))
      .catch((e) => setError(e.response?.data?.error || 'Could not load order confirmation.'));
  }, [id]);

  if (!order) {
    return (
      <div className="container mt-3">
        <div className={error ? 'alert alert-err' : 'panel'} role={error ? 'alert' : undefined}>
          {error || 'Loading order confirmation...'}
        </div>
        {error && (
          <Link to="/orders" className="btn btn-navy mt-1">
            Go to My Orders
          </Link>
        )}
      </div>
    );
  }

  const { advancePercent, balancePercent } = getOrderSplitPercentages(order);
  const inventoryReview = order.status === 'INVENTORY_REVIEW';

  return (
    <div className="container mt-3" style={{ maxWidth: 720 }}>
      <div className="panel" style={{ textAlign: 'center', padding: 34 }}>
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: '50%',
            background: 'var(--ok-bg)',
            color: 'var(--ok)',
            fontSize: 30,
            fontWeight: 800,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 14px',
          }}
        >
          <Check size={32} strokeWidth={2.6} />
        </div>
        <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--navy)' }}>
          {inventoryReview
            ? 'Payment Received — Inventory Review Required'
            : `${advancePercent}% Advance Paid — Order Request Submitted!`}
        </h1>
        <p className="mut mt-1" style={{ fontSize: 13.5 }}>
          Order ID <b style={{ color: 'var(--navy)' }}>{order.orderNumber}</b>.
          {inventoryReview ? (
            <>
              <br />
              Your payment was verified, but stock changed before fulfillment. Our team will reconcile this order; do not submit another payment.
            </>
          ) : (
            <>
              <br />
              Our Admin team will review and approve your request to unlock the {balancePercent}% balance payment.
            </>
          )}
        </p>

        <div
          className="mt-3"
          style={{
            border: '1px solid var(--line)',
            borderRadius: 12,
            textAlign: 'left',
            overflow: 'hidden',
          }}
        >
          <div className="between" style={{ padding: '12px 16px', borderBottom: '1px dashed var(--line)' }}>
            <span>
              {advancePercent}% Advance Paid ({order.advancePayment.method})
            </span>
            <span>
              <b>₹{order.advancePayment.amount.toLocaleString('en-IN')}</b>{' '}
              <span className="chip chip-ok">
                PAID <CheckCircle2 size={12} />
              </span>
            </span>
          </div>
          <div className="between" style={{ padding: '12px 16px', borderBottom: '1px dashed var(--line)' }}>
            <span>Remaining Balance</span>
            <span>
              <b>₹{order.balancePayment.amount.toLocaleString('en-IN')}</b>{' '}
              {order.balancePayment.status === 'PAID' ? (
                <span className="chip chip-ok">
                  {order.balancePayment.amount === 0 ? 'INCLUDED IN ADVANCE' : 'PAID'}
                </span>
              ) : (
                <span className="chip chip-org">
                  {order.balancePayment.unlocked ? 'UNLOCKED — PAY NOW' : 'AWAITING ADMIN APPROVAL'}
                </span>
              )}
            </span>
          </div>
          <div className="between" style={{ padding: '12px 16px', background: 'var(--soft-blue)', fontWeight: 800, color: 'var(--navy)' }}>
            <span>Order Grand Total (incl. ₹{order.totalGst.toLocaleString('en-IN')} GST)</span>
            <span>₹{order.grandTotal.toLocaleString('en-IN')}</span>
          </div>
        </div>

        <div className="flex mt-3" style={{ justifyContent: 'center', flexWrap: 'wrap', gap: 10 }}>
          <Link to="/orders" className="btn btn-navy">
            Go to My Orders
          </Link>
          <Link to={`/invoice/${order._id}`} className="btn btn-org">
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
