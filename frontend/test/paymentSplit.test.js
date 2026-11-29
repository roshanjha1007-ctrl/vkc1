import test from 'node:test';
import assert from 'node:assert/strict';
import { getOrderSplitPercentages } from '../src/utils/paymentSplit.js';

test('new or legacy incomplete orders display the 30/70 default', () => {
  assert.deepEqual(getOrderSplitPercentages({}), { advancePercent: 30, balancePercent: 70 });
});

test('orders retain their persisted split and legacy split can be inferred from amounts', () => {
  assert.deepEqual(getOrderSplitPercentages({
    grandTotal: 1000,
    advancePayment: { percent: 30, amount: 300 },
    balancePayment: { percent: 70, amount: 700 },
  }), { advancePercent: 30, balancePercent: 70 });
  assert.deepEqual(getOrderSplitPercentages({
    grandTotal: 1000,
    advancePayment: { amount: 400 },
    balancePayment: { amount: 600 },
  }), { advancePercent: 40, balancePercent: 60 });
});
