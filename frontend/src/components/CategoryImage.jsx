import React from 'react';
import { getCategoryImage, getProductImage } from '../data/categoryImages';

export default function CategoryImage({ category, product, item, className = '' }) {
  const imageProduct = product || item;
  const label = imageProduct?.name || category || 'Wholesale products';
  return (
    <img
      className={`category-image ${className}`.trim()}
      src={imageProduct ? getProductImage(imageProduct) : getCategoryImage(category)}
      alt={`${label} ${imageProduct ? 'product' : 'category'}`}
      loading="lazy"
      decoding="async"
    />
  );
}
