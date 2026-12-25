import test from 'node:test';
import assert from 'node:assert/strict';
import { schoolCategories, matchesSchoolInterest } from './schoolCategories.ts';

test('school categories retain the primary and up to two distinct additions', () => {
  assert.deepEqual(schoolCategories('Art', ['Art', 'Fine Arts', 'Languages', 'Music']),
    ['Art', 'Fine Arts', 'Languages']);
  assert.deepEqual(schoolCategories('painting', ['Art', 'Clay']), ['Art', 'Ceramics']);
  assert.deepEqual(schoolCategories('Music'), ['Music']);
});

test('school searches match secondary categories', () => {
  const school = { category: 'Art', categories: ['Art', 'Fine Arts', 'Languages'] };
  assert.equal(matchesSchoolInterest('Languages', school), true);
  assert.equal(matchesSchoolInterest('Fine Arts', school), true);
  assert.equal(matchesSchoolInterest('Robotics', school), false);
});
