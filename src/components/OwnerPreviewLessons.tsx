import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { ClassCard } from '@/components/ClassCard';
import { ScheduledClassCard } from '@/components/ScheduledClassCard';
import { categoryForClass } from '@/lib/classSearch';
import { ClassDetail } from '@/components/ClassDetail';
import { ClassReviewSummary } from '@/components/SchoolReviews';
import { groupClassSchedules } from '@/lib/classCardGroups';
import { compactScheduleOptionDays, groupScheduleOptions, formatWeeklyScheduleLines } from '@/lib/scheduleDisplay';
import { schoolPhotos } from '@/lib/schoolGroups';
import { useI18n } from '@/lib/i18nContext';
import type { SchoolReview } from '@/lib/schoolReviews';
import type { ClassItem, Store } from '@/lib/supabase';

const noBooking = () => {};

export function OwnerPreviewLessons({ classes, store, reviews, selected, onSelect, onSaveOrder, orderRequest = 0 }: {
  classes: ClassItem[];
  store: Store;
  reviews: SchoolReview[] | null;
  selected: ClassItem | null;
  onSelect: (cls: ClassItem | null) => void;
  onSaveOrder?: (groups: string[][]) => Promise<boolean>;
  orderRequest?: number;
}) {
  const { t, lang } = useI18n();
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [editingOrder, setEditingOrder] = useState(false);
  const [draftOrder, setDraftOrder] = useState<string[] | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [orderError, setOrderError] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);
  const canReorder = Boolean(onSaveOrder);
  useEffect(() => {
    if (canReorder && orderRequest > 0) setEditingOrder(true);
  }, [canReorder, orderRequest]);
  useEffect(() => {
    if (!editingOrder) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById('preview-lessons-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [editingOrder]);
  const baseGroups = [
    ...groupClassSchedules(classes.filter((cls) => cls.published_at)),
    ...groupClassSchedules(classes.filter((cls) => !cls.published_at)),
  ];
  const byId = new Map(baseGroups.map(group => [group[0].id, group]));
  const groups = draftOrder
    ? [...draftOrder.flatMap(id => byId.has(id) ? [byId.get(id)!] : []),
      ...baseGroups.filter(group => !draftOrder.includes(group[0].id))]
    : baseGroups;
  const moveGroup = (from: number, to: number) => {
    if (from === to || !groups[from] || !groups[to] ||
      Boolean(groups[from][0].published_at) !== Boolean(groups[to][0].published_at)) return;
    const ids = groups.map(group => group[0].id);
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    setDraftOrder(ids);
    setOrderError(false);
  };
  const saveOrder = async () => {
    if (!onSaveOrder) return;
    setSavingOrder(true);
    setOrderError(false);
    try {
      if (!await onSaveOrder(groups.map(group => group.map(lesson => lesson.id)))) {
        setOrderError(true);
        return;
      }
      setDraftOrder(null);
      setEditingOrder(false);
    } catch {
      setOrderError(true);
    } finally { setSavingOrder(false); }
  };
  const cover = schoolPhotos([store])[0];
  if (selected) {
    const cls = { ...selected, store: onSaveOrder ? store : selected.store ?? store };
    return <ClassDetail cls={cls} schoolCover={schoolPhotos([cls.store])[0] ?? cover} preview onBack={() => onSelect(null)}
      onTrial={noBooking} onEnroll={noBooking} onWaitlist={noBooking}
      reviews={(reviews ?? []).filter((review) => review.class_id === cls.id)}
      reviewsFailed={reviews === null} reviewAdmin={false} />;
  }
  if (!groups.length) return <p className="rounded-xl bg-white p-4 text-sm text-stone-600">
    {lang === 'el' ? 'Δεν υπάρχουν μαθήματα ακόμη.' : 'No classes yet.'}
  </p>;
  return <section aria-labelledby="preview-lessons-title">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 id="preview-lessons-title" className="scroll-mt-24 text-xl font-bold text-stone-900">
        {lang === 'el' ? 'Μαθήματα σχολής' : 'School classes'}
      </h2>
      {onSaveOrder && groups.length > 1 && (editingOrder ? <div className="flex flex-wrap gap-2">
        <button type="button" disabled={savingOrder || !draftOrder} onClick={() => void saveOrder()}
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {lang === 'el' ? 'Αποθήκευση σειράς' : 'Save order'}
        </button>
        <button type="button" disabled={savingOrder} onClick={() => { setEditingOrder(false); setDraftOrder(null); setOrderError(false); }}
          className="rounded-lg border border-teal-200 bg-white px-4 py-2 text-sm font-semibold text-teal-800">
          {lang === 'el' ? 'Ακύρωση' : 'Cancel'}
        </button>
      </div> : <button type="button" onClick={() => setEditingOrder(true)}
        className="rounded-lg border border-teal-200 bg-white px-4 py-2 text-sm font-semibold text-teal-800">
        {lang === 'el' ? 'Αλλαγή σειράς καρτών' : 'Reorder cards'}
      </button>)}
    </div>
    {editingOrder && <p className="mb-3 text-sm text-teal-900">{lang === 'el'
      ? 'Σύρε από τη λαβή ή χρησιμοποίησε τα βελάκια. Αποθήκευσε όταν τελειώσεις.'
      : 'Drag the handle or use the arrows. Save when finished.'}</p>}
    {orderError && <p role="alert" className="mb-3 text-sm text-rose-700">{lang === 'el'
      ? 'Η σειρά δεν αποθηκεύτηκε. Δοκίμασε ξανά ή άνοιξε ξανά την προεπισκόπηση.'
      : 'Could not save the order. Try again or reopen the preview.'}</p>}
    <div ref={grid} className={editingOrder ? "grid grid-cols-2 items-start gap-2 sm:grid-cols-3 lg:grid-cols-4" : "grid gap-6 sm:grid-cols-2 lg:grid-cols-3"}
      onPointerMove={event => {
        if (dragging.current === null) return;
        const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-preview-card-index]');
        if (!target || !grid.current?.contains(target)) return;
        const index = Number(target.dataset.previewCardIndex);
        const from = dragging.current;
        if (from !== index && groups[index] && Boolean(groups[from]?.[0].published_at) === Boolean(groups[index][0].published_at)) {
          moveGroup(from, index);
          dragging.current = index;
        }
      }}
      onPointerUp={() => { dragging.current = null; }}
      onPointerCancel={() => { dragging.current = null; }}
      onLostPointerCapture={() => { dragging.current = null; }}>
      {groups.map((options, index) => {
        const first = options[0];
        const lesson = options.find((option) => option.id === selections[first.id]) ?? first;
        const cls = { ...lesson, store: onSaveOrder ? store : lesson.store ?? store };
        const { timed, unparsed } = groupScheduleOptions(options);
        const select = (id: string) => setSelections((current) => ({ ...current, [first.id]: id }));
        const schedule = <div className="grid gap-1">
          {timed.map(({ time, days }) => <div key={time} className="flex flex-wrap items-baseline gap-x-1.5">
            {compactScheduleOptionDays(days).map(({ label, lastLabel, id }, index) => <span key={`${label}:${id}`}>
              {index > 0 && <span aria-hidden="true" className="mr-1.5">&amp;</span>}
              {options.length > 1 ? <button type="button" aria-pressed={id === lesson.id}
                className="rounded px-0.5 hover:bg-teal-50 aria-pressed:bg-teal-50 aria-pressed:text-teal-800"
                onClick={(event) => { event.stopPropagation(); select(id); }}>{(label === lastLabel ? t(label) : t('detail.scheduleDayRange', { first: t(label), last: t(lastLabel) }))}</button> : (label === lastLabel ? t(label) : t('detail.scheduleDayRange', { first: t(label), last: t(lastLabel) }))}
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
        return <div key={first.id} data-preview-card-index={index} className={editingOrder ? "flex min-w-0 flex-col gap-1.5 rounded-xl border border-teal-200 bg-white p-2" : "flex min-w-0 flex-col gap-2"}>
          {editingOrder && <div className="flex items-center gap-1 rounded-lg border border-teal-200 bg-white p-1">
            <button type="button" disabled={savingOrder} aria-label={lang === 'el' ? 'Σύρε την κάρτα' : 'Drag card'}
              className="touch-none cursor-grab rounded p-1.5 text-teal-800 active:cursor-grabbing"
              onPointerDown={event => {
                if (savingOrder || event.button !== 0) return;
                event.preventDefault();
                dragging.current = index;
                grid.current?.setPointerCapture(event.pointerId);
              }}><GripVertical className="h-5 w-5" aria-hidden="true" /></button>
            <span className="flex-1 text-sm font-semibold text-teal-900">#{index + 1}</span>
            <button type="button" disabled={savingOrder || index === 0 || Boolean(groups[index - 1]?.[0].published_at) !== Boolean(first.published_at)}
              aria-label={lang === 'el' ? 'Μετακίνηση πάνω' : 'Move up'} onClick={() => moveGroup(index, index - 1)}
              className="rounded border border-teal-100 p-1.5 text-teal-800 disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
            <button type="button" disabled={savingOrder || index === groups.length - 1 || Boolean(groups[index + 1]?.[0].published_at) !== Boolean(first.published_at)}
              aria-label={lang === 'el' ? 'Μετακίνηση κάτω' : 'Move down'} onClick={() => moveGroup(index, index + 1)}
              className="rounded border border-teal-100 p-1.5 text-teal-800 disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
          </div>}
          {editingOrder ? <div className="min-w-0">
            <div className="flex h-16 items-center justify-center overflow-hidden rounded-lg bg-stone-100 sm:h-20">
              {(cls.image_url || schoolPhotos([cls.store ?? store])[0] || cover) &&
                <img src={cls.image_url || schoolPhotos([cls.store ?? store])[0] || cover} alt="" loading="lazy"
                  className="h-full w-full object-contain" />}
            </div>
            <p className="mt-1.5 break-words text-sm font-bold leading-tight text-stone-900">{cls.title}</p>
            <div className="mt-1 break-words text-xs leading-snug text-stone-600">{formatWeeklyScheduleLines(cls.weekly_schedule, t).slice(0, 2).join(" · ") || "—"}</div>
            {!cls.published_at && <p className="mt-1 text-xs font-semibold text-amber-800">{lang === 'el' ? 'Μη δημοσιευμένο' : 'Unpublished'}</p>}
          </div> : <>
          {!cls.published_at && <span className="self-start rounded-full bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-900">
            {lang === 'el' ? 'Μη δημοσιευμένο' : 'Unpublished'}
          </span>}
          {cls.schedule_key ? <ScheduledClassCard preview groupMaxSize={cls.group_max_size} school={cls.store ?? store} category={categoryForClass(cls)} cover={cls.image_url || schoolPhotos([cls.store ?? store])[0] || cover} schedule={schedule}
            classDescription={cls.description} monthlyPackages={cls.monthly_packages} reviewSummary={reviewSummary}
            lesson={{ title: cls.title, weekly_schedule: cls.weekly_schedule, capacity: cls.capacity, submitted: {
              ages: cls.schedule_ages || (cls.age_max == null ? `${cls.age_min}+` : `${cls.age_min}–${cls.age_max}`),
              cost: cls.schedule_cost ?? String(cls.price_eur),
              availability: cls.schedule_availability || String(cls.capacity),
            } }}
            onSelect={() => onSelect(cls)} onTrial={noBooking} onAction={async () => false} />
            : <ClassCard preview cls={cls} cover={cls.image_url || schoolPhotos([cls.store ?? store])[0] || cover} schedule={schedule} reviewSummary={reviewSummary}
                onSelect={() => onSelect(cls)} onTrial={noBooking} onEnroll={noBooking} onWaitlist={noBooking} />}
          </>}
        </div>;
      })}
    </div>
  </section>;
}
