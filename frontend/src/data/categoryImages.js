const categoryImages = {
  'Flour & Besan': '/images/categories/flour-besan.webp',
  'Rice & Grains': '/images/categories/rice-grains.webp',
  'Pulses & Dal': '/images/categories/pulses-dal.webp',
  'Edible Oils & Ghee': '/images/categories/oils-ghee.webp',
  'Sugar & Salt': '/images/categories/sugar-salt.webp',
  'Spices & Masala': '/images/categories/spices-masala.webp',
};

export function getCategoryImage(category) {
  return categoryImages[category] || '/images/categories/rice-grains.webp';
}

const productImages = {
  'desi-ghee': '/images/categories/ghee-product.webp',
  'salt-iodised': '/images/categories/salt-product.webp',
  'moong-dal': '/images/products/moong-dal.jpg',
  'rajma-chitra': '/images/products/rajma-chitra.jpg',
  'turmeric-powder': '/images/products/turmeric-powder.jpg',
  'cumin-seeds-jeera': '/images/products/cumin-seeds.jpg',
  'red-chilli-powder': '/images/products/red-chilli-powder.jpg',
};

export function getProductImage(product) {
  const assignedImages = Array.isArray(product?.images) ? product.images : [];
  const assignedImage = assignedImages
    .map((image) => (typeof image === 'string' ? image : image?.url || image?.src))
    .find((url) => typeof url === 'string' && url.trim());
  if (assignedImage) return assignedImage.trim();
  for (const legacyImage of [product?.imageUrl, product?.image]) {
    if (typeof legacyImage === 'string' && legacyImage.trim()) return legacyImage.trim();
  }
  return productImages[product?.slug] || null;
}
