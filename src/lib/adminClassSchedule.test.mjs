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

const legacyText = [
  'CAPOEIRA — Δευτέρα 21:00-22:30 — Ηλικίες συμμετοχής: 18+ — Κόστος: 0 € / class — Διαθεσιμότητα: unlimited',
  'CONTEMPORARY DANCE — Τρίτη 19:30-21:00 — Ηλικίες συμμετοχής: 18+ — Κόστος: 0 € / class — Διαθεσιμότητα: unlimited',
  'CONTEMPORARY DANCE (Alllevels) — Τετάρτη 11:30-13:00 — Ηλικίες συμμετοχής: 18+ — Κόστος: 0 € / class — Διαθεσιμότητα: unlimited',
  'CONTEMPORARY DANCE — Τετάρτη 19:30-21:00 — Ηλικίες συμμετοχής: 18+ — Κόστος: 0 € / class — Διαθεσιμότητα: unlimited',
].join('\n');
const legacyClass = { ...cls, title: 'CONTEMPORARY DANCE (Alllevels)', category: 'Dance',
  age_min: 18, age_max: null, capacity: 2147483647, weekly_schedule: 'Wed 11:30-13:00',
  schedule_ages: '18+', schedule_cost: '0 € / class', schedule_availability: 'unlimited',
  schedule_key: JSON.stringify(['s', 'contemporary dance (alllevels)', { ages: '18+', cost: '0 € / class', availability: 'unlimited' }]) };
const legacyFields = { ...fields, title: legacyClass.title, category: 'Dance', age_min: 18, age_max: null,
  capacity: 2147483647, price_eur: 0, schedule_cost: '0 € / class', weekly_schedule: legacyClass.weekly_schedule };

test('edits a published lesson from the older Greek text schedule without losing other lessons', () => {
  const result = prepareAdminClassSchedule(legacyClass, { ...legacyFields, title: 'Contemporary Dance (All levels)' }, legacyText, [legacyClass]);
  const rows = JSON.parse(result.schedule);
  assert.equal(rows.length, 4);
  assert.equal(rows[2].lesson, 'Contemporary Dance (All levels)');
  assert.equal(rows[2].day, 'wednesday');
  assert.equal(rows[2].time, '11:30-13:00');
  assert.equal(rows[0].lesson, 'CAPOEIRA');
  assert.equal(rows[1].lesson, 'CONTEMPORARY DANCE');
  assert.equal(rows[3].day, 'wednesday');
  assert.equal(rows[3].time, '19:30-21:00');
  assert.equal(rows[3].cost, '0 € / class');
});

test('retains the unchanged legacy sessions when changing price', () => {
  const result = prepareAdminClassSchedule(legacyClass, { ...legacyFields, price_eur: 25, schedule_cost: '25' }, legacyText, [legacyClass]);
  const rows = JSON.parse(result.schedule);
  assert.equal(rows[2].cost, '25');
  assert.equal(rows[2].time, '11:30-13:00');
  assert.equal(rows[3].cost, '0 € / class');
});

test('refuses partially readable text instead of dropping unrecognized lines', () => {
  assert.throws(() => prepareAdminClassSchedule(legacyClass, legacyFields, legacyText + '\nUnrecognized note', [legacyClass]), /Unrecognized/);
});
