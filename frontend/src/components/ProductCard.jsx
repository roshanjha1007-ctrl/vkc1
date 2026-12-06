import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Plus, Star } from 'lucide-react';
import { useCart } from '../context/CartContext';
import CategoryImage from './CategoryImage';
import { getQuantityValidationError } from '../utils/quantityValidation';
import { createSingleFlight } from '../utils/cartAdd';

export default function ProductCard({ product }) {
  const { addToCart, notifyCartError } = useCart();
  const [quantity, setQuantity] = useState(String(product.moq || 1));
  const [pending, setPending] = useState(false);
  const [added, setAdded] = useState(false);
  const addAction = useRef(null);
  const feedbackTimer = useRef(null);
  if (!addAction.current) addAction.current = createSingleFlight();

  useEffect(() => () => clearTimeout(feedbackTimer.current), []);
  const slabs = [...(product.priceSlabs || [])].sort((a, b) => a.price - b.price);
  const bestSlab = slabs[0];
  const unavailable = Number(product.stockQty) < Number(product.moq);

  const handleAdd = () => {
    const error = getQuantityValidationError(product, quantity);
    if (error) {
      notifyCartError(error);
      return;
    }
    setPending(true);
    addAction.current
      .run(async () => {
        await new Promise((resolve) => window.setTimeout(resolve, 0));
        const result = addToCart(product, quantity);
        setPending(false);
        if (result?.error) {
          setAdded(false);
          notifyCartError(result.error);
          return;
        }
        setAdded(true);
        clearTimeout(feedbackTimer.current);
        feedbackTimer.current = setTimeout(() => setAdded(false), 1600);
      })
      .catch(() => {
        setPending(false);
        setAdded(false);
        notifyCartError('Could not add this product. Please try again.');
      });
  };

  return (
    <div className="pcard">
      <Link to={`/p/${product.slug}`} className="pcard-thumb">
        <CategoryImage product={product} className="product-card-photo" />
        <span className="sku-tag">{product.sku}</span>
        <span className="cat-tag">{product.category}</span>
        <span className="product-card-name">{product.name}</span>
      </Link>
      <div className="pcard-body">
        <Link to={`/p/${product.slug}`} className="pcard-title">
          {product.name}
        </Link>
        <div className="mut" style={{ fontSize: 12 }}>
          {product.packSize} · Direct by BulkSetu
        </div>
        <div className="flex" style={{ flexWrap: 'wrap', alignItems: 'baseline' }}>
          <span className="pcard-price">
            ₹{Number(product.basePrice).toLocaleString('en-IN')}
            <span className="mut" style={{ fontSize: 11.5, fontWeight: 500 }}>
              {' '}
              / {product.unit}
            </span>
          </span>
          {bestSlab && bestSlab.price < product.basePrice && (
            <span className="chip chip-navy">
              ₹{bestSlab.price} @ {bestSlab.minQty}+ {product.unit}
            </span>
          )}
        </div>
        <div className="flex mut" style={{ fontSize: 11.5 }}>
          <span>GST {product.gstRate}%</span>
          <span>·</span>
          <span>
            {product.ratingCount > 0 ? (
              <span className="flex" style={{ gap: 3 }}>
                {product.ratingAvg} <Star size={12} fill="currentColor" aria-hidden="true" /> ({product.ratingCount})
              </span>
            ) : (
              'Wholesale Grade'
            )}
          </span>
        </div>

        <div className="between" style={{ marginTop: 'auto', paddingTop: 10, borderTop: '1px solid var(--line)' }}>
          <span className="chip chip-org">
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
              onChange={(event) => setQuantity(event.target.value)}
            />
          </label>
        </div>
        <div className="grid-2" style={{ gap: 8 }}>
          <Link to={`/p/${product.slug}`} className="btn btn-sm">
            Details
          </Link>
          <button
            type="button"
            className="btn btn-navy btn-sm add-cart-feedback-button"
            disabled={unavailable || pending}
            onClick={handleAdd}
          >
            {unavailable ? (
              'Out of Stock'
            ) : pending ? (
              'Adding…'
            ) : added ? (
              <>
                Added <Check size={14} strokeWidth={2.5} />
              </>
            ) : (
              <>
                <Plus size={14} strokeWidth={2.4} /> Add to Cart
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
