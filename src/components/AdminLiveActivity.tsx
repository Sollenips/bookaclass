import { useCallback, useEffect, useState } from 'react';
import { Activity, CalendarDays, Clock3, RefreshCw, ScanLine, UsersRound } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18nContext';

type Session = { class_id: string; title: string; school: string; area: string; starts_at: string; ends_at: string };
type LiveBooking = {
  id: string; class_id: string; participant_name: string; title: string; school: string; area: string;
  kind: string; status: string; created_at: string; status_updated_at: string | null;
  starts_at: string | null; scanned_at: string | null; last_scanned_at: string | null; due_at: string | null;
  sent_at: string | null; attempts: number | null; lease_until: string | null;
  reviewed_at: string | null; rating: number | null;
};
type Snapshot = { now: string; day: string; sessions: Session[]; bookings: LiveBooking[] };
type Event = { at: string; label: string; booking: LiveBooking };

export function AdminLiveActivity() {
  const { lang } = useI18n();
  const el = lang === 'el';
  const tr = (greek: string, english: string) => el ? greek : english;
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState(false);
  const [retryMessage, setRetryMessage] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'now' | 'next'>('all');
  const refresh = useCallback(async () => {
    const { data: result, error: failure } = await supabase.rpc('admin_live_activity');
    if (failure || !result) { setError(true); return; }
    setData(result as Snapshot);
    setError(false);
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 30_000);
    const resume = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange', resume);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', resume); };
  }, [refresh]);

  const time = (value: string) => new Intl.DateTimeFormat(el ? 'el-GR' : 'en-GB', {
    timeZone: 'Europe/Athens', hour: '2-digit', minute: '2-digit',
  }).format(new Date(value));
  const date = (value: string) => new Intl.DateTimeFormat(el ? 'el-GR' : 'en-GB', {
    timeZone: 'Europe/Athens', weekday: 'long', day: 'numeric', month: 'long',
  }).format(new Date(value));
  const now = data ? Date.parse(data.now) : 0;
  const sessionState = (s: Session) => now < Date.parse(s.starts_at) ? 'next' : now < Date.parse(s.ends_at) ? 'now' : 'done';
  const sessions = [...(data?.sessions ?? [])].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const bookings = data?.bookings ?? [];
  const ongoing = sessions.filter((s) => sessionState(s) === 'now').length;
  const upcoming = sessions.filter((s) => sessionState(s) === 'next').length;
  const pending = bookings.filter((b) => b.status === 'pending');
  const dayKey = (value: string) => new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Athens', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(value));
  const isToday = (value: string) => data && dayKey(value) === dayKey(data.now);
  const events: Event[] = [];
  for (const b of bookings) {
    const add = (at: string | null, label: string) => { if (at && isToday(at)) events.push({ at, label, booking: b }); };
    add(b.created_at, tr('Νέο αίτημα', 'New request'));
    if (b.status === 'approved' || b.status === 'confirmed') add(b.status_updated_at, tr('Επιβεβαιώθηκε θέση', 'Booking confirmed'));
    add(b.last_scanned_at, tr('Σαρώθηκε QR', 'QR scanned'));
    add(b.sent_at, tr('Αποστολή email αξιολόγησης', 'Review email sent'));
    add(b.reviewed_at, tr('Υποβλήθηκε αξιολόγηση', 'Review submitted'));
  }
  events.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  const retry = async (b: LiveBooking) => {
    if (!window.confirm(tr('Να προγραμματιστεί νέα προσπάθεια; Ελέγξτε πρώτα ότι δεν έχει ήδη παραδοθεί email.',
      'Queue another attempt? First check that the email was not already delivered.'))) return;
    setBusy(b.id);
    const { data: queued, error: failure } = await supabase.rpc('admin_retry_review_email', { p_booking_id: b.id });
    setBusy(null);
    setRetryMessage(failure || !queued ? tr('Δεν έγινε επανάληψη. Ανανεώστε την κατάσταση.', 'Retry unavailable. Refresh the status.')
      : tr('Η νέα προσπάθεια μπήκε στην ουρά.', 'A new attempt has been queued.'));
    await refresh();
  };
  const emailStatus = (b: LiveBooking) => b.sent_at ? tr('Εστάλη στον mail server', 'Accepted by mail server')
    : !b.due_at ? tr('Δεν έχει προγραμματιστεί', 'Not scheduled')
    : Date.parse(b.due_at) > now ? tr('Μετά το μάθημα', 'After class')
    : (b.attempts ?? 0) >= 5 ? tr('Χρειάζεται έλεγχος', 'Needs attention')
    : (b.attempts ?? 0) > 0 ? tr('Αναμονή επανάληψης', 'Waiting to retry')
    : tr('Στην ουρά', 'Queued');

  const bookingTimeline = (b: LiveBooking) => {
    const entries: { at: string; label: string }[] = [{ at: b.created_at, label: tr('Υποβλήθηκε αίτημα', 'Request submitted') }];
    const add = (at: string | null, label: string) => { if (at) entries.push({ at, label }); };
    if (['approved', 'confirmed'].includes(b.status)) add(b.status_updated_at, tr('Επιβεβαιώθηκε θέση', 'Booking confirmed'));
    add(b.scanned_at, tr('Σαρώθηκε QR', 'QR scanned'));
    add(b.sent_at, tr('Email αξιολόγησης στον mail server', 'Review email accepted by mail server'));
    add(b.reviewed_at, tr('Υποβλήθηκε αξιολόγηση', 'Review submitted'));
    return entries.sort((a, c) => Date.parse(a.at) - Date.parse(c.at));
  };

  const bookingCard = (b: LiveBooking) => (
    <details key={b.id} className="rounded-xl border border-teal-100 bg-white p-3">
      <summary className="cursor-pointer text-sm font-semibold text-stone-800">
        {b.participant_name} · {b.title} <span className="font-normal text-stone-500">· {b.school}</span>
      </summary>
      <div className="mt-3 space-y-1.5 border-t border-stone-100 pt-3 text-sm text-stone-700">
        <p>{tr('Προγραμματισμένο', 'Scheduled')}: {b.starts_at ? time(b.starts_at) : '—'}</p>
        <p>QR: {b.scanned_at ? time(b.scanned_at) : tr('Δεν έχει σαρωθεί σήμερα', 'Not scanned today')}</p>
        <p>{tr('Email αξιολόγησης', 'Review email')}: {emailStatus(b)} {b.sent_at && time(b.sent_at)}</p>
        <p>{tr('Προσπάθειες', 'Attempts')}: {b.attempts ?? 0}</p>
        <p>{tr('Αξιολόγηση', 'Review')}: {b.reviewed_at ? `${b.rating}/5 · ${time(b.reviewed_at)}` : tr('Δεν υποβλήθηκε', 'Not submitted')}</p>
        <ol className="space-y-1 border-l-2 border-emerald-200 pl-3">
          {bookingTimeline(b).map((entry, index) => <li key={index} className="text-xs text-stone-600">
            {date(entry.at)} · {time(entry.at)} · {entry.label}
          </li>)}
        </ol>
        {!b.sent_at && (b.attempts ?? 0) > 0 && b.due_at && Date.parse(b.due_at) <= now
          && (!b.lease_until || Date.parse(b.lease_until) <= now) && ['approved', 'confirmed'].includes(b.status) && (
          <button type="button" disabled={busy === b.id} onClick={() => void retry(b)}
            className="rounded-lg border border-teal-600 px-3 py-1.5 font-semibold text-teal-800 disabled:opacity-50">
            {tr('Επανάληψη email', 'Retry email')}
          </button>
        )}
      </div>
    </details>
  );

  return <section className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-bold text-teal-950"><Activity className="h-5 w-5" /> {tr('Σήμερα — Live', 'Today — Live')}</h2>
        {data && <p className="text-sm text-stone-600">{date(data.now)} · {tr('Ενημέρωση', 'Updated')} {time(data.now)}</p>}
      </div>
      <button type="button" onClick={() => void refresh()} className="inline-flex items-center gap-2 rounded-xl border border-teal-300 bg-white px-3 py-2 text-sm font-semibold text-teal-800">
        <RefreshCw className="h-4 w-4" /> {tr('Ανανέωση', 'Refresh')}
      </button>
    </div>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{tr('Δεν φορτώθηκαν τα πιο πρόσφατα στοιχεία.', 'Latest data could not be loaded.')}</p>}
    {retryMessage && <p role="status" className="text-sm text-teal-800">{retryMessage}</p>}
    {!data ? <p role="status">{tr('Φόρτωση…', 'Loading…')}</p> : <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          [ongoing, tr('Σε εξέλιξη', 'In progress'), Activity],
          [upcoming, tr('Επόμενα', 'Upcoming'), CalendarDays],
          [pending.length, tr('Σε αναμονή', 'Pending'), Clock3],
          [bookings.filter((b) => b.scanned_at).length, tr('QR σκαναρίστηκαν', 'QR scanned'), ScanLine],
        ].map(([count, label, Icon]) => {
          const Symbol = Icon as typeof Activity;
          return <div key={String(label)} className="flex items-center gap-3 rounded-2xl border border-teal-100 bg-white p-4">
            <span className="rounded-xl bg-emerald-100 p-2 text-teal-800"><Symbol className="h-5 w-5" /></span>
            <div><p className="text-2xl font-bold text-teal-900">{String(count)}</p><p className="text-xs text-stone-600">{String(label)}</p></div>
          </div>;
        })}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <section className="rounded-2xl border border-teal-100 bg-white p-4">
          <h3 className="mb-3 font-bold text-teal-950">{tr('Μαθήματα σήμερα', 'Classes today')}</h3>
          <div className="mb-3 flex flex-wrap gap-2">
            {([['all', tr('Όλα', 'All')], ['now', tr('Σε εξέλιξη', 'In progress')], ['next', tr('Επόμενα', 'Upcoming')]] as const).map(([key, label]) =>
              <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
                className="rounded-full border border-teal-200 px-3 py-1 text-xs font-semibold text-teal-800 aria-pressed:bg-teal-100">{label}</button>)}
          </div>
          <div className="max-h-96 space-y-2 overflow-y-auto">
            {sessions.filter((s) => filter === 'all' || sessionState(s) === filter).map((s) => {
              const state = sessionState(s);
              return <div key={s.class_id + s.starts_at} className="flex flex-wrap items-center gap-2 border-b border-stone-100 py-2 text-sm">
                <span className="font-semibold text-teal-800">{time(s.starts_at)}–{time(s.ends_at)}</span>
                <div className="min-w-0 flex-1"><p className="font-semibold">{s.title}</p><p className="text-xs text-stone-500">{s.school} · {s.area}</p></div>
                <span className={'rounded-full px-2 py-1 text-xs ' + (state === 'now' ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-100 text-stone-600')}>
                  {state === 'now' ? tr('Σε εξέλιξη', 'In progress') : state === 'next' ? tr('Επόμενο', 'Upcoming') : tr('Ολοκληρώθηκε', 'Finished')}
                </span>
                <details className="w-full pl-1">
                  <summary className="cursor-pointer text-xs font-semibold text-teal-800">{tr('Συμμετέχοντες', 'Participants')}</summary>
                  {bookings.filter((b) => b.class_id === s.class_id && b.starts_at
                    && Date.parse(b.starts_at) === Date.parse(s.starts_at) && ['approved', 'confirmed'].includes(b.status)).map((b) =>
                    <p key={b.id} className="mt-1 text-xs text-stone-600">{b.participant_name} · {b.scanned_at
                      ? tr('QR σκαναρίστηκε', 'QR scanned') : tr('Χωρίς σάρωση', 'No scan')}</p>)}
                  {!bookings.some((b) => b.class_id === s.class_id && b.starts_at
                    && Date.parse(b.starts_at) === Date.parse(s.starts_at) && ['approved', 'confirmed'].includes(b.status))
                    && <p className="text-xs text-stone-500">{tr('Δεν βρέθηκαν επιβεβαιωμένες κρατήσεις.', 'No confirmed bookings found.')}</p>}
                </details>
              </div>;
            })}
            {!sessions.filter((s) => filter === 'all' || sessionState(s) === filter).length && <p className="text-sm text-stone-500">{tr('Δεν υπάρχουν μαθήματα.', 'No classes.')}</p>}
          </div>
        </section>
        <section className="rounded-2xl border border-teal-100 bg-white p-4">
          <h3 className="mb-3 font-bold text-teal-950">{tr('Πρόσφατη δραστηριότητα', 'Recent activity')}</h3>
          <div className="max-h-96 space-y-3 overflow-y-auto">
            {events.slice(0, 40).map((e, i) => <div key={e.booking.id + e.label + i} className="border-l-2 border-emerald-300 pl-3 text-sm">
              <p className="font-semibold text-teal-800">{time(e.at)} · {e.label}</p>
              <p className="text-stone-600">{e.booking.participant_name} · {e.booking.title}</p>
            </div>)}
            {!events.length && <p className="text-sm text-stone-500">{tr('Καμία καταγεγραμμένη δραστηριότητα σήμερα.', 'No recorded activity today.')}</p>}
          </div>
        </section>
      </div>
      <section className="space-y-2">
        <h3 className="flex items-center gap-2 font-bold text-teal-950"><UsersRound className="h-5 w-5" /> {tr('Αιτήματα σε αναμονή', 'Pending requests')}</h3>
        {pending.length ? pending.map(bookingCard) : <p className="text-sm text-stone-500">{tr('Κανένα αίτημα σε αναμονή.', 'No pending requests.')}</p>}
      </section>
      {(sessions.length >= 500 || bookings.length >= 500) && <p className="text-xs text-amber-800">
        {tr('Εμφανίζονται έως 500 μαθήματα και 500 κρατήσεις.', 'Showing up to 500 classes and 500 bookings.')}
      </p>}
      <section className="space-y-2">
        <h3 className="font-bold text-teal-950">{tr('Κρατήσεις και ιστορικό', 'Bookings and history')}</h3>
        {bookings.filter((b) => b.status !== 'pending').map(bookingCard)}
        {!bookings.some((b) => b.status !== 'pending') && <p className="text-sm text-stone-500">{tr('Δεν υπάρχουν εγγραφές.', 'No records.')}</p>}
      </section>
    </>}
  </section>;
}
