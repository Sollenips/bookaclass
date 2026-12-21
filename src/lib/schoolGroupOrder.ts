type SchoolRecord = { id: string; image_url: string | null };
type PublishedLesson = { store_id: string; published_at: string | null };

export function orderSchoolRecords<T extends SchoolRecord>(stores: T[], classes: ReadonlyArray<PublishedLesson>): T[] {
  const counts = new Map<string, number>();
  for (const lesson of classes) {
    if (lesson.published_at) counts.set(lesson.store_id, (counts.get(lesson.store_id) ?? 0) + 1);
  }
  return [...stores].sort((a, b) =>
    (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0)
    || Number(Boolean(b.image_url)) - Number(Boolean(a.image_url))
    || a.id.localeCompare(b.id));
}
