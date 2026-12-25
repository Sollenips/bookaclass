import { useI18n } from '@/lib/i18nContext';
import { schoolCategories } from '@/lib/schoolCategories';
import { studioInputCls, studioLabelCls } from '@/lib/studioForm';

export function SchoolCategoryPicker({ category, categories, options, onChange }: {
  category: string;
  categories?: string[] | null;
  options: readonly string[];
  onChange: (categories: string[]) => void;
}) {
  const { t, tCat } = useI18n();
  const selected = schoolCategories(category, categories);
  const available = [...new Set([...options, ...selected])];
  return <fieldset className="space-y-2">
    <legend className={studioLabelCls}>{t('school.categories')}</legend>
    {[0, 1, 2].map((index) => <label key={index} className="block">
      <span className="sr-only">{t('school.categoryNumber', { count: index + 1 })}</span>
      <select className={studioInputCls} required={index === 0} value={selected[index] ?? ''}
        onChange={(event) => {
          const next = [...selected];
          next[index] = event.target.value;
          onChange(next.filter(Boolean).slice(0, 3));
        }}>
        <option value="">{t(index === 0 ? 'lf.selectCategory' : 'school.optionalCategory')}</option>
        {available.filter((item) => item === selected[index] || !selected.includes(item))
          .map((item) => <option key={item} value={item}>{tCat(item)}</option>)}
      </select>
    </label>)}
  </fieldset>;
}
