import { ModalViewport } from '@/components/ModalViewport';
import { MonthlyPackageEditor } from '@/components/MonthlyPackageEditor';
import { useEffect, useState } from 'react';
import { Loader2, AlertCircle, Eye, EyeOff, X } from 'lucide-react';
import { supabase, type ClassItem, type Store } from '@/lib/supabase';
import { useI18n } from '@/lib/i18nContext';
import { useAuth } from '@/lib/authContext';
import { geocodeAddress } from '@/lib/geocode';
import { SchoolListingFields } from '@/components/SchoolListingFields';
import { combineScheduleDays, emptyListingValues, expandScheduleDays, type ListingFormValues } from '@/lib/listingForm';
import { studioInputCls, studioLabelCls } from '@/lib/studioForm';
import { combineSchoolSchedules, type SchoolGroup } from '@/lib/schoolGroups';
import { publishStudioClass, studioClassIds, studioScheduleDrafts } from '@/lib/studioClassApproval';
import { localizeScheduleDays, parseScheduleRows, scheduleRowsForEditing } from '@/lib/scheduleDisplay';
import { schoolLessonUpdates, syncSchoolLessons } from '@/lib/syncSchoolLessons';
import { planClasses, scheduledClassFields } from '@/lib/schoolPublish';
import { newStudioScheduleRow, type StudioScheduleRow } from '@/lib/studioScheduleRow';
import { StudioScheduleEditor } from '@/components/StudioScheduleEditor';

type Props = {
  store: Store | null;
  addClass?: boolean;
  branchOf?: Store;
  ownerBranchRequest?: boolean;
  onAddBranch?: () => void;
  schoolGroup?: SchoolGroup;
  schoolClasses?: ClassItem[];
  ownerMode?: boolean;
  showOwnerInvite?: boolean;
  onClassPublished?: () => void;
  onClose: () => void;
  onSaved: () => void;
};

const toFormValues = (store: Store | null): ListingFormValues => ({
  ...emptyListingValues(),
  ...(store
    ? {
        name: store.name,
        description: store.description ?? '',
        category: store.category,
        categories: store.categories ?? undefined,
        area: store.area,
        address: store.address ?? '',
        phone: store.phone ?? '',
        email: store.email ?? '',
        image_url: store.image_url ?? '',
        photo_url_1: store.photo_url_1 ?? '',
        photo_url_2: store.photo_url_2 ?? '',
        photo_url_3: store.photo_url_3 ?? '',
        photo_url_4: store.photo_url_4 ?? '',
        school_manager: store.school_manager ?? '',
        offers_free_trial: store.offers_free_trial ?? true,
        disability_access: store.disability_access ?? false,
        accessibility_info: store.accessibility_info ?? '',
      }
    : {}),
  schedule: [],
});

export function StudioFormModal({ store, branchOf, ownerBranchRequest = false, onAddBranch, schoolGroup, schoolClasses, ownerMode = false, onClassPublished, showOwnerInvite = false, addClass = false, onClose, onSaved }: Props) {
  const { t, lang } = useI18n();
  const el = lang === 'el';
  const { session, isAdmin, user } = useAuth();
  const [form, setForm] = useState<ListingFormValues>(() => branchOf
    ? { ...toFormValues(branchOf), area: '', address: '',
        ...(ownerBranchRequest ? {
          phone: '', email: user?.email ?? '', image_url: '', photo_url_1: '', photo_url_2: '',
          photo_url_3: '', photo_url_4: '', disability_access: false, accessibility_info: '',
        } : {}) }
    : toFormValues(store));
  const [rateInfo, setRateInfo] = useState(store?.rate_info ?? '');
  // The schedule starts as an editable table (read from schedule_rows or from the saved
  // weekly_schedule); text that cannot be turned into rows is kept, never dropped.
  const [loaded] = useState(() => {
    if (!schoolGroup) return scheduleRowsForEditing(store ?? {});
    const { rows, notes } = combineSchoolSchedules(schoolGroup.stores);
    return { rows, text: notes.join('\n\n') };
  });
  const [newClass] = useState(() => addClass ? newStudioScheduleRow() : null);
  const [scheduleRows, setScheduleRows] = useState<StudioScheduleRow[]>(() =>
    [...(newClass ? [newClass] : []), ...combineScheduleDays(loaded.rows).map((r) => ({ ...r, id: crypto.randomUUID() }))]
  );
  const [legacyText, setLegacyText] = useState(loaded.text);
  const [ownerEmail, setOwnerEmail] = useState('');
  const [invitationSaved, setInvitationSaved] = useState(false);
  const [creatingOwnerAccess, setCreatingOwnerAccess] = useState(false);
  const [ownerPassword, setOwnerPassword] = useState('');
  const [showOwnerPassword, setShowOwnerPassword] = useState(false);
  const validOwnerPassword = [...ownerPassword].length >= 8
    && /\d/.test(ownerPassword) && /[\p{P}\p{S}]/u.test(ownerPassword)
    && new TextEncoder().encode(ownerPassword).length <= 72;
  const [ownerAccessCreated, setOwnerAccessCreated] = useState(false);
  const [ownerExistingLinked, setOwnerExistingLinked] = useState(false);
  const [owners, setOwners] = useState<{ email: string; confirmed: boolean }[] | null>(null);
  const [ownerStatusError, setOwnerStatusError] = useState(false);
  const storeId = store?.id;
  const accessToken = session?.access_token;

  useEffect(() => {
    if (!showOwnerInvite || !isAdmin || !storeId || !accessToken) return;
    let active = true;
    void supabase.functions.invoke('invite-school-owner', {
      headers: { Authorization: `Bearer ${accessToken}` },
      body: { action: 'status', storeId },
    }).then(({ data, error }) => {
      if (!active) return;
      const valid = !error && Array.isArray(data?.owners);
      setOwnerStatusError(!valid);
      setOwners(valid ? data.owners : null);
    });
    return () => { active = false; };
  }, [showOwnerInvite, isAdmin, storeId, accessToken, invitationSaved, ownerAccessCreated]);
  const [mapCoordinates, setMapCoordinates] = useState('');
  const [uploadCount, setUploadCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [publishedKeys, setPublishedKeys] = useState<Set<string>>(() => new Set());
  const [approvingKey, setApprovingKey] = useState<string | null>(null);
  const [approvalError, setApprovalError] = useState<string | null>(null);
  const savedClasses = schoolClasses ?? [];
  const studioIds = onClassPublished && schoolGroup
    ? studioClassIds([schoolGroup], savedClasses)
    : new Set<string>();
  const drafts = onClassPublished && schoolGroup ? studioScheduleDrafts(schoolGroup, savedClasses) : [];

  const approve = async (key: string, item: Parameters<typeof publishStudioClass>[0]) => {
    if (!onClassPublished || approvingKey) return;
    setApprovingKey(key);
    setApprovalError(null);
    try {
      const result = await publishStudioClass(item);
      if (result.error) {
        setApprovalError(`${t('admin.errorSave')} (${result.error.message})`);
        return;
      }
      if (!result.data?.length) {
        setApprovalError(t('admin.classApprovalNoUpdate'));
        return;
      }
      setPublishedKeys((previous) => new Set(previous).add(key));
      onClassPublished();
    } catch (err) {
      setApprovalError(err instanceof Error && err.message
        ? `${t('admin.errorSave')} (${err.message})`
        : t('admin.errorSave'));
    } finally {
      setApprovingKey(null);
    }
  };

  const approvalButton = (key: string, item: Parameters<typeof publishStudioClass>[0]) => (
    <button type="button" disabled={approvingKey !== null || saving} onClick={() => void approve(key, item)}
      className="rounded-lg px-2 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-60">
      {approvingKey === key ? <Loader2 className="h-4 w-4 animate-spin" /> : t('admin.approveStudio')}
    </button>
  );

  const saveOwnerInvitation = async () => {
    if (!showOwnerInvite || !store || !ownerEmail.trim()) return true;
    const { error: inviteError } = await supabase.from('studio_owner_invites').upsert(
      { email: ownerEmail.trim().toLowerCase(), store_id: store.id },
      { onConflict: 'email' },
    );
    if (inviteError) {
      setError(`${t('admin.errorSave')} (${inviteError.message})`);
      return false;
    }
    return true;
  };

  const sendOwnerInvitation = async () => {
    if (!store || !showOwnerInvite) return false;
    if (!isAdmin || !session || (session.expires_at && session.expires_at <= Date.now() / 1000)) {
      setError(lang === 'el' ? 'Η συνεδρία έληξε. Συνδέσου ξανά ως διαχειριστής.' : 'Your session expired. Sign in again as an administrator.');
      return false;
    }
    const { data, error: sendError } = await supabase.functions.invoke('invite-school-owner', {
      headers: { Authorization: `Bearer ${session.access_token}` },
      body: { email: ownerEmail.trim(), storeId: store.id },
    });
    if (!sendError) {
      setOwnerExistingLinked(Boolean(data?.linked));
      if (data?.linked) setOwnerAccessCreated(true);
      return true;
    }
    const context = sendError.context;
    if (context instanceof Response && context.status === 401) {
      setError(lang === 'el' ? 'Η πρόσκληση δεν στάλθηκε. Συνδέσου ξανά ως διαχειριστής.' : 'The invitation was not sent. Sign in again as an administrator.');
      return false;
    }
    const detail = context instanceof Response ? await context.json().catch(() => null) : null;
    const message = lang === 'el' ? 'Δεν στάλθηκε η πρόσκληση.' : 'The invitation was not sent.';
    setError(detail?.message ? `${message} (${detail.message})` : message);
    return false;
  };

  const linkExistingOwner = async (event: React.MouseEvent<HTMLButtonElement>) => {
    if (saving || !store?.published_at || !isAdmin || !accessToken) return;
    const input = event.currentTarget.form?.querySelector<HTMLInputElement>('[name="owner-invite-email"]');
    if (!input?.reportValidity() || !ownerEmail.trim()) return;
    setSaving(true); setError(null); setOwnerAccessCreated(false); setInvitationSaved(false);
    try {
      const { data, error } = await supabase.functions.invoke('invite-school-owner', {
        headers: { Authorization: `Bearer ${accessToken}` }, body: { action: 'link-existing', storeId: store.id, email: ownerEmail.trim() },
      });
      if (error || !data?.linked) {
        const detail = error?.context instanceof Response ? await error.context.json().catch(() => null) : null;
        setError(detail?.message === 'No existing account for this email'
          ? (el ? 'Δεν βρέθηκε υπάρχων λογαριασμός με αυτό το email.' : 'No existing account was found for this email.')
          : (el ? 'Δεν ολοκληρώθηκε η σύνδεση του λογαριασμού.' : 'Could not link the account.'));
      } else {
        setOwnerExistingLinked(true); setOwnerAccessCreated(true); setCreatingOwnerAccess(false); setOwnerPassword('');
      }
    } catch { setError(el ? 'Δεν ολοκληρώθηκε η σύνδεση του λογαριασμού.' : 'Could not link the account.'); }
    finally { setSaving(false); }
  };

  const createOwnerAccess = async (event: React.MouseEvent<HTMLButtonElement>) => {
    if (saving || !store?.published_at || !isAdmin || !accessToken) return;
    const input = event.currentTarget.form?.querySelector<HTMLInputElement>('[name="owner-invite-email"]');
    if (!input?.reportValidity() || !ownerEmail.trim() || !validOwnerPassword) return;
    setSaving(true);
    setError(null);
    setOwnerAccessCreated(false);
    setInvitationSaved(false);
    const failure = el ? 'Δεν επιβεβαιώθηκε η δημιουργία πρόσβασης. Έλεγξε την κατάσταση του λογαριασμού.' : 'Access creation could not be confirmed. Check the account status.';
    try {
      const { data, error: createError } = await supabase.functions.invoke('invite-school-owner', {
        headers: { Authorization: `Bearer ${accessToken}` },
        body: { action: 'create-access', storeId: store.id, email: ownerEmail.trim(), password: ownerPassword },
      });
      if ((data?.created === true || data?.linked === true) && !createError) {
        setOwnerExistingLinked(Boolean(data?.linked));
        setOwnerPassword('');
        setShowOwnerPassword(false);
        setOwnerEmail('');
        setCreatingOwnerAccess(false);
        setOwnerAccessCreated(true);
      } else {
        const response = createError?.context;
        const detail = response instanceof Response ? await response.json().catch(() => null) : null;
        setError(detail?.message === 'Email already registered'
          ? (el ? 'Υπάρχει ήδη λογαριασμός με αυτό το email.' : 'An account already exists for this email.')
          : failure);
      }
    } catch {
      setError(failure);
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || uploadCount > 0) return;
    setSaving(true);
    setError(null);

    const address = form.address.trim();
    const addressChanged = !store || (store.address ?? '').trim() !== address || store.area !== form.area;
    let geo: Record<string, string | number | null> = {};
    if (mapCoordinates.trim()) {
      const point = mapCoordinates.trim().match(/^([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)$/);
      const latitude = Number(point?.[1]);
      const longitude = Number(point?.[2]);
      if (!point || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
        setError(t('form.invalidMapCoordinates'));
        setSaving(false);
        return;
      }
      geo = { latitude, longitude, geocoded_at: new Date().toISOString() };
    } else if (form.latitude != null && form.longitude != null) {
      geo = { latitude: form.latitude, longitude: form.longitude, geocoded_at: new Date().toISOString() };
    } else if (!addClass && (addressChanged || !store?.geocoded_at)) {
      const point = await geocodeAddress(address, form.area);
      if (point) {
        geo = { latitude: point.latitude, longitude: point.longitude, geocoded_at: new Date().toISOString() };
      } else if (addressChanged) {
        // never keep a location that belongs to the old address
        geo = { latitude: null, longitude: null, geocoded_at: null };
      }
    }

    const savedRows = expandScheduleDays(scheduleRows)
      .map((r) => {
        const row: Record<string, string> = {
          lesson: r.lesson.trim(),
          ...(r.category?.trim() ? { category: r.category.trim() } : {}),
          day: r.day.trim(),
          time: r.time.trim(),
          ages: r.ages.trim(),
          cost: r.cost.trim(),
          availability: r.availability.trim(),
        };
        if (r.note?.trim()) row.note = r.note.trim();
        if (r.duration.trim()) row.duration = r.duration.trim();
        return row;
      })
      .filter((r) => Object.values(r).some(Boolean));

    const notes = legacyText.trim();
    const weeklySchedule = savedRows.length
      ? JSON.stringify(notes ? { rows: savedRows, notes } : savedRows)
      : notes || null;

    let lessonUpdates: ReturnType<typeof schoolLessonUpdates> = [];
    try {
      if (ownerMode && (!store || !schoolClasses)) throw new Error(t('admin.errorSave'));
      if (store && (schoolGroup || ownerMode) && schoolClasses) {
        lessonUpdates = schoolLessonUpdates(loaded.rows, parseScheduleRows(weeklySchedule) ?? [], schoolClasses, ownerMode);
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : t('admin.errorSave'));
      setSaving(false);
      return;
    }

    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      category: form.category,
      categories: form.categories?.length ? form.categories : [form.category],
      area: form.area,
      address,
      ...(!store || (showOwnerInvite && store.phone !== undefined) ? { phone: form.phone.trim() } : {}),
      ...(!store || (showOwnerInvite && store.email !== undefined) ? { email: form.email.trim() } : {}),
      image_url: form.image_url || null,
      photo_url_1: form.photo_url_1 || null,
      photo_url_2: form.photo_url_2 || null,
      photo_url_3: form.photo_url_3 || null,
      photo_url_4: form.photo_url_4 || null,
      school_manager: form.school_manager.trim() || null,
      offers_free_trial: form.offers_free_trial,
      disability_access: form.disability_access,
      accessibility_info: form.accessibility_info.trim() || null,
      rate_info: rateInfo.trim() || null,
      weekly_schedule: weeklySchedule,
      ...geo,
    };

    if (ownerBranchRequest && branchOf) {
      try {
        const plans = planClasses(parseScheduleRows(weeklySchedule) ?? []);
        const lessons = plans.map((plan) => ({ ...plan, ...scheduledClassFields(branchOf.id, plan) }));
        const { error: requestError } = await supabase.rpc('owner_submit_school_branch', {
          p_parent: branchOf.id,
          p_details: payload,
          p_lessons: lessons,
        });
        if (requestError) {
          setError(requestError.message.includes('branch_already_exists')
            ? (el ? 'Υπάρχει ήδη παράρτημα ή αίτημα σε αυτή τη διεύθυνση.' : 'A branch or request already exists at this address.')
            : (el ? 'Το αίτημα δεν στάλθηκε. Ελέγξτε τα στοιχεία και δοκιμάστε ξανά.' : 'The request could not be sent. Check the details and retry.'));
          setSaving(false);
          return;
        }
        onSaved();
      } catch {
        setError(el ? 'Το αίτημα δεν στάλθηκε. Δοκιμάστε ξανά.' : 'The request could not be sent. Please retry.');
        setSaving(false);
      }
      return;
    }

    let res;
    if (store) {
      const ids = schoolGroup ? [...schoolGroup.storeIds] : [store.id];
      const profile = schoolGroup || ownerMode ? { ...payload, weekly_schedule: undefined } : payload;
      const result = addClass && (schoolGroup || ownerMode) ? { error: null, data: ids.map(id => ({ id })) }
        : await supabase.from('stores').update(addClass ? { weekly_schedule: weeklySchedule } : profile).in('id', ids).select('id');
      if (!result.error && result.data?.length !== ids.length) {
        setError(t('admin.errorSave'));
        setSaving(false);
        return;
      }
      res = result;
    } else {
      res = await supabase.from('stores').insert([{ ...payload, ...(branchOf ? { parent_store_id: branchOf.id } : {}) }]);
    }

    if (res.error) {
      setError(`${t('admin.errorSave')} (${res.error.message})`);
      setSaving(false);
      return;
    }

    if (store && ownerMode && schoolClasses) {
      try {
        const plans = planClasses(parseScheduleRows(weeklySchedule) ?? []);
        const titleKey = (value: string) => value.trim().normalize('NFC').toLowerCase();
        const additions = plans.filter((plan) => !schoolClasses.some((cls) => titleKey(cls.title) === titleKey(plan.title)))
          .map((plan) => ({ ...plan, ...scheduledClassFields(store.id, plan) }));
        const { data, error: syncError } = await supabase.rpc('owner_save_school_schedule', {
          p_store_id: store.id, p_weekly_schedule: weeklySchedule, p_lessons: lessonUpdates, p_new_lessons: additions,
        });
        if (syncError || data !== lessonUpdates.length + additions.length) throw syncError ?? new Error('Sync failed');
      } catch {
        setError(el ? 'Δεν αποθηκεύτηκαν τα μαθήματα. Δοκιμάστε ξανά ή επικοινωνήστε με την υποστήριξη.'
          : 'Lessons could not be saved. Please retry or contact support.');
        setSaving(false);
        return;
      }
    } else if (store && schoolGroup) {
      try {
        await syncSchoolLessons([...schoolGroup.storeIds], weeklySchedule, lessonUpdates);
      } catch {
        setError(el ? 'Το πρόγραμμα και τα μαθήματα δεν αποθηκεύτηκαν. Δοκιμάστε ξανά.'
          : 'The schedule and lessons were not saved. Please retry.');
        setSaving(false);
        return;
      }
    }

    if (!(await saveOwnerInvitation())) {
      setSaving(false);
      return;
    }
    onSaved();
  };

  return (
    <ModalViewport>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl lg:max-w-[1600px] max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 sticky top-0 bg-white z-10">
          <h2 className="text-lg font-bold text-stone-900">
            {addClass ? t('lf.addLesson').replace(/^\+\s*/, '') : branchOf ? (el ? 'Προσθήκη παραρτήματος' : 'Add branch') : store ? t('admin.editStudio') : t('admin.addStudio')}
          </h2>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-600 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4">
          {ownerBranchRequest && <p className="rounded-xl bg-teal-50 p-3 text-sm text-teal-900">
            {el ? 'Το παράρτημα και τα μαθήματά του θα δημοσιευτούν μετά την έγκριση του διαχειριστή.'
              : 'The branch and its lessons will be published after administrator approval.'}
          </p>}
          {!addClass && <>
            <SchoolListingFields
              values={form}
              onChange={setForm}
              onImageUploadingChange={(uploading) => setUploadCount((count) => count + (uploading ? 1 : -1))}
              showPrivacy={false}
              showSchedule={false}
              showContact={!store || (showOwnerInvite && store.phone !== undefined && store.email !== undefined)}
            />
            <div>
              <label className={studioLabelCls}>{t('form.rateInfo')}</label>
              <input value={rateInfo} onChange={(e) => setRateInfo(e.target.value)} placeholder={t('form.rateInfoPh')} className={studioInputCls} />
            </div>
          </>}
          <div>
            <label className={studioLabelCls}>{t('form.studioSchedule')}</label>
            <StudioScheduleEditor allowCompanion={isAdmin && !ownerMode} newClassId={newClass?.id} rows={scheduleRows} onChange={setScheduleRows} />
            {legacyText && (
              <div className="mt-3">
                <textarea value={legacyText} onChange={(e) => setLegacyText(e.target.value)} className={studioInputCls} />
                <p className="text-xs text-stone-400 mt-1.5">{t('form.legacyScheduleNote')}</p>
              </div>
            )}
          </div>

          {schoolGroup && (
            <label className="block">
              <span className={studioLabelCls}>{t('form.mapCoordinates')}</span>
              <input
                value={mapCoordinates}
                onChange={(event) => setMapCoordinates(event.target.value)}
                placeholder={store?.latitude != null && store.longitude != null && store.geocoded_at
                  ? `${store.latitude}, ${store.longitude}`
                  : '37.9700, 23.7500'}
                className={studioInputCls}
              />
            </label>
          )}

          {(savedClasses.length > 0 || drafts.length > 0) && (
            <div>
              <h3 className={studioLabelCls}>{t('admin.classes')}</h3>
              <ul className="divide-y divide-stone-200 rounded-xl border border-stone-200">
                {savedClasses.map((cls) => {
                  const source = schoolGroup?.stores.find((entry) => entry.id === cls.store_id);
                  const published = Boolean(cls.published_at || publishedKeys.has(cls.id));
                  return (
                    <li key={cls.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm text-stone-700">
                      <span>
                        <span className="font-medium">{cls.title}</span>
                        {cls.weekly_schedule && cls.weekly_schedule !== '-' && (
                          <span className="ml-2 text-stone-500">{localizeScheduleDays(cls.weekly_schedule, t)}</span>
                        )}
                      </span>
                      {onClassPublished && studioIds.has(cls.id) && (published ? (
                        <span className="text-xs font-semibold text-emerald-700">{t('admin.studioPublishedStatus')}</span>
                      ) : source?.published_at ? approvalButton(cls.id, { ...cls, store: source }) : null)}
                      {onClassPublished && <MonthlyPackageEditor cls={cls} onSaved={onClassPublished} />}
                    </li>
                  );
                })}
                {drafts.map((draft) => (
                  <li key={draft.key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm text-stone-700">
                    <span className="font-medium">{draft.lesson.title}</span>
                    {publishedKeys.has(draft.key) ? (
                      <span className="text-xs font-semibold text-emerald-700">{t('admin.studioPublishedStatus')}</span>
                    ) : approvalButton(draft.key, draft)}
                  </li>
                ))}
              </ul>
              {approvalError && <p role="alert" className="mt-2 text-sm text-rose-700">{approvalError}</p>}
            </div>
          )}

          {onAddBranch && (
            <button type="button" className="rounded-lg border border-teal-200 px-3 py-2 text-sm font-semibold text-teal-800"
              disabled={saving} onClick={onAddBranch}>
              {el ? '+ Προσθήκη παραρτήματος' : '+ Add branch'}
            </button>
          )}

          {showOwnerInvite && store && (
            <div>
              <div role="status" className="mb-3 rounded-lg bg-stone-50 p-3 text-sm text-stone-700">
                {ownerStatusError ? (el ? 'Η κατάσταση της πρόσκλησης δεν φορτώθηκε.' : 'Invitation status could not be loaded.')
                  : !owners ? (el ? 'Έλεγχος κατάστασης πρόσκλησης…' : 'Checking invitation status…')
                  : owners.length === 0 ? (el ? 'Δεν υπάρχει ενεργή πρόσκληση ιδιοκτήτη.' : 'No active owner invitation.')
                  : owners.map(({ email, confirmed }) => (
                    <div key={email} className="flex flex-wrap gap-x-2">
                      <span className="break-all font-medium">{email}</span>
                      <span>{confirmed ? (el ? 'Επιβεβαιωμένο email' : 'Email confirmed')
                        : (el ? 'Σε αναμονή ενεργοποίησης' : 'Awaiting activation')}</span>
                    </div>
                  ))}
              </div>
              <label className={studioLabelCls}>{t('form.ownerEmail')}</label>
              <input
                type="email"
                name="owner-invite-email"
                value={ownerEmail}
                onChange={(e) => { setOwnerEmail(e.target.value); setInvitationSaved(false); }}
                placeholder="owner@example.com"
                className={studioInputCls}
              />
              <p className="text-xs text-stone-400 mt-1.5">{t('form.ownerEmailHelp')}</p>
              <button type="button" disabled={saving || !ownerEmail.trim()}
                className="mt-2 rounded-lg border border-teal-200 px-3 py-2 text-sm font-semibold text-teal-800 disabled:opacity-50"
                onClick={async (event) => {
                  const input = event.currentTarget.form?.querySelector<HTMLInputElement>('[name="owner-invite-email"]');
                  if (!input?.reportValidity()) return;
                  setError(null);
                  setInvitationSaved(false);
                  setSaving(true);
                  try {
                    setInvitationSaved(await sendOwnerInvitation());
                  } catch {
                    setError(lang === 'el' ? 'Δεν στάλθηκε η πρόσκληση.' : 'The invitation was not sent.');
                  } finally {
                    setSaving(false);
                  }
                }}
              >
                {lang === 'el' ? 'Αποστολή πρόσκλησης ιδιοκτήτη' : 'Send owner invitation'}
              </button>
              {store.published_at && isAdmin && (
                <div className="mt-3 space-y-3">
                  <div>
                    <button type="button" disabled={saving || !ownerEmail.trim()} onClick={linkExistingOwner}
                      className="rounded-lg border border-teal-200 px-3 py-2 text-sm font-semibold text-teal-800 disabled:opacity-50">
                      {el ? 'Σύνδεση υπάρχοντος λογαριασμού' : 'Link existing account'}
                    </button>
                    <p className="mt-1 text-xs text-stone-500">{el ? 'Για ιδιοκτήτη που έχει ήδη λογαριασμό με αυτό το email. Διατηρεί τον ίδιο κωδικό.' : 'For an owner who already has an account with this email. Their password stays the same.'}</p>
                  </div>
                  {creatingOwnerAccess ? (
                    <>
                      <label className={studioLabelCls} htmlFor="school-owner-password">
                        {el ? 'Αρχικός κωδικός ιδιοκτήτη' : 'Initial owner password'}
                      </label>
                      <div className="relative max-w-xs">
                        <input id="school-owner-password" type={showOwnerPassword ? 'text' : 'password'}
                          autoComplete="new-password" minLength={8} aria-describedby="school-owner-password-hint"
                          value={ownerPassword} onChange={(event) => setOwnerPassword(event.target.value)}
                          onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }}
                          disabled={saving} className={`${studioInputCls} pr-12`} />
                        <button type="button" onClick={() => setShowOwnerPassword((visible) => !visible)}
                          aria-label={showOwnerPassword ? (el ? 'Απόκρυψη κωδικού' : 'Hide password') : (el ? 'Εμφάνιση κωδικού' : 'Show password')}
                          aria-controls="school-owner-password"
                          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-stone-600 hover:text-teal-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700">
                          {showOwnerPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                        </button>
                      </div>
                      <p id="school-owner-password-hint" className="mt-1 text-xs text-stone-500">
                        {el ? 'Τουλάχιστον 8 χαρακτήρες, με έναν αριθμό και ένα σύμβολο.' : 'At least 8 characters, including a number and a symbol.'}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button type="button" onClick={createOwnerAccess}
                          disabled={saving || !ownerEmail.trim() || !validOwnerPassword}
                          className="rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
                          {el ? 'Δημιουργία λογαριασμού' : 'Create account'}
                        </button>
                        <button type="button" disabled={saving} onClick={() => { setOwnerPassword(''); setShowOwnerPassword(false); setCreatingOwnerAccess(false); }}
                          className="rounded-lg border border-stone-200 px-3 py-2 text-sm">
                          {el ? 'Ακύρωση' : 'Cancel'}
                        </button>
                      </div>
                    </>
                  ) : (
                    <button type="button" disabled={saving} onClick={() => { setOwnerAccessCreated(false); setCreatingOwnerAccess(true); }}
                      className="rounded-lg border border-teal-200 px-3 py-2 text-sm font-semibold text-teal-800 disabled:opacity-50">
                      {el ? 'Δημιουργία πρόσβασης ιδιοκτήτη' : 'Create owner access'}
                    </button>
                  )}
                </div>
              )}
              {ownerAccessCreated && <p role="status" className="mt-2 text-sm text-teal-800">
                {ownerExistingLinked ? (el ? 'Ο υπάρχων λογαριασμός συνδέθηκε με τη σχολή. Ο ιδιοκτήτης χρησιμοποιεί τον ίδιο κωδικό.' : 'The existing account is linked to the school. The owner keeps the same password.') : (el ? 'Η πρόσβαση δημιουργήθηκε. Δώσε στον ιδιοκτήτη το email και τον αρχικό κωδικό με ασφαλή τρόπο.' : 'Access created. Share the email and initial password with the owner securely.')}
              </p>}
              {invitationSaved && !ownerExistingLinked && <p role="status" className="mt-2 text-sm text-teal-800">
                {lang === 'el' ? 'Στάλθηκε email ενεργοποίησης στον ιδιοκτήτη.' : 'The activation email was sent to the owner.'}
              </p>}
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={saving || uploadCount > 0 || approvingKey !== null}
              className="flex-1 py-3 rounded-xl bg-teal-600 text-white font-semibold text-sm hover:bg-teal-700 active:scale-[0.98] transition-all shadow-sm disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {ownerBranchRequest ? (el ? 'Αποστολή για έγκριση' : 'Submit for approval') : t('form.save')}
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
    </ModalViewport>
  );
}
