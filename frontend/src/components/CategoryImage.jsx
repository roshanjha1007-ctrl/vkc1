import React from 'react';
import { getCategoryImage } from '../data/categoryImages';

export default function CategoryImage({ category, className = '' }) {
  return (
    <img
      className={`category-image ${className}`.trim()}
      src={getCategoryImage(category)}
      alt={`${category} wholesale category`}
      loading="lazy"
      decoding="async"
    />
  );
}
