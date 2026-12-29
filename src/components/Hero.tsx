import { useEffect, useRef } from 'react';
import { CalendarCheck, MapPin, Search, Sparkles, UsersRound, X } from 'lucide-react';
import { useI18n } from '@/lib/i18nContext';
import { INTEREST_OPTIONS } from '@/lib/constants';
import { filterAreaOptions } from '@/lib/areas';
import './HeroCollage.css';
import { BookaclassShareButton } from '@/components/BookaclassShareButton';
import { FilterSelect } from '@/components/FilterSelect';
import './HolidayTree.css';

type Props = {
  schoolAreas: string[];
  onSearch: (value: string) => void;
  onSearchSubmit: () => void;
  searchValue: string;
  filterArea: string;
  setFilterArea: (v: string) => void;
  filterCategory: string;
  setFilterCategory: (v: string) => void;
  filterAge: string;
  setFilterAge: (v: string) => void;
  todayOnly: boolean;
  onToggleToday: () => void;
  activeFilterCount: number;
  onClear: () => void;
};

export function Hero({
  schoolAreas,
  onSearch,
  onSearchSubmit,
  searchValue,
  filterArea,
  setFilterArea,
  filterCategory,
  setFilterCategory,
  filterAge,
  setFilterAge,
  todayOnly,
  onToggleToday,
  activeFilterCount,
  onClear,
}: Props) {
  const { t, tArea, tCat } = useI18n();
  const collage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const clips = collage.current?.querySelectorAll<HTMLVideoElement>('video');
    if (!clips) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const visible = new Set<HTMLVideoElement>();
    const timers = new Set<number>();
    let ready = false;
    let idle: number | undefined;
    const updatePlayback = () => {
      timers.forEach(timer => window.clearTimeout(timer));
      timers.clear();
      clips.forEach((clip, index) => {
        if (!ready || preference.matches || !visible.has(clip) || !clip.getClientRects().length) {
          clip.pause();
          return;
        }
        const timer = window.setTimeout(() => {
          timers.delete(timer);
          if (preference.matches || !visible.has(clip)) return;
          if (!clip.src && clip.dataset.src) clip.src = clip.dataset.src;
          void clip.play().catch(() => undefined);
        }, index * 120);
        timers.add(timer);
      });
    };
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(({ target, isIntersecting }) => {
        const clip = target as HTMLVideoElement;
        if (isIntersecting) visible.add(clip);
        else visible.delete(clip);
      });
      updatePlayback();
    });
    clips.forEach(clip => observer.observe(clip));
    const afterLoad = () => {
      const start = () => { ready = true; updatePlayback(); };
      if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(start, { timeout: 2000 });
      else idle = window.setTimeout(start, 300);
    };
    if (document.readyState === 'complete') afterLoad();
    else window.addEventListener('load', afterLoad, { once: true });
    preference.addEventListener('change', updatePlayback);
    return () => {
      window.removeEventListener('load', afterLoad);
      if (idle !== undefined) {
        if (typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idle);
        else window.clearTimeout(idle);
      }
      timers.forEach(timer => window.clearTimeout(timer));
      observer.disconnect();
      preference.removeEventListener('change', updatePlayback);
      clips.forEach(clip => clip.pause());
    };
  }, []);
  const AGE_OPTIONS = [
    { value: 'all', label: t('filter.allAges') },
    { value: '4', label: t('filter.age.4-6') },
    { value: '7', label: t('filter.age.7-9') },
    { value: '10', label: t('filter.age.10-12') },
    { value: '13', label: t('filter.age.13-17') },
    { value: '18', label: t('filter.age.18plus') },
  ];

  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-teal-700 via-teal-600 to-emerald-500">
      {/* Decorative blobs */}
      <div className="absolute top-0 right-0 w-96 h-96 bg-white/10 rounded-full blur-3xl -translate-y-1/3 translate-x-1/3" />
      <div className="absolute bottom-0 left-0 w-80 h-80 bg-amber-300/20 rounded-full blur-3xl translate-y-1/3" />

      <div className="relative max-w-[90rem] mx-auto grid items-center gap-6 sm:gap-10 px-4 sm:px-6 lg:grid-cols-[1.08fr_1fr] lg:gap-8 lg:px-8 pb-6 pt-4 sm:pb-20 sm:pt-24 lg:pt-28">
        <div className="flex min-w-0 max-w-2xl flex-col">
          <div className="order-3 mt-3 flex w-fit items-center gap-3 sm:order-none sm:mb-3 sm:mt-5">
            <span className="holiday-tree" aria-hidden="true">
              <span className="holiday-tree__star">★</span>
              <span className="holiday-tree__light" />
              <span className="holiday-tree__light" />
              <span className="holiday-tree__light" />
              <span className="holiday-tree__light" />
              <span className="holiday-tree__light" />
            </span>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-sm font-medium text-white backdrop-blur-sm">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {t('hero.badge')}
            </div>
          </div>

          <h1 className="text-[clamp(1.65rem,6.8vw,2.5rem)] sm:text-5xl xl:text-6xl font-extrabold text-white leading-[1.1] tracking-tight mb-3 sm:mb-4">
            {t('hero.title1')}
            <span className="block text-teal-100">{t('hero.title2')}</span>
          </h1>

          <p className="order-4 mt-2 max-w-xl text-sm leading-relaxed text-teal-50/90 sm:order-none sm:mb-7 sm:mt-0 sm:text-lg">
            {t('hero.desc')}
          </p>

          {/* Parent search */}
          <div id="class-search" tabIndex={-1} className="relative max-w-xl scroll-mt-24 rounded-3xl border border-emerald-100 bg-gradient-to-br from-[#edf9f3] to-[#daefe7] p-3 shadow-xl shadow-teal-900/20 sm:p-4">
            <span aria-hidden="true" className="pointer-events-none absolute -top-[30px] right-9 z-10 hidden h-[52px] w-[52px] select-none lg:block">
              <span className="absolute inset-x-0 top-0 text-center text-[30px] leading-none">&#x1F385;</span>
              <span className="absolute left-1 top-[27px] h-2.5 w-3 rotate-12 rounded-full border border-red-100 bg-red-600" />
              <span className="absolute right-1 top-[27px] h-2.5 w-3 -rotate-12 rounded-full border border-red-100 bg-red-600" />
            </span>
            <form className="flex items-stretch gap-2" onSubmit={(event) => {
              event.preventDefault();
              onSearchSubmit();
            }}>
              <div className="relative min-w-0 flex-1">
                <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-400" aria-hidden="true" />
                <input
                  type="search"
                  value={searchValue}
                  onChange={(event) => onSearch(event.target.value)}
                  aria-label={t('hero.searchAction')}
                  placeholder={t('hero.searchPlaceholder')}
                  className="w-full rounded-2xl border border-teal-200 bg-white py-3.5 pl-10 pr-2 text-base text-stone-800 outline-none placeholder:text-stone-500 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 sm:pr-4"
                />
              </div>
              <button type="submit" className="shrink-0 rounded-xl border border-teal-200 bg-teal-700 px-3 text-sm font-semibold text-white hover:bg-teal-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 sm:px-4">
                {t('hero.searchAction')}
              </button>
            </form>

            <div className="grid grid-cols-2 gap-2 mt-3 sm:gap-3 sm:grid-cols-3">
              <FilterSelect label={t('hero.age')} value={filterAge} options={AGE_OPTIONS}
                onChange={setFilterAge} icon={UsersRound} />
              <FilterSelect label={t('hero.location')} value={filterArea} onChange={setFilterArea} icon={MapPin}
                options={[{ value: 'all', label: t('filter.allAreas') }, ...filterAreaOptions(schoolAreas).map(({ value, key }) => ({
                  value, label: key ? t(`lf.${key}`) : tArea(value),
                }))]} />
              <div className="col-span-2 min-w-0 sm:col-span-1">
                <FilterSelect label={t('hero.interest')} value={filterCategory} onChange={setFilterCategory} category
                  options={[{ value: 'all', label: t('filter.allCategories') }, ...INTEREST_OPTIONS.map((cat) => ({
                    value: cat, label: tCat(cat),
                  }))]} />
              </div>
            </div>

            <button type="button" aria-pressed={todayOnly} onClick={onToggleToday}
              className="mt-3 inline-flex items-center gap-2 rounded-full border border-teal-200 bg-white px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50 aria-pressed:border-teal-700 aria-pressed:bg-teal-100">
              <CalendarCheck className="h-4 w-4" aria-hidden="true" />
              {t('filter.today')}
            </button>
            {activeFilterCount > 0 && (
              <div className="flex items-center justify-between mt-3 px-1">
                <span className="text-xs font-semibold text-teal-700">
                  {activeFilterCount} {t('filter.active')}
                </span>
                <button
                  onClick={onClear}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-stone-500 hover:text-rose-600 transition-colors"
                >
                  <X className="w-3.5 h-3.5" /> {t('filter.clear')}
                </button>
              </div>
            )}
          </div>


          <div className="mt-3 max-w-xl text-left text-white">
            <BookaclassShareButton />
          </div>
        </div>
        <div className="w-full min-w-0 max-w-2xl justify-self-center">
          <div ref={collage} className="hero-collage" aria-hidden="true">
            {['dance', 'painting', 'swimming', 'boxing', 'guitar', 'yoga', 'robotics', 'languages', 'theater'].map((activity) => {
              const mediaPath = `${import.meta.env.BASE_URL}hero/${activity}`;
              return (
                <div key={activity} className={`hero-collage__frame hero-collage__tile--${activity}`}>
                  <img className="hero-collage__tile" src={mediaPath + '.jpg'} alt="" decoding="async"
                    loading={['dance', 'painting', 'guitar'].includes(activity) ? 'eager' : 'lazy'}
                    fetchPriority={activity === 'dance' ? 'high' : 'low'} />
                  <video className="hero-collage__tile hero-collage__video" data-src={mediaPath + '.mp4'}
                    poster={mediaPath + '.jpg'} muted loop playsInline preload="none"
                    onError={event => { event.currentTarget.style.display = 'none'; }} />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Wave separator */}
      <div className="relative">
        <svg viewBox="0 0 1440 80" className="w-full h-12 sm:h-16 fill-stone-50" preserveAspectRatio="none">
          <path d="M0,32 C320,80 720,0 1080,32 C1260,48 1380,64 1440,48 L1440,80 L0,80 Z" />
        </svg>
      </div>
    </section>
  );
}
