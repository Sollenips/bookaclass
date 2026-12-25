import test from 'node:test';
import assert from 'node:assert/strict';
import { agesWithCompanion, formatScheduleAges, scheduleAgeDetails, emptyScheduleRow, expandScheduleDays, insertLessonOnSameDay } from './listingForm.ts';

test('adds 15 independent lessons on the same day before the next day', () => {
  const first = { ...emptyScheduleRow(), lesson: 'First lesson', day: 'monday', time: '09:00-10:00' };
  const nextDay = { ...emptyScheduleRow(), lesson: 'Next day', day: 'tuesday', time: '09:00-10:00' };
  let rows = [first, nextDay];
  let previous = first;

  for (let index = 1; index < 15; index++) {
    const draft = emptyScheduleRow();
    rows = insertLessonOnSameDay(rows, previous.id, draft);
    const added = rows[index];
    assert.equal(added.id, draft.id);
    assert.equal(added.day, 'monday');
    for (const field of ['lesson', 'time', 'ages', 'cost', 'availability']) {
      assert.equal(added[field], draft[field]);
    }
    Object.assign(added, {
      lesson: `Lesson ${index + 1}`,
      category: index % 2 ? 'Music' : 'Art',
      dayTimes: { monday: [`${String(index + 9).padStart(2, '0')}:00`] },
      ages: '6-9',
      cost: '10',
      availability: '8',
    });
    previous = added;
  }
  const saved = expandScheduleDays(rows);
  assert.equal(saved.filter(({ day }) => day === 'monday').length, 15);
  assert.equal(new Set(saved.map(({ id }) => id)).size, 16);
  assert.equal(saved[1].time, '10:00');
  assert.equal(saved[14].time, '23:00');
  assert.equal(saved[14].category, 'Art');
  assert.equal(saved.at(-1).id, nextDay.id);
  assert.equal(saved.at(-1).day, 'tuesday');
});

test('a companion stays attached to its own lesson and is translated for display', () => {
  const marked = agesWithCompanion('3.5-5', true);
  const expanded = expandScheduleDays([{ ...emptyScheduleRow(), day: 'monday,tuesday', ages: marked }]);
  assert.deepEqual(expanded.map(row => scheduleAgeDetails(row.ages)), [
    { ages: '3.5-5', withCompanion: true }, { ages: '3.5-5', withCompanion: true },
  ]);
  assert.equal(formatScheduleAges(marked, 'With an accompanying adult'), '3.5-5 · With an accompanying adult');
  assert.equal(agesWithCompanion(scheduleAgeDetails(marked).ages, false), '3.5-5');
});
