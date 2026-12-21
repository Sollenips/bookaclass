import test from 'node:test';
import assert from 'node:assert/strict';
import { recentSchoolRegistrations, nextSchoolRegistrationChange, SCHOOL_WINDOW_MS } from './adminRecentSchools.ts';

const now = Date.parse('2026-12-21T18:00:00Z');
const group = (id, times) => ({
  school: { id },
  stores: times.map((time) => ({ created_at: typeof time === 'number' ? new Date(time).toISOString() : time })),
});

test('includes new locations and branches in newest-first order within 24 hours', () => {
  const groups = [group('old', [now - SCHOOL_WINDOW_MS]), group('school', [now - 1000]),
    group('branch', [now - 100]), group('future', [now + 1000]), group('invalid', ['invalid'])];
  assert.deepEqual(recentSchoolRegistrations(groups, now).map(({ group }) => group.school.id), ['branch', 'school']);
  assert.equal(nextSchoolRegistrationChange(groups, now), now - 1000 + SCHOOL_WINDOW_MS);
});

test('duplicate records at an existing location do not count as a new school', () => {
  assert.deepEqual(recentSchoolRegistrations([group('duplicate', [now - 1000, now - 2 * SCHOOL_WINDOW_MS])], now), []);
  assert.equal(nextSchoolRegistrationChange([], now), Infinity);
});
