import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOwnerSchedule } from './ownerSchedule.ts';

test('reads abbreviated days and full time ranges', () => {
  assert.deepEqual(parseOwnerSchedule('Tue 17:00-18:00', 60), [
    { day: 'tuesday', start: '17:00', end: '18:00' },
  ]);
});

test('legacy start-only schedules use the stored duration for editing', () => {
  assert.deepEqual(parseOwnerSchedule('tuesday 17:00', 45), [
    { day: 'tuesday', start: '17:00', end: '17:45' },
  ]);
});

test('handles multiple days and separate sessions', () => {
  assert.deepEqual(parseOwnerSchedule('Mon & Wed 18:00-19:00, Fri 17:00-18:00', 60), [
    { day: 'monday', start: '18:00', end: '19:00' },
    { day: 'wednesday', start: '18:00', end: '19:00' },
    { day: 'friday', start: '17:00', end: '18:00' },
  ]);
});
