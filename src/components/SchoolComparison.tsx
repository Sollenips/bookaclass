import { useEffect, useRef, useState } from 'react';
import { Scale, X } from 'lucide-react';
import { MonthlyPackageDisclosure } from '@/components/MonthlyPackagePrices';
import { isClassFull } from '@/lib/availability';
import { useI18n } from '@/lib/i18nContext';
import { localizeLessonCost } from '@/lib/listingForm';
import { monthlyPackageSummary } from '@/lib/monthlyPackages';
import { WeeklySchedule } from '@/components/WeeklySchedule';
import type { ClassItem } from '@/lib/supabase';

export function LessonComparison({ lessons, onRemove, onSelectClass }: {
  lessons: ClassItem[];
  onRemove: (key: string) => void;
  onSelectClass: (lesson: ClassItem) => void;
}) {
  const { t, tArea, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);

  if (!lessons.length) return null;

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
          <div className="flex snap-x gap-2 overflow-x-auto p-2 sm:gap-4 sm:p-5" tabIndex={0} aria-label={t('compare.title')}>
            {lessons.map(lesson => {
              const price = monthlyPackageSummary(lesson.monthly_packages, lang, t)
                ?? (lesson.schedule_cost ? localizeLessonCost(lesson.schedule_cost, t)
                  : lesson.price_eur > 0 ? `${lesson.price_eur} € ${t('card.perSession')}` : '—');
              return (
                <section key={lesson.id} className="min-w-0 flex-[0_0_calc(50%_-_0.25rem)] snap-start break-words rounded-xl border border-stone-200 p-2 sm:flex-1 sm:p-4">
                  <h3 className="font-bold">{lesson.store?.name ?? lesson.title}</h3>
                  {lesson.store && <p className="mt-1 text-sm text-stone-600">{lesson.title} · {tArea(lesson.store.area)}</p>}
                  <dl className="mt-2 space-y-2 text-sm">
                    <div><dt className="text-xs text-stone-600">{t('sched.cost')}</dt><dd>{price}</dd></div>
                    <div><dt className="text-xs text-stone-600">{t('detail.schedule')}</dt><dd>{<WeeklySchedule schedule={lesson.weekly_schedule} />}</dd></div>
                    <div><dt className="text-xs text-stone-600">{t('sched.ages')}</dt><dd>{lesson.schedule_ages || (
                      lesson.age_max == null ? `${lesson.age_min}${t('card.yrsPlus')}` : `${lesson.age_min}–${lesson.age_max} ${t('card.yrs')}`
                    )}</dd></div>
                  </dl>
                  <MonthlyPackageDisclosure packages={lesson.monthly_packages} />
                  <p className="my-2 text-xs font-medium text-teal-800">{t(lesson.store?.offers_free_trial === false || isClassFull(lesson) ? 'compare.trialUnavailable' : 'req.trialBtn')}</p>
                  <button type="button" onClick={() => { dialog.current?.close(); onSelectClass(lesson); }}
                    className="text-sm font-semibold text-teal-800 underline underline-offset-2">{t('compare.viewClass')}</button>
                </section>
              );
            })}
          </div>
        </dialog>
      )}
    </>
  );
}
