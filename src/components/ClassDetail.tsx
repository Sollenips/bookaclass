import { formatScheduleAges, scheduleAgeDetails } from '@/lib/listingForm';
import type { ReactNode } from 'react';
import { MonthlyPackagePrices } from '@/components/MonthlyPackagePrices';
import { monthlyPackageSummary } from '@/lib/monthlyPackages';
import { localizeLessonCost } from '@/lib/listingForm';
import { formatWeeklyScheduleLines } from '@/lib/scheduleDisplay';
import { ArrowLeft, MapPin, Clock, Users, Euro, Calendar, User, Accessibility, ExternalLink } from 'lucide-react';
import type { ClassItem } from '@/lib/supabase';
import { CATEGORY_COLORS, CATEGORY_CB_BADGES } from '@/lib/constants';
import { useI18n } from '@/lib/i18nContext';
import { TeamSection } from '@/components/TeamSection';
import { isClassFull, isUnlimitedCapacity } from '@/lib/availability';
import { getClassSpecificDescription } from '@/lib/descriptions';
import { SchoolReviews } from '@/components/SchoolReviews';
import { type SchoolReview } from '@/lib/schoolReviews';
import { SchoolLocationMap } from '@/components/DeferredMaps';

type Props = {
  preview?: boolean;
  cls: ClassItem;
  favorite?: ReactNode;
  schoolCover?: string;
  onBack: () => void;
  onTrial: (cls: ClassItem) => void;
  onEnroll: (cls: ClassItem) => void;
  onWaitlist: (cls: ClassItem) => void;
  reviews: SchoolReview[];
  reviewsFailed: boolean;
  reviewAdmin: boolean;
  onModerateReview?: (id: string, hidden: boolean) => Promise<boolean>;
};

export function ClassDetail({ cls, favorite, schoolCover, onBack, onTrial, onEnroll, onWaitlist, reviews, reviewsFailed, reviewAdmin, onModerateReview, preview = false }: Props) {
  const { t, tCat, tArea, lang } = useI18n();
  const store = cls.store;
  const classDescription = getClassSpecificDescription(cls.description, store?.description);
  const cover = cls.image_url || schoolCover;
  const categoryColor = CATEGORY_COLORS[cls.category] ?? 'bg-stone-100 text-stone-700';
  const savedAges = cls.schedule_ages ?? '';
  const ageLabel = scheduleAgeDetails(savedAges).withCompanion ? formatScheduleAges(savedAges, t('sched.withCompanion')) : cls.age_max
    ? `${cls.age_min}–${cls.age_max} ${t('detail.years')}`
    : `${cls.age_min}${t('detail.yearsPlus')}`;

  const schedule = formatWeeklyScheduleLines(cls.weekly_schedule, t)
    .map((line, index) => <span className="block" key={index}>{line}</span>);
  const photos = [store?.photo_url_1, store?.photo_url_2, store?.photo_url_3, store?.photo_url_4].filter(Boolean) as string[];
  const galleryImages = [...new Set([cover, ...photos].filter((url): url is string => Boolean(url)))];
  const schoolHasMapPoint = store?.latitude != null && store?.longitude != null;
  const mapsQuery = schoolHasMapPoint
    ? `${store.latitude},${store.longitude}`
    : [store?.address, store?.area, 'Athens'].filter(Boolean).join(', ');
  const mapsUrl = mapsQuery
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`
    : null;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <button
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-500 hover:text-teal-600 transition-colors mb-4"
      >
        <ArrowLeft className="w-4 h-4" /> {t('detail.back')}
      </button>

      {/* Class cover and studio photos in one horizontal gallery */}
      <div className="relative mb-6 overflow-hidden rounded-2xl bg-stone-100 p-2 sm:p-3">
        {favorite}
        {galleryImages.length > 0 ? (
          <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1 sm:gap-3">
            {galleryImages.map((url, index) => {
              const isClassCover = url === cover;
              return (
                <div
                  key={url}
                  className={`h-36 w-[min(74vw,18rem)] shrink-0 snap-start overflow-hidden rounded-xl bg-white sm:h-44 sm:w-[calc((100%-1.5rem)/3)] lg:h-52 lg:min-w-0 lg:flex-1 ${isClassCover ? 'lg:flex-[1.25]' : ''}`}
                >
                  <img
                    src={url}
                    alt={isClassCover ? cls.title : `${store?.name ?? ''} ${index + 1}`.trim()}
                    className={`block h-full w-full ${isClassCover ? 'object-contain' : 'object-cover'}`}
                  />
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex h-36 w-full items-center justify-center text-stone-300 sm:h-44 lg:h-52">
            <Calendar className="h-12 w-12" />
          </div>
        )}
        <span
          className={`absolute left-5 top-5 z-10 px-3 py-1.5 rounded-full text-sm font-semibold ${categoryColor} ${CATEGORY_CB_BADGES[cls.category] ?? ''}`}
        >
          {tCat(cls.category)}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main info */}
        <div className="lg:col-span-2">
          <p className="text-sm text-stone-500 font-medium mb-1">{store?.name}</p>
          <h1 className="text-3xl font-bold text-stone-900 mb-4">{cls.title}</h1>

          {classDescription && (
            <section className="mb-6">
              <h2 className="mb-2 text-lg font-bold text-stone-900">{t('detail.aboutClass')}</h2>
              <p className="text-stone-600 leading-relaxed">{classDescription}</p>
            </section>
          )}

          {/* Key info grid */}
          <div className="grid grid-cols-2 gap-4 mb-8">
            <InfoCard icon={User} label={t('detail.instructor')} value={cls.instructor} />
            <InfoCard icon={Users} label={t('detail.ageRange')} value={ageLabel} />
            {cls.group_max_size != null && <InfoCard icon={Users} label="Group" value={lang === 'el' ? `Έως ${cls.group_max_size} άτομα` : `Up to ${cls.group_max_size} people`} />}
            <InfoCard icon={Clock} label={t('detail.duration')} value={`${cls.duration_minutes} ${t('detail.minutes')}`} />
            <InfoCard icon={Users} label={t('detail.classSize')} value={isClassFull(cls) ? t('waitlist.full') : isUnlimitedCapacity(cls.capacity) ? t('sched.unlimited') : `${t('detail.upTo')} ${cls.capacity}`} />
            <InfoCard icon={Calendar} label={t('detail.schedule')} value={schedule} />
            <InfoCard icon={Euro} label={t('detail.price')} value={monthlyPackageSummary(cls.monthly_packages, lang, t) ?? localizeLessonCost(cls.schedule_cost || String(cls.price_eur), t)} />
          </div>

          <MonthlyPackagePrices packages={cls.monthly_packages} />

          <TeamSection storeId={cls.store_id} teacherId={cls.teacher_id ?? null} />
          <SchoolReviews reviews={reviews} failed={reviewsFailed} admin={reviewAdmin}
            onModerate={onModerateReview} heading={t('reviews.classTitle')} />

          {/* Studio details: manager, accessibility, rates, schedule */}
          <div className="bg-[#f7fcf9] rounded-2xl border border-teal-100 p-5">
            <h3 className="text-lg font-bold text-stone-900 mb-4">{t('detail.studioDetails')}</h3>
            <div className="space-y-3">
              {store?.address && (
                <DetailRow icon={MapPin} label={t('detail.schoolAddress')} value={store.address} />
              )}
              {store?.school_manager && (
                <DetailRow icon={User} label={t('detail.schoolManager')} value={store.school_manager} />
              )}
              <DetailRow
                icon={Accessibility}
                label={t('detail.disabilityAccess')}
                value={store?.disability_access ? t('detail.accessible') : t('detail.notAccessible')}
                valueColor={store?.disability_access ? 'text-emerald-600' : 'text-stone-500'}
              />
              {store?.accessibility_info && (
                <DetailRow icon={MapPin} label={t('detail.accessibility')} value={store.accessibility_info} />
              )}
              {store?.rate_info && (
                <DetailRow icon={Euro} label={t('detail.rates')} value={store.rate_info} />
              )}
            </div>
          </div>
        </div>

        {/* Booking sidebar */}
        <div className="self-start space-y-4 lg:col-span-1 lg:sticky lg:top-24">
          <div className="bg-[#f7fcf9] rounded-2xl border border-teal-100 shadow-sm p-6">
            <div className="mb-4">
              <div className="flex items-baseline gap-1 mb-1">
                <span className="text-3xl font-bold text-stone-900">
                  {monthlyPackageSummary(cls.monthly_packages, lang, t) ?? localizeLessonCost(cls.schedule_cost || String(cls.price_eur), t)}
                </span>
              </div>
              <p className="text-sm text-stone-500 mt-2">{schedule}</p>
            </div>

            <div className="space-y-2 mb-4 text-sm text-stone-600">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-stone-400" /> {tArea(store?.area ?? '')}
              </div>
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-stone-400" /> {ageLabel}
              </div>
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-stone-400" /> {cls.instructor}
              </div>
              {store?.disability_access && (
                <div className="flex items-center gap-2 text-emerald-600">
                  <Accessibility className="w-4 h-4" /> {t('detail.accessible')}
                </div>
              )}
            </div>

            {preview ? <p className="rounded-lg bg-teal-50 p-3 text-sm text-teal-800">
              {lang === 'el' ? 'Οι κρατήσεις είναι ανενεργές στην προεπισκόπηση.' : 'Bookings are disabled in preview.'}
            </p> : <div className="space-y-2.5">
              {isClassFull(cls) ? (
                <button
                  onClick={() => onWaitlist(cls)}
                  className="w-full py-3.5 rounded-xl bg-amber-500 text-white font-semibold text-base hover:bg-amber-600 active:scale-[0.98] transition-all shadow-sm"
                >
                  {t('waitlist.btn')}
                </button>
              ) : (
                <>
                  {cls.store?.offers_free_trial !== false && (
                    <button
                      onClick={() => onTrial(cls)}
                      className="w-full py-3.5 rounded-xl bg-teal-600 text-white font-semibold text-base hover:bg-teal-700 active:scale-[0.98] transition-all shadow-sm"
                    >
                      {t('req.trialBtn')}
                    </button>
                  )}
                  <button
                    onClick={() => onEnroll(cls)}
                    className="w-full py-3.5 rounded-xl border-2 border-teal-600 text-teal-700 font-semibold text-base hover:bg-teal-50 active:scale-[0.98] transition-all"
                  >
                    {t('req.enrollBtn')}
                  </button>
                </>
              )}
            </div>}
            <p className="text-xs text-stone-400 text-center mt-3">
              {t('detail.noPayment')}
            </p>
          </div>
          {store && (schoolHasMapPoint || store.address) && (
            <section className="rounded-2xl border border-teal-100 bg-[#f7fcf9] p-4 shadow-sm">
              {schoolHasMapPoint ? (
                <SchoolLocationMap school={store} />
              ) : (
                <>
                  <h2 className="mb-2 text-sm font-semibold text-stone-800">{t('map.schoolLocation')}</h2>
                  <p className="mb-3 text-sm text-stone-500">{t('map.schoolLocationPending')}</p>
                </>
              )}
              {mapsUrl && (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-teal-200 bg-white px-3 py-2 text-sm font-semibold text-teal-800 transition-colors hover:bg-teal-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                >
                  {t('map.openInMaps')} <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function InfoCard({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="bg-white/75 rounded-xl p-3.5 border border-teal-100">
      <div className="flex items-center gap-1.5 text-stone-400 text-xs font-medium tracking-wide mb-1">
        <Icon className="w-3.5 h-3.5" />
        {uppercaseLabelWithoutGreekTonos(label)}
      </div>
      <p className="text-sm font-semibold text-stone-800">{value}</p>
    </div>
  );
}

function DetailRow({
  icon: Icon,
  label,
  value,
  valueColor,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  valueColor?: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="w-4 h-4 text-stone-400 mt-0.5 flex-shrink-0" />
      <div className="flex-1">
        <p className="text-xs text-stone-400 font-medium tracking-wide">{uppercaseLabelWithoutGreekTonos(label)}</p>
        <p className={`text-sm font-medium whitespace-pre-line ${valueColor ?? 'text-stone-800'}`}>{value}</p>
      </div>
    </div>
  );
}

function uppercaseLabelWithoutGreekTonos(value: string) {
  return value
    .normalize('NFD')
    .replace(/(\p{Script=Greek})\u0301/gu, '$1')
    .toLocaleUpperCase('el-GR')
    .normalize('NFC');
}
