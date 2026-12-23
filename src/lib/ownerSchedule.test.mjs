import test from 'node:test';
import assert from 'node:assert/strict';
import { addOwnerTimeForDay, parseOwnerSchedule } from './ownerSchedule.ts';

test('adds a time to the same day without duplicating other days', () => {
  const slots = [
    { day: 'monday', start: '08:00', end: '09:00' },
    { day: 'tuesday', start: '08:00', end: '09:00' },
  ];
  assert.deepEqual(addOwnerTimeForDay(slots, 'monday'), [
    slots[0], { day: 'monday', start: '', end: '' }, slots[1],
  ]);
  assert.equal(slots.length, 2);
  assert.deepEqual(parseOwnerSchedule('monday 08:00-09:00, monday 09:00-10:00', 60), [
    slots[0], { day: 'monday', start: '09:00', end: '10:00' },
  ]);
});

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
