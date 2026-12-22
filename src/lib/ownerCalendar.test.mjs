import test from 'node:test';
import assert from 'node:assert/strict';
import { athensCalendarToday, calendarMonthCells, lessonsOnCalendarDay } from './ownerCalendar.ts';

test('calendar uses Athens date at midnight and Monday-first month cells', () => {
  assert.equal(athensCalendarToday(new Date('2026-12-31T22:30:00Z')).toISOString().slice(0, 10), '2027-01-01');
  const cells = calendarMonthCells(new Date('2027-01-01T00:00:00Z'));
  assert.equal(cells.filter(Boolean).length, 31);
  assert.equal(cells[4].toISOString().slice(0, 10), '2027-01-01');
});

test('weekly lessons recur on the right dates and are ordered by time', () => {
  const lessons = [
    { id: 'a', title: 'Robotics', weekly_schedule: 'Mon & Wed 18:00-19:00', duration_minutes: 60, published_at: '2026-01-01' },
    { id: 'b', title: 'Art', weekly_schedule: 'Monday 16:00', duration_minutes: 45, published_at: null },
    { id: 'c', title: 'No schedule', weekly_schedule: null, published_at: null },
  ];
  assert.deepEqual(lessonsOnCalendarDay(lessons, new Date('2027-01-04T00:00:00Z'))
    .map(({ lesson, start, end }) => [lesson.id, start, end]), [['b', '16:00', '16:45'], ['a', '18:00', '19:00']]);
  assert.equal(lessonsOnCalendarDay(lessons, new Date('2027-01-05T00:00:00Z')).length, 0);
  assert.equal(lessonsOnCalendarDay(lessons, new Date('2027-01-06T00:00:00Z')).length, 1);
});
