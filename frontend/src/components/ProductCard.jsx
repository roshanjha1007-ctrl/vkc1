import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import CategoryImage from './CategoryImage';
import { getQuantityValidationError } from '../utils/quantityValidation';
import { createSingleFlight } from '../utils/cartAdd';

export default function ProductCard({ product }) {
  const { addToCart, notifyCartError } = useCart();
  const [quantity, setQuantity] = useState('1');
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
    addAction.current.run(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 0));
      const result = await addToCart(product, quantity);
      setPending(false);
      if (result?.error) {
        setAdded(false);
        notifyCartError(result.error);
        return;
      }
      setAdded(true);
      clearTimeout(feedbackTimer.current);
      feedbackTimer.current = setTimeout(() => setAdded(false), 1600);
    }).catch(() => {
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
        <span className="product-card-name">{product.name}</span>
        <span className="cat-tag">{product.category}</span>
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
          <span className="chip">MOQ {product.moq} {product.unit}</span>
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
          <button
            type="button"
            className="btn btn-navy btn-sm add-cart-feedback-button"
            disabled={unavailable || pending}
            onClick={handleAdd}
          >
            {unavailable ? 'Out of Stock' : pending ? 'Adding…' : added ? 'Added ✓' : 'Add to Cart'}
          </button>
        </div>
      </div>
    </div>
  );
}
