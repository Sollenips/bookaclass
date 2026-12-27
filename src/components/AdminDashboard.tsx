import { AdminRecentSchoolsTab } from '@/components/AdminRecentSchoolsTab';
import { ClassesTab, StudiosTab, AdminSchoolOwnersTab, AdminMembersTab } from '@/components/AdminSchoolTabs';
import './MemberAuthBackground.css';
import { isUnlimitedCapacity } from '@/lib/availability';
import { parseCapacity, parsePrice } from '@/lib/schoolPublish';
import { ScheduleAvailabilityInput, ScheduleCostInput, ScheduleDaysInput, ScheduleDayTimesInput } from '@/components/ScheduleInputs';
import { ANY_DAY, expandScheduleDays, scheduleDays, type ScheduleDayTimes } from '@/lib/listingForm';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Loader2, AlertCircle, X } from 'lucide-react';
import { supabase, sendSchoolOwnerInvitation, STORE_DISPLAY_FIELDS, type ClassItem, type Store, type Booking, type PreRegistration } from '@/lib/supabase';
import { LESSON_CATEGORIES, categoryOptionLabel, currentCategory } from '@/lib/constants';
import { useI18n } from '@/lib/i18nContext';
import { useAuth } from '@/lib/authContext';
import { StudioFormModal } from '@/components/StudioFormModal';
import { StudioCreateModal } from '@/components/StudioCreateModal';
import { AdminTeachersTab } from '@/components/AdminTeachersTab';
import { AdminWaitlistTab } from '@/components/AdminWaitlistTab';
import { AdminRequestsTab } from '@/components/AdminRequestsTab';
import { AdminBookingRequestsTab } from '@/components/AdminBookingRequestsTab';
import { AdminOwnerActivityTab } from '@/components/AdminOwnerActivityTab';
import { AdminLiveActivity } from '@/components/AdminLiveActivity';
import { AdminShell, type AdminTab } from '@/components/AdminShell';
import { AdminSchoolWorkspace, type SchoolPanel } from '@/components/AdminSchoolWorkspace';
import { AdminSchoolPreview } from '@/components/AdminSchoolPreview';
import { prepareAdminClassSchedule } from '@/lib/adminClassSchedule';
import { AdminOverview } from '@/components/AdminOverview';
import { AdminTrafficTab } from '@/components/AdminTrafficTab';
import { AdminStripeTest } from '@/components/AdminStripeTest';
import { AdminReviewsTab } from '@/components/AdminReviewsTab';
import { SchoolSupportCenter } from '@/components/SchoolSupportCenter';
import type { SchoolReview } from '@/lib/schoolReviews';
import { groupSchools, type SchoolGroup } from '@/lib/schoolGroups';
import { publishStudioClass, studioClassIds, studioScheduleDrafts } from '@/lib/studioClassApproval';
import { geocodeAddress } from '@/lib/geocode';

type Props = {
  onBack: () => void;
  onPublicationChanged: () => void;
  publicReviews: SchoolReview[] | null;
};


export function AdminDashboard({ onBack, onPublicationChanged, publicReviews }: Props) {
  const { user, signOut, signingOut } = useAuth();
  const { t, tCat, lang } = useI18n();
  const trAdmin = (el: string, en: string) => lang === 'el' ? el : en;
  const [tab, setTab] = useState<AdminTab>(() =>
    new URLSearchParams(window.location.search).get('stripeTest') === '1' ? 'settings' : 'overview');
  const [selectedSchoolId, setSelectedSchoolId] = useState<string | null>(null);
  const [schoolPanel, setSchoolPanel] = useState<SchoolPanel>('profile');
  const [schoolPreview, setSchoolPreview] = useState<SchoolGroup | null>(null);
  const [classStoreIds, setClassStoreIds] = useState<Set<string> | undefined>();
  const [addingSchoolClass, setAddingSchoolClass] = useState<SchoolGroup | null>(null);
  const [chooseSchoolForClass, setChooseSchoolForClass] = useState(false);
  const [classSchoolChoice, setClassSchoolChoice] = useState('');
  const navigateTab = (next: AdminTab) => {
    if (next !== tab) { setSelectedSchoolId(null); setSchoolPanel('profile'); }
    setTab(next);
  };
  const [unreadOwnerChanges, setUnreadOwnerChanges] = useState(0);
  const [bookingKind, setBookingKind] = useState<'trial' | 'enrollment'>('trial');
  const ownerActivitySeenKey = `bookaclass-owner-activity-seen:${user?.id ?? user?.email ?? 'admin'}`;
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [storesError, setStoresError] = useState(false);
  const schoolGroups = useMemo(() => [...groupSchools(stores, classes).values()], [stores, classes]);
  const studioIds = useMemo(() => studioClassIds(schoolGroups, classes), [classes, schoolGroups]);
  const [classesError, setClassesError] = useState(false);
  const pendingSchoolGroups = schoolGroups.filter((group) => group.stores.some((store) => !store.published_at));
  const publishedSchoolGroups = schoolGroups.filter((group) => group.stores.some((store) => store.published_at));
  const pendingStudioLessons = publishedSchoolGroups.flatMap((group) => {
    const saved = classes.filter((cls) => !cls.published_at && studioIds.has(cls.id)
      && group.stores.some((store) => store.id === cls.store_id && store.published_at));
    const drafts = studioScheduleDrafts(group, classes).filter((draft) => draft.store.published_at);
    const lessons = [...saved, ...drafts];
    return lessons.length ? [{ group, lessons }] : [];
  });
  const publishedStoreIds = new Set(stores.filter((store) => store.published_at).map((store) => store.id));
  const [approvingClassId, setApprovingClassId] = useState<string | null>(null);
  const [requests, setRequests] = useState<PreRegistration[]>([]);
  const [rejectedRequests, setRejectedRequests] = useState<PreRegistration[]>([]);
  const [approvedRequests, setApprovedRequests] = useState<PreRegistration[]>([]);
  const [locating, setLocating] = useState<{ done: number; total: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [editingClass, setEditingClass] = useState<ClassItem | null>(null);
  const [editingStore, setEditingStore] = useState<SchoolGroup | null>(null);
  const [showClassForm, setShowClassForm] = useState(false);
  const [showStudioForm, setShowStudioForm] = useState(false);
  const [showDraftForm, setShowDraftForm] = useState(false);
  const [branchParent, setBranchParent] = useState<Store | null>(null);
  const [deletingSchoolId, setDeletingSchoolId] = useState<string | null>(null);
  const [approvingStoreId, setApprovingStoreId] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const fetchRequests = useCallback(async () => {
    const [requestsRes, approvedRes] = await Promise.all([
      supabase.from('pre_registrations').select('*').eq('role', 'store').is('approved_at', null).order('created_at', { ascending: false }),
      supabase.from('pre_registrations').select('*').eq('role', 'store').not('approved_at', 'is', null)
        .not('store_id', 'is', null).is('rejected_at', null).order('approved_at', { ascending: false }),
    ]);
    if (requestsRes.data) {
      // rejected applications are kept (rejected_at is set) but are never shown as pending
      const all = requestsRes.data as PreRegistration[];
      setRequests(all.filter((r) => !r.rejected_at));
      setRejectedRequests(all.filter((r) => r.rejected_at));
    }
    if (approvedRes.data) setApprovedRequests(approvedRes.data as PreRegistration[]);
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [classesRes, bookingsRes, storesRes] = await Promise.all([
      supabase.from('classes').select(`*, store:stores(${STORE_DISPLAY_FIELDS})`).is('archived_at', null).order('created_at', { ascending: false }),
      supabase.from('bookings').select('*').order('created_at', { ascending: false }),
      supabase.rpc('admin_list_stores'),
      fetchRequests(),
    ]);
    setClassesError(Boolean(classesRes.error));
    if (classesRes.data) setClasses(classesRes.data as ClassItem[]);
    if (bookingsRes.data) setBookings(bookingsRes.data as Booking[]);
    // Older databases may not yet have the administrative contact-details RPC.
    const schools = storesRes.error?.code === 'PGRST202'
      ? await supabase.from('stores').select(STORE_DISPLAY_FIELDS).order('created_at', { ascending: true })
      : storesRes;
    if (schools.data) setStores(schools.data as Store[]);
    setStoresError(Boolean(schools.error));
    setLoading(false);
  }, [fetchRequests]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    let cancelled = false;
    let refreshing = false;
    let pending = false;
    const refresh = async () => {
      if (document.hidden) return;
      if (refreshing) { pending = true; return; }
      refreshing = true;
      try {
        const [classesResult, storesResult] = await Promise.all([
          supabase.from('classes').select(`*, store:stores(${STORE_DISPLAY_FIELDS})`).is('archived_at', null).order('created_at', { ascending: false }),
          supabase.rpc('admin_list_stores'),
        ]);
        const schools = storesResult.error?.code === 'PGRST202'
          ? await supabase.from('stores').select(STORE_DISPLAY_FIELDS).order('created_at', { ascending: true })
          : storesResult;
        if (!cancelled) {
          if (classesResult.data && !classesResult.error) setClasses(classesResult.data as ClassItem[]);
          if (schools.data && !schools.error) setStores(schools.data as Store[]);
        }
      } finally {
        refreshing = false;
        if (pending && !cancelled) { pending = false; void refresh(); }
      }
    };
    const channel = supabase.channel('admin-dashboard-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'classes' }, () => void refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stores' }, () => void refresh())
      .subscribe((status) => { if (status === 'SUBSCRIBED') void refresh(); });
    const timer = window.setInterval(() => void refresh(), 30_000);
    const onVisible = () => { if (!document.hidden) void refresh(); };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
      void supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    void fetchRequests();
    const timer = window.setInterval(() => { if (!document.hidden) void fetchRequests(); }, 30_000);
    return () => window.clearInterval(timer);
  }, [fetchRequests]);

  useEffect(() => {
    let cancelled = false;
    const refreshOwnerActivityCount = async () => {
      const { data, error } = await supabase.rpc('admin_list_school_owner_activity');
      if (cancelled || error || !Array.isArray(data)) return;
      let seenAt: number | null = null;
      try {
        const stored = localStorage.getItem(ownerActivitySeenKey);
        if (stored) seenAt = new Date(stored).getTime();
      } catch { /* storage may be unavailable */ }
      const unread = data.filter((row: { created_at?: string }) => {
        const createdAt = row.created_at ? new Date(row.created_at).getTime() : Number.NaN;
        return Number.isFinite(createdAt) && (seenAt === null || createdAt > seenAt) && createdAt >= Date.now() - 86_400_000;
      }).length;
      setUnreadOwnerChanges(unread);
    };
    void refreshOwnerActivityCount();
    const timer = window.setInterval(() => { if (!document.hidden) void refreshOwnerActivityCount(); }, 30_000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [ownerActivitySeenKey, tab]);

  const showFlash = (msg: string) => {
    setFlash(msg);
    setTimeout(() => setFlash(null), 3000);
  };

  const handleApproveClass = async (item: ClassItem) => {
    setApprovingClassId(item.id);
    try {
      const result = await supabase.from('classes').update({ published_at: new Date().toISOString() })
        .eq('id', item.id).select('id');
      if (result.error || !result.data?.length) {
        alert(`${t('admin.errorSave')}${result.error ? ` (${result.error.message})` : ''}`);
        return;
      }
      await fetchData();
      onPublicationChanged();
      showFlash(t('admin.classPublished'));
    } finally {
      setApprovingClassId(null);
    }
  };

  const handleDeleteClass = async (cls: ClassItem) => {
    if (!confirm(t('admin.confirmDelete'))) return;
    const { data, error } = await supabase.rpc('owner_archive_class', { p_class_id: cls.id });
    if (error || data !== true) {
      alert(error ? `${t('admin.errorSave')} (${error.message})` : t('admin.errorSave'));
      return;
    }
    setClasses((prev) => prev.filter((c) => c.id !== cls.id));
    void fetchData();
    onPublicationChanged();
    showFlash(t('admin.deleted'));
  };

  const approveStudioLesson = async (item: Parameters<typeof publishStudioClass>[0]) => {
    if (approvingClassId) return;
    setApprovingClassId('id' in item ? item.id : item.key);
    try {
      const { data, error } = await publishStudioClass(item);
      if (error || !data?.length) throw error ?? new Error(t('admin.errorSave'));
      await fetchData();
      onPublicationChanged();
    } catch (error) {
      alert(error instanceof Error ? error.message : t('admin.errorSave'));
    } finally {
      setApprovingClassId(null);
    }
  };

  const handleApproveStore = async (group: SchoolGroup, inviteOwner = false) => {
    if (approvingStoreId !== null) return;
    const email = inviteOwner ? prompt(t('admin.ownerInviteRecipient'), group.school.email ?? '')?.trim() : undefined;
    if (inviteOwner && email === undefined) return;
    if (inviteOwner && (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      alert(t('admin.ownerInviteInvalidEmail'));
      return;
    }
    setApprovingStoreId(group.school.id);
    try {
      const { data, error } = await supabase
        .from('stores')
        .update({ published_at: new Date().toISOString() })
        .in('id', [...group.storeIds])
        .is('published_at', null)
        .select('id, published_at');

      if (error) {
        alert(`${t('admin.errorSave')} (${error.message})`);
        return;
      }
      if (data?.length) {
        const published = new Map(data.map((row) => [row.id, row.published_at]));
        setStores((current) => current.map((item) => published.has(item.id)
          ? { ...item, published_at: published.get(item.id) }
          : item));
        const message = t('admin.studioPublished');
        if (email) {
          const sent = await sendSchoolOwnerInvitation(group.school.id, email);
          if (!sent) alert(t('admin.ownerInviteFailedAfterPublish'));
          showFlash(sent ? `${message} ${t('admin.ownerInviteSentAfterPublish')}` : message);
        } else {
          showFlash(message);
        }
      } else {
        await fetchData();
        alert(t('admin.errorSave'));
      }
      onPublicationChanged();
    } finally {
      setApprovingStoreId(null);
    }
  };

  const handleDeleteStore = async (group: SchoolGroup) => {
    if (deletingSchoolId) return;
    const message = group.stores.length > 1
      ? t('admin.confirmDeleteSchoolGroup', { name: group.school.name, count: group.stores.length })
      : t('admin.confirmDeleteStudio', { name: group.school.name });
    if (!confirm(message)) return;
    setDeletingSchoolId(group.school.id);
    try {
      const { data, error } = await supabase.from('stores').delete().in('id', [...group.storeIds]).select('id');
      if (error) {
        alert(`${t('admin.errorSave')} (${error.message})`);
        return;
      }
      const deleted = new Set(data?.map((row) => row.id) ?? []);
      if (deleted.size) {
        const deletedClasses = new Set(classes.filter((lesson) => deleted.has(lesson.store_id)).map((lesson) => lesson.id));
        setStores((prev) => prev.filter((store) => !deleted.has(store.id)));
        setClasses((prev) => prev.filter((lesson) => !deleted.has(lesson.store_id)));
        setBookings((prev) => prev.filter((booking) => !deletedClasses.has(booking.class_id)));
        onPublicationChanged();
      }
      if (deleted.size !== group.storeIds.size) {
        alert(t('admin.schoolDeleteIncomplete'));
        return;
      }
      showFlash(t('admin.studioDeleted'));
    } finally {
      setDeletingSchoolId(null);
    }
  };

  // Look up exact map locations for schools that don't have one yet
  const locatingSchools = useRef(false);
  const automaticLocationAttempts = useRef(new Set<string>());
  const handleLocateAll = async (automatic = false) => {
    const targets = schoolGroups.filter(({ school, stores: entries }) => {
      if (!school.address?.trim()) return false;
      const missing = entries.filter((entry) => !entry.geocoded_at);
      return missing.some((entry) => !automatic || !automaticLocationAttempts.current.has(
        JSON.stringify([entry.id, entry.address, entry.area]),
      ));
    });
    if (locatingSchools.current || targets.length === 0) return;
    locatingSchools.current = true;
    try {
      let found = 0;
      setLocating({ done: 0, total: targets.length });
      for (let i = 0; i < targets.length; i++) {
        const { school, stores: entries } = targets[i];
        const missing = entries.filter((entry) => !entry.geocoded_at);
        for (const entry of missing) {
          automaticLocationAttempts.current.add(JSON.stringify([entry.id, entry.address, entry.area]));
        }
        const verified = entries.find((store) => store.geocoded_at && store.latitude != null && store.longitude != null);
        const point = verified ?? await geocodeAddress(school.address ?? '', school.area);
        if (point) {
          const { data } = await supabase
            .from('stores')
            .update({ latitude: point.latitude, longitude: point.longitude, geocoded_at: new Date().toISOString() })
            .in('id', missing.map((entry) => entry.id))
            .is('geocoded_at', null)
            .eq('address', school.address)
            .eq('area', school.area)
            .select('id');
          if (data?.length) found++;
        }
        setLocating({ done: i + 1, total: targets.length });
      }
      if (found > 0) {
        await fetchData();
        onPublicationChanged();
      }
      if (!automatic) showFlash(t('admin.locateDone', { found, total: targets.length }));
    } finally {
      locatingSchools.current = false;
      setLocating(null);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => void handleLocateAll(true), 5000);
    return () => window.clearTimeout(timer);
  });

  const handleSaveClass = () => {
    setShowClassForm(false);
    setEditingClass(null);
    setClassStoreIds(undefined);
    fetchData();
    onPublicationChanged();
    showFlash(t('admin.saved'));
  };

  const handleSaveStore = () => {
    setShowStudioForm(false);
    setEditingStore(null);
    fetchData();
    showFlash(t('admin.studioSaved'));
    onPublicationChanged();
  };

  return (
    <>
      <AdminShell greek={lang === 'el'} tab={tab} onTab={navigateTab} unread={unreadOwnerChanges}
        email={user?.email} onBack={onBack} onSignOut={() => void signOut()} signingOut={signingOut}>
        {tab === 'settings' && <AdminStripeTest greek={lang === 'el'} />}
        {tab === 'overview' && <div>
          <h1 className="text-3xl font-bold tracking-tight text-[#103c38]">{lang === 'el' ? 'Πίνακας διαχείρισης' : 'Administration dashboard'}</h1>
          <p className="mt-1 text-stone-600">{lang === 'el' ? 'Επισκόπηση λειτουργίας και βασικές ενέργειες του Book@Class.' : 'Book@Class operations and key actions at a glance.'}</p>
        </div>}
        {flash && (
          <div className="mb-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-medium">
            {flash}
          </div>
        )}

        {tab === 'overview' ? (
          <AdminOverview greek={lang === 'el'} onNavigate={navigateTab} ownerSeenKey={ownerActivitySeenKey} publishedSchoolCount={loading || storesError ? undefined : publishedSchoolGroups.length} />
        ) : tab === 'traffic' ? (
          <AdminTrafficTab greek={lang === 'el'} />
        ) : tab === 'bookings' ? (
          <section className="space-y-4">
            <h1 className="text-2xl font-bold">{lang === 'el' ? 'Κρατήσεις' : 'Bookings'}</h1>
            <div className="flex flex-wrap gap-2">
              {(['trial', 'enrollment'] as const).map(kind => <button key={kind} type="button" aria-pressed={bookingKind === kind}
                onClick={() => setBookingKind(kind)} className="rounded-lg border border-teal-200 bg-white px-4 py-2 text-sm font-semibold aria-pressed:bg-teal-100">
                {t(kind === 'trial' ? 'admin.trials' : 'admin.enrollments')}
              </button>)}
            </div>
            {loading ? <Loader2 className="h-6 w-6 animate-spin" /> : <AdminBookingRequestsTab key={bookingKind} kind={bookingKind}
              bookings={bookings} classes={classes} onChanged={fetchData} onFlash={showFlash} />}
          </section>
        ) : tab === 'reviews' ? (
          <AdminReviewsTab greek={lang === 'el'} stores={stores} />
        ) : tab === 'settings' ? (
          <section className="space-y-3 rounded-xl border border-stone-200 bg-white p-5">
            <h1 className="text-xl font-bold">{lang === 'el' ? 'Λογαριασμός διαχειριστή' : 'Administrator account'}</h1>
            <p>{user?.email}</p>
            <button type="button" onClick={() => void signOut()} disabled={signingOut} className="rounded-lg border border-teal-300 px-4 py-2 font-semibold">{t('auth.signOut')}</button>
          </section>
        ) : tab === 'support' ? <SchoolSupportCenter greek={lang === 'el'} role="admin" />
          : tab === 'live' ? <AdminLiveActivity /> : loading ? (
          <div className="flex items-center justify-center py-20 text-stone-400">
            <Loader2 className="w-8 h-8 animate-spin" />
          </div>
        ) : tab === 'recentSchools' ? (
          <AdminRecentSchoolsTab groups={schoolGroups} onEdit={(group) => { setEditingStore(group); setShowStudioForm(true); }} />
        ) : tab === 'classes' && classesError ? (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900">
            {lang === 'el' ? 'Δεν φορτώθηκαν τα μαθήματα.' : 'Could not load classes.'}
            <button type="button" className="ms-2 font-semibold underline" onClick={() => void fetchData()}>
              {lang === 'el' ? 'Δοκιμή ξανά' : 'Retry'}
            </button>
          </div>
        ) : tab === 'classes' ? (
          <ClassesTab
            classes={classes}
            publishedStoreIds={publishedStoreIds}
            onApprove={handleApproveClass}
            approvingClassId={approvingClassId}
            onAdd={() => { setClassSchoolChoice(''); setChooseSchoolForClass(true); }}
            onEdit={(cls) => { setEditingClass(cls); setShowClassForm(true); }}
            onDelete={handleDeleteClass}
            tCat={tCat}
          />
        ) : tab === 'studios' && storesError ? (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {lang === 'el' ? 'Η φόρτωση των σχολών απέτυχε.' : 'Could not load schools.'}
            <button type="button" onClick={fetchData} className="ms-2 font-semibold underline">
              {lang === 'el' ? 'Δοκίμασε ξανά' : 'Try again'}
            </button>
          </div>
        ) : tab === 'studios' ? (
          <>
          <AdminSchoolWorkspace greek={lang === 'el'} groups={schoolGroups} selectedId={selectedSchoolId}
            listActions={<div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => { setEditingStore(null); setShowStudioForm(true); }} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white">{trAdmin('Προσθήκη σχολής', 'Add school')}</button>
              <button type="button" onClick={() => setShowDraftForm(true)} className="rounded-lg border border-teal-200 bg-white px-4 py-2 text-sm font-semibold text-teal-800">{trAdmin('Προσθήκη αδημοσίευτης σχολής', 'Add unpublished school')}</button>
            </div>}
            onSelect={(id) => { setSelectedSchoolId(id); setSchoolPanel('profile'); }} panel={schoolPanel} onPanel={setSchoolPanel}>
            {(group, panel) => {
              const el = lang === 'el';
              const tr = (greek: string, english: string) => el ? greek : english;
              const lessons = classes.filter(c => group.storeIds.has(c.store_id));
              const lessonIds = new Set(lessons.map(c => c.id));
              const drafts = studioScheduleDrafts(group, classes);
              const editSchool = () => { setEditingStore(group); setShowStudioForm(true); };
              if (panel === 'profile') return <div className="space-y-3 rounded-xl border border-teal-100 bg-white p-5">
                <p className="font-semibold">{group.school.name}</p>
                <p className="text-sm text-stone-600">{group.school.description}</p>
                <p className="text-sm">{tr('Κατάσταση', 'Status')} · {group.school.published_at ? tr('Δημοσιευμένη', 'Published') : tr('Αδημοσίευτη', 'Unpublished')}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={editSchool} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white">{tr('Επεξεργασία σχολής', 'Edit school')}</button>
                  <button type="button" onClick={() => setSchoolPreview(group)} className="rounded-lg border border-teal-200 px-4 py-2 text-sm font-semibold text-teal-800">{tr('Προεπισκόπηση', 'Preview')}</button>
                  <button type="button" disabled={deletingSchoolId !== null} onClick={() => void handleDeleteStore(group)}
                    className="rounded-lg border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-700 disabled:opacity-50">
                    {tr('Κατάργηση σχολής', 'Remove school')}
                  </button>
                  {group.stores.some(s => !s.published_at) && <button type="button" disabled={approvingStoreId !== null}
                    onClick={() => void handleApproveStore(group)} className="rounded-lg border border-teal-200 px-4 py-2 text-sm font-semibold text-teal-800">{tr('Δημοσίευση σχολής', 'Publish school')}</button>}
                </div>
              </div>;
              if (panel === 'lessons') return <div className="space-y-3">
                <button type="button" onClick={() => setAddingSchoolClass(group)}
                  className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white">{tr('+ Μάθημα', '+ Class')}</button>
                {drafts.map(d => <div key={d.key} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <div><p className="font-bold">{d.lesson.title}</p><p className="text-sm">{d.lesson.weekly_schedule} · {tr('Προς έγκριση', 'Awaiting approval')}</p></div>
                  <button type="button" disabled={approvingClassId !== null} onClick={() => void approveStudioLesson(d)}
                    className="rounded-lg border border-teal-300 px-3 py-2 text-sm font-semibold text-teal-800">{tr('Δημοσίευση', 'Publish')}</button>
                </div>)}
                {lessons.map(c => <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-100 bg-white p-4">
                  <div><p className="font-bold">{c.title}</p><p className="text-sm text-stone-600">{tCat(c.category)} · {c.weekly_schedule}</p>
                    <p className="text-sm text-stone-600">{tr('Ηλικίες', 'Ages')} {c.age_min}{c.age_max == null ? '+' : `–${c.age_max}`} · {c.schedule_cost || `€${c.price_eur}`} · {tr('Θέσεις', 'Places')} {isUnlimitedCapacity(c.capacity) ? tr('Απεριόριστες', 'Unlimited') : c.capacity}</p>
                    <p className="text-xs text-stone-500">{c.published_at ? tr('Δημοσιευμένο', 'Published') : tr('Αδημοσίευτο', 'Unpublished')}</p></div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => { setClassStoreIds(group.storeIds); setEditingClass(c); setShowClassForm(true); }} className="rounded-lg border border-teal-200 px-3 py-2 text-sm text-teal-800">{tr('Επεξεργασία', 'Edit')}</button>
                    {!c.published_at && <button type="button" onClick={() => void handleApproveClass(c)} disabled={approvingClassId !== null} className="rounded-lg border border-teal-200 px-3 py-2 text-sm text-teal-800">{tr('Δημοσίευση', 'Publish')}</button>}
                    <button type="button" onClick={() => void handleDeleteClass(c)} className="rounded-lg border border-rose-200 px-3 py-2 text-sm text-rose-700">{tr('Διαγραφή', 'Delete')}</button>
                  </div>
                </div>)}
                {!lessons.length && !drafts.length && <p className="text-sm text-stone-600">{tr('Δεν υπάρχουν μαθήματα.', 'No classes yet.')}</p>}
              </div>;
              if (panel === 'owner') return <AdminSchoolOwnersTab schools={[group]} storesError={storesError} onRetry={fetchData} />;
              if (panel === 'teachers') return <AdminTeachersTab storeIds={group.storeIds} />;
              if (panel === 'reviews') return <AdminReviewsTab key={group.school.id} greek={el} stores={group.stores} storeIds={group.storeIds} />;
              if (panel === 'history') return <AdminOwnerActivityTab key={group.school.id} seenKey={ownerActivitySeenKey}
                storeIds={group.storeIds} onRead={() => setUnreadOwnerChanges(0)} onEditSchool={editSchool} />;
              const schoolBookings = bookings.filter(b => group.storeIds.has(b.store_id ?? '') || lessonIds.has(b.class_id));
              return <div className="space-y-4">{(['trial', 'enrollment'] as const).map(kind => <section key={kind}>
                <h2 className="mb-2 font-bold">{t(kind === 'trial' ? 'admin.trials' : 'admin.enrollments')}</h2>
                <AdminBookingRequestsTab kind={kind} bookings={schoolBookings} classes={lessons} onChanged={fetchData} onFlash={showFlash} />
              </section>)}</div>;
            }}
          </AdminSchoolWorkspace>
          {!schoolGroups.some(g => g.storeIds.has(selectedSchoolId ?? '')) && <>
          <details className="rounded-xl border border-teal-100 bg-white p-4">
          <summary className="cursor-pointer font-semibold text-teal-900">{trAdmin('Εγκρίσεις και επιπλέον επιλογές σχολών', 'Approvals and additional school options')}</summary>
          <StudiosTab
            groups={pendingSchoolGroups}
            allGroups={schoolGroups}
            pendingLessons={pendingStudioLessons}
            approvingLessonKey={approvingClassId}
            onApproveLesson={approveStudioLesson}
            publishedGroups={publishedSchoolGroups}
            publicReviews={publicReviews}
            canLocate={stores.some((store) => !store.geocoded_at)}
            classes={classes}
            onAdd={() => { setEditingStore(null); setShowStudioForm(true); }}
            onAddDraft={() => setShowDraftForm(true)}
            onEdit={(store) => { setEditingStore(store); setShowStudioForm(true); }}
            onDelete={handleDeleteStore}
            deletingSchoolId={deletingSchoolId}
            onApprove={handleApproveStore}
            approvingStoreId={approvingStoreId}
            onLocateAll={() => void handleLocateAll()}
            locating={locating}
            tCat={tCat}
          />
          </details>
          </>}
          </>
        ) : tab === 'requests' ? (
          <AdminRequestsTab requests={requests} rejected={rejectedRequests} approved={approvedRequests} schools={schoolGroups} onChanged={() => {
            void fetchData();
            onPublicationChanged();
          }} onFlash={showFlash} />
        ) : tab === 'teachers' ? (
          <AdminTeachersTab />
        ) : tab === 'owners' ? (
          <AdminSchoolOwnersTab schools={publishedSchoolGroups} storesError={storesError} onRetry={fetchData} />
        ) : tab === 'activity' ? (
          <AdminOwnerActivityTab seenKey={ownerActivitySeenKey} onRead={() => setUnreadOwnerChanges(0)}
            onEditSchool={(storeId) => {
              const group = schoolGroups.find((school) => school.storeIds.has(storeId));
              if (!group) { showFlash(lang === 'el' ? 'Η σχολή δεν βρέθηκε.' : 'School not found.'); return; }
              setEditingStore(group);
              setShowStudioForm(true);
            }} />
        ) : tab === 'members' ? (
          <AdminMembersTab />
        ) : tab === 'waitlist' ? (
          <AdminWaitlistTab />
        ) : (
          <AdminBookingRequestsTab
            kind="enrollment"
            bookings={bookings}
            classes={classes}
            onChanged={fetchData}
            onFlash={showFlash}
          />
        )}
      </AdminShell>

      {showClassForm && (
        <ClassFormModal
          cls={editingClass}
          stores={classStoreIds ? stores.filter(s => classStoreIds.has(s.id)) : stores}
          classes={classes}
          onClose={() => { setShowClassForm(false); setEditingClass(null); setClassStoreIds(undefined); }}
          onSaved={handleSaveClass}
        />
      )}
      {addingSchoolClass && <StudioFormModal store={addingSchoolClass.school} schoolGroup={addingSchoolClass}
        schoolClasses={classes.filter(c => addingSchoolClass.storeIds.has(c.store_id))} addClass
        onClose={() => setAddingSchoolClass(null)} onSaved={() => { setAddingSchoolClass(null); handleSaveStore(); }} />}
      {chooseSchoolForClass && <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 p-4">
        <section role="dialog" aria-modal="true" aria-label={trAdmin('Επιλογή σχολής', 'Select school')} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-xl">
          <h2 className="text-lg font-bold">{trAdmin('Επίλεξε σχολή για το μάθημα', 'Select a school for the class')}</h2>
          <select value={classSchoolChoice} onChange={e => setClassSchoolChoice(e.target.value)} className="w-full rounded-lg border border-teal-200 p-2">
            <option value="">{trAdmin('Επιλογή σχολής', 'Select school')}</option>
            {schoolGroups.map(g => <option key={g.school.id} value={g.school.id}>{g.school.name} · {g.school.area}</option>)}
          </select>
          <div className="flex gap-2">
            <button type="button" disabled={!classSchoolChoice} className="rounded-lg bg-teal-700 px-4 py-2 text-white disabled:opacity-50" onClick={() => {
              const group = schoolGroups.find(g => g.school.id === classSchoolChoice);
              if (group) { setChooseSchoolForClass(false); setAddingSchoolClass(group); }
            }}>{trAdmin('Συνέχεια', 'Continue')}</button>
            <button type="button" onClick={() => setChooseSchoolForClass(false)} className="rounded-lg border px-4 py-2">{trAdmin('Κλείσιμο', 'Close')}</button>
          </div>
        </section>
      </div>}
      {schoolPreview && <AdminSchoolPreview group={schoolPreview} reviews={publicReviews} onClose={() => setSchoolPreview(null)} />}

      {branchParent && (
        <StudioFormModal
          store={null}
          branchOf={branchParent}
          onClose={() => setBranchParent(null)}
          onSaved={() => {
            setBranchParent(null);
            handleSaveStore();
          }}
        />
      )}

      {showDraftForm && (
        <StudioFormModal
          store={null}
          onClose={() => setShowDraftForm(false)}
          onSaved={() => {
            setShowDraftForm(false);
            handleSaveStore();
          }}
        />
      )}

      {showStudioForm && !editingStore && (
        <StudioCreateModal
          onClose={() => { setShowStudioForm(false); }}
          onSaved={() => {
            setShowStudioForm(false);
            setTab('requests');
            showFlash(t('admin.studioSaved'));
            void fetchData();
          }}
        />
      )}

      {showStudioForm && editingStore && (
        <StudioFormModal
          store={editingStore.school}
          schoolGroup={editingStore}
          onAddBranch={editingStore.school.published_at ? () => {
            setBranchParent(editingStore.school);
            setEditingStore(null);
            setShowStudioForm(false);
          } : undefined}
          schoolClasses={classes.filter((cls) => editingStore.storeIds.has(cls.store_id))}
          onClassPublished={() => {
            void fetchData();
            onPublicationChanged();
          }}
          showOwnerInvite
          onClose={() => { setShowStudioForm(false); setEditingStore(null); }}
          onSaved={handleSaveStore}
        />
      )}
    </>
  );
}

function ClassFormModal({
  cls,
  stores,
  classes,
  onClose,
  onSaved,
}: {
  cls: ClassItem | null;
  stores: Store[];
  classes: ClassItem[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t, tCat } = useI18n();
  const [scheduleDay, setScheduleDay] = useState('');
  const [scheduleTimes, setScheduleTimes] = useState<ScheduleDayTimes>({});
  const timing = { day: scheduleDay, time: '', dayTimes: scheduleTimes };
  const sessions = expandScheduleDays([timing]);
  const canAddSession = scheduleDays(scheduleDay).length > 0 && sessions.every(({ day, time }) => day === ANY_DAY ||
    /^(?:[01][0-9]|2[0-3]):[0-5][0-9](?:-(?:[01][0-9]|2[0-3]):[0-5][0-9])?$/.test(time));
  const [form, setForm] = useState({
    store_id: cls?.store_id ?? stores[0]?.id ?? '',
    title: cls?.title ?? '',
    description: cls?.description ?? '',
    category: currentCategory(cls?.category ?? 'Basketball'),
    instructor: cls?.instructor ?? '',
    age_min: cls?.age_min?.toString() ?? '6',
    age_max: cls?.age_max?.toString() ?? '',
    cost: cls?.schedule_cost || cls?.price_eur?.toString() || '20',
    duration_minutes: cls?.duration_minutes?.toString() ?? '60',
    capacity: cls && isUnlimitedCapacity(cls.capacity) ? 'unlimited' : cls?.capacity?.toString() ?? '',
    weekly_schedule: cls?.weekly_schedule ?? '',
    image_url: cls?.image_url ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const payload = {
      store_id: form.store_id,
      title: form.title.trim(),
      description: form.description.trim(),
      category: form.category,
      category_selected: !cls || form.category !== currentCategory(cls.category ?? '') || cls.category_selected,
      instructor: form.instructor.trim(),
      age_min: Number(form.age_min),
      age_max: form.age_max ? parseInt(form.age_max, 10) : null,
      price_eur: parsePrice(form.cost).value,
      schedule_cost: form.cost.trim() || null,
      duration_minutes: parseInt(form.duration_minutes, 10) || 60,
      capacity: parseCapacity(form.capacity).value,
      weekly_schedule: form.weekly_schedule.trim(),
      image_url: form.image_url.trim() || null,
    };

    let errMsg = '';
    if (cls?.published_at) {
      try {
        const store = stores.find(s => s.id === cls.store_id);
        if (!store) throw new Error('School not found');
        const prepared = prepareAdminClassSchedule(cls, payload, store.weekly_schedule, classes);
        const { data, error: syncError } = await supabase.rpc('admin_save_class_and_schedule', {
          p_class_id: cls.id, p_expected_schedule: store.weekly_schedule,
          p_schedule: prepared.schedule, p_lesson: prepared.lesson,
        });
        if (syncError || data !== true) throw syncError ?? new Error('Save failed');
      } catch {
        setError(t('admin.errorSave') + ' ' + (document.documentElement.lang === 'el'
          ? 'Δεν ήταν δυνατός ο ασφαλής συγχρονισμός. Άνοιξε την επεξεργασία σχολής για έλεγχο του προγράμματος.'
          : 'Could not safely synchronize the schedule. Check it in school editing.'));
        setSaving(false);
        return;
      }
    } else if (cls) {
      const res = await supabase.from('classes').update(payload).eq('id', cls.id);
      errMsg = res.error?.message ?? '';
    } else {
      const res = await supabase.from('classes').insert([payload]).select('id').single();
      errMsg = res.error?.message ?? (res.data ? '' : 'no id returned');
    }

    if (errMsg) {
      setError(`${t('admin.errorSave')} (${errMsg})`);
      setSaving(false);
      return;
    }
    onSaved();
  };

  const inputCls = 'w-full px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-stone-800 placeholder:text-stone-400 outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100 transition-all text-sm';
  const labelCls = 'block text-sm font-medium text-stone-700 mb-1.5';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 sticky top-0 bg-white z-10">
          <h2 className="text-lg font-bold text-stone-900">
            {cls ? t('admin.editClass') : t('admin.addClass')}
          </h2>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-600 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4">
          {/* Store selector */}
          <div>
            <label className={labelCls}>{t('form.category')}</label>
            <select
              value={form.store_id}
              disabled={Boolean(cls)}
              onChange={(e) => setForm({ ...form, store_id: e.target.value })}
              required
              className={inputCls}
            >
              {stores.map((s) => (
                <option key={s.id} value={s.id}>{s.name} — {s.area}</option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}>{t('form.title')}</label>
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required className={inputCls} />
          </div>

          <div>
            <label className={labelCls}>{t('form.description')}</label>
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required rows={3} className={`${inputCls} resize-none`} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{t('form.category')}</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputCls}>
                {LESSON_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{categoryOptionLabel(cat, tCat(cat))}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>{t('form.instructor')}</label>
              <input value={form.instructor} onChange={(e) => setForm({ ...form, instructor: e.target.value })} required className={inputCls} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{t('form.ageMin')}</label>
              <input type="number" value={form.age_min} onChange={(e) => setForm({ ...form, age_min: e.target.value })} required min={0} max={120} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>{t('form.ageMax')}</label>
              <input type="number" value={form.age_max} onChange={(e) => setForm({ ...form, age_max: e.target.value })} min={0} max={120} className={inputCls} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{t('form.price')}</label>
              <ScheduleCostInput value={form.cost} onChange={(cost) => setForm({ ...form, cost })} required className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>{t('form.duration')}</label>
              <input type="number" value={form.duration_minutes} onChange={(e) => setForm({ ...form, duration_minutes: e.target.value })} required min={1} className={inputCls} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{t('form.capacity')}</label>
              <ScheduleAvailabilityInput numeric value={form.capacity} onChange={(capacity) => setForm({ ...form, capacity })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>{t('form.schedule')}</label>
              <input value={form.weekly_schedule} onChange={(e) => setForm({ ...form, weekly_schedule: e.target.value })} required placeholder="Mon & Wed 17:00" className={inputCls} />
            </div>
          </div>

          <details className="rounded-xl border border-stone-200 p-3">
            <summary className="cursor-pointer text-sm font-semibold text-teal-700">{t('sched.addSession')}</summary>
            <div className="mt-2 grid items-start gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <ScheduleDaysInput value={scheduleDay} onChange={setScheduleDay} className={inputCls} />
              <ScheduleDayTimesInput timing={timing} onChange={setScheduleTimes} className={inputCls} />
              <button type="button" disabled={!canAddSession}
                className="rounded-xl bg-teal-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                onClick={() => {
                  const entries = sessions.map(({ day, time }) => `${day} ${time}`.trim());
                  setForm((current) => ({
                    ...current,
                    weekly_schedule: [...new Set([...current.weekly_schedule.split(',').map((entry) => entry.trim()).filter(Boolean), ...entries])].join(', '),
                  }));
                  setScheduleDay('');
                  setScheduleTimes({});
                }}
              >
                {t('sched.addSession')}
              </button>
            </div>
          </details>


          <div>
            <label className={labelCls}>{t('form.imageUrl')}</label>
            <input value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} placeholder="https://..." className={inputCls} />
          </div>

          {error && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-3 rounded-xl bg-teal-600 text-white font-semibold text-sm hover:bg-teal-700 active:scale-[0.98] transition-all shadow-sm disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {t('form.save')}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-3 rounded-xl border border-stone-200 text-stone-600 font-semibold text-sm hover:bg-stone-50 transition-colors"
            >
              {t('form.cancel')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
