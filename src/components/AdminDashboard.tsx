import './MemberAuthBackground.css';
import { isUnlimitedCapacity } from '@/lib/availability';
import { parseCapacity, parsePrice } from '@/lib/schoolPublish';
import { ScheduleAvailabilityInput, ScheduleCostInput, ScheduleDaysInput, ScheduleDayTimesInput } from '@/components/ScheduleInputs';
import { ANY_DAY, expandScheduleDays, scheduleDays, type ScheduleDayTimes } from '@/lib/listingForm';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Plus, Pencil, Trash2, Loader2, ArrowLeft, AlertCircle, X, Accessibility, MapPin, Check } from 'lucide-react';
import { supabase, sendSchoolOwnerInvitation, STORE_DISPLAY_FIELDS, type ClassItem, type Store, type Booking, type PreRegistration } from '@/lib/supabase';
import { CATEGORIES, CATEGORY_COLORS } from '@/lib/constants';
import { useI18n } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { StudioFormModal } from '@/components/StudioFormModal';
import { StudioCreateModal } from '@/components/StudioCreateModal';
import { AdminTeachersTab } from '@/components/AdminTeachersTab';
import { AdminWaitlistTab } from '@/components/AdminWaitlistTab';
import { AdminRequestsTab } from '@/components/AdminRequestsTab';
import { AdminBookingRequestsTab } from '@/components/AdminBookingRequestsTab';
import { AdminOwnerActivityTab } from '@/components/AdminOwnerActivityTab';
import { groupSchools, combineSchoolSchedules, type SchoolGroup } from '@/lib/schoolGroups';
import { publishStudioClass, studioClassIds, studioScheduleDrafts } from '@/lib/studioClassApproval';
import { geocodeAddress } from '@/lib/geocode';

type Props = {
  onBack: () => void;
  onPublicationChanged: () => void;
};

export function AdminDashboard({ onBack, onPublicationChanged }: Props) {
  const { user, signOut, signingOut } = useAuth();
  const { t, tCat, lang } = useI18n();
  const [tab, setTab] = useState<'classes' | 'trials' | 'enrollments' | 'studios' | 'teachers' | 'requests' | 'waitlist' | 'members' | 'owners' | 'activity'>('classes');
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [storesError, setStoresError] = useState(false);
  const schoolGroups = useMemo(() => [...groupSchools(stores).values()], [stores]);
  const studioIds = useMemo(() => studioClassIds(schoolGroups, classes), [classes, schoolGroups]);
  const manualPendingClasses = classes.filter((cls) => !cls.published_at && !studioIds.has(cls.id));
  const pendingSchoolGroups = schoolGroups.filter((group) => group.stores.some((store) => !store.published_at));
  const publishedSchoolGroups = schoolGroups.filter((group) => group.stores.some((store) => store.published_at));
  const pendingStudioLessons = publishedSchoolGroups.flatMap((group) => {
    const saved = classes.filter((cls) => !cls.published_at && studioIds.has(cls.id)
      && group.stores.some((store) => store.id === cls.store_id && store.published_at));
    const drafts = studioScheduleDrafts(group, classes).filter((draft) => draft.store.published_at);
    const lessons = [...saved, ...drafts];
    return lessons.length ? [{ group, lessons }] : [];
  });
  const pendingStudioCount = new Set([
    ...pendingSchoolGroups.map((group) => group.school.id),
    ...pendingStudioLessons.map(({ group }) => group.school.id),
  ]).size;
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
      supabase.from('classes').select(`*, store:stores(${STORE_DISPLAY_FIELDS})`).order('created_at', { ascending: false }),
      supabase.from('bookings').select('*').order('created_at', { ascending: false }),
      supabase.rpc('admin_list_stores'),
      fetchRequests(),
    ]);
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
    if (tab !== 'requests') return;
    void fetchRequests();
    const timer = window.setInterval(() => { if (!document.hidden) void fetchRequests(); }, 30_000);
    return () => window.clearInterval(timer);
  }, [fetchRequests, tab]);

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
    const { error } = await supabase.from('classes').delete().eq('id', cls.id);
    if (error) {
      alert(t('admin.errorSave'));
      return;
    }
    setClasses((prev) => prev.filter((c) => c.id !== cls.id));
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
    const message = group.stores.length > 1
      ? t('admin.confirmDeleteSchoolGroup', { name: group.school.name, count: group.stores.length })
      : t('admin.confirmDeleteStudio');
    if (!confirm(message)) return;
    const { data, error } = await supabase.from('stores').delete().in('id', [...group.storeIds]).select('id');
    // no error but no row deleted means the database silently refused the delete
    if (error || !data || data.length === 0) {
      alert(`${t('admin.errorSave')} (${error?.message ?? 'school was not deleted'})`);
      return;
    }
    const deleted = new Set(data.map((row) => row.id));
    setStores((prev) => prev.filter((s) => !deleted.has(s.id)));
    setClasses((prev) => prev.filter((c) => !deleted.has(c.store_id)));
    onPublicationChanged();
    showFlash(t('admin.studioDeleted'));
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
    fetchData();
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
    <div className="member-account-background min-h-[calc(100vh-4rem)]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Header row */}
        <div className="flex items-center justify-between mb-2">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-500 hover:text-teal-600 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> {t('admin.backToSite')}
          </button>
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
        </div>

        <h1 className="text-2xl font-bold text-stone-900 mb-1">{t('admin.title')}</h1>
        <p className="text-stone-500 text-sm mb-6">{t('admin.subtitle')}</p>

        <div className="mb-6 flex flex-wrap gap-2">
          {([
            ['classes', t('admin.classes'), manualPendingClasses.length],
            ['studios', t('admin.studios'), pendingStudioCount],
            ['requests', t('admin.requests'), requests.length],
            ['teachers', t('admin.teachers')],
            ['trials', t('admin.trials'), bookings.filter(b => b.kind === 'trial' && b.status === 'pending').length],
            ['enrollments', t('admin.enrollments'), bookings.filter(b => b.kind === 'enrollment' && b.status === 'pending').length],
            ['waitlist', t('admin.waitlist')],
            ['members', lang === 'el' ? 'Μέλη' : 'Members'],
            ['owners', lang === 'el' ? 'Ιδιοκτήτες σχολών' : 'School owners'],
            ['activity', lang === 'el' ? '\u0391\u03bb\u03bb\u03b1\u03b3\u03ad\u03c2 \u03b9\u03b4\u03b9\u03bf\u03ba\u03c4\u03b7\u03c4\u03ce\u03bd' : 'Owner changes'],
          ] as const).map(([key, label, count]) => (
            <button type="button" key={key} aria-pressed={tab === key} onClick={() => setTab(key)}
              className="min-h-10 max-w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-left text-sm font-semibold text-stone-700 transition-colors hover:border-teal-300 hover:bg-teal-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 aria-pressed:border-teal-600 aria-pressed:bg-teal-100 aria-pressed:text-teal-900">
              {label}{count !== undefined && ` (${count})`}
            </button>
          ))}
        </div>

        {flash && (
          <div className="mb-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-medium">
            {flash}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-20 text-stone-400">
            <Loader2 className="w-8 h-8 animate-spin" />
          </div>
        ) : tab === 'classes' ? (
          <ClassesTab
            classes={manualPendingClasses}
            publishedStoreIds={publishedStoreIds}
            onApprove={handleApproveClass}
            approvingClassId={approvingClassId}
            onAdd={() => { setEditingClass(null); setShowClassForm(true); }}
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
          <StudiosTab
            groups={pendingSchoolGroups}
            pendingLessons={pendingStudioLessons}
            approvingLessonKey={approvingClassId}
            onApproveLesson={approveStudioLesson}
            publishedGroups={publishedSchoolGroups}
            canLocate={stores.some((store) => !store.geocoded_at)}
            classes={classes}
            onAdd={() => { setEditingStore(null); setShowStudioForm(true); }}
            onAddDraft={() => setShowDraftForm(true)}
            onEdit={(store) => { setEditingStore(store); setShowStudioForm(true); }}
            onDelete={handleDeleteStore}
            onApprove={handleApproveStore}
            approvingStoreId={approvingStoreId}
            onLocateAll={() => void handleLocateAll()}
            locating={locating}
            tCat={tCat}
          />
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
          <AdminOwnerActivityTab />
        ) : tab === 'members' ? (
          <AdminMembersTab />
        ) : tab === 'waitlist' ? (
          <AdminWaitlistTab />
        ) : (
          <AdminBookingRequestsTab
            kind={tab === 'trials' ? 'trial' : 'enrollment'}
            bookings={bookings}
            classes={classes}
            onChanged={fetchData}
            onFlash={showFlash}
          />
        )}
      </div>

      {showClassForm && (
        <ClassFormModal
          cls={editingClass}
          stores={stores}
          onClose={() => { setShowClassForm(false); setEditingClass(null); }}
          onSaved={handleSaveClass}
        />
      )}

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
    </div>
  );
}

function ClassesTab({
  classes,
  publishedStoreIds,
  onApprove,
  approvingClassId,
  onAdd,
  onEdit,
  onDelete,
  tCat,
}: {
  classes: ClassItem[];
  publishedStoreIds: Set<string>;
  onApprove: (item: ClassItem) => void;
  approvingClassId: string | null;
  onAdd?: () => void;
  onEdit: (cls: ClassItem) => void;
  onDelete: (cls: ClassItem) => void;
  tCat: (cat: string) => string;
}) {
  const { t } = useI18n();

  return (
    <div>
      {onAdd && (
        <button
          onClick={onAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 transition-colors mb-4"
        >
          <Plus className="w-4 h-4" /> {t('admin.addClass')}
        </button>
      )}

      {classes.length === 0 ? (
        <div className="text-center py-16 text-stone-400">
          <p className="text-sm">{t('admin.noPendingClasses')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {classes.map((cls) => {
            const color = CATEGORY_COLORS[cls.category] ?? 'bg-stone-100 text-stone-700';
            return (
              <div key={cls.id} className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden flex">
                <div className="w-24 h-24 flex-shrink-0 bg-stone-100">
                  {cls.image_url ? (
                    <img src={cls.image_url} alt={cls.title} className="w-full h-full object-cover" />
                  ) : null}
                </div>
                <div className="flex-1 p-3.5 flex flex-col justify-between">
                  <div>
                    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold mb-1 ${color}`}>
                      {tCat(cls.category)}
                    </span>
                    <h3 className="text-sm font-bold text-stone-900 leading-tight">{cls.title}</h3>
                    <p className="text-xs text-stone-400 mt-0.5">{cls.store?.name}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1 mt-2">
                    <ClassApproval
                      schoolPublished={publishedStoreIds.has(cls.store_id)}
                      busy={approvingClassId === cls.id}
                      disabled={approvingClassId !== null}
                      onApprove={() => onApprove(cls)}
                    />
                    <button
                      onClick={() => onEdit(cls)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-600 hover:bg-stone-100 transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" /> {t('admin.edit')}
                    </button>
                    <button
                      onClick={() => onDelete(cls)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-500 hover:bg-rose-50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> {t('admin.deleteClass')}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ClassApproval({ schoolPublished, busy, disabled, onApprove }: {
  schoolPublished: boolean;
  busy: boolean;
  disabled: boolean;
  onApprove: () => void;
}) {
  const { t } = useI18n();
  if (!schoolPublished) return <p className="px-2.5 py-1.5 text-xs text-stone-500">{t('admin.approveSchoolFirst')}</p>;
  return (
    <button type="button" onClick={onApprove} disabled={disabled}
      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-60">
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
      {t('admin.approveStudio')}
    </button>
  );
}

function StudiosTab({
  groups,
  publishedGroups,
  pendingLessons,
  approvingLessonKey,
  onApproveLesson,
  canLocate,
  classes,
  onAdd,
  onAddDraft,
  onEdit,
  onDelete,
  onApprove,
  approvingStoreId,
  onLocateAll,
  locating,
  tCat,
}: {
  groups: SchoolGroup[];
  publishedGroups: SchoolGroup[];
  pendingLessons: { group: SchoolGroup; lessons: Parameters<typeof publishStudioClass>[0][] }[];
  approvingLessonKey: string | null;
  onApproveLesson: (lesson: Parameters<typeof publishStudioClass>[0]) => void;
  canLocate: boolean;
  classes: ClassItem[];
  onAdd: () => void;
  onAddDraft: () => void;
  onEdit: (group: SchoolGroup) => void;
  onDelete: (group: SchoolGroup) => void;
  onApprove: (group: SchoolGroup, inviteOwner?: boolean) => void;
  approvingStoreId: string | null;
  onLocateAll: () => void;
  locating: { done: number; total: number } | null;
  tCat: (cat: string) => string;
}) {
  const { t, tArea, lang } = useI18n();
  const areas = new Map<string, SchoolGroup[]>();
  for (const group of publishedGroups) {
    const area = tArea(group.school.area.trim()) || (lang === 'el' ? 'Χωρίς περιοχή' : 'No area');
    const schools = areas.get(area) ?? [];
    schools.push(group);
    areas.set(area, schools);
  }
  const alphabetical = new Intl.Collator(lang, { sensitivity: 'base', numeric: true });
  const sortedAreas = [...areas].sort(([first], [second]) => alphabetical.compare(first, second));
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <button
          onClick={onAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 transition-colors"
        >
          <Plus className="w-4 h-4" /> {t('admin.addStudio')}
        </button>
        <button type="button" onClick={onAddDraft}
          className="inline-flex items-center gap-2 rounded-xl border border-teal-200 px-4 py-2.5 text-sm font-semibold text-teal-800 hover:bg-teal-50">
          <Plus className="h-4 w-4" aria-hidden="true" />
          {lang === 'el' ? 'Προσθήκη αδημοσίευτης σχολής' : 'Add unpublished school'}
        </button>
        {canLocate && (
          <button
            onClick={onLocateAll}
            disabled={locating !== null}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-stone-200 text-stone-600 text-sm font-semibold hover:bg-stone-50 transition-colors disabled:opacity-60"
          >
            {locating ? <Loader2 className="w-4 h-4 animate-spin" /> : <MapPin className="w-4 h-4" />}
            {locating ? t('admin.locating', { done: locating.done, total: locating.total }) : t('admin.locateAll')}
          </button>
        )}
      </div>

      <h2 className="mb-3 text-base font-semibold text-stone-900">{t('admin.studiosAwaitingApproval')}</h2>
      {groups.length === 0 && pendingLessons.length === 0 ? (
        <div className="rounded-xl border border-stone-200 bg-white px-4 py-3 text-stone-500">
          <p className="text-sm">{t('admin.noPendingStudios')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {groups.map((group) => {
            const store = group.school;
            const lessonNames = new Set([
              ...classes.filter((cls) => group.storeIds.has(cls.store_id)).map((cls) => cls.title),
              ...combineSchoolSchedules(group.stores).rows.map((row) => row.lesson),
            ].map((name) => name.trim().toLowerCase()).filter(Boolean));
            return (
              <div key={store.id} className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden flex">
                <div className="w-24 h-24 flex-shrink-0 bg-stone-100">
                  {store.image_url ? (
                    <img src={store.image_url} alt={store.name} className="w-full h-full object-cover" />
                  ) : null}
                </div>
                <div className="flex-1 p-3.5 flex flex-col justify-between">
                  <div>
                    <span className="inline-block px-2 py-0.5 rounded-full text-xs font-semibold mb-1 bg-stone-100 text-stone-700">
                      {tCat(store.category)}
                    </span>
                    <h3 className="text-sm font-bold text-stone-900 leading-tight">{store.name}</h3>
                    <p className="text-xs text-stone-400 mt-0.5">
                      {tArea(store.area)} · {lessonNames.size} {t('admin.classes').toLowerCase()}
                    </p>
                    {store.disability_access && (
                      <span className="inline-flex items-center gap-1 mt-1 text-xs text-emerald-600">
                        <Accessibility className="w-3 h-3" /> {t('detail.accessible')}
                      </span>
                    )}
                    {!store.geocoded_at && (
                      <p className="text-xs text-amber-600 mt-1">
                        {store.latitude == null ? t('admin.notOnMap') : t('admin.approxLocation')}
                      </p>
                    )}
                    {store.school_manager && (
                      <p className="text-xs text-stone-500 mt-1">{t('detail.schoolManager')}: {store.school_manager}</p>
                    )}
                    {store.accessibility_info && (
                      <p className="text-xs text-stone-500 mt-0.5">{store.accessibility_info}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1 mt-2">
                    <button
                      type="button"
                      onClick={() => onApprove(group)}
                      disabled={approvingStoreId !== null}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-60 transition-colors"
                    >
                      {approvingStoreId === store.id
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <Check className="w-3.5 h-3.5" />}
                      {t('admin.publishOnly')}
                    </button>
                    <button
                      type="button"
                      onClick={() => onApprove(group, true)}
                      disabled={approvingStoreId !== null}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-60"
                    >
                      {t('admin.publishAndInvite')}
                    </button>
                    <button
                      onClick={() => onEdit(group)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-600 hover:bg-stone-100 transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" /> {t('admin.edit')}
                    </button>
                    <button
                      onClick={() => onDelete(group)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-500 hover:bg-rose-50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> {t('admin.deleteClass')}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {pendingLessons.length > 0 && (
        <ul className="mt-3 space-y-3">
          {pendingLessons.map(({ group, lessons }) => (
            <li key={group.school.id} className="rounded-xl border border-teal-100 bg-white p-4">
              <h3 className="text-sm font-bold">{group.school.name}</h3>
              <p className="mt-1 text-xs text-stone-600">
                {lang === 'el' ? 'Μαθήματα προς έγκριση' : 'Classes awaiting approval'}
              </p>
              <ul className="mt-2 divide-y divide-stone-100">
                {lessons.map((lesson) => {
                  const key = 'id' in lesson ? lesson.id : lesson.key;
                  const details = 'id' in lesson ? lesson : lesson.lesson;
                  return (
                    <li key={key} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <div>
                        <p className="font-medium">{details.title}</p>
                        <p className="text-xs text-stone-600">{details.weekly_schedule}</p>
                      </div>
                      <button type="button" disabled={approvingLessonKey !== null}
                        onClick={() => onApproveLesson(lesson)}
                        aria-label={t('admin.approveStudio') + ' ' + details.title}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-60">
                        {approvingLessonKey === key ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
                        {t('admin.approveStudio')}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
      <section className="mt-8">
        <h2 className="mb-3 text-base font-semibold text-stone-900">
          {t('admin.publishedSchools')} ({publishedGroups.length})
        </h2>
        {publishedGroups.length === 0 ? (
          <p className="rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm text-stone-500">
            {t('admin.noPublishedSchools')}
          </p>
        ) : (
          <div className="space-y-2">
            {sortedAreas.map(([area, schools]) => (
              <details key={area} className="overflow-hidden rounded-xl border border-teal-100 bg-white">
                <summary className="cursor-pointer rounded-xl px-4 py-3 text-sm font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline focus-visible:outline-inset focus-visible:outline-teal-700">
                  <span className="ml-1">{area}</span>
                  <span className="ml-2 rounded-full bg-teal-100 px-2 py-0.5 text-xs">{schools.length}</span>
                </summary>
                <ul className="divide-y divide-stone-200 border-t border-teal-100">
                  {schools.sort((first, second) => alphabetical.compare(first.school.name, second.school.name)).map((group) => (
                    <li key={group.school.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                      <div>
                        <p className="text-sm font-semibold text-stone-900">{group.school.name}</p>
                        <p className="mt-0.5 text-xs text-stone-500">
                          {group.school.address}
                        </p>
                      </div>
                      <button type="button" onClick={() => onEdit(group)}
                        aria-label={`${t('admin.editSchool')}: ${group.school.name}`}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50">
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        {t('admin.edit')}
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

type SchoolOwnerAccess = {
  store_id: string;
  email: string | null;
  status: 'linked' | 'pending' | 'unconfirmed' | 'reserved';
};

function AdminSchoolOwnersTab({ schools, storesError, onRetry }: {
  schools: SchoolGroup[];
  storesError: boolean;
  onRetry: () => void;
}) {
  const { lang, tArea } = useI18n();
  const el = lang === 'el';
  const [rows, setRows] = useState<SchoolOwnerAccess[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data, error } = await supabase.rpc('admin_list_school_owner_access');
        if (error || !Array.isArray(data)) throw error ?? new Error('Invalid owner access list');
        if (active) setRows(data);
      } catch {
        if (active) setFailed(true);
      }
    }
    void load();
    return () => { active = false; };
  }, [attempt]);

  const labels = {
    linked: el ? 'Λογαριασμός συνδεδεμένος' : 'Account linked',
    pending: el ? 'Πρόσκληση σε εκκρεμότητα' : 'Invitation pending',
    unconfirmed: el ? 'Εκκρεμεί επιβεβαίωση email' : 'Email confirmation pending',
    reserved: el ? 'Καταχωρισμένο email' : 'Email registered',
  };
  const ordered = [...schools].sort((a, b) => a.school.name.localeCompare(b.school.name, lang));
  return (
    <section className="rounded-2xl border border-teal-100 bg-white p-5 shadow-sm">
      <h2 className="mb-3 text-base font-semibold">{el ? 'Ιδιοκτήτες σχολών' : 'School owners'}</h2>
      {failed || storesError ? (
        <div role="alert" className="text-sm text-rose-700">
          <p>{el ? 'Δεν φορτώθηκε η πρόσβαση των ιδιοκτητών.' : 'Could not load school owner access.'}</p>
          <button type="button" className="mt-2 font-semibold underline" onClick={() => {
            if (storesError) onRetry();
            else { setFailed(false); setAttempt((previous) => previous + 1); }
          }}>
            {el ? 'Δοκίμασε ξανά' : 'Try again'}
          </button>
        </div>
      ) : rows === null ? (
        <p role="status" className="text-sm text-stone-600">{el ? 'Φόρτωση…' : 'Loading…'}</p>
      ) : ordered.length === 0 ? (
        <p className="text-sm text-stone-600">{el ? 'Δεν υπάρχουν δημοσιευμένες σχολές.' : 'There are no published schools.'}</p>
      ) : (
        <ul className="divide-y divide-stone-200">
          {ordered.map((group) => {
            const access = new Map<string, SchoolOwnerAccess>();
            for (const row of rows) {
              if (group.storeIds.has(row.store_id)) access.set(JSON.stringify([row.email, row.status]), row);
            }
            return (
              <li key={group.school.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                <div>
                  <h3 className="font-semibold">{group.school.name}</h3>
                  <p className="text-xs text-stone-600">{tArea(group.school.area)}</p>
                </div>
                {access.size ? (
                  <ul className="min-w-0 space-y-2">
                    {[...access].map(([key, row]) => (
                      <li key={key} className="flex flex-wrap items-center gap-2">
                        {row.email && <span className="break-all text-stone-700">{row.email}</span>}
                        <span className={row.status === 'linked' ? 'rounded-full bg-teal-50 px-2 py-1 text-xs text-teal-800' : 'rounded-full bg-amber-50 px-2 py-1 text-xs text-amber-800'}>
                          {labels[row.status]}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : <span className="self-start rounded-full bg-stone-100 px-2 py-1 text-xs text-stone-700">
                  {el ? 'Χωρίς λογαριασμό' : 'No account'}
                </span>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

type AdminMember = {
  id: string;
  full_name: string | null;
  email: string | null;
  created_at: string;
  email_confirmed: boolean;
  request_count: number;
};

function AdminMembersTab() {
  const { lang } = useI18n();
  const el = lang === 'el';
  const [result, setResult] = useState<{ members: AdminMember[] | null; failed: boolean }>({ members: null, failed: false });
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data, error } = await supabase.rpc('admin_list_members');
        if (error || !Array.isArray(data)) throw error ?? new Error('Invalid member list');
        if (active) setResult({ members: data, failed: false });
      } catch {
        if (active) setResult({ members: null, failed: true });
      }
    }
    void load();
    return () => { active = false; };
  }, [attempt]);

  const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase(lang);
  const query = normalize(search.trim());
  const members = result.members?.filter((member) => !query ||
    [member.full_name, member.email].some((value) => value && normalize(value).includes(query)));
  const date = new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeZone: 'Europe/Athens' });

  return (
    <section className="rounded-2xl border border-teal-100 bg-white p-5 shadow-sm">
      <h2 className="text-sm font-semibold text-teal-900">{el ? 'Εγγεγραμμένα μέλη' : 'Registered members'}</h2>
      {result.failed ? (
        <div role="alert" className="mt-2 text-sm text-rose-700">
          <p>{el ? 'Δεν φορτώθηκε η λίστα μελών.' : 'Could not load the member list.'}</p>
          <button type="button" className="mt-2 font-semibold underline" onClick={() => {
            setResult({ members: null, failed: false });
            setAttempt((previous) => previous + 1);
          }}>
            {el ? 'Δοκίμασε ξανά' : 'Try again'}
          </button>
        </div>
      ) : result.members === null ? (
        <p role="status" className="mt-2 text-sm text-stone-600">{el ? 'Φόρτωση…' : 'Loading…'}</p>
      ) : (
        <>
            <p className="mt-2 text-3xl font-bold tabular-nums text-teal-800">{result.members.length.toLocaleString(lang)}</p>
            <label className="mt-4 block max-w-sm text-sm font-medium">
              {el ? 'Αναζήτηση μελών' : 'Search members'}
              <input type="search" value={search} onChange={(event) => setSearch(event.target.value)}
                placeholder={el ? 'Όνομα ή email' : 'Name or email'}
                className="mt-1 w-full rounded-xl border border-teal-200 px-3 py-2 focus-visible:outline-teal-700" />
            </label>
            {members?.length ? (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-teal-50 text-teal-900">
                    <tr>
                      <th scope="col" className="p-3">{el ? 'Ονοματεπώνυμο' : 'Full name'}</th>
                      <th scope="col" className="p-3">Email</th>
                      <th scope="col" className="p-3">{el ? 'Εγγραφή' : 'Joined'}</th>
                      <th scope="col" className="p-3">{el ? 'Κατάσταση email' : 'Email status'}</th>
                      <th scope="col" className="p-3">{el ? 'Αιτήματα μαθημάτων' : 'Class requests'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {members.map((member) => (
                      <tr key={member.id}>
                        <td className="p-3 font-medium">{member.full_name || '—'}</td>
                        <td className="p-3">{member.email || '—'}</td>
                        <td className="whitespace-nowrap p-3">{date.format(new Date(member.created_at))}</td>
                        <td className="p-3">{member.email_confirmed
                          ? (el ? 'Επιβεβαιωμένο' : 'Confirmed')
                          : (el ? 'Σε εκκρεμότητα' : 'Pending')}</td>
                        <td className="p-3 tabular-nums">{member.request_count.toLocaleString(lang)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="mt-4 text-sm text-stone-600">{el ? 'Δεν βρέθηκαν μέλη.' : 'No members found.'}</p>}
          </>
      )}
    </section>
  );
}

function ClassFormModal({
  cls,
  stores,
  onClose,
  onSaved,
}: {
  cls: ClassItem | null;
  stores: Store[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t, tCat, lang } = useI18n();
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
    category: cls?.category ?? 'Basketball',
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
      instructor: form.instructor.trim(),
      age_min: parseInt(form.age_min, 10) || 4,
      age_max: form.age_max ? parseInt(form.age_max, 10) : null,
      price_eur: parsePrice(form.cost).value,
      schedule_cost: form.cost.trim() || null,
      duration_minutes: parseInt(form.duration_minutes, 10) || 60,
      capacity: parseCapacity(form.capacity).value,
      weekly_schedule: form.weekly_schedule.trim(),
      image_url: form.image_url.trim() || null,
    };

    let errMsg = '';
    if (cls) {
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
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{tCat(cat)}</option>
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
