import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import CategoryImage from './CategoryImage';
import { getQuantityValidationError } from '../utils/quantityValidation';
import { createSingleFlight } from '../utils/cartAdd';

export default function ProductCard({ product }) {
  const { addToCart } = useCart();
  const [quantity, setQuantity] = useState('1');
  const [feedback, setFeedback] = useState(null);
  const [pending, setPending] = useState(false);
  const [added, setAdded] = useState(false);
  const addAction = useRef(null);
  const feedbackTimer = useRef(null);
  if (!addAction.current) addAction.current = createSingleFlight();

  useEffect(() => () => clearTimeout(feedbackTimer.current), []);
  const slabs = [...(product.priceSlabs || [])].sort((a, b) => a.price - b.price);
  const bestSlab = slabs[0];

  return (
    <div className="pcard">
      <Link to={`/p/${product.slug}`} className="pcard-thumb">
        <CategoryImage product={product} />
        <span className="sku-tag">{product.sku}</span>
        <span className="product-card-caption">
          <span className="product-card-name">{product.name}</span>
          <span className="product-card-category">{product.category}</span>
        </span>
      </Link>
      <div className="pcard-body">
        <Link to={`/p/${product.slug}`} className="pcard-title">
          {product.name}
        </Link>
        <div className="mut" style={{ fontSize: 11.5 }}>
          {product.packSize} · {product.supplierLocation}
        </div>
        <div className="flex" style={{ flexWrap: 'wrap' }}>
          <span className="pcard-price">
            ₹{product.basePrice}
            <span className="mut" style={{ fontSize: 11, fontWeight: 600 }}>
              /{product.unit}
            </span>
          </span>
          {bestSlab && bestSlab.price < product.basePrice && (
            <span className="chip chip-navy">
              ₹{bestSlab.price} @ {bestSlab.minQty}+ {product.unit}
            </span>
          )}
        </div>
        <div className="flex mut" style={{ fontSize: 11 }}>
          <span>GST {product.gstRate}%</span>
          <span>·</span>
          <span>{product.ratingCount > 0 ? `${product.ratingAvg} ★ (${product.ratingCount})` : 'Wholesale Grade'}</span>
        </div>
        <div className="between mt-1" style={{ marginTop: 'auto', paddingTop: 6 }}>
          <span className="chip">
            MOQ {product.moq} {product.unit}
          </span>
          <label className="quick-quantity">
            Qty
            <input
              type="number"
              className="input"
              aria-label={`Quantity for ${product.name}`}
              min="1"
              max={product.stockQty}
              step="1"
              value={quantity}
              onChange={(event) => {
                setQuantity(event.target.value);
                setFeedback(null);
              }}
            />
          </label>
          <button
            type="button"
            className="btn btn-navy btn-sm add-cart-feedback-button"
            disabled={Number(product.stockQty) < Number(product.moq) || pending}
            onClick={() => {
              const error = getQuantityValidationError(product, quantity);
              if (error) {
                setFeedback({ error });
                return;
              }
              setPending(true);
              addAction.current.run(async () => {
                await new Promise((resolve) => window.setTimeout(resolve, 0));
                const result = addToCart(product, quantity);
                setPending(false);
                if (result?.error) {
                  setAdded(false);
                  setFeedback({ error: result.error });
                  return;
                }
                setAdded(true);
                setFeedback({ message: `${quantity} ${product.unit} added.` });
                clearTimeout(feedbackTimer.current);
                feedbackTimer.current = setTimeout(() => {
                  setAdded(false);
                  setFeedback(null);
                }, 1600);
              }).catch(() => {
                setPending(false);
                setAdded(false);
                setFeedback({ error: 'Could not add this product. Please try again.' });
              });
            }}
          >
            {Number(product.stockQty) < Number(product.moq) ? 'Out of Stock' : pending ? 'Adding…' : added ? 'Added ✓' : 'Add'}
          </button>
        </div>
        {feedback && (
          <p className={feedback.error ? 'quantity-feedback error' : 'quantity-feedback success'} role={feedback.error ? 'alert' : 'status'}>
            {feedback.error || feedback.message}
          </p>
        )}
      </div>
    </div>
  );
}
