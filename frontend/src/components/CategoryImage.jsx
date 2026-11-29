import React, { useState } from 'react';
import { getCategoryImage, getProductImageCandidates } from '../data/categoryImages';

export default function CategoryImage({ category, product, item, className = '' }) {
  const imageProduct = product || item;
  const label = imageProduct?.name || category || 'Wholesale products';
  const productSources = imageProduct ? getProductImageCandidates(imageProduct) : [];
  const src = imageProduct ? productSources[0] : getCategoryImage(category);
  const sourceKey = productSources.join('\u0000');
  const [fallback, setFallback] = useState({ sourceKey: '', index: 0 });
  const sourceIndex = fallback.sourceKey === sourceKey ? fallback.index : 0;
  const visibleSrc = imageProduct ? productSources[sourceIndex] : src;
  if (!visibleSrc) {
    return (
      <div className={`category-image product-image-placeholder ${className}`.trim()} role="img" aria-label={`${label} image unavailable`}>
        <span aria-hidden="true">{label.slice(0, 1).toUpperCase()}</span>
        <small>{imageProduct ? 'Product image' : label}</small>
      </div>
    );
  }
  return (
    <img
      className={`category-image ${className}`.trim()}
      src={visibleSrc}
      alt={`${label} ${imageProduct ? 'product' : 'category'}`}
      loading="lazy"
      decoding="async"
      onError={() => {
        if (imageProduct) setFallback({ sourceKey, index: sourceIndex + 1 });
      }}
    />
  );
}
