import { useState } from 'react';
import { Loader2, AlertCircle, X, Check, UserRound } from 'lucide-react';
import { supabase, type ClassItem, type Teacher, type TeacherInput } from '@/lib/supabase';
import { AGE_GROUPS, QUALIFICATIONS } from '@/lib/constants';
import { ImageUploadField } from '@/components/ImageUploadField';
import { useI18n } from '@/lib/i18nContext';
import {
  ageGroupsFromRange,
  parseQualifications,
  rangeFromAgeGroups,
} from '@/lib/teacherFields';

type Props = {
  teacher: Teacher | null;
  storeId: string;
  classes: Pick<ClassItem, 'id' | 'title' | 'weekly_schedule' | 'teacher_id'>[];
  classesUnavailable: boolean;
  onClose: () => void;
  onSaved: () => void;
};

const inputCls = 'w-full px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-stone-800 placeholder:text-stone-400 outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100 transition-all text-sm';
const labelCls = 'block text-sm font-medium text-stone-700 mb-1.5';

function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export function TeacherFormModal({ teacher, storeId, classes, classesUnavailable, onClose, onSaved }: Props) {
  const { t, lang } = useI18n();
  const [form, setForm] = useState({
    name: teacher?.name ?? '',
    photo_url: teacher?.photo_url ?? '',
    avatar_style: teacher?.avatar_style ?? null,
    martial_arts_rank: teacher?.martial_arts_rank ?? '',
    experience_years: teacher?.experience_years?.toString() ?? '0',
    experience: teacher?.experience ?? '',
  });
  const [qualifications, setQualifications] = useState<string[]>(() =>
    parseQualifications(teacher?.academic_status ?? null)
  );
  const [otherQualification, setOtherQualification] = useState(teacher?.other_qualification ?? '');
  const [otherQualificationEnabled, setOtherQualificationEnabled] = useState(Boolean(teacher?.other_qualification));
  const [ageGroups, setAgeGroups] = useState<string[]>(() =>
    teacher ? ageGroupsFromRange(teacher.age_min, teacher.age_max) : []
  );
  const [linkedClassIds, setLinkedClassIds] = useState<string[]>(() =>
    teacher ? classes.filter((item) => item.teacher_id === teacher.id).map((item) => item.id) : []
  );
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isPublished = teacher?.status === 'published';

  const buildInput = (range: { min: number; max: number | null }): TeacherInput => ({
    name: form.name.trim(),
    photo_url: form.photo_url.trim() || null,
    avatar_style: form.avatar_style,
    academic_status: qualifications.join(',') || null,
    other_qualification: otherQualificationEnabled ? otherQualification.trim() || null : null,
    martial_arts_rank: qualifications.includes('martial_arts') ? form.martial_arts_rank.trim() || null : null,
    experience_years: Math.max(0, parseInt(form.experience_years, 10) || 0),
    experience: form.experience.trim() || null,
    age_min: range.min,
    age_max: range.max,
  });

  const handleSave = async (status: 'draft' | 'pending') => {
    if (uploadingPhoto) return;
    // Let owners create a basic profile with only a name and short bio.
    // If they do not choose age groups yet, keep the existing broad 4+ default.
    const range = rangeFromAgeGroups(ageGroups) ?? { min: 4, max: null };
    const input = buildInput(range);

    setSaving(true);
    setError(null);

    const res = teacher
      ? await supabase.from('teachers').update({ ...input, status }).eq('id', teacher.id).select('id')
      : await supabase.from('teachers').insert([{ ...input, status, store_id: storeId }]).select('id');

    if (res.error || !res.data || res.data.length === 0) {
      setError(t('teachers.saveError'));
      setSaving(false);
      return;
    }

    const savedTeacherId = teacher?.id ?? res.data[0].id;
    if (!classesUnavailable) {
      try {
        const classChanges = classes.filter((item) => {
          const selected = linkedClassIds.includes(item.id);
          return selected ? item.teacher_id !== savedTeacherId : item.teacher_id === savedTeacherId;
        });
        const assignments = await Promise.all(classChanges.map((item) => supabase.rpc('owner_assign_class_teacher', {
          p_class_id: item.id,
          p_teacher_id: linkedClassIds.includes(item.id) ? savedTeacherId : null,
        })));
        if (assignments.some(({ error: assignmentError }) => assignmentError)) throw new Error('class_assignment_failed');
      } catch {
        setError(t('teachers.classLinkError'));
        setSaving(false);
        return;
      }
    }
    onSaved();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 sticky top-0 bg-white z-10">
          <h2 className="text-lg font-bold text-stone-900">
            {teacher ? t('teachers.editTitle') : t('teachers.addTitle')}
          </h2>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-600 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSave('pending');
          }}
          className="p-6 space-y-4"
        >
          <div>
            <label className={labelCls}>{t('teachers.name')}</label>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required className={inputCls} />
          </div>

          <div>
            <label className={labelCls}>{t('teachers.photo')} <span className="font-normal text-stone-400">({t('teachers.optional')})</span></label>
            <ImageUploadField
              value={form.photo_url}
              onChange={(url) => setForm((current) => ({ ...current, photo_url: url }))}
              onUploadingChange={setUploadingPhoto}
            />
          </div>

          <fieldset>
            <legend className={labelCls}>{lang === 'el' ? '\u0395\u03b9\u03ba\u03bf\u03bd\u03af\u03b4\u03b9\u03bf \u03b1\u03bd \u03b4\u03b5\u03bd \u03c5\u03c0\u03ac\u03c1\u03c7\u03b5\u03b9 \u03c6\u03c9\u03c4\u03bf\u03b3\u03c1\u03b1\u03c6\u03af\u03b1' : 'Avatar if no photo is added'} <span className="font-normal text-stone-400">({t('teachers.optional')})</span></legend>
            <div className="flex flex-wrap gap-2">
              {([
                ['male', lang === 'el' ? '\u0391\u03bd\u03b4\u03c1\u03b9\u03ba\u03cc' : 'Masculine', 'bg-sky-100 text-sky-700'],
                ['female', lang === 'el' ? '\u0393\u03c5\u03bd\u03b1\u03b9\u03ba\u03b5\u03af\u03bf' : 'Feminine', 'bg-pink-100 text-pink-700'],
                ['other', lang === 'el' ? '\u0386\u03bb\u03bb\u03bf' : 'Other', 'bg-teal-100 text-teal-700'],
              ] as const).map(([style, label, iconStyle]) => {
                const selected = form.avatar_style === style;
                return (
                  <button
                    key={style}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setForm((current) => ({ ...current, avatar_style: style }))}
                    className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-sm font-medium transition-colors ${selected ? 'border-teal-500 bg-teal-50 text-teal-900 ring-2 ring-teal-100' : 'border-stone-200 bg-white text-stone-600 hover:border-teal-300'}`}
                  >
                    <span className={`inline-flex h-7 w-7 items-center justify-center rounded-full ${iconStyle}`}><UserRound className="h-4 w-4" aria-hidden="true" /></span>
                    {label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className={labelCls}>{t('teachers.linkedClasses')} <span className="font-normal text-stone-400">({t('teachers.optional')})</span></legend>
            {classesUnavailable ? (
              <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{t('teachers.classesLoadError')}</p>
            ) : classes.length === 0 ? (
              <p className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-sm text-stone-500">{t('teachers.noClasses')}</p>
            ) : (
              <div className="max-h-48 space-y-2 overflow-y-auto rounded-xl border border-stone-200 bg-stone-50 p-3">
                {classes.map((item) => {
                  const checked = linkedClassIds.includes(item.id);
                  const assignedToOther = item.teacher_id && item.teacher_id !== teacher?.id;
                  return (
                    <label key={item.id} className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-sm transition-colors ${checked ? 'border-teal-300 bg-teal-50 text-teal-900' : 'border-stone-200 bg-white text-stone-700 hover:border-teal-300'}`}>
                      <input type="checkbox" checked={checked} onChange={() => setLinkedClassIds((current) => toggle(current, item.id))} className="mt-0.5 accent-teal-700" />
                      <span className="min-w-0">
                        <span className="block font-medium">{item.title}</span>
                        {item.weekly_schedule && <span className="mt-0.5 block text-xs text-stone-500">{item.weekly_schedule}</span>}
                        {assignedToOther && <span className="mt-0.5 block text-xs text-amber-700">{t('teachers.reassignClass')}</span>}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </fieldset>

          <div>
            <label className={labelCls}>{t('teachers.qualifications')}</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {QUALIFICATIONS.filter((q) => q !== 'arts' || qualifications.includes('arts')).map((q) => {
                const checked = qualifications.includes(q);
                return (
                  <label
                    key={q}
                    className={`flex items-center gap-2.5 cursor-pointer select-none px-3 py-2.5 rounded-xl border text-sm font-medium transition-colors ${
                      checked
                        ? 'bg-teal-50 border-teal-300 text-teal-800'
                        : 'bg-stone-50 border-stone-200 text-stone-700 hover:border-teal-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => setQualifications(toggle(qualifications, q))}
                      className="sr-only"
                    />
                    <span
                      className={`w-4 h-4 flex-shrink-0 rounded border flex items-center justify-center ${
                        checked ? 'bg-teal-600 border-teal-600 text-white' : 'bg-white border-stone-300'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3" />}
                    </span>
                    {t(`qual.${q}`)}
                  </label>
                );
              })}
              <label
                className={`flex items-center gap-2.5 cursor-pointer select-none px-3 py-2.5 rounded-xl border text-sm font-medium transition-colors ${
                  otherQualificationEnabled
                    ? 'bg-teal-50 border-teal-300 text-teal-800'
                    : 'bg-stone-50 border-stone-200 text-stone-700 hover:border-teal-300'
                }`}
              >
                <input
                  type="checkbox"
                  checked={otherQualificationEnabled}
                  onChange={(event) => setOtherQualificationEnabled(event.target.checked)}
                  className="sr-only"
                />
                <span className={`w-4 h-4 flex-shrink-0 rounded border flex items-center justify-center ${otherQualificationEnabled ? 'bg-teal-600 border-teal-600 text-white' : 'bg-white border-stone-300'}`}>
                  {otherQualificationEnabled && <Check className="w-3 h-3" />}
                </span>
                {t('teachers.other')}
              </label>
            </div>
            {otherQualificationEnabled && (
              <input
                value={otherQualification}
                onChange={(event) => setOtherQualification(event.target.value)}
                maxLength={120}
                placeholder={t('teachers.otherQualificationPh')}
                className={`${inputCls} mt-2`}
              />
            )}
            {qualifications.includes('martial_arts') && (
              <div className="mt-3">
                <label className={labelCls} htmlFor="teacher-martial-arts-rank">
                  {lang === 'el' ? '\u0396\u03ce\u03bd\u03b7 / \u03b2\u03b1\u03b8\u03bc\u03cc\u03c2 \u03c0\u03bf\u03bb\u03b5\u03bc\u03b9\u03ba\u03ce\u03bd \u03c4\u03b5\u03c7\u03bd\u03ce\u03bd' : 'Martial arts belt / rank'} <span className="font-normal text-stone-400">({t('teachers.optional')})</span>
                </label>
                <input
                  id="teacher-martial-arts-rank"
                  value={form.martial_arts_rank}
                  onChange={(event) => setForm((current) => ({ ...current, martial_arts_rank: event.target.value }))}
                  maxLength={120}
                  placeholder={lang === 'el' ? '\u03c0.\u03c7. \u039a\u03b1\u03c1\u03ac\u03c4\u03b5 \u2014 \u03bc\u03b1\u03cd\u03c1\u03b7 \u03b6\u03ce\u03bd\u03b7, 1\u03bf Dan' : 'e.g. Karate — black belt, 1st Dan'}
                  className={inputCls}
                />
                <p className="mt-1 text-xs text-stone-500">
                  {lang === 'el' ? '\u039f\u03b9 \u03b2\u03b1\u03b8\u03bc\u03bf\u03af \u03b4\u03b9\u03b1\u03c6\u03ad\u03c1\u03bf\u03c5\u03bd \u03b1\u03bd\u03ac \u03ac\u03b8\u03bb\u03b7\u03bc\u03b1. \u0393\u03c1\u03ac\u03c8\u03b5 \u03c4\u03bf\u03bd \u03b2\u03b1\u03b8\u03bc\u03cc \u03cc\u03c0\u03c9\u03c2 \u03b1\u03c0\u03bf\u03bd\u03ad\u03bc\u03b5\u03c4\u03b1\u03b9.' : 'Ranking systems vary by martial art. Enter the rank as it is awarded in your discipline.'}
                </p>
              </div>
            )}
          </div>

          <div>
            <label className={labelCls}>{t('teachers.ageGroups')} <span className="font-normal text-stone-400">({t('teachers.optional')})</span></label>
            <div className="flex flex-wrap gap-2">
              {AGE_GROUPS.map((g) => {
                const checked = ageGroups.includes(g.key);
                return (
                  <label
                    key={g.key}
                    className={`inline-flex items-center gap-2 cursor-pointer select-none px-3.5 py-2 rounded-full border text-sm font-medium transition-colors ${
                      checked
                        ? 'bg-teal-600 border-teal-600 text-white shadow-sm'
                        : 'bg-white border-stone-200 text-stone-600 hover:border-teal-300 hover:text-teal-600'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => setAgeGroups(toggle(ageGroups, g.key))}
                      className="sr-only"
                    />
                    {t(`filter.age.${g.key}`)}
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label className={labelCls}>{t('teachers.experienceYearsLabel')}</label>
            <input type="number" min={0} max={80} value={form.experience_years} onChange={(e) => setForm({ ...form, experience_years: e.target.value })} className={inputCls} />
          </div>

          <div>
            <label className={labelCls}>{t('teachers.experience')} <span className="font-normal text-stone-400">({t('teachers.optional')})</span></label>
            <textarea value={form.experience} onChange={(e) => setForm({ ...form, experience: e.target.value.slice(0, 500) })} rows={3} maxLength={500} placeholder={t('teachers.experiencePh')} className={`${inputCls} resize-y`} />
            <p className="mt-1 text-xs text-stone-400">{form.experience.length}/500</p>
          </div>

          {isPublished && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">{t('teachers.republishNote')}</p>
          )}

          {error && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="submit"
              disabled={saving || uploadingPhoto}
              className="flex-1 py-3 rounded-xl bg-teal-600 text-white font-semibold text-sm hover:bg-teal-700 active:scale-[0.98] transition-all shadow-sm disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {t('teachers.submitReview')}
            </button>
            <button
              type="button"
              disabled={saving || uploadingPhoto}
              onClick={() => handleSave('draft')}
              className="px-5 py-3 rounded-xl border border-stone-200 text-stone-700 font-semibold text-sm hover:bg-stone-50 transition-colors disabled:opacity-60"
            >
              {t('teachers.saveDraft')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
