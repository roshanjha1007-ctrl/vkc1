import test from 'node:test';
import assert from 'node:assert/strict';
import { getProductImage } from '../src/data/categoryImages.js';
import { addProductToItems, createSingleFlight, getCartCount } from '../src/utils/cartAdd.js';

const affected = [
  { name: 'Moon Dal', sku: 'BS-MONG-17', slug: 'moong-dal', category: 'Pulses & Dal' },
  { name: 'Rajma Chitra', sku: 'BS-RAJM-06', slug: 'rajma-chitra', category: 'Pulses & Dal' },
  { name: 'Urad Dal', sku: 'BS-URAD-05', slug: 'urad-dal', category: 'Pulses & Dal' },
  { name: 'Soybean Oil', sku: 'BS-SOYO-08', slug: 'soybean-oil', category: 'Edible Oils & Ghee' },
  { name: 'Refined Sunflower Oil', sku: 'BS-SNFO-10', slug: 'refined-sunflower-oil', category: 'Edible Oils & Ghee' },
  { name: 'Mustard Oil', sku: 'BS-MSTO-07', slug: 'mustard-oil', category: 'Edible Oils & Ghee' },
  { name: 'Turmeric Powder', sku: 'BS-TURM-12', slug: 'turmeric-powder', category: 'Spices & Masala' },
  { name: 'Cumin Seeds (Jeera)', sku: 'BS-JEER-20', slug: 'cumin-seeds-jeera', category: 'Spices & Masala' },
  { name: 'Red Chilli Powder', sku: 'BS-CHIL-13', slug: 'red-chilli-powder', category: 'Spices & Masala' },
];

const remainingCatalog = [
  { name: 'Wheat Atta', sku: 'BS-ATTA-01', category: 'Flour & Besan' },
  { name: 'Basmati Rice', sku: 'BS-BASM-02', category: 'Rice & Grains' },
  { name: 'Non-Basmati Rice', sku: 'BS-NBSM-03', category: 'Rice & Grains' },
  { name: 'Arhar Dal', sku: 'BS-ARHR-04', category: 'Pulses & Dal' },
  { name: 'Desi Ghee', sku: 'BS-GHEE-09', slug: 'desi-ghee', category: 'Edible Oils & Ghee' },
  { name: 'Sugar', sku: 'BS-SUGR-11', category: 'Sugar & Salt' },
  { name: 'Garam Masala', sku: 'BS-GRAM-14', category: 'Spices & Masala' },
  { name: 'Salt (Iodised)', sku: 'BS-SALT-15', slug: 'salt-iodised', category: 'Sugar & Salt' },
  { name: 'Chana Dal', sku: 'BS-CHNA-16', category: 'Pulses & Dal' },
  { name: 'Besan', sku: 'BS-BESN-18', category: 'Flour & Besan' },
  { name: 'Maida', sku: 'BS-MAID-19', category: 'Flour & Besan' },
];

test('affected catalog products use distinct product photos where sourced and neutral placeholders otherwise', () => {
  const mapped = affected.map(getProductImage);
  assert.deepEqual(mapped, [
    '/images/products/moong-dal.jpg',
    '/images/products/rajma-chitra.jpg',
    null,
    null,
    null,
    null,
    '/images/products/turmeric-powder.jpg',
    '/images/products/cumin-seeds.jpg',
    '/images/products/red-chilli-powder.jpg',
  ]);
  const assignedProducts = affected.filter((product) => getProductImage(product));
  assert.equal(new Set(assignedProducts.map(getProductImage)).size, assignedProducts.length);
  const assigned = affected.map((product, index) => ({ ...product, images: [`/uploads/catalog-${index}.webp`] }));
  const sources = assigned.map(getProductImage);
  assert.equal(new Set(sources).size, affected.length);
  assert.deepEqual(sources, assigned.map((product) => product.images[0]));
});

test('product image resolver uses database assignments before legacy fallbacks', () => {
  assert.equal(getProductImage({ slug: 'salt-iodised', images: [{ url: '/uploads/custom-salt.webp' }] }), '/uploads/custom-salt.webp');
  assert.equal(getProductImage({ slug: 'salt-iodised' }), '/images/categories/salt-product.webp');
  assert.equal(getProductImage({ slug: 'unknown', category: 'Pulses & Dal' }), null);
});

test('all catalog seed products avoid generic category images when product images are absent', () => {
  const products = [...affected, ...remainingCatalog];
  for (const product of products) {
    const image = getProductImage(product);
    if (product.slug === 'desi-ghee') assert.equal(image, '/images/categories/ghee-product.webp');
    else if (product.slug === 'salt-iodised') assert.equal(image, '/images/categories/salt-product.webp');
    else if (product.slug === 'moong-dal') assert.equal(image, '/images/products/moong-dal.jpg');
    else if (product.slug === 'rajma-chitra') assert.equal(image, '/images/products/rajma-chitra.jpg');
    else if (product.slug === 'turmeric-powder') assert.equal(image, '/images/products/turmeric-powder.jpg');
    else if (product.slug === 'cumin-seeds-jeera') assert.equal(image, '/images/products/cumin-seeds.jpg');
    else if (product.slug === 'red-chilli-powder') assert.equal(image, '/images/products/red-chilli-powder.jpg');
    else assert.equal(image, null, `${product.name} should use the neutral placeholder`);
  }
});

test('cart add respects MOQ/stock, combines duplicate products, and leaves rejected cart unchanged', () => {
  const product = { _id: '1', name: 'Dal', moq: 45, stockQty: 100, unit: 'kg' };
  let result = addProductToItems([], product, '45');
  assert.equal(result.error, '');
  assert.equal(result.items.length, 1);
  result = addProductToItems(result.items, product, '46');
  assert.equal(result.error, '');
  assert.equal(result.items[0].quantity, 91);
  const belowMoq = addProductToItems([], product, '10');
  assert.match(belowMoq.error, /below the minimum.*45/i);
  assert.deepEqual(belowMoq.items, []);
  const overStock = addProductToItems(result.items, product, '100');
  assert.match(overStock.error, /Only 100/);
  assert.equal(overStock.items, result.items);
  assert.equal(getCartCount(result.items), 91);
});

test('single-flight add guard ignores repeated clicks while the first add is pending and releases after failure', async () => {
  const guard = createSingleFlight();
  let release;
  let calls = 0;
  const first = guard.run(() => new Promise((resolve) => { calls += 1; release = resolve; }));
  await Promise.resolve();
  const duplicate = await guard.run(() => { calls += 1; });
  assert.deepEqual(duplicate, { ignored: true });
  assert.equal(calls, 1);
  release('added');
  assert.equal(await first, 'added');
  await assert.rejects(guard.run(async () => { throw new Error('mock network failure'); }), /mock network failure/);
  assert.equal(await guard.run(async () => 'retry'), 'retry');
});
