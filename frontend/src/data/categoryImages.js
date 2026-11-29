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
};

export function getProductImage(product) {
  if (productImages[product?.slug]) return productImages[product.slug];
  if (product?.category) return getCategoryImage(product.category);

  const skuCategory = {
    'BS-ATTA': 'Flour & Besan', 'BS-BESN': 'Flour & Besan', 'BS-MAID': 'Flour & Besan',
    'BS-BASM': 'Rice & Grains', 'BS-NBSM': 'Rice & Grains',
    'BS-ARHR': 'Pulses & Dal', 'BS-URAD': 'Pulses & Dal', 'BS-RAJM': 'Pulses & Dal',
    'BS-CHNA': 'Pulses & Dal', 'BS-MONG': 'Pulses & Dal',
    'BS-MSTO': 'Edible Oils & Ghee', 'BS-SOYO': 'Edible Oils & Ghee', 'BS-SNFO': 'Edible Oils & Ghee',
    'BS-GHEE': 'Edible Oils & Ghee', 'BS-SUGR': 'Sugar & Salt', 'BS-SALT': 'Sugar & Salt',
    'BS-TURM': 'Spices & Masala', 'BS-CHIL': 'Spices & Masala', 'BS-GRAM': 'Spices & Masala',
    'BS-JEER': 'Spices & Masala',
  };
  const prefix = product?.sku?.split('-').slice(0, 2).join('-');
  if (product?.sku === 'BS-GHEE-09') return productImages['desi-ghee'];
  if (product?.sku === 'BS-SALT-15') return productImages['salt-iodised'];
  return getCategoryImage(skuCategory[prefix]);
}
