import test from 'node:test';
import assert from 'node:assert/strict';
import { isBookingVisible, rejectedBookingExpiresAt } from './bookingVisibility.ts';

const rejected = {
  status: 'rejected',
  created_at: '2026-12-01T10:00:00Z',
  status_updated_at: '2026-12-19T10:00:00Z',
};
const expiry = Date.parse('2026-12-20T10:00:00Z');

test('rejected bookings disappear exactly 24 hours after rejection', () => {
  assert.equal(rejectedBookingExpiresAt(rejected), expiry);
  assert.equal(isBookingVisible(rejected, expiry - 1), true);
  assert.equal(isBookingVisible(rejected, expiry), false);
  assert.equal(isBookingVisible(rejected, expiry + 1), false);
});

test('other statuses remain visible regardless of age', () => {
  for (const status of ['pending', 'approved', 'confirmed', 'cancelled']) {
    assert.equal(isBookingVisible({ ...rejected, status }, expiry + 86400000), true);
  }
});

test('legacy records use creation time only when status timestamp is missing', () => {
  assert.equal(rejectedBookingExpiresAt({ ...rejected, status_updated_at: null }),
    Date.parse('2026-12-02T10:00:00Z'));
  assert.equal(isBookingVisible({ ...rejected, status_updated_at: 'invalid' }, expiry), true);
});
