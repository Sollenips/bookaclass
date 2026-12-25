import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { OwnerPreviewLessons } from '@/components/OwnerPreviewLessons';
import { SchoolProfileOverview } from '@/components/SchoolProfileOverview';
import { SchoolReviews } from '@/components/SchoolReviews';
import { WeeklySchedule } from '@/components/WeeklySchedule';
import { isClassFull, isUnlimitedCapacity } from '@/lib/availability';
import { categoryForClass, includesSearch, normalizeSearch } from '@/lib/classSearch';
import { groupClassSchedules } from '@/lib/classCardGroups';
import { useI18n } from '@/lib/i18nContext';
import { formatScheduleAges, localizeLessonCost } from '@/lib/listingForm';
import { monthlyPackageSummary } from '@/lib/monthlyPackages';
import { locatedSchool, schoolPhotos, type SchoolGroup } from '@/lib/schoolGroups';
import type { SchoolReview } from '@/lib/schoolReviews';
import { supabase, STORE_DISPLAY_FIELDS, type ClassItem, type Store } from '@/lib/supabase';

export function AdminSchoolPreview({ group, reviews, onClose }: {
  group: SchoolGroup;
  reviews: SchoolReview[] | null;
  onClose: () => void;
}) {
  const { t, tCat, lang } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const [comparison, setComparison] = useState(false);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<ClassItem | null>(null);
  const [snapshot, setSnapshot] = useState<{ stores: Store[]; lessons: ClassItem[] } | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const panel = dialog.current;
    if (panel && !panel.open) panel.showModal();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const ids = [...group.storeIds];
    setLoadError(false);
    setSnapshot(null);
    const load = async () => {
      try {
        const [schools, classes] = await Promise.all([
          supabase.from('stores').select(STORE_DISPLAY_FIELDS).in('id', ids)
            .not('published_at', 'is', null).abortSignal(controller.signal),
          supabase.from('classes').select(`*, store:stores!inner(${STORE_DISPLAY_FIELDS})`).in('store_id', ids)
            .not('published_at', 'is', null).not('store.published_at', 'is', null)
            .order('created_at', { ascending: false }).abortSignal(controller.signal),
        ]);
        if (controller.signal.aborted) return;
        if (schools.error || classes.error) setLoadError(true);
        else setSnapshot({ stores: schools.data as Store[], lessons: classes.data as ClassItem[] });
      } catch {
        if (!controller.signal.aborted) setLoadError(true);
      }
    };
    void load();
    return () => controller.abort();
  }, [group, attempt]);

  const stores = snapshot?.stores ?? [];
  const school = stores.find(({ id }) => id === group.school.id) ?? stores[0];
  const storeIds = new Set(stores.map(({ id }) => id));
  const lessons = snapshot?.lessons ?? [];
  const visible = lessons.filter((lesson) => includesSearch(normalizeSearch(search),
    lesson.title, categoryForClass(lesson), tCat(categoryForClass(lesson))));
  const ordered = groupClassSchedules(visible).flat();
  const publicReviews = reviews?.filter((review) => !review.hidden && storeIds.has(review.store_id)) ?? null;
  const headings = ['sched.lesson', 'detail.schedule', 'sched.ages', 'sched.availability', 'sched.cost'];

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="admin-school-preview-title"
      className="m-auto max-h-[92dvh] w-[calc(100%-1rem)] max-w-6xl overflow-y-auto rounded-2xl border border-teal-100 bg-white text-stone-900 shadow-xl backdrop:bg-stone-950/55">
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-teal-100 bg-white px-4 py-3 sm:px-6">
        <h2 id="admin-school-preview-title" className="font-bold">{t('admin.schoolPreview')} · {school?.name ?? group.school.name}</h2>
        <form method="dialog">
          <button autoFocus type="submit" className="rounded-lg p-2 text-teal-800 hover:bg-teal-50" aria-label={t('listing.close')}>
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </form>
      </header>
      {loadError ? <div role="alert" className="flex items-center gap-3 p-6 text-sm text-rose-700">
        {t('browse.loadError')}
        <button type="button" className="rounded-lg border border-teal-200 px-3 py-1 text-teal-800"
          onClick={() => setAttempt((value) => value + 1)}>{t('admin.schoolPreviewRetry')}</button>
      </div> : !snapshot ? <p role="status" className="p-6 text-sm text-stone-600">{t('browse.loading')}</p>
        : !school ? <p role="status" className="p-6 text-sm text-stone-600">{t('admin.schoolPreviewUnavailable')}</p>
        : <div className="p-4 sm:p-6">
        <div className="mb-5 flex flex-wrap gap-2">
          {[false, true].map((showComparison) => (
            <button key={String(showComparison)} type="button" aria-pressed={comparison === showComparison}
              onClick={() => { setComparison(showComparison); setSelected(null); }}
              className="rounded-xl border border-teal-200 px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50 aria-pressed:bg-teal-800 aria-pressed:text-white">
              {t(showComparison ? 'admin.schoolPreviewComparison' : 'admin.schoolPreviewPublic')}
            </button>
          ))}
        </div>

        {!comparison && !selected && <SchoolProfileOverview school={school} photos={schoolPhotos(stores)}
          location={locatedSchool(stores)} description={school.description?.trim() || stores.find((store) => store.description?.trim())?.description} />}

        {!selected && (
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)}
              placeholder={t('admin.schoolPreviewSearch')} aria-label={t('admin.schoolPreviewSearch')}
              className="w-full max-w-xs rounded-xl border border-teal-200 px-3 py-2 text-sm" />
            <p className="text-sm text-stone-600" aria-live="polite">
              {t('admin.schoolPreviewCount', { visible: ordered.length, total: lessons.length })}
            </p>
          </div>
        )}

        {!visible.length ? <p className="rounded-xl bg-stone-50 p-4 text-sm text-stone-600">{t('admin.schoolPreviewEmpty')}</p>
          : comparison ? (
            <div className="max-h-[55dvh] overflow-auto rounded-xl border border-teal-100" tabIndex={0}
              role="region" aria-label={t('admin.schoolPreviewComparison')}>
              <table className="w-full min-w-[640px] border-separate border-spacing-0 text-left text-sm">
                <thead className="sticky top-0 bg-teal-50 text-teal-950">
                  <tr>{headings.map((label) => <th key={label} scope="col" className="px-3 py-2.5">{t(label)}</th>)}</tr>
                </thead>
                <tbody>
                  {ordered.map((lesson) => (
                    <tr key={lesson.id} className="align-top even:bg-stone-50">
                      <th scope="row" className="border-t border-stone-100 px-3 py-2.5 font-semibold">
                        {lesson.title}
                        <span className="block text-xs font-normal text-stone-600">{tCat(categoryForClass(lesson))}</span>
                      </th>
                      <td className="border-t border-stone-100 px-3 py-2.5"><WeeklySchedule schedule={lesson.weekly_schedule} /></td>
                      <td className="border-t border-stone-100 px-3 py-2.5">{formatScheduleAges(lesson.schedule_ages ?? '', t('sched.withCompanion')) || (lesson.age_max == null ? `${lesson.age_min}+` : `${lesson.age_min}–${lesson.age_max}`)}</td>
                      <td className="border-t border-stone-100 px-3 py-2.5">{isUnlimitedCapacity(lesson.capacity) ? t('sched.unlimited')
                        : isClassFull(lesson) ? t('waitlist.full') : lesson.capacity}</td>
                      <td className="border-t border-stone-100 px-3 py-2.5">
                        {monthlyPackageSummary(lesson.monthly_packages, lang, t) ??
                          (lesson.schedule_cost?.trim() ? localizeLessonCost(lesson.schedule_cost, t)
                            : lesson.schedule_cost == null ? localizeLessonCost(String(lesson.price_eur), t) : '—')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <OwnerPreviewLessons store={school} classes={visible} reviews={publicReviews} selected={selected} onSelect={setSelected} />}

        {!comparison && !selected && <SchoolReviews reviews={publicReviews ?? []} failed={reviews === null} admin={false} />}
      </div>}
    </dialog>
  );
}
