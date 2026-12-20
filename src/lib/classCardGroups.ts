import { normalizeSearch } from '@/lib/classSearch';
import type { ClassItem } from '@/lib/supabase';

export function groupClassSchedules(lessons: ClassItem[]): ClassItem[][] {
  const groups = new Map<string, ClassItem[]>();
  for (const lesson of lessons) {
    const title = normalizeSearch(lesson.title);
    const key = JSON.stringify([lesson.store_id, normalizeSearch(lesson.category), title || lesson.id]);
    const group = groups.get(key);
    if (group) group.push(lesson);
    else groups.set(key, [lesson]);
  }
  return [...groups.values()];
}
