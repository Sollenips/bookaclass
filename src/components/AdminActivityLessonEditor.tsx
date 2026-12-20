import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Check, Pencil } from 'lucide-react';
import { supabase, type ClassItem } from '@/lib/supabase';
import { parseLessonCost } from '@/lib/listingForm';

/** Activity entries are snapshots, so resolve the current class before editing. */
export function AdminActivityLessonEditor({ storeId, title, el, children }: {
  storeId: string; title: string; el: boolean; children: ReactNode;
}) {
  const [item, setItem] = useState<ClassItem | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [schedule, setSchedule] = useState('');
  const [minAge, setMinAge] = useState('');
  const [maxAge, setMaxAge] = useState('');
  const [capacity, setCapacity] = useState('');
  const [price, setPrice] = useState('');
  const [priceUnit, setPriceUnit] = useState<'class' | 'month'>('class');
  const [duration, setDuration] = useState('');
  const [approved, setApproved] = useState(false);
  useEffect(() => {
    let active = true;
    void supabase.from('classes').select('title').eq('store_id', storeId)
      .is('archived_at', null).not('published_at', 'is', null)
      .then(({ data }) => {
        const normalize = (s: string) => s.trim().normalize('NFC').toLocaleLowerCase();
        if (active) setApproved(data?.filter(c => normalize(c.title) === normalize(title)).length === 1);
      });
    return () => { active = false; };
  }, [storeId, title]);

  async function openEditor() {
    if (editing) { setEditing(false); return; }
    setBusy(true);
    setMessage('');
    try {
      const { data, error } = await supabase.from('classes').select('*')
        .eq('store_id', storeId).is('archived_at', null).not('published_at', 'is', null);
      if (error) throw error;
      const normalize = (s: string) => s.trim().normalize('NFC').toLocaleLowerCase();
      const matches = (data as ClassItem[]).filter(c => normalize(c.title) === normalize(title));
      if (matches.length !== 1) {
        setMessage(el ? 'Δεν βρέθηκε μοναδικό δημοσιευμένο μάθημα. Χρησιμοποιήστε την επεξεργασία σχολής.' : 'No unique published class found. Use school editing.');
        return;
      }
      const c = matches[0];
      setItem(c); setSchedule(c.weekly_schedule ?? ''); setMinAge(String(c.age_min));
      setMaxAge(c.age_max == null ? '' : String(c.age_max)); setCapacity(String(c.capacity));
      setPriceUnit(parseLessonCost(c.schedule_cost ?? '').unit === 'month' ? 'month' : 'class');
      setPrice(String(c.price_eur)); setDuration(String(c.duration_minutes)); setEditing(true);
    } catch {
      setMessage(el ? 'Αδυναμία φόρτωσης μαθήματος.' : 'Could not load class.');
    } finally { setBusy(false); }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!item || busy) return;
    setBusy(true); setMessage('');
    try {
      const ages = maxAge === '' ? `${minAge}+` : `${minAge}-${maxAge}`;
      const cost = Number(price) === Number(item.price_eur)
        && priceUnit === (parseLessonCost(item.schedule_cost ?? '').unit === 'month' ? 'month' : 'class')
        ? item.schedule_cost ?? '' : `${price} / ${priceUnit}`;
      const { data, error } = await supabase.rpc('admin_sync_school_lessons', {
        p_store_ids: [storeId],
        p_lessons: [{
          id: item.id, weekly_schedule: schedule.trim(), age_min: Number(minAge),
          age_max: maxAge === '' ? null : Number(maxAge), capacity: Number(capacity),
          price_eur: Number(price), duration_minutes: Number(duration),
          schedule_key: item.schedule_key ?? null, schedule_ages: ages,
          schedule_cost: cost,
          schedule_availability: Number(capacity) === 2147483647 ? 'unlimited' : capacity,
        }],
      });
      if (error || data !== 1) throw error ?? new Error('Save failed');
      setItem({ ...item, weekly_schedule: schedule.trim(), age_min: Number(minAge),
        age_max: maxAge === '' ? null : Number(maxAge), capacity: Number(capacity), price_eur: Number(price),
        duration_minutes: Number(duration), schedule_cost: cost });
      setEditing(false);
      setMessage(el ? 'Οι αλλαγές αποθηκεύτηκαν.' : 'Changes saved.');
    } catch { setMessage(el ? 'Η αποθήκευση απέτυχε.' : 'Could not save changes.'); }
    finally { setBusy(false); }
  }

  return <section className="rounded-lg border border-stone-200 bg-white/80 p-3">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <h4 className="font-semibold text-stone-800">{title || (el ? 'Μάθημα' : 'Class')}</h4>
      <div className="flex flex-wrap items-center gap-2">
        {approved && <span className="rounded-md bg-green-100 px-2 py-1 text-xs font-semibold text-green-800">{el ? 'Εγκεκριμένο' : 'Approved'}</span>}
        <button type="button" disabled={busy || !title} onClick={() => void openEditor()}
          className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-white px-2 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50">
          <Pencil className="h-3.5 w-3.5" />{editing ? (el ? 'Κλείσιμο' : 'Close') : (el ? 'Επεξεργασία' : 'Edit')}
        </button>
      </div>
    </div>
    {children}
    {editing && <form onSubmit={e => void save(e)} className="mt-3 space-y-3 rounded-lg bg-stone-50 p-3">
      <p className="text-xs text-stone-600">{el ? 'Επεξεργασία της τρέχουσας δημοσιευμένης έκδοσης.' : 'Editing the current published version.'}</p>
      <label className="block text-sm">{el ? 'Πρόγραμμα' : 'Schedule'}
        <input required maxLength={500} value={schedule} onChange={e => setSchedule(e.target.value)}
          className="mt-1 block w-full rounded border bg-white p-2" />
      </label>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {([
          [el ? 'Ελάχιστη ηλικία' : 'Min age', minAge, setMinAge, 0, 120, true],
          [el ? 'Μέγιστη ηλικία' : 'Max age', maxAge, setMaxAge, Number(minAge), 120, false],
          [el ? 'Θέσεις' : 'Places', capacity, setCapacity, 0, 2147483647, true],
          [el ? 'Τιμή (€)' : 'Price (€)', price, setPrice, 0, 99999999.99, true],
          [el ? 'Διάρκεια (λεπτά)' : 'Duration (minutes)', duration, setDuration, 1, 1440, true],
        ] as const).map(([label, value, setter, min, max, required]) =>
          <label key={label} className="text-sm">{label}
            <input type="number" required={required} min={min} max={max} step={label.includes('€') ? '0.01' : '1'}
              value={value} onChange={e => setter(e.target.value)} className="mt-1 block w-full rounded border bg-white p-2" />
          </label>)}
      </div>
      <label className="block text-sm">{el ? 'Μονάδα τιμής' : 'Price unit'}
        <select value={priceUnit} onChange={e => setPriceUnit(e.target.value as 'class' | 'month')}
          className="mt-1 block w-full rounded border bg-white p-2">
          <option value="class">{el ? 'Ανά μάθημα' : 'Per class'}</option>
          <option value="month">{el ? 'Ανά μήνα' : 'Per month'}</option>
        </select>
      </label>
      <button disabled={busy} className="rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{el ? 'Αποθήκευση' : 'Save'}</button>
    </form>}
    {message && <p role="status" className="mt-2 flex items-center gap-1 text-xs text-stone-700"><Check className="h-3 w-3" />{message}</p>}
  </section>;
}
