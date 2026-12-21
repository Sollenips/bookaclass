import { categoryForClass, normalizeSearch } from './classSearch.ts';
import type { ClassItem } from '@/lib/supabase';

export function adminClassGroups(classes: ClassItem[], label: (category: string) => string, locale: string) {
  const groups = new Map<string, { category: string; lessons: ClassItem[] }>();
  for (const lesson of classes) {
    const category = categoryForClass(lesson);
    const key = normalizeSearch(label(category)).replace(/[_-]+/g, ' ');
    const group = groups.get(key) ?? { category, lessons: [] };
    group.lessons.push(lesson);
    groups.set(key, group);
  }
  const compare = (a: string, b: string) => a.localeCompare(b, locale, { sensitivity: 'base' });
  return [...groups.values()]
    .map(({ category, lessons }) => ({
      category,
      lessons: lessons.sort((a, b) => compare(a.title, b.title) || compare(a.store?.name ?? '', b.store?.name ?? '')),
    }))
    .sort((a, b) => compare(label(a.category), label(b.category)));
}

export function latestPublishedClasses(classes: ClassItem[]) {
  return classes.filter((lesson) => lesson.published_at && Number.isFinite(Date.parse(lesson.published_at)))
    .sort((a, b) => Date.parse(b.published_at!) - Date.parse(a.published_at!) || a.id.localeCompare(b.id));
}

export const PUBLICATION_DAY_MS = 24 * 60 * 60 * 1000;

export function recentPublishedClasses(classes: ClassItem[], now: number, days: number) {
  return latestPublishedClasses(classes).filter((lesson) => {
    const age = now - Date.parse(lesson.published_at!);
    return age >= 0 && age < days * PUBLICATION_DAY_MS;
  });
}

export function nextPublicationWindowChange(classes: ClassItem[], now: number) {
  let next = Infinity;
  for (const lesson of classes) {
    const published = Date.parse(lesson.published_at ?? '');
    if (!Number.isFinite(published)) continue;
    for (const boundary of [published, published + PUBLICATION_DAY_MS, published + 2 * PUBLICATION_DAY_MS]) {
      if (boundary > now) next = Math.min(next, boundary);
    }
  }
  return next;
}

export function publicationDate(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    timeZone: 'Europe/Athens', day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }).format(new Date(value));
}
