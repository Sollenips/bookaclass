import { useState } from 'react';
import { ClassCard } from '@/components/ClassCard';
import { ScheduledClassCard } from '@/components/ScheduledClassCard';
import { categoryForClass } from '@/lib/classSearch';
import { ClassDetail } from '@/components/ClassDetail';
import { ClassReviewSummary } from '@/components/SchoolReviews';
import { groupClassSchedules } from '@/lib/classCardGroups';
import { groupScheduleOptions, formatWeeklyScheduleLines } from '@/lib/scheduleDisplay';
import { schoolPhotos } from '@/lib/schoolGroups';
import { useI18n } from '@/lib/i18nContext';
import type { SchoolReview } from '@/lib/schoolReviews';
import type { ClassItem, Store } from '@/lib/supabase';

const noBooking = () => {};

export function OwnerPreviewLessons({ classes, store, reviews, selected, onSelect }: {
  classes: ClassItem[];
  store: Store;
  reviews: SchoolReview[] | null;
  selected: ClassItem | null;
  onSelect: (cls: ClassItem | null) => void;
}) {
  const { t, lang } = useI18n();
  const [selections, setSelections] = useState<Record<string, string>>({});
  const cover = schoolPhotos([store])[0];
  if (selected) {
    const cls = { ...selected, store };
    return <ClassDetail cls={cls} schoolCover={cover} preview onBack={() => onSelect(null)}
      onTrial={noBooking} onEnroll={noBooking} onWaitlist={noBooking}
      reviews={(reviews ?? []).filter((review) => review.class_id === cls.id)}
      reviewsFailed={reviews === null} reviewAdmin={false} />;
  }
  const groups = [
    ...groupClassSchedules(classes.filter((cls) => cls.published_at)),
    ...groupClassSchedules(classes.filter((cls) => !cls.published_at)),
  ];
  if (!groups.length) return <p className="rounded-xl bg-white p-4 text-sm text-stone-600">
    {lang === 'el' ? 'Δεν υπάρχουν μαθήματα ακόμη.' : 'No classes yet.'}
  </p>;
  return <section aria-labelledby="preview-lessons-title">
    <h2 id="preview-lessons-title" className="mb-4 text-xl font-bold text-stone-900">
      {lang === 'el' ? 'Μαθήματα σχολής' : 'School classes'}
    </h2>
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {groups.map((options) => {
        const first = options[0];
        const lesson = options.find((option) => option.id === selections[first.id]) ?? first;
        const cls = { ...lesson, store };
        const { timed, unparsed } = groupScheduleOptions(options);
        const select = (id: string) => setSelections((current) => ({ ...current, [first.id]: id }));
        const schedule = <div className="grid gap-1">
          {timed.map(({ time, days }) => <div key={time} className="flex flex-wrap items-baseline gap-x-1.5">
            {days.map(({ label, id }, index) => <span key={`${label}:${id}`}>
              {index > 0 && <span aria-hidden="true" className="mr-1.5">&amp;</span>}
              {options.length > 1 ? <button type="button" aria-pressed={id === lesson.id}
                className="rounded px-0.5 hover:bg-teal-50 aria-pressed:bg-teal-50 aria-pressed:text-teal-800"
                onClick={(event) => { event.stopPropagation(); select(id); }}>{t(label)}</button> : t(label)}
            </span>)}
            <span className="whitespace-nowrap">{time}</span>
          </div>)}
          {unparsed.map((option) => options.length > 1
            ? <button key={option.id} type="button" aria-pressed={option.id === lesson.id}
                className="rounded text-left hover:bg-teal-50 aria-pressed:bg-teal-50"
                onClick={(event) => { event.stopPropagation(); select(option.id); }}>
                {formatWeeklyScheduleLines(option.weekly_schedule, t).join(' · ') || '—'}
              </button>
            : <span key={option.id}>{formatWeeklyScheduleLines(option.weekly_schedule, t).join(' · ') || '—'}</span>)}
        </div>;
        const reviewSummary = reviews && <ClassReviewSummary title={cls.title}
          reviews={reviews.filter((review) => !review.hidden && options.some((option) => option.id === review.class_id))} />;
        return <div key={first.id} className="flex min-w-0 flex-col gap-2">
          {!cls.published_at && <span className="self-start rounded-full bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-900">
            {lang === 'el' ? 'Μη δημοσιευμένο' : 'Unpublished'}
          </span>}
          {cls.schedule_key ? <ScheduledClassCard preview school={store} category={categoryForClass(cls)} cover={cover} schedule={schedule}
            classDescription={cls.description} monthlyPackages={cls.monthly_packages} reviewSummary={reviewSummary}
            lesson={{ title: cls.title, weekly_schedule: cls.weekly_schedule, capacity: cls.capacity, submitted: {
              ages: cls.schedule_ages || (cls.age_max == null ? `${cls.age_min}+` : `${cls.age_min}–${cls.age_max}`),
              cost: cls.schedule_cost ?? String(cls.price_eur),
              availability: cls.schedule_availability || String(cls.capacity),
            } }}
            onSelect={() => onSelect(cls)} onTrial={noBooking} onAction={async () => false} />
            : <ClassCard preview cls={cls} cover={cover} schedule={schedule} reviewSummary={reviewSummary}
                onSelect={() => onSelect(cls)} onTrial={noBooking} onEnroll={noBooking} onWaitlist={noBooking} />}
        </div>;
      })}
    </div>
  </section>;
}
