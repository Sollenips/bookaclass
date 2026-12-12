import { useState, type FormEvent } from 'react';
import { isUnlimitedCapacity, UNLIMITED_CAPACITY } from '@/lib/availability';
import { parseLessonCost } from '@/lib/listingForm';
import { useI18n } from '@/lib/i18n';
import { supabase, type ClassItem } from '@/lib/supabase';

type OwnerClass = Pick<ClassItem, 'id' | 'weekly_schedule' | 'capacity' | 'price_eur' | 'schedule_cost'>;
type ClassChanges = Pick<ClassItem, 'weekly_schedule' | 'capacity' | 'price_eur' | 'schedule_cost'>;

type Props = {
  item: OwnerClass;
  mode: 'schedule' | 'price';
  onSaved: (changes: ClassChanges) => void;
};

export function OwnerClassEditor({ item, mode, onSaved }: Props) {
  const { t } = useI18n();
  const [weeklySchedule, setWeeklySchedule] = useState(item.weekly_schedule ?? '');
  const [unlimited, setUnlimited] = useState(isUnlimitedCapacity(item.capacity));
  const [capacity, setCapacity] = useState(unlimited ? '' : String(Math.max(0, item.capacity)));
  const parsedPrice = parseLessonCost(item.schedule_cost ?? '');
  const [priceAmount, setPriceAmount] = useState(parsedPrice.unit === 'legacy' ? String(item.price_eur) : parsedPrice.amount);
  const [priceUnit, setPriceUnit] = useState<'class' | 'month'>(parsedPrice.unit === 'month' ? 'month' : 'class');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const nextCapacity = unlimited ? UNLIMITED_CAPACITY : Number(capacity);
  const nextPrice = Number(priceAmount.replace(',', '.'));
  const validCapacity = unlimited || (capacity.trim() !== '' && Number.isInteger(nextCapacity)
    && nextCapacity >= 0 && nextCapacity < UNLIMITED_CAPACITY);
  const validPrice = priceAmount.trim() !== '' && Number.isFinite(nextPrice) && nextPrice >= 0 && nextPrice <= 99_999_999.99;
  const nextCost = `${priceAmount.trim().replace(',', '.')} / ${priceUnit}`;

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || (mode === 'schedule' && (!validCapacity || !weeklySchedule.trim())) || (mode === 'price' && !validPrice)) return;
    setSaving(true);
    setError('');
    try {
      const updates: ClassChanges = {
        weekly_schedule: mode === 'schedule' ? weeklySchedule.trim() : item.weekly_schedule,
        capacity: mode === 'schedule' ? nextCapacity : item.capacity,
        price_eur: mode === 'price' ? nextPrice : item.price_eur,
        schedule_cost: mode === 'price' ? nextCost : item.schedule_cost,
      };
      const { data, error: saveError } = await supabase.rpc('owner_update_class_details', {
        p_class_id: item.id,
        p_weekly_schedule: updates.weekly_schedule,
        p_capacity: updates.capacity,
        p_price_eur: updates.price_eur,
        p_schedule_cost: updates.schedule_cost,
      });
      if (saveError || !data) {
        setError(t('owner.saveError'));
        return;
      }
      onSaved(updates);
    } catch {
      setError(t('owner.saveError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(event) => void save(event)} className="space-y-3 rounded-xl bg-stone-50 p-3 sm:p-4">
      {mode === 'schedule' ? (
        <>
          <label className="block text-sm font-medium text-stone-700">
            {t('owner.daysAndTimes')}
            <textarea required maxLength={500} rows={2} value={weeklySchedule}
              onChange={(event) => setWeeklySchedule(event.target.value)}
              placeholder={t('owner.scheduleExample')}
              className="mt-1 block w-full rounded-lg border border-stone-200 bg-white px-3 py-2 font-normal" />
            <span className="mt-1 block text-xs font-normal text-stone-500">{t('owner.scheduleHint')}</span>
          </label>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm font-medium text-stone-700">
              {t('owner.availablePlaces')}
              <input type="number" min={0} max={UNLIMITED_CAPACITY - 1} step={1} required={!unlimited}
                disabled={unlimited} value={capacity} onChange={(event) => setCapacity(event.target.value)}
                className="mt-1 block w-28 rounded-lg border border-stone-200 bg-white px-3 py-2 disabled:opacity-50" />
            </label>
            <label className="flex items-center gap-2 py-2 text-sm text-stone-700">
              <input type="checkbox" checked={unlimited} onChange={(event) => setUnlimited(event.target.checked)} />
              {t('sched.unlimited')}
            </label>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm font-medium text-stone-700">
            {t('owner.priceEuro')}
            <input type="number" min={0} max={99_999_999.99} step="0.01" required value={priceAmount}
              onChange={(event) => setPriceAmount(event.target.value)}
              className="mt-1 block w-36 rounded-lg border border-stone-200 bg-white px-3 py-2" />
          </label>
          <label className="text-sm font-medium text-stone-700">
            {t('owner.priceUnit')}
            <select value={priceUnit} onChange={(event) => setPriceUnit(event.target.value as 'class' | 'month')}
              className="mt-1 block rounded-lg border border-stone-200 bg-white px-3 py-2">
              <option value="class">{t('sched.cost.class')}</option>
              <option value="month">{t('sched.cost.month')}</option>
            </select>
          </label>
        </div>
      )}

      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <button type="submit" disabled={saving || (mode === 'schedule' && (!validCapacity || !weeklySchedule.trim())) || (mode === 'price' && !validPrice)}
        className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50">
        {t('form.save')}
      </button>
    </form>
  );
}
