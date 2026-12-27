import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, ArrowLeftRight, CalendarDays, Check, Clock3, Monitor, UsersRound } from 'lucide-react';
import { supabase } from '@/lib/supabase';

type Session = { class_id: string; title: string; school: string; area: string; starts_at: string; ends_at: string };
type Activity = { id: number; school_name: string; field_name: string; created_at: string; old_value: string | null; new_value: string | null };
type Overview = {
  sessions: Session[];
  today: number;
  total: number;
  confirmed: number;
  pending: number;
  cancelled: number;
  changes: Activity[];
};
type Destination = 'live' | 'bookings' | 'enrollments' | 'activity' | 'studios';

// Convert a wall-clock midnight in Athens to an instant, including DST changes.
function athensMidnight(year: number, month: number, day: number) {
  const target = Date.UTC(year, month - 1, day);
  let instant = target;
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Athens', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  for (let i = 0; i < 3; i++) {
    const parts = formatter.formatToParts(new Date(instant));
    const p = (key: Intl.DateTimeFormatPartTypes) => Number(parts.find(x => x.type === key)?.value ?? 0);
    const wall = Date.UTC(p('year'), p('month') - 1, p('day'), p('hour'), p('minute'), p('second'));
    instant += target - wall;
  }
  return new Date(instant);
}

function monthBounds() {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Athens', year: 'numeric', month: 'numeric' }).formatToParts(new Date());
  const year = Number(parts.find(p => p.type === 'year')?.value);
  const month = Number(parts.find(p => p.type === 'month')?.value);
  return [athensMidnight(year, month, 1).toISOString(),
    athensMidnight(month === 12 ? year + 1 : year, month === 12 ? 1 : month + 1, 1).toISOString()];
}

export function AdminOverview({ greek, onNavigate, publishedSchoolCount, reports = false, ownerSeenKey }: {
  greek: boolean; onNavigate: (tab: Destination) => void; publishedSchoolCount: number | undefined; reports?: boolean; ownerSeenKey?: string;
}) {
  const tr = (el: string, en: string) => greek ? el : en;
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState(false);
  const [mobileDetails, setMobileDetails] = useState(false);
  const refresh = useCallback(async () => {
    const [start, end] = monthBounds();
    const count = () => supabase.from('bookings').select('id', { count: 'exact', head: true }).gte('created_at', start).lt('created_at', end);
    const todayParts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Athens', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date());
    const p = (key: Intl.DateTimeFormatPartTypes) => Number(todayParts.find(x => x.type === key)?.value ?? 0);
    const dayStart = athensMidnight(p('year'), p('month'), p('day'));
    const next = new Date(Date.UTC(p('year'), p('month') - 1, p('day') + 1));
    const dayEnd = athensMidnight(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate());
    try {
      const [live, all, confirmed, pending, cancelled, today, activity] = await Promise.all([
        supabase.rpc('admin_live_activity'), count(),
        count().in('status', ['approved', 'confirmed']), count().eq('status', 'pending'),
        count().eq('status', 'cancelled'),
        supabase.from('bookings').select('id', { count: 'exact', head: true }).gte('created_at', dayStart.toISOString()).lt('created_at', dayEnd.toISOString()),
        supabase.rpc('admin_list_school_owner_activity'),
      ]);
      if ([live, all, confirmed, pending, cancelled, today, activity].some(r => r.error) || !live.data || !Array.isArray(activity.data)) throw new Error('Overview unavailable');
      setData({
        sessions: (live.data as { sessions: Session[] }).sessions ?? [],
        today: today.count ?? 0, total: all.count ?? 0, confirmed: confirmed.count ?? 0,
        pending: pending.count ?? 0, cancelled: cancelled.count ?? 0,
        changes: (activity.data as Activity[]).filter(a => Date.parse(a.created_at) >= Date.now() - 86400000),
      });
      setError(false);
    } catch { setError(true); }
  }, []);
  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 30000);
    const resume = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange', resume);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', resume); };
  }, [refresh]);
  const time = (v: string) => new Intl.DateTimeFormat(greek ? 'el-GR' : 'en-GB', { timeZone: 'Europe/Athens', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(v));
  const date = new Intl.DateTimeFormat(greek ? 'el-GR' : 'en-GB', { timeZone: 'Europe/Athens', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  const number = (n: number | undefined) => n === undefined ? '—' : n.toLocaleString(greek ? 'el-GR' : 'en-GB');
  let seenAt = 0;
  try { if (ownerSeenKey) seenAt = Date.parse(localStorage.getItem(ownerSeenKey) ?? '') || 0; } catch { /* storage unavailable */ }
  const unreadChanges = data?.changes.filter(change => Date.parse(change.created_at) > seenAt);
  const changeCount = unreadChanges?.length;
  const categories = [
    { label: tr('Επιβεβαιωμένες', 'Confirmed'), n: data?.confirmed ?? 0, color: '#26986c' },
    { label: tr('Εκκρεμείς', 'Pending'), n: data?.pending ?? 0, color: '#78c6a0' },
    { label: tr('Ακυρωμένες', 'Cancelled'), n: data?.cancelled ?? 0, color: '#c9c7bc' },
    { label: tr('Απορριφθείσες', 'Rejected'), n: Math.max(0, (data?.total ?? 0) - (data?.confirmed ?? 0) - (data?.pending ?? 0) - (data?.cancelled ?? 0)), color: '#a69b88' },
  ];
  let offset = 0;
  const stops = categories.filter(c => c.n > 0).map(c => {
    const start = offset; offset += c.n / (data?.total || 1) * 100;
    return `${c.color} ${start}% ${offset}%`;
  }).join(', ');
  const card = 'rounded-xl border border-[#d6d9d2] bg-[#faf9f5] p-5';
  return <div className="space-y-3 sm:space-y-5">
    {error && <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      {tr('Δεν φορτώθηκαν όλα τα στοιχεία.', 'Could not load all data.')} <button className="font-semibold underline" onClick={() => void refresh()}>{tr('Επανάληψη', 'Retry')}</button>
    </div>}
    {!reports && <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
      {[
        { label: tr('Σήμερα', 'Today'), value: data?.today, sub: tr('νέα αιτήματα', 'new requests'), icon: CalendarDays, tab: 'live' as const },
        { label: tr('Κρατήσεις', 'Bookings'), value: data?.total, sub: tr('σύνολο μήνα', 'monthly total'), icon: CalendarDays, tab: 'bookings' as const },
        { label: tr('Αλλαγές ιδιοκτητών', 'Owner changes'), value: changeCount, sub: tr('τελευταίες 24 ώρες', 'last 24 hours'), icon: ArrowLeftRight, tab: 'activity' as const },
        { label: tr('Σχολές', 'Schools'), value: publishedSchoolCount, sub: tr('δημοσιευμένες', 'published'), icon: Monitor, tab: 'studios' as const },
      ].map(({ label, value, sub, icon: Icon, tab }) => <button key={label} type="button" onClick={() => onNavigate(tab)}
        className="flex min-h-28 min-w-0 flex-col items-start justify-between rounded-xl border border-[#d6d9d2] bg-[#faf9f5] p-3 text-left transition-colors hover:border-emerald-500 focus-visible:outline-2 focus-visible:outline-teal-700 sm:min-h-0 sm:p-5">
        <div className="flex items-center gap-1.5 text-sm font-bold text-[#124a43] sm:gap-2 sm:text-base"><Icon className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" />{label}</div>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-2 sm:mt-3">
          <div><p className="text-2xl font-bold tabular-nums text-[#103c38] sm:text-3xl">{number(value)}</p><p className="text-xs text-stone-600 sm:text-sm">{sub}</p></div>
          {value !== undefined && value > 0 && <span className="hidden rounded-full bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-900 sm:inline-block"><Check className="mr-1 inline h-3 w-3" />{tr('Ενημερωμένο', 'Updated')}</span>}
        </div>
      </button>)}
    </div>}
    {!reports && <button type="button" aria-expanded={mobileDetails} onClick={() => setMobileDetails(v => !v)}
      className="flex w-full items-center justify-between rounded-xl border border-teal-200 bg-white px-3 py-2 text-sm font-semibold text-teal-900 lg:hidden">
      {mobileDetails ? tr('Απόκρυψη αναλυτικών στοιχείων', 'Hide details') : tr('Αναλυτικά στοιχεία', 'Show details')}
      <span aria-hidden="true">{mobileDetails ? '−' : '+'}</span>
    </button>}
    <div className={reports || mobileDetails ? 'space-y-3 sm:space-y-5' : 'hidden space-y-3 sm:space-y-5 lg:block'}>
    <div className={reports ? '' : 'grid gap-4 xl:grid-cols-2'}>
      {!reports && <section className={card}>
        <h2 className="flex items-center gap-2 text-xl font-bold text-[#124a43]"><CalendarDays className="h-5 w-5" />{tr('Σήμερα', 'Today')}</h2>
        <p className="mt-1 text-sm text-stone-600">{tr('Πρόγραμμα μαθημάτων', 'Class schedule')} · {date}</p>
        <div className="mt-3 divide-y divide-stone-200">
          {data?.sessions.slice(0, 5).map(s => <div key={s.class_id + s.starts_at} className="flex flex-wrap items-center gap-2 py-3 text-sm">
            <span className="rounded-md bg-emerald-100 px-2 py-1 font-semibold text-emerald-950">{time(s.starts_at)}–{time(s.ends_at)}</span>
            <div className="min-w-0 flex-1"><p className="font-bold text-stone-800">{s.title}</p><p className="text-stone-600">{s.school}</p></div>
            <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-medium text-emerald-900">
              {Date.now() < Date.parse(s.starts_at) ? tr('Προσεχώς', 'Upcoming')
                : Date.now() < Date.parse(s.ends_at) ? tr('Σε εξέλιξη', 'In progress') : tr('Ολοκληρώθηκε', 'Finished')}
            </span>
          </div>)}
          {data && !data.sessions.length && <p className="py-4 text-sm text-stone-600">{tr('Δεν υπάρχουν προγραμματισμένα μαθήματα σήμερα.', 'No classes scheduled today.')}</p>}
        </div>
        <button type="button" onClick={() => onNavigate('live')} className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-teal-700">
          {tr('Προβολή πλήρους προγράμματος', 'View full schedule')} <ArrowRight className="h-4 w-4" />
        </button>
      </section>}
      <section className={card}>
        <h2 className="flex items-center gap-2 text-xl font-bold text-[#124a43]"><CalendarDays className="h-5 w-5" />{tr('Κρατήσεις', 'Bookings')}</h2>
        <p className="mt-1 text-sm text-stone-600">{tr('Κατάσταση αιτημάτων τρέχοντος μήνα.', 'Request status for the current month.')}</p>
        <div className="my-4 flex flex-wrap items-center justify-around gap-4">
          <div className="grid h-36 w-36 place-items-center rounded-full p-4" style={{ background: stops ? `conic-gradient(${stops})` : '#e1e4dc' }}>
            <div className="flex h-full w-full flex-col items-center justify-center rounded-full bg-[#faf9f5] text-[#103c38]">
              <CalendarDays className="h-5 w-5" /><strong className="text-2xl">{number(data?.total)}</strong><span className="text-xs">{tr('σύνολο', 'total')}</span>
            </div>
          </div>
          <div className="min-w-36 space-y-2 text-sm">
            {categories.map(c => <div key={c.label} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} /><span className="flex-1">{c.label}</span><b>{number(data ? c.n : undefined)}</b></div>)}
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-lg bg-emerald-100/70 p-3 text-sm font-semibold text-emerald-900">
          <UsersRound className="h-4 w-4" />{tr('Αιτήματα ανά κατάσταση', 'Requests by status')}
        </div>
      </section>
    </div>
    {!reports && <section className={card}>
      <h2 className="flex items-center gap-2 text-xl font-bold text-[#124a43]"><ArrowLeftRight className="h-5 w-5" />{tr('Αλλαγές ιδιοκτητών', 'Owner changes')}</h2>
      <p className="mt-1 text-sm text-stone-600">{tr('Πρόσφατες αλλαγές στις σχολές.', 'Recent changes to school profiles.')}</p>
      <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm">
        <thead className="bg-[#dce9e1] text-[#124a43]"><tr>{[tr('Ημερομηνία', 'Date'), tr('Σχολή', 'School'), tr('Πεδίο', 'Field'), tr('Κατάσταση', 'Status')].map(h => <th key={h} className="p-2 font-semibold">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-stone-200">{unreadChanges?.slice(0, 5).map(a => <tr key={a.id}>
          <td className="whitespace-nowrap p-2">{new Intl.DateTimeFormat(greek ? 'el-GR' : 'en-GB', { timeZone: 'Europe/Athens', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(a.created_at))}</td>
          <td className="p-2 font-medium">{a.school_name}</td><td className="p-2">{a.field_name}</td>
          <td className="p-2"><span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-1 text-xs text-emerald-900"><Check className="h-3 w-3" />{tr('Καταγράφηκε', 'Recorded')}</span></td>
        </tr>)}</tbody>
      </table></div>
      {data && !unreadChanges?.length && <p className="py-4 text-sm text-stone-600"><Clock3 className="mr-1 inline h-4 w-4" />{tr('Δεν υπάρχουν πρόσφατες αδιάβαστες αλλαγές.', 'No recent unread changes.')}</p>}
      <button type="button" onClick={() => onNavigate('activity')} className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-teal-700">
        {tr('Προβολή όλων των αλλαγών', 'View all changes')} <ArrowRight className="h-4 w-4" />
      </button>
    </section>}
    </div>
  </div>;
}
