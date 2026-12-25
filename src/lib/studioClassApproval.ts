import { combineSchoolSchedules, type SchoolGroup } from '@/lib/schoolGroups';
import { planClasses, scheduledClassFields, type PlannedClass } from '@/lib/schoolPublish';
import { scheduleRowsForEditing } from '@/lib/scheduleDisplay';
import { supabase, type ClassItem, type Store } from '@/lib/supabase';

type ScheduleDraft = { key: string; store: Store; lesson: PlannedClass; existingId?: string };

export function studioClassIds(schoolGroups: SchoolGroup[], classes: ClassItem[]) {
  const ids = new Set(classes.filter((cls) => cls.schedule_key).map((cls) => cls.id));
  for (const group of schoolGroups) {
    const lessons = planClasses(combineSchoolSchedules(group.stores).rows);
    const legacy = classes.filter((cls) => !cls.schedule_key && group.storeIds.has(cls.store_id));
    for (const cls of legacy) {
      const store = group.stores.find((item) => item.id === cls.store_id);
      if (store?.name !== cls.instructor) continue;
      const match = lessons.some((lesson) =>
        lesson.title.toLowerCase() === cls.title.trim().toLowerCase()
        && (lesson.weekly_schedule || '-') === cls.weekly_schedule
        && lesson.age_min === cls.age_min && lesson.age_max === cls.age_max
        && lesson.price_eur === Number(cls.price_eur));
      if (match) ids.add(cls.id);
    }
  }
  return ids;
}

export function studioScheduleDrafts(group: SchoolGroup, classes: ClassItem[]) {
    const records = classes.filter((cls) => group.storeIds.has(cls.store_id));
    const lessons = planClasses(combineSchoolSchedules(group.stores).rows);
    return lessons.flatMap((lesson) => {
      const title = lesson.title.normalize('NFC').toLowerCase();
      const sameTitle = records.filter((cls) => cls.title.trim().normalize('NFC').toLowerCase() === title);
      // Older records use a different key format. Do not create another copy of them.
      if (sameTitle.some((cls) => !cls.schedule_key?.startsWith('['))) return [];
      const sources = group.stores.filter((store) => scheduleRowsForEditing(store).rows.some((row) =>
        row.lesson.normalize('NFC').toLowerCase() === title && row.ages === lesson.submitted.ages
        && row.cost === lesson.submitted.cost && row.availability === lesson.submitted.availability));
      const store = sources.find((source) => source.published_at) ?? sources[0];
      if (!store) return [];
      if (sameTitle.some((cls) => cls.schedule_key === scheduledClassFields(cls.store_id, lesson).schedule_key)) return [];
      // Availability and price are editable. A changed key can still refer to the
      // same lesson; update its ID rather than publishing a second class.
      const sameTitlePlans = lessons.filter((plan) => plan.title.normalize('NFC').toLowerCase() === title);
      const candidates = sameTitle.length === 1 && sameTitlePlans.length === 1 ? sameTitle
        : sameTitle.filter((cls) => cls.age_min === lesson.age_min && cls.age_max === lesson.age_max);
      const matchingPlans = sameTitlePlans.filter((plan) => plan.age_min === lesson.age_min && plan.age_max === lesson.age_max);
      if (sameTitle.length && (!candidates.length || candidates.length !== 1
        || (sameTitlePlans.length !== 1 && matchingPlans.length !== 1))) return [];
      const existing = candidates[0];
      const target = existing ? group.stores.find((s) => s.id === existing.store_id) ?? store : store;
      return [{ key: scheduledClassFields(target.id, lesson).schedule_key, store: target, lesson, existingId: existing?.id }];
    });
}

export async function publishStudioClass(item: ClassItem | ScheduleDraft) {
  const publishedAt = new Date().toISOString();
  if (!('id' in item) && item.existingId) {
    return await supabase.from('classes').update({
      ...scheduledClassFields(item.store.id, item.lesson),
      ...(item.lesson.category ? { category: item.lesson.category } : {}),
      weekly_schedule: item.lesson.weekly_schedule || '-',
      age_min: item.lesson.age_min,
      age_max: item.lesson.age_max,
      price_eur: item.lesson.price_eur,
      capacity: item.lesson.capacity,
      duration_minutes: item.lesson.duration_minutes,
      published_at: publishedAt,
    }).eq('id', item.existingId).eq('store_id', item.store.id).select('id');
  }
  return 'id' in item
    ? await supabase.from('classes').update({ published_at: publishedAt }).eq('id', item.id).select('id')
    : await supabase.from('classes').upsert({
        store_id: item.store.id,
        ...scheduledClassFields(item.store.id, item.lesson),
        title: item.lesson.title,
        description: item.lesson.note || item.lesson.title,
        category: item.lesson.category || item.store.category,
        instructor: item.store.name,
        age_min: item.lesson.age_min,
        age_max: item.lesson.age_max,
        price_eur: item.lesson.price_eur,
        capacity: item.lesson.capacity,
        duration_minutes: item.lesson.duration_minutes,
        weekly_schedule: item.lesson.weekly_schedule || '-',
        published_at: publishedAt,
      }, { onConflict: 'store_id,schedule_key' }).select('id');

}
