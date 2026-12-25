import { categoryOptionLabel, LESSON_CATEGORIES, MULTIPURPOSE_VENUE } from '@/lib/constants';
import { useI18n } from '@/lib/i18nContext';

export function LessonCategorySelect({ value, schoolCategory, onChange, className }: {
  value?: string;
  schoolCategory?: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const { t } = useI18n();
  const defaultCategory = schoolCategory === MULTIPURPOSE_VENUE ? undefined : schoolCategory;
  return (
    <select aria-label={t('sched.category')} value={value || defaultCategory || ''} onChange={(event) => onChange(event.target.value)} className={className}>
      {!defaultCategory && <option value="">{t('sched.schoolCategory')}</option>}
      {LESSON_CATEGORIES.map((category) => <option key={category} value={category}>{category === 'Secondary Education' ? '✏️ ' : ''}{categoryOptionLabel(category, t(`cat.${category}`))}</option>)}
      {value && !LESSON_CATEGORIES.some((category) => category === value) && <option value={value}>{value}</option>}
      {defaultCategory && !LESSON_CATEGORIES.some((category) => category === defaultCategory) && value !== defaultCategory &&
        <option value={defaultCategory}>{defaultCategory}</option>}
    </select>
  );
}
