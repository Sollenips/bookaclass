import { planClasses, scheduledClassFields } from '@/lib/schoolPublish';
import { supabase, type ClassItem, type SubmittedScheduleRow } from '@/lib/supabase';

const titleKey = (title: string) => title.trim().normalize('NFC').toLowerCase();
type LessonUpdate = ReturnType<typeof scheduledClassFields> & {
  category?: string;
  id: string; title: string; weekly_schedule: string; capacity: number; age_min: number;
  age_max: number | null; price_eur: number; duration_minutes: number;
};

/** Only changed, already-published lessons are synchronized. New lessons still need approval. */
export function schoolLessonUpdates(before: SubmittedScheduleRow[], after: SubmittedScheduleRow[], classes: ClassItem[], reconcile = false) {
  const previous = planClasses(before);
  const next = planClasses(after);
  const updates: LessonUpdate[] = [];
  for (const lesson of next) {
    if (!reconcile && previous.some((p) => JSON.stringify(p) === JSON.stringify(lesson))) continue;
    const title = titleKey(lesson.title);
    const matches = classes.filter((c) => (reconcile || c.published_at) && titleKey(c.title) === title);
    if (!matches.length) continue;
    const plans = next.filter((p) => titleKey(p.title) === title);
    const oldPlans = previous.filter((p) => titleKey(p.title) === title);
    const previousAtThisTime = !reconcile && oldPlans.filter((p) => p.weekly_schedule === lesson.weekly_schedule);
    const canIdentifyByTime = previousAtThisTime && previousAtThisTime.length === 1
      && plans.filter((p) => p.weekly_schedule === lesson.weekly_schedule).length === 1;
    const matchedOldPlan = canIdentifyByTime ? previousAtThisTime[0] : undefined;
    const scheduledMatches = matchedOldPlan ? matches.filter((c) =>
      c.weekly_schedule === matchedOldPlan.weekly_schedule && c.age_min === matchedOldPlan.age_min
      && c.age_max === matchedOldPlan.age_max) : [];
    // Legacy duplicate listings can represent the same session. Apply a category-only
    // edit to all of them when the old and new plans identify that session uniquely.
    const reclassifiesDuplicateSession = !reconcile && scheduledMatches.length > 1
      && matchedOldPlan && lesson.category !== matchedOldPlan.category
      && JSON.stringify({ ...lesson, category: undefined }) === JSON.stringify({ ...matchedOldPlan, category: undefined })
      && scheduledMatches.every((c) => c.store_id === scheduledMatches[0].store_id);
    const matchesBySchedule = scheduledMatches.length === 1 || reclassifiesDuplicateSession;
    const candidates = matchesBySchedule ? scheduledMatches
      : matches.length === 1 && plans.length === 1 ? matches
      : matches.filter((c) => c.age_min === lesson.age_min && c.age_max === lesson.age_max);
    if ((!reclassifiesDuplicateSession && candidates.length !== 1) || (!matchesBySchedule && plans.length > 1
      && plans.filter((p) => p.age_min === lesson.age_min && p.age_max === lesson.age_max).length !== 1)) {
      throw new Error('Ambiguous lesson: ' + lesson.title);
    }
    const old = (matchesBySchedule ? matchedOldPlan : undefined) ?? (oldPlans.length === 1
      ? oldPlans[0]
      : oldPlans.find((p) => p.age_min === lesson.age_min && p.age_max === lesson.age_max));
    if (!old && !reconcile) throw new Error('Ambiguous lesson: ' + lesson.title);
    const scheduleChanged = reconcile || old?.weekly_schedule !== lesson.weekly_schedule;
    const agesChanged = reconcile || old?.submitted.ages !== lesson.submitted.ages;
    const costChanged = reconcile || old?.submitted.cost !== lesson.submitted.cost;
    const capacityChanged = reconcile || old?.submitted.availability !== lesson.submitted.availability;
    for (const existing of candidates) {
      if (updates.some((u) => u.id === existing.id)) throw new Error('Ambiguous lesson: ' + lesson.title);
      const merged = { ...lesson, submitted: {
        ages: agesChanged ? lesson.submitted.ages : existing.schedule_ages ?? old?.submitted.ages ?? '',
        cost: costChanged ? lesson.submitted.cost : existing.schedule_cost ?? old?.submitted.cost ?? '',
        availability: capacityChanged ? lesson.submitted.availability : existing.schedule_availability ?? old?.submitted.availability ?? '',
      } };
      updates.push({
        ...(lesson.category ? { category: lesson.category } : {}),
        id: existing.id, title: existing.title, ...scheduledClassFields(existing.store_id, merged),
        weekly_schedule: scheduleChanged ? lesson.weekly_schedule || '-' : existing.weekly_schedule || '-',
        capacity: capacityChanged ? lesson.capacity : existing.capacity,
        age_min: agesChanged ? lesson.age_min : existing.age_min,
        age_max: agesChanged ? lesson.age_max : existing.age_max,
        price_eur: costChanged ? lesson.price_eur : Number(existing.price_eur),
        duration_minutes: scheduleChanged ? lesson.duration_minutes : existing.duration_minutes,
      });
    }
  }
  return updates;
}

export async function syncSchoolLessons(storeIds: string[], weeklySchedule: string | null, updates: ReturnType<typeof schoolLessonUpdates>) {
  const { data, error } = await supabase.rpc('admin_save_school_schedule', {
    p_store_ids: storeIds, p_weekly_schedule: weeklySchedule, p_lessons: updates,
  });
  if (error || data !== updates.length) throw new Error(error?.message ?? 'Lesson synchronization failed');
}
