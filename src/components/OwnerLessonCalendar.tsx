import { useId, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { athensCalendarToday, calendarMonthCells, lessonsOnCalendarDay, type CalendarLesson } from '@/lib/ownerCalendar';

type Props = { lessons: CalendarLesson[]; el: boolean; compact?: boolean; incomplete?: boolean };
const dateKey = (date: Date) => date.toISOString().slice(0, 10);

export function OwnerLessonCalendar({ lessons, el, compact = false, incomplete = false }: Props) {
  const id = useId();
  const [today] = useState(() => athensCalendarToday());
  const [month, setMonth] = useState(() => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)));
  const [selected, setSelected] = useState(() => dateKey(today));
  const [open, setOpen] = useState(false);
  const locale = el ? 'el-GR' : 'en-GB';
  const format = (date: Date, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(date);
  const cells = useMemo(() => calendarMonthCells(month), [month]);
  const entries = useMemo(() => new Map(cells.filter((day): day is Date => day !== null)
    .map((day) => [dateKey(day), lessonsOnCalendarDay(lessons, day)])), [cells, lessons]);
  const selectedLessons = entries.get(selected) ?? [];
  const shift = (amount: number) => {
    const next = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + amount, 1));
    setMonth(next);
    setSelected(dateKey(next));
  };
  const nav = 'grid h-8 w-8 place-items-center rounded-lg border border-teal-100 text-teal-800 hover:bg-teal-50';
  const content = (
    <div id={id} className="min-w-0">
      <div className="mb-3 flex items-center justify-between gap-1">
        <button type="button" className={nav} onClick={() => shift(-1)} aria-label={el ? 'Προηγούμενος μήνας' : 'Previous month'}><ChevronLeft size={18} /></button>
        <span className="text-center text-sm font-bold text-teal-900">{format(month, { month: 'long', year: 'numeric' })}</span>
        <button type="button" className={nav} onClick={() => shift(1)} aria-label={el ? 'Επόμενος μήνας' : 'Next month'}><ChevronRight size={18} /></button>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: 7 }, (_, i) => <span key={i} className="text-center text-xs font-semibold text-stone-500">
          {format(new Date(Date.UTC(2024, 0, 1 + i)), { weekday: 'short' }).replace(/\.$/, '')}
        </span>)}
        {cells.map((day, i) => {
          if (!day) return <span key={`blank-${i}`} />;
          const key = dateKey(day);
          const count = entries.get(key)?.length ?? 0;
          return <button key={key} type="button" aria-pressed={selected === key}
            aria-label={`${format(day, { dateStyle: 'full' })} · ${count} ${el ? 'μαθήματα' : 'lessons'}`}
            onClick={() => setSelected(key)}
            className={`flex min-h-9 flex-col items-center justify-center rounded-lg text-sm font-semibold ${selected === key
              ? 'bg-teal-700 text-white' : 'text-stone-800 hover:bg-teal-50'} ${key === dateKey(today) ? 'ring-1 ring-teal-500' : ''}`}>
            {day.getUTCDate()}
            <span aria-hidden="true" className={`h-1 w-1 rounded-full ${count ? (selected === key ? 'bg-white' : 'bg-teal-600') : 'invisible'}`} />
          </button>;
        })}
      </div>
      <div className="mt-3 border-t border-teal-100 pt-3" aria-live="polite">
        <p className="text-sm font-bold text-teal-900">{format(new Date(selected + 'T00:00:00Z'), { day: 'numeric', month: 'long' })}</p>
        {selectedLessons.length ? <ul className="mt-2 space-y-2">
          {selectedLessons.map(({ lesson, start, end }) => <li key={`${lesson.id}-${start}`} className="rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-950">
            <span className="font-semibold">{start}{end ? `–${end}` : ''}</span> · {lesson.title}
            {lesson.location && <span className="block text-xs text-stone-600">{lesson.location}</span>}
            {!lesson.published_at && <span className="block text-xs text-stone-600">{el ? 'Μη δημοσιευμένο' : 'Unpublished'}</span>}
          </li>)}
        </ul> : <p className="mt-1 text-sm text-stone-600">{el ? 'Δεν υπάρχουν μαθήματα αυτή την ημέρα.' : 'No lessons on this day.'}</p>}
      </div>
      <p className="mt-3 text-xs text-stone-500">{el ? 'Με βάση το εβδομαδιαίο πρόγραμμα.' : 'Based on the weekly schedule.'}</p>
      {incomplete && <p role="status" className="mt-2 text-xs text-amber-800">{el ? 'Μέρος του προγράμματος δεν φορτώθηκε.' : 'Part of the schedule could not be loaded.'}</p>}
    </div>
  );
  const heading = <><CalendarDays className="h-5 w-5 shrink-0" aria-hidden="true" />{el ? 'Πρόγραμμα' : 'Calendar'}</>;
  if (compact) return <section className="rounded-xl border border-teal-200 bg-white p-2">
    <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}
      className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold text-teal-900">
      {heading}<ChevronRight className={`ml-auto h-4 w-4 transition-transform ${open ? 'rotate-90' : ''}`} />
    </button>
    <div hidden={!open}>{content}</div>
  </section>;
  return <section className="rounded-2xl border border-teal-100 bg-white p-4 shadow-sm">
    <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-teal-950">{heading}</h2>
    {content}
  </section>;
}
