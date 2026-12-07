import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, X } from 'lucide-react';
import api from '../api/client';
import CategoryImage from '../components/CategoryImage';
import { useCart, resolveClientSlabPrice } from '../context/CartContext';
import { useStoreSettings } from '../context/StoreSettingsContext';
import { getCartQuantityErrors, getQuantityValidationError } from '../utils/quantityValidation';

export default function Cart() {
  const { items, updateQty, removeFromCart } = useCart();
  const { settings } = useStoreSettings();
  const navigate = useNavigate();
  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState('');
  const quantityErrors = getCartQuantityErrors(items);

  useEffect(() => {
    if (items.length === 0 || quantityErrors.length) {
      setPreview(null);
      setPreviewError('');
      return;
    }
    setPreview(null);
    setPreviewError('');
    api
      .post('/orders/preview', {
        items: items.map((i) => ({ productId: i.product._id, quantity: Number(i.quantity) })),
        buyerState: settings.state || 'Uttar Pradesh',
        deliverySpeed: 'standard',
      })
      .then((r) => setPreview(r.data.summary))
      .catch((e) => setPreviewError(e.response?.data?.error || 'Could not validate current stock and pricing.'));
  }, [items, quantityErrors.length, settings.state]);

  if (items.length === 0) {
    return (
      <div className="container mt-3">
        <div className="panel" style={{ textAlign: 'center', padding: 48 }}>
          <h2 style={{ fontSize: 22, fontWeight: 800, color: 'var(--navy)' }}>Your Bulk Cart is Empty</h2>
          <p className="mut mt-1">Browse our wholesale staples with automatic bulk slab discounts.</p>
          <Link to="/products" className="btn btn-org mt-2">
            Browse Wholesale Catalog
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container mt-3">
      <div className="mut mb-2" style={{ fontSize: 12 }}>
        <Link to="/">Home</Link> &gt; <b style={{ color: 'var(--navy)' }}>Bulk Cart ({items.length} items)</b>
      </div>

      <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--navy)', marginBottom: 14 }}>
        Bulk Cart &amp; Checkout
      </h1>

      <div className="checkout-steps">
        <div className="checkout-step active">1. Review Cart</div>
        <div className="checkout-step">2. GST &amp; Delivery</div>
        <div className="checkout-step">3. Confirm Details</div>
        <div className="checkout-step">4. Razorpay Advance Payment</div>
      </div>

      <div className="flex layout-sidebar" style={{ alignItems: 'flex-start', gap: 22 }}>
        {/* Cart Items Table */}
        <div style={{ flex: 1, minWidth: 0 }}>
          {previewError && (
            <div className="alert alert-err" role="alert">
              {previewError}
            </div>
          )}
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
                  const line =
                    Number.isFinite(rate) && validQuantity ? Math.round(rate * quantityNumber * 100) / 100 : 0;
                  const quantityError = getQuantityValidationError(product, quantity);
                  return (
                    <tr key={product._id}>
                      <td>
                        <div className="cart-product">
                          <CategoryImage product={product} className="category-image-cart" />
                          <div>
                            <Link to={`/p/${product.slug}`} style={{ fontWeight: 700, color: 'var(--navy)' }}>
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
                            onClick={() =>
                              updateQty(product._id, String(Math.max(1, (validQuantity ? quantityNumber : 1) - 1)))
                            }
                          >
                            −
                          </button>
                          <input
                            type="number"
                            className="input"
                            style={{ width: 82, textAlign: 'center', fontWeight: 700 }}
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
                            onClick={() =>
                              updateQty(
                                product._id,
                                String(Math.min(Number(product.stockQty), (validQuantity ? quantityNumber : 0) + 1))
                              )
                            }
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
                      <td style={{ textAlign: 'right', fontWeight: 800, color: 'var(--navy)' }}>
                        {validQuantity ? `₹${line.toLocaleString('en-IN')}` : '—'}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ color: 'var(--err)' }}
                          aria-label={`Remove ${product.name}`}
                          onClick={() => removeFromCart(product._id)}
                        >
                          <X size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="between mt-2">
            {quantityErrors.length ? (
              <span className="chip chip-org">
                Fix {quantityErrors.length} quantity issue{quantityErrors.length === 1 ? '' : 's'} to continue
              </span>
            ) : (
              <span className="chip chip-ok">
                <CheckCircle2 size={13} /> All items meet MOQ
              </span>
            )}
            <Link to="/products" style={{ color: 'var(--navy)', fontWeight: 700, fontSize: 13 }}>
              + Add more wholesale items
            </Link>
          </div>
        </div>

        {/* Order Summary Sidebar */}
        <aside className="panel summary-col" style={{ width: 360, flexShrink: 0 }}>
          <h3 className="mb-2" style={{ fontSize: 16, fontWeight: 800, color: 'var(--navy)' }}>
            Order Summary
          </h3>
          {quantityErrors.length ? (
            <div className="alert alert-err" role="alert">
              Fix the highlighted quantities before proceeding to checkout.
            </div>
          ) : preview ? (
            <>
              <div className="between mb-2" style={{ fontSize: 13 }}>
                <span>Taxable Subtotal</span>
                <b>₹{preview.subtotal.toLocaleString('en-IN')}</b>
              </div>
              <div className="between mb-2" style={{ fontSize: 13 }}>
                <span>Estimated GST</span>
                <b>₹{preview.totalGst.toLocaleString('en-IN')}</b>
              </div>
              <div className="between mb-2" style={{ fontSize: 13 }}>
                <span>Bulk Freight Delivery</span>
                <b style={{ color: preview.deliveryFee === 0 ? 'var(--ok)' : 'var(--dark)' }}>
                  {preview.deliveryFee === 0 ? 'FREE' : `₹${preview.deliveryFee.toLocaleString('en-IN')}`}
                </b>
              </div>
              <div
                className="between"
                style={{
                  borderTop: '1px solid var(--line)',
                  paddingTop: 12,
                  marginTop: 8,
                  fontSize: 17,
                  fontWeight: 800,
                  color: 'var(--navy)',
                }}
              >
                <span>Order Total (incl. GST)</span>
                <span>₹{preview.grandTotal.toLocaleString('en-IN')}</span>
              </div>

              <div className="mt-2" style={{ borderTop: '1px dashed var(--line-d)', paddingTop: 12 }}>
                <div className="mut" style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em' }}>
                  HOW YOU PAY — {preview.advancePercent} / {preview.balancePercent} SPLIT
                </div>
                <div className="split-now mt-1">
                  <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--org-d)' }}>
                    NOW · {preview.advancePercent}% ADVANCE VIA RAZORPAY
                  </div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--navy)' }}>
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
                  <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--dark)' }}>
                    ₹{preview.balanceAmount.toLocaleString('en-IN')}
                  </div>
                  <div className="mut" style={{ fontSize: 11 }}>
                    Unlocks once Admin approves — payable before or after delivery
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-org btn-block btn-lg mt-2"
                disabled={quantityErrors.length > 0}
                onClick={() => navigate('/checkout')}
              >
                Proceed to Checkout — Pay ₹{preview.advanceAmount.toLocaleString('en-IN')}
              </button>
            </>
          ) : (
            <p className="mut">{previewError || 'Calculating bulk slabs & GST...'}</p>
          )}
        </aside>
      </div>
    </div>
  );
}
