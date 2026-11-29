import test from 'node:test';
import assert from 'node:assert/strict';
import { getCartQuantityErrors, getQuantityValidationError } from '../src/utils/quantityValidation.js';

const product45 = { _id: 'oil-45', name: 'Refined Sunflower Oil', unit: 'litre', moq: 45, stockQty: 100 };

test('quantity below MOQ stays a validation error and arbitrary quantities at or above MOQ are valid', () => {
  for (const quantity of ['1', '20', '44']) {
    assert.match(getQuantityValidationError(product45, quantity), /\(MOQ\) of 45 litre/);
  }
  for (const quantity of ['45', '46', '50', '100']) {
    assert.equal(getQuantityValidationError(product45, quantity), '');
  }
});

test('quantity validation rejects empty, zero, negative, fractional, and over-stock values', () => {
  assert.match(getQuantityValidationError({ ...product45, moq: 1 }, ''), /Enter a quantity/);
  for (const quantity of ['0', '-1', '1.5']) {
    assert.match(getQuantityValidationError({ ...product45, moq: 1 }, quantity), /positive whole-number/);
  }
  assert.match(getQuantityValidationError(product45, '101'), /Only 100 litre/);
});

test('MOQ one and malformed MOQ values are handled safely', () => {
  assert.equal(getQuantityValidationError({ ...product45, moq: 1 }, '1'), '');
  assert.match(getQuantityValidationError({ ...product45, moq: 0 }, '1'), /not configured correctly/);
  assert.match(getQuantityValidationError({ ...product45, moq: 'bad' }, '1'), /not configured correctly/);
  assert.match(getQuantityValidationError({ ...product45, moq: '1' }, '1'), /not configured correctly/);
  assert.match(getQuantityValidationError({ ...product45, stockQty: '100' }, '45'), /stock information is unavailable/);
});

test('cart quantities are validated item by item and report each product and MOQ', () => {
  const errors = getCartQuantityErrors([
    { product: product45, quantity: '44' },
    { product: { _id: 'rice-10', name: 'Rice', unit: 'kg', moq: 10, stockQty: 100 }, quantity: '9' },
    { product: { _id: 'salt-1', name: 'Salt', unit: 'kg', moq: 1, stockQty: 100 }, quantity: '1' },
  ]);
  assert.equal(errors.length, 2);
  assert.deepEqual(errors.map((item) => item.productName), ['Refined Sunflower Oil', 'Rice']);
  assert.match(errors[0].message, /\(MOQ\) of 45 litre/);
  assert.match(errors[1].message, /\(MOQ\) of 10 kg/);
});
