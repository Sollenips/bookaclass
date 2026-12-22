import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { supabase } from '@/lib/supabase';

type Kind = 'trial' | 'enrollment';
type RequestRow = {
  request_id: string;
  school_name: string;
  class_title: string;
  created_at: string;
  status: string;
  preferred_date: string | null;
  preferred_time: string | null;
};

const statuses: Record<string, [string, string]> = {
  pending: ['Εκκρεμές', 'Pending'], approved: ['Εγκεκριμένο', 'Approved'],
  confirmed: ['Επιβεβαιωμένο', 'Confirmed'], rejected: ['Απορρίφθηκε', 'Rejected'],
  cancelled: ['Ακυρωμένο', 'Cancelled'],
};

export function AdminTrafficRequests({ greek, period, counts }: {
  greek: boolean; period: 1 | 7 | 30; counts: { trials: number; enrollments: number } | null;
}) {
  const [kind, setKind] = useState<Kind | null>(null);
  const [offset, setOffset] = useState(0);
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const tr = (el: string, en: string) => greek ? el : en;
  useEffect(() => {
    if (!kind) return;
    let active = true;
    setStatus('loading');
    void supabase.rpc('admin_traffic_request_details', { p_days: period, p_kind: kind, p_offset: offset })
      .then(({ data, error }) => {
        if (!active) return;
        if (error || !Array.isArray(data)) { setStatus('error'); return; }
        setRows(data as RequestRow[]);
        setStatus('ready');
      }, () => { if (active) setStatus('error'); });
    return () => { active = false; };
  }, [kind, period, offset]);
  function toggle(next: Kind) {
    setOffset(0);
    setKind(current => current === next ? null : next);
  }
  const date = new Intl.DateTimeFormat(greek ? 'el-GR' : 'en-GB', {
    timeZone: 'Europe/Athens', dateStyle: 'medium', timeStyle: 'short',
  });
  return <div className="space-y-3">
    <div className="grid gap-2 sm:grid-cols-2">
      {(['trial', 'enrollment'] as const).map(item => <button key={item} type="button" aria-expanded={kind === item}
        onClick={() => toggle(item)} className="flex items-center justify-between gap-2 rounded-lg bg-teal-50 p-3 text-left hover:bg-teal-100">
        <span><span className="block text-sm text-teal-900">{item === 'trial' ? tr('Αιτήματα δοκιμαστικών', 'Trial requests') : tr('Αιτήματα εγγραφής', 'Enrollment requests')}</span>
          <strong className="text-xl">{(item === 'trial' ? counts?.trials : counts?.enrollments) ?? '—'}</strong></span>
        {kind === item ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>)}
    </div>
    {kind && <div className="rounded-lg border border-teal-100 p-3">
      {status === 'loading' ? <p role="status">{tr('Φόρτωση…', 'Loading…')}</p> : status === 'error' ?
        <p role="alert" className="text-sm text-rose-700">{tr('Δεν φορτώθηκαν τα αιτήματα. Ελέγξτε την πρόσβαση διαχειριστή.', 'Could not load requests. Check administrator access.')}</p> : <>
        {!rows.length && <p className="text-sm text-stone-600">{tr('Δεν υπάρχουν αιτήματα στην περίοδο.', 'No requests in this period.')}</p>}
        <ul className="divide-y divide-stone-200">
          {rows.map(row => <li key={row.request_id} className="space-y-1 py-3 text-sm">
            <div className="flex flex-wrap justify-between gap-2"><strong>{row.class_title}</strong>
              <span className="rounded-full bg-teal-50 px-2 py-1 text-xs">{statuses[row.status]?.[greek ? 0 : 1] ?? row.status}</span></div>
            <p>{row.school_name}</p>
            <p className="text-stone-600">{tr('Υποβλήθηκε', 'Submitted')} · {date.format(new Date(row.created_at))}</p>
            {row.preferred_date && <p className="text-stone-600">{tr('Προτιμώμενη ημερομηνία', 'Preferred date')} · {row.preferred_date}{row.preferred_time ? ' · ' + row.preferred_time.slice(0, 5) : ''}</p>}
          </li>)}
        </ul>
        <div className="flex gap-3 text-sm font-semibold text-teal-800">
          {offset > 0 && <button type="button" onClick={() => setOffset(n => Math.max(0, n - 25))}>{tr('Προηγούμενα', 'Previous')}</button>}
          {rows.length === 25 && <button type="button" onClick={() => setOffset(n => n + 25)}>{tr('Επόμενα', 'Next')}</button>}
        </div>
      </>}
    </div>}
  </div>;
}
