const categoryImages = {
  'Flour & Besan': '/images/categories/flour-besan.svg',
  'Rice & Grains': '/images/categories/rice-grains.svg',
  'Pulses & Dal': '/images/categories/pulses-dal.svg',
  'Edible Oils & Ghee': '/images/categories/oils-ghee.svg',
  'Sugar & Salt': '/images/categories/sugar-salt.svg',
  'Spices & Masala': '/images/categories/spices-masala.svg',
};

export function getCategoryImage(category) {
  return categoryImages[category] || '/images/categories/category-placeholder.svg';
}
