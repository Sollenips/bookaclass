import { localizeLessonCost } from '@/lib/listingForm';
import { isUnlimitedAvailability, isUnlimitedCapacity } from '@/lib/availability';
import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Loader2,
  Trash2,
  MapPin,
  Mail,
  Phone,
  User,
  Accessibility,
  RotateCcw,
  AlertCircle,
  AlertTriangle,
  Calendar,
  Pencil,
} from 'lucide-react';
import { supabase, sendSchoolOwnerInvitation, type PreRegistration } from '@/lib/supabase';
import { CATEGORIES } from '@/lib/constants';
import { schoolCategories } from '@/lib/schoolCategories';
import { useI18n } from '@/lib/i18nContext';
import { geocodeAddress } from '@/lib/geocode';
import { schoolApplicationPhotoUrl } from '@/lib/studioImageUpload';
import { planClasses, scheduledClassFields, requestScheduleRows, type PlannedClass } from '@/lib/schoolPublish';
import { StudioRequestEditModal } from '@/components/StudioRequestEditModal';
import { AdminSchoolAgreement } from '@/components/AdminSchoolAgreement';

import type { SchoolGroup } from '@/lib/schoolGroups';

type Props = {
  requests: PreRegistration[];
  rejected?: PreRegistration[];
  approved?: PreRegistration[];
  schools: SchoolGroup[];
  onChanged: () => void;
  onFlash: (message: string) => void;
};

const STALE_EMAIL_MS = 5 * 60 * 1000;

type EmailState = 'sent' | 'failed' | 'sending' | 'none';

function emailState(req: PreRegistration): EmailState {
  const status = req.email_status;
  if (status === 'sent') return 'sent';
  if (status === 'failed') return 'failed';
  if (status === 'pending' || status === 'sending') {
    // still waiting after 5 minutes: treat as not sent so it can be resent
    return Date.now() - new Date(req.created_at).getTime() > STALE_EMAIL_MS ? 'failed' : 'sending';
  }
  return 'none';
}

function agesText(c: PlannedClass): string {
  return c.age_max == null ? `${c.age_min}+` : `${c.age_min}–${c.age_max}`;
}

function Detail({ icon: Icon, label, children }: { icon?: React.ComponentType<{ className?: string }>; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 text-xs">
      {Icon && <Icon className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-stone-400" />}
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">{label}</p>
        <div className="text-stone-700 break-words">{children}</div>
      </div>
    </div>
  );
}

export function AdminRequestsTab({ requests, rejected = [], approved = [], schools, onChanged, onFlash }: Props) {
  const { t, tCat, tArea, lang } = useI18n();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingReq, setEditingReq] = useState<PreRegistration | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [agreementReady, setAgreementReady] = useState(false);
  const [sendingAgreement, setSendingAgreement] = useState<string | null>(null);
  useEffect(() => {
    if (!historyOpen) return;
    let active = true;
    void supabase.rpc('admin_prepare_school_agreement').then(({ data }) => {
      if (active) setAgreementReady(data?.ready === true);
    });
    return () => { active = false; };
  }, [historyOpen]);

  const sendSchoolAgreement = async (group: SchoolGroup) => {
    const { school } = group;
    const email = school.email?.trim();
    if (!email || sendingAgreement || !agreementReady) return;
    if (!confirm(lang === 'el' ? `Επιβεβαιώνεις ότι το ${email} ανήκει στη σχολή και θέλεις να σταλεί το συμφωνητικό;`
      : `Confirm that ${email} belongs to the school and send the agreement?`)) return;
    setSendingAgreement(school.id);
    let linked = false;
    try {
      const prepared = await supabase.rpc('admin_prepare_school_agreement', { p_store: school.id, p_email: email });
      const applicationId = prepared.data?.application_id;
      if (prepared.error || !applicationId) throw new Error('Agreement unavailable');
      linked = true;
      const { data, error } = await supabase.functions.invoke('school-partner-agreement', {
        body: { action: 'invite', applicationId, email, verified: true },
      });
      if (error || data?.delivery !== 'sent') throw new Error('Delivery unavailable');
      onFlash(lang === 'el' ? 'Το συμφωνητικό στάλθηκε.' : 'Agreement sent.');
    } catch {
      alert(lang === 'el' ? 'Η αποστολή δεν επιβεβαιώθηκε. Έλεγξε την κατάσταση του συμφωνητικού.'
        : 'Sending could not be confirmed. Check the agreement status.');
    } finally {
      if (linked) onChanged();
      setSendingAgreement(null);
    }
  };
  const linkedSchoolIds = new Set(approved.map((request) => request.store_id));
  const schoolsWithoutApplication = schools.filter((group) =>
    !group.stores.some((store) => linkedSchoolIds.has(store.id))
  );
  const label = (key: string) => t(key).replace(/\s*\*$/, '');

  const approvingRef = useRef(false);

  const approveRequest = async (req: PreRegistration, ownerEmail?: string) => {
    setBusyId(req.id);

    const name = (req.name ?? '').trim();
    const address = (req.address ?? '').trim();
    const area = req.area ?? '';
    const category = req.category || CATEGORIES[0];
    const description = (req.description ?? '').trim();
    const cover = schoolApplicationPhotoUrl(req.image_url);
    const planned = planClasses(requestScheduleRows(req));

    try {
      const proposedStore = crypto.randomUUID();
      const point = req.latitude != null && req.longitude != null
        && Number.isFinite(req.latitude) && Number.isFinite(req.longitude)
        && Math.abs(req.latitude) <= 90 && Math.abs(req.longitude) <= 180
        ? { latitude: req.latitude, longitude: req.longitude }
        : await geocodeAddress(address, area);
      const classes = planned.map((c) => ({
        ...scheduledClassFields(proposedStore, c),
        title: c.title,
        description: c.note || description || `${c.title} - ${name}`,
        category: c.category || category,
        instructor: name,
        age_min: c.age_min,
        age_max: c.age_max,
        price_eur: c.price_eur,
        duration_minutes: c.duration_minutes,
        capacity: c.capacity,
        weekly_schedule: c.weekly_schedule || '-',
        image_url: cover,
      }));
      const { data, error } = await supabase.rpc('approve_school_partner_application', {
        p_application: req.id,
        p_proposed_store: proposedStore,
        p_location: {
          fallback_category: category,
          latitude: point?.latitude ?? null,
          longitude: point?.longitude ?? null,
          image_url: cover,
          photo_url_1: schoolApplicationPhotoUrl(req.photo_url_1),
          photo_url_2: schoolApplicationPhotoUrl(req.photo_url_2),
          photo_url_3: schoolApplicationPhotoUrl(req.photo_url_3),
          photo_url_4: schoolApplicationPhotoUrl(req.photo_url_4),
        },
        p_classes: classes,
      });
      if (error) {
        alert(`${t('admin.errorSave')} (${error.message})`);
        return;
      }
      const message = t(data?.location_known ? 'admin.requestApproved' : 'admin.requestApprovedNoLocation', { count: planned.length });
      if (ownerEmail) {
        const { data: application } = await supabase.from('pre_registrations').select('store_id').eq('id', req.id).single();
        const sent = application?.store_id && await sendSchoolOwnerInvitation(application.store_id, ownerEmail);
        if (!sent) alert(t('admin.ownerInviteFailedAfterPublish'));
        onFlash(sent ? `${message} ${t('admin.ownerInviteSentAfterPublish')}` : message);
      } else {
        onFlash(message);
      }
    } finally {
      setBusyId(null);
    }
    onChanged();
  };

  const handleApprove = async (req: PreRegistration, inviteOwner = false) => {
    if (approvingRef.current) return;
    const email = inviteOwner ? prompt(t('admin.ownerInviteRecipient'), req.email ?? '')?.trim() : undefined;
    if (inviteOwner && email === undefined) return;
    if (inviteOwner && (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      alert(t('admin.ownerInviteInvalidEmail'));
      return;
    }
    approvingRef.current = true;
    try {
      await approveRequest(req, email);
    } finally {
      approvingRef.current = false;
    }
  };

  const cleanRejectedPhotos = async (id: string) => {
    try {
      const { data, error } = await supabase.functions.invoke('cleanup-rejected-school-photos', { body: { id } });
      return error ? null : data as { removed?: number; retained?: number; unlinked?: number };
    } catch {
      return null;
    }
  };

  const [photoChecks, setPhotoChecks] = useState<Record<string, "checking" | "checked" | "error">>({});
  const [photoResults, setPhotoResults] = useState<Record<string, string>>({});
  const checkedRejectedPhotos = useRef(new Set<string>());
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const pending = rejected.filter((request) =>
      !checkedRejectedPhotos.current.has(request.id) &&
      [request.image_url, request.photo_url_1, request.photo_url_2, request.photo_url_3, request.photo_url_4]
        .some((photo) => typeof photo === 'string' && /[0-9a-f]{36}\/(?:image_url|photo_url_[1-4])\.(?:jpg|jpeg|png|webp)$/i.test(photo))
    );
    const retry = async () => {
      let failed = false;
      for (const request of pending) {
        if (!active) return;
        if (checkedRejectedPhotos.current.has(request.id)) continue;
        try {
          if (await cleanRejectedPhotos(request.id)) checkedRejectedPhotos.current.add(request.id);
          else failed = true;
        } catch { failed = true; }
      }
      if (active && failed) timer = setTimeout(retry, 30000);
    };
    void retry();
    return () => { active = false; if (timer) clearTimeout(timer); };
  }, [rejected]);

  const handleReject = async (req: PreRegistration) => {
    if (!confirm(t('admin.confirmReject'))) return;
    setBusyId(req.id);
    // keep the application, but mark it rejected so it never appears as pending or public
    const { data, error } = await supabase
      .from('pre_registrations')
      .update({ rejected_at: new Date().toISOString() })
      .eq('id', req.id)
      .select('id');
    if (error || !data || data.length === 0) {
      setBusyId(null);
      alert(`${t('admin.errorSave')} (${error?.message ?? 'application was not updated'})`);
      return;
    }
    const cleaned = await cleanRejectedPhotos(req.id);
    setBusyId(null);
    onFlash(t('admin.requestRejected'));
    if (!cleaned) alert(lang === 'el' ? 'Η αίτηση απορρίφθηκε. Ο καθαρισμός φωτογραφιών εκκρεμεί· δοκίμασε ξανά από τις απορριφθείσες.' : 'Application rejected. Photo cleanup is pending; retry from rejected applications.');
    onChanged();
  };

  const handleResend = async (req: PreRegistration) => {
    setBusyId(req.id);
    // the email is sent when the status CHANGES to 'pending', so go through 'failed' first if needed
    if (req.email_status !== 'failed') {
      await supabase.from('pre_registrations').update({ email_status: 'failed' }).eq('id', req.id);
    }
    const { error } = await supabase.from('pre_registrations').update({ email_status: 'pending' }).eq('id', req.id);
    setBusyId(null);
    if (error) {
      alert(t('admin.errorSave'));
      return;
    }
    onFlash(t('admin.req.resent'));
    onChanged();
  };

  const rejectedList =
    rejected.length > 0 ? (
      <div className="mt-8">
        <h3 className="text-sm font-semibold text-stone-500 mb-2">
          {t('admin.req.rejectedTitle')} ({rejected.length})
        </h3>
        <ul className="space-y-2">
          {rejected.map((r) => (
            <li key={r.id} className="bg-white rounded-xl border border-stone-200 px-4 py-3 text-xs text-stone-600">
              <span className="font-semibold text-stone-800">{r.name}</span> · {r.email} · {t('admin.req.rejectedOn')}:{' '}
              {![r.image_url, r.photo_url_1, r.photo_url_2, r.photo_url_3, r.photo_url_4].some(Boolean) ? (
                <span className="ml-2 font-semibold text-teal-800">{lang === 'el' ? 'Δεν υπάρχουν συνδεδεμένες φωτογραφίες' : 'No linked photos'}</span>
              ) : (
                <button type="button" disabled={photoChecks[r.id] === 'checking'} className="ml-2 underline text-teal-700 disabled:opacity-60" onClick={async () => {
                  setPhotoChecks(prev => ({ ...prev, [r.id]: 'checking' }));
                  const cleaned = await cleanRejectedPhotos(r.id);
                  setPhotoChecks(prev => ({ ...prev, [r.id]: cleaned ? 'checked' : 'error' }));
                  if (cleaned) setPhotoResults(prev => ({ ...prev, [r.id]: lang === 'el'
                    ? (cleaned.retained ? 'Κάποιες φωτογραφίες διατηρήθηκαν επειδή δεν μπορούν να διαγραφούν με ασφάλεια.' : cleaned.unlinked ? 'Ο καθαρισμός ολοκληρώθηκε.' : 'Δεν βρέθηκαν φωτογραφίες για καθαρισμό.')
                    : (cleaned.retained ? 'Some photos were retained because they cannot be safely deleted.' : cleaned.unlinked ? 'Cleanup completed.' : 'No photos found to clean up.') }));
                  if (cleaned) onChanged();
                }}>{photoChecks[r.id] === 'checking' ? (lang === 'el' ? 'Έλεγχος…' : 'Checking…') : (lang === 'el' ? 'Καθαρισμός φωτογραφιών' : 'Clean up photos')}</button>
              )}{' '}
              {photoChecks[r.id] === 'error' && <span role="alert" className="text-rose-700">{lang === 'el' ? 'Ο καθαρισμός απέτυχε. Δοκίμασε ξανά.' : 'Cleanup failed. Please retry.'} </span>}
              {photoChecks[r.id] === 'checked' && <span role="status" className="text-teal-800">{photoResults[r.id] ?? (lang === 'el' ? 'Ο έλεγχος ολοκληρώθηκε.' : 'Photo check completed.')} </span>}
              {new Date(r.rejected_at ?? r.created_at).toLocaleString(lang === 'el' ? 'el-GR' : 'en-GB', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </li>
          ))}
        </ul>
      </div>
    ) : null;

  return (
    <>
    <div className="space-y-4">
      {requests.length === 0 && (
        <p className="py-16 text-center text-sm text-stone-400">{t('admin.requestsEmpty')}</p>
      )}
      {editingReq && (
        <StudioRequestEditModal
          key={editingReq.id}
          request={editingReq}
          onClose={() => setEditingReq(null)}
          onSaved={() => {
            setEditingReq(null);
            onFlash(t('admin.studioSaved'));
            onChanged();
          }}
        />
      )}
      {requests.map((req) => {
        const busy = busyId === req.id;
        const planned = planClasses(requestScheduleRows(req));
        const photos = [req.image_url, req.photo_url_1, req.photo_url_2, req.photo_url_3, req.photo_url_4]
          .map((u) => schoolApplicationPhotoUrl(u))
          .filter((u): u is string => !!u);
        const email = emailState(req);
        const submitted = new Date(req.created_at).toLocaleString(lang === 'el' ? 'el-GR' : 'en-GB', {
          dateStyle: 'medium',
          timeStyle: 'short',
        });

        return (
          <div key={req.id} className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                {req.category && (
                  <span className="inline-block px-2 py-0.5 rounded-full text-xs font-semibold mb-1 bg-stone-100 text-stone-700">
                    {schoolCategories(req.category, req.categories).map((category) => tCat(category)).join(' / ')}
                  </span>
                )}
                <h3 className="text-base font-bold text-stone-900 leading-tight">{req.name}</h3>
              </div>
              <p className="text-xs text-stone-400">
                {t('admin.req.submitted')}: {submitted}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 mt-4">
              <Detail icon={MapPin} label={label('lf.address')}>
                {req.area ? `${tArea(req.area)} · ` : ''}
                {req.address}
              </Detail>
              <Detail icon={Phone} label={label('lf.phone')}>{req.phone || '—'}</Detail>
              <Detail icon={Mail} label="Email">{req.email}</Detail>
              <Detail icon={User} label={label('lf.manager')}>{req.school_manager || '—'}</Detail>
              <Detail icon={Accessibility} label={label('lf.wheelchair')}>
                {req.disability_access ? t('admin.req.yes') : t('admin.req.no')}
              </Detail>
              <Detail icon={Accessibility} label={label('lf.access')}>{req.accessibility_info || '—'}</Detail>
            </div>

            {req.description && (
              <div className="mt-3">
                <Detail label={label('lf.description')}>
                  <span className="whitespace-pre-line">{req.description}</span>
                </Detail>
              </div>
            )}

            {photos.length > 0 && (
              <div className="mt-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-400 mb-1">{t('admin.req.photos')}</p>
                <div className="flex flex-wrap gap-2">
                  {photos.map((url) => (
                    <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                      <img src={url} alt="" className="h-16 w-24 object-cover rounded-lg border border-stone-200" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-4 rounded-xl bg-stone-50 border border-stone-200 p-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-stone-700 mb-2">
                <Calendar className="w-3.5 h-3.5 text-stone-400" /> {t('admin.req.classesTitle')}
              </p>
              {planned.length === 0 ? (
                <p className="text-xs text-stone-500">{t('admin.req.noClasses')}</p>
              ) : (
                <ul className="space-y-2">
                  {planned.map((c) => (
                    <li key={`${c.title}-${c.weekly_schedule}`} className="text-xs text-stone-700">
                      <span className="font-semibold">{c.title}</span> · {c.weekly_schedule} · {agesText(c)} · {localizeLessonCost(c.submitted.cost || String(c.price_eur), t)} ·{' '}
                      {isUnlimitedCapacity(c.capacity) ? t('sched.unlimited') : `${c.capacity} ${t('admin.req.spots')}`} · {c.duration_minutes} {t('admin.req.minutes')}
                      {c.guessed.length > 0 && (
                        <span className="flex items-start gap-1 mt-0.5 text-amber-600">
                          <AlertTriangle className="w-3.5 h-3.5 mt-px flex-shrink-0" />
                          <span>
                            {t('admin.req.guess')} ({c.guessed.map((g) => label(g === 'capacity' ? 'lf.availability' : g === 'ages' ? 'lf.ages' : 'lf.cost')).join(', ')}).{' '}
                            {t('admin.req.submittedAs')}: {c.submitted.ages || '—'} / {c.submitted.cost || '—'} / {isUnlimitedAvailability(c.submitted.availability) ? t('sched.unlimited') : c.submitted.availability || '—'}
                          </span>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {req.branch_details && (
              <section className="mt-4 rounded-xl border border-teal-200 p-3 text-sm">
                <h4 className="font-semibold">{lang === 'el' ? 'Παράρτημα προς καταχώριση' : 'Branch to add'}</h4>
                <p>{req.branch_details.area} · {req.branch_details.address}</p>
                {req.branch_details.schedule && <p className="whitespace-pre-wrap">{req.branch_details.schedule}</p>}
              </section>
            )}
            <AdminSchoolAgreement key={JSON.stringify([req.email, req.name, req.address])} request={req} />
            <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                {email === 'sent' && (
                  <span className="inline-flex items-center gap-1 text-emerald-600">
                    <Check className="w-3.5 h-3.5" /> {t('admin.req.emailSent')}
                  </span>
                )}
                {email === 'sending' && (
                  <span className="inline-flex items-center gap-1 text-amber-600">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> {t('admin.req.emailSending')}
                  </span>
                )}
                {email === 'failed' && (
                  <>
                    <span className="inline-flex items-center gap-1 font-semibold text-rose-600" title={req.email_error ?? undefined}>
                      <AlertCircle className="w-3.5 h-3.5" /> {t('admin.req.emailFailed')}
                    </span>
                    <button
                      onClick={() => handleResend(req)}
                      disabled={busy}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-200 text-stone-600 font-medium hover:bg-stone-50 transition-colors disabled:opacity-60"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> {t('admin.req.resend')}
                    </button>
                  </>
                )}
                {req.privacy_acknowledged_at && (
                  <span className="text-stone-400">{t('admin.req.privacyOk')}</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setEditingReq(req)}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 text-stone-700 text-sm font-semibold hover:bg-stone-50 transition-colors disabled:opacity-60"
                >
                  <Pencil className="w-4 h-4" /> {t('admin.edit')}
                </button>
                <button
                  onClick={() => handleApprove(req)}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 transition-colors disabled:opacity-60"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  {t('admin.publishOnly')}
                </button>
                <button
                  type="button"
                  onClick={() => handleApprove(req, true)}
                  disabled={busyId !== null}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-60"
                >
                  <Mail className="w-4 h-4" />
                  {t('admin.publishAndInvite')}
                </button>
                <button
                  onClick={() => handleReject(req)}
                  disabled={busy}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-sm font-medium text-rose-500 hover:bg-rose-50 transition-colors disabled:opacity-60"
                >
                  <Trash2 className="w-4 h-4" /> {t('admin.reject')}
                </button>
              </div>
            </div>
            <p className="mt-2 text-right text-xs text-stone-500">{t('admin.req.approveHint')}</p>
          </div>
        );
      })}
    </div>
    {rejectedList}
    {(approved.length > 0 || schoolsWithoutApplication.length > 0) && (
      <details className="mt-6" onToggle={(event) => setHistoryOpen(event.currentTarget.open)}>
        <summary className="cursor-pointer font-semibold">
          {lang === 'el' ? 'Ιστορικό συμφωνητικών σχολών' : 'School agreement history'}
        </summary>
        {historyOpen && (
          <>
            {approved.map((request) => <AdminSchoolAgreement key={request.id} request={request} archived />)}
            {schoolsWithoutApplication.map((group) => {
              const { school } = group;
              return (
              <section key={school.id} className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-3 text-sm text-stone-800">
                <h3 className="font-bold">{school.name}</h3>
                <p className="mt-1 text-stone-600">
                  {lang === 'el' ? 'Δεν υπάρχει συνδεδεμένη αίτηση ή καταγεγραμμένο συμφωνητικό.' : 'No linked application or agreement on record.'}
                </p>
                {agreementReady && (
                  <button type="button" disabled={!school.email?.trim() || sendingAgreement !== null}
                    onClick={() => void sendSchoolAgreement(group)}
                    className="mt-2 rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-semibold disabled:opacity-50">
                    {lang === 'el' ? 'Αποστολή συμφωνητικού' : 'Send agreement'}
                  </button>
                )}
                {agreementReady && !school.email?.trim() && (
                  <p className="mt-1 text-xs text-stone-600">
                    {lang === 'el' ? 'Συμπλήρωσε το email στην επεξεργασία της σχολής.' : 'Add an email in the school editor.'}
                  </p>
                )}
              </section>
              );
            })}
          </>
        )}
      </details>
    )}
    </>
  );
}
