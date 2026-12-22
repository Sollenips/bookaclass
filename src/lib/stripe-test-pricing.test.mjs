import test from 'node:test';
import assert from 'node:assert/strict';
import { testPricing } from '../../supabase/functions/_shared/stripe-test-pricing.ts';

test('first enrollment distributes a 50 euro price after discount', () => {
  const result = testPricing(true);
  assert.deepEqual(result, { price: 5000, discount: 250, amount: 4750, fee: 500, school: 4250 });
  assert.equal(result.amount, result.fee + result.school);
});

test('subsequent enrollment retains the full commission', () => {
  const result = testPricing(false);
  assert.deepEqual(result, { price: 5000, discount: 0, amount: 5000, fee: 750, school: 4250 });
  assert.equal(result.amount, result.fee + result.school);
});
