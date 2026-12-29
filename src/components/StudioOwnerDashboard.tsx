import { schoolCategories } from '@/lib/schoolCategories';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { Plus, Pencil, Trash2, Loader2, ArrowLeft, Building2, ImagePlus, Users, Eye, ChevronRight, MapPin, ArrowUpDown } from 'lucide-react';
import { groupClassSchedules } from '@/lib/classCardGroups';
import { supabase, STORE_DISPLAY_FIELDS, type ClassItem, type Store, type Teacher } from '@/lib/supabase';
import { useI18n } from '@/lib/i18nContext';
import { formatQualifications } from '@/lib/teacherFields';
import { useAuth } from '@/lib/authContext';
import { isClassFull, isUnlimitedCapacity } from '@/lib/availability';
import { formatWeeklyScheduleLines } from '@/lib/scheduleDisplay';
import { localizeLessonCost } from '@/lib/listingForm';
import { StudioFormModal } from '@/components/StudioFormModal';
import { TeacherFormModal } from '@/components/TeacherFormModal';
import { OwnerClassEditor } from '@/components/OwnerClassEditor';
import { TeacherStatusBadge } from '@/components/TeacherStatusBadge';
import { BookaclassShareButton } from '@/components/BookaclassShareButton';
import { OwnerBookingLinks } from '@/components/OwnerBookingLinks';
import { OwnerSchoolPhotosModal } from '@/components/OwnerSchoolPhotosModal';
import { normalizeSchoolReviews, type SchoolReview } from '@/lib/schoolReviews';
import { SchoolReviewRating } from '@/components/SchoolReviews';
import { OwnerLocationSidebar } from '@/components/OwnerLocationSidebar';
import { OwnerGuideLink } from '@/components/OwnerGuide';
import { SchoolProfileOverview } from '@/components/SchoolProfileOverview';
import { locatedSchool, schoolPhotos } from '@/lib/schoolGroups';
import { OwnerPreviewLessons } from '@/components/OwnerPreviewLessons';
import { OwnerLessonCalendar } from '@/components/OwnerLessonCalendar';
import type { CalendarLesson } from '@/lib/ownerCalendar';

type Props = {
  onBack: () => void;
  embedded?: boolean;
  onOpenBookings?: () => void;
  onOpenSupport?: () => void;
  onOpenGuide?: () => void;
};

type BranchLesson = Pick<ClassItem, 'id' | 'store_id' | 'title' | 'weekly_schedule' | 'published_at'> & {
  last_attended_start: string | null;
  completed: boolean;
  reviewed: boolean;
};

export function StudioOwnerDashboard(props: Props) {
  const { ownedStoreId } = useAuth();
  const [selection, setSelection] = useState<{ primary: string; selected: string } | null>(null);
  const managedStoreId = selection?.primary === ownedStoreId ? selection.selected : ownedStoreId;
  return <OwnerLocationDashboard key={`${ownedStoreId}:${managedStoreId}`} {...props}
    managedStoreId={managedStoreId}
    onManageSchool={id => {
      if (!ownedStoreId) return;
      setSelection({ primary: ownedStoreId, selected: id });
      requestAnimationFrame(() => {
        document.getElementById('owner-school-navigation')?.scrollIntoView({ block: 'start', behavior: 'auto' });
      });
    }} />;
}

function OwnerLocationDashboard({ onBack, embedded = false, onOpenBookings, onOpenSupport, onOpenGuide, managedStoreId, onManageSchool }: Props & {
  managedStoreId: string | null;
  onManageSchool: (id: string) => void;
}) {
  const { user, signOut, signingOut, ownedStoreId: primaryStoreId } = useAuth();
  const ownedStoreId = managedStoreId ?? primaryStoreId;
  const { t, tArea, tCat, lang } = useI18n();
  const el = lang === 'el';
  const [classes, setClasses] = useState<ClassItem[] | null>(null);
  const [pendingBookings, setPendingBookings] = useState<number | null>(null);
  const [teachersUnavailable, setTeachersUnavailable] = useState(false);
  const [store, setStore] = useState<Store | null>(null);
  const [branchLessons, setBranchLessons] = useState<BranchLesson[] | null>(null);
  const [branches, setBranches] = useState<Pick<Store, 'id' | 'name' | 'area' | 'address' | 'published_at'>[] | null>(null);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [ownerReviews, setOwnerReviews] = useState<SchoolReview[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [studioFormMode, setStudioFormMode] = useState<'profile' | 'add-class' | null>(null);
  const [showPhotosForm, setShowPhotosForm] = useState(false);
  const [showBranchRequest, setShowBranchRequest] = useState(false);
  const [editingAvailability, setEditingAvailability] = useState<string | null>(null);
  const [removingClassId, setRemovingClassId] = useState<string | null>(null);
  const [ownerClassesTab, setOwnerClassesTab] = useState<'classes' | 'prices'>('classes');
  const [showTeacherForm, setShowTeacherForm] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLesson, setPreviewLesson] = useState<ClassItem | null>(null);
  const [orderRequest, setOrderRequest] = useState(0);
  const canReorderCards = Boolean(classes && (
    groupClassSchedules(classes.filter((lesson) => lesson.published_at)).length > 1 ||
    groupClassSchedules(classes.filter((lesson) => !lesson.published_at)).length > 1
  ));
  const calendarLessons = useMemo<CalendarLesson[]>(() => [
    ...(classes ?? []),
    ...(branchLessons ?? []).map((lesson) => ({
      ...lesson,
      location: branches?.find((branch) => branch.id === lesson.store_id)?.name,
    })),
  ], [classes, branchLessons, branches]);

  const fetchData = useCallback(async () => {
    if (!ownedStoreId) return;
    setLoading(true);
    setError(null);
    const [storeRes, classesRes, teachersRes, bookingsRes, branchesRes, branchLessonsRes] = await Promise.all([
      supabase.from('stores').select(STORE_DISPLAY_FIELDS).eq('id', ownedStoreId).maybeSingle(),
      supabase.from('classes').select('*').eq('store_id', ownedStoreId).is('archived_at', null).order('title'),
      supabase.from('teachers').select('*').eq('store_id', ownedStoreId).order('created_at', { ascending: true }),
      supabase.rpc('partner_list_bookings', { target_store: ownedStoreId }),
      supabase.rpc('owner_list_school_branches', { target_store: ownedStoreId }),
      supabase.rpc('owner_list_branch_lesson_activity', { target_store: ownedStoreId }),
    ]);
    if (storeRes.error) setError(t('owner.loadError'));
    setStore(storeRes.data as Store | null);
    setBranchLessons(branchLessonsRes.error ? null : branchLessonsRes.data ?? []);
    setBranches(branchesRes.error ? null : branchesRes.data ?? []);
    setClasses(classesRes.error ? null : classesRes.data);
    setTeachersUnavailable(Boolean(teachersRes.error));
    setTeachers((teachersRes.data ?? []) as Teacher[]);
    const reviewStoreIds = [ownedStoreId, ...(branchesRes.data ?? []).map((branch: { id: string }) => branch.id)];
    const reviewsRes = await supabase.from('school_reviews')
      .select('id,store_id,class_id,author_name,rating,comment,hidden,created_at,class:classes!school_reviews_class_id_fkey(title)')
      .in('store_id', reviewStoreIds).eq('hidden', false).order('created_at', { ascending: false });
    setOwnerReviews(reviewsRes.error ? null : normalizeSchoolReviews(reviewsRes.data));
    setPendingBookings(bookingsRes.error ? null : (bookingsRes.data ?? []).filter((row: { status: string }) => row.status === 'pending').length);
    setLoading(false);
  }, [ownedStoreId, t]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const showFlash = (msg: string) => {
    setFlash(msg);
    setTimeout(() => setFlash(null), 3000);
  };

  const saveCardOrder = async (groups: string[][]) => {
    if (!ownedStoreId) return false;
    const { error: saveError } = await supabase.rpc('owner_save_lesson_card_order', {
      p_store_id: ownedStoreId, p_groups: groups,
    });
    if (saveError) return false;
    const ranks = new Map(groups.flatMap((group, index) => group.map(id => [id, index] as const)));
    setClasses(current => current?.map(lesson => ({ ...lesson, card_sort_order: ranks.get(lesson.id) ?? lesson.card_sort_order })) ?? null);
    return true;
  };

  const removeClass = async (item: ClassItem) => {
    if (removingClassId || !window.confirm(el
      ? `Να αφαιρεθεί το μάθημα «${item.title}»; Οι υπάρχουσες κρατήσεις θα διατηρηθούν.`
      : `Remove “${item.title}”? Existing bookings will be retained.`)) return;
    setRemovingClassId(item.id);
    try {
      const { data, error: removeError } = await supabase.rpc('owner_archive_class', { p_class_id: item.id });
      if (removeError || !data) throw removeError ?? new Error('Removal failed');
      setClasses((current) => current?.filter((row) => row.id !== item.id) ?? null);
      setEditingAvailability(null);
      showFlash(el ? 'Το μάθημα αφαιρέθηκε.' : 'Class removed.');
      void fetchData();
    } catch {
      window.alert(el ? 'Δεν αφαιρέθηκε το μάθημα. Ελέγξτε το εβδομαδιαίο πρόγραμμα ή επικοινωνήστε με την υποστήριξη.'
        : 'Could not remove the class. Check the weekly schedule or contact support.');
    } finally {
      setRemovingClassId(null);
    }
  };

  const handleDeleteTeacher = async (teacher: Teacher) => {
    if (!confirm(t('teachers.confirmDelete'))) return;
    const { data, error: deleteError } = await supabase.from('teachers').delete().eq('id', teacher.id).select('id');
    if (deleteError || !data || data.length === 0) {
      setError(t('teachers.saveError'));
      return;
    }
    setTeachers((prev) => prev.filter((x) => x.id !== teacher.id));
    showFlash(t('teachers.deleted'));
  };

  const closeTeacherForm = () => {
    setShowTeacherForm(false);
    setEditingTeacher(null);
  };

  const onTeacherSaved = () => {
    closeTeacherForm();
    fetchData();
    showFlash(t('teachers.saved'));
  };

  if (previewOpen && store) {
    return <div className="min-h-[calc(100vh-4rem)] bg-gradient-to-br from-[#eef9f4] via-[#e5f5ee] to-[#dcefe7]">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={() => { setPreviewOpen(false); setPreviewLesson(null); setOrderRequest(0); window.scrollTo({ top: 0 }); }}
            className="inline-flex items-center gap-2 rounded-lg border border-teal-200 bg-white px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {el ? 'Επιστροφή στην καρτέλα' : 'Back to dashboard'}
          </button>
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-teal-900">
            <Eye className="h-4 w-4" aria-hidden="true" />
            {el ? 'Προεπισκόπηση προφίλ σχολής · Ορατή μόνο σε εσάς' : 'School profile preview · Visible only to you'}
          </span>
        </div>
        {!previewLesson && canReorderCards && <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 p-4">
          <p className="text-sm text-teal-900">{el ? 'Αλλάξτε τη σειρά με την οποία εμφανίζονται τα μαθήματά σας στους επισκέπτες.' : 'Change the order in which visitors see your lesson cards.'}</p>
          <button type="button" onClick={() => {
            setOrderRequest((value) => value + 1);
            document.getElementById('preview-lessons-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }} className="inline-flex items-center gap-2 rounded-lg border border-teal-300 bg-white px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-100">
            <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
            {el ? 'Αλλαγή σειράς καρτών' : 'Reorder cards'}
          </button>
        </div>}
        {!previewLesson && <SchoolProfileOverview school={store} location={locatedSchool([store])}
          photos={schoolPhotos([store])} description={store.description?.trim()} />}
        {classes === null ? <p role="alert" className="text-sm text-rose-700">
          {el ? 'Δεν ήταν δυνατή η φόρτωση μαθημάτων.' : 'Could not load classes.'}
        </p> : <OwnerPreviewLessons classes={classes} store={store} reviews={ownerReviews} onSaveOrder={saveCardOrder} orderRequest={orderRequest}
          selected={previewLesson} onSelect={(lesson) => { setPreviewLesson(lesson); window.scrollTo({ top: 0 }); }} />}
      </div>
    </div>;
  }

  return (
    <div className={embedded ? undefined : 'min-h-[calc(100vh-4rem)] bg-stone-50'}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div id="owner-school-navigation" className={`mb-3 flex scroll-mt-3 flex-wrap items-center justify-between gap-3 ${primaryStoreId && ownedStoreId !== primaryStoreId ? 'sticky top-0 z-30 rounded-xl border border-teal-300 bg-teal-50 p-3 shadow-sm' : ''}`}>
          <div className="flex flex-wrap items-center gap-3">

          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-500 hover:text-teal-600 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> {t('admin.backToSite')}
          </button>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-stone-400 hidden sm:block">{user?.email}</span>
            <button
              onClick={signOut}
              disabled={signingOut}
              className="px-3 py-1.5 rounded-lg border border-stone-200 text-sm font-semibold text-stone-600 hover:border-rose-300 hover:text-rose-600 transition-colors"
            >
              {t(signingOut ? 'auth.signingOut' : 'auth.signOut')}
            </button>
          </div>
          {primaryStoreId && ownedStoreId !== primaryStoreId && <p className="w-full text-xs font-medium text-teal-900">
            {el ? 'Διαχείριση παραρτήματος' : 'Branch management'}{store ? ` · ${store.name}` : ''}
          </p>}
        </div>
        {!loading && store && <div className="mb-4 lg:hidden">
          <OwnerLessonCalendar lessons={calendarLessons} el={el} compact incomplete={classes === null || branchLessons === null} />
        </div>}

        {flash && (
          <div role="status" className="mb-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-medium">
            {flash}
          </div>
        )}

        {error && (
          <div className="mb-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-20 text-stone-400">
            <Loader2 className="w-8 h-8 animate-spin" />
          </div>
        ) : !store ? (
          <div className="text-center py-16 text-stone-400">
            {error ? <button type="button" onClick={fetchData} className="rounded-lg border px-4 py-2 text-sm font-medium text-teal-800">
              {el ? 'Δοκίμασε ξανά' : 'Try again'}
            </button> : <p className="text-sm">{t('owner.noStudio')}</p>}
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="contents lg:block lg:min-w-0 lg:space-y-10">
            <section className="order-1 flex flex-wrap items-center gap-x-3 gap-y-3 rounded-2xl border border-stone-200 bg-white p-3 sm:px-4">
              <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-teal-50 text-teal-700">
                {store.image_url ? (
                  <img src={store.image_url} alt="" className="h-full w-full object-cover" />
                ) : <Building2 className="h-7 w-7" aria-hidden="true" />}
              </div>
              <div className="min-w-0 flex-[1_1_14rem]">
                <h1 title={store.name} className="overflow-x-auto whitespace-nowrap text-xl font-bold text-stone-900 sm:text-2xl">{store.name}</h1>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-2">
                <p className="min-w-0 text-sm text-stone-600" title={[schoolCategories(store.category, store.categories).map((category) => tCat(category)).join(' / '), tArea(store.area), store.address].filter(Boolean).join(" | ")}>{[schoolCategories(store.category, store.categories).map((category) => tCat(category)).join(' / '), tArea(store.area), store.address].filter(Boolean).join(' · ')}</p>
            {primaryStoreId && ownedStoreId !== primaryStoreId && <button type="button" onClick={() => onManageSchool(primaryStoreId)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800">
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />{el ? 'Επιστροφή στην κύρια σχολή' : 'Back to main school'}
            </button>}
                </div>
              </div>
              <div className="grid w-full max-w-full grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap xl:ms-auto xl:w-auto xl:shrink-0">
              <button type="button" onClick={() => setShowPhotosForm(true)}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-teal-200 px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50">
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                {el ? '\u03a0\u03c1\u03bf\u03c3\u03b8\u03ae\u03ba\u03b7 \u03c6\u03c9\u03c4\u03bf\u03b3\u03c1\u03b1\u03c6\u03b9\u03ce\u03bd' : 'Add photos'}
              </button>
              <button type="button" onClick={() => setStudioFormMode('profile')}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-teal-200 px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50">
                <Pencil className="h-4 w-4" aria-hidden="true" />
                {el ? '\u0395\u03c0\u03b5\u03be\u03b5\u03c1\u03b3\u03b1\u03c3\u03af\u03b1 \u03c0\u03c1\u03bf\u03c6\u03af\u03bb' : 'Edit profile'}
              </button>
              <button type="button" onClick={() => { setPreviewOpen(true); window.scrollTo({ top: 0 }); }}
                className="col-span-2 inline-flex items-center justify-center gap-2 rounded-lg border-2 border-teal-600 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-900 ring-2 ring-teal-100 hover:bg-teal-100 sm:text-sm">
                <Eye className="h-4 w-4" aria-hidden="true" />
                {el ? 'Προεπισκόπηση & διάταξη καρτών' : 'Preview & card layout'}
              </button>
              </div>
              {canReorderCards && <p className="basis-full rounded-lg border-l-4 border-teal-600 bg-teal-50 px-3 py-2 text-sm text-teal-900">
                {el ? 'Στην προεπισκόπηση μπορείτε να αλλάξετε τη σειρά των καρτών μαθημάτων σας.' : 'In the preview you can change the order of your lesson cards.'}
              </p>}
            </section>

            <OwnerBookingLinks storeId={store.id} el={el} />
            <div className="order-3 space-y-10 lg:order-none">
            {(branches === null || branches.length > 0) && (
              <details className="group rounded-2xl border border-teal-100 bg-white p-4 sm:p-5">
                <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg text-lg font-bold text-stone-900 [&::-webkit-details-marker]:hidden">
                  <ChevronRight className="h-5 w-5 shrink-0 text-teal-700 transition-transform group-open:rotate-90" aria-hidden="true" />
                  <span>{el ? 'Παραρτήματα' : 'Branches'}</span>
                  {branches && <span className="text-sm font-medium text-stone-500">({branches.length})</span>}
                </summary>
                {branches === null ? (
                  <p role="status" className="mt-2 text-sm text-stone-600">{el
                    ? 'Δεν φορτώθηκαν τα παραρτήματα της σχολής.'
                    : 'Could not load school branches.'}</p>
                ) : (
                  <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                    {branches.map((branch) => {
                      const lessons = branchLessons?.filter((lesson) => lesson.store_id === branch.id);
                      return (
                      <li key={branch.id} className="rounded-xl border border-stone-200 p-3">
                        <p className="font-semibold">{branch.name}</p>
                        <button type="button" onClick={() => onManageSchool(branch.id)}
                          className="mt-2 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800">
                          <Pencil aria-hidden="true" className="h-4 w-4" />{el ? 'Διαχείριση μαθημάτων' : 'Manage classes'}
                        </button>
                        <p className="mt-1 break-words text-sm text-stone-600">
                          {[tArea(branch.area), branch.address].filter(Boolean).join(' · ')}
                        </p>
                        <p className="mt-1 text-xs text-stone-600">{branch.published_at
                          ? (el ? 'Δημοσιευμένο' : 'Published')
                          : (el ? 'Αδημοσίευτο' : 'Unpublished')}</p>
                        {lessons?.length ? (
                          <ul className="mt-3 space-y-2 border-t border-stone-100 pt-2">
                            {lessons.map((lesson) => (
                              <li key={lesson.id} className="text-sm">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="font-medium">{lesson.title}</p>
                                  <span className={`rounded px-2 py-0.5 text-xs ${lesson.published_at ? 'bg-teal-100 text-teal-900' : 'bg-stone-100 text-stone-700'}`}>
                                    {lesson.published_at ? (el ? 'Δημοσιευμένο μάθημα' : 'Published class') : (el ? 'Αδημοσίευτο μάθημα' : 'Unpublished class')}
                                  </span>
                                </div>
                                {formatWeeklyScheduleLines(lesson.weekly_schedule ?? '', t).map((line, index) => (
                                  <p key={index} className="text-stone-600">{line}</p>
                                ))}
                                {lesson.last_attended_start ? (
                                  <div className="mt-2">
                                    <p className="text-xs text-stone-600">
                                      {el ? 'Τελευταία καταγεγραμμένη παρουσία' : 'Last recorded attendance'} ·{' '}
                                      {new Intl.DateTimeFormat(el ? 'el-GR' : 'en-GB', {
                                        dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Athens',
                                      }).format(new Date(lesson.last_attended_start))}
                                    </p>
                                    <div className="mt-1 flex flex-wrap gap-1">
                                      <span className="rounded bg-teal-100 px-2 py-0.5 text-xs text-teal-900">{el ? 'Παρευρέθηκε' : 'Attended'}</span>
                                      {lesson.completed && <span className="rounded bg-teal-100 px-2 py-0.5 text-xs text-teal-900">{el ? 'Ολοκληρώθηκε' : 'Completed'}</span>}
                                      {lesson.reviewed && <span className="rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-900">{el ? 'Υποβλήθηκε αξιολόγηση' : 'Review submitted'}</span>}
                                    </div>
                                  </div>
                                ) : <p className="mt-1 text-xs text-stone-600">{el ? 'Καμία καταγεγραμμένη παρουσία ακόμα' : 'No attendance recorded yet'}</p>}
                              </li>
                            ))}
                          </ul>
                        ) : <p className="mt-2 text-sm text-stone-600">{lessons
                          ? (el ? 'Δεν έχουν καταχωριστεί μαθήματα.' : 'No classes listed.')
                          : (el ? 'Δεν φορτώθηκαν τα μαθήματα.' : 'Could not load classes.')}</p>}
                      </li>
                      );
                    })}
                  </ul>
                )}
              </details>
            )}

            <section aria-label={el ? 'Σύνοψη σχολής' : 'School overview'} className="grid grid-cols-3 gap-2 sm:gap-3">
              {([
                [el ? 'Αιτήματα σε αναμονή' : 'Pending bookings', pendingBookings, onOpenBookings],
                [el ? 'Δημοσιευμένα μαθήματα' : 'Published classes', classes?.filter((item) => item.published_at).length],
                [el ? 'Διαθέσιμα μαθήματα' : 'Available classes', classes?.filter((item) => item.published_at && !isClassFull(item)).length],
              ] as const).map(([label, count, onOpen]) => (
                typeof onOpen === 'function' ? (
                  <button type="button" key={label} onClick={onOpen} className="flex min-w-0 flex-col items-start rounded-xl border border-teal-100 bg-teal-50 p-2 text-left hover:border-teal-300 focus-visible:outline focus-visible:outline-teal-700 sm:rounded-2xl sm:p-4">
                    <p className="text-xl font-bold text-teal-800 sm:text-2xl">{count ?? '—'}</p>
                    <p className="mt-1 break-words text-[11px] font-medium leading-tight text-teal-950 sm:text-sm">{label}</p>
                    <span className="mt-1 inline-block break-words text-[11px] font-semibold leading-tight text-teal-800 underline sm:text-xs">{el ? 'Προβολή κρατήσεων' : 'View bookings'}</span>
                  </button>
                ) : (
                <div key={label} className="min-w-0 rounded-xl border border-teal-100 bg-teal-50 p-2 sm:rounded-2xl sm:p-4">
                  <p className="text-xl font-bold text-teal-800 sm:text-2xl">{count ?? '—'}</p>
                  <p className="mt-1 break-words text-[11px] font-medium leading-tight text-teal-950 sm:text-sm">{label}</p>
                </div>
                )
              ))}
            </section>

            <section>
              <div className="mb-4 flex flex-wrap items-stretch gap-1 border-b border-teal-100 sm:gap-2">
                <button type="button" onClick={() => setStudioFormMode('add-class')}
                  className="inline-flex shrink-0 items-center gap-1 self-center rounded-lg border border-teal-200 bg-white px-2 py-2 text-xs sm:gap-2 sm:px-3 sm:text-sm font-semibold text-teal-800 hover:bg-teal-50">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {t('lf.addLesson').replace(/^\+\s*/, '')}
                </button>
                <div role="tablist" aria-label={t('owner.tabClasses') + ' / ' + t('owner.tabPrices')} className="flex min-w-0 items-stretch gap-1 sm:gap-2">
                  {(['classes', 'prices'] as const).map((tab) => (
                    <button key={tab} type="button" role="tab" aria-selected={ownerClassesTab === tab}
                      onClick={() => { setOwnerClassesTab(tab); setEditingAvailability(null); }}
                      className={`-mb-px rounded-t-xl border px-1.5 py-2.5 text-xs sm:px-4 sm:text-sm font-semibold transition-colors ${ownerClassesTab === tab
                        ? 'border-teal-200 border-b-white bg-white text-teal-800'
                        : 'border-transparent text-stone-600 hover:bg-white/70 hover:text-teal-800'}`}>
                      {tab === 'classes' ? t('owner.tabClasses') : t('owner.tabPrices')}
                    </button>
                  ))}
                </div>
                {ownedStoreId === primaryStoreId && <button type="button" onClick={() => setShowBranchRequest(true)}
                  className="inline-flex shrink-0 items-center gap-1.5 self-center rounded-lg border border-teal-200 bg-white px-2 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-50 sm:px-3 sm:text-sm">
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  {el ? 'Προσθήκη παραρτήματος' : 'Add branch'}
                </button>}
              </div>


              {!classes ? <p role="alert" className="rounded-xl border bg-white p-4 text-sm">
                {el ? '\u0394\u03b5\u03bd \u03bc\u03c0\u03cc\u03c1\u03b5\u03c3\u03b1\u03bd \u03bd\u03b1 \u03c6\u03bf\u03c1\u03c4\u03c9\u03b8\u03bf\u03cd\u03bd \u03c4\u03b1 \u03bc\u03b1\u03b8\u03ae\u03bc\u03b1.' : 'The school classes could not be loaded.'}
              </p> : classes.length === 0 ? <p className="rounded-xl border bg-white p-4 text-sm">
                {el ? '\u0394\u03b5\u03bd \u03c5\u03c0\u03ac\u03c1\u03c7\u03bf\u03c5\u03bd \u03bc\u03b1\u03b8\u03ae\u03bc\u03b1\u03c4\u03b1 \u03b1\u03ba\u03cc\u03bc\u03b7.' : 'There are no classes yet.'}
              </p> : ownerClassesTab === 'classes' ? (
                <ul className="grid gap-3">
                  {classes.map((item) => {
                    const open = editingAvailability === item.id;
                    const full = isClassFull(item);
                    const schedule = formatWeeklyScheduleLines(item.weekly_schedule ?? '', t).join(' | ');
                    const places = full ? t('waitlist.full') : isUnlimitedCapacity(item.capacity) ? t('sched.unlimited')
                      : `${item.capacity} ${item.capacity === 1 ? t('owner.placeAvailable') : t('owner.placesAvailable')}`;
                    return (
                      <li key={item.id} className="rounded-2xl border border-stone-200 bg-white p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="font-semibold">{item.title}</h3>
                            {item.group_max_size != null && <p className="text-xs text-teal-800">{el ? `Group έως ${item.group_max_size} άτομα` : `Group up to ${item.group_max_size} people`}</p>}
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-stone-600">
                              {schedule && <span>{schedule}</span>}
                              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${full ? 'bg-rose-50 text-rose-800' : 'bg-teal-50 text-teal-800'}`}>
                                {places}
                              </span>
                              {!item.published_at && <span className="text-xs">{el ? '\u039c\u03b7 \u03b4\u03b7\u03bc\u03bf\u03c3\u03b9\u03b5\u03c5\u03bc\u03ad\u03bd\u03bf' : 'Unpublished'}</span>}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                          <button type="button" aria-expanded={open} aria-controls={`class-changes-${item.id}`}
                            onClick={() => setEditingAvailability(open ? null : item.id)}
                            className="rounded-lg border border-stone-200 px-3 py-2 text-sm font-medium text-teal-800 hover:bg-teal-50">
                            {open ? t('owner.closeChanges') : t('owner.editClass')}
                          </button>
                          <button type="button" disabled={removingClassId !== null} onClick={() => void removeClass(item)}
                            aria-label={el ? `Αφαίρεση μαθήματος ${item.title}` : `Remove class ${item.title}`}
                            title={el ? 'Αφαίρεση μαθήματος' : 'Remove class'}
                            className="grid h-9 w-9 place-items-center rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-rose-600 disabled:opacity-50">
                            {removingClassId === item.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                          </button>
                          </div>
                        </div>
                        {open && <div id={`class-changes-${item.id}`} className="mt-3 border-t border-stone-100 pt-3">
                          <OwnerClassEditor mode="schedule" item={item} schoolDescription={store.description} schoolName={store.name} teachers={teachers} onSaved={(updates, schoolSchedule) => {
                            if (schoolSchedule !== undefined) setStore((current) => current ? { ...current, weekly_schedule: schoolSchedule } : current);
                            setClasses((current) => current?.map((row) => row.id === item.id ? { ...row, ...updates } : row) ?? null);
                            setEditingAvailability(null);
                            showFlash(t('owner.classUpdated'));
                          }} />
                        </div>}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <ul className="grid gap-3">
                  {classes.map((item) => {
                    const open = editingAvailability === item.id;
                    const schedule = formatWeeklyScheduleLines(item.weekly_schedule ?? '', t).join(' | ');
                    const currentPrice = localizeLessonCost(item.schedule_cost || String(item.price_eur), t);
                    return (
                      <li key={item.id} className="rounded-2xl border border-stone-200 bg-white p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="font-semibold">{item.title}</h3>
                            {item.group_max_size != null && <p className="text-xs text-teal-800">{el ? `Group έως ${item.group_max_size} άτομα` : `Group up to ${item.group_max_size} people`}</p>}
                            {schedule && <p className="mt-1 text-sm text-stone-600">{schedule}</p>}
                            <p className="mt-1 text-sm font-semibold text-teal-800">{currentPrice}</p>
                          </div>
                          <button type="button" aria-expanded={open} aria-controls={`class-price-${item.id}`}
                            onClick={() => setEditingAvailability(open ? null : item.id)}
                            className="rounded-lg border border-stone-200 px-3 py-2 text-sm font-medium text-teal-800 hover:bg-teal-50">
                            {open ? t('owner.closeChanges') : t('owner.changePrice')}
                          </button>
                        </div>
                        {open && <div id={`class-price-${item.id}`} className="mt-3 border-t border-stone-100 pt-3">
                          <OwnerClassEditor mode="price" item={item} schoolName={store.name} teachers={teachers} onSaved={(updates, schoolSchedule) => {
                            if (schoolSchedule !== undefined) setStore((current) => current ? { ...current, weekly_schedule: schoolSchedule } : current);
                            setClasses((current) => current?.map((row) => row.id === item.id ? { ...row, ...updates } : row) ?? null);
                            setEditingAvailability(null);
                            showFlash(t('owner.priceUpdated'));
                          }} />
                        </div>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <details className="rounded-xl border border-stone-200 bg-white p-4">
              <summary className="cursor-pointer text-sm font-semibold text-teal-800">
                {t('reviews.title')}{ownerReviews && ` (${ownerReviews.length})`}
              </summary>
              <div className="mt-4">
                {ownerReviews === null ? (
                  <p role="alert" className="text-sm text-rose-700">{t('reviews.error')}</p>
                ) : ownerReviews.length === 0 ? (
                  <p className="text-sm text-stone-500">{t('reviews.empty')}</p>
                ) : (
                  <>
                    <SchoolReviewRating ratings={ownerReviews.map((review) => review.rating)} />
                    <ul className="mt-2 divide-y divide-stone-100">
                      {ownerReviews.map((review) => (
                        <li key={review.id} className="py-3 text-sm">
                          <div className="flex flex-wrap items-center gap-2">
                            <strong>{review.author_name}</strong>
                            <span className="text-amber-800">★ {review.rating} / 5</span>
                            <time className="text-xs text-stone-400" dateTime={review.created_at}>
                              {new Date(review.created_at).toLocaleDateString(el ? 'el-GR' : 'en-US')}
                            </time>
                          </div>
                          <p className="mt-1 text-xs text-stone-500">
                            {review.class?.title ? `${t('reviews.classLabel')}: ${review.class.title}` : t('reviews.schoolLabel')}
                          </p>
                          {review.comment && <p className="mt-1 whitespace-pre-wrap break-words text-stone-700">{review.comment}</p>}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </details>

            <details className="rounded-xl border border-stone-200 bg-white p-4">
              <summary className="cursor-pointer text-sm font-semibold text-teal-800">
                {t('owner.teachersSection')}{!teachersUnavailable && ` (${teachers.length})`}
              </summary>
              <div className="mb-3 mt-4 flex justify-end">
                <button
                  onClick={() => { setEditingTeacher(null); setShowTeacherForm(true); }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 transition-colors"
                >
                  <Plus className="w-4 h-4" /> {t('teachers.add')}
                </button>
              </div>

              {teachersUnavailable ? <p className="rounded-xl border bg-white p-4 text-sm text-stone-600">
                {t('teachers.loadError')}
              </p> : teachers.length === 0 ? (
                <div className="flex flex-col items-center text-center py-16 text-stone-400 bg-white rounded-2xl border border-dashed border-stone-300">
                  <Users className="w-8 h-8 mb-3" />
                  <p className="text-sm">{t('teachers.empty')}</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {teachers.map((teacher) => (
                    <div key={teacher.id} className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden flex">
                      <div className="w-24 flex-shrink-0 bg-stone-100">
                        {teacher.photo_url ? (
                          <img src={teacher.photo_url} alt={teacher.name} className="w-full h-full object-cover" />
                        ) : null}
                      </div>
                      <div className="flex-1 p-3.5 flex flex-col justify-between min-w-0">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-sm font-bold text-stone-900 leading-tight truncate">{teacher.name}</h3>
                            <TeacherStatusBadge status={teacher.status} />
                          </div>
                          {(teacher.academic_status || teacher.other_qualification) && (
                            <p className="text-xs text-stone-600 mt-1 truncate">{formatQualifications(teacher.academic_status, t, teacher.other_qualification)}</p>
                          )}
                          {teacher.experience && (
                            <p className="text-xs text-stone-600 mt-1 line-clamp-2">{teacher.experience}</p>
                          )}
                          <p className="text-xs text-stone-500 mt-0.5">
                            {t('teachers.experienceYears', { n: teacher.experience_years })} · {teacher.age_max !== null ? t('teachers.ageRange', { min: teacher.age_min, max: teacher.age_max }) : t('teachers.agePlus', { min: teacher.age_min })}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 mt-2">
                          <button
                            onClick={() => { setEditingTeacher(teacher); setShowTeacherForm(true); }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-600 hover:bg-stone-100 transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" /> {t('admin.edit')}
                          </button>
                          <button
                            onClick={() => handleDeleteTeacher(teacher)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-500 hover:bg-rose-50 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> {t('admin.deleteClass')}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </details>

            <div className="hidden text-center text-teal-800 lg:block lg:text-left">
              <BookaclassShareButton label={el ? 'Πρότεινέ μας!' : 'Spread the word'} />
            </div>
            </div>
            </div>
            <div className="order-4 min-w-0 space-y-4 lg:order-none lg:sticky lg:top-4 lg:self-start">
              {onOpenGuide && <div className="hidden lg:block"><OwnerGuideLink el={el} onOpen={onOpenGuide} /></div>}
              <div className="hidden lg:block">
                <OwnerLessonCalendar lessons={calendarLessons} el={el} incomplete={classes === null || branchLessons === null} />
              </div>
              <OwnerLocationSidebar key={store.id} store={store} el={el} onOpenSupport={onOpenSupport} onSaved={(point) => {
                setStore((current) => current ? { ...current, ...point } : current);
              }} />
            </div>
            <div className="order-5 text-center text-teal-800 lg:hidden">
              <BookaclassShareButton label={el ? 'Προτείνε μας!' : 'Spread the word'} />
            </div>
          </div>
        )}
      </div>

      {showBranchRequest && store && (
        <StudioFormModal store={null} branchOf={store} ownerBranchRequest onClose={() => setShowBranchRequest(false)} onSaved={() => {
          setShowBranchRequest(false);
          showFlash(el ? 'Το αίτημα παραρτήματος στάλθηκε για έγκριση.' : 'Branch request sent for approval.');
          void fetchData();
        }} />
      )}
      {studioFormMode && store && (
        <StudioFormModal
          addClass={studioFormMode === 'add-class'}
          store={store}
          ownerMode
          schoolClasses={classes ?? undefined}
          onClose={() => setStudioFormMode(null)}
          onSaved={() => {
            setStudioFormMode(null);
            fetchData();
            showFlash(t('admin.studioSaved'));
          }}
        />
      )}

      {showPhotosForm && store && (
        <OwnerSchoolPhotosModal
          store={store}
          onClose={() => setShowPhotosForm(false)}
          onSaved={() => {
            setShowPhotosForm(false);
            fetchData();
            showFlash(el ? '\u039f\u03b9 \u03c6\u03c9\u03c4\u03bf\u03b3\u03c1\u03b1\u03c6\u03af\u03b5\u03c2 \u03b1\u03c0\u03bf\u03b8\u03b7\u03ba\u03b5\u03cd\u03c4\u03b7\u03ba\u03b1\u03bd.' : 'Photos saved.');
          }}
        />
      )}
      {showTeacherForm && ownedStoreId && (
        <TeacherFormModal
          teacher={editingTeacher}
          storeId={ownedStoreId}
          classes={classes ?? []}
          classesUnavailable={classes === null}
          onClose={closeTeacherForm}
          onSaved={onTeacherSaved}
        />
      )}
    </div>
  );
}
