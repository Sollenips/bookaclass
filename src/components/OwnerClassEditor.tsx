import { useState, type FormEvent } from 'react';
import { isUnlimitedCapacity, UNLIMITED_CAPACITY } from '@/lib/availability';
import { parseLessonCost } from '@/lib/listingForm';
import { useI18n } from '@/lib/i18n';
import { supabase, type ClassItem } from '@/lib/supabase';

type OwnerClass = Pick<ClassItem, 'id' | 'weekly_schedule' | 'capacity' | 'price_eur' | 'schedule_cost'>;
type ClassChanges = Pick<ClassItem, 'weekly_schedule' | 'capacity' | 'price_eur' | 'schedule_cost'>;
type DayKey = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';
type ScheduleSlot = { day: DayKey | ''; start: string; end: string };

const days: DayKey[] = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const dayAliases: Record<DayKey, string[]> = {
  monday: ['monday', 'δευτερα'],
  tuesday: ['tuesday', 'τριτη'],
  wednesday: ['wednesday', 'τεταρτη'],
  thursday: ['thursday', 'πεμπτη'],
  friday: ['friday', 'παρασκευη'],
  saturday: ['saturday', 'σαββατο'],
  sunday: ['sunday', 'κυριακη'],
};

function normalize(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

function dayKeysIn(text: string) {
  const normalized = normalize(text);
  return days.filter((day) => dayAliases[day].some((alias) => normalized.includes(alias)));
}

function parseSchedule(value: string): ScheduleSlot[] {
  const slots = value.split(/[,;\n]+/).map((part) => part.trim()).filter(Boolean).flatMap((part) => {
    const time = part.match(/(\d{1,2}:\d{2})\s*[-–—]\s*(\d{1,2}:\d{2})/);
    if (!time) return [];

    const dayText = part.slice(0, time.index).trim();
    const foundDays = dayKeysIn(dayText);
    if (foundDays.length === 0) return [];

    const normalized = normalize(dayText);
    const isRange = /\b(?:to|through|until)\b/.test(normalized)
      || normalized.includes('εως') || normalized.includes('μεχρι');
    const selectedDays = isRange && foundDays.length >= 2
      ? days.slice(days.indexOf(foundDays[0]), days.indexOf(foundDays[foundDays.length - 1]) + 1)
      : foundDays;

    return selectedDays.map((day) => ({ day, start: time[1].padStart(5, '0'), end: time[2].padStart(5, '0') }));
  });
  return slots.length > 0 ? slots : [{ day: '', start: '', end: '' }];
}

const times = Array.from({ length: 24 * 4 }, (_, index) => {
  const minutes = index * 15;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
});

export function OwnerClassEditor({ item, mode, onSaved }: {
  item: OwnerClass;
  mode: 'schedule' | 'price';
  onSaved: (changes: ClassChanges) => void;
}) {
  const { t } = useI18n();
  const [slots, setSlots] = useState(() => parseSchedule(item.weekly_schedule ?? ''));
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
  const validSchedule = slots.length > 0 && slots.every((slot) => slot.day !== '' && slot.start !== '' && slot.end !== '' && slot.end > slot.start);
  const nextSchedule = slots.map((slot) => `${slot.day} ${slot.start}-${slot.end}`).join(', ');
  const updateSlot = (index: number, patch: Partial<ScheduleSlot>) => {
    setSlots((current) => current.map((slot, slotIndex) => slotIndex === index ? { ...slot, ...patch } : slot));
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || (mode === 'schedule' && (!validCapacity || !validSchedule)) || (mode === 'price' && !validPrice)) return;
    setSaving(true);
    setError('');
    try {
      const updates: ClassChanges = {
        weekly_schedule: mode === 'schedule' ? nextSchedule : item.weekly_schedule,
        capacity: mode === 'schedule' ? nextCapacity : item.capacity,
        price_eur: mode === 'price' ? nextPrice : item.price_eur,
        schedule_cost: mode === 'price' ? `${priceAmount.trim().replace(',', '.')} / ${priceUnit}` : item.schedule_cost,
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
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-medium text-stone-700">{t('owner.daysAndTimes')}</legend>
            {slots.map((slot, index) => (
              <div key={index} className="flex flex-wrap items-end gap-2">
                <label className="min-w-36 flex-1 text-sm font-medium text-stone-700">
                  {index === 0 ? t('owner.day') : `${t('owner.day')} ${index + 1}`}
                  <select required value={slot.day} onChange={(event) => updateSlot(index, { day: event.target.value as DayKey | '' })}
                    className="mt-1 block w-full rounded-lg border border-stone-200 bg-white px-3 py-2 font-normal">
                    <option value="">{t('owner.chooseDay')}</option>
                    {days.map((day) => <option key={day} value={day}>{t(`lf.${day}`)}</option>)}
                  </select>
                </label>
                <label className="min-w-28 flex-1 text-sm font-medium text-stone-700">
                  {t('owner.startTime')}
                  <select required value={slot.start} onChange={(event) => updateSlot(index, { start: event.target.value })}
                    className="mt-1 block w-full rounded-lg border border-stone-200 bg-white px-3 py-2 font-normal">
                    <option value="">--:--</option>
                    {times.map((time) => <option key={time} value={time}>{time}</option>)}
                  </select>
                </label>
                <label className="min-w-28 flex-1 text-sm font-medium text-stone-700">
                  {t('owner.endTime')}
                  <select required value={slot.end} onChange={(event) => updateSlot(index, { end: event.target.value })}
                    className="mt-1 block w-full rounded-lg border border-stone-200 bg-white px-3 py-2 font-normal">
                    <option value="">--:--</option>
                    {times.map((time) => <option key={time} value={time}>{time}</option>)}
                  </select>
                </label>
                {slots.length > 1 && <button type="button" onClick={() => setSlots((current) => current.filter((_, slotIndex) => slotIndex !== index))}
                  className="rounded-lg border border-stone-200 px-3 py-2 text-sm text-stone-700 hover:bg-white">{t('owner.removeTime')}</button>}
              </div>
            ))}
            <button type="button" onClick={() => setSlots((current) => [...current, { day: '', start: '', end: '' }])}
              className="rounded-lg border border-teal-200 px-3 py-2 text-sm font-medium text-teal-800 hover:bg-teal-50">{t('owner.addTime')}</button>
            {!validSchedule && <p className="text-xs text-rose-700">{t('owner.scheduleInvalid')}</p>}
          </fieldset>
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
      <button type="submit" disabled={saving || (mode === 'schedule' && (!validCapacity || !validSchedule)) || (mode === 'price' && !validPrice)}
        className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50">
        {t('form.save')}
      </button>
    </form>
  );
}
