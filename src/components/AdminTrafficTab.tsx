import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, BarChart3, Cookie } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { AdminTrafficRequests } from '@/components/AdminTrafficRequests';

type Metric = 'page_view' | 'session' | 'analytics_accepted' | 'analytics_declined';
type Row = { metric_day: string; metric: Metric; total: number };
type Period = 1 | 7 | 30;
type Conversions = { members: number; trials: number; enrollments: number };

function athensDay() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Athens', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function daysEndingToday(count: number) {
  const end = new Date(athensDay() + 'T12:00:00Z').getTime();
  return Array.from({ length: count }, (_, i) => new Date(end - (count - 1 - i) * 86400000).toISOString().slice(0, 10));
}

export function AdminTrafficTab({ greek }: { greek: boolean }) {
  const tr = (el: string, en: string) => greek ? el : en;
  const [period, setPeriod] = useState<Period>(7);
  const [rows, setRows] = useState<Row[]>([]);
  const [conversions, setConversions] = useState<Conversions | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const days = useMemo(() => daysEndingToday(period), [period]);
  const load = useCallback(async () => {
    setStatus('loading');
    const [metrics, counts] = await Promise.all([
      supabase.from('site_daily_metrics').select('metric_day,metric,total').gte('metric_day', days[0]).lte('metric_day', days[days.length - 1]),
      supabase.rpc('admin_traffic_conversions', { p_days: period }),
    ]);
    if (metrics.error || !metrics.data) { setStatus('error'); return; }
    setRows(metrics.data as Row[]);
    setConversions(counts.error ? null : counts.data as Conversions);
    setStatus('ready');
  }, [days, period]);
  useEffect(() => { void load(); }, [load]);
  const sum = (metric: Metric, day?: string) => rows.filter(r => r.metric === metric && (!day || r.metric_day === day)).reduce((n, r) => n + Number(r.total), 0);
  const accepted = sum('analytics_accepted');
  const declined = sum('analytics_declined');
  const choices = accepted + declined;
  const max = Math.max(1, ...days.map(day => sum('page_view', day)));
  const card = 'rounded-xl border border-stone-200 bg-white p-4';
  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-3xl font-bold text-teal-900">{tr('Επισκεψιμότητα', 'Traffic')}</h1>
        <p className="mt-1 text-sm text-stone-600">{tr('Συγκεντρωτικά στατιστικά του δημόσιου site.', 'Aggregate statistics for the public site.')}</p></div>
      <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border border-teal-200 bg-white px-3 py-2 text-sm font-semibold">
        <RefreshCw className="h-4 w-4" />{tr('Ανανέωση', 'Refresh')}</button>
    </div>
    <div className="flex flex-wrap gap-2">
      {([1, 7, 30] as const).map(n => <button key={n} type="button" aria-pressed={period === n} onClick={() => setPeriod(n)}
        className="rounded-lg border border-teal-200 bg-white px-3 py-2 text-sm font-semibold aria-pressed:bg-teal-800 aria-pressed:text-white">
        {n === 1 ? tr('Σήμερα', 'Today') : tr(n + ' ημέρες', n + ' days')}</button>)}
    </div>
    {status === 'loading' ? <p role="status">{tr('Φόρτωση…', 'Loading…')}</p> : status === 'error' ?
      <p role="alert" className="rounded-xl bg-rose-50 p-4 text-rose-900">{tr('Δεν φορτώθηκαν τα στατιστικά. Ελέγξτε τη σύνδεση και τη migration του Supabase.', 'Could not load statistics. Check the connection and Supabase migration.')}</p> : <>
      <div className="grid gap-3 sm:grid-cols-2">
        {([[tr('Προβολές σελίδων', 'Page views'), sum('page_view')], [tr('Συνεδρίες καρτέλας', 'Tab sessions'), sum('session')]] as const).map(([label, value]) =>
          <div className={card} key={label}><p className="text-sm text-stone-600">{label}</p><strong className="text-3xl text-teal-900">{value.toLocaleString(greek ? 'el-GR' : 'en-GB')}</strong></div>)}
      </div>
      <div className={card}>
        <h2 className="text-lg font-bold text-teal-900">{tr('Εγγραφές και αιτήματα', 'Registrations and requests')}</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {([[tr('Νέα μέλη', 'New members'), conversions?.members]] as const).map(([label, value]) =>
            <div key={label} className="rounded-lg bg-teal-50 p-3"><p className="text-sm text-teal-900">{label}</p><strong className="text-xl">{value ?? '—'}</strong></div>)}
        </div>
        <div className="mt-2"><AdminTrafficRequests key={period} greek={greek} period={period} counts={conversions} /></div>
        {!conversions && <p className="mt-2 text-sm text-rose-700">{tr('Τα στοιχεία εγγραφών δεν φορτώθηκαν.', 'Registration counts could not be loaded.')}</p>}
      </div>
      <div className={card}>
        <h2 className="flex items-center gap-2 text-lg font-bold text-teal-900"><BarChart3 className="h-5 w-5" />{tr('Προβολές ανά ημέρα', 'Daily page views')}</h2>
        <div className="mt-4 flex h-36 items-end gap-1" role="img" aria-label={tr('Γράφημα ημερήσιων προβολών', 'Daily page views chart')}>
          {days.map(day => <div key={day} className="flex h-full min-w-0 flex-1 items-end" title={day + ': ' + sum('page_view')}>
            <div className="w-full rounded-t bg-teal-600" style={{ height: Math.max(2, sum('page_view', day) / max * 100) + '%' }} />
          </div>)}
        </div>
        <div className="mt-2 flex justify-between text-xs text-stone-500"><span>{days[0]}</span><span>{days[days.length - 1]}</span></div>
      </div>
      <div className={card}>
        <h2 className="flex items-center gap-2 text-lg font-bold text-teal-900"><Cookie className="h-5 w-5" />{tr('Επιλογές στατιστικών cookies', 'Analytics cookie choices')}</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {([[tr('Αποδοχή', 'Accepted'), accepted], [tr('Απόρριψη', 'Declined'), declined],
            [tr('Ποσοστό αποδοχής', 'Acceptance rate'), choices ? Math.round(100 * accepted / choices) + '%' : '—']] as const).map(([label, value]) =>
            <div key={label} className="rounded-lg bg-teal-50 p-3"><p className="text-sm text-teal-900">{label}</p><strong className="text-xl">{value}</strong></div>)}
        </div>
      </div>
      <p className="text-xs leading-relaxed text-stone-600">{tr('Οι προβολές και οι συνεδρίες μετρώνται μόνο με συγκατάθεση. Οι επιλογές είναι συμβάντα, όχι μοναδικά άτομα. Οι συνεδρίες αφορούν καρτέλες browser. Τα στοιχεία αρχίζουν μετά την ενεργοποίηση.', 'Views and sessions are counted only with consent. Choices are events, not unique people. Sessions represent browser tabs. Data starts after activation.')}</p>
    </>}
  </section>;
}
