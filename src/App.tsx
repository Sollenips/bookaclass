import { matchesSchoolInterest, schoolCategories } from '@/lib/schoolCategories';
import { groupClassSchedules } from '@/lib/classCardGroups';
import { FavoriteButton } from '@/components/FavoriteButton';
import { useMemberFavorites, type FavoriteKind } from '@/lib/memberFavorites';
import { compactScheduleOptionDays, formatWeeklyScheduleLines, groupScheduleOptions, isScheduledOnWeekday, weekdayInAthens } from '@/lib/scheduleDisplay';
import { ClassReviewSummary, SchoolReviewForm, SchoolReviewRating, SchoolReviews } from '@/components/SchoolReviews';
import { useSchoolReviews } from '@/lib/schoolReviews';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type ComponentType, type SVGProps } from 'react';
import { Loader2, AlertCircle, ArrowLeft, LayoutList, Map as MapIcon, MapPin, X, Swords, Footprints, Music2, Palette, Languages, Dumbbell, Drama, BookOpen, Shapes, ArrowRight, Bot, Waves, Brain, GraduationCap, Pencil, Amphora, Hand, PenLine, Camera, BookOpenText, Clapperboard, CookingPot, Paintbrush, Landmark } from 'lucide-react';
import { Header } from '@/components/Header';
import { BoxingGloves, FootballBall, YogaPose, PilatesPose } from '@/components/SportIcons';
import { Hero } from '@/components/Hero';
import { ScheduleTable } from '@/components/ScheduleTable';
import { ScheduledClassCard } from '@/components/ScheduledClassCard';
import { groupSchools, schoolPhotos, combineSchoolSchedules, locatedSchool } from '@/lib/schoolGroups';
import { schoolIdFromSearch } from '@/lib/schoolBookingLinks';
import { LessonComparison } from '@/components/SchoolComparison';
import { MEMBER_PLANS, useMemberPlan } from '@/lib/memberPlans';
import { ClassCard } from '@/components/ClassCard';
import { MapView } from '@/components/DeferredMaps';
import type { AccountSection } from '@/components/StudentAccount';
import { DeferredHowItWorks } from '@/components/DeferredHowItWorks';
import { Footer } from '@/components/Footer';
import { CookieConsentProvider } from '@/components/CookieConsent';
import { ClassRecommendations } from '@/components/ClassRecommendations';
import { rememberInterest, resolveInterest } from '@/lib/classRecommendations';
import { useSiteMetrics } from '@/lib/siteMetrics';
import { AdminDashboard, StudioOwnerDashboard, PanelLoading } from '@/components/DeferredPanels';

const PartnerPortal = lazy(() => import('@/components/PartnerPortal').then((module) => ({ default: module.PartnerPortal })));
const SchoolPartnerAgreement = lazy(() => import('@/components/SchoolPartnerAgreement').then(m => ({ default: m.SchoolPartnerAgreement })));
const ClassDetail = lazy(() => import('@/components/ClassDetail').then(m => ({ default: m.ClassDetail })));
const RequestForm = lazy(() => import('@/components/RequestForm').then(m => ({ default: m.RequestForm })));
const RequestSuccess = lazy(() => import('@/components/RequestForm').then(m => ({ default: m.RequestSuccess })));
const WaitlistForm = lazy(() => import('@/components/WaitlistForm').then(m => ({ default: m.WaitlistForm })));
const SchoolProfileOverview = lazy(() => import('@/components/SchoolProfileOverview').then(m => ({ default: m.SchoolProfileOverview })));
const StudentAccount = lazy(() => import('@/components/StudentAccount').then(m => ({ default: m.StudentAccount })));
const StudioListingModal = lazy(() => import('@/components/StudioListingModal').then(m => ({ default: m.StudioListingModal })));
const AuthPage = lazy(() => import('@/components/AuthPage').then(m => ({ default: m.AuthPage })));
import { CATEGORY_COLORS } from '@/lib/constants';
import {
  CLASS_GROUPS,
  categoryForClass,
  classGroup,
  groupClassesByCategory,
  includesSearch,
  seminarTopicForClass,
  matchesAge,
  matchesClassCategory,
  normalizeSearch,
  type ClassGroup,
} from '@/lib/classSearch';
import { areasMatch } from '@/lib/areas';
import { AccessibilityProvider } from '@/lib/accessibility';
import { AuthProvider } from '@/lib/auth';
import { useAuth } from '@/lib/authContext';
import { I18nProvider } from '@/lib/i18n';
import { useI18n } from '@/lib/i18nContext';
import { signupReturn, supabase, STORE_DISPLAY_FIELDS, type ClassItem, type RequestKind, type Store } from '@/lib/supabase';

const detailBackground = 'bg-gradient-to-br from-[#eef9f4] via-[#e5f5ee] to-[#dcefe7]';

type BrowseMode = 'home' | 'classes' | 'schools' | 'categories';

type View = 'student-return' | 'student-auth' | 'student-account' | 'browse' | 'detail' | 'request' | 'waitlist' | 'success' | 'auth' | 'dashboard';

const lessonCategoryIcons: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
  Ceramics: Amphora, 'Sensory Play': Hand, 'Fine Arts': Paintbrush,
  Photography: Camera, Psychology: Brain, History: Landmark, Arts: Landmark,
  Fitness: Dumbbell, Cinema: Clapperboard, 'Creative Writing': PenLine, Storytime: BookOpenText, Cooking: CookingPot,
  Art: Palette, Theater: Drama, Languages, 'Secondary Education': Pencil,
  Robotics: Bot, 'Martial Arts': Swords, 'Kick Boxing': BoxingGloves, Boxing: BoxingGloves, Music: Music2,
  Dance: Footprints, Yoga: YogaPose, Pilates: PilatesPose, Swimming: Waves,
  Chess: Brain, Seminars: GraduationCap, Workshops: GraduationCap, Gym: Dumbbell, Sports: Dumbbell,
  'Cross Training': Dumbbell, Basketball: Dumbbell, Tennis: Dumbbell, Football: FootballBall,
};

const classGroupIcons: Record<ClassGroup, typeof Shapes> = {
  groupMartial: Swords,
  groupDance: Footprints,
  groupMusic: Music2,
  groupArt: Palette,
  groupPlay: Hand,
  groupLanguages: Languages,
  groupSports: Dumbbell,
  groupTheater: Drama,
  groupStudy: BookOpen,
  groupSecondary: Pencil,
  groupRobotics: Bot,
  groupOther: Shapes,
};
function AppContent() {
  const { t, tCat, tArea, lang } = useI18n();
  const { user, isAdmin, ownedStoreId, roleLoading, roleError, isMember, signOut, loading: authLoading } = useAuth();
  const memberId = isMember && typeof user?.user_metadata.full_name === 'string'
    && user.user_metadata.full_name.trim() ? user.id : undefined;
  const memberPlan = useMemberPlan(memberId);
  const comparisonLimit = MEMBER_PLANS[memberPlan].comparison;
  const memberFavorites = useMemberFavorites(isMember ? user?.id : undefined);
  const { reviews, setReviews, failed: reviewsFailed, loaded: reviewsLoaded, refreshReviews } = useSchoolReviews(isAdmin);
  const [reviewCode, setReviewCode] = useState(() => new URLSearchParams(location.hash.slice(1)).get('school-review'));
  const [reviewContext, setReviewContext] = useState<{ store_id: string; class_title: string } | null>();
  const reviewOpened = useRef(false);

  useEffect(() => {
    if (!reviewCode) return;
    let active = true;
    void supabase.rpc('booking_review_school', { p_code: reviewCode }).maybeSingle().then(({ data }) => {
      if (active) setReviewContext(data as { store_id: string; class_title: string } | null);
    });
    return () => { active = false; };
  }, [reviewCode]);

  function closeReview() {
    const url = new URL(location.href);
    url.hash = '';
    history.replaceState(null, '', url.href);
    setReviewCode(null);
  }

  const moderateReview = async (id: string, hidden: boolean) => {
    const { data, error } = await supabase.from('school_reviews').update({ hidden }).eq('id', id).select('id').maybeSingle();
    if (error || !data) return false;
    setReviews((previous) => previous.map((review) => review.id === id ? { ...review, hidden } : review));
    return true;
  };

  const [view, setView] = useState<View>(() => signupReturn.memberDestination || signupReturn.signupSession ? 'student-return' : 'browse');
  const [browseMode, setBrowseMode] = useState<BrowseMode>('home');
  const [scrollToResults, setScrollToResults] = useState<boolean | 'classes' | 'how-it-works' | 'category-results' | 'class-search'>(false);

  useEffect(() => {
    if (view !== 'browse' || !scrollToResults) return;
    document.getElementById(scrollToResults === true ? browseMode : scrollToResults)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setScrollToResults(false);
  }, [view, browseMode, scrollToResults]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [schools, setSchools] = useState<Store[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [comparisonIds, setComparisonIds] = useState<string[]>([]);
  const [scheduleSelections, setScheduleSelections] = useState<Record<string, string>>({});
  const [selectedClass, setSelectedClass] = useState<ClassItem | null>(null);
  useSiteMetrics(authLoading || roleLoading || isAdmin || ownedStoreId ? null
    : view === 'browse' ? `browse:${browseMode}` : view === 'detail' ? `detail:${selectedClass?.id ?? ''}` : null);
  const [requestKind, setRequestKind] = useState<RequestKind>('trial');
  const [listingOpen, setListingOpen] = useState(false);
  const openListing = () => setListingOpen(true);
  const [layout, setLayout] = useState<'list' | 'map'>('list');
  const [schoolLayout, setSchoolLayout] = useState<'list' | 'map'>('list');

  const [search, setSearch] = useState('');
  const [todayOnly, setTodayOnly] = useState(false);
  const [todayWeekday, setTodayWeekday] = useState(weekdayInAthens);
  const showSearchResults = browseMode === 'home' && (todayOnly || Boolean(normalizeSearch(search)));

  useEffect(() => {
    if (!todayOnly) return;
    const syncDay = () => setTodayWeekday(weekdayInAthens());
    syncDay();
    const timer = window.setInterval(syncDay, 15_000);
    window.addEventListener('focus', syncDay);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', syncDay);
    };
  }, [todayOnly]);
  const [filterArea, setFilterArea] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [resultCategory, setResultCategory] = useState<{ searchKey: string; category: string } | null>(null);
  const [selectedClassGroup, setSelectedClassGroup] = useState<ClassGroup | null>(null);
  const [filterAge, setFilterAge] = useState('all');
  const [filterSchool, setFilterSchool] = useState<string | null>(null);
  const [linkedSchoolId] = useState(() => schoolIdFromSearch(window.location.search));
  const linkedSchoolHandled = useRef(false);
  const [linkedSchoolMissing, setLinkedSchoolMissing] = useState(false);

  const goTo = useCallback((next: View) => {
    setView(next);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const publicFetch = useRef<Promise<void> | null>(null);
  const lastPublicFetch = useRef(0);
  const fetchClasses = useCallback((silent = false): Promise<void> => {
    if (publicFetch.current) return publicFetch.current;
    const request = (async () => {
      if (!silent) {
        setLoading(true);
        setLoadError(false);
      }
      try {
        const [classesRes, storesRes] = await Promise.all([
          supabase.from('classes').select(`*, store:stores!inner(${STORE_DISPLAY_FIELDS})`).not('published_at', 'is', null).not('store.published_at', 'is', null).order('created_at', { ascending: false }),
          supabase.from('stores').select(`${STORE_DISPLAY_FIELDS},parent_store_id`).not('published_at', 'is', null).order('name', { ascending: true }),
        ]);
        if (classesRes.error || !Array.isArray(classesRes.data) || storesRes.error || !Array.isArray(storesRes.data)) {
          if (!silent) setLoadError(true);
        } else {
          setClasses(classesRes.data as ClassItem[]);
          setSchools(storesRes.data as Store[]);
          lastPublicFetch.current = Date.now();
        }
      } catch {
        if (!silent) setLoadError(true);
      } finally {
        if (!silent) setLoading(false);
      }
    })();
    publicFetch.current = request;
    void request.finally(() => { if (publicFetch.current === request) publicFetch.current = null; });
    return request;
  }, []);

  useEffect(() => {
    fetchClasses();
  }, [fetchClasses]);

  // Refresh public data after changes, including when Realtime is unavailable.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastPublicFetch.current > 5000) void fetchClasses(true);
    };
    const scheduleRefresh = () => {
      clearTimeout(timer);
      timer = setTimeout(refresh, 800);
    };
    const channel = supabase
      .channel('stores-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stores' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'classes' }, scheduleRefresh)
      .subscribe((status) => { if (status === 'SUBSCRIBED') scheduleRefresh(); });
    const poll = window.setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearTimeout(timer);
      window.clearInterval(poll);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
      supabase.removeChannel(channel);
    };
  }, [fetchClasses]);

  useEffect(() => {
    if (isAdmin && view === 'auth') goTo('dashboard');
    if ((view === 'student-auth' || view === 'student-account') && (isAdmin || ownedStoreId)) goTo('dashboard');
    if (view !== 'student-return' || authLoading || roleLoading) return;

    const url = new URL(window.location.href);
    url.searchParams.delete('account');
    window.history.replaceState(window.history.state, '', url);
    if ((isAdmin || ownedStoreId) && !signupReturn.failed) {
      goTo('dashboard');
    } else if (isMember && !signupReturn.failed && (signupReturn.memberDestination || typeof user?.user_metadata.full_name === 'string')) {
      goTo('student-account');
    } else {
      goTo(signupReturn.memberDestination ? 'student-auth' : 'browse');
    }
  }, [user, view, goTo, authLoading, roleLoading, isMember, isAdmin, ownedStoreId]);

  const schoolGroups = useMemo(() => groupSchools(schools, classes), [schools, classes]);
  useEffect(() => {
    if (!linkedSchoolId || loading || loadError || linkedSchoolHandled.current) return;
    linkedSchoolHandled.current = true;
    const match = [...schoolGroups].find(([, group]) => group.storeIds.has(linkedSchoolId));
    if (!match) {
      setLinkedSchoolMissing(true);
      return;
    }
    setFilterSchool(match[0]);
    setBrowseMode('classes');
    setLayout('list');
    goTo('browse');
    setScrollToResults(true);
  }, [linkedSchoolId, loading, loadError, schoolGroups, goTo]);
  const selectedSchool = filterSchool === null ? undefined : schoolGroups.get(filterSchool);
  const schoolReviewIds = (ids: Set<string>) => new Set([
    ...ids,
    ...schools.filter((school) => school.parent_store_id && ids.has(school.parent_store_id)).map((school) => school.id),
  ]);
  const selectedSchoolReviews = selectedSchool ? schoolReviewIds(selectedSchool.storeIds) : null;
  const reviewSchoolKey = reviewContext && [...schoolGroups].find(([, school]) =>
    school.storeIds.has(reviewContext.store_id))?.[0];
  const embeddedReview = Boolean(reviewCode && reviewSchoolKey && filterSchool === reviewSchoolKey && view === 'browse');

  useEffect(() => {
    if (!reviewCode || !reviewSchoolKey || reviewOpened.current) return;
    reviewOpened.current = true;
    setFilterSchool(reviewSchoolKey);
    setBrowseMode('classes');
    setLayout('list');
    goTo('browse');
  }, [reviewCode, reviewSchoolKey, goTo]);

  const selectedLocation = selectedSchool ? locatedSchool(selectedSchool.stores) : undefined;
  const schoolDescription = selectedSchool?.school.description?.trim()
    || selectedSchool?.stores.find((store) => store.description?.trim())?.description?.trim();
  const schoolPhotoLists = useMemo(
    () => new Map([...schoolGroups].map(([key, group]) => [key, schoolPhotos(group.stores)])),
    [schoolGroups]
  );
  const classSchoolCovers = useMemo(() => {
    const covers = new Map<string, string>();
    for (const [key, group] of schoolGroups) {
      const fallback = schoolPhotoLists.get(key)?.[0];
      for (const store of group.stores) {
        const cover = schoolPhotos([store])[0] ?? fallback;
        if (cover) covers.set(store.id, cover);
      }
    }
    return covers;
  }, [schoolGroups, schoolPhotoLists]);
  const selectedPhotos = (filterSchool && schoolPhotoLists.get(filterSchool)) || [];
  const approvedScheduleRows = useMemo(() => {
    if (!selectedSchool) return [];
    const approved = classes.filter((cls) => selectedSchool.storeIds.has(cls.store_id));
    return combineSchoolSchedules(selectedSchool.stores).rows.flatMap((row) => {
      const match = approved.find((cls) => cls.title.normalize('NFC').trim().toLowerCase() === row.lesson.normalize('NFC').toLowerCase()
        && (cls.schedule_ages == null || cls.schedule_ages === row.ages)
        && (cls.schedule_cost == null || cls.schedule_cost === row.cost)
        && (cls.schedule_availability == null || cls.schedule_availability === row.availability));
      return match ? [{ ...row, lessonDetails: match }] : [];
    });
  }, [classes, selectedSchool]);

  const filteredClasses = useMemo(() => {
    const q = normalizeSearch(search);
    return classes.filter((cls) => {
      if (selectedSchool && !selectedSchool.storeIds.has(cls.store_id)) return false;
      if (filterArea !== 'all' && !areasMatch(cls.store?.area, filterArea)) return false;
      if (selectedClassGroup && classGroup(cls) !== selectedClassGroup) return false;
      if (!matchesClassCategory(cls, filterCategory)) return false;
      if (!matchesAge(cls, filterAge)) return false;
      if (todayOnly && !isScheduledOnWeekday(cls.weekly_schedule, todayWeekday)) return false;
      const classCategory = categoryForClass(cls);
      const schoolCategory = cls.store?.category;
      const topic = seminarTopicForClass(cls);
      return includesSearch(q, cls.title, cls.instructor, classCategory, ...(topic ? [topic, tCat(topic, 'el'), tCat(topic, 'en')] : []), cls.store?.name, cls.store?.address,
        schoolCategory, schoolCategory ? tCat(schoolCategory, 'el') : undefined,
        tCat(classCategory, 'el'), tCat(classCategory, 'en'), cls.store?.area,
        cls.store ? tArea(cls.store.area) : undefined);
    });
  }, [classes, search, selectedSchool, selectedClassGroup, filterArea, filterCategory, filterAge, todayOnly, todayWeekday, tCat, tArea]);

  const resultSearchKey = JSON.stringify([normalizeSearch(search), filterArea, filterCategory, filterAge, todayOnly]);
  const showResultCategoryCards = layout === 'list' && !selectedSchool
    && (browseMode === 'classes' || showSearchResults);
  const classesByCategory = showResultCategoryCards ? groupClassesByCategory(filteredClasses) : new Map<string, ClassItem[]>();
  const resultCategories = [...classesByCategory.keys()].sort((a, b) => tCat(a).localeCompare(tCat(b), lang));
  const activeCategory = resultCategory?.searchKey === resultSearchKey && classesByCategory.has(resultCategory.category)
    ? resultCategory.category : null;
  const visibleListClasses = activeCategory ? classesByCategory.get(activeCategory) ?? [] : resultCategories.length ? [] : filteredClasses;

  const filteredScheduledClasses = filteredClasses.flatMap((cls) => {
    if (!cls.schedule_key || !cls.store) return [];
    return [{
      cls,
      lesson: {
        title: cls.title,
        weekly_schedule: cls.weekly_schedule,
        capacity: cls.capacity,
        submitted: {
          ages: cls.schedule_ages || (cls.age_max == null ? `${cls.age_min}+` : `${cls.age_min}–${cls.age_max}`),
          cost: cls.schedule_cost ?? `€${cls.price_eur}`,
          availability: cls.schedule_availability || String(cls.capacity),
        },
      },
      school: cls.store,
    }];
  });

  const scheduledCards = new Map(filteredScheduledClasses.map((card) => [card.cls.id, card]));
  const visibleClassCount = filteredClasses.length;
  const schoolQuery = normalizeSearch(search);
  const filteredSchools = [...schoolGroups].filter(([, { school, stores, storeIds }]) => {
    if (filterArea !== 'all' && !areasMatch(school.area, filterArea)) return false;
    const matchesSchoolQuery = includesSearch(schoolQuery, school.name, tArea(school.area), school.address);
    if (filterAge === 'all' && stores.some((entry) => matchesSchoolInterest(filterCategory, entry)
      && (matchesSchoolQuery || schoolCategories(entry.category, entry.categories).some((category) =>
        includesSearch(schoolQuery, category, tCat(category, 'el'), tCat(category, 'en')))))) return true;

    return classes.some((cls) => {
      if (!storeIds.has(cls.store_id) || !matchesAge(cls, filterAge) || !matchesClassCategory(cls, filterCategory)) return false;
      const category = categoryForClass(cls);
      const topic = seminarTopicForClass(cls);
      return matchesSchoolQuery || includesSearch(schoolQuery, cls.title, category, tCat(category, 'el'), tCat(category, 'en'),
        ...(topic ? [topic, tCat(topic, 'el'), tCat(topic, 'en')] : []));
    });
  });

  const mapSchools = [...schoolGroups].flatMap(([key, group]) => {
    if (filterSchool && key !== filterSchool) return [];
    if (filterArea !== 'all' && !areasMatch(group.school.area, filterArea)) return [];

    const matchingClasses = filteredClasses.filter((cls) => group.storeIds.has(cls.store_id));
    const matchesSchool = filterAge === 'all'
      && group.stores.some((school) => matchesSchoolInterest(filterCategory, school))
      && includesSearch(schoolQuery, group.school.name, group.school.address, tArea(group.school.area),
        ...group.stores.flatMap((school) => schoolCategories(school.category, school.categories)
          .flatMap((category) => [category, tCat(category, 'el'), tCat(category, 'en')])));
    if (!matchingClasses.length && (todayOnly || (!filterSchool && !matchesSchool))) return [];

    const store = locatedSchool(group.stores);
    return [{ key, store: store ?? group.school, classes: matchingClasses, located: Boolean(store) }];
  });

  // A school picked from the school list that has no classes yet: show the school itself
  // instead of an empty "No classes found" page.
  const selectedSchoolWithoutClasses = useMemo(() => {
    if (!selectedSchool || classes.some((cls) => selectedSchool.storeIds.has(cls.store_id))) return null;
    return selectedSchool.school;
  }, [selectedSchool, classes]);

  const activeFilterCount =
    (search.trim() ? 1 : 0) +
    (filterSchool ? 1 : 0) +
    (filterArea !== 'all' ? 1 : 0) +
    (filterCategory !== 'all' ? 1 : 0) +
    (filterAge !== 'all' ? 1 : 0) + Number(todayOnly);

  const clearFilters = () => {
    setSelectedClassGroup(null);
    setSearch('');
    setFilterSchool(null);
    setFilterArea('all');
    setFilterCategory('all');
    setFilterAge('all');
    setTodayOnly(false);
  };

  const handleSelectClass = (cls: ClassItem) => {
    setSelectedClass(cls);
    goTo('detail');
  };

  const handleBackToClasses = () => {
    setScrollToResults('classes');
    goTo('browse');
  };

  const browseResults = (mode: Exclude<BrowseMode, 'home'>) => {
    setBrowseMode(mode);
    setView('browse');
    setScrollToResults(true);
  };

  const schoolAccountOrigin = useRef<{ memberId: string; section: AccountSection } | null>(null);
  const [accountSection, setAccountSection] = useState<{ memberId: string; section: AccountSection } | null>(null);
  const returningToAccount = Boolean(user && schoolAccountOrigin.current?.memberId === user.id);

  const schoolListFilters = useRef<{ search: string; area: string; category: string; age: string } | null>(null);
  const handleBackToSchools = () => {
    if (linkedSchoolId) {
      const url = new URL(window.location.href);
      url.searchParams.delete('school');
      url.searchParams.delete('via');
      window.history.replaceState(window.history.state, '', url);
    }
    const origin = schoolAccountOrigin.current;
    schoolAccountOrigin.current = null;
    if (origin && origin.memberId === user?.id) {
      schoolListFilters.current = null;
      clearFilters();
      setBrowseMode('home');
      setAccountSection(origin);
      goTo('student-account');
      return;
    }
    const previous = schoolListFilters.current;
    clearFilters();
    if (previous) {
      setSearch(previous.search);
      setFilterArea(previous.area);
      setFilterCategory(previous.category);
      setFilterAge(previous.age);
    }
    schoolListFilters.current = null;
    browseResults('schools');
  };

  const handleSelectSchool = (schoolKey: string) => {
    schoolAccountOrigin.current = null;
    if (!filterSchool) {
      schoolListFilters.current = { search, area: filterArea, category: filterCategory, age: filterAge };
    }
    clearFilters();
    setFilterSchool(schoolKey);
    setLayout('list');
    browseResults('classes');
  };

  const handleStartRequest = (cls: ClassItem, kind: RequestKind) => {
    if (kind === 'trial' && cls.store?.offers_free_trial === false) return;
    setSelectedClass(cls);
    setRequestKind(kind);
    goTo('request');
  };

  const handleStartWaitlist = (cls: ClassItem) => {
    setSelectedClass(cls);
    goTo('waitlist');
  };

  const handleAccountClick = () => {
    goTo(isAdmin ? 'dashboard' : 'auth');
  };

  const renderLayoutSwitch = (layout: 'list' | 'map', setLayout: (value: 'list' | 'map') => void) => (
    <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1 shadow-sm">
      <button
        onClick={() => setLayout('list')}
        aria-pressed={layout === 'list'}
        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
          layout === 'list' ? 'bg-teal-600 text-white' : 'text-stone-600 hover:text-teal-600'
        }`}
      >
        <LayoutList className="w-4 h-4" />
        {t('browse.viewList')}
      </button>
      <button
        onClick={() => setLayout('map')}
        aria-pressed={layout === 'map'}
        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
          layout === 'map' ? 'bg-teal-600 text-white' : 'text-stone-600 hover:text-teal-600'
        }`}
      >
        <MapIcon className="w-4 h-4" />
        {t('browse.viewMap')}
      </button>
    </div>
  );

  const handleOpenSearch = () => {
    schoolAccountOrigin.current = null;
    schoolListFilters.current = null;
    setSelectedClassGroup(null);
    setFilterSchool(null);
    setBrowseMode('home');
    setView('browse');
    setScrollToResults('class-search');
  };

  const renderClassCard = (cls: ClassItem, options: ClassItem[], schedule?: ReactNode) => {
    const ids = new Set(options.map(({ id }) => id));
    const reviewSummary = reviewsLoaded && !reviewsFailed ? (
      <ClassReviewSummary title={cls.title} reviews={reviews.filter(({ class_id, hidden }) => !hidden && class_id !== null && ids.has(class_id))} />
    ) : null;
    const scheduled = scheduledCards.get(cls.id);
    if (scheduled) {
      const { school, lesson } = scheduled;
      return (
      <ScheduledClassCard
        key={cls.id}
        schedule={schedule}
        school={school}
        category={categoryForClass(cls)}
        cover={cls.image_url || classSchoolCovers.get(cls.store_id)}
        lesson={lesson}
        groupMaxSize={cls.group_max_size}
        reviewSummary={reviewSummary}
        classDescription={cls.description}
        onSelect={() => handleSelectClass(cls)}
        monthlyPackages={cls.monthly_packages}
        onTrial={() => handleStartRequest(cls, 'trial')}
        onAction={async () => {
          const selected = { ...cls, schedule_display_cost: cls.schedule_cost ?? undefined };
          if (cls.capacity <= 0) handleStartWaitlist(selected);
          else handleStartRequest(selected, 'enrollment');
          return true;
        }}
      />
      );
    }

    return (
      <ClassCard
        key={cls.id}
        schedule={schedule}
        cls={cls}
        reviewSummary={reviewSummary}
        cover={cls.image_url || classSchoolCovers.get(cls.store_id)}
        onSelect={handleSelectClass}
        onTrial={(c) => handleStartRequest(c, 'trial')}
        onEnroll={(c) => handleStartRequest(c, 'enrollment')}
        onWaitlist={handleStartWaitlist}
      />
    );
  };

  const comparedLessons = comparisonIds.flatMap(id => {
    const lesson = classes.find(item => item.id === id);
    return lesson ? [lesson] : [];
  });
  const comparisonSchoolKey = (lesson: ClassItem) => {
    const store = schools.find(school => school.id === lesson.store_id);
    if (store && (store.parent_store_id || schools.some(school => school.parent_store_id === store.id))) {
      return store.parent_store_id ?? store.id;
    }
    const group = [...schoolGroups.entries()].find(([, school]) => school.storeIds.has(lesson.store_id));
    if (group) return group[0];
    return schools.find(school => school.id === lesson.store_id)?.parent_store_id ?? lesson.store_id;
  };
  const distinctComparedLessons = comparedLessons.filter((lesson, index, all) =>
    all.findIndex(other => comparisonSchoolKey(other) === comparisonSchoolKey(lesson)) === index
  ).slice(0, comparisonLimit);
  const removeComparisonLesson = (id: string) => setComparisonIds(ids => ids.filter(item => item !== id));

  const renderCompareButton = (id: string) => {
    const selected = distinctComparedLessons.some(lesson => lesson.id === id);
    const lesson = classes.find(item => item.id === id);
    const sameSchool = lesson && distinctComparedLessons.some(item => comparisonSchoolKey(item) === comparisonSchoolKey(lesson));
    const atLimit = !selected && !sameSchool && distinctComparedLessons.length >= comparisonLimit;
    return (
      <button type="button" aria-pressed={selected} disabled={atLimit}
        className="w-full rounded-xl border border-teal-200 bg-white px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50 aria-pressed:bg-teal-100 disabled:opacity-50"
        onClick={() => {
          if (selected) removeComparisonLesson(id);
          else setComparisonIds(ids => {
            const available = ids.filter(item => classes.some(lesson => lesson.id === item));
            const existing = available.find(item => {
              const other = classes.find(c => c.id === item);
              return other && lesson && comparisonSchoolKey(other) === comparisonSchoolKey(lesson);
            });
            if (existing) return available.map(item => item === existing ? id : item);
            return available.length >= comparisonLimit || available.includes(id) ? available : [...available, id];
          });
        }}>
        {selected ? t('compare.remove') : atLimit ? t('plans.compareLimit', { count: comparisonLimit }) : t('plans.compareAdd')}
      </button>
    );
  };

  const renderFavorite = (kind: FavoriteKind, id: string, title: string, className?: string) =>
    memberId && (
      <FavoriteButton title={title} saved={memberFavorites.favorites[kind].includes(id)}
        onToggle={() => memberFavorites.toggleFavorite(kind, id)} className={className} />
    );

  const renderComparableClass = (options: ClassItem[]) => {
    const first = options[0];
    const lesson = options.find((option) => option.id === scheduleSelections[first.id]) ?? first;
    const { timed, unparsed } = groupScheduleOptions(options);
    const selectSchedule = (event: React.MouseEvent, id: string) => {
      event.stopPropagation();
      setScheduleSelections((current) => ({ ...current, [first.id]: id }));
    };
    const schedule = (
      <div className="grid gap-1">
        {timed.map(({ time, days }) => (
          <div key={time} className="flex flex-wrap items-baseline gap-x-1.5">
            {compactScheduleOptionDays(days).map(({ label, lastLabel, id }, index) => (
              <span key={`${label}:${id}`}>
                {index > 0 && <span aria-hidden="true" className="mr-1.5">&amp;</span>}
                {options.length > 1 ? (
                  <button type="button" aria-label={`${(label === lastLabel ? t(label) : t('detail.scheduleDayRange', { first: t(label), last: t(lastLabel) }))} ${time}`} aria-pressed={id === lesson.id}
                    className="rounded px-0.5 hover:bg-teal-50 aria-pressed:bg-teal-50 aria-pressed:text-teal-800"
                    onClick={(event) => selectSchedule(event, id)}>{(label === lastLabel ? t(label) : t('detail.scheduleDayRange', { first: t(label), last: t(lastLabel) }))}</button>
                ) : (label === lastLabel ? t(label) : t('detail.scheduleDayRange', { first: t(label), last: t(lastLabel) }))}
              </span>
            ))}
            <span className="whitespace-nowrap">{time}</span>
          </div>
        ))}
        {unparsed.map((option) => (
          options.length > 1 ? (
            <button key={option.id} type="button" aria-pressed={option.id === lesson.id}
              className="rounded text-left hover:bg-teal-50 aria-pressed:bg-teal-50 aria-pressed:text-teal-800"
              onClick={(event) => selectSchedule(event, option.id)}>
              {formatWeeklyScheduleLines(option.weekly_schedule, t).join(' · ') || '—'}
            </button>
          ) : <span key={option.id}>{formatWeeklyScheduleLines(option.weekly_schedule, t).join(' · ') || '—'}</span>
        ))}
      </div>
    );
    return (
      <div key={first.id} className="relative flex flex-col gap-2">
        {renderClassCard(lesson, options, schedule)}
        {renderFavorite('classes', lesson.id, lesson.title, 'absolute right-2 top-2 z-10')}
        {renderCompareButton(lesson.id)}
      </div>
    );
  };

  const renderHome = () => (
    <>
      {linkedSchoolMissing && <p role="status" className="mx-auto max-w-7xl px-4 py-3 text-sm text-stone-700">
        {lang === 'el' ? 'Η σχολή αυτού του συνδέσμου δεν είναι διαθέσιμη.' : 'The school for this link is unavailable.'}
      </p>}
      {browseMode !== 'categories' && <Hero
        schoolAreas={schools.map(({ area }) => area).filter((area) => area && area !== 'Other')}
        onSearch={setSearch}
        onSearchSubmit={() => {
          const hasFilters = todayOnly || filterAge !== 'all' || filterArea !== 'all' || filterCategory !== 'all';
          if (!hasFilters && !normalizeSearch(search)) return;
          rememberInterest(normalizeSearch(search)
            ? resolveInterest(search, (category) => tCat(category, 'el'))
            : filterCategory !== 'all' ? filterCategory : null);
          setResultCategory(null);
          setFilterSchool(null);
          browseResults('classes');
        }}
        searchValue={search}
        filterArea={filterArea}
        setFilterArea={(area) => {
          setResultCategory(null);
          setFilterArea(area);
        }}
        filterCategory={filterCategory}
        setFilterCategory={(category) => {
          setFilterCategory(category);
          setTodayOnly(false);
          if (category !== 'all') {
            rememberInterest(category);
            setFilterSchool(null);
            browseResults('classes');
          }
        }}
        filterAge={filterAge}
        setFilterAge={(age) => {
          setFilterSchool(null);
          setFilterAge(age);
        }}
        todayOnly={todayOnly}
        onToggleToday={() => {
          if (todayOnly) {
            setTodayOnly(false);
            return;
          }
          setTodayWeekday(weekdayInAthens());
          setTodayOnly(true);
          setFilterSchool(null);
          setSelectedClassGroup(null);
          setLayout('list');
          setBrowseMode('home');
          setScrollToResults('classes');
        }}
        activeFilterCount={activeFilterCount - Number(browseMode === 'schools' && Boolean(filterSchool))}
        onClear={clearFilters}
      />}

      {browseMode === 'categories' && (
        <section id="categories" className="mx-auto max-w-7xl px-4 py-12 scroll-mt-36 sm:px-6 lg:px-8 lg:scroll-mt-24">
          <h1 className="mb-6 text-2xl font-bold sm:text-3xl">{t('browse.groups')}</h1>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {CLASS_GROUPS.map(({ key }) => {
              const Icon = classGroupIcons[key];
              return (
              <li key={key}>
                <button type="button" aria-pressed={selectedClassGroup === key}
                  onClick={() => {
                    setSelectedClassGroup(key);
                    setScrollToResults('category-results');
                  }}
                  className={`flex h-full min-h-20 w-full items-center gap-2 rounded-full border px-3 py-2 text-left text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 sm:gap-3 sm:px-4 ${selectedClassGroup === key ? 'border-teal-700 bg-teal-100 text-teal-900' : 'border-teal-200 bg-white text-teal-900 hover:bg-teal-50'}`}>
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-teal-50 sm:h-10 sm:w-10">
                    <Icon aria-hidden="true" className="h-4 w-4 sm:h-5 sm:w-5" />
                  </span>
                  {t(`browse.${key}`)}
                </button>
              </li>
              );
            })}
          </ul>
          <button type="button" onClick={() => {
            clearFilters();
            setLayout('list');
            browseResults('classes');
          }} className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-teal-800 underline underline-offset-4">
            {t('browse.allClasses')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>

          {selectedClassGroup && (
            <div id="category-results" className="mt-8 scroll-mt-36 border-t border-stone-200 pt-6 lg:scroll-mt-24">
              <h2 className="mb-4 text-xl font-bold">{t(`browse.${selectedClassGroup}`)}</h2>
              {loading ? <p role="status">{t('browse.loading')}</p>
                : loadError ? <p role="alert">{t('browse.loadError')}</p>
                : filteredClasses.length === 0 ? <p>{t('browse.noResults')}</p>
                : (
                  <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {groupClassSchedules(filteredClasses).map(renderComparableClass)}
                  </div>
                )}
            </div>
          )}
        </section>
      )}

      {!todayOnly && browseMode === 'schools' && (
        <section id="schools" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 scroll-mt-28 md:scroll-mt-20">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-bold text-stone-900">{t('nav.schools')}</h1>
            {renderLayoutSwitch(schoolLayout, setSchoolLayout)}
          </div>
          {loading ? (
            <div role="status" className="flex justify-center py-12 text-stone-500">
              <Loader2 aria-label={t('browse.loadingSchools')} className="w-6 h-6 animate-spin" />
            </div>
          ) : loadError ? (
            <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-700">
              {t('browse.loadError')}
            </p>
          ) : filteredSchools.length === 0 ? (
            <p className="text-stone-500">{t('browse.noSchools')}</p>
          ) : schoolLayout === 'map' ? (
            <MapView
              schools={filteredSchools.map(([key, group]) => {
                const store = locatedSchool(group.stores);
                return {
                  key,
                  store: store ?? group.school,
                  located: Boolean(store),
                  classes: filteredClasses.filter((cls) => group.storeIds.has(cls.store_id)),
                };
              })}
              onSelectClass={handleSelectClass}
              onSelectSchool={handleSelectSchool}
            />
          ) : (
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filteredSchools.map(([key, { school, storeIds }]) => (
                <li key={key} className="relative flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectSchool(key)}
                    className="block h-full w-full overflow-hidden rounded-2xl border border-stone-200 bg-white text-left shadow-sm transition-colors hover:border-teal-500"
                  >
                    {schoolPhotoLists.get(key)?.[0] && (
                      <img src={schoolPhotoLists.get(key)?.[0]} alt="" loading="lazy" className="h-44 w-full object-cover" />
                    )}
                    <span className="block p-5">
                      <span className="block text-lg font-bold text-stone-900">{school.name}</span>
                      <SchoolReviewRating showEmpty={reviewsLoaded && !reviewsFailed} ratings={reviews.filter((review) => !review.hidden && schoolReviewIds(storeIds).has(review.store_id)).map((review) => review.rating)} />
                      <span className="mt-2 flex items-start gap-1.5 text-sm text-stone-500">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>
                          {tArea(school.area)}
                          {school.address && ` · ${school.address}`}
                        </span>
                      </span>
                    </span>
                  </button>
                  {renderFavorite('schools', key, school.name, 'absolute right-2 top-2 z-10')}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {browseMode !== 'categories' && (
        <div className={selectedSchool ? detailBackground : showSearchResults || browseMode === 'classes' ? 'search-results-background' : undefined}>
          <section hidden={browseMode !== 'classes' && !showSearchResults} id="classes" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 scroll-mt-28 md:scroll-mt-20">
            {todayOnly && <h2 className="mb-4 text-2xl font-bold">{t('filter.today')}</h2>}
            {selectedSchool && (
              <button type="button" onClick={handleBackToSchools}
                className="mb-5 inline-flex items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {t(returningToAccount ? 'student.account' : 'browse.backToSchools')}
              </button>
            )}
            <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
              <div className="flex flex-wrap items-center gap-3">
                {filterSchool && (
                  <button
                    onClick={handleBackToSchools}
                    className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-100 transition-colors"
                  >
                    {selectedSchool?.school.name}
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
              {renderLayoutSwitch(layout, setLayout)}
            </div>

            {layout === 'list' && selectedSchool && (
              <SchoolProfileOverview school={selectedSchool.school} location={selectedLocation}
                photos={selectedPhotos} description={schoolDescription}
                action={filterSchool ? renderFavorite('schools', filterSchool, selectedSchool.school.name) : undefined} />
            )}

            {!loading && !loadError && approvedScheduleRows.length > 0 && (
              <details className="mb-8 min-w-0 rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
                <summary className="cursor-pointer text-sm font-semibold text-stone-700">
                  {t('detail.studioSchedule')}
                </summary>
                <div className="mt-4"><ScheduleTable rows={approvedScheduleRows} onSelectLesson={handleSelectClass} /></div>
              </details>
            )}

            {loading ? (
              <div className="flex items-center justify-center gap-3 py-24 text-stone-500">
                <Loader2 className="w-6 h-6 animate-spin" />
                <span className="text-sm font-medium">{t('browse.loading')}</span>
              </div>
            ) : loadError ? (
              <div className="flex items-center justify-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-6 py-12 text-red-700">
                <AlertCircle className="w-5 h-5" />
                <span className="text-sm font-medium">{t('browse.loadError')}</span>
              </div>
            ) : layout === 'map' ? (
              <div className="space-y-3">
                <p className="text-sm text-stone-500">{t('browse.mapHint')}</p>
                <MapView schools={mapSchools.filter(school => school.classes.length > 0)} onSelectClass={handleSelectClass} />
              </div>
            ) : visibleClassCount === 0 && selectedSchoolWithoutClasses ? (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-sm flex flex-col">
                  <div className="p-5 flex flex-col gap-2">
                    <span
                      className={`self-start px-2 py-0.5 rounded-full text-xs font-semibold ${
                        CATEGORY_COLORS[selectedSchoolWithoutClasses.category] ?? 'bg-stone-100 text-stone-700'
                      }`}
                    >
                      {tCat(selectedSchoolWithoutClasses.category)}
                    </span>
                    <p className="text-xs text-stone-400">{t('map.noClasses')}</p>
                  </div>
                </div>
              </div>
            ) : visibleClassCount === 0 ? (
              <div className="text-center py-24">
                <p className="text-lg font-semibold text-stone-800">
                  {t(todayOnly ? 'browse.noTodayResults' : classes.length === 0 ? 'browse.noPublishedClasses' : 'browse.noResults')}
                </p>
                {classes.length === 0 && isAdmin && (
                  <button type="button" onClick={handleAccountClick}
                    className="mt-6 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700">
                    {t('browse.goToClassApproval')}
                  </button>
                )}
                {classes.length > 0 && activeFilterCount > 0 && (
                  <p className="mt-2 text-sm text-stone-500">{t('browse.tryAdjusting')}</p>
                )}
                {classes.length > 0 && activeFilterCount > 0 && (
                  <button
                    onClick={clearFilters}
                    className="mt-6 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 transition-colors"
                  >
                    {t('browse.clearAll')}
                  </button>
                )}
              </div>
            ) : (
              <>
                {resultCategories.length > 0 && (
                  <nav aria-label={lang === 'el' ? 'Κατηγορίες μαθημάτων' : 'Class categories'}
                    className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] sm:gap-4">
                    {resultCategories.map((category) => {
                      const Icon = lessonCategoryIcons[category] ?? Shapes;
                      return (
                        <button key={category} type="button" aria-pressed={category === activeCategory}
                          onClick={() => setResultCategory({ searchKey: resultSearchKey, category })}
                          className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-2xl border border-teal-100 bg-white p-3 text-center text-sm font-bold text-teal-950 shadow-sm transition-colors hover:border-teal-300 hover:bg-teal-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 aria-pressed:border-teal-600 aria-pressed:bg-teal-50 sm:min-h-36 sm:p-5 sm:text-base">
                          <span className={'grid h-12 w-12 place-items-center rounded-xl sm:h-14 sm:w-14 ' + (CATEGORY_COLORS[category] ?? 'bg-teal-50 text-teal-800')}>
                            <Icon className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden="true" />
                          </span>
                          {tCat(category)}
                        </button>
                      );
                    })}
                  </nav>
                )}
                {visibleListClasses.length > 0 && (
                  <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {groupClassSchedules(visibleListClasses).map(renderComparableClass)}
                  </div>
                )}
              </>
            )}
            {embeddedReview && reviewCode && (
              <SchoolReviewForm code={reviewCode} classTitle={reviewContext?.class_title} onBack={closeReview} onSaved={refreshReviews} />
            )}
            {layout === 'list' && selectedSchool && (
              <SchoolReviews reviews={reviews.filter((review) => selectedSchoolReviews?.has(review.store_id) && (isAdmin || !review.hidden))}
                failed={reviewsFailed} admin={isAdmin} onModerate={moderateReview} />
            )}
          </section>
        </div>
      )}

      {memberFavorites.favoritesFailed && <p role="alert" className="mx-auto max-w-7xl px-4 text-sm text-rose-700">{t('student.favoriteError')}</p>}
      <LessonComparison lessons={distinctComparedLessons} covers={classSchoolCovers} onRemove={removeComparisonLesson} onSelectClass={handleSelectClass} />
      <DeferredHowItWorks onListSchool={openListing} onOpenSearch={handleOpenSearch} onJoin={user ? undefined : () => goTo('student-auth')} />
    </>
  );

  const renderStudentAccount = () => user && (
    <StudentAccount
      key={user.id}
      memberFavorites={memberFavorites}
      initialSection={accountSection?.memberId === user.id ? accountSection.section : undefined}
      name={typeof user.user_metadata.full_name === 'string' ? user.user_metadata.full_name : undefined}
      email={user.email}
      classes={classes}
      schools={[...schoolGroups].map(([key, { school, storeIds }]) => ({ key, school, storeIds }))}
      onClass={handleSelectClass}
      onSchool={(key, section) => {
        handleSelectSchool(key);
        schoolAccountOrigin.current = { memberId: user.id, section };
      }}
      onOpenSearch={handleOpenSearch}
      onSignOut={async () => {
        await signOut();
        goTo('browse');
      }}
    />
  );


  const renderView = () => {
    switch (view) {
      case 'detail':
        return selectedClass && (
          <ClassDetail
            cls={classes.find((lesson) => lesson.id === selectedClass.id) ?? selectedClass}
            reviews={reviews.filter((review) => review.class_id === selectedClass.id && (isAdmin || !review.hidden))}
            reviewsFailed={reviewsFailed}
            reviewAdmin={isAdmin}
            onModerateReview={moderateReview}
            favorite={renderFavorite('classes', selectedClass.id, selectedClass.title, 'absolute right-3 top-3')}
            schoolCover={classSchoolCovers.get(selectedClass.store_id)}
            onBack={handleBackToClasses}
            onTrial={(c) => handleStartRequest(c, 'trial')}
            onEnroll={(c) => handleStartRequest(c, 'enrollment')}
            onWaitlist={handleStartWaitlist}
          />
        );
      case 'waitlist':
        return selectedClass && (
          <WaitlistForm
            key={selectedClass.id}
            cls={selectedClass}
            onBack={() => goTo('detail')}
            onHome={() => goTo('browse')}
          />
        );
      case 'request':
        return selectedClass && (
          <RequestForm
            key={selectedClass.id}
            cls={selectedClass}
            kind={requestKind}
            onBack={() => goTo('detail')}
            onOpenStudentAccount={!user || isMember ? () => goTo(isMember ? 'student-account' : 'student-auth') : undefined}
            onDone={() => goTo('success')}
          />
        );
      case 'success':
        return <RequestSuccess kind={requestKind} className={selectedClass?.title ?? ''} onBack={() => goTo('browse')} />;
      case 'student-return':
        return (
          <div role="status" className="flex justify-center py-24 text-teal-700">
            <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
            <span className="sr-only">{t('student.loading')}</span>
          </div>
        );
      case 'student-auth':
      case 'student-account':
        if (authLoading || roleLoading || isAdmin || ownedStoreId) {
          return <div className="flex justify-center py-24"><Loader2 className="h-8 w-8 animate-spin" /></div>;
        }
        if (roleError) {
          return <p role="alert" className="mx-auto max-w-3xl px-4 py-10 text-rose-700">{t('admin.roleError')}</p>;
        }
        return isMember ? renderStudentAccount() : (
          <AuthPage student onAuthenticated={() => goTo('student-account')} onBack={() => goTo(selectedClass ? 'request' : 'browse')} />
        );
      case 'auth':
        return <AuthPage adminOnly onBack={() => goTo('browse')} />;
      case 'dashboard':
        if (authLoading || roleLoading) {
          return (
            <div className="flex justify-center py-24 text-stone-500">
              <Loader2 className="w-8 h-8 animate-spin" />
            </div>
          );
        }
        if (!user) return <AuthPage adminOnly onBack={() => goTo('browse')} />;
        if (!isAdmin && !ownedStoreId) {
          return (
            <section className="mx-auto max-w-xl space-y-4 px-4 py-12">
              <p role="alert" className="text-stone-700">{t(roleError ? 'admin.roleError' : 'admin.staffOnly')}</p>
              {isMember && (
                <button type="button" onClick={() => goTo('student-account')} className="font-semibold text-teal-700 underline">
                  {t('student.account')}
                </button>
              )}
            </section>
          );
        }
        return isAdmin
          ? <Suspense fallback={<PanelLoading />}><AdminDashboard
              onBack={() => {
                clearFilters();
                setBrowseMode('home');
                setLayout('list');
                goTo('browse');
                void fetchClasses();
              }}
              onPublicationChanged={() => void fetchClasses(true)}
              publicReviews={reviewsLoaded && !reviewsFailed ? reviews : null}
            /></Suspense>
          : <Suspense fallback={<PanelLoading />}><StudioOwnerDashboard onBack={() => goTo('browse')} /></Suspense>;
      default:
        return renderHome();
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-stone-50 text-stone-900">
      {!(view === 'dashboard' && isAdmin && !reviewCode) && <Header
        onLogoClick={() => {
          schoolAccountOrigin.current = null;
          clearFilters();
          setBrowseMode('home');
          setLayout('list');
          goTo('browse');
        }}
        onAdminClick={handleAccountClick}
        showAdmin={!reviewCode && view === 'browse' && browseMode === 'home'}
        onMemberClick={() => goTo(isMember ? 'student-account' : 'student-auth')}
        onHowItWorks={() => {
          setView('browse');
          setScrollToResults('how-it-works');
        }}
        onListSchool={openListing}
      />}
      <main className={`flex-1 ${!reviewCode && view === 'detail' ? detailBackground : ''}`}>{reviewCode && !reviewOpened.current ? (reviewContext === undefined || reviewSchoolKey
        ? <p role="status" className="p-6 text-center">{t('student.loading')}</p>
        : <div className="mx-auto my-12 max-w-lg space-y-3 rounded-2xl border bg-white p-6">
          <p role="alert">{t('reviews.linkError')}</p>
          <button type="button" className="text-sm font-semibold text-teal-800 underline" onClick={closeReview}>{t('reviews.back')}</button>
        </div>) : <Suspense fallback={<PanelLoading />}>{renderView()}</Suspense>}</main>
      {!reviewCode && view === 'browse' && browseMode === 'home' && !listingOpen && (
        <ClassRecommendations classes={classes} onOpenClass={handleSelectClass} onSelect={(category) => {
          clearFilters();
          setFilterCategory(category);
          setLayout('list');
          browseResults('classes');
        }} />
      )}
      {!(view === 'dashboard' && isAdmin && !reviewCode) && <Footer />}
      {listingOpen && <Suspense fallback={<PanelLoading />}>
        <StudioListingModal open={listingOpen} onClose={() => setListingOpen(false)} />
      </Suspense>}
    </div>
  );
}

function App() {
  const params = new URLSearchParams(window.location.search);
  const partnerPortal = window.location.hostname === 'schools.bookaclass.gr'
    || (import.meta.env.DEV && params.get('portal') === 'schools');
  if (!partnerPortal && params.has('school-partner-agreement')) {
    return <I18nProvider><CookieConsentProvider>
      <Suspense fallback={<PanelLoading />}><SchoolPartnerAgreement /></Suspense>
      <Footer forSchools />
    </CookieConsentProvider></I18nProvider>;
  }
  return (
    <I18nProvider>
      <CookieConsentProvider>
      <AuthProvider>
        <AccessibilityProvider>
          {partnerPortal ? <Suspense fallback={<PanelLoading />}><PartnerPortal /></Suspense> : <AppContent />}
        </AccessibilityProvider>
      </AuthProvider>
      </CookieConsentProvider>
    </I18nProvider>
  );
}

export default App;
