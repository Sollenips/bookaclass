import test from 'node:test';
import assert from 'node:assert/strict';
import { groupClassSchedules } from './classCardGroups.ts';

test('classes at different ages keep their own time, while matching age ranges share a card', () => {
  const base = { store_id: 'kids-galaxy', title: 'Art Explorers', category: 'Fine Arts' };
  const afternoon = { ...base, id: 'early', weekly_schedule: 'Wed 16:00-17:00',
    schedule_ages: '5-8', age_min: 5, age_max: 8 };
  const evening = { ...base, id: 'late', weekly_schedule: 'Wed 19:00-20:00',
    schedule_ages: '3.5-5', age_min: 3, age_max: 5 };
  const anotherDay = { ...afternoon, id: 'friday', weekly_schedule: 'Fri 16:00-17:00',
    schedule_ages: '5–8' };
  const decimalVariant = { ...evening, id: 'thursday', schedule_ages: '3,5–5' };

  assert.deepEqual(groupClassSchedules([afternoon, evening, anotherDay, decimalVariant]), [
    [afternoon, anotherDay], [evening, decimalVariant],
  ]);
});
