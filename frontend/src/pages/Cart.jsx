import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/client';
import CategoryImage from '../components/CategoryImage';
import { useCart, resolveClientSlabPrice } from '../context/CartContext';
import { getCartQuantityErrors, getQuantityValidationError } from '../utils/quantityValidation';

export default function Cart() {
  const { items, updateQty, removeFromCart } = useCart();
  const navigate = useNavigate();
  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState('');
  const quantityErrors = getCartQuantityErrors(items);

  useEffect(() => {
    if (items.length === 0) {
      setPreview(null);
      setPreviewError('');
      return;
    }
    if (quantityErrors.length) {
      setPreview(null);
      setPreviewError('');
      return;
    }
    setPreview(null);
    setPreviewError('');
    api
      .post('/orders/preview', {
        items: items.map((i) => ({ productId: i.product._id, quantity: Number(i.quantity) })),
        buyerState: 'Maharashtra',
        deliverySpeed: 'standard',
      })
      .then((r) => setPreview(r.data.summary))
      .catch((e) => setPreviewError(e.response?.data?.error || 'Could not validate current stock and pricing.'));
  }, [items, quantityErrors.length]);

  if (items.length === 0) {
    return (
      <div className="container mt-3">
        <div className="panel" style={{ textAlign: 'center', padding: 40 }}>
          <h2 className="dk">Your Bulk Cart is Empty</h2>
          <p className="mut mt-1">Browse our wholesale staples with automatic bulk slab discounts.</p>
          <Link to="/products" className="btn btn-navy mt-2">
            Browse Wholesale Catalog
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container mt-3">
      <div className="mut mb-2" style={{ fontSize: 12 }}>
        <Link to="/">Home</Link> / <b className="dk">My Cart ({items.length} items)</b>
      </div>

      <div className="flex layout-sidebar" style={{ alignItems: 'flex-start', gap: 22 }}>
        {/* Cart Items Table */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="dk mb-2" style={{ fontSize: 20, fontWeight: 900 }}>
            My Cart ({items.length} bulk items)
          </h1>
          {previewError && <div className="alert alert-err" role="alert">{previewError}</div>}
          <div className="panel" style={{ padding: 0, overflowX: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Quantity</th>
                  <th>Slab Rate</th>
                  <th>GST</th>
                  <th style={{ textAlign: 'right' }}>Taxable Amt</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {items.map(({ product, quantity }) => {
                  const rate = resolveClientSlabPrice(product, quantity);
                  const quantityNumber = Number(quantity);
                  const validQuantity = Number.isSafeInteger(quantityNumber) && quantityNumber > 0;
                  const line = Number.isFinite(rate) && validQuantity ? Math.round(rate * quantityNumber * 100) / 100 : 0;
                  const quantityError = getQuantityValidationError(product, quantity);
                  return (
                    <tr key={product._id}>
                      <td>
                        <div className="cart-product">
                          <CategoryImage product={product} className="category-image-cart" />
                          <div>
                            <Link to={`/p/${product.slug}`} className="dk" style={{ fontWeight: 800 }}>
                              {product.name}
                            </Link>
                            <div className="mut" style={{ fontSize: 11.5 }}>
                              {product.packSize} · MOQ {product.moq} {product.unit}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="flex">
                          <button
                            type="button"
                            className="btn btn-sm"
                            aria-label={`Decrease ${product.name} quantity`}
                            onClick={() => updateQty(product._id, String(Math.max(1, (validQuantity ? quantityNumber : 1) - 1)))}
                          >
                            −
                          </button>
                          <input
                            type="number"
                            className="input"
                            style={{ width: 82, textAlign: 'center' }}
                            min="1"
                            max={product.stockQty}
                            step="1"
                            value={quantity ?? ''}
                            aria-invalid={Boolean(quantityError)}
                            aria-describedby={quantityError ? `quantity-error-${product._id}` : undefined}
                            onChange={(e) => updateQty(product._id, e.target.value)}
                          />
                          <button
                            type="button"
                            className="btn btn-sm"
                            aria-label={`Increase ${product.name} quantity`}
                            onClick={() => updateQty(product._id, String(Math.min(Number(product.stockQty), (validQuantity ? quantityNumber : 0) + 1)))}
                          >
                            +
                          </button>
                        </div>
                        {quantityError && (
                          <div id={`quantity-error-${product._id}`} className="quantity-inline-error" role="alert">
                            {quantityError}
                          </div>
                        )}
                      </td>
                      <td>
                        <b>{Number.isFinite(rate) ? `₹${rate}` : 'Unavailable'}</b>/{product.unit}
                      </td>
                      <td>{product.gstRate}%</td>
                      <td style={{ textAlign: 'right', fontWeight: 800 }} className="dk">
                        {validQuantity ? `₹${line.toLocaleString('en-IN')}` : '—'}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => removeFromCart(product._id)}
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="between mt-2">
            {quantityErrors.length
              ? <span className="chip chip-org">Fix {quantityErrors.length} quantity issue{quantityErrors.length === 1 ? '' : 's'} to continue</span>
              : <span className="chip chip-ok">✓ All items meet MOQ</span>}
            <Link to="/products" style={{ color: 'var(--navy)', fontWeight: 700, fontSize: 13 }}>
              + Add more staples
            </Link>
          </div>
        </div>

        {/* Summary & payment split preview (No coupons) */}
        <aside className="panel summary-col" style={{ width: 350, flexShrink: 0 }}>
          <h3 className="dk mb-2" style={{ fontSize: 16, fontWeight: 900 }}>
            Order Summary
          </h3>
          {quantityErrors.length ? (
            <div className="alert alert-err" role="alert">
              Fix the highlighted quantities before proceeding to checkout.
            </div>
          ) : preview ? (
            <>
              <div className="between mb-2">
                <span>Taxable Subtotal</span>
                <b>₹{preview.subtotal.toLocaleString('en-IN')}</b>
              </div>
              <div className="between mb-2">
                <span>Estimated GST</span>
                <b>₹{preview.totalGst.toLocaleString('en-IN')}</b>
              </div>
              <div className="between mb-2">
                <span>Bulk Freight Delivery</span>
                <b>{preview.deliveryFee === 0 ? 'FREE' : `₹${preview.deliveryFee.toLocaleString('en-IN')}`}</b>
              </div>
              <div
                className="between"
                style={{
                  borderTop: '1px solid var(--line)',
                  paddingTop: 10,
                  marginTop: 8,
                  fontSize: 16,
                  fontWeight: 900,
                  color: 'var(--dark)',
                }}
              >
                <span>Order Total (incl. GST)</span>
                <span>₹{preview.grandTotal.toLocaleString('en-IN')}</span>
              </div>

              <div className="mt-2" style={{ borderTop: '1px dashed var(--line)', paddingTop: 12 }}>
                <div className="mut" style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: 1 }}>
                  HOW YOU PAY — {preview.advancePercent} / {preview.balancePercent} SPLIT
                </div>
                <div className="split-now mt-1">
                  <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--org-d)' }}>
                    NOW · {preview.advancePercent}% ADVANCE VIA RAZORPAY
                  </div>
                  <div style={{ fontSize: 19, fontWeight: 900, color: 'var(--dark)' }}>
                    ₹{preview.advanceAmount.toLocaleString('en-IN')}
                  </div>
                  <div className="mut" style={{ fontSize: 11 }}>
                    Submits your order request to Admin
                  </div>
                </div>
                <div className="split-later mt-1">
                  <div className="mut" style={{ fontSize: 10, fontWeight: 800 }}>
                    AFTER ADMIN APPROVAL · {preview.balancePercent}% BALANCE
                  </div>
                  <div style={{ fontSize: 19, fontWeight: 900, color: 'var(--dark)' }}>
                    ₹{preview.balanceAmount.toLocaleString('en-IN')}
                  </div>
                  <div className="mut" style={{ fontSize: 11 }}>
                    Unlocks once Admin approves — payable before or after delivery
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-org btn-block mt-2"
                disabled={quantityErrors.length > 0}
                onClick={() => navigate('/checkout')}
              >
                Proceed to Checkout — Pay ₹{preview.advanceAmount.toLocaleString('en-IN')}
              </button>
            </>
          ) : (
            <p className="mut">{previewError || 'Calculating bulk slabs &amp; GST...'}</p>
          )}
        </aside>
      </div>
    </div>
  );
}
