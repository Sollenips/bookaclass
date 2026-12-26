import { Calendar, MapPin, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '@/lib/i18nContext';
import { CATEGORY_COLORS, CATEGORY_CB_BADGES } from '@/lib/constants';
import { isUnlimitedCapacity } from '@/lib/availability';
import { localizeLessonCost } from '@/lib/listingForm';
import { WeeklySchedule } from '@/components/WeeklySchedule';
import type { ClassItem } from '@/lib/supabase';

type Lesson = Pick<ClassItem, 'title' | 'category' | 'weekly_schedule' | 'age_min' | 'age_max' | 'price_eur' | 'schedule_cost' | 'capacity' | 'image_url'>;
type School = { name: string; area: string; image_url: string | null };

export function AdminWaitlistClassCard({ lesson, school, count, selected, onSelect }: {
  lesson: Lesson | null; school: School | null; count: number; selected: boolean; onSelect: () => void;
}) {
  const { t, lang, tCat, tArea } = useI18n();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const cover = lesson?.image_url || school?.image_url;
  const color = CATEGORY_COLORS[lesson?.category ?? ''] ?? 'bg-stone-100 text-stone-700';
  return <article className={`overflow-hidden rounded-xl border bg-white shadow-sm ${selected ? 'border-teal-500' : 'border-stone-200'}`}>
    <div className="relative flex h-28 items-center justify-center bg-stone-100">
      {cover && cover !== failedUrl
        ? <img src={cover} alt="" loading="lazy" decoding="async" onError={() => setFailedUrl(cover)} className="h-full w-full object-contain" />
        : <Calendar className="h-7 w-7 text-stone-300" />}
      {lesson?.category && <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-semibold ${color} ${CATEGORY_CB_BADGES[lesson.category] ?? ''}`}>{tCat(lesson.category)}</span>}
    </div>
    <div className="space-y-2 p-3">
      <div>
        <p className="text-xs text-stone-500">{school?.name ?? '—'}</p>
        <h3 className="text-sm font-bold text-stone-900">{lesson?.title ?? '—'}</h3>
        {school?.area && <p className="mt-1 flex items-center gap-1 text-xs text-stone-500"><MapPin className="h-3 w-3" />{tArea(school.area)}</p>}
      </div>
      {lesson && <dl className="space-y-1 border-t border-stone-100 pt-2 text-xs">
        <div><dt className="text-stone-500">{t('detail.schedule')}</dt><dd className="font-medium text-stone-800"><WeeklySchedule schedule={lesson.weekly_schedule} /></dd></div>
        <div className="flex justify-between gap-2"><dt className="text-stone-500">{t('sched.ages')}</dt><dd>{lesson.age_min}{lesson.age_max == null ? '+' : `–${lesson.age_max}`}</dd></div>
        <div className="flex justify-between gap-2"><dt className="text-stone-500">{t('sched.cost')}</dt><dd>{lesson.schedule_cost ? localizeLessonCost(lesson.schedule_cost, t) : `${lesson.price_eur} €`}</dd></div>
        <div className="flex justify-between gap-2"><dt className="text-stone-500">{t('sched.availability')}</dt><dd>{isUnlimitedCapacity(lesson.capacity) ? t('sched.unlimited') : lesson.capacity}</dd></div>
      </dl>}
      <button type="button" onClick={onSelect} aria-pressed={selected}
        className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100">
        <UsersRound className="h-3.5 w-3.5" />{count} {lang === 'el' ? 'σε αναμονή' : 'waiting'}
      </button>
    </div>
  </article>;
}
