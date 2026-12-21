import { categoryOptionLabel, LESSON_CATEGORIES } from '@/lib/constants';
import { useI18n } from '@/lib/i18nContext';

export function LessonCategorySelect({ value, schoolCategory, onChange, className }: {
  value?: string;
  schoolCategory?: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <select aria-label={t('sched.category')} value={value || schoolCategory || ''} onChange={(event) => onChange(event.target.value)} className={className}>
      {!schoolCategory && <option value="">{t('sched.schoolCategory')}</option>}
      {LESSON_CATEGORIES.map((category) => <option key={category} value={category}>{category === 'Secondary Education' ? '✏️ ' : ''}{categoryOptionLabel(category, t(`cat.${category}`))}</option>)}
      {value && !LESSON_CATEGORIES.some((category) => category === value) && <option value={value}>{value}</option>}
      {schoolCategory && !LESSON_CATEGORIES.some((category) => category === schoolCategory) && value !== schoolCategory &&
        <option value={schoolCategory}>{schoolCategory}</option>}
    </select>
  );
}
