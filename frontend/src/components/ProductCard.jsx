import React from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';

export default function ProductCard({ product }) {
  const { addToCart } = useCart();
  const slabs = [...(product.priceSlabs || [])].sort((a, b) => a.price - b.price);
  const bestSlab = slabs[0];

  return (
    <div className="pcard">
      <Link to={`/p/${product.slug}`} className="pcard-thumb">
        <span className="sku-tag">{product.sku}</span>
        <span style={{ fontSize: 16, fontWeight: 900, color: 'var(--dark)', marginTop: 4 }}>
          {product.name}
        </span>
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
          <span className="chip">
            MOQ {product.moq} {product.unit}
          </span>
          <button
            type="button"
            className="btn btn-navy btn-sm"
            disabled={Number(product.stockQty) < Number(product.moq)}
            onClick={() => addToCart(product, product.moq)}
          >
            {Number(product.stockQty) < Number(product.moq) ? 'Out of Stock' : 'Add to Cart'}
          </button>
        </div>
      </div>
    </div>
  );
}
