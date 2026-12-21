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
