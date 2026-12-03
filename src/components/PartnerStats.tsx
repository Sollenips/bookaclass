import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

type DayStats = { day: string; trials: number; enrollments: number; confirmed: number };

export function PartnerStats({ storeId, el }: { storeId: string; el: boolean }) {
  const [period, setPeriod] = useState<7 | 30>(7);
  const [result, setResult] = useState<{ period: number; data: DayStats[] | null } | null>(null);

  useEffect(() => {
    let active = true;
    void supabase.rpc('partner_booking_stats', { target_store: storeId, period_days: period })
      .then(({ data, error }) => {
        if (active) setResult({ period, data: error || !data?.length ? null : data });
      });
    return () => { active = false; };
  }, [storeId, period]);

  const loading = result?.period !== period;
  const rows = loading ? null : result.data;
  const totals = rows?.reduce((sum, day) => ({
    trials: sum.trials + day.trials,
    enrollments: sum.enrollments + day.enrollments,
    confirmed: sum.confirmed + day.confirmed,
  }), { trials: 0, enrollments: 0, confirmed: 0 });
  const metrics = [
    { key: 'trials', label: el ? 'Αιτήματα δοκιμαστικών' : 'Trial requests' },
    { key: 'enrollments', label: el ? 'Αιτήματα εγγραφής' : 'Enrollment requests' },
    { key: 'confirmed', label: el ? 'Επιβεβαιωμένες κρατήσεις' : 'Confirmed bookings' },
  ] as const;
  const formatDay = new Intl.DateTimeFormat(el ? 'el-GR' : 'en-GB', {
    day: 'numeric', month: 'short', timeZone: 'UTC',
  });
  const peak = rows ? Math.max(1, ...rows.map((day) => day.trials + day.enrollments)) : 1;
  const chartTitle = el ? 'Αιτήματα ανά ημέρα' : 'Requests by day';

  return (
    <div className="space-y-5">
      <label className="flex flex-wrap items-center gap-2 text-sm font-medium">
        {el ? 'Περίοδος' : 'Period'}
        <select value={period} onChange={(event) => setPeriod(event.target.value === '30' ? 30 : 7)}
          className="rounded-lg border border-stone-200 bg-white px-3 py-2">
          <option value={7}>{el ? 'Τελευταίες 7 ημέρες' : 'Last 7 days'}</option>
          <option value={30}>{el ? 'Τελευταίες 30 ημέρες' : 'Last 30 days'}</option>
        </select>
      </label>
      {loading ? <p role="status">{el ? 'Φόρτωση στατιστικών…' : 'Loading statistics…'}</p>
        : !rows || !totals ? <p role="alert">{el ? 'Δεν φορτώθηκαν τα στατιστικά.' : 'Could not load statistics.'}</p>
        : <>
          <dl className="grid gap-3 sm:grid-cols-3">
            {metrics.map(({ key, label }) => (
              <div key={key} className="rounded-xl border border-teal-100 bg-teal-50 p-4">
                <dt className="text-sm font-medium text-teal-950">{label}</dt>
                <dd className="mt-1 text-2xl font-bold text-teal-800">{totals[key]}</dd>
              </div>
            ))}
          </dl>
          <figure>
            <figcaption className="mb-3 font-semibold">{chartTitle}</figcaption>
            {totals.trials + totals.enrollments === 0 ? (
              <p className="rounded-xl border border-stone-200 p-4 text-sm text-stone-600">
                {el ? 'Δεν καταγράφηκαν αιτήματα την περίοδο αυτή.' : 'No requests were recorded in this period.'}
              </p>
            ) : (
              <div aria-hidden="true">
                <div className="flex h-36 items-end gap-1 border-b border-stone-200 sm:gap-2">
                  {rows.map((day) => (
                    <div key={day.day} className="flex h-full flex-1 items-end" title={formatDay.format(new Date(day.day)) + ' · ' + (day.trials + day.enrollments)}>
                      <div className="w-full rounded-t bg-teal-600" style={{ height: ((day.trials + day.enrollments) / peak) * 100 + '%' }} />
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex justify-between text-xs text-stone-600">
                  <span>{formatDay.format(new Date(rows[0].day))}</span>
                  <span>{formatDay.format(new Date(rows[rows.length - 1].day))}</span>
                </div>
              </div>
            )}
          </figure>
          <details className="overflow-x-auto text-sm">
            <summary className="cursor-pointer font-medium text-teal-800">{el ? 'Αναλυτικά ανά ημέρα' : 'Daily breakdown'}</summary>
            <table className="mt-3 w-full text-left">
              <thead><tr>
                <th scope="col" className="px-2 py-2">{el ? 'Ημερομηνία' : 'Date'}</th>
                {metrics.map(({ key, label }) => <th key={key} scope="col" className="px-2 py-2">{label}</th>)}
              </tr></thead>
              <tbody className="divide-y divide-stone-100">
                {rows.map((day) => <tr key={day.day}>
                  <th scope="row" className="whitespace-nowrap px-2 py-2 font-normal">{formatDay.format(new Date(day.day))}</th>
                  {metrics.map(({ key }) => <td key={key} className="px-2 py-2">{day[key]}</td>)}
                </tr>)}
              </tbody>
            </table>
          </details>
        </>}
    </div>
  );
}
