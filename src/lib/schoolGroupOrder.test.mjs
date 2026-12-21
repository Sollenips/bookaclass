import test from 'node:test';
import assert from 'node:assert/strict';
import { orderSchoolRecords } from './schoolGroupOrder.ts';

test('the record with published lessons takes precedence over a legacy duplicate', () => {
  const stores = [{ id: 'old', image_url: 'old.jpg' }, { id: 'current', image_url: 'new.jpg' }];
  const lessons = [{ store_id: 'current', published_at: '2026-12-20' }, { store_id: 'old', published_at: null }];
  assert.equal(orderSchoolRecords(stores, lessons)[0].image_url, 'new.jpg');
  assert.equal(stores[0].id, 'old');
});
