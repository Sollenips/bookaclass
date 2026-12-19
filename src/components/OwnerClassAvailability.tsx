import { useState } from 'react';
import { isUnlimitedCapacity, UNLIMITED_CAPACITY } from '@/lib/availability';
import { useI18n } from '@/lib/i18nContext';
import { supabase } from '@/lib/supabase';

export function OwnerClassAvailability({ id, capacity, onSaved }: {
  id: string;
  capacity: number;
  onSaved: (capacity: number) => void;
}) {
  const { t, lang } = useI18n();
  const el = lang === 'el';
  const [unlimited, setUnlimited] = useState(isUnlimitedCapacity(capacity));
  const [available, setAvailable] = useState(unlimited ? '' : String(Math.max(0, capacity)));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const next = unlimited ? UNLIMITED_CAPACITY : Number(available);
  const valid = unlimited || (available.trim() !== '' && Number.isInteger(next) && next >= 0 && next < UNLIMITED_CAPACITY);

  return (
    <form className="w-full border-t border-stone-100 pt-3" onSubmit={async (event) => {
      event.preventDefault();
      if (!valid || saving || next === capacity) return;
      setSaving(true);
      setMessage('');
      try {
        const { data, error } = await supabase.rpc('owner_set_class_capacity', {
          class_id: id, expected_capacity: capacity, new_capacity: next,
        });
        if (error || typeof data !== 'number') {
          setMessage(el ? 'Η αλλαγή δεν αποθηκεύτηκε. Ανανέωσε τη σελίδα και δοκίμασε ξανά.' : 'The change was not saved. Refresh the page and try again.');
          return;
        }
        onSaved(data);
      } catch {
        setMessage(el ? 'Η αλλαγή δεν αποθηκεύτηκε.' : 'The change was not saved.');
      } finally {
        setSaving(false);
      }
    }}>
      <fieldset disabled={saving} className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <label className="text-sm font-medium">
          {el ? 'Διαθέσιμες θέσεις (0 = πλήρες)' : 'Available places (0 = full)'}
          <input type="number" min={0} max={UNLIMITED_CAPACITY - 1} step={1} required={!unlimited}
            disabled={unlimited} value={available} onChange={(event) => setAvailable(event.target.value)}
            className="mt-1 block w-28 rounded-lg border border-stone-200 px-3 py-1.5 disabled:opacity-50" />
        </label>
        <label className="flex items-center gap-2 py-2 text-sm">
          <input type="checkbox" checked={unlimited} onChange={(event) => setUnlimited(event.target.checked)} />
          {t('sched.unlimited')}
        </label>
        <button type="submit" disabled={!valid || next === capacity || saving}
          className="rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {saving ? (el ? 'Αποθήκευση…' : 'Saving…') : t('form.save')}
        </button>
      </fieldset>
      {message && <p role="alert" className="mt-2 text-sm text-rose-700">{message}</p>}
    </form>
  );
}
