import { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { UNLIMITED_CAPACITY } from '@/lib/availability';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n';

type OwnerActivity = { id: number; store_id: string; school_name: string; owner_email: string | null; field_name: string; old_value: string | null; new_value: string | null; created_at: string };

const labels: Record<string, { el: string; en: string }> = {
  name: { el: '\u039f\u03bd\u03bf\u03bc\u03b1 \u03c3\u03c7\u03bf\u03bb\u03ae\u03c2', en: 'School name' },
  description: { el: '\u03a0\u03b5\u03c1\u03b9\u03b3\u03c1\u03b1\u03c6\u03ae', en: 'Description' },
  category: { el: '\u039a\u03b1\u03c4\u03b7\u03b3\u03bf\u03c1\u03af\u03b1', en: 'Category' },
  area: { el: '\u03a0\u03b5\u03c1\u03b9\u03bf\u03c7\u03ae', en: 'Area' },
  address: { el: '\u0394\u03b9\u03b5\u03cd\u03b8\u03c5\u03bd\u03c3\u03b7', en: 'Address' },
  image_url: { el: '\u039a\u03b5\u03bd\u03c4\u03c1\u03b9\u03ba\u03ae \u03c6\u03c9\u03c4\u03bf\u03b3\u03c1\u03b1\u03c6\u03af\u03b1', en: 'Main photo' },
  photo_url_1: { el: '\u03a6\u03c9\u03c4\u03bf\u03b3\u03c1\u03b1\u03c6\u03af\u03b1 1', en: 'Photo 1' },
  photo_url_2: { el: '\u03a6\u03c9\u03c4\u03bf\u03b3\u03c1\u03b1\u03c6\u03af\u03b1 2', en: 'Photo 2' },
  school_manager: { el: '\u03a5\u03c0\u03b5\u03cd\u03b8\u03c5\u03bd\u03bf\u03c2 \u03c3\u03c7\u03bf\u03bb\u03ae\u03c2', en: 'School manager' },
  offers_free_trial: { el: '\u0394\u03c9\u03c1\u03b5\u03ac\u03bd \u03b4\u03bf\u03ba\u03b9\u03bc\u03b1\u03c3\u03c4\u03b9\u03ba\u03cc', en: 'Free trial' },
  disability_access: { el: '\u03a0\u03c1\u03cc\u03c3\u03b2\u03b1\u03c3\u03b7 \u0391\u03bc\u0395\u0391', en: 'Disability access' },
  accessibility_info: { el: '\u03a0\u03bb\u03b7\u03c1\u03bf\u03c6\u03bf\u03c1\u03af\u03b5\u03c2 \u03c0\u03c1\u03bf\u03c3\u03b2\u03b1\u03c3\u03b9\u03bc\u03cc\u03c4\u03b7\u03c4\u03b1\u03c2', en: 'Accessibility information' },
  rate_info: { el: '\u03a4\u03b9\u03bc\u03ad\u03c2', en: 'Prices' },
  weekly_schedule: { el: '\u0395\u03b2\u03b4\u03bf\u03bc\u03b1\u03b4\u03b9\u03b1\u03af\u03bf \u03c0\u03c1\u03cc\u03b3\u03c1\u03b1\u03bc\u03bc\u03b1', en: 'Weekly schedule' },
  latitude: { el: '\u03a3\u03c5\u03bd\u03c4\u03b5\u03c4\u03b1\u03b3\u03bc\u03ad\u03bd\u03b5\u03c2 \u03c7\u03ac\u03c1\u03c4\u03b7', en: 'Map coordinates' }, longitude: { el: '\u03a3\u03c5\u03bd\u03c4\u03b5\u03c4\u03b1\u03b3\u03bc\u03ad\u03bd\u03b5\u03c2 \u03c7\u03ac\u03c1\u03c4\u03b7', en: 'Map coordinates' },
  geocoded_at: { el: '\u03a4\u03bf\u03c0\u03bf\u03b8\u03b5\u03c3\u03af\u03b1 \u03c7\u03ac\u03c1\u03c4\u03b7', en: 'Map location' },
  capacity: { el: '\u0394\u03b9\u03b1\u03b8\u03ad\u03c3\u03b9\u03bc\u03b5\u03c2 \u03b8\u03ad\u03c3\u03b5\u03b9\u03c2', en: 'Available places' },
};

function displayValue(field: string, value: string | null, el: boolean) {
  if (value === null || value === '') return el ? '\u039a\u03b5\u03bd\u03cc' : 'Empty';
  if (field === 'capacity' && Number(value) === UNLIMITED_CAPACITY) return el ? '\u0391\u03c0\u03b5\u03c1\u03b9\u03cc\u03c1\u03b9\u03c3\u03c4\u03b5\u03c2' : 'Unlimited';
  if (['offers_free_trial', 'disability_access'].includes(field)) return value === 'true' ? (el ? '\u039d\u03b1\u03b9' : 'Yes') : value === 'false' ? (el ? '\u038c\u03c7\u03b9' : 'No') : value;
  return value;
}

export function AdminOwnerActivityTab() {
  const { lang } = useI18n();
  const el = lang === 'el';
  const [rows, setRows] = useState<OwnerActivity[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const load = useCallback(async () => {
    setFailed(false);
    try {
      const { data, error } = await supabase.rpc('admin_list_school_owner_activity');
      if (error || !Array.isArray(data)) throw error ?? new Error('Invalid owner activity list');
      setRows(data as OwnerActivity[]);
    } catch { setFailed(true); }
  }, []);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 30_000);
    return () => window.clearInterval(timer);
  }, [attempt, load]);
  const fieldLabel = (field: string) => labels[field]?.[el ? 'el' : 'en'] ?? field;
  const timeLabel = (value: string) => new Date(value).toLocaleString(el ? 'el-GR' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Athens' });
  return <section className="space-y-4" aria-labelledby="owner-activity-title">
    <div className="flex flex-wrap items-center justify-between gap-3"><div>
      <h2 id="owner-activity-title" className="text-lg font-bold text-stone-900">{el ? '\u0391\u03bb\u03bb\u03b1\u03b3\u03ad\u03c2 \u03b9\u03b4\u03b9\u03bf\u03ba\u03c4\u03b7\u03c4\u03ce\u03bd \u03c3\u03c7\u03bf\u03bb\u03ce\u03bd' : 'School owner changes'}</h2>
      <p className="mt-1 text-sm text-stone-500">{el ? '\u0391\u03bb\u03bb\u03b1\u03b3\u03ad\u03c2 \u03c3\u03c4\u03b1 \u03c0\u03c1\u03bf\u03c6\u03af\u03bb \u03ba\u03b1\u03b9 \u03c3\u03c4\u03b9\u03c2 \u03b4\u03b9\u03b1\u03b8\u03ad\u03c3\u03b9\u03bc\u03b5\u03c2 \u03b8\u03ad\u03c3\u03b5\u03b9\u03c2 \u03c4\u03c9\u03bd \u03c3\u03c7\u03bf\u03bb\u03ce\u03bd.' : 'Changes to school profiles and available places.'}</p>
    </div><button type="button" onClick={() => setAttempt((v) => v + 1)} className="inline-flex items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50"><RefreshCw className="h-4 w-4" aria-hidden="true" />{el ? '\u0391\u03bd\u03b1\u03bd\u03ad\u03c9\u03c3\u03b7' : 'Refresh'}</button></div>
    {rows === null && !failed ? <div role="status" className="flex items-center justify-center rounded-xl border bg-white py-12 text-stone-500"><Loader2 className="me-2 h-5 w-5 animate-spin" />{el ? '\u03a6\u03cc\u03c1\u03c4\u03c9\u03c3\u03b7 \u03b1\u03bb\u03bb\u03b1\u03b3\u03ce\u03bd\u2026' : 'Loading changes…'}</div>
      : failed ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><p>{el ? '\u0394\u03b5\u03bd \u03ae\u03c4\u03b1\u03bd \u03b4\u03c5\u03bd\u03b1\u03c4\u03ae \u03b7 \u03c6\u03cc\u03c1\u03c4\u03c9\u03c3\u03b7 \u03c4\u03c9\u03bd \u03b1\u03bb\u03bb\u03b1\u03b3\u03ce\u03bd.' : 'Could not load owner changes.'}</p><button type="button" className="mt-2 font-semibold underline" onClick={() => setAttempt((v) => v + 1)}>{el ? '\u0394\u03bf\u03ba\u03b9\u03bc\u03ae \u03be\u03b1\u03bd\u03ac' : 'Try again'}</button></div>
      : !rows?.length ? <p className="rounded-xl border border-stone-200 bg-white p-6 text-sm text-stone-600">{el ? '\u0394\u03b5\u03bd \u03ad\u03c7\u03bf\u03c5\u03bd \u03ba\u03b1\u03c4\u03b1\u03b3\u03c1\u03b1\u03c6\u03b5\u03af \u03b1\u03ba\u03cc\u03bc\u03b1 \u03b1\u03bb\u03bb\u03b1\u03b3\u03ad\u03c2 \u03b9\u03b4\u03b9\u03bf\u03ba\u03c4\u03b7\u03c4\u03ce\u03bd \u03c3\u03c7\u03bf\u03bb\u03ce\u03bd.' : 'No school owner changes have been recorded.'}</p>
      : <ol className="space-y-3">{rows.map((row) => <li key={row.id} className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><h3 className="break-words font-semibold text-stone-900">{row.school_name}</h3>{row.owner_email && <p className="mt-0.5 break-all text-xs text-stone-500">{row.owner_email}</p>}</div><time dateTime={row.created_at} className="shrink-0 text-xs text-stone-500">{timeLabel(row.created_at)}</time></div>
        <p className="mt-3 text-sm font-semibold text-teal-900">{fieldLabel(row.field_name)}</p><div className="mt-1 grid gap-2 text-sm sm:grid-cols-2"><p className="min-w-0 break-words rounded-lg bg-stone-50 p-2 text-stone-600"><span className="me-1 font-medium">{el ? '\u03a0\u03c1\u03b9\u03bd:' : 'Before:'}</span>{displayValue(row.field_name, row.old_value, el)}</p><p className="min-w-0 break-words rounded-lg bg-teal-50 p-2 text-teal-900"><span className="me-1 font-medium">{el ? '\u039c\u03b5\u03c4\u03ac:' : 'After:'}</span>{displayValue(row.field_name, row.new_value, el)}</p></div>
      </li>)}</ol>}
  </section>;
}
