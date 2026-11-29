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
  'wheat-atta': '/images/products/wheat-atta.jpg',
  'basmati-rice': '/images/products/basmati-rice.jpg',
  'non-basmati-rice': '/images/products/non-basmati-rice.jpg',
  'arhar-dal': '/images/products/arhar-dal.jpg',
  'urad-dal': '/images/products/urad-dal.jpg',
  'rajma-chitra': '/images/products/rajma-chitra.jpg',
  'mustard-oil': '/images/products/mustard-oil.jpg',
  'soybean-oil': '/images/products/soybean-oil.jpg',
  'desi-ghee': '/images/products/desi-ghee.webp',
  'refined-sunflower-oil': '/images/products/refined-sunflower-oil.jpg',
  sugar: '/images/products/sugar.jpg',
  'turmeric-powder': '/images/products/turmeric-powder.jpg',
  'red-chilli-powder': '/images/products/red-chilli-powder.jpg',
  'garam-masala': '/images/products/garam-masala.jpg',
  'salt-iodised': '/images/products/salt-iodised.webp',
  'chana-dal': '/images/products/chana-dal.jpg',
  'moong-dal': '/images/products/moong-dal.jpg',
  besan: '/images/products/besan.jpg',
  maida: '/images/products/maida.jpg',
  'cumin-seeds-jeera': '/images/products/cumin-seeds.jpg',
};

export function getProductImageCandidates(product) {
  const assignedImages = Array.isArray(product?.images) ? product.images : [];
  const assigned = assignedImages
    .map((image) => (typeof image === 'string' ? image : image?.url || image?.src))
    .filter((url) => typeof url === 'string' && url.trim())
    .map((url) => url.trim());
  for (const legacyImage of [product?.imageUrl, product?.image]) {
    if (typeof legacyImage === 'string' && legacyImage.trim()) assigned.push(legacyImage.trim());
  }
  const localProductImage = productImages[product?.slug];
  return [...new Set([...assigned, localProductImage].filter(Boolean))];
}

export function getProductImage(product) {
  return getProductImageCandidates(product)[0] || null;
}
