import { ImageUploadField } from '@/components/ImageUploadField';
import { LessonCategorySelect } from '@/components/LessonCategorySelect';
import { currentCategory } from '@/lib/constants';
import { Fragment, useState, type FormEvent } from 'react';
import { isUnlimitedCapacity, UNLIMITED_CAPACITY } from '@/lib/availability';
import { parseLessonCost, scheduleAgeDetails } from '@/lib/listingForm';
import { useI18n } from '@/lib/i18nContext';
import { supabase, type ClassItem, type Teacher } from '@/lib/supabase';
import { getClassSpecificDescription } from '@/lib/descriptions';
import { addOwnerTimeForDay, ownerScheduleDays as days, parseOwnerSchedule, type DayKey, type ScheduleSlot } from '@/lib/ownerSchedule';

type OwnerClass = Pick<ClassItem, 'id' | 'group_max_size' | 'image_url' | 'title' | 'category' | 'description' | 'age_min' | 'age_max' | 'weekly_schedule' | 'duration_minutes' | 'capacity' | 'price_eur' | 'schedule_cost' | 'schedule_ages' | 'teacher_id' | 'instructor'>;
type ClassChanges = Pick<ClassItem, 'description' | 'age_min' | 'age_max' | 'weekly_schedule' | 'capacity' | 'price_eur' | 'schedule_cost' | 'schedule_ages' | 'teacher_id' | 'instructor'>
  & Partial<Pick<ClassItem, 'group_max_size' | 'title' | 'category' | 'category_selected' | 'schedule_key' | 'image_url'>>;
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
  onSaved: (changes: ClassChanges, schoolSchedule?: string | null) => void;
}) {
  const { t, lang } = useI18n();
  const [imageUrl, setImageUrl] = useState(item.image_url ?? '');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [groupMaxSize, setGroupMaxSize] = useState(item.group_max_size?.toString() ?? '');
  const validGroupSize = groupMaxSize.trim() === '' || (Number.isInteger(Number(groupMaxSize)) && Number(groupMaxSize) > 0 && Number(groupMaxSize) <= 2147483647);
  const [title, setTitle] = useState(item.title);
  const [category, setCategory] = useState(() => currentCategory(item.category ?? ''));
  const [slots, setSlots] = useState(() => parseOwnerSchedule(item.weekly_schedule ?? '', item.duration_minutes));
  const [scheduleEdited, setScheduleEdited] = useState(false);
  const [unlimited, setUnlimited] = useState(isUnlimitedCapacity(item.capacity));
  const [capacity, setCapacity] = useState(unlimited ? '' : String(Math.max(0, item.capacity)));
  const [ageMin, setAgeMin] = useState(String(item.age_min));
  const [ageMax, setAgeMax] = useState(item.age_max?.toString() ?? '');
  const [withCompanion, setWithCompanion] = useState(() => scheduleAgeDetails(item.schedule_ages ?? '').withCompanion);
  const parsedPrice = parseLessonCost(item.schedule_cost ?? '');
  const [priceAmount, setPriceAmount] = useState(parsedPrice.unit === 'legacy' ? String(item.price_eur) : parsedPrice.amount);
  const [priceUnit, setPriceUnit] = useState<'class' | 'month'>(parsedPrice.unit === 'month' ? 'month' : 'class');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [description, setDescription] = useState(() => getClassSpecificDescription(item.description, schoolDescription) ?? '');
  const [teacherId, setTeacherId] = useState(item.teacher_id ?? '');
  const [manualInstructor, setManualInstructor] = useState(() => !item.teacher_id && item.instructor && item.instructor !== schoolName ? item.instructor : '');
  const [manualMode, setManualMode] = useState(() => Boolean(!item.teacher_id && item.instructor && item.instructor !== schoolName));
  const validInstructor = !manualMode || (manualInstructor.trim().length > 0 && manualInstructor.trim().length <= 160);

  const nextCapacity = unlimited ? UNLIMITED_CAPACITY : Number(capacity);
  const nextPrice = Number(priceAmount.replace(',', '.'));
  const validTitle = title.trim().length > 0 && title.trim().length <= 160;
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
    setScheduleEdited(true);
    setSlots((current) => current.map((slot, slotIndex) => slotIndex === index ? { ...slot, ...patch } : slot));
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || uploadingImage || (mode === 'schedule' && (!validGroupSize || !validTitle || !validInstructor || !validCapacity || (scheduleEdited && !validSchedule) || !validAgeRange)) || (mode === 'price' && !validPrice)) return;
    setSaving(true);
    setError('');
    try {
      const updates: ClassChanges = {
        description: mode === 'schedule' && description !== (getClassSpecificDescription(item.description, schoolDescription) ?? '')
          ? description.trim() : item.description,
        age_min: mode === 'schedule' ? nextAgeMin : item.age_min,
        age_max: mode === 'schedule' ? nextAgeMax : item.age_max,
        schedule_ages: item.schedule_ages,
        weekly_schedule: mode === 'schedule' && scheduleEdited ? nextSchedule : item.weekly_schedule || '-',
        capacity: mode === 'schedule' ? nextCapacity : item.capacity,
        price_eur: mode === 'price' ? nextPrice : item.price_eur,
        schedule_cost: mode === 'price' ? `${priceAmount.trim().replace(',', '.')} / ${priceUnit}` : item.schedule_cost,
        teacher_id: mode === 'schedule' ? (manualMode ? null : teacherId || null) : item.teacher_id ?? null,
        instructor: mode === 'schedule' ? (manualMode ? manualInstructor.trim() : teachers.find((teacher) => teacher.id === teacherId)?.name ?? schoolName) : item.instructor,
      };
      const details = {
        p_class_id: item.id,
        p_weekly_schedule: updates.weekly_schedule,
        p_capacity: updates.capacity,
        p_price_eur: updates.price_eur,
        p_schedule_cost: updates.schedule_cost ?? '',
        p_description: updates.description ?? '',
        p_age_min: updates.age_min,
        p_age_max: updates.age_max,
      };
      const { data, error: saveError } = await supabase.rpc('owner_save_class_with_group', {
        ...details,
        p_edit_details: mode === 'schedule',
        p_group_max_size: groupMaxSize.trim() === '' ? null : Number(groupMaxSize),
        p_with_companion: withCompanion,
        p_title: title.trim(),
        p_category: category && category !== currentCategory(item.category ?? '') ? category : null,
        p_teacher_id: updates.teacher_id,
        p_instructor: manualMode ? manualInstructor.trim() : null,
        p_image_url: imageUrl || null,
      });
      if (saveError || !data) {
        setError(t('owner.saveError'));
        return;
      }
      if (mode === 'schedule') {
        onSaved({
          ...updates,
          group_max_size: data.group_max_size,
          image_url: data.image_url,
          title: data.title,
          category: data.category,
          category_selected: data.category_selected,
          schedule_key: data.schedule_key,
          schedule_ages: data.schedule_ages ?? updates.schedule_ages,
          instructor: data.instructor ?? item.instructor,
        }, data.school_weekly_schedule);
      } else {
        onSaved({ ...updates, schedule_ages: data.schedule_ages ?? updates.schedule_ages,
          schedule_key: data.schedule_key }, data.school_weekly_schedule);
      }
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
          <div>
            <p className="mb-1 text-sm font-medium text-stone-700">{lang === 'el' ? 'Φωτογραφία μαθήματος' : 'Class photo'}</p>
            <ImageUploadField value={imageUrl} onChange={setImageUrl} onUploadingChange={setUploadingImage} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium text-stone-700">
              {t('form.title')}
              <input required maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)}
                className="mt-1 block w-full rounded-lg border border-stone-200 bg-white px-3 py-2 font-normal" />
            </label>
            <label className="text-sm font-medium text-stone-700">
              {t('sched.category')}
              <LessonCategorySelect value={category} onChange={setCategory}
                className="mt-1 block w-full rounded-lg border border-stone-200 bg-white px-3 py-2 font-normal" />
            </label>
          </div>
          <label className="block text-sm font-medium text-stone-700">
            {lang === 'el' ? 'Μέγεθος Group (προαιρετικό)' : 'Group size (optional)'}
            <input type="number" min={1} max={2147483647} step={1} value={groupMaxSize}
              onChange={(event) => setGroupMaxSize(event.target.value)} placeholder={lang === 'el' ? 'π.χ. 8' : 'e.g. 8'}
              className="mt-1 block w-full rounded-lg border border-stone-200 bg-white px-3 py-2 font-normal" />
            <span className="mt-1 block text-xs font-normal text-stone-500">
              {lang === 'el' ? 'Μέγιστος αριθμός ατόμων στο γκρουπ. Οι διαθέσιμες θέσεις ορίζονται ξεχωριστά.' : 'Maximum total group size. Available places are set separately.'}
            </span>
          </label>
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
            <select value={manualMode ? 'manual' : teacherId} onChange={(event) => {
              setManualMode(event.target.value === 'manual');
              setTeacherId(event.target.value === 'manual' ? '' : event.target.value);
            }}
              className="mt-1 block w-full rounded-lg border border-stone-200 bg-white px-3 py-2 font-normal">
              <option value="">{t('owner.noInstructor')}</option>
              <option value="manual">{lang === 'el' ? 'Χειροκίνητη εισαγωγή ονόματος' : 'Enter a name manually'}</option>
              {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}
            </select>
          </label>
          {manualMode && <label className="block text-sm font-medium text-stone-700">
            {lang === 'el' ? 'Όνομα εκπαιδευτή' : 'Instructor name'}
            <input required maxLength={160} value={manualInstructor}
              onChange={(event) => setManualInstructor(event.target.value)}
              className="mt-1 block w-full rounded-lg border border-stone-200 bg-white px-3 py-2 font-normal" />
          </label>}
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-medium text-stone-700">{t('owner.daysAndTimes')}</legend>
            {slots.map((slot, index) => (
              <Fragment key={index}>
              <div className="grid grid-cols-[1.25fr_1fr_1fr] items-end gap-2">
                <label className="min-w-0 text-sm font-medium text-stone-700">
                  {index === 0 ? t('owner.day') : `${t('owner.day')} ${index + 1}`}
                  <select value={slot.day} onChange={(event) => updateSlot(index, { day: event.target.value as DayKey | '' })}
                    className="mt-1 block w-full min-w-0 rounded-lg border border-stone-200 bg-white px-2 py-2 text-sm font-normal">
                    <option value="">{t('owner.chooseDay')}</option>
                    {days.map((day) => <option key={day} value={day}>{t(`lf.${day}`)}</option>)}
                  </select>
                </label>
                <label className="min-w-0 text-sm font-medium text-stone-700">
                  {t('owner.startTime')}
                  <select value={slot.start} onChange={(event) => updateSlot(index, { start: event.target.value })}
                    className="mt-1 block w-full min-w-0 rounded-lg border border-stone-200 bg-white px-2 py-2 text-sm font-normal">
                    <option value="">--:--</option>
                    {times.map((time) => <option key={time} value={time}>{time}</option>)}
                  </select>
                </label>
                <label className="min-w-0 text-sm font-medium text-stone-700">
                  {t('owner.endTime')}
                  <select value={slot.end} onChange={(event) => updateSlot(index, { end: event.target.value })}
                    className="mt-1 block w-full min-w-0 rounded-lg border border-stone-200 bg-white px-2 py-2 text-sm font-normal">
                    <option value="">--:--</option>
                    {times.map((time) => <option key={time} value={time}>{time}</option>)}
                  </select>
                </label>
                {slots.length > 1 && <button type="button" onClick={() => { setScheduleEdited(true); setSlots((current) => current.filter((_, slotIndex) => slotIndex !== index)); }}
                  className="col-span-3 justify-self-end rounded-lg border border-stone-200 px-3 py-2 text-sm text-stone-700 hover:bg-white">{t('owner.removeTime')}</button>}
              </div>
              {slot.day && !slots.slice(index + 1).some((other) => other.day === slot.day) && (
                <button type="button" onClick={() => {
                  if (!slot.day) return;
                  const day = slot.day;
                  setScheduleEdited(true);
                  setSlots((current) => addOwnerTimeForDay(current, day));
                }} className="rounded-lg border border-teal-200 px-3 py-1.5 text-sm font-medium text-teal-800 hover:bg-teal-50">
                  + {t('owner.addSameDayTime')} · {t(`lf.${slot.day}`)}
                </button>
              )}
              </Fragment>
            ))}
            <button type="button" onClick={() => { setScheduleEdited(true); setSlots((current) => [...current, { day: '', start: '', end: '' }]); }}
              className="rounded-lg border border-teal-200 px-3 py-2 text-sm font-medium text-teal-800 hover:bg-teal-50">{t('owner.addTime')}</button>
            {scheduleEdited && !validSchedule && <p className="text-xs text-rose-700">{t('owner.scheduleInvalid')}</p>}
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
            <label className="block text-sm font-medium text-stone-700">
              {t('sched.companion')}
              <select value={withCompanion ? 'yes' : 'no'}
                onChange={(event) => setWithCompanion(event.target.value === 'yes')}
                className="mt-1 block w-full rounded-lg border border-stone-200 bg-white px-3 py-2 font-normal">
                <option value="no">{t('sched.withoutCompanion')}</option>
                <option value="yes">{t('sched.withCompanion')}</option>
              </select>
            </label>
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
      <button type="submit" disabled={saving || uploadingImage || (mode === 'schedule' && (!validGroupSize || !validTitle || !validInstructor || !validCapacity || (scheduleEdited && !validSchedule) || !validAgeRange)) || (mode === 'price' && !validPrice)}
        className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50">
        {t('form.save')}
      </button>
    </form>
  );
}
