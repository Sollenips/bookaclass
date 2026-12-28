import test from 'node:test';
import assert from 'node:assert/strict';
import { recentSchoolRegistrations, nextSchoolRegistrationChange, SCHOOL_WINDOW_MS, schoolRegistrationTime, sortSchoolOwnerGroups } from './adminRecentSchools.ts';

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


test('sorts joining dates using the earliest duplicate, with unknown dates last in both directions', () => {
  const named = (id, times) => ({ ...group(id, times), school: { id, name: id } });
  const original = [named('New', [now]), named('Unknown', ['invalid']), named('Old', [now + 1000, now - 1000])];
  assert.equal(schoolRegistrationTime(original[2]), now - 1000);
  assert.deepEqual(sortSchoolOwnerGroups(original, 'newest', 'en').map(g => g.school.id), ['New', 'Old', 'Unknown']);
  assert.deepEqual(sortSchoolOwnerGroups(original, 'oldest', 'en').map(g => g.school.id), ['Old', 'New', 'Unknown']);
  assert.deepEqual(original.map(g => g.school.id), ['New', 'Unknown', 'Old']);
});

test('supports alphabetical order and stable alphabetical ties for equal joining dates', () => {
  const b = { ...group('b', [now]), school: { id: 'b', name: 'Beta' } };
  const a = { ...group('a', [now]), school: { id: 'a', name: 'Alpha' } };
  assert.deepEqual(sortSchoolOwnerGroups([b, a], 'name', 'en').map(g => g.school.id), ['a', 'b']);
  assert.deepEqual(sortSchoolOwnerGroups([b, a], 'newest', 'en').map(g => g.school.id), ['a', 'b']);
});
