import { normalizeSearch } from './classSearch.ts';
import { scheduleAgeDetails } from './listingForm.ts';
import type { ClassItem } from '@/lib/supabase';

export function groupClassSchedules(lessons: ClassItem[]): ClassItem[][] {
  const groups = new Map<string, ClassItem[]>();
  for (const lesson of lessons) {
    const title = normalizeSearch(lesson.title);
    const { ages, withCompanion } = scheduleAgeDetails(lesson.schedule_ages ?? '');
    const ageNumbers = ages.match(/\d+(?:[.,]\d+)?/g)?.map((value) => Number(value.replace(',', '.')));
    const ageRange = ageNumbers?.length ? [ageNumbers[0], ageNumbers[1] ?? null] : [lesson.age_min, lesson.age_max];
    const key = JSON.stringify([lesson.store_id, normalizeSearch(lesson.category), title || lesson.id, ageRange, withCompanion]);
    const group = groups.get(key);
    if (group) group.push(lesson);
    else groups.set(key, [lesson]);
  }
  // Reorder only cards belonging to the same school. Other schools retain
  // their positions in search results.
  const result = [...groups.values()];
  const positions = new Map<string, number[]>();
  result.forEach((group, index) => {
    const school = group[0].store_id;
    positions.set(school, [...(positions.get(school) ?? []), index]);
  });
  const rank = (group: ClassItem[]) => Math.min(...group.map(lesson => lesson.card_sort_order ?? Infinity));
  for (const indexes of positions.values()) {
    const ordered = indexes.map(index => result[index]).sort((a, b) => {
      const left = rank(a);
      const right = rank(b);
      return left === right ? 0 : left < right ? -1 : 1;
    });
    indexes.forEach((index, i) => { result[index] = ordered[i]; });
  }
  return result;
}
