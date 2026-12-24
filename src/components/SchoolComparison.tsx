import { useEffect, useRef, useState } from 'react';
import { Calendar, Scale, X } from 'lucide-react';
import { MonthlyPackageDisclosure } from '@/components/MonthlyPackagePrices';
import { isClassFull } from '@/lib/availability';
import { useI18n } from '@/lib/i18nContext';
import { localizeLessonCost, parseLessonCost } from '@/lib/listingForm';
import { monthlyPackageSummary } from '@/lib/monthlyPackages';
import { WeeklySchedule } from '@/components/WeeklySchedule';
import { supabase, type ClassItem, type Teacher } from '@/lib/supabase';
import { getQualificationLabels } from '@/lib/teacherFields';

type ComparisonTeacher = Pick<Teacher, 'id' | 'store_id' | 'name' | 'academic_status' | 'other_qualification' | 'martial_arts_rank'>;

function comparableCost(lesson: ClassItem) {
  const packages = Object.entries(lesson.monthly_packages ?? {});
  if (packages.length) {
    if (packages.length !== 1) return null;
    const [key, amount] = packages[0];
    return Number.isFinite(amount) && amount >= 0 ? { amount, unit: `package:${key}` } : null;
  }
  if (!lesson.schedule_cost) {
    return Number.isFinite(lesson.price_eur) && lesson.price_eur > 0
      ? { amount: lesson.price_eur, unit: 'class' } : null;
  }
  const { amount, unit } = parseLessonCost(lesson.schedule_cost);
  return unit === 'legacy' ? null : { amount: Number(amount.replace(',', '.')), unit };
}

export function LessonComparison({ lessons, covers, onRemove, onSelectClass }: {
  lessons: ClassItem[];
  covers: ReadonlyMap<string, string>;
  onRemove: (key: string) => void;
  onSelectClass: (lesson: ClassItem) => void;
}) {
  const { t, tArea, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const el = lang === 'el';
  const [teachers, setTeachers] = useState<ComparisonTeacher[]>([]);
  const teacherIds = [...new Set(lessons.flatMap(({ teacher_id }) => teacher_id ? [teacher_id] : []))].sort().join(',');

  useEffect(() => {
    if (!open || !teacherIds) return;
    let active = true;
    void supabase.from('teachers').select('id,store_id,name,academic_status,other_qualification,martial_arts_rank')
      .in('id', teacherIds.split(',')).eq('status', 'published')
      .then(({ data, error }) => { if (active) setTeachers(error ? [] : data ?? []); });
    return () => { active = false; };
  }, [open, teacherIds]);

  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);

  if (!lessons.length) return null;

  const costs = lessons.map(comparableCost);
  const ratingClass = 'rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1.5';
  const fieldClass = 'rounded-lg px-2 py-1.5';
  const labelClass = 'text-xs text-stone-600';
  const highlightClass = 'block text-xs font-semibold text-emerald-800';

  return (
    <>
      <aside className="fixed inset-x-2 bottom-2 z-30 mx-auto max-w-3xl rounded-2xl border border-teal-200 bg-white p-3 shadow-xl sm:inset-x-4" aria-label={t('compare.title')}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ul className="flex flex-wrap gap-2">
            {lessons.map(lesson => (
              <li key={lesson.id} className="flex items-center gap-1 rounded-full bg-teal-50 pl-3 text-xs font-medium text-teal-900">
                {lesson.store?.name ?? lesson.title}
                <button type="button" className="rounded-full p-2 hover:bg-teal-100"
                  aria-label={t('compare.removeNamed', { name: lesson.title })} onClick={() => onRemove(lesson.id)}>
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <button type="button" disabled={lessons.length < 2} onClick={() => setOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50">
            <Scale className="h-4 w-4" aria-hidden="true" />
            {lessons.length < 2 ? t('plans.chooseTwo') : t('plans.compareCount', { count: lessons.length })}
          </button>
        </div>
      </aside>

      {open && (
        <dialog ref={dialog} onClose={() => setOpen(false)} aria-labelledby="lesson-comparison-title"
          className="m-auto max-h-[90dvh] w-[calc(100%_-_1rem)] max-w-5xl overflow-y-auto rounded-2xl bg-white text-stone-900 shadow-xl backdrop:bg-stone-950/60">
          <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-stone-200 bg-white px-3 py-3 sm:px-5">
            <h2 id="lesson-comparison-title" className="text-lg font-bold">{t('plans.compareTitle')}</h2>
            <button type="button" onClick={() => dialog.current?.close()} aria-label={t('compare.close')}
              className="rounded-lg p-2 hover:bg-stone-100">
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </header>
          <div className="grid snap-x grid-flow-col auto-cols-[minmax(10rem,1fr)] items-stretch gap-2 overflow-x-auto p-2 text-sm sm:auto-cols-[minmax(13rem,1fr)] sm:gap-4 sm:p-5"
            tabIndex={0} aria-label={t('compare.title')}>
            {lessons.map((lesson, index) => {
              const price = monthlyPackageSummary(lesson.monthly_packages, lang, t)
                ?? (lesson.schedule_cost ? localizeLessonCost(lesson.schedule_cost, t)
                  : lesson.price_eur > 0 ? `${lesson.price_eur} € ${t('card.perSession')}` : '—');
              const cost = costs[index];
              const comparable = costs.filter((other) => other?.unit === cost?.unit);
              const lowerPrice = cost && !comparable.some((other) => other && other.amount < cost.amount)
                && comparable.some((other) => other && other.amount > cost.amount);
              const access = lesson.store?.disability_access;
              const accessibleHighlight = access === true && lessons.some((other) => other.store?.disability_access === false);
              const teacher = teachers.find((item) => item.id === lesson.teacher_id && item.store_id === lesson.store_id);
              const qualifications = teacher ? getQualificationLabels(teacher.academic_status, t, teacher.other_qualification, teacher.martial_arts_rank) : [];
              const cover = covers.get(lesson.store_id) ?? lesson.image_url ?? lesson.store?.image_url;
              return (
                <section key={lesson.id} className="row-span-8 grid min-w-0 snap-start grid-rows-subgrid gap-1 break-words rounded-xl border border-stone-200 bg-white p-2 shadow-sm sm:p-3">
                  <div className="flex h-24 items-center justify-center overflow-hidden rounded-lg bg-stone-100 sm:h-32">
                    {cover ? <img src={cover} alt="" className="h-full w-full object-cover" loading="lazy" />
                      : <Calendar className="h-7 w-7 text-stone-400" aria-hidden="true" />}
                  </div>
                  <div className="px-2 pt-1">
                    {lesson.store && <p className="text-xs text-stone-600">{lesson.store.name} · {tArea(lesson.store.area)}</p>}
                    <h3 className="font-bold">{lesson.title}</h3>
                  </div>
                  <div className={lowerPrice ? ratingClass : fieldClass}>
                    <p className={labelClass}>{t('sched.cost')}</p>
                    <p className="font-semibold">{price}</p>
                    {lowerPrice && <span className={highlightClass}>{el ? 'Χαμηλότερη συγκρίσιμη τιμή' : 'Lowest comparable price'}</span>}
                    <MonthlyPackageDisclosure packages={lesson.monthly_packages} />
                  </div>
                  <div className={qualifications.length ? ratingClass : fieldClass}>
                    <p className={labelClass}>{el ? 'Εκπαιδευτής' : 'Instructor'}</p>
                    <p>{teacher?.name || lesson.instructor || '—'}</p>
                    {qualifications.length > 0 && <p className={highlightClass}>{qualifications.join(' · ')}</p>}
                  </div>
                  <div className={accessibleHighlight ? ratingClass : fieldClass}>
                    <p className={labelClass}>{el ? 'Προσβασιμότητα' : 'Accessibility'}</p>
                    <p>{access === true ? t('detail.accessible') : access === false ? t('detail.notAccessible') : '—'}</p>
                    {lesson.store?.accessibility_info && <p className={labelClass}>{lesson.store.accessibility_info}</p>}
                  </div>
                  <div className={fieldClass}><p className={labelClass}>{t('detail.schedule')}</p><WeeklySchedule schedule={lesson.weekly_schedule} /></div>
                  <div className={fieldClass}><p className={labelClass}>{t('sched.ages')}</p><p>{lesson.schedule_ages || (
                    lesson.age_max == null ? `${lesson.age_min}${t('card.yrsPlus')}` : `${lesson.age_min}–${lesson.age_max}`
                  )}</p></div>
                  <div className="space-y-2 border-t border-stone-100 px-2 pt-2">
                    <p className="text-xs font-medium text-teal-800">{t(lesson.store?.offers_free_trial === false || isClassFull(lesson) ? 'compare.trialUnavailable' : 'req.trialBtn')}</p>
                    <button type="button" onClick={() => { dialog.current?.close(); onSelectClass(lesson); }}
                      className="text-sm font-semibold text-teal-800 underline underline-offset-2">{t('compare.viewClass')}</button>
                  </div>
                </section>
              );
            })}
          </div>
        </dialog>
      )}
    </>
  );
}
