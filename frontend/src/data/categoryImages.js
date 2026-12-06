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

const productImagesByName = {
  'wheat atta': productImages['wheat-atta'],
  'basmati rice': productImages['basmati-rice'],
  'non-basmati rice': productImages['non-basmati-rice'],
  'arhar dal': productImages['arhar-dal'],
  'urad dal': productImages['urad-dal'],
  'rajma chitra': productImages['rajma-chitra'],
  'mustard oil': productImages['mustard-oil'],
  'soybean oil': productImages['soybean-oil'],
  'desi ghee': productImages['desi-ghee'],
  'refined sunflower oil': productImages['refined-sunflower-oil'],
  sugar: productImages.sugar,
  'turmeric powder': productImages['turmeric-powder'],
  'red chilli powder': productImages['red-chilli-powder'],
  'garam masala': productImages['garam-masala'],
  'salt (iodised)': productImages['salt-iodised'],
  'chana dal': productImages['chana-dal'],
  'moong dal': productImages['moong-dal'],
  besan: productImages.besan,
  maida: productImages.maida,
  'cumin seeds (jeera)': productImages['cumin-seeds-jeera'],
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
  const normalizedName = typeof product?.name === 'string' ? product.name.trim().toLowerCase() : '';
  const localProductImage = productImages[product?.slug] || productImagesByName[normalizedName];
  return [...new Set([...assigned, localProductImage].filter(Boolean))];
}

export function getProductImage(product) {
  return getProductImageCandidates(product)[0] || null;
}
