import React, { useState } from 'react';
import { getCategoryImage, getProductImage } from '../data/categoryImages';

export default function CategoryImage({ category, product, item, className = '' }) {
  const imageProduct = product || item;
  const label = imageProduct?.name || category || 'Wholesale products';
  const [failedSource, setFailedSource] = useState('');
  const src = imageProduct ? getProductImage(imageProduct) : getCategoryImage(category);
  if (!src || failedSource === src) {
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
      src={src}
      alt={`${label} ${imageProduct ? 'product' : 'category'}`}
      loading="lazy"
      decoding="async"
      onError={() => setFailedSource(src)}
    />
  );
}
