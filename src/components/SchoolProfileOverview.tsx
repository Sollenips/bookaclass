import type { ReactNode } from 'react';
import { ChevronDown, Info, MapPin } from 'lucide-react';
import { SchoolLocationMap } from '@/components/DeferredMaps';
import { useI18n } from '@/lib/i18nContext';
import type { Store } from '@/lib/supabase';
import { schoolCategories } from '@/lib/schoolCategories';

export function SchoolProfileOverview({ school, location, photos, description, action }: {
  school: Store;
  location?: Store;
  photos: string[];
  description?: string | null;
  action?: ReactNode;
}) {
  const { t, tArea, tCat } = useI18n();
  return <>
    <section className="mb-8 grid gap-5 rounded-2xl border border-teal-100 bg-[#f7fcf9] p-5 sm:grid-cols-2">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-stone-900">{school.name}</h2>
          {action}
        </div>
        <p className="mt-2 flex items-start gap-1.5 text-sm text-stone-600">
          <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          {[tArea(school.area), school.address].filter(Boolean).join(' · ')}
        </p>
        <p className="mt-2 text-sm text-teal-800">{schoolCategories(school.category, school.categories).map((category) => tCat(category)).join(' · ')}</p>
        <details key={school.id} className="group mt-4">
          <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-xl border border-teal-200 px-3 py-2 text-sm font-semibold text-teal-700 hover:bg-teal-50 focus-visible:outline-teal-600 [&::-webkit-details-marker]:hidden">
            <Info aria-hidden="true" className="h-4 w-4" />
            {t('browse.schoolInfo')}
            <ChevronDown aria-hidden="true" className="h-4 w-4 group-open:rotate-180" />
          </summary>
          <p className="mt-3 whitespace-pre-line break-words text-sm leading-relaxed text-stone-600">
            {description || t('browse.noSchoolDescription')}
          </p>
        </details>
      </div>
      {location ? <SchoolLocationMap school={location} /> : (
        <p className="self-center text-sm text-stone-500">{t('map.schoolLocationPending')}</p>
      )}
    </section>
    {photos.length > 0 && <section aria-label={t('detail.studioPhotos')} className="mb-8">
      <h2 className="mb-3 text-sm font-semibold text-stone-700">{t('detail.studioPhotos')}</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {photos.map((url) => <img key={url} src={url} alt={school.name} loading="lazy"
          className="h-44 w-full rounded-2xl border border-stone-200 object-cover" />)}
      </div>
    </section>}
  </>;
}
