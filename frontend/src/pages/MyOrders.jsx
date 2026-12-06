import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, X } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { getOrderSplitPercentages } from '../utils/paymentSplit';
import RazorpayModal from '../components/RazorpayModal';
import CategoryImage from '../components/CategoryImage';

export default function MyOrders() {
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [tab, setTab] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [loadError, setLoadError] = useState('');

  const [activeOrder, setActiveOrder] = useState(null);
  const [rzpData, setRzpData] = useState(null);
  const [activePaymentLeg, setActivePaymentLeg] = useState('balance');

  const [actionModal, setActionModal] = useState(null);
  const [reason, setReason] = useState('');

  const loadOrders = async () => {
    try {
      const { data } = await api.get('/orders/my');
      setOrders(data.orders || []);
      setLoadError('');
    } catch (e) {
      setLoadError(e.response?.data?.error || 'Could not load your orders. Please refresh and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  const filtered = orders.filter((o) => {
    if (tab === 'ALL') return true;
    if (tab === 'PENDING_APPROVAL') return o.status === 'PENDING_ADMIN_APPROVAL';
    if (tab === 'UNPAID') return o.status === 'AWAITING_ADVANCE' || o.status === 'EXPIRED';
    if (tab === 'PAY_BALANCE')
      return o.balancePayment.unlocked && o.balancePayment.status !== 'PAID' && !['CANCELLED', 'RETURNED'].includes(o.status);
    if (tab === 'COMPLETED') return o.paymentStatus === 'PAID_IN_FULL';
    if (tab === 'CANCEL_RETURN')
      return ['CANCEL_REQUESTED', 'CANCELLED', 'RETURN_REQUESTED', 'RETURNED'].includes(o.status);
    return true;
  });

  const startBalancePayment = async (order) => {
    setErr('');
    setMsg('');
    try {
      const { data } = await api.post(`/orders/${order._id}/create-balance-payment`);
      if (data.paymentProcessing) {
        setMsg(data.message);
        loadOrders();
        return;
      }
      setActivePaymentLeg('balance');
      setActiveOrder(data.order);
      setRzpData(data.razorpay);
    } catch (e) {
      setErr(e.response?.data?.error || 'Could not initiate balance payment.');
    }
  };

  const startAdvancePayment = async (order) => {
    setErr('');
    setMsg('');
    try {
      const { data } = await api.post(`/orders/${order._id}/create-advance-payment`);
      if (data.paymentProcessing) {
        setMsg(data.message);
        loadOrders();
        return;
      }
      if (data.alreadyPaid) {
        setMsg('Advance payment is already verified.');
        loadOrders();
        return;
      }
      setActivePaymentLeg('advance');
      setActiveOrder(data.order);
      setRzpData(data.razorpay);
    } catch (e) {
      setErr(e.response?.data?.error || 'Could not resume advance payment.');
    }
  };

  const handleBalanceSuccess = async (payload) => {
    try {
      await api.post(`/orders/${activeOrder._id}/verify-${activePaymentLeg}`, payload);
      setRzpData(null);
      setActiveOrder(null);
      setMsg(
        activePaymentLeg === 'advance'
          ? 'Advance payment verified. Your order request is with Admin.'
          : 'Balance payment verified! Your order is now PAID IN FULL and your GST PDF invoice is ready.'
      );
      loadOrders();
    } catch (e) {
      setErr(e.response?.data?.error || 'Payment verification failed.');
    }
  };

  const submitCancelOrReturn = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      const endpoint =
        actionModal.type === 'cancel'
          ? `/orders/${actionModal.order._id}/cancel`
          : `/orders/${actionModal.order._id}/return`;
      await api.post(endpoint, { reason });
      setActionModal(null);
      setReason('');
      setMsg(`Your ${actionModal.type} request has been submitted to Admin.`);
      loadOrders();
    } catch (e2) {
      setErr(e2.response?.data?.error || 'Request failed.');
    }
  };

  return (
    <div className="container mt-3">
      <div className="mut mb-2" style={{ fontSize: 12 }}>
        <Link to="/">Home</Link> &gt; <b style={{ color: 'var(--navy)' }}>My Orders &amp; Invoices</b>
      </div>

      <div className="between mb-2">
        <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--navy)' }}>
          My Bulk Orders ({orders.length})
        </h1>
        <Link to="/products" className="btn btn-org btn-sm">
          + New Bulk Order
        </Link>
      </div>

      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-err">{err}</div>}

      <div className="flex mb-2" style={{ flexWrap: 'wrap' }}>
        {[
          ['ALL', `All (${orders.length})`],
          ['PENDING_APPROVAL', 'Pending Admin Approval'],
          ['UNPAID', 'Unpaid / Expired'],
          ['PAY_BALANCE', 'Balance Payment Unlocked'],
          ['COMPLETED', 'Paid in Full'],
          ['CANCEL_RETURN', 'Cancel / Return'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`btn btn-sm ${tab === key ? 'btn-navy' : ''}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="panel">Loading orders...</div>
      ) : loadError ? (
        <div className="alert alert-err" role="alert">
          {loadError}
        </div>
      ) : filtered.length === 0 ? (
        <div className="panel">No orders in this category yet.</div>
      ) : (
        filtered.map((o) => {
          const { advancePercent, balancePercent } = getOrderSplitPercentages(o);
          const canPayBalance =
            o.balancePayment.unlocked &&
            Number(o.balancePayment.amount) > 0 &&
            o.balancePayment.status !== 'PAID' &&
            !['CANCELLED', 'RETURNED'].includes(o.status);
          const canCancel = ['PENDING_ADMIN_APPROVAL', 'CONFIRMED', 'INVENTORY_REVIEW'].includes(o.status);
          const canPayAdvance =
            o.status === 'AWAITING_ADVANCE' &&
            o.advancePayment.status !== 'PAID' &&
            new Date(o.reservationExpiresAt).getTime() > Date.now();
          const reservationExpired =
            o.status === 'EXPIRED' ||
            (o.status === 'AWAITING_ADVANCE' && new Date(o.reservationExpiresAt).getTime() <= Date.now());
          const canReturn = ['DELIVERED', 'COMPLETED'].includes(o.status);

          return (
            <div key={o._id} className="panel mb-2">
              <div className="between">
                <div className="flex" style={{ flexWrap: 'wrap' }}>
                  <b style={{ fontSize: 16, color: 'var(--navy)' }}>{o.orderNumber}</b>
                  <span className="mut" style={{ fontSize: 12 }}>
                    Placed {new Date(o.createdAt).toLocaleDateString('en-IN')}
                  </span>
                  <span className="chip chip-navy">{o.status.replace(/_/g, ' ')}</span>
                  {['PROCESSED', 'PARTIAL', 'PENDING', 'PROCESSING'].includes(o.refund?.status) && (
                    <span className={`chip ${o.refund.status === 'PROCESSED' ? 'chip-ok' : 'chip-org'}`}>
                      {o.refund.status === 'PROCESSED' ? 'Refunded' : 'Refund'} ₹
                      {o.refund.amount.toLocaleString('en-IN')} · {o.refund.status}
                    </span>
                  )}
                </div>
                <b style={{ fontSize: 17, color: 'var(--navy)' }}>₹{o.grandTotal.toLocaleString('en-IN')}</b>
              </div>

              <div className="order-items mt-2">
                {o.items.map((it) => (
                  <span key={it.sku} className="order-item-chip">
                    <CategoryImage item={it} className="category-image-order" />
                    <span>
                      {it.name} ({it.quantity} {it.unit})
                    </span>
                  </span>
                ))}
              </div>

              <div
                className="flex mt-2"
                style={{
                  flexWrap: 'wrap',
                  padding: '10px 14px',
                  background: 'var(--soft-blue)',
                  border: '1px solid #DBEAFE',
                  borderRadius: 10,
                }}
              >
                <span className={`chip ${o.advancePayment.status === 'PAID' ? 'chip-ok' : 'chip-org'}`}>
                  {advancePercent}% Advance · ₹{o.advancePayment.amount.toLocaleString('en-IN')} — {o.advancePayment.status}
                </span>
                <span className="mut">+</span>
                {Number(o.balancePayment.amount) === 0 && o.advancePayment.status === 'PAID' ? (
                  <span className="chip chip-ok">Balance included in advance</span>
                ) : o.balancePayment.status === 'PAID' ? (
                  <span className="chip chip-ok">
                    {balancePercent}% Balance · ₹{o.balancePayment.amount.toLocaleString('en-IN')} — PAID <CheckCircle2 size={12} />
                  </span>
                ) : o.balancePayment.unlocked ? (
                  <span className="chip chip-org">
                    {balancePercent}% · ₹{o.balancePayment.amount.toLocaleString('en-IN')} — UNLOCKED (Pay before or after delivery)
                  </span>
                ) : (
                  <span className="chip">
                    {balancePercent}% · ₹{o.balancePayment.amount.toLocaleString('en-IN')} — LOCKED (Awaiting Admin approval)
                  </span>
                )}
              </div>

              <div className="flex mt-2" style={{ flexWrap: 'wrap' }}>
                {canPayAdvance && (
                  <button type="button" className="btn btn-org btn-sm" onClick={() => startAdvancePayment(o)}>
                    Resume Advance Payment — ₹{o.advancePayment.amount.toLocaleString('en-IN')}
                  </button>
                )}
                {reservationExpired && <span className="chip">Reservation expired · payment cannot be resumed</span>}
                {canPayBalance && (
                  <button type="button" className="btn btn-org btn-sm" onClick={() => startBalancePayment(o)}>
                    Pay {balancePercent}% Balance — ₹{o.balancePayment.amount.toLocaleString('en-IN')}
                  </button>
                )}
                <Link to={`/invoice/${o._id}`} className="btn btn-sm">
                  View GST Invoice
                </Link>
                <a
                  href={`${import.meta.env.VITE_API_URL || '/api'}/orders/${o._id}/invoice-pdf`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-navy btn-sm"
                >
                  Download PDF Invoice
                </a>
                {canCancel && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setActionModal({ type: 'cancel', order: o })}
                  >
                    Cancel Order
                  </button>
                )}
                {canReturn && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setActionModal({ type: 'return', order: o })}
                  >
                    Request Return (24–48h)
                  </button>
                )}
              </div>
            </div>
          );
        })
      )}

      <RazorpayModal
        open={Boolean(rzpData && activeOrder)}
        title={activePaymentLeg === 'advance' ? 'Advance Payment' : 'Balance Payment'}
        subtitle={`Order ${activeOrder?.orderNumber || ''}${activePaymentLeg === 'balance' ? ' · Approved by Admin' : ''}`}
        amountInr={
          activePaymentLeg === 'advance'
            ? activeOrder?.advancePayment?.amount
            : activeOrder?.balancePayment?.amount
        }
        orderTotalInr={activeOrder?.grandTotal}
        razorpayData={rzpData}
        buyer={user}
        onSuccess={handleBalanceSuccess}
        onFailure={(message) => setErr(message)}
        onClose={() => setRzpData(null)}
      />

      {actionModal && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ padding: 22 }}>
            <div className="between mb-2">
              <h3 style={{ color: 'var(--navy)' }}>
                {actionModal.type === 'cancel' ? 'Cancel Order Request' : 'Return / Dispute Request'} —{' '}
                {actionModal.order.orderNumber}
              </h3>
              <button type="button" className="btn btn-sm" aria-label="Close modal" onClick={() => setActionModal(null)}>
                <X size={14} />
              </button>
            </div>
            <p className="mut mb-2" style={{ fontSize: 12 }}>
              {actionModal.type === 'cancel'
                ? 'Cancelling before Admin approval/dispatch qualifies for a 100% refund of your advance payment within 5–7 business days.'
                : 'Return/dispute requests for damaged, short-weight, or incorrect items are accepted within 24–48 hours of delivery.'}{' '}
              <Link to="/refund-policy" style={{ color: 'var(--navy-royal)', textDecoration: 'underline' }}>
                Read Refund Policy
              </Link>
            </p>
            <form onSubmit={submitCancelOrReturn}>
              <label className="label">Reason</label>
              <textarea
                className="input"
                rows={3}
                required
                minLength={5}
                placeholder="Explain your cancellation or return reason..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              <div className="flex mt-2" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-sm" onClick={() => setActionModal(null)}>
                  Close
                </button>
                <button type="submit" className="btn btn-danger btn-sm">
                  Submit Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
