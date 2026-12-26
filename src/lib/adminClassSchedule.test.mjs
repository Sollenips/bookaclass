import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareAdminClassSchedule } from './adminClassSchedule.ts';

const row = { lesson: 'Art', day: 'monday', time: '17:00-18:00', ages: '3-5 · με συνοδό', cost: '20', availability: '8', category: 'Art' };
const cls = { id: 'a', store_id: 's', title: 'Art', category: 'Art', age_min: 3, age_max: 5, capacity: 8,
  duration_minutes: 60, weekly_schedule: 'Mon 17:00-18:00', schedule_ages: row.ages,
  schedule_cost: '20', schedule_availability: '8',
  schedule_key: JSON.stringify(['s', 'art', { ages: row.ages, cost: '20', availability: '8' }, 'Art']) };
const fields = { title: 'Painting', category: 'Art', description: '', instructor: '', image_url: null,
  weekly_schedule: cls.weekly_schedule, age_min: 4, age_max: 6, capacity: 8, price_eur: 20,
  schedule_cost: '20', duration_minutes: 60 };

test('updates only the matching age group and preserves notes and companion', () => {
  const other = { ...row, ages: '7-9', time: '18:00-19:00' };
  const result = prepareAdminClassSchedule(cls, fields, JSON.stringify({ rows: [row, other], notes: 'Note' }), [cls]);
  const schedule = JSON.parse(result.schedule);
  assert.equal(schedule.rows[0].ages, '4-6 · με συνοδό');
  assert.equal(schedule.rows[0].lesson, 'Painting');
  assert.deepEqual(schedule.rows[1], other);
  assert.equal(schedule.notes, 'Note');
});

test('changes sessions without modifying other lessons', () => {
  const result = prepareAdminClassSchedule(cls, { ...fields, weekly_schedule: 'Tue & Wed 18:00-19:00' }, JSON.stringify([row]), [cls]);
  assert.deepEqual(JSON.parse(result.schedule).map(r => r.day), ['tuesday', 'wednesday']);
});

test('refuses ambiguous legacy rows', () => {
  const legacy = { ...cls, schedule_key: null };
  assert.throws(() => prepareAdminClassSchedule(legacy, fields, JSON.stringify([row, { ...row, ages: '7-9' }]), [legacy]), /Ambiguous/);
});
