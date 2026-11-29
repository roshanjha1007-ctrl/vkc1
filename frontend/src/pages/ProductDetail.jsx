import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCart, resolveClientSlabPrice, quantityIncrement, normalizeCartQuantity } from '../context/CartContext';
import CategoryImage from '../components/CategoryImage';

export default function ProductDetail() {
  const { slug } = useParams();
  const { user } = useAuth();
  const { addToCart } = useCart();
  const navigate = useNavigate();

  const [product, setProduct] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [qty, setQty] = useState(100);
  const [tab, setTab] = useState('reviews');
  const [reviewForm, setReviewForm] = useState({ rating: 5, title: '', comment: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadProduct = async () => {
    try {
      const { data } = await api.get(`/products/${slug}`);
      setProduct(data.product);
      setReviews(data.reviews || []);
      setQty(normalizeCartQuantity(data.product, data.product.moq));
    } catch {
      setErr('Product not found.');
    }
  };

  useEffect(() => {
    loadProduct();
  }, [slug]);

  if (err) {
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
  const priceValid = Number.isFinite(activePrice);
  const quantityStep = quantityIncrement(product);
  const lineSubtotal = priceValid ? Math.round(activePrice * qty * 100) / 100 : 0;
  const estGst = Math.round(((lineSubtotal * product.gstRate) / 100) * 100) / 100;
  const estTotal = Math.round((lineSubtotal + estGst) * 100) / 100;
  const estAdvance = Math.round(estTotal * 0.4 * 100) / 100;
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
        <Link to="/">Home</Link> /{' '}
        <Link to={`/products?category=${encodeURIComponent(product.category)}`}>{product.category}</Link> /{' '}
        <b className="dk">{product.name}</b>
      </div>

      <div className="flex layout-sidebar" style={{ alignItems: 'flex-start', gap: 22 }}>
        {/* Main Product Column */}
        <div className="panel" style={{ flex: 1 }}>
          <CategoryImage product={product} className="category-product-detail-image" />
          <div className="flex" style={{ flexWrap: 'wrap' }}>
            <span className="chip chip-navy">SKU: {product.sku}</span>
            <span className="chip">{product.category}</span>
            <span className="chip">HSN {product.hsnCode} · GST {product.gstRate}%</span>
            <span className="chip chip-ok">In Stock: {product.stockQty.toLocaleString('en-IN')} {product.unit}</span>
          </div>

          <h1 className="dk mt-1" style={{ fontSize: 24, fontWeight: 900 }}>
            {product.name}
          </h1>
          <p className="mut mt-1">{product.description}</p>

          <div className="flex mt-2" style={{ alignItems: 'baseline' }}>
            <span style={{ fontSize: 30, fontWeight: 900, color: 'var(--dark)' }}>{priceValid ? `₹${activePrice}` : 'Pricing unavailable'}</span>
            <span className="mut">/ {product.unit} (excl. {product.gstRate}% GST)</span>
          </div>

          {/* Quantity Price Slabs Table */}
          <table className="table mt-2" style={{ border: '1px solid var(--line)' }}>
            <thead>
              <tr>
                <th>Quantity Slab</th>
                <th>Wholesale Rate / {product.unit}</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {product.priceSlabs.map((s, idx) => {
                const isCurrent =
                  qty >= s.minQty && (s.maxQty === null || s.maxQty === undefined || qty <= s.maxQty);
                return (
                  <tr key={idx} className={isCurrent ? 'highlight' : ''}>
                    <td>
                      {s.maxQty ? `${s.minQty} — ${s.maxQty} ${product.unit}` : `${s.minQty}+ ${product.unit}`}
                    </td>
                    <td>₹{s.price}</td>
                    <td>{isCurrent ? <span className="chip chip-navy">Active Slab</span> : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Quantity Selector */}
          <div className="flex mt-2" style={{ flexWrap: 'wrap', gap: 14 }}>
            <div>
              <span className="label">Pack Size</span>
              <span className="chip">{product.packSize}</span>
            </div>
            <div>
              <span className="label">Order Quantity (MOQ: {product.moq} {product.unit})</span>
              <div className="flex">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setQty((q) => normalizeCartQuantity(product, q - quantityStep))}
                >
                  − {quantityStep}
                </button>
                <input
                  type="number"
                  className="input"
                  style={{ width: 110, textAlign: 'center', fontWeight: 800 }}
                  min={product.moq}
                  max={product.stockQty}
                  step={quantityStep}
                  value={qty}
                  onChange={(e) => setQty(normalizeCartQuantity(product, Number(e.target.value)))}
                />
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setQty((q) => normalizeCartQuantity(product, q + quantityStep))}
                >
                  + {quantityStep}
                </button>
              </div>
            </div>
          </div>

          <div className="flex mt-2" style={{ flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-navy"
              disabled={Number(product.stockQty) < Number(product.moq) || !priceValid}
              onClick={() => {
                addToCart(product, qty);
                navigate('/cart');
              }}
            >
              {Number(product.stockQty) < Number(product.moq) ? 'Out of Stock' : !priceValid ? 'Contact us for pricing' : `Add to Cart — ₹${lineSubtotal.toLocaleString('en-IN')} + GST`}
            </button>
          </div>

          {/* 40/60 Payment Plan Callout */}
          <div className="split-now mt-2">
            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--org-d)', letterSpacing: 1 }}>
              BULKSETU 40 / 60 PAYMENT PLAN
            </div>
            <p style={{ fontSize: 13, marginTop: 4 }}>
              Pay <b>40% advance (₹{estAdvance.toLocaleString('en-IN')})</b> upfront via Razorpay to submit your order request to Admin. Once Admin approves, the remaining{' '}
              <b>60% (₹{estBalance.toLocaleString('en-IN')})</b> unlocks so you can pay before or after delivery.
            </p>
          </div>
        </div>

        {/* Supplier Info Card */}
        <aside className="panel summary-col" style={{ width: 290, flexShrink: 0 }}>
          <b className="dk" style={{ fontSize: 15 }}>
            {product.supplierName}
          </b>
          <div className="mut" style={{ fontSize: 12 }}>
            {product.supplierLocation} · {product.supplierType}
          </div>
          <div className="flex mt-1" style={{ flexWrap: 'wrap' }}>
            {product.verifiedSupplier && <span className="chip chip-navy">✓ Verified Supplier</span>}
            <span className="chip">{product.ratingAvg || 'New'} ★ ({product.ratingCount})</span>
          </div>
          <div className="mut mt-2" style={{ fontSize: 12, lineHeight: 1.6 }}>
            Grade: {product.specs?.grade}
            <br />
            Shelf Life: {product.specs?.shelfLife}
            <br />
            Packaging: {product.specs?.packaging}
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
        <div className="flex mb-2" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 10 }}>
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
              <h3 className="dk mb-2" style={{ fontSize: 15 }}>
                Verified Buyer Reviews
              </h3>
              {reviews.length === 0 ? (
                <p className="mut">No reviews yet. Be the first buyer to review this wholesale item.</p>
              ) : (
                reviews.map((r) => (
                  <div
                    key={r._id}
                    style={{ padding: '12px 0', borderBottom: '1px dashed var(--line)' }}
                  >
                    <div className="between">
                      <b className="dk">{r.title}</b>
                      <span className="chip chip-org">{'★'.repeat(r.rating)}</span>
                    </div>
                    <div className="mut" style={{ fontSize: 11.5 }}>
                      {r.businessName} {r.verifiedPurchase && '· ✓ Verified Buyer'} ·{' '}
                      {new Date(r.createdAt).toLocaleDateString('en-IN')}
                    </div>
                    <p className="mt-1" style={{ fontSize: 13 }}>
                      {r.comment}
                    </p>
                  </div>
                ))
              )}
            </div>

            <div>
              <h3 className="dk mb-2" style={{ fontSize: 15 }}>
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
                  Please <Link to="/account" style={{ color: 'var(--navy)', fontWeight: 700 }}>log in</Link> to submit a review.
                </p>
              )}
            </div>
          </div>
        )}

        {tab === 'specs' && (
          <div style={{ fontSize: 13.5, lineHeight: 1.8 }}>
            <b>HSN Code:</b> {product.hsnCode} · <b>GST Rate:</b> {product.gstRate}% (Auto split into CGST+SGST for intra-state or IGST for inter-state orders)
            <br />
            <b>Pack Size:</b> {product.packSize} · <b>MOQ:</b> {product.moq} {product.unit}
            <br />
            <b>Supplier:</b> {product.supplierName} ({product.supplierLocation})
          </div>
        )}

        {tab === 'returns' && (
          <div style={{ fontSize: 13.5, lineHeight: 1.8 }}>
            • <b>Cancellation:</b> Buyers may request cancellation before delivery directly from My Orders. Once approved by Admin, any paid amount is refunded via Razorpay.
            <br />• <b>Returns:</b> Delivered or completed orders with quality or weight discrepancies are eligible for Return Requests in My Orders. Admin reviews and processes Razorpay refunds.
          </div>
        )}
      </div>
    </div>
  );
}
