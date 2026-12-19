import { useState, type FormEvent } from 'react';
import { isUnlimitedCapacity, UNLIMITED_CAPACITY } from '@/lib/availability';
import { parseLessonCost } from '@/lib/listingForm';
import { useI18n } from '@/lib/i18nContext';
import { supabase, type ClassItem, type Teacher } from '@/lib/supabase';
import { getClassSpecificDescription } from '@/lib/descriptions';

type OwnerClass = Pick<ClassItem, 'id' | 'description' | 'age_min' | 'age_max' | 'weekly_schedule' | 'capacity' | 'price_eur' | 'schedule_cost' | 'teacher_id' | 'instructor'>;
type ClassChanges = Pick<ClassItem, 'description' | 'age_min' | 'age_max' | 'weekly_schedule' | 'capacity' | 'price_eur' | 'schedule_cost' | 'teacher_id' | 'instructor'>;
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

export function OwnerClassEditor({ item, mode, onSaved, schoolDescription, schoolName, teachers }: {
  item: OwnerClass;
  schoolDescription?: string | null;
  schoolName: string;
  teachers: Teacher[];
  mode: 'schedule' | 'price';
  onSaved: (changes: ClassChanges) => void;
}) {
  const { t } = useI18n();
  const [slots, setSlots] = useState(() => parseSchedule(item.weekly_schedule ?? ''));
  const [unlimited, setUnlimited] = useState(isUnlimitedCapacity(item.capacity));
  const [capacity, setCapacity] = useState(unlimited ? '' : String(Math.max(0, item.capacity)));
  const [ageMin, setAgeMin] = useState(String(item.age_min));
  const [ageMax, setAgeMax] = useState(item.age_max?.toString() ?? '');
  const parsedPrice = parseLessonCost(item.schedule_cost ?? '');
  const [priceAmount, setPriceAmount] = useState(parsedPrice.unit === 'legacy' ? String(item.price_eur) : parsedPrice.amount);
  const [priceUnit, setPriceUnit] = useState<'class' | 'month'>(parsedPrice.unit === 'month' ? 'month' : 'class');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [description, setDescription] = useState(() => getClassSpecificDescription(item.description, schoolDescription) ?? '');
  const [teacherId, setTeacherId] = useState(item.teacher_id ?? '');

  const nextCapacity = unlimited ? UNLIMITED_CAPACITY : Number(capacity);
  const nextPrice = Number(priceAmount.replace(',', '.'));
  const validCapacity = unlimited || (capacity.trim() !== '' && Number.isInteger(nextCapacity)
    && nextCapacity >= 0 && nextCapacity < UNLIMITED_CAPACITY);
  const nextAgeMin = Number(ageMin);
  const nextAgeMax = ageMax.trim() === '' ? null : Number(ageMax);
  const validAgeRange = ageMin.trim() !== '' && Number.isInteger(nextAgeMin) && nextAgeMin >= 0 && nextAgeMin <= 120
    && (nextAgeMax === null || (Number.isInteger(nextAgeMax) && nextAgeMax >= nextAgeMin && nextAgeMax <= 120));
  const validPrice = priceAmount.trim() !== '' && Number.isFinite(nextPrice) && nextPrice >= 0 && nextPrice <= 99_999_999.99;
  const validSchedule = slots.length > 0 && slots.every((slot) => slot.day !== '' && slot.start !== '' && slot.end !== '' && slot.end > slot.start);
  const nextSchedule = slots.map((slot) => `${slot.day} ${slot.start}-${slot.end}`).join(', ');
  const updateSlot = (index: number, patch: Partial<ScheduleSlot>) => {
    setSlots((current) => current.map((slot, slotIndex) => slotIndex === index ? { ...slot, ...patch } : slot));
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || (mode === 'schedule' && (!validCapacity || !validSchedule || !validAgeRange)) || (mode === 'price' && !validPrice)) return;
    setSaving(true);
    setError('');
    try {
      const updates: ClassChanges = {
        description: mode === 'schedule' ? description.trim() : item.description,
        age_min: mode === 'schedule' ? nextAgeMin : item.age_min,
        age_max: mode === 'schedule' ? nextAgeMax : item.age_max,
        weekly_schedule: mode === 'schedule' ? nextSchedule : item.weekly_schedule,
        capacity: mode === 'schedule' ? nextCapacity : item.capacity,
        price_eur: mode === 'price' ? nextPrice : item.price_eur,
        schedule_cost: mode === 'price' ? `${priceAmount.trim().replace(',', '.')} / ${priceUnit}` : item.schedule_cost,
        teacher_id: mode === 'schedule' ? teacherId || null : item.teacher_id ?? null,
        instructor: mode === 'schedule' ? teachers.find((teacher) => teacher.id === teacherId)?.name ?? schoolName : item.instructor,
      };
      const { data, error: saveError } = await supabase.rpc('owner_update_class_details', {
        p_class_id: item.id,
        p_weekly_schedule: updates.weekly_schedule,
        p_capacity: updates.capacity,
        p_price_eur: updates.price_eur,
        p_schedule_cost: updates.schedule_cost,
        p_description: updates.description,
        p_age_min: updates.age_min,
        p_age_max: updates.age_max,
      });
      if (saveError || !data) {
        setError(t('owner.saveError'));
        return;
      }
      if (mode === 'schedule' && (updates.teacher_id !== (item.teacher_id ?? null))) {
        const { error: teacherError } = await supabase.rpc('owner_assign_class_teacher', {
          p_class_id: item.id,
          p_teacher_id: updates.teacher_id,
        });
        if (teacherError) {
          setError(t('owner.saveError'));
          return;
        }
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
            {t('owner.classDescription')}
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={t('owner.classDescriptionPlaceholder')}
              maxLength={1000}
              rows={4}
              className="mt-1 block w-full resize-y rounded-lg border border-stone-200 bg-white px-3 py-2 font-normal"
              aria-describedby={`class-description-hint-${item.id}`}
            />
            <span id={`class-description-hint-${item.id}`} className="mt-1 block text-xs font-normal text-stone-500">
              {t('owner.classDescriptionHint')} · {description.length}/1000
            </span>
          </label>
          <label className="block text-sm font-medium text-stone-700">
            {t('owner.classInstructor')} <span className="font-normal text-stone-400">({t('teachers.optional')})</span>
            <select value={teacherId} onChange={(event) => setTeacherId(event.target.value)}
              className="mt-1 block w-full rounded-lg border border-stone-200 bg-white px-3 py-2 font-normal">
              <option value="">{t('owner.noInstructor')}</option>
              {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}
            </select>
          </label>
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-medium text-stone-700">{t('owner.daysAndTimes')}</legend>
            {slots.map((slot, index) => (
              <div key={index} className="grid grid-cols-[1.25fr_1fr_1fr] items-end gap-2">
                <label className="min-w-0 text-sm font-medium text-stone-700">
                  {index === 0 ? t('owner.day') : `${t('owner.day')} ${index + 1}`}
                  <select required value={slot.day} onChange={(event) => updateSlot(index, { day: event.target.value as DayKey | '' })}
                    className="mt-1 block w-full min-w-0 rounded-lg border border-stone-200 bg-white px-2 py-2 text-sm font-normal">
                    <option value="">{t('owner.chooseDay')}</option>
                    {days.map((day) => <option key={day} value={day}>{t(`lf.${day}`)}</option>)}
                  </select>
                </label>
                <label className="min-w-0 text-sm font-medium text-stone-700">
                  {t('owner.startTime')}
                  <select required value={slot.start} onChange={(event) => updateSlot(index, { start: event.target.value })}
                    className="mt-1 block w-full min-w-0 rounded-lg border border-stone-200 bg-white px-2 py-2 text-sm font-normal">
                    <option value="">--:--</option>
                    {times.map((time) => <option key={time} value={time}>{time}</option>)}
                  </select>
                </label>
                <label className="min-w-0 text-sm font-medium text-stone-700">
                  {t('owner.endTime')}
                  <select required value={slot.end} onChange={(event) => updateSlot(index, { end: event.target.value })}
                    className="mt-1 block w-full min-w-0 rounded-lg border border-stone-200 bg-white px-2 py-2 text-sm font-normal">
                    <option value="">--:--</option>
                    {times.map((time) => <option key={time} value={time}>{time}</option>)}
                  </select>
                </label>
                {slots.length > 1 && <button type="button" onClick={() => setSlots((current) => current.filter((_, slotIndex) => slotIndex !== index))}
                  className="col-span-3 justify-self-end rounded-lg border border-stone-200 px-3 py-2 text-sm text-stone-700 hover:bg-white">{t('owner.removeTime')}</button>}
              </div>
            ))}
            <button type="button" onClick={() => setSlots((current) => [...current, { day: '', start: '', end: '' }])}
              className="rounded-lg border border-teal-200 px-3 py-2 text-sm font-medium text-teal-800 hover:bg-teal-50">{t('owner.addTime')}</button>
            {!validSchedule && <p className="text-xs text-rose-700">{t('owner.scheduleInvalid')}</p>}
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-stone-700">{t('detail.ageRange')}</legend>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm font-medium text-stone-700">
                {t('form.ageMin')}
                <input type="number" min={0} max={120} step={1} required value={ageMin}
                  onChange={(event) => setAgeMin(event.target.value)}
                  className="mt-1 block w-full rounded-lg border border-stone-200 bg-white px-3 py-2 font-normal" />
              </label>
              <label className="text-sm font-medium text-stone-700">
                {t('form.ageMax')}
                <input type="number" min={0} max={120} step={1} value={ageMax}
                  onChange={(event) => setAgeMax(event.target.value)}
                  className="mt-1 block w-full rounded-lg border border-stone-200 bg-white px-3 py-2 font-normal" />
              </label>
            </div>
            {!validAgeRange && <p className="text-xs text-rose-700">{t('owner.ageRangeInvalid')}</p>}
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
      <button type="submit" disabled={saving || (mode === 'schedule' && (!validCapacity || !validSchedule || !validAgeRange)) || (mode === 'price' && !validPrice)}
        className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50">
        {t('form.save')}
      </button>
    </form>
  );
}
