import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BadgeCheck, Check, FileText, ShieldCheck, Star, Truck } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCart, resolveClientSlabPrice } from '../context/CartContext';
import { useStoreSettings } from '../context/StoreSettingsContext';
import CategoryImage from '../components/CategoryImage';
import { getQuantityValidationError } from '../utils/quantityValidation';
import { createSingleFlight } from '../utils/cartAdd';

export default function ProductDetail() {
  const { slug } = useParams();
  const { user } = useAuth();
  const { addToCart } = useCart();
  const { settings } = useStoreSettings();

  const [product, setProduct] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [qty, setQty] = useState('1');
  const [tab, setTab] = useState('reviews');
  const [reviewForm, setReviewForm] = useState({ rating: 5, title: '', comment: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [quantityActionError, setQuantityActionError] = useState('');
  const [addPending, setAddPending] = useState(false);
  const [addSucceeded, setAddSucceeded] = useState(false);
  const addAction = useRef(null);
  const addFeedbackTimer = useRef(null);
  if (!addAction.current) addAction.current = createSingleFlight();

  useEffect(() => () => clearTimeout(addFeedbackTimer.current), []);

  const loadProduct = async () => {
    try {
      const { data } = await api.get(`/products/${slug}`);
      setProduct(data.product);
      setReviews(data.reviews || []);
      setQty(String(data.product?.moq || 1));
    } catch {
      setErr('Product not found.');
    }
  };

  useEffect(() => {
    loadProduct();
  }, [slug]);

  const advancePercent = Number(settings.advancePercent || 30);

  if (err && !product) {
    return (
      <div className="container mt-3">
        <div className="alert alert-err">{err}</div>
      </div>
    );
  }
  if (!product) {
    return (
      <div className="container mt-3">
        <div className="panel">Loading product details...</div>
      </div>
    );
  }

  const activePrice = resolveClientSlabPrice(product, qty);
  const priceValid = Number.isFinite(activePrice) && activePrice > 0;
  const numericQuantity = Number(qty);
  const quantityError = getQuantityValidationError(product, qty);
  const lineSubtotal =
    priceValid && Number.isSafeInteger(numericQuantity)
      ? Math.round(activePrice * numericQuantity * 100) / 100
      : 0;
  const estGst = Math.round(((lineSubtotal * product.gstRate) / 100) * 100) / 100;
  const estTotal = Math.round((lineSubtotal + estGst) * 100) / 100;
  const estAdvance = Math.round(estTotal * (advancePercent / 100) * 100) / 100;
  const estBalance = Math.round((estTotal - estAdvance) * 100) / 100;

  const submitReview = async (e) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      await api.post(`/reviews/${product._id}`, {
        rating: Number(reviewForm.rating),
        title: reviewForm.title,
        comment: reviewForm.comment,
      });
      setReviewForm({ rating: 5, title: '', comment: '' });
      setMsg('Review submitted successfully.');
      loadProduct();
    } catch (e2) {
      setErr(e2.response?.data?.error || 'Could not submit review.');
    }
  };

  return (
    <div className="container mt-3">
      <div className="mut mb-2" style={{ fontSize: 12 }}>
        <Link to="/">Home</Link> &gt;{' '}
        <Link to={`/products?category=${encodeURIComponent(product.category)}`}>{product.category}</Link> &gt;{' '}
        <b style={{ color: 'var(--navy)' }}>{product.name}</b>
      </div>

      {err && <div className="alert alert-err">{err}</div>}

      <div className="flex layout-sidebar" style={{ alignItems: 'flex-start', gap: 22 }}>
        {/* Main Product Panel */}
        <div className="panel" style={{ flex: 1 }}>
          <div className="grid-2" style={{ gap: 24, alignItems: 'start' }}>
            {/* Visual Showcase */}
            <div>
              <CategoryImage product={product} className="category-product-detail-image" />
              <div className="grid-3 mt-2" style={{ gap: 8, textAlign: 'center', fontSize: 11, fontWeight: 700, color: 'var(--navy)' }}>
                <div className="panel-soft flex" style={{ padding: 10, borderRadius: 8, justifyContent: 'center', gap: 5 }}>
                  <ShieldCheck size={14} /> FSSAI Certified
                </div>
                <div className="panel-soft flex" style={{ padding: 10, borderRadius: 8, justifyContent: 'center', gap: 5 }}>
                  <FileText size={14} /> GST Tax Invoice
                </div>
                <div className="panel-soft flex" style={{ padding: 10, borderRadius: 8, justifyContent: 'center', gap: 5 }}>
                  <Truck size={14} /> Direct 1P Dispatch
                </div>
              </div>
            </div>

            {/* Product Details & Slabs */}
            <div>
              <div className="flex" style={{ flexWrap: 'wrap' }}>
                <span className="chip chip-navy">{product.category}</span>
                <span className="chip">SKU: {product.sku}</span>
                <span className="chip chip-ok">
                  ● In Stock: {product.stockQty.toLocaleString('en-IN')} {product.unit}
                </span>
              </div>

              <h1 style={{ fontSize: 26, fontWeight: 800, color: 'var(--navy)', marginTop: 10 }}>
                {product.name}
              </h1>
              <div className="mut" style={{ fontSize: 12.5, marginTop: 4 }}>
                Pack Size: <b className="dk">{product.packSize}</b> · HSN {product.hsnCode} · GST {product.gstRate}%
              </div>
              <p className="mt-1" style={{ fontSize: 13.5, color: 'var(--txt)' }}>
                {product.description}
              </p>

              <div className="flex mt-2" style={{ alignItems: 'baseline' }}>
                <span style={{ fontSize: 30, fontWeight: 800, color: 'var(--navy)' }}>
                  {priceValid ? `₹${activePrice}` : 'Pricing unavailable'}
                </span>
                <span className="mut">
                  / {product.unit} (excl. {product.gstRate}% GST)
                </span>
              </div>

              {/* Tiered Wholesale Pricing Cards */}
              <div className="mt-2">
                <div className="label" style={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Tiered Wholesale Slab Pricing
                </div>
                <div className="grid-3" style={{ gap: 10 }}>
                  {product.priceSlabs.map((s, idx) => {
                    const isCurrent =
                      numericQuantity >= s.minQty &&
                      (s.maxQty === null || s.maxQty === undefined || numericQuantity <= s.maxQty);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setQty(String(s.minQty));
                          setQuantityActionError('');
                        }}
                        style={{
                          textAlign: 'center',
                          padding: 12,
                          borderRadius: 10,
                          cursor: 'pointer',
                          border: isCurrent ? '2px solid var(--navy)' : '1px solid var(--line-d)',
                          background: isCurrent ? 'var(--soft-blue)' : '#FFFFFF',
                        }}
                      >
                        <div className="mut" style={{ fontSize: 11, fontWeight: 600 }}>
                          {s.maxQty ? `${s.minQty} – ${s.maxQty}` : `${s.minQty}+`} {product.unit}
                        </div>
                        <div style={{ fontSize: 18, fontWeight: 800, color: isCurrent ? 'var(--navy)' : 'var(--dark)', marginTop: 2 }}>
                          ₹{s.price}
                        </div>
                        <div style={{ fontSize: 10, fontWeight: 700, color: isCurrent ? 'var(--org-d)' : 'var(--mut)' }}>
                          {isCurrent ? 'Active Slab' : 'Click to select'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Qty Stepper + Subtotal */}
              <div
                className="mt-2"
                style={{
                  background: '#F8FAFC',
                  border: '1px solid var(--line)',
                  borderRadius: 12,
                  padding: 16,
                }}
              >
                <div className="between" style={{ gap: 14 }}>
                  <div>
                    <span className="label">
                      Order Quantity (MOQ: {product.moq} {product.unit})
                    </span>
                    <div className="flex">
                      <button
                        type="button"
                        className="btn btn-sm"
                        aria-label="Decrease quantity by one"
                        onClick={() => {
                          const current = Number.isSafeInteger(numericQuantity) ? numericQuantity : 1;
                          setQty(String(Math.max(1, current - 1)));
                          setQuantityActionError('');
                        }}
                      >
                        −
                      </button>
                      <input
                        type="number"
                        className="input"
                        style={{ width: 104, textAlign: 'center', fontWeight: 800 }}
                        min="1"
                        max={product.stockQty}
                        step="1"
                        value={qty}
                        onChange={(e) => {
                          setQty(e.target.value);
                          setQuantityActionError('');
                        }}
                      />
                      <button
                        type="button"
                        className="btn btn-sm"
                        aria-label="Increase quantity by one"
                        onClick={() => {
                          const current = Number.isSafeInteger(numericQuantity) ? numericQuantity : 0;
                          setQty(String(Math.min(Number(product.stockQty), current + 1)));
                          setQuantityActionError('');
                        }}
                      >
                        +
                      </button>
                    </div>
                    {(quantityError || quantityActionError) && (
                      <div className="quantity-inline-error" role="alert">
                        {quantityActionError || quantityError}
                      </div>
                    )}
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div className="mut" style={{ fontSize: 11.5 }}>
                      Estimated Subtotal (Excl. {product.gstRate}% GST)
                    </div>
                    <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--navy)' }}>
                      ₹{lineSubtotal.toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-navy btn-block btn-lg mt-2 add-cart-feedback-button"
                  disabled={Number(product.stockQty) < Number(product.moq) || !priceValid || addPending}
                  onClick={() => {
                    if (quantityError) {
                      setQuantityActionError(quantityError);
                      return;
                    }
                    setAddPending(true);
                    addAction.current
                      .run(async () => {
                        await new Promise((resolve) => window.setTimeout(resolve, 0));
                        const result = addToCart(product, qty);
                        setAddPending(false);
                        if (result?.error) {
                          setAddSucceeded(false);
                          setQuantityActionError(result.error);
                          return;
                        }
                        setQuantityActionError('');
                        setAddSucceeded(true);
                        clearTimeout(addFeedbackTimer.current);
                        addFeedbackTimer.current = setTimeout(() => setAddSucceeded(false), 1600);
                      })
                      .catch(() => {
                        setAddPending(false);
                        setAddSucceeded(false);
                        setQuantityActionError('Could not add this product. Please try again.');
                      });
                  }}
                >
                  {addPending
                    ? 'Adding…'
                    : addSucceeded ? (
                        <>
                          Added <Check size={16} strokeWidth={2.5} />
                        </>
                      )
                    : Number(product.stockQty) < Number(product.moq)
                    ? 'Out of Stock'
                    : !priceValid
                    ? 'Contact us for pricing'
                    : quantityError
                    ? 'Check quantity and MOQ'
                    : `Add to Cart — ₹${lineSubtotal.toLocaleString('en-IN')} + GST`}
                </button>
              </div>

              {/* Payment Plan */}
              <div className="split-now mt-2">
                <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--org-d)', letterSpacing: '0.05em' }}>
                  BULKSETU {advancePercent} / {100 - advancePercent} SPLIT PAYMENT PLAN
                </div>
                <p style={{ fontSize: 12.5, marginTop: 4 }}>
                  Pay <b>{advancePercent}% advance (₹{estAdvance.toLocaleString('en-IN')})</b> upfront via Razorpay to submit your order request. Once Admin approves, the remaining{' '}
                  <b>{100 - advancePercent}% (₹{estBalance.toLocaleString('en-IN')})</b> unlocks for payment before or after delivery.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Direct 1P BulkSetu Fulfillment Sidebar */}
        <aside className="panel summary-col" style={{ width: 295, flexShrink: 0 }}>
          <span className="chip chip-navy">DIRECT 1P FULFILLMENT</span>
          <h3 style={{ fontSize: 16, fontWeight: 800, color: 'var(--navy)', marginTop: 8 }}>
            {settings.businessName || 'BulkSetu Private Limited'}
          </h3>
          <div className="mut" style={{ fontSize: 12, marginTop: 2 }}>
            Dispatched from {settings.address || 'Kasna, Greater Noida, Uttar Pradesh - 201310, India'}
          </div>
          <div className="flex mt-2" style={{ flexWrap: 'wrap' }}>
            <span className="chip chip-ok">Direct Seller</span>
            <span className="chip">
              {product.ratingAvg || 'New'} <Star size={11} fill="currentColor" aria-hidden="true" /> ({product.ratingCount})
            </span>
          </div>
          <div className="mut mt-2" style={{ fontSize: 12.5, lineHeight: 1.7 }}>
            <b className="dk">Grade:</b> {product.specs?.grade}
            <br />
            <b className="dk">Shelf Life:</b> {product.specs?.shelfLife}
            <br />
            <b className="dk">Packaging:</b> {product.specs?.packaging}
          </div>
          <div className="mt-2" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {(product.certifications || []).map((c) => (
              <span key={c} className="chip">
                {c}
              </span>
            ))}
          </div>
        </aside>
      </div>

      {/* Tabs: Reviews / Specs / Returns */}
      <div className="panel mt-3">
        <div className="flex mb-2" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 12, flexWrap: 'wrap' }}>
          {['reviews', 'specs', 'returns'].map((t) => (
            <button
              key={t}
              type="button"
              className={`btn btn-sm ${tab === t ? 'btn-navy' : ''}`}
              onClick={() => setTab(t)}
            >
              {t === 'reviews'
                ? `Buyer Reviews (${reviews.length})`
                : t === 'specs'
                ? 'Specifications & GST'
                : 'Cancellation & Return Policy'}
            </button>
          ))}
        </div>

        {tab === 'reviews' && (
          <div className="grid-2">
            <div>
              <h3 className="mb-2" style={{ fontSize: 15, fontWeight: 800, color: 'var(--navy)' }}>
                Verified Buyer Reviews
              </h3>
              {reviews.length === 0 ? (
                <p className="mut">No reviews yet. Be the first buyer to review this wholesale item.</p>
              ) : (
                reviews.map((r) => (
                  <div key={r._id} style={{ padding: '12px 0', borderBottom: '1px dashed var(--line)' }}>
                    <div className="between">
                      <b className="dk">{r.title}</b>
                      <span className="chip chip-org" aria-label={`${r.rating} out of 5 stars`}>
                        {Array.from({ length: r.rating }).map((_, idx) => (
                          <Star key={idx} size={11} fill="currentColor" aria-hidden="true" />
                        ))}
                      </span>
                    </div>
                    <div className="mut flex" style={{ fontSize: 11.5, gap: 5, flexWrap: 'wrap' }}>
                      <span>{r.businessName}</span>
                      {r.verifiedPurchase && (
                        <span className="flex" style={{ gap: 3, color: 'var(--ok)', fontWeight: 600 }}>
                          · <BadgeCheck size={13} /> Verified Buyer
                        </span>
                      )}
                      <span>· {new Date(r.createdAt).toLocaleDateString('en-IN')}</span>
                    </div>
                    <p className="mt-1" style={{ fontSize: 13 }}>
                      {r.comment}
                    </p>
                  </div>
                ))
              )}
            </div>

            <div>
              <h3 className="mb-2" style={{ fontSize: 15, fontWeight: 800, color: 'var(--navy)' }}>
                Write a Product Review
              </h3>
              {msg && <div className="alert alert-ok">{msg}</div>}
              {user ? (
                <form onSubmit={submitReview} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div>
                    <label className="label">Rating</label>
                    <select
                      className="input"
                      value={reviewForm.rating}
                      onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}
                    >
                      <option value={5}>5 ★ — Excellent Wholesale Quality</option>
                      <option value={4}>4 ★ — Good</option>
                      <option value={3}>3 ★ — Average</option>
                      <option value={2}>2 ★ — Below Expectations</option>
                      <option value={1}>1 ★ — Poor</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">Review Headline</label>
                    <input
                      className="input"
                      required
                      minLength={3}
                      placeholder="e.g. Clean grains, accurate bag weight"
                      value={reviewForm.title}
                      onChange={(e) => setReviewForm({ ...reviewForm, title: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label">Your Review</label>
                    <textarea
                      className="input"
                      rows={3}
                      required
                      minLength={5}
                      placeholder="Share quality, packaging, and value feedback..."
                      value={reviewForm.comment}
                      onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                    />
                  </div>
                  <button type="submit" className="btn btn-navy">
                    Submit Review
                  </button>
                </form>
              ) : (
                <p className="mut">
                  Please{' '}
                  <Link to="/account" style={{ color: 'var(--navy)', fontWeight: 700, textDecoration: 'underline' }}>
                    log in
                  </Link>{' '}
                  to submit a review.
                </p>
              )}
            </div>
          </div>
        )}

        {tab === 'specs' && (
          <div style={{ fontSize: 13.5, lineHeight: 1.85 }}>
            <b>HSN Code:</b> {product.hsnCode} · <b>GST Rate:</b> {product.gstRate}% (Auto split into CGST+SGST for{' '}
            {settings.state || 'Uttar Pradesh'} or IGST for other states)
            <br />
            <b>Pack Size:</b> {product.packSize} · <b>MOQ:</b> {product.moq} {product.unit}
            <br />
            <b>Sold &amp; Fulfilled By:</b> {settings.businessName || 'BulkSetu Private Limited'} (
            {settings.address || 'Kasna, Greater Noida, Uttar Pradesh - 201310, India'})
          </div>
        )}

        {tab === 'returns' && (
          <div style={{ fontSize: 13.5, lineHeight: 1.85 }}>
            • <b>Cancellation:</b> Free 100% refund of your advance payment if cancelled from My Orders before Admin approval/dispatch.
            <br />• <b>Returns &amp; Disputes:</b> Raise a return/dispute request within 24–48 hours of delivery in My Orders for damaged, short-weight, or incorrect items. Approved refunds are credited within 5–7 business days to your original Razorpay payment method.
            <br />
            <Link to="/refund-policy" style={{ color: 'var(--navy-royal)', fontWeight: 700, textDecoration: 'underline' }}>
              Read full Refund, Cancellation &amp; Dispute Policy →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
