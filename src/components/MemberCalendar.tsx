import { BookingQr } from '@/components/BookingCheckIn';
import { useId, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '@/lib/i18nContext';
import type { RequestStatus } from '@/lib/supabase';

type CalendarRequest = {
  id: string;
  title: string;
  school: string | null;
  schoolAddress?: string;
  completed?: boolean;
  review?: { rating: number; comment: string | null };
  status: RequestStatus;
  preferred_date: string | null;
  preferred_time: string | null;
};

const calendarStatuses = ['confirmed', 'pending', 'cancelled', 'completed'] as const;
type CalendarStatus = (typeof calendarStatuses)[number];

const statusStyles: Record<RequestStatus | 'completed', string> = {
  confirmed: 'bg-teal-100 text-teal-900',
  approved: 'bg-teal-100 text-teal-900',
  pending: 'bg-amber-100 text-amber-900',
  cancelled: 'bg-rose-100 text-rose-900',
  rejected: 'bg-stone-200 text-stone-700',
  completed: 'bg-indigo-100 text-indigo-900',
};

const festiveDays = {
  christmas: {
    image: '/member-calendar-christmas.svg',
    el: 'ΚΑΛΑ ΧΡΙΣΤΟΥΓΕΝΝΑ',
    en: 'MERRY CHRISTMAS',
  },
  epiphany: {
    image: '/member-calendar-epiphany.svg',
    el: 'Θεοφάνεια',
    en: 'Epiphany',
  },
  march25: {
    image: '/member-calendar-march-25.svg',
    el: '25η Μαρτίου',
    en: 'Greek Independence Day',
  },
  holySpirit: {
    image: '/member-calendar-holy-spirit.svg',
    el: 'Αγίου Πνεύματος',
    en: 'Holy Spirit Monday',
  },
  august15: {
    image: '/member-calendar-august-15.svg',
    el: 'Δεκαπενταύγουστος',
    en: 'Dormition of the Virgin Mary',
  },
  holySaturday: {
    image: '/member-calendar-holy-saturday.svg',
    el: 'Μεγάλο Σάββατο',
    en: 'Holy Saturday',
  },
  easter: {
    image: '/member-calendar-easter-sunday.svg',
    el: 'Κυριακή του Πάσχα',
    en: 'Orthodox Easter Sunday',
  },
  newYear: {
    image: '/member-calendar-new-year-2027.svg',
    el: 'ΕΥΤΥΧΙΣΜΕΝΟ ΤΟ 2027',
    en: 'HAPPY NEW YEAR 2027',
  },
};

function orthodoxEaster(year: number) {
  const lunarOffset = (19 * (year % 19) + 15) % 30;
  const weekdayOffset = (2 * (year % 4) + 4 * (year % 7) - lunarOffset + 34) % 7;
  const julianDate = lunarOffset + weekdayOffset + 114;
  const gregorianOffset = Math.floor(year / 100) - Math.floor(year / 400) - 2;
  return new Date(Date.UTC(year, Math.floor(julianDate / 31) - 1, julianDate % 31 + 1 + gregorianOffset));
}

function athensToday() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Athens', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-');
}

export function MemberCalendar<T extends CalendarRequest>({ requests, renderBookingAction }: {
  requests: T[] | null;
  renderBookingAction: (request: T) => ReactNode;
}) {
  const { t, lang } = useI18n();
  const headingId = useId();
  const today = athensToday();
  const [month, setMonth] = useState(() => new Date(today.slice(0, 7) + '-01T00:00:00Z'));
  const [selected, setSelected] = useState(today);
  const [selectedStatus, setSelectedStatus] = useState<CalendarStatus | null>(null);
  const locale = lang === 'el' ? 'el-GR' : 'en-GB';
  const yy = month.getUTCFullYear();
  const mm = month.getUTCMonth();
  const easterSunday = orthodoxEaster(yy);
  const holySaturday = new Date(easterSunday);
  holySaturday.setUTCDate(holySaturday.getUTCDate() - 1);
  const easterKey = easterSunday.toISOString().slice(0, 10);
  const holySaturdayKey = holySaturday.toISOString().slice(0, 10);

  const holySpirit = new Date(easterSunday);
  holySpirit.setUTCDate(holySpirit.getUTCDate() + 50);
  const holySpiritKey = holySpirit.toISOString().slice(0, 10);
  const monthLabel = month.toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const leading = (month.getUTCDay() + 6) % 7;
  const dayCount = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
  const weekdays = Array.from({ length: 7 }, (_, index) =>
    new Date(Date.UTC(2024, 0, index + 1)).toLocaleDateString(locale, { weekday: 'short', timeZone: 'UTC' }));
  const byDay = new Map<string, T[]>();
  for (const request of requests ?? []) {
    if (!request.preferred_date || request.status === 'cancelled' || request.status === 'rejected') continue;
    const entries = byDay.get(request.preferred_date) ?? [];
    entries.push(request);
    byDay.set(request.preferred_date, entries);
  }
  const selectedRequests = [...(byDay.get(selected) ?? [])].sort((a, b) =>
    (a.preferred_time ?? '').localeCompare(b.preferred_time ?? ''));
  const displayedRequests = selectedStatus === null ? selectedRequests : (requests ?? []).filter(({ status, completed }) =>
    completed ? selectedStatus === 'completed'
      : status === selectedStatus
        || (selectedStatus === 'confirmed' && status === 'approved')
        || (selectedStatus === 'cancelled' && status === 'rejected'),
  );
  const formatDay = (date: Date) => date.toLocaleDateString(locale, {
    weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC',
  });
  const changeMonth = (offset: number) => {
    const next = new Date(Date.UTC(yy, mm + offset, 1));
    setMonth(next);
    setSelectedStatus(null);
    const first = next.toISOString().slice(0, 10);
    setSelected(today.slice(0, 7) === first.slice(0, 7) ? today : first);
  };

  return (
    <section aria-labelledby={headingId} className="space-y-3 rounded-xl border border-stone-200 bg-white p-3 sm:p-4">
      <h3 id={headingId} className="font-bold">{t('student.calendar')}</h3>
      <div className="flex items-center justify-between gap-2">
        <button type="button" aria-label={t('student.previousMonth')} onClick={() => changeMonth(-1)}
          className="rounded-lg border border-stone-200 p-2 text-teal-800 hover:bg-teal-50">
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <p aria-live="polite" className="font-semibold capitalize">{monthLabel}</p>
        <button type="button" aria-label={t('student.nextMonth')} onClick={() => changeMonth(1)}
          className="rounded-lg border border-stone-200 p-2 text-teal-800 hover:bg-teal-50">
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-stone-200 bg-stone-200">
        {weekdays.map(day => <span key={day} className="bg-stone-50 py-2 text-center text-xs font-semibold">{day}</span>)}
        {Array.from({ length: Math.ceil((leading + dayCount) / 7) * 7 }, (_, index) => {
          const day = index - leading + 1;
          if (day < 1 || day > dayCount) return <span key={index} aria-hidden="true" className="bg-stone-50" />;
          const date = new Date(Date.UTC(yy, mm, day));
          const key = date.toISOString().slice(0, 10);
          const entries = byDay.get(key) ?? [];
          const christmas = mm === 11 && day === 25;
          const newYear = key === '2027-01-01';
          const celebration = christmas ? festiveDays.christmas
            : newYear ? festiveDays.newYear
            : mm === 0 && day === 6 ? festiveDays.epiphany
            : mm === 2 && day === 25 ? festiveDays.march25
            : key === holySaturdayKey ? festiveDays.holySaturday
            : key === easterKey ? festiveDays.easter
            : key === holySpiritKey ? festiveDays.holySpirit
            : mm === 7 && day === 15 ? festiveDays.august15
            : null;
          const dayLabel = [
            formatDay(date),
            celebration?.[lang],
            entries.length ? t('student.calendarCount', { count: entries.length }) : null,
          ].filter(Boolean).join(', ');
          return (
            <button type="button" key={index} onClick={() => { setSelected(key); setSelectedStatus(null); }}
              aria-label={dayLabel}
              aria-current={key === today ? 'date' : undefined} aria-pressed={selectedStatus === null && key === selected}
              className={`relative flex min-h-11 min-w-0 flex-col items-center gap-1 bg-white p-1 text-xs hover:bg-teal-50 focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-800 aria-pressed:bg-teal-50 sm:min-h-16 sm:items-stretch sm:p-1.5 ${christmas ? 'xm-cell bg-amber-50' : newYear ? 'ny-cell bg-amber-50' : ''}`}>
              <span className={`self-center rounded-full px-1.5 py-0.5 sm:self-start ${key === today ? 'bg-teal-800 font-bold text-white' : ''}`}>{day}</span>
              {celebration && (
                <span className="relative z-10 flex min-w-0 flex-col items-center gap-0.5">
                  <img src={celebration.image} alt={christmas ? '' : celebration[lang]}
                    className={christmas ? 'member-calendar-tree h-7 w-auto sm:h-12' : 'h-auto max-h-16 w-full max-w-28'} />
                  {christmas && <span className="text-center text-[8px] font-bold leading-tight text-amber-900 sm:text-[10px]">{celebration[lang]}</span>}
                </span>
              )}
              {entries.length > 0 && (
                <span aria-hidden="true" className="flex max-w-full items-center gap-0.5 sm:flex-col sm:items-stretch">
                  {entries.slice(0, 2).map(entry => (
                    <span key={entry.id} className={`relative h-2 w-2 overflow-hidden rounded-full sm:h-auto sm:w-auto sm:rounded sm:px-1 sm:py-0.5 ${entry.completed ? 'bg-green-600 sm:bg-indigo-100 sm:pb-4 sm:text-indigo-900' : statusStyles[entry.status]}`}>
                      <span className="hidden truncate sm:block">{entry.title}</span>
                      {entry.completed && (
                        <span className="pointer-events-none absolute -left-[10%] bottom-0 hidden w-[120%] -rotate-[10deg] border-y border-green-800 bg-green-700 text-center text-[8px] font-bold leading-3 tracking-wide text-white sm:block">
                          {lang === 'el' ? 'ΕΠΙΤΥΧΙΑ' : 'SUCCESS'}
                        </span>
                      )}
                    </span>
                  ))}
                  {entries.length > 2 && <span className="hidden text-[10px] sm:inline">+{entries.length - 2}</span>}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <ul className="flex flex-wrap gap-2 text-xs">
        {calendarStatuses.map(status => (
          <li key={status}>
            <button type="button" aria-pressed={selectedStatus === status}
              onClick={() => setSelectedStatus(current => current === status ? null : status)}
              className={`rounded px-2 py-1 ${statusStyles[status]} ${selectedStatus === status ? 'ring-2 ring-inset ring-current' : 'hover:ring-1 hover:ring-inset hover:ring-current'}`}>
              {t(`booking.status.${status}`)}
            </button>
          </li>
        ))}
      </ul>
      <div aria-live="polite" className="border-t border-stone-200 pt-3">
        <h4 className="mb-2 text-sm font-semibold capitalize">{selectedStatus ? t(`booking.status.${selectedStatus}`) : formatDay(new Date(selected + 'T00:00:00Z'))}</h4>
        {displayedRequests.length ? (
          <ul className="space-y-2">
            {displayedRequests.map(entry => (
              <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <strong>{entry.title}</strong>
                  <p className="text-xs text-stone-600">{[
                    selectedStatus && entry.preferred_date
                      ? new Date(entry.preferred_date + 'T00:00:00Z').toLocaleDateString(locale, { timeZone: 'UTC' })
                      : null,
                    entry.preferred_time?.slice(0, 5),
                    entry.school,
                    entry.schoolAddress,
                  ].filter(Boolean).join(' · ')}</p>
                  {!entry.completed && (entry.status === 'confirmed' || entry.status === 'approved') && (
                    <div className="mt-2"><BookingQr key={entry.id} bookingId={entry.id} el={lang === 'el'} /></div>
                  )}
                  {entry.review && (
                    <div className="mt-2 rounded-lg bg-stone-50 p-2">
                      <p className="font-medium">{t('student.myLessonReview')} · <span className="text-amber-800">★ {entry.review.rating} / 5</span></p>
                      {entry.review.comment && <p className="mt-1 whitespace-pre-wrap break-words text-stone-700">{entry.review.comment}</p>}
                    </div>
                  )}
                </div>
                <div className="flex flex-col items-stretch text-center">
                  <span className={`rounded px-2 py-1 text-xs ${statusStyles[entry.completed ? 'completed' : entry.status]}`}>{t(entry.completed ? 'booking.status.completed' : `booking.status.${entry.status}`)}</span>
                  {!entry.completed && renderBookingAction(entry)}
                </div>
              </li>
            ))}
          </ul>
        ) : requests !== null && <p className="text-sm text-stone-600">{t(selectedStatus ? 'student.emptyBookingStatus' : 'student.calendarEmptyDay')}</p>}
      </div>
    </section>
  );
}
