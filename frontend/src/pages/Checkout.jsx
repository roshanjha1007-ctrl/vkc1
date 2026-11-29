import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import RazorpayModal from '../components/RazorpayModal';
import CategoryImage from '../components/CategoryImage';
import { getCartQuantityErrors } from '../utils/quantityValidation';

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh',
  'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab',
  'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand',
  'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh',
  'Lakshadweep', 'Puducherry',
];

export default function Checkout() {
  const { user } = useAuth();
  const { items, clearCart } = useCart();
  const navigate = useNavigate();

  const defaultAddr = user?.addresses?.find((a) => a.isDefault) || user?.addresses?.[0];
  const [address, setAddress] = useState({
    businessName: defaultAddr?.businessName || user?.businessName || '',
    contactName: defaultAddr?.contactName || user?.ownerName || '',
    phone: defaultAddr?.phone || user?.phone || '',
    line1: defaultAddr?.line1 || '',
    landmark: defaultAddr?.landmark || '',
    city: defaultAddr?.city || '',
    state: defaultAddr?.state || 'Maharashtra',
    pincode: defaultAddr?.pincode || '',
    gstin: defaultAddr?.gstin || user?.gstin || '',
  });
  const [deliverySpeed, setDeliverySpeed] = useState('standard');
  const [poNumber, setPoNumber] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [preview, setPreview] = useState(null);
  const [sellerState, setSellerState] = useState('Maharashtra');
  const [error, setError] = useState('');
  const [previewError, setPreviewError] = useState('');
  const [busy, setBusy] = useState(false);
  const quantityErrors = getCartQuantityErrors(items);

  const [pendingOrder, setPendingOrder] = useState(null);
  const [rzpData, setRzpData] = useState(null);
  const checkoutKey = useRef(null);
  const checkoutStorageKey = `bulksetu_checkout_request:${user?._id || user?.id || 'anonymous'}`;

  useEffect(() => {
    if (items.length === 0) return;
    setPreview(null);
    setPreviewError('');
    if (quantityErrors.length) return;
    api
      .post('/orders/preview', {
        items: items.map((i) => ({ productId: i.product._id, quantity: Number(i.quantity) })),
        buyerState: address.state,
        deliverySpeed,
      })
      .then((r) => {
        setPreview(r.data.summary);
        setSellerState(r.data.sellerState);
      })
      .catch((e) => setPreviewError(e.response?.data?.error || 'Could not validate current stock and pricing.'));
  }, [items, address.state, deliverySpeed, quantityErrors.length]);

  if (items.length === 0 && !pendingOrder) {
    return (
      <div className="container mt-3">
        <div className="panel">Your cart is empty. Add products before checking out.</div>
      </div>
    );
  }

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (quantityErrors.length) {
      setError(quantityErrors.map((item) => `${item.productName}: ${item.message}`).join(' '));
      return;
    }
    setError('');
    setBusy(true);
    try {
      const payload = {
        items: items.map((i) => ({ productId: i.product._id, quantity: Number(i.quantity) })),
        shippingAddress: address,
        deliverySpeed,
        poNumber,
        deliveryInstructions,
      };
      const fingerprint = JSON.stringify(payload);
      if (!checkoutKey.current || checkoutKey.current.fingerprint !== fingerprint) {
        let stored;
        try { stored = JSON.parse(sessionStorage.getItem(checkoutStorageKey) || 'null'); } catch { stored = null; }
        const key = stored?.fingerprint === fingerprint
          ? stored.key
          : globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
        checkoutKey.current = { fingerprint, key };
        try { sessionStorage.setItem(checkoutStorageKey, JSON.stringify(checkoutKey.current)); } catch { /* server idempotency still protects same-tab retries */ }
      }
      const { data } = await api.post('/orders', {
        ...payload,
      }, { headers: { 'Idempotency-Key': checkoutKey.current.key } });
      setPendingOrder(data.order);
      setRzpData(data.razorpay);
    } catch (err) {
      const details = err.response?.data?.details;
      setError(details ? details.map((d) => `${d.field}: ${d.message}`).join(' | ') : err.response?.data?.error || 'Checkout failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePaymentSuccess = async (paymentPayload) => {
    try {
      await api.post(`/orders/${pendingOrder._id}/verify-advance`, paymentPayload);
      try { sessionStorage.removeItem(checkoutStorageKey); } catch { /* storage may be unavailable */ }
      clearCart();
      navigate(`/order/${pendingOrder._id}/confirmed`);
    } catch (err) {
      setError(err.response?.data?.error || 'Payment verification failed.');
      setRzpData(null);
    }
  };

  return (
    <div className="container mt-3">
      <h1 className="dk mb-2" style={{ fontSize: 22, fontWeight: 900 }}>
        Checkout — Delivery, GST &amp; Payment Split
      </h1>
      {quantityErrors.length > 0 && (
        <div className="alert alert-err" role="alert">
          <b>Update these quantities before checkout:</b>
          <ul className="quantity-error-list">
            {quantityErrors.map((item) => <li key={item.productId}>{item.productName}: {item.message}</li>)}
          </ul>
        </div>
      )}
      {error && <div className="alert alert-err">{error}</div>}
      {previewError && <div className="alert alert-err" role="alert">{previewError}</div>}

      <form onSubmit={handlePlaceOrder} className="flex layout-sidebar" style={{ alignItems: 'flex-start', gap: 22 }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Delivery Address */}
          <div className="panel">
            <h3 className="dk mb-2" style={{ fontSize: 15, fontWeight: 800 }}>
              1. Billing &amp; Delivery Address
            </h3>
            <div className="grid-2" style={{ gap: 10 }}>
              <div>
                <label className="label">Business Name</label>
                <input
                  className="input"
                  required
                  value={address.businessName}
                  onChange={(e) => setAddress({ ...address, businessName: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Contact Person</label>
                <input
                  className="input"
                  required
                  value={address.contactName}
                  onChange={(e) => setAddress({ ...address, contactName: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Mobile (for Email &amp; SMS order alerts)</label>
                <input
                  className="input"
                  required
                  value={address.phone}
                  onChange={(e) => setAddress({ ...address, phone: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Buyer GSTIN (optional)</label>
                <input
                  className="input"
                  maxLength={15}
                  placeholder="27AAACG4321K1Z8"
                  value={address.gstin}
                  onChange={(e) => setAddress({ ...address, gstin: e.target.value.toUpperCase() })}
                />
              </div>
            </div>
            <div className="mt-1">
              <label className="label">Street / Shop / Warehouse Address</label>
              <input
                className="input"
                required
                placeholder="Shop 14-16, Wholesale Market..."
                value={address.line1}
                onChange={(e) => setAddress({ ...address, line1: e.target.value })}
              />
            </div>
            <div className="grid-3 mt-1" style={{ gap: 10 }}>
              <div>
                <label className="label">City</label>
                <input
                  className="input"
                  required
                  value={address.city}
                  onChange={(e) => setAddress({ ...address, city: e.target.value })}
                />
              </div>
              <div>
                <label className="label">State (determines CGST/SGST vs IGST)</label>
                <select
                  className="input"
                  value={address.state}
                  onChange={(e) => setAddress({ ...address, state: e.target.value })}
                >
                  {INDIAN_STATES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">6-Digit Pincode</label>
                <input
                  className="input"
                  required
                  pattern="[1-9][0-9]{5}"
                  placeholder="400703"
                  value={address.pincode}
                  onChange={(e) => setAddress({ ...address, pincode: e.target.value })}
                />
              </div>
            </div>
          </div>

          {/* Delivery Speed */}
          <div className="panel">
            <h3 className="dk mb-2" style={{ fontSize: 15, fontWeight: 800 }}>
              2. Freight Option
            </h3>
            <div className="grid-2" style={{ gap: 10 }}>
              <label
                onClick={() => setDeliverySpeed('standard')}
                style={{
                  padding: 12,
                  borderRadius: 8,
                  cursor: 'pointer',
                  border: deliverySpeed === 'standard' ? '2px solid var(--navy)' : '1px solid var(--line-d)',
                }}
              >
                <input
                  type="radio"
                  checked={deliverySpeed === 'standard'}
                  onChange={() => setDeliverySpeed('standard')}
                />{' '}
                <b className="dk">Standard Bulk Freight</b>
                <div className="mut" style={{ fontSize: 12, marginTop: 4 }}>
                  FREE on orders ≥ ₹50,000
                </div>
              </label>
              <label
                onClick={() => setDeliverySpeed('express')}
                style={{
                  padding: 12,
                  borderRadius: 8,
                  cursor: 'pointer',
                  border: deliverySpeed === 'express' ? '2px solid var(--navy)' : '1px solid var(--line-d)',
                }}
              >
                <input
                  type="radio"
                  checked={deliverySpeed === 'express'}
                  onChange={() => setDeliverySpeed('express')}
                />{' '}
                <b className="dk">Express Priority Freight</b>
                <div className="mut" style={{ fontSize: 12, marginTop: 4 }}>
                  Priority dispatch · ₹2,400
                </div>
              </label>
            </div>
          </div>

          {/* PO Details */}
          <div className="panel">
            <h3 className="dk mb-2" style={{ fontSize: 15, fontWeight: 800 }}>
              3. Business Details (Optional)
            </h3>
            <div className="grid-2" style={{ gap: 10 }}>
              <div>
                <label className="label">Purchase Order (PO) Number</label>
                <input
                  className="input"
                  placeholder="PO-2026-109"
                  value={poNumber}
                  onChange={(e) => setPoNumber(e.target.value)}
                />
              </div>
              <div>
                <label className="label">Unloading / Billing Note</label>
                <input
                  className="input"
                  placeholder="Call warehouse manager before unloading"
                  value={deliveryInstructions}
                  onChange={(e) => setDeliveryInstructions(e.target.value)}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Summary & payment split */}
        <aside className="panel summary-col" style={{ width: 380, flexShrink: 0 }}>
          <h3 className="dk mb-2" style={{ fontSize: 16, fontWeight: 900 }}>
            GST &amp; Payment Split Summary
          </h3>
          {preview && (
            <>
              <div className="alert alert-info" style={{ fontSize: 11.5 }}>
                Seller State: <b>{sellerState}</b> · Buyer State: <b>{address.state}</b> →{' '}
                <b>{preview.gstType === 'INTRA_STATE' ? 'Intra-State (CGST + SGST)' : 'Inter-State (IGST)'}</b>
              </div>

              {preview.items.map((it) => (
                <div key={it.sku} className="checkout-preview-item" style={{ fontSize: 12.5, marginBottom: 6 }}>
                  <CategoryImage item={it} className="category-image-checkout" />
                  <span className="checkout-preview-name">{it.name} ({it.quantity} {it.unit})</span>
                  <b>₹{it.taxableAmount.toLocaleString('en-IN')}</b>
                </div>
              ))}

              <div style={{ borderTop: '1px dashed var(--line)', marginTop: 8, paddingTop: 8 }}>
                <div className="between" style={{ fontSize: 12.5, marginBottom: 5 }}>
                  <span>Taxable Subtotal</span>
                  <b>₹{preview.subtotal.toLocaleString('en-IN')}</b>
                </div>
                {preview.gstType === 'INTRA_STATE' ? (
                  <>
                    <div className="between" style={{ fontSize: 12.5, marginBottom: 5 }}>
                      <span>CGST</span>
                      <b>₹{preview.totalCgst.toLocaleString('en-IN')}</b>
                    </div>
                    <div className="between" style={{ fontSize: 12.5, marginBottom: 5 }}>
                      <span>SGST</span>
                      <b>₹{preview.totalSgst.toLocaleString('en-IN')}</b>
                    </div>
                  </>
                ) : (
                  <div className="between" style={{ fontSize: 12.5, marginBottom: 5 }}>
                    <span>IGST</span>
                    <b>₹{preview.totalIgst.toLocaleString('en-IN')}</b>
                  </div>
                )}
                <div className="between" style={{ fontSize: 12.5, marginBottom: 5 }}>
                  <span>Bulk Freight</span>
                  <b>{preview.deliveryFee === 0 ? 'FREE' : `₹${preview.deliveryFee.toLocaleString('en-IN')}`}</b>
                </div>
                <div
                  className="between"
                  style={{
                    borderTop: '1px solid var(--line)',
                    paddingTop: 8,
                    marginTop: 6,
                    fontSize: 16,
                    fontWeight: 900,
                    color: 'var(--dark)',
                  }}
                >
                  <span>Grand Total</span>
                  <span>₹{preview.grandTotal.toLocaleString('en-IN')}</span>
                </div>
              </div>

              <div className="split-now mt-2">
                <div className="between">
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--org-d)' }}>
                    PAY NOW · {preview.advancePercent}% ADVANCE
                  </span>
                  <span style={{ fontSize: 19, fontWeight: 900, color: 'var(--dark)' }}>
                    ₹{preview.advanceAmount.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="mut" style={{ fontSize: 11 }}>
                  Paid via Razorpay → order request sent to Admin
                </div>
              </div>

              <div className="split-later mt-1">
                <div className="between">
                  <span className="mut" style={{ fontSize: 10.5, fontWeight: 800 }}>
                    AFTER ADMIN APPROVAL · {preview.balancePercent}%
                  </span>
                  <span style={{ fontSize: 18, fontWeight: 900, color: 'var(--dark)' }}>
                    ₹{preview.balanceAmount.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="mut" style={{ fontSize: 11 }}>
                  Unlocks once Admin approves — pay before or after delivery
                </div>
              </div>

              <button type="submit" className="btn btn-org btn-block mt-2" disabled={busy || Boolean(pendingOrder) || quantityErrors.length > 0}>
                {busy
                  ? 'Creating Razorpay Order...'
                  : `Pay ₹${preview.advanceAmount.toLocaleString('en-IN')} (${preview.advancePercent}%) & Place Request`}
              </button>
            </>
          )}
        </aside>
      </form>

      {pendingOrder && !rzpData && (
        <div className="alert alert-info mt-2" role="status">
          Order {pendingOrder.orderNumber} is awaiting advance payment. Resume it from <a href="/my-orders">My Orders</a>; its inventory reservation expires at {new Date(pendingOrder.reservationExpiresAt).toLocaleString('en-IN')}.
        </div>
      )}

      <RazorpayModal
        open={Boolean(rzpData && pendingOrder)}
        title={`${pendingOrder?.advancePayment?.percent ?? 30}% Advance Payment`}
        subtitle={`Order ${pendingOrder?.orderNumber || ''} · ${address.businessName}`}
        amountInr={pendingOrder?.advancePayment?.amount}
        orderTotalInr={pendingOrder?.grandTotal}
        razorpayData={rzpData}
        buyer={user}
        onSuccess={handlePaymentSuccess}
        onFailure={(message) => setError(message)}
        onClose={() => setRzpData(null)}
      />
    </div>
  );
}
