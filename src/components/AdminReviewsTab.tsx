import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Star } from 'lucide-react';
import { supabase, type Store } from '@/lib/supabase';
import { normalizeSchoolReviews, type SchoolReview } from '@/lib/schoolReviews';

type Filter = 'all' | 'positive' | 'neutral' | 'negative';
const PAGE_SIZE = 500;

export function AdminReviewsTab({ greek, stores, storeIds }: { greek: boolean; stores: Store[]; storeIds?: Set<string> }) {
  const tr = (el: string, en: string) => greek ? el : en;
  const [reviews, setReviews] = useState<SchoolReview[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [school, setSchool] = useState('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [saveError, setSaveError] = useState(false);
  const load = useCallback(async () => {
    try {
      const rows: SchoolReview[] = [];
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const { data, error } = await supabase.from('school_reviews')
          .select('id,store_id,class_id,author_name,rating,comment,hidden,created_at,class:classes!school_reviews_class_id_fkey(title)')
          .order('created_at', { ascending: false }).order('id', { ascending: false })
          .range(offset, offset + PAGE_SIZE - 1);
        if (error) throw error;
        rows.push(...normalizeSchoolReviews(data));
        if (!data || data.length < PAGE_SIZE) break;
      }
      setReviews(rows);
      setFailed(false);
    } catch { setFailed(true); }
  }, []);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 30000);
    return () => window.clearInterval(timer);
  }, [load]);
  const names = useMemo(() => new Map(stores.map(s => [s.id, s.name])), [stores]);
  const schoolOptions = useMemo(() => [...new Set((reviews ?? []).filter(r => !storeIds || storeIds.has(r.store_id)).map(r => r.store_id))]
    .map(id => ({ id, name: names.get(id) ?? id })).sort((a, b) => a.name.localeCompare(b.name, greek ? 'el' : 'en')), [reviews, names, greek, storeIds]);
  const matches = (r: SchoolReview, f: Filter) => f === 'all' || (f === 'positive' && r.rating >= 4)
    || (f === 'neutral' && r.rating === 3) || (f === 'negative' && r.rating <= 2);
  const visible = (reviews ?? []).filter(r => (!storeIds || storeIds.has(r.store_id)) && (school === 'all' || r.store_id === school) && matches(r, filter));
  const moderate = async (review: SchoolReview) => {
    setBusy(review.id);
    setSaveError(false);
    const { data, error } = await supabase.from('school_reviews').update({ hidden: !review.hidden })
      .eq('id', review.id).select('id').maybeSingle();
    if (error || !data) setSaveError(true);
    else setReviews(prev => prev?.map(r => r.id === review.id ? { ...r, hidden: !r.hidden } : r) ?? null);
    setBusy(null);
  };
  const filters: { key: Filter; label: string; color: string }[] = [
    { key: 'all', label: tr('Όλες', 'All'), color: 'bg-teal-100 text-teal-900' },
    { key: 'positive', label: tr('Θετικές · 4–5', 'Positive · 4–5'), color: 'bg-emerald-100 text-emerald-900' },
    { key: 'neutral', label: tr('Μέτριες · 3', 'Neutral · 3'), color: 'bg-amber-100 text-amber-900' },
    { key: 'negative', label: tr('Αρνητικές · 1–2', 'Negative · 1–2'), color: 'bg-rose-100 text-rose-900' },
  ];
  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-2xl font-bold text-teal-950">{tr('Αξιολογήσεις', 'Reviews')}</h1>
        <p className="text-sm text-stone-600">{tr('Σχόλια και βαθμολογίες μαθημάτων και σχολών.', 'Class and school ratings and comments.')}</p></div>
      <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border border-teal-200 bg-white px-3 py-2 text-sm font-semibold text-teal-800">
        <RefreshCw className="h-4 w-4" />{tr('Ανανέωση', 'Refresh')}
      </button>
    </div>
    <div className="flex flex-wrap gap-2">
      {filters.map(f => <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}
        className={`rounded-lg border px-3 py-2 text-sm font-semibold ${filter === f.key ? f.color + ' border-current' : 'border-stone-200 bg-white text-stone-700'}`}>
        {f.label} {reviews && <span className="ms-1">({reviews.filter(r => (!storeIds || storeIds.has(r.store_id)) && (school === 'all' || r.store_id === school) && matches(r, f.key)).length})</span>}
      </button>)}
    </div>
    <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
      {tr('Σχολή', 'School')}
      <select value={school} onChange={e => setSchool(e.target.value)} className="max-w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-normal">
        <option value="all">{tr('Όλες οι σχολές', 'All schools')}</option>
        {schoolOptions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
    </label>
    {failed && <p role="alert" className="text-rose-700">{tr('Δεν φορτώθηκαν οι αξιολογήσεις. Δοκιμάστε ξανά.', 'Could not load reviews. Please retry.')}</p>}
    {saveError && <p role="alert" className="text-rose-700">{tr('Η αλλαγή δεν αποθηκεύτηκε.', 'The change was not saved.')}</p>}
    {!reviews && !failed && <p role="status">{tr('Φόρτωση…', 'Loading…')}</p>}
    {reviews && !visible.length && <p className="text-stone-600">{tr('Δεν υπάρχουν αξιολογήσεις με αυτά τα φίλτρα.', 'No reviews match these filters.')}</p>}
    {visible.map(r => <article key={r.id} className="rounded-xl border border-stone-200 bg-[#faf9f5] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h2 className="font-bold text-teal-950">{names.get(r.store_id) ?? r.store_id}</h2>
          <p className="text-sm text-stone-700">{r.class?.title ?? tr('Αξιολόγηση σχολής', 'School review')}</p></div>
        <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-bold ${r.rating >= 4 ? 'bg-emerald-100 text-emerald-900' : r.rating === 3 ? 'bg-amber-100 text-amber-900' : 'bg-rose-100 text-rose-900'}`}>
          <Star className="h-4 w-4" />{r.rating}/5
        </span>
      </div>
      <p className="mt-2 text-sm font-semibold">{r.author_name} <span className="font-normal text-stone-500">· {new Intl.DateTimeFormat(greek ? 'el-GR' : 'en-GB', { timeZone: 'Europe/Athens', dateStyle: 'medium' }).format(new Date(r.created_at))}</span></p>
      <p className="mt-2 whitespace-pre-wrap break-words text-sm text-stone-700">{r.comment || tr('Χωρίς σχόλιο', 'No comment')}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
        <span className="text-stone-600">{r.hidden ? tr('Κρυφή', 'Hidden') : tr('Δημόσια', 'Public')}</span>
        <button type="button" disabled={busy !== null} onClick={() => void moderate(r)} className="font-semibold text-teal-800 underline disabled:opacity-50">
          {r.hidden ? tr('Επαναφορά', 'Restore') : tr('Απόκρυψη', 'Hide')}
        </button>
      </div>
    </article>)}
  </section>;
}
