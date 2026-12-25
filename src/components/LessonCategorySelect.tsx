import { LESSON_CATEGORIES, MULTIPURPOSE_VENUE, currentCategory } from '@/lib/constants';
import { useI18n } from '@/lib/i18nContext';

export function LessonCategorySelect({ value, schoolCategory, onChange, className }: {
  value?: string;
  schoolCategory?: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const { t } = useI18n();
  const defaultCategory = schoolCategory === MULTIPURPOSE_VENUE ? undefined : schoolCategory ? currentCategory(schoolCategory) : undefined;
  const visibleValue = value === MULTIPURPOSE_VENUE ? '' : value === undefined ? undefined : currentCategory(value);
  return (
    <select aria-label={t('sched.category')} value={visibleValue ?? defaultCategory ?? ''} onChange={(event) => onChange(event.target.value)} className={className}>
      {(!defaultCategory || value === MULTIPURPOSE_VENUE) && <option value="">{t('sched.schoolCategory')}</option>}
      {LESSON_CATEGORIES.map((category) => <option key={category} value={category}>{t(`cat.${category}`)}</option>)}
      {visibleValue && !LESSON_CATEGORIES.some((category) => category === visibleValue) && <option value={visibleValue}>{visibleValue}</option>}
      {defaultCategory && !LESSON_CATEGORIES.some((category) => category === defaultCategory) && value !== defaultCategory &&
        <option value={defaultCategory}>{defaultCategory}</option>}
    </select>
  );
}
