import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getProductImage, getProductImageCandidates } from '../src/data/categoryImages.js';
import { addProductToItems, createSingleFlight, getCartCount } from '../src/utils/cartAdd.js';

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = path.resolve(frontendRoot, '..');
const seedSource = readFileSync(path.join(repositoryRoot, 'backend/seed/seedData.js'), 'utf8');
const seedProducts = [...seedSource.matchAll(/slug: '([^']+)',\s+images: \[\{ url: '([^']+)' \}\]/g)]
  .map(([, slug, image]) => ({ slug, image }));

test('every seeded catalog product resolves to a distinct, valid local photograph', () => {
  assert.equal(seedProducts.length, 20, 'the complete seeded catalog should be checked');
  const resolved = seedProducts.map(({ slug }) => getProductImage({ slug, images: [] }));
  assert.equal(new Set(resolved).size, seedProducts.length, 'unrelated products must not share image files');

  for (const { slug, image } of seedProducts) {
    assert.equal(getProductImage({ slug, images: [] }), image, `${slug} mapping should match its seed record`);
    const localFile = path.join(frontendRoot, 'public', image.replace(/^\//, ''));
    assert.ok(existsSync(localFile), `${slug} image must exist at ${image}`);
    const bytes = readFileSync(localFile);
    const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const webp = bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP';
    assert.ok(jpeg || webp, `${slug} asset must be a decodable JPEG or WebP file`);
    assert.ok(getProductImageCandidates({ slug, images: [{ url: '/uploads/missing.webp' }] }).includes(image), `${slug} must fall back to its local photo if its assigned image fails`);
  }
});

test('existing valid uploaded product images retain precedence over the local catalog photo', () => {
  assert.equal(getProductImage({ slug: 'salt-iodised', images: [{ url: '/uploads/custom-salt.webp' }] }), '/uploads/custom-salt.webp');
  assert.equal(getProductImage({ name: 'Soybean Oil' }), '/images/products/soybean-oil.jpg');
  assert.equal(getProductImage({ name: 'Desi Ghee' }), '/images/products/desi-ghee.webp');
  assert.equal(getProductImage({ slug: 'unknown', category: 'Pulses & Dal' }), null);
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
