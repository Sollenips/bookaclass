import { BookingCheckIn } from '@/components/BookingCheckIn';
import { loadAttendance } from '@/lib/bookingAttendance';
import './MemberAuthBackground.css';
import { LayoutDashboard } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { LanguageFlags } from '@/components/LanguageFlags';
import { Suspense, useEffect, useState } from 'react';
import { AuthPage } from '@/components/AuthPage';
import { AdminDashboard, StudioOwnerDashboard, PanelLoading } from '@/components/DeferredPanels';
import { useAuth } from '@/lib/authContext';
import { useI18n } from '@/lib/i18nContext';
import { ownerPasswordLink, signupReturn, supabase } from '@/lib/supabase';
import { PartnerStats } from '@/components/PartnerStats';
import { OwnerPasswordRecovery, OwnerPasswordSetup } from '@/components/OwnerPasswordSetup';
import { CookieFooterLinks } from '@/components/CookieConsent';
import { PrivacyPolicyDialog } from '@/components/PrivacyPolicyDialog';
import { SchoolSupportCenter } from '@/components/SchoolSupportCenter';
import { useSupportUnread } from '@/components/useSupportUnread';

type BookingRow = {
  id: string;
  class_title: string;
  status: string;
  preferred_date: string | null;
  preferred_time: string | null;
  kind?: string;
  participant_name?: string;
  participant_age?: number | null;
  guardian_name?: string | null;
  booker_phone?: string;
  booker_email?: string;
  booking_code?: string | null;
};

const statuses: Record<string, string> = {
  pending: 'Σε αναμονή', approved: 'Εγκρίθηκε', confirmed: 'Επιβεβαιώθηκε',
  rejected: 'Απορρίφθηκε', cancelled: 'Ακυρώθηκε',
};

function BookingList({ storeId, el }: { storeId: string; el: boolean }) {
  const [attendance, setAttendance] = useState(new Map<string, string>());
  const [rows, setRows] = useState<BookingRow[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const result = await supabase.rpc('partner_list_booking_details', { target_store: storeId });
      if (cancelled) return;
      const { data, error } = result.error?.code === 'PGRST202'
        ? await supabase.rpc('partner_list_bookings', { target_store: storeId })
        : result;
      if (cancelled) return;
      setFailed(Boolean(error));
      const bookings = (data ?? []) as BookingRow[];
      setRows(bookings);
      const visits = await loadAttendance(bookings.map(({ id }) => id));
      if (!cancelled) setAttendance(visits);
    }
    void load();
    return () => { cancelled = true; };
  }, [storeId]);

  if (failed) return <p role="alert">{el ? 'Η φόρτωση των κρατήσεων απέτυχε.' : 'Could not load bookings.'}</p>;
  if (!rows) return <p role="status">{el ? 'Φόρτωση…' : 'Loading…'}</p>;
  if (!rows.length) return <p>{el ? 'Δεν υπάρχουν αιτήματα κρατήσεων.' : 'No booking requests yet.'}</p>;
  return <ul className="divide-y divide-stone-200">{rows.map((row) => {
    const minor = row.participant_age != null && row.participant_age < 18;
    const lastVisit = attendance.get(row.id);
    const fields = [
      [el ? 'Τελευταία παρουσία' : 'Last attendance', lastVisit
        ? new Intl.DateTimeFormat(el ? 'el-GR' : 'en-GB', {
          dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Athens',
        }).format(new Date(lastVisit)) : null],
      [el ? 'Μαθητής' : 'Student', row.participant_name],
      [el ? 'Ηλικία' : 'Age', row.participant_age == null ? null
        : `${row.participant_age} · ${minor ? (el ? 'Ανήλικος' : 'Minor') : (el ? 'Ενήλικος' : 'Adult')}`],
      [el ? 'Κηδεμόνας' : 'Guardian', row.guardian_name],
      [el ? 'Τηλέφωνο επικοινωνίας' : 'Contact phone', row.booker_phone],
      ['Email', row.booker_email],
      [el ? 'Κωδικός κράτησης' : 'Booking code', row.booking_code],
      [el ? 'Τύπος κράτησης' : 'Booking type', row.kind === 'trial'
        ? (el ? 'Δοκιμαστικό' : 'Trial') : row.kind === 'enrollment' ? (el ? 'Εγγραφή' : 'Enrollment') : row.kind],
    ];
    const schedule = [row.preferred_date, row.preferred_time?.slice(0, 5)].filter(Boolean).join(' · ');
    return (
      <li key={row.id} className="py-2">
        <details>
          <summary className="cursor-pointer rounded-lg py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700">
            <span className="inline-flex max-w-full flex-wrap items-center gap-x-3 gap-y-1 align-middle">
              <span className="font-semibold">{row.class_title}</span>
              <span className="rounded-full bg-teal-50 px-3 py-1 text-sm text-teal-800">
                {el ? statuses[row.status] ?? row.status : row.status}
              </span>
              {lastVisit && <span className="rounded-full bg-teal-100 px-2 py-1 text-xs text-teal-900">
                {el ? 'Παρευρέθηκε' : 'Attended'}
              </span>}
              {schedule && <span className="text-sm text-stone-600">{schedule}</span>}
            </span>
          </summary>
          {row.participant_name === undefined ? (
            <p className="px-3 py-2 text-sm text-stone-600">{el
              ? 'Οι λεπτομέρειες κράτησης δεν είναι ακόμη διαθέσιμες.'
              : 'Booking details are not available yet.'}</p>
          ) : (
            <dl className="mt-1 grid gap-3 rounded-xl bg-stone-50 p-4 text-sm sm:grid-cols-2">
              {fields.map(([label, value]) => value && (
                <div key={label} className="min-w-0">
                  <dt className="text-stone-600">{label}</dt>
                  <dd className="break-words font-medium text-stone-900">{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </details>
      </li>
    );
  })}</ul>;
}

function Bookings({ storeId, el }: { storeId: string; el: boolean }) {
  const { tArea } = useI18n();
  const [branches, setBranches] = useState<{ id: string; area: string; address: string }[]>([]);
  const [selectedStore, setSelectedStore] = useState(storeId);

  useEffect(() => {
    let active = true;
    void supabase.rpc('owner_list_school_branches', { target_store: storeId }).then(({ data, error }) => {
      if (active && !error) setBranches(data ?? []);
    });
    return () => { active = false; };
  }, [storeId]);

  return (
    <>
      {branches.length > 0 && (
        <label className="mb-4 grid max-w-sm gap-1 text-sm font-medium">
          {el ? 'Τοποθεσία σχολής' : 'School location'}
          <select value={selectedStore} onChange={(event) => setSelectedStore(event.target.value)}
            className="rounded-lg border border-stone-200 bg-white p-2">
            <option value={storeId}>{el ? 'Κεντρική σχολή' : 'Main school'}</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>{[tArea(branch.area), branch.address].filter(Boolean).join(' · ')}</option>
            ))}
          </select>
        </label>
      )}
      <BookingList key={selectedStore} storeId={selectedStore} el={el} />
    </>
  );
}

const homeUrl = 'https://bookaclass.gr/';
const goHome = () => window.location.assign(homeUrl);

export function PartnerPortal() {
  const { loading, roleLoading, user, session, isAdmin, ownedStoreId, signOut, signingOut } = useAuth();
  const { lang, t } = useI18n();
  const el = lang === 'el';
  const [schoolPrivacyOpen, setSchoolPrivacyOpen] = useState(false);
  const [section, setSection] = useState<'schedule' | 'bookings' | 'stats' | 'finance' | 'account' | 'support'>('schedule');
  const supportUnread = useSupportUnread('owner', ownedStoreId);
  const [checkInId, setCheckInId] = useState(() => new URLSearchParams(location.search).get('check-in'));
  const [adminLogin, setAdminLogin] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState<string | null>(null);
  const [passwordUpdated, setPasswordUpdated] = useState(false);
  const [setupOwner, setSetupOwner] = useState(() => new URLSearchParams(location.search).get('setup') === 'owner');
  const passwordLink = ownerPasswordLink(session?.access_token);
  const finishSetup = () => {
    const url = new URL(location.href);
    url.searchParams.delete('setup');
    history.replaceState(history.state, '', url);
    setSetupOwner(false);
  };
  const showOwnerDashboard = Boolean(ownedStoreId && !isAdmin && !adminLogin && !setupOwner);
  const sections = {
    schedule: el ? 'Η σχολή μου' : 'My school',
    bookings: el ? 'Κρατήσεις' : 'Bookings',
    stats: el ? 'Στατιστικά' : 'Statistics',
    finance: el ? 'Οικονομικά στοιχεία' : 'Finances',
    account: el ? 'Ο λογαριασμός μου' : 'My account',
    support: el ? 'Βοήθεια' : 'Support',
  };
  return (
    <div className="flex min-h-screen flex-col bg-stone-50 text-stone-900">
      <header className="border-b border-teal-100 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-2 sm:gap-3">
            <a href={homeUrl} aria-label={el ? 'Αρχική σελίδα Book@Class' : 'Book@Class home'}
              className="inline-flex rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600">
              <BrandLogo />
            </a>
            <span className="text-sm font-semibold text-teal-800 sm:text-base">{el ? 'Σχολές' : 'Schools'}</span>
          </div>
          <div className="flex gap-4 text-sm">
            <button type="button"
              onClick={() => {
                if (isAdmin) document.getElementById('portal-admin-dashboard')?.focus();
                else setAdminLogin((open) => !open);
              }}
              aria-label={t('admin.title')}
              title={el ? 'Σύνδεση διαχειριστή' : 'Administrator sign-in'}
              className="inline-flex items-center gap-1.5 px-2 py-2 sm:px-3 sm:py-1.5 rounded-lg border border-stone-200 text-sm font-semibold text-stone-600 hover:border-teal-300 hover:text-teal-600 transition-colors"
            >
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
            </button>
            <LanguageFlags />
            {user && !isAdmin && (!ownedStoreId || section !== 'schedule') && <button type="button" onClick={signOut} disabled={signingOut}>{t(signingOut ? 'auth.signingOut' : 'auth.signOut')}</button>}
          </div>
        </div>
      </header>
      <main className={showOwnerDashboard ? 'member-account-background flex-1' : 'flex-1'}>
        {loading || roleLoading ? <p role="status" className="p-8 text-center">{el ? 'Φόρτωση…' : 'Loading…'}</p>
          : setupOwner ? (
            user && ownedStoreId && !isAdmin && passwordLink && !signupReturn.failed
              ? <OwnerPasswordSetup el={el} recovery={passwordLink === 'recovery'}
                  onDone={() => { setPasswordUpdated(true); finishSetup(); }} />
              : <section className="mx-auto my-12 max-w-md rounded-2xl border bg-white p-6">
                <p role="alert">{el ? 'Ο σύνδεσμος δεν είναι διαθέσιμος. Ζήτησε νέο σύνδεσμο επαναφοράς από τη σελίδα σύνδεσης ή νέα πρόσκληση από τον διαχειριστή.' : 'This link is unavailable. Request a new reset link from the sign-in page or ask the administrator for a new invitation.'}</p>
                <button type="button" onClick={finishSetup} className="mt-4 font-semibold text-teal-800">
                  {el ? 'Πίσω στη σύνδεση' : 'Back to sign-in'}
                </button>
              </section>
          )
          : isAdmin ? <div id="portal-admin-dashboard" tabIndex={-1}>
            <Suspense fallback={<PanelLoading />}><AdminDashboard onBack={goHome} onPublicationChanged={() => {}} /></Suspense>
          </div>
          : adminLogin ? <AuthPage key="admin" adminOnly onBack={() => setAdminLogin(false)} onAuthenticated={() => setAdminLogin(false)} />
          : !user ? recoveryEmail !== null
            ? <OwnerPasswordRecovery el={el} email={recoveryEmail} onBack={() => setRecoveryEmail(null)} />
            : <AuthPage key="partner" partnerOnly onBack={goHome} onForgotPassword={setRecoveryEmail} />
          : ownedStoreId && checkInId ? (
            <BookingCheckIn key={checkInId} bookingId={checkInId} el={el}
              onBack={() => {
                const url = new URL(location.href);
                url.searchParams.delete('check-in');
                history.replaceState(null, '', url.href);
                setCheckInId(null);
                setSection('bookings');
              }} />
          ) : ownedStoreId ? <>
            <nav aria-label={el ? 'Ενότητες συνεργατών' : 'Partner sections'} className="mx-auto flex max-w-5xl flex-wrap gap-2 px-4 pt-6 sm:px-6 lg:px-8">
              {(Object.keys(sections) as Array<keyof typeof sections>).map((id) => (
                <button key={id} type="button" aria-pressed={section === id} onClick={() => setSection(id)}
                  className={section === id ? 'rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white' : 'rounded-lg border border-teal-100 bg-white px-4 py-2 text-sm font-semibold text-teal-900'}>
                  {sections[id]}{id === 'support' && supportUnread > 0 && <span className="ml-2 rounded-full bg-teal-100 px-2 py-0.5 text-xs text-teal-900">{supportUnread}</span>}
                </button>
              ))}
            </nav>
            {passwordUpdated && (
              <p role="status" className="mx-auto mt-4 max-w-5xl px-6 text-sm text-teal-800">
                {el ? 'Ο κωδικός ενημερώθηκε.' : 'Your password was updated.'}
              </p>
            )}
            {section === 'support' ? <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8"><SchoolSupportCenter key={ownedStoreId} greek={el} role="owner" storeId={ownedStoreId} /></div>
              : section === 'schedule' ? <Suspense fallback={<PanelLoading />}><StudioOwnerDashboard onBack={goHome} onOpenBookings={() => setSection('bookings')} onOpenSupport={() => setSection('support')} embedded /></Suspense>
              : section === 'account' && user.email ? (
                <div className="px-4">
                  <OwnerPasswordSetup key={user.id} el={el} account={{ id: user.id, email: user.email }} />
                </div>
              ) : (
              <section className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
                <div className="rounded-2xl border border-teal-100 bg-white p-6">
                  <h1 className="mb-3 text-xl font-bold">{sections[section]}</h1>
                  {section === 'bookings' ? <Bookings key={ownedStoreId} storeId={ownedStoreId} el={el} />
                    : section === 'stats' ? <PartnerStats key={ownedStoreId} storeId={ownedStoreId} el={el} />
                    : <p>{el ? 'Οι ηλεκτρονικές πληρωμές δεν έχουν ενεργοποιηθεί ακόμη.' : 'Online payments have not been enabled yet.'}</p>}
                </div>
              </section>
            )}
          </> : <p role="alert" className="mx-auto mt-8 max-w-lg rounded-2xl border bg-white p-6">
            {el ? 'Η πρόσβαση είναι διαθέσιμη για εγκεκριμένους ιδιοκτήτες σχολών και διαχειριστές.' : 'Access is available to approved school owners and administrators.'}
          </p>}
      </main>
      {showOwnerDashboard ? (
        <footer className="mt-8 border-t border-teal-100 bg-white px-4 py-6">
          <div className="mx-auto flex max-w-5xl flex-col items-center gap-3 text-center">
            <a href={homeUrl} aria-label="Book@Class">
              <BrandLogo />
            </a>
            <button type="button" onClick={() => setSchoolPrivacyOpen(true)}
              className="text-sm font-medium text-teal-800 underline underline-offset-4">
              {el ? 'Πολιτική απορρήτου και όροι σχολών' : 'School privacy notice and listing terms'}
            </button>
            <div className="flex flex-wrap justify-center gap-x-4 gap-y-2">
              <CookieFooterLinks />
            </div>
          </div>
          <PrivacyPolicyDialog forSchools open={schoolPrivacyOpen} onClose={() => setSchoolPrivacyOpen(false)} />
        </footer>
      ) : (
        <footer className="flex flex-wrap justify-center gap-4 px-4 py-5"><CookieFooterLinks /></footer>
      )}
    </div>
  );
}
