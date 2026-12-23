import { BookingQr } from '@/components/BookingCheckIn';
import { loadAttendance } from '@/lib/bookingAttendance';
import { MemberCalendar } from '@/components/MemberCalendar';
import { MemberPlanSummary } from '@/components/MemberPlanSummary';
import { useMemberPlan } from '@/lib/memberPlans';
import './MemberAuthBackground.css';
import { FavoriteButton } from '@/components/FavoriteButton';
import type { useMemberFavorites } from '@/lib/memberFavorites';
import { ArrowRight, CalendarCheck, ChevronDown, Heart, ListChecks, LockKeyhole, Search, UserRound } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { MapView } from '@/components/DeferredMaps';
import { isStrongPassword, MIN_PASSWORD_LENGTH, PROFILE_AVATARS, profileAvatar } from '@/lib/authUtils';
import { useAuth } from '@/lib/authContext';
import { useI18n } from '@/lib/i18nContext';
import { locatedSchool } from '@/lib/schoolGroups';
import { supabase, type ClassItem, type RequestKind, type RequestStatus, type Store } from '@/lib/supabase';

const ACCOUNT_SECTIONS = [
  { key: 'requests', label: 'student.myClasses', Icon: CalendarCheck },
  { key: 'bookings', label: 'student.bookings', Icon: ListChecks },
  { key: 'favorites', label: 'student.favorites', Icon: Heart },
  { key: 'details', label: 'student.details', Icon: UserRound },
] as const;

const BOOKING_FILTERS = [
  { key: 'confirmed', statuses: ['confirmed', 'approved'], color: 'bg-teal-100 text-teal-900 ring-teal-700' },
  { key: 'pending', statuses: ['pending'], color: 'bg-amber-100 text-amber-900 ring-amber-700' },
  { key: 'cancelled', statuses: ['cancelled', 'rejected'], color: 'bg-rose-100 text-rose-900 ring-rose-700' },
] as const satisfies readonly { key: RequestStatus; statuses: readonly RequestStatus[]; color: string }[];

export type AccountSection = (typeof ACCOUNT_SECTIONS)[number]['key'];

type CompletedLesson = {
  booking_id: string;
  lesson_date: string;
  lesson_time: string;
  rating: number | null;
  comment: string | null;
};

type MemberRequest = {
  id: string;
  class_id: string;
  title: string;
  school: string | null;
  area: string | null;
  category: string;
  kind: RequestKind;
  status: RequestStatus;
  preferred_date: string | null;
  preferred_time: string | null;
};

type Props = {
  memberFavorites: ReturnType<typeof useMemberFavorites>;
  initialSection?: AccountSection;
  name?: string;
  email?: string;
  classes: ClassItem[];
  schools: { key: string; school: Store; storeIds: Set<string> }[];
  onClass: (lesson: ClassItem) => void;
  onSchool: (key: string, section: AccountSection) => void;
  onOpenSearch: () => void;
  onSignOut: () => void;
};

function FavoriteCard({ title, subtitle, saved, onOpen, onToggle }: {
  title: string;
  subtitle: string;
  saved: boolean;
  onOpen: () => void;
  onToggle: () => void;
}) {
  return (
    <li className="flex items-start rounded-xl border border-stone-200 hover:border-teal-400">
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 break-words p-4 text-left">
        <span className="block font-bold">{title}</span>
        <span className="text-sm text-stone-600">{subtitle}</span>
      </button>
      <FavoriteButton title={title} saved={saved} onToggle={onToggle} className="m-2" />
    </li>
  );
}

function AccountDetails({ name, email }: Pick<Props, 'name' | 'email'>) {
  const { t } = useI18n();
  const { user } = useAuth();
  const [avatarFeedback, setAvatarFeedback] = useState<'saved' | 'error' | null>(null);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const currentAvatar = profileAvatar(user?.user_metadata.profile_avatar);

  const saveAvatar = async (id: string) => {
    if (savingAvatar || currentAvatar.id === id) return;
    setSavingAvatar(true);
    setAvatarFeedback(null);
    try {
      const { error } = await supabase.auth.updateUser({ data: { profile_avatar: id } });
      if (error) throw error;
      setAvatarFeedback('saved');
    } catch {
      setAvatarFeedback('error');
    } finally {
      setSavingAvatar(false);
    }
  };
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [nonce, setNonce] = useState('');
  const [needsNonce, setNeedsNonce] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<'saved' | 'error' | null>(null);
  const strong = isStrongPassword(password);
  const mismatch = Boolean(confirmPassword && password !== confirmPassword);
  const canSave = strong && password === confirmPassword && (!needsNonce || Boolean(nonce.trim()));

  const savePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSave || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const { error } = await supabase.auth.updateUser({ password, nonce: needsNonce ? nonce.trim() : undefined });
      if (error?.code === 'reauthentication_needed' && !needsNonce) {
        const result = await supabase.auth.reauthenticate();
        if (result.error) throw result.error;
        setNeedsNonce(true);
        return;
      }
      if (error) throw error;
      setPassword('');
      setConfirmPassword('');
      setNonce('');
      setNeedsNonce(false);
      setFeedback('saved');
    } catch {
      setFeedback('error');
    } finally {
      setBusy(false);
    }
  };

  const inputClass = 'mt-1 block w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5';

  return (
    <>
      <dl className="grid gap-3 rounded-xl bg-stone-50 p-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-stone-600">{t('student.fullName')}</dt>
          <dd className="break-words font-semibold">{name || '—'}</dd>
        </div>
        <div>
          <dt className="text-stone-600">{t('auth.email')}</dt>
          <dd className="break-words font-semibold">{email || '—'}</dd>
        </div>
      </dl>
      <details className="group rounded-xl border border-teal-100 bg-teal-50/40">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700 [&::-webkit-details-marker]:hidden">
          <currentAvatar.Icon className="h-4 w-4" aria-hidden="true" />
          {t('student.avatar')}
          <ChevronDown className="ml-auto h-4 w-4 group-open:rotate-180" aria-hidden="true" />
        </summary>
        <fieldset aria-label={t('student.avatar')} className="space-y-3 px-4 pb-4 pt-1" disabled={savingAvatar}>
          <div className="flex flex-wrap gap-2">
            {PROFILE_AVATARS.map(({ id, label, Icon }) => (
              <button key={id} type="button" aria-label={t(label)} title={t(label)}
                aria-pressed={currentAvatar.id === id} onClick={() => void saveAvatar(id)}
                className={`grid h-11 w-11 place-items-center rounded-full border ${currentAvatar.id === id ? 'border-teal-700 bg-teal-700 text-white' : 'border-stone-200 bg-white text-teal-800 hover:bg-teal-50'}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </button>
            ))}
          </div>
          {avatarFeedback === 'saved' && <p role="status" className="text-sm text-teal-800">{t('student.avatarSaved')}</p>}
          {avatarFeedback === 'error' && <p role="alert" className="text-sm text-rose-700">{t('student.avatarError')}</p>}
        </fieldset>
      </details>
      <details className="group rounded-xl border border-teal-100 bg-teal-50/40">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700 [&::-webkit-details-marker]:hidden">
          <LockKeyhole className="h-4 w-4" aria-hidden="true" />
          {t('student.changePassword')}
          <ChevronDown className="ml-auto h-4 w-4 group-open:rotate-180" aria-hidden="true" />
        </summary>
        <form onSubmit={savePassword} className="max-w-md space-y-3 px-4 pb-4 pt-1">
          <label className="block text-sm font-medium">
            {t('student.newPassword')}
            <input className={inputClass} type="password" autoComplete="new-password"
              value={password} onChange={(event) => setPassword(event.target.value)} disabled={busy}
              aria-describedby="member-password-rules member-password-strength" minLength={MIN_PASSWORD_LENGTH} required />
          </label>
          <p id="member-password-rules" className="text-xs text-stone-600">{t('auth.password.rules')}</p>
          <p id="member-password-strength" role="status" className={strong ? 'text-xs text-teal-700' : 'text-xs text-rose-700'}>
            {password && t(strong ? 'auth.password.strong' : 'auth.password.weak')}
          </p>
          <label className="block text-sm font-medium">
            {t('student.confirmPassword')}
            <input className={inputClass} type="password" autoComplete="new-password"
              value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} disabled={busy}
              minLength={MIN_PASSWORD_LENGTH} aria-invalid={mismatch} required />
          </label>
          {mismatch && <p role="status" className="text-sm text-rose-700">{t('auth.errorMismatch')}</p>}
          {needsNonce && (
            <>
              <p role="status" className="text-sm text-teal-800">{t('student.securityCodeSent')}</p>
              <label className="block text-sm font-medium">
                {t('student.securityCode')}
                <input className={inputClass} autoComplete="one-time-code" inputMode="numeric"
                  value={nonce} onChange={(event) => setNonce(event.target.value)} disabled={busy} required />
              </label>
            </>
          )}
          {feedback === 'error' && <p role="alert" className="text-sm text-rose-700">{t('student.passwordError')}</p>}
          {feedback === 'saved' && <p role="status" className="text-sm text-teal-800">{t('student.passwordSaved')}</p>}
          <button type="submit" disabled={!canSave || busy} className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50">
            {t('student.savePassword')}
          </button>
        </form>
      </details>
    </>
  );
}

const athensBookingTime = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Athens', dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23',
});

function canCancelRequest(request: MemberRequest) {
  if (!['pending', 'approved', 'confirmed'].includes(request.status)) return false;
  if (!request.preferred_date || !request.preferred_time) return request.kind === 'enrollment';
  return `${request.preferred_date} ${request.preferred_time.slice(0, 5)}` > athensBookingTime.format(new Date());
}

export function StudentAccount({ memberFavorites, initialSection = 'requests', name, email, classes, schools, onClass, onSchool, onOpenSearch, onSignOut }: Props) {
  const { t, tArea, lang } = useI18n();
  const { user } = useAuth();
  const memberPlan = useMemberPlan(user?.id);
  const [completedLessons, setCompletedLessons] = useState<CompletedLesson[]>([]);
  const [attendance, setAttendance] = useState(new Map<string, string>());
  const [requests, setRequests] = useState<MemberRequest[] | null>(null);
  const [bookingFilter, setBookingFilter] = useState<RequestStatus>('confirmed');
  const [failed, setFailed] = useState(false);
  const [activeSection, setActiveSection] = useState<AccountSection>(initialSection);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

  async function cancelRequest(request: MemberRequest) {
    const confirmKey = request.kind === 'trial' ? 'student.cancelTrialConfirm' : 'student.cancelEnrollmentConfirm';
    if (cancelling || !window.confirm(t(confirmKey, { title: request.title }))) return;
    setCancelling(request.id);
    setCancelError(null);
    try {
      const { data, error } = await supabase.rpc(
        request.kind === 'trial' ? 'cancel_my_free_trial' : 'cancel_my_enrollment_request',
        { booking_id: request.id },
      );
      if (error || data !== true) throw error ?? new Error('Booking is no longer cancellable');
      setRequests((current) => current?.map((row) => row.id === request.id ? { ...row, status: 'cancelled' } : row) ?? null);
    } catch {
      setCancelError(t('student.cancelTrialError'));
    } finally {
      setCancelling(null);
    }
  }

  const renderCancelRequest = (request: MemberRequest) => !attendance.has(request.id) && canCancelRequest(request) && (
    <button type="button" disabled={cancelling !== null} onClick={() => void cancelRequest(request)}
      className="mt-1 rounded bg-rose-100 px-2 py-1 text-xs text-rose-900 hover:bg-rose-200 disabled:opacity-60">
      {t(cancelling === request.id ? 'student.cancellingTrial' : request.kind === 'trial' ? 'student.cancelTrial' : 'student.cancelEnrollment')}
    </button>
  );

  const currentSection = ACCOUNT_SECTIONS.find(({ key }) => key === activeSection)!;
  const { favorites, favoritesFailed, toggleFavorite } = memberFavorites;
  const classesById = new Map(classes.map((lesson) => [lesson.id, lesson]));
  const schoolKeysByStore = new Map<string, string>();
  for (const { key, storeIds } of schools) {
    for (const storeId of storeIds) schoolKeysByStore.set(storeId, key);
  }
  const requestsWithSchool = requests?.map((request) => {
    const lesson = classesById.get(request.class_id);
    return {
      ...request,
      schoolAddress: lesson?.store?.address,
      schoolKey: lesson && schoolKeysByStore.get(lesson.store_id),
    };
  });
  const completedBookingIds = new Set(completedLessons.map(({ booking_id }) => booking_id));
  const requestsById = new Map(requestsWithSchool?.map((request) => [request.id, request]));
  const calendarRequests = requestsWithSchool ? [
    ...requestsWithSchool.filter((request) => request.kind !== 'trial' || !completedBookingIds.has(request.id)),
    ...completedLessons.flatMap((lesson) => {
      const request = requestsById.get(lesson.booking_id);
      if (!request) return [];
      return [{
        ...request,
        id: `${request.id}-${lesson.lesson_date}-${lesson.lesson_time}`,
        preferred_date: lesson.lesson_date,
        preferred_time: lesson.lesson_time,
        completed: true,
        review: lesson.rating === null ? undefined : { rating: lesson.rating, comment: lesson.comment },
      }];
    }),
  ] : null;
  const bookedClassIds = new Set((requests ?? [])
    .filter(({ status }) => status !== 'cancelled' && status !== 'rejected')
    .map(({ class_id }) => class_id));
  const bookedSchools = new Map<string, { key: string; store: Store; located: boolean; classes: ClassItem[] }>();
  for (const id of bookedClassIds) {
    const lesson = classesById.get(id);
    if (!lesson?.store) continue;
    const store = lesson.store;
    const pin = bookedSchools.get(store.id);
    if (pin) {
      pin.classes.push(lesson);
    } else {
      bookedSchools.set(store.id, { key: store.id, store, located: Boolean(locatedSchool([store])), classes: [lesson] });
    }
  }
  const visibleRequests = requestsWithSchool?.filter((request) =>
    BOOKING_FILTERS.some(({ key, statuses }) =>
      key === bookingFilter && statuses.some((status) => status === request.status),
    ),
  ) ?? [];

  useEffect(() => {
    let active = true;
    void Promise.resolve(supabase.rpc('my_booking_requests')).then(({ data, error }) => {
      if (!active) return;
      setFailed(Boolean(error));
      const bookings = (data ?? []) as MemberRequest[];
      setRequests(bookings);
      void loadAttendance(bookings.map(({ id }) => id)).then((visits) => { if (active) setAttendance(visits); });
    }, () => {
      if (!active) return;
      setFailed(true);
      setRequests([]);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      void supabase.rpc('my_completed_lessons').then(({ data, error }) => {
        if (active && !error) setCompletedLessons(data ?? []);
      });
    };
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const [today] = athensBookingTime.format(new Date()).split(' ');
  const noteBookings = requests?.filter(({ id, kind, status, preferred_date }) =>
    (kind !== 'trial' || !completedBookingIds.has(id))
    && (status === 'confirmed' || status === 'approved')
    && (!preferred_date || preferred_date >= today),
  ) ?? [];
  const noteDateFormat = new Intl.DateTimeFormat(lang === 'el' ? 'el-GR' : 'en-GB', {
    day: 'numeric', month: 'long',
  });

  const classCard = (lesson: ClassItem) => (
    <FavoriteCard key={lesson.id} title={lesson.title}
      subtitle={[lesson.store?.name, tArea(lesson.store?.area ?? '')].filter(Boolean).join(' · ')}
      saved={favorites.classes.includes(lesson.id)} onOpen={() => onClass(lesson)}
      onToggle={() => toggleFavorite('classes', lesson.id)} />
  );
  const schoolCard = ({ key, school }: Props['schools'][number]) => (
    <FavoriteCard key={key} title={school.name} subtitle={tArea(school.area)}
      saved={favorites.schools.includes(key)} onOpen={() => onSchool(key, activeSection)}
      onToggle={() => toggleFavorite('schools', key)} />
  );
  const savedClasses = classes.filter(({ id }) => favorites.classes.includes(id));
  const savedSchools = schools.filter(({ key }) => favorites.schools.includes(key))
    .sort((a, b) => a.school.name.localeCompare(b.school.name, lang));

  return (
    <div className="member-account-background min-h-[calc(100vh-4rem)]">
      <section className="mx-auto max-w-7xl space-y-8 px-4 py-10">
        <div className="rounded-2xl border border-teal-100 bg-teal-50 p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold">{t('student.account')}</h1>
              {name && <p className="mt-2 font-semibold">{name}</p>}
              <p className="text-sm text-teal-800">{email}</p>
            </div>
            <div className="flex flex-wrap items-start gap-3 sm:ml-auto sm:justify-end">
              <div className="inline-flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-100/60 py-2 pl-2 pr-3 text-teal-900">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-100 text-teal-700">
                  <span className="member-perk-gift inline-block text-lg leading-none" aria-hidden="true">🎁</span>
                </span>
                <div>
                  <p className="text-sm font-semibold">{t('student.memberPerk')}</p>
                  <p className="text-xs">{t('student.firstClassOffer')}</p>
                </div>
              </div>
              <button type="button" onClick={onSignOut} className="rounded-xl border border-teal-200 bg-white px-4 py-2 text-sm font-semibold text-teal-800">
                {t('student.signOut')}
              </button>
            </div>
          </div>
        </div>

        <MemberPlanSummary plan={memberPlan} />
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,0.42fr)]">
          <div className="min-w-0">
            <button type="button" onClick={onOpenSearch}
              className="mb-3 inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">
              <Search className="h-4 w-4" aria-hidden="true" />
              {t('student.backToSearch')}
            </button>
            <nav aria-label={t('student.account')} className="relative z-10 -mb-px flex gap-1 overflow-x-auto px-1 pt-1">
              {ACCOUNT_SECTIONS.map(({ key, label, Icon }) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={activeSection === key}
                  aria-controls="member-section"
                  onClick={() => setActiveSection(key)}
                  className={`flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-t-xl border px-3 text-left text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-stone-500 xl:px-4 xl:text-sm ${activeSection === key ? 'border-stone-200 border-b-white bg-white text-stone-900' : 'border-stone-200 bg-stone-100 text-stone-600 hover:bg-stone-200'}`}
                >
                  <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                  {t(label)}
                </button>
              ))}
            </nav>
            <section id="member-section" aria-labelledby="member-section-title" className="relative min-w-0 space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 id="member-section-title" className="text-xl font-bold">{t(currentSection.label)}</h2>
              {favoritesFailed && <p role="alert" className="text-sm text-rose-700">{t('student.favoriteError')}</p>}
              {(activeSection === 'bookings' || activeSection === 'requests') && cancelError && <p role="alert" className="text-sm text-rose-700">{cancelError}</p>}
              {activeSection === 'bookings' && !failed && requests !== null && requests.length > 0 && (
                  <div role="group" aria-label={t('student.bookings')} className="flex flex-wrap gap-2">
                    {BOOKING_FILTERS.map(({ key, color }) => (
                      <button key={key} type="button" aria-pressed={bookingFilter === key}
                        onClick={() => setBookingFilter(key)}
                        className={`min-h-10 rounded-lg px-3 py-1.5 text-sm font-semibold ${color} ${bookingFilter === key ? 'ring-2 ring-inset' : 'hover:ring-1 hover:ring-inset'}`}>
                        {t(`booking.status.${key}`)}
                      </button>
                    ))}
                  </div>
              )}
              {activeSection === 'requests' ? (
                failed ? <p role="alert" className="text-sm text-rose-700">{t('student.requestsError')}</p>
                  : requests === null ? <p role="status" className="text-sm text-stone-600">{t('student.loading')}</p>
                  : <MemberCalendar requests={calendarRequests} renderBookingAction={renderCancelRequest} />
              ) : activeSection === 'bookings' ? (
                failed ? <p role="alert" className="text-sm text-rose-700">{t('student.requestsError')}</p>
                    : requests === null ? <p role="status" className="text-sm text-stone-600">{t('student.loading')}</p>
                    : requests.length === 0 ? <p className="text-sm text-stone-600">{t('student.empty')}</p>
                    : visibleRequests.length === 0 ? <p className="text-sm text-stone-600">{t('student.emptyBookingStatus')}</p>
                    : (
                      <ul className="grid gap-3 sm:grid-cols-2">
                        {visibleRequests.map(({ schoolKey, ...request }) => (
                          <li key={request.id} className="rounded-2xl border border-stone-200 bg-white p-4 text-sm">
                            <p className="font-bold">{request.title}</p>
                            <p className="text-stone-600">{request.school}</p>
                            {request.schoolAddress && <p className="text-stone-600">{t('detail.schoolAddress')} · {request.schoolAddress}</p>}
                            {schoolKey && (
                              <button type="button" onClick={() => onSchool(schoolKey, activeSection)}
                                className="mt-1 inline-flex min-h-9 items-center gap-1.5 rounded text-sm font-semibold text-teal-800 underline underline-offset-2 hover:text-teal-950">
                                {t('browse.schoolInfo')}
                                <ArrowRight className="h-4 w-4" aria-hidden="true" />
                              </button>
                            )}
                            <p className="mt-2">{t(request.kind === 'trial' ? 'req.trialTitle' : 'req.enrollTitle')} &middot; {t(`booking.status.${request.status}`)}</p>
                            {request.preferred_date && (
                              <p className="mt-1 text-stone-600">
                                {new Date(`${request.preferred_date}T00:00:00`).toLocaleDateString(lang === 'el' ? 'el-GR' : 'en-GB')}
                                {request.preferred_time && ` \u00b7 ${request.preferred_time.slice(0, 5)}`}
                              </p>
                            )}
                            {attendance.has(request.id) && <p className="mt-2 text-xs font-semibold text-teal-800">
                              {lang === 'el' ? 'Παρουσία καταγεγραμμένη' : 'Attendance recorded'}
                            </p>}
                            {(request.kind !== 'trial' || !completedBookingIds.has(request.id)) &&
                              (request.status === 'confirmed' || request.status === 'approved') && (
                              <div className="mt-2">
                                <BookingQr key={request.id} bookingId={request.id} el={lang === 'el'} />
                              </div>
                            )}
                            {renderCancelRequest(request)}
                          </li>
                        ))}
                      </ul>
                    )
              ) : activeSection === 'details' ? (
                <AccountDetails name={name} email={email} />
              ) : (
                savedClasses.length || savedSchools.length ? (
                  <>
                    {savedClasses.length > 0 && (
                      <div>
                        <h3 className="mb-2 font-semibold">{t('nav.browse')}</h3>
                        <ul className="grid gap-3 sm:grid-cols-2">{savedClasses.map(classCard)}</ul>
                      </div>
                    )}
                    {savedSchools.length > 0 && (
                      <div>
                        <h3 className="mb-2 font-semibold">{t('nav.schools')}</h3>
                        <ul className="grid gap-3 sm:grid-cols-2">{savedSchools.map(schoolCard)}</ul>
                      </div>
                    )}
                  </>
                ) : <p className="text-sm text-stone-600">{t('student.favoritesEmpty')}</p>
              )}
              {noteBookings.length > 0 && <aside className="hidden lg:block" aria-label={t('student.bookings')}>
                <ul className="member-booking-notes">
                  {noteBookings.map((booking) => {
                    const description = classesById.get(booking.class_id)?.description?.trim();
                    return (
                      <li key={booking.id} className="member-booking-note">
                        <strong>{booking.title}</strong>
                        {booking.preferred_date && (
                          <div>
                            {noteDateFormat.format(new Date(`${booking.preferred_date}T12:00:00`))}
                            {booking.preferred_time && ` · ${booking.preferred_time.slice(0, 5)}`}
                          </div>
                        )}
                        {description && <p className="mt-2 line-clamp-4 text-sm leading-snug">{description}</p>}
                      </li>
                    );
                  })}
                </ul>
              </aside>}
            </section>
          </div>
          <aside className="isolate min-w-0 space-y-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm lg:sticky lg:top-24 lg:mt-[calc(6.25rem-1px)]">
            <h2 className="mb-2 text-lg font-bold">{t('browse.viewMap')}</h2>
            <p className="text-sm text-stone-600">{t('student.bookingsMapHint')}</p>
            <MapView
              compact
              schools={[...bookedSchools.values()]}
              onSelectClass={onClass}
              onSelectSchool={(storeId) => {
                const key = schoolKeysByStore.get(storeId);
                if (key) onSchool(key, activeSection);
              }}
            />
          </aside>
        </div>
      </section>
    </div>
  );
}
