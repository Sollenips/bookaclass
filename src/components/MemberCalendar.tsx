import { useId, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import type { RequestStatus } from '@/lib/supabase';

type CalendarRequest = {
  id: string;
  title: string;
  school: string | null;
  status: RequestStatus;
  preferred_date: string | null;
  preferred_time: string | null;
};

const statusStyles: Record<RequestStatus, string> = {
  confirmed: 'bg-teal-100 text-teal-900',
  approved: 'bg-teal-100 text-teal-900',
  pending: 'bg-amber-100 text-amber-900',
  cancelled: 'bg-rose-100 text-rose-900',
  rejected: 'bg-stone-200 text-stone-700',
};

function athensToday() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Athens', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-');
}

export function MemberCalendar({ requests }: { requests: CalendarRequest[] | null }) {
  const { t, lang } = useI18n();
  const headingId = useId();
  const today = athensToday();
  const [month, setMonth] = useState(() => new Date(today.slice(0, 7) + '-01T00:00:00Z'));
  const [selected, setSelected] = useState(today);
  const locale = lang === 'el' ? 'el-GR' : 'en-GB';
  const yy = month.getUTCFullYear();
  const mm = month.getUTCMonth();
  const monthLabel = month.toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const leading = (month.getUTCDay() + 6) % 7;
  const dayCount = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
  const weekdays = Array.from({ length: 7 }, (_, index) =>
    new Date(Date.UTC(2024, 0, index + 1)).toLocaleDateString(locale, { weekday: 'short', timeZone: 'UTC' }));
  const byDay = new Map<string, CalendarRequest[]>();
  for (const request of requests ?? []) {
    if (!request.preferred_date) continue;
    const entries = byDay.get(request.preferred_date) ?? [];
    entries.push(request);
    byDay.set(request.preferred_date, entries);
  }
  const selectedRequests = [...(byDay.get(selected) ?? [])].sort((a, b) =>
    (a.preferred_time ?? '').localeCompare(b.preferred_time ?? ''));
  const formatDay = (date: Date) => date.toLocaleDateString(locale, {
    weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC',
  });
  const changeMonth = (offset: number) => {
    const next = new Date(Date.UTC(yy, mm + offset, 1));
    setMonth(next);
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
          return (
            <button type="button" key={index} onClick={() => setSelected(key)}
              aria-label={entries.length ? `${formatDay(date)}, ${t('student.calendarCount', { count: entries.length })}` : formatDay(date)}
              aria-current={key === today ? 'date' : undefined} aria-pressed={key === selected}
              className="relative flex min-h-11 min-w-0 flex-col items-center gap-1 bg-white p-1 text-xs hover:bg-teal-50 focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-800 aria-pressed:bg-teal-50 sm:min-h-16 sm:items-stretch sm:p-1.5">
              <span className={`self-center rounded-full px-1.5 py-0.5 sm:self-start ${key === today ? 'bg-teal-800 font-bold text-white' : ''}`}>{day}</span>
              {entries.length > 0 && (
                <span aria-hidden="true" className="flex max-w-full items-center gap-0.5 sm:flex-col sm:items-stretch">
                  {entries.slice(0, 2).map(entry => (
                    <span key={entry.id} className={`h-2 w-2 truncate rounded-full sm:h-auto sm:w-auto sm:rounded sm:px-1 sm:py-0.5 ${statusStyles[entry.status]}`}>
                      <span className="hidden sm:inline">{entry.title}</span>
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
        {(['confirmed', 'pending', 'cancelled'] as const).map(status => (
          <li key={status} className={`rounded px-2 py-1 ${statusStyles[status]}`}>{t(`booking.status.${status}`)}</li>
        ))}
      </ul>
      <div aria-live="polite" className="border-t border-stone-200 pt-3">
        <h4 className="mb-2 text-sm font-semibold capitalize">{formatDay(new Date(selected + 'T00:00:00Z'))}</h4>
        {selectedRequests.length ? (
          <ul className="space-y-2">
            {selectedRequests.map(entry => (
              <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <strong>{entry.title}</strong>
                  <p className="text-xs text-stone-600">{[entry.preferred_time?.slice(0, 5), entry.school].filter(Boolean).join(' · ')}</p>
                </div>
                <span className={`rounded px-2 py-1 text-xs ${statusStyles[entry.status]}`}>{t(`booking.status.${entry.status}`)}</span>
              </li>
            ))}
          </ul>
        ) : requests !== null && <p className="text-sm text-stone-600">{t('student.calendarEmptyDay')}</p>}
      </div>
    </section>
  );
}
