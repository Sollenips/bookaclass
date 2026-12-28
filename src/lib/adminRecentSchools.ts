import type { SchoolGroup } from './schoolGroups';

export const SCHOOL_WINDOW_MS = 24 * 60 * 60 * 1000;

// Duplicate records for the same location should not make an old school look new.
export function recentSchoolRegistrations(groups: SchoolGroup[], now: number) {
  return groups.flatMap((group) => {
    const dates = group.stores.map((store) => Date.parse(store.created_at)).filter(Number.isFinite);
    if (!dates.length) return [];
    const registered = Math.min(...dates);
    const age = now - registered;
    return age >= 0 && age < SCHOOL_WINDOW_MS ? [{ group, registered }] : [];
  }).sort((a, b) => b.registered - a.registered || a.group.school.id.localeCompare(b.group.school.id));
}

export function nextSchoolRegistrationChange(groups: SchoolGroup[], now: number) {
  let next = Infinity;
  for (const { registered } of recentSchoolRegistrations(groups, now)) {
    next = Math.min(next, registered + SCHOOL_WINDOW_MS);
  }
  return next;
}


export type SchoolOwnerSort = 'newest' | 'oldest' | 'name';

/** A duplicate record does not change when a school first joined. */
export function schoolRegistrationTime(group: SchoolGroup): number | null {
  const dates = group.stores.map(store => Date.parse(store.created_at)).filter(Number.isFinite);
  return dates.length ? Math.min(...dates) : null;
}

export function sortSchoolOwnerGroups(groups: SchoolGroup[], order: SchoolOwnerSort, locale: string) {
  return [...groups].sort((a, b) => {
    const byName = a.school.name.localeCompare(b.school.name, locale) || a.school.id.localeCompare(b.school.id);
    if (order === 'name') return byName;
    const left = schoolRegistrationTime(a);
    const right = schoolRegistrationTime(b);
    if (left === null) return right === null ? byName : 1;
    if (right === null) return -1;
    return (order === 'newest' ? right - left : left - right) || byName;
  });
}
