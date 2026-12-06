import React, { useState } from 'react';
import { X } from 'lucide-react';
import { BulkSetuLogo } from './BrandMark';

/**
 * Handles live Razorpay Checkout and development sandbox checkout.
 */
export default function RazorpayModal({
  open,
  title,
  subtitle,
  amountInr,
  orderTotalInr,
  razorpayData,
  buyer,
  onSuccess,
  onFailure,
  onClose,
}) {
  const [selectedMethod, setSelectedMethod] = useState('UPI');
  const [processing, setProcessing] = useState(false);

  if (!open || !razorpayData) return null;

  const launchLiveRazorpay = () => {
    if (!window.Razorpay) {
      onFailure?.('Razorpay Checkout SDK failed to load. Check your internet connection.');
      onClose();
      return;
    }
    const options = {
      key: import.meta.env.VITE_RAZORPAY_KEY_ID || razorpayData.keyId,
      amount: razorpayData.amount,
      currency: razorpayData.currency || 'INR',
      name: 'BulkSetu Private Limited',
      description: title,
      order_id: razorpayData.id,
      prefill: {
        name: buyer?.ownerName || '',
        email: buyer?.email || '',
        contact: buyer?.phone || '',
      },
      theme: { color: '#0B2A63' },
      handler: (response) => {
        onSuccess({
          razorpayOrderId: response.razorpay_order_id,
          razorpayPaymentId: response.razorpay_payment_id,
          razorpaySignature: response.razorpay_signature,
          method: 'Razorpay',
        });
      },
    };
    const rzp = new window.Razorpay(options);
    rzp.on('payment.failed', (response) => {
      onFailure?.(response.error?.description || 'Razorpay could not process the payment. Please try again.');
      onClose();
    });
    rzp.on('modal.ondismiss', onClose);
    setProcessing(true);
    rzp.open();
  };

  const handlePay = async () => {
    if (!razorpayData.mockMode) {
      launchLiveRazorpay();
      return;
    }
    setProcessing(true);
    setTimeout(() => {
      onSuccess({
        razorpayOrderId: razorpayData.id,
        razorpayPaymentId: `pay_mock_${Date.now()}`,
        razorpaySignature: 'mock_verified_signature',
        method: selectedMethod,
      });
      setProcessing(false);
    }, 500);
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-box">
        <div
          className="between"
          style={{ padding: '14px 18px', background: 'var(--navy)', color: '#FFFFFF' }}
        >
          <div className="flex">
            <BulkSetuLogo className="bs-logo-svg" />
            <div>
              <b style={{ fontSize: 15 }}>BulkSetu Secure Pay · Razorpay</b>
              <div style={{ fontSize: 11, color: '#BFDBFE' }}>BulkSetu Private Limited</div>
            </div>
          </div>
          <button type="button" className="btn btn-sm" aria-label="Close payment modal" onClick={onClose} disabled={processing}>
            <X size={14} />
          </button>
        </div>

        <div style={{ padding: 20 }}>
          <div className="mut" style={{ fontSize: 12.5, marginBottom: 12 }}>
            {subtitle}
          </div>

          <div className="split-now mb-2">
            <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--org-d)', letterSpacing: '0.06em' }}>
              {title.toUpperCase()}
            </div>
            <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--navy)', margin: '2px 0' }}>
              ₹{Number(amountInr).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <div className="mut" style={{ fontSize: 12 }}>
              Order total incl. GST: ₹{Number(orderTotalInr).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
          </div>

          {razorpayData.mockMode && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
              {['UPI', 'Credit / Debit Card', 'Netbanking', 'Wallet'].map((m) => (
                <label
                  key={m}
                  onClick={() => setSelectedMethod(m)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 8,
                    cursor: 'pointer',
                    border: selectedMethod === m ? '2px solid var(--org)' : '1px solid var(--line-d)',
                    background: selectedMethod === m ? 'var(--org-soft)' : '#FFFFFF',
                  }}
                >
                  <input type="radio" checked={selectedMethod === m} onChange={() => setSelectedMethod(m)} />
                  <b className="dk">{m}</b>
                  {m === 'UPI' && <span className="chip chip-navy">Recommended</span>}
                </label>
              ))}
            </div>
          )}

          <button type="button" className="btn btn-org btn-block btn-lg" disabled={processing} onClick={handlePay}>
            {processing
              ? 'Verifying Payment...'
              : `Pay ₹${Number(amountInr).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
          </button>

          <p className="mut mt-1" style={{ fontSize: 11, textAlign: 'center' }}>
            Secured by Razorpay PCI-DSS Gateway · 256-bit SSL · No auto-debit.
          </p>
        </div>
      </div>
    </div>
  );
}
