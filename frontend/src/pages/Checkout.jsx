import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, ShieldCheck } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useStoreSettings } from '../context/StoreSettingsContext';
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
  const { settings } = useStoreSettings();
  const navigate = useNavigate();

  const defaultAddr = user?.addresses?.find((a) => a.isDefault) || user?.addresses?.[0];
  const [address, setAddress] = useState({
    businessName: defaultAddr?.businessName || user?.businessName || '',
    contactName: defaultAddr?.contactName || user?.ownerName || '',
    phone: defaultAddr?.phone || user?.phone || '',
    line1: defaultAddr?.line1 || '',
    landmark: defaultAddr?.landmark || '',
    city: defaultAddr?.city || '',
    state: defaultAddr?.state || settings.state || 'Uttar Pradesh',
    pincode: defaultAddr?.pincode || '',
    gstin: defaultAddr?.gstin || user?.gstin || '',
  });
  const [deliverySpeed, setDeliverySpeed] = useState('standard');
  const [poNumber, setPoNumber] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [preview, setPreview] = useState(null);
  const [sellerState, setSellerState] = useState(settings.state || 'Uttar Pradesh');
  const [error, setError] = useState('');
  const [previewError, setPreviewError] = useState('');
  const [confirmStep, setConfirmStep] = useState(false);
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
        <div className="panel" style={{ textAlign: 'center', padding: 40 }}>
          <h2 style={{ color: 'var(--navy)' }}>Your cart is empty</h2>
          <p className="mut mt-1">Add wholesale staples before checking out.</p>
          <Link to="/products" className="btn btn-navy mt-2">
            Browse Wholesale Catalog
          </Link>
        </div>
      </div>
    );
  }

  const handleReviewConfirm = (e) => {
    e.preventDefault();
    if (quantityErrors.length) {
      setError(quantityErrors.map((item) => `${item.productName}: ${item.message}`).join(' '));
      return;
    }
    if (!acceptedTerms) {
      setError('Please accept the Terms & Conditions, Privacy Policy, and Refund Policy to place your order.');
      return;
    }
    setError('');
    setConfirmStep(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (quantityErrors.length) {
      setError(quantityErrors.map((item) => `${item.productName}: ${item.message}`).join(' '));
      return;
    }
    if (!acceptedTerms) {
      setError('Please accept the Terms & Conditions, Privacy Policy, and Refund Policy to place your order.');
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
        acceptedTerms: true,
      };
      const fingerprint = JSON.stringify(payload);
      if (!checkoutKey.current || checkoutKey.current.fingerprint !== fingerprint) {
        let stored;
        try {
          stored = JSON.parse(sessionStorage.getItem(checkoutStorageKey) || 'null');
        } catch {
          stored = null;
        }
        const key =
          stored?.fingerprint === fingerprint
            ? stored.key
            : globalThis.crypto?.randomUUID?.() ||
              `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
        checkoutKey.current = { fingerprint, key };
        try {
          sessionStorage.setItem(checkoutStorageKey, JSON.stringify(checkoutKey.current));
        } catch {
          /* server idempotency still protects same-tab retries */
        }
      }
      const { data } = await api.post(
        '/orders',
        payload,
        { headers: { 'Idempotency-Key': checkoutKey.current.key } }
      );
      setPendingOrder(data.order);
      setRzpData(data.razorpay);
    } catch (err) {
      const details = err.response?.data?.details;
      setError(
        details ? details.map((d) => `${d.field}: ${d.message}`).join(' | ') : err.response?.data?.error || 'Checkout failed.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePaymentSuccess = async (paymentPayload) => {
    try {
      await api.post(`/orders/${pendingOrder._id}/verify-advance`, paymentPayload);
      try {
        sessionStorage.removeItem(checkoutStorageKey);
      } catch {
        /* storage may be unavailable */
      }
      clearCart();
      navigate(`/order/${pendingOrder._id}/confirmed`);
    } catch (err) {
      setError(err.response?.data?.error || 'Payment verification failed.');
      setRzpData(null);
    }
  };

  return (
    <div className="container mt-3">
      <div className="mut mb-2" style={{ fontSize: 12 }}>
        <Link to="/">Home</Link> &gt; <Link to="/cart">Cart</Link> &gt; <b style={{ color: 'var(--navy)' }}>Checkout</b>
      </div>

      <h1 className="mb-2" style={{ fontSize: 24, fontWeight: 800, color: 'var(--navy)' }}>
        Checkout — Delivery, GST &amp; Payment Split
      </h1>

      <div className="checkout-steps">
        <div className="checkout-step done flex" style={{ justifyContent: 'center', gap: 5 }}>
          1. Review Cart <Check size={14} strokeWidth={2.5} />
        </div>
        <div className={`checkout-step ${confirmStep ? 'done flex' : 'active'}`} style={confirmStep ? { justifyContent: 'center', gap: 5 } : undefined}>
          2. GST &amp; Delivery {confirmStep && <Check size={14} strokeWidth={2.5} />}
        </div>
        <div className={`checkout-step ${confirmStep ? 'active' : ''}`}>3. Confirm Details</div>
        <div className="checkout-step">4. Razorpay Advance Payment</div>
      </div>

      {quantityErrors.length > 0 && (
        <div className="alert alert-err" role="alert">
          <b>Update these quantities before checkout:</b>
          <ul className="quantity-error-list">
            {quantityErrors.map((item) => (
              <li key={item.productId}>
                {item.productName}: {item.message}
              </li>
            ))}
          </ul>
        </div>
      )}
      {error && (
        <div className="alert alert-err" role="alert">
          {error}
        </div>
      )}
      {previewError && (
        <div className="alert alert-err" role="alert">
          {previewError}
        </div>
      )}

      <form onSubmit={confirmStep ? handlePlaceOrder : handleReviewConfirm} className="flex layout-sidebar" style={{ alignItems: 'flex-start', gap: 22 }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {confirmStep ? (
            <div className="panel" style={{ borderColor: 'var(--navy)', boxShadow: 'var(--shadow-md)' }}>
              <div className="between mb-2" style={{ paddingBottom: 12, borderBottom: '1px solid var(--line)' }}>
                <div className="flex" style={{ gap: 8 }}>
                  <ShieldCheck size={18} style={{ color: 'var(--navy)' }} />
                  <h3 style={{ fontSize: 17, fontWeight: 800, color: 'var(--navy)' }}>
                    Confirm Your Order &amp; Billing Details
                  </h3>
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={busy || Boolean(pendingOrder)}
                  onClick={() => setConfirmStep(false)}
                >
                  <ArrowLeft size={14} /> Edit Details
                </button>
              </div>

              <div className="grid-2" style={{ gap: 14, fontSize: 13.5 }}>
                <div>
                  <div className="mut" style={{ fontSize: 11.5 }}>Business Name</div>
                  <b className="dk">{address.businessName}</b>
                </div>
                <div>
                  <div className="mut" style={{ fontSize: 11.5 }}>Contact Person &amp; Mobile</div>
                  <b className="dk">{address.contactName} · {address.phone}</b>
                </div>
                <div>
                  <div className="mut" style={{ fontSize: 11.5 }}>Buyer GSTIN</div>
                  <b className="dk">{address.gstin || 'Unregistered / Not Provided'}</b>
                </div>
                <div>
                  <div className="mut" style={{ fontSize: 11.5 }}>Freight Option</div>
                  <b className="dk">
                    {deliverySpeed === 'express' ? 'Express Priority Freight' : 'Standard Bulk Freight'}
                  </b>
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <div className="mut" style={{ fontSize: 11.5 }}>Billing &amp; Delivery Address</div>
                  <b className="dk">
                    {address.line1}, {address.city}, {address.state} - {address.pincode}
                  </b>
                </div>
                {(poNumber || deliveryInstructions) && (
                  <div style={{ gridColumn: '1 / -1' }}>
                    <div className="mut" style={{ fontSize: 11.5 }}>PO &amp; Unloading Note</div>
                    <b className="dk">
                      {poNumber ? `PO: ${poNumber}` : ''}{poNumber && deliveryInstructions ? ' · ' : ''}{deliveryInstructions}
                    </b>
                  </div>
                )}
              </div>

              <div className="panel-soft mt-3" style={{ fontSize: 12.5, color: 'var(--navy)' }}>
                Please verify your GSTIN, state ({address.state}), and delivery address above. Confirming below will lock
                your order details and open Razorpay to pay the {preview?.advancePercent ?? settings.advancePercent ?? 30}% advance.
              </div>
            </div>
          ) : (
            <>
              {/* Delivery Address */}
          <div className="panel">
            <h3 className="mb-2" style={{ fontSize: 16, fontWeight: 800, color: 'var(--navy)' }}>
              1. Billing &amp; Delivery Address
            </h3>
            <div className="grid-2" style={{ gap: 12 }}>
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
                  placeholder="09AABCU9603R1ZM"
                  value={address.gstin}
                  onChange={(e) => setAddress({ ...address, gstin: e.target.value.toUpperCase() })}
                />
              </div>
            </div>
            <div className="mt-2">
              <label className="label">Street / Shop / Warehouse Address</label>
              <input
                className="input"
                required
                placeholder="Shop / Warehouse address..."
                value={address.line1}
                onChange={(e) => setAddress({ ...address, line1: e.target.value })}
              />
            </div>
            <div className="grid-3 mt-2" style={{ gap: 12 }}>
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
                  placeholder="201310"
                  value={address.pincode}
                  onChange={(e) => setAddress({ ...address, pincode: e.target.value })}
                />
              </div>
            </div>
          </div>

          {/* Delivery Speed */}
          <div className="panel">
            <h3 className="mb-2" style={{ fontSize: 16, fontWeight: 800, color: 'var(--navy)' }}>
              2. Freight Option
            </h3>
            <div className="grid-2" style={{ gap: 12 }}>
              <label
                onClick={() => setDeliverySpeed('standard')}
                style={{
                  padding: 14,
                  borderRadius: 10,
                  cursor: 'pointer',
                  border: deliverySpeed === 'standard' ? '2px solid var(--navy)' : '1px solid var(--line-d)',
                  background: deliverySpeed === 'standard' ? 'var(--soft-blue)' : '#FFFFFF',
                }}
              >
                <input
                  type="radio"
                  checked={deliverySpeed === 'standard'}
                  onChange={() => setDeliverySpeed('standard')}
                />{' '}
                <b style={{ color: 'var(--navy)' }}>Standard Bulk Freight</b>
                <div className="mut" style={{ fontSize: 12, marginTop: 4 }}>
                  FREE on orders ≥ ₹{Number(settings.freeDeliveryThreshold || 50000).toLocaleString('en-IN')}
                </div>
              </label>
              <label
                onClick={() => setDeliverySpeed('express')}
                style={{
                  padding: 14,
                  borderRadius: 10,
                  cursor: 'pointer',
                  border: deliverySpeed === 'express' ? '2px solid var(--navy)' : '1px solid var(--line-d)',
                  background: deliverySpeed === 'express' ? 'var(--soft-blue)' : '#FFFFFF',
                }}
              >
                <input
                  type="radio"
                  checked={deliverySpeed === 'express'}
                  onChange={() => setDeliverySpeed('express')}
                />{' '}
                <b style={{ color: 'var(--navy)' }}>Express Priority Freight</b>
                <div className="mut" style={{ fontSize: 12, marginTop: 4 }}>
                  Priority dispatch · ₹{Number(settings.expressDeliveryFee || 2400).toLocaleString('en-IN')}
                </div>
              </label>
            </div>
          </div>

          {/* PO Details & Legal Consent */}
          <div className="panel">
            <h3 className="mb-2" style={{ fontSize: 16, fontWeight: 800, color: 'var(--navy)' }}>
              3. Purchase Order &amp; Policy Consent
            </h3>
            <div className="grid-2" style={{ gap: 12 }}>
              <div>
                <label className="label">Purchase Order (PO) Number (optional)</label>
                <input
                  className="input"
                  placeholder="PO-2026-109"
                  value={poNumber}
                  onChange={(e) => setPoNumber(e.target.value)}
                />
              </div>
              <div>
                <label className="label">Unloading / Billing Note (optional)</label>
                <input
                  className="input"
                  placeholder="Call warehouse manager before unloading"
                  value={deliveryInstructions}
                  onChange={(e) => setDeliveryInstructions(e.target.value)}
                />
              </div>
            </div>

            <label className="consent-box mt-2">
              <input
                type="checkbox"
                required
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
              />
              <span>
                I confirm this B2B order with {settings.businessName || 'BulkSetu Private Limited'} and agree to the{' '}
                <Link to="/terms" target="_blank">Terms &amp; Conditions</Link>,{' '}
                <Link to="/privacy-policy" target="_blank">Privacy Policy (DPDP Act 2023)</Link>, and{' '}
                <Link to="/refund-policy" target="_blank">Refund, Cancellation &amp; Dispute Policy</Link>.
              </span>
            </label>
          </div>
            </>
          )}
        </div>

        {/* Right Summary & payment split */}
        <aside className="panel summary-col" style={{ width: 390, flexShrink: 0 }}>
          <h3 className="mb-2" style={{ fontSize: 16, fontWeight: 800, color: 'var(--navy)' }}>
            GST &amp; Payment Split Summary
          </h3>
          {preview ? (
            <>
              <div className="alert alert-info" style={{ fontSize: 11.5 }}>
                Dispatch State: <b>{sellerState}</b> · Buyer State: <b>{address.state}</b> →{' '}
                <b>{preview.gstType === 'INTRA_STATE' ? 'Intra-State (CGST + SGST)' : 'Inter-State (IGST)'}</b>
              </div>

              {preview.items.map((it) => {
                const matchedProduct = items.find((i) => i.product._id === it.product)?.product;
                return (
                  <div key={it.sku} className="checkout-preview-item" style={{ marginBottom: 8 }}>
                    <CategoryImage product={matchedProduct || it} item={it} className="category-image-checkout" />
                    <span className="checkout-preview-name">
                      {it.name} ({it.quantity} {it.unit})
                    </span>
                    <b>₹{it.taxableAmount.toLocaleString('en-IN')}</b>
                  </div>
                );
              })}

              <div style={{ borderTop: '1px dashed var(--line-d)', marginTop: 10, paddingTop: 10 }}>
                <div className="between" style={{ fontSize: 12.5, marginBottom: 6 }}>
                  <span>Taxable Subtotal</span>
                  <b>₹{preview.subtotal.toLocaleString('en-IN')}</b>
                </div>
                {preview.gstType === 'INTRA_STATE' ? (
                  <>
                    <div className="between" style={{ fontSize: 12.5, marginBottom: 6 }}>
                      <span>CGST</span>
                      <b>₹{preview.totalCgst.toLocaleString('en-IN')}</b>
                    </div>
                    <div className="between" style={{ fontSize: 12.5, marginBottom: 6 }}>
                      <span>SGST</span>
                      <b>₹{preview.totalSgst.toLocaleString('en-IN')}</b>
                    </div>
                  </>
                ) : (
                  <div className="between" style={{ fontSize: 12.5, marginBottom: 6 }}>
                    <span>IGST</span>
                    <b>₹{preview.totalIgst.toLocaleString('en-IN')}</b>
                  </div>
                )}
                <div className="between" style={{ fontSize: 12.5, marginBottom: 6 }}>
                  <span>Bulk Freight</span>
                  <b style={{ color: preview.deliveryFee === 0 ? 'var(--ok)' : 'var(--dark)' }}>
                    {preview.deliveryFee === 0 ? 'FREE' : `₹${preview.deliveryFee.toLocaleString('en-IN')}`}
                  </b>
                </div>
                <div
                  className="between"
                  style={{
                    borderTop: '1px solid var(--line)',
                    paddingTop: 10,
                    marginTop: 6,
                    fontSize: 17,
                    fontWeight: 800,
                    color: 'var(--navy)',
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
                  <span style={{ fontSize: 20, fontWeight: 800, color: 'var(--navy)' }}>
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
                  <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--dark)' }}>
                    ₹{preview.balanceAmount.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="mut" style={{ fontSize: 11 }}>
                  Unlocks once Admin approves — pay before or after delivery
                </div>
              </div>

              {!confirmStep ? (
                <button
                  type="submit"
                  className="btn btn-navy btn-block btn-lg mt-2"
                  disabled={quantityErrors.length > 0}
                >
                  Confirm Your Details →
                </button>
              ) : (
                <button
                  type="submit"
                  className="btn btn-org btn-block btn-lg mt-2"
                  disabled={busy || Boolean(pendingOrder) || quantityErrors.length > 0}
                >
                  {busy
                    ? 'Creating Razorpay Order...'
                    : `Confirm & Pay ₹${preview.advanceAmount.toLocaleString('en-IN')} (${preview.advancePercent}%)`}
                </button>
              )}
            </>
          ) : (
            <p className="mut">{previewError || 'Calculating GST & totals...'}</p>
          )}
        </aside>
      </form>

      {pendingOrder && !rzpData && (
        <div className="alert alert-info mt-2" role="status">
          Order {pendingOrder.orderNumber} is awaiting advance payment. Resume it from{' '}
          <Link to="/orders" style={{ fontWeight: 700, textDecoration: 'underline' }}>
            My Orders
          </Link>
          ; its inventory reservation expires at {new Date(pendingOrder.reservationExpiresAt).toLocaleString('en-IN')}.
        </div>
      )}

      <RazorpayModal
        open={Boolean(rzpData && pendingOrder)}
        title={`${pendingOrder?.advancePayment?.percent ?? settings.advancePercent ?? 30}% Advance Payment`}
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
