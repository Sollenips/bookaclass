import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useAdminNotifications } from '@/components/useAdminNotifications';
import { BarChart3, Bell, CalendarDays, ChevronDown, Home, LogOut, Menu, Settings, Store, UserCircle, UsersRound, ClipboardList, GraduationCap, ListChecks, Clock3, Star } from 'lucide-react';
import { AdminDate, AdminWorldClocks } from '@/components/AdminWorldClocks';
import { useSupportUnread } from '@/components/useSupportUnread';
import { LifeBuoy } from 'lucide-react';

export type AdminTab = 'overview' | 'live' | 'bookings' | 'traffic' | 'settings' | 'classes' | 'enrollments' | 'studios' | 'teachers' | 'requests' | 'waitlist' | 'members' | 'owners' | 'activity' | 'reviews' | 'support' | 'recentSchools';

export function AdminShell({ greek, tab, onTab, unread, email, onBack, onSignOut, signingOut, children }: {
  greek: boolean; tab: AdminTab; onTab: (tab: AdminTab) => void; unread: number; email?: string;
  onBack: () => void; onSignOut: () => void; signingOut: boolean; children: ReactNode;
}) {
  const [menu, setMenu] = useState(false);
  const tr = (el: string, en: string) => greek ? el : en;
  const { counts, markSeen } = useAdminNotifications(email);
  const supportUnread = useSupportUnread('admin');
  const bell = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: PointerEvent) => { if (e.target instanceof Node && !bell.current?.contains(e.target) && bell.current) bell.current.open = false; };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);
  const primary = [
    { key: 'overview', label: tr('Πίνακας διαχείρισης', 'Dashboard'), icon: Home },
    { key: 'live', label: tr('Σήμερα · Live', 'Today · Live'), icon: Clock3 },
    { key: 'requests', label: tr('Αιτήσεις σχολών', 'School applications'), icon: ClipboardList },
    { key: 'reviews', label: tr('Αξιολογήσεις', 'Reviews'), icon: Star },
    { key: 'waitlist', label: tr('Λίστα αναμονής', 'Waitlist'), icon: Clock3 },
    { key: 'bookings', label: tr('Κρατήσεις', 'Bookings'), icon: CalendarDays },
    { key: 'activity', label: tr('Αλλαγές ιδιοκτητών', 'Owner changes'), icon: ListChecks },
    { key: 'support', label: tr('Μηνύματα υποστήριξης', 'Support messages'), icon: LifeBuoy },
  ] as const;
  const extra = [
    { key: 'traffic', label: tr('Επισκεψιμότητα', 'Traffic'), icon: BarChart3 },
    { key: 'teachers', label: tr('Εκπαιδευτές', 'Teachers'), icon: GraduationCap },
    { key: 'studios', label: tr('Σχολές', 'Schools'), icon: Store },
    { key: 'recentSchools', label: tr('Τελευταίες καταχωρήσεις σχολών', 'Recent school registrations'), icon: ClipboardList },
    { key: 'members', label: tr('Χρήστες', 'Users'), icon: UsersRound },
    { key: 'classes', label: tr('Μαθήματα', 'Classes'), icon: ListChecks },
    { key: 'owners', label: tr('Λογαριασμοί σχολών', 'School accounts'), icon: UsersRound },
    { key: 'enrollments', label: tr('Εγγραφές', 'Enrollments'), icon: ClipboardList },
    { key: 'settings', label: tr('Ρυθμίσεις λογαριασμού', 'Account settings'), icon: Settings },
  ] as const;
  const sections: Record<AdminTab, AdminTab> = {
    overview: 'overview', live: 'live', requests: 'requests', reviews: 'reviews',
    waitlist: 'bookings', bookings: 'bookings', enrollments: 'bookings',
    activity: 'studios', recentSchools: 'studios', studios: 'studios', classes: 'studios', owners: 'studios', teachers: 'studios',
    support: 'support', members: 'members', settings: 'settings', traffic: 'settings',
  };
  const allItems = [...primary, ...extra];
  const mainItems = (['overview', 'live', 'studios', 'requests', 'bookings', 'reviews', 'members', 'support', 'settings'] as const)
    .map(key => allItems.find(item => item.key === key)!);
  const relatedItems = allItems.filter(item => sections[item.key] === sections[tab]);
  const noticeItems: { key: AdminTab; label: string; count: number }[] = [
    { key: 'support', label: tr('Μηνύματα υποστήριξης', 'Support messages'), count: supportUnread },
    { key: 'requests', label: tr('Αιτήσεις σχολών', 'School applications'), count: counts.requests },
    { key: 'reviews', label: tr('Αξιολογήσεις', 'Reviews'), count: counts.reviews },
    { key: 'waitlist', label: tr('Λίστα αναμονής', 'Waitlist'), count: counts.waitlist },
    { key: 'activity', label: tr('Αλλαγές ιδιοκτητών', 'Owner changes'), count: unread },
    { key: 'bookings', label: tr('Κρατήσεις', 'Bookings'), count: counts.bookings },
    { key: 'studios', label: tr('Σχολές', 'Schools'), count: counts.studios },
    { key: 'members', label: tr('Χρήστες', 'Users'), count: counts.members },
    { key: 'classes', label: tr('Μαθήματα', 'Classes'), count: counts.classes },
    { key: 'teachers', label: tr('Εκπαιδευτές', 'Teachers'), count: counts.teachers },
  ];
  const total = noticeItems.reduce((sum, item) => sum + item.count, 0);
  useEffect(() => {
    markSeen(tab);
  }, [tab, markSeen]);
  const badge = (count: number) => count > 0 ? <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-emerald-200 px-1.5 py-0.5 text-xs font-bold leading-none text-teal-950">{count > 99 ? '99+' : count}</span> : null;
  const navigate = (key: AdminTab) => {
    markSeen(key); onTab(key); setMenu(false);
    if (bell.current) bell.current.open = false;
  };
  const navButton = ({ key, label, icon: Icon }: typeof primary[number] | typeof extra[number]) =>
    <button key={key} type="button" aria-current={sections[tab] === key ? 'page' : undefined} onClick={() => navigate(key)}
      className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2.5 py-1.5 lg:min-h-0 text-left text-sm font-medium text-teal-50 transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-200 aria-[current=page]:bg-[#287a70]">
      <Icon className="h-4 w-4 shrink-0" /><span className="min-w-0 flex-1 break-words">{label}</span>
      {badge(noticeItems.filter(n => sections[n.key] === key).reduce((sum, n) => sum + n.count, 0))}
    </button>;
  return <div className="min-h-screen bg-[#f5f3ed] text-[#173c38]">
    <div className="relative lg:grid lg:grid-cols-[220px_minmax(0,1fr)_250px] xl:grid-cols-[240px_minmax(0,1fr)_280px]">
      <aside className={menu ? "fixed inset-x-0 top-14 z-50 max-h-[70vh] overflow-y-auto bg-[#073d3b] text-white lg:static lg:max-h-none lg:min-h-screen" : "hidden bg-[#073d3b] text-white lg:block lg:min-h-screen"}>
        <div className={menu ? 'block' : 'hidden lg:block'}>
          <nav aria-label={tr('Πλοήγηση διαχειριστή', 'Admin navigation')} className="grid grid-cols-3 gap-2 px-3 py-3 lg:hidden">
            {mainItems.map(({ key, label, icon: Icon }) => {
              const count = noticeItems.filter(n => sections[n.key] === key).reduce((sum, n) => sum + n.count, 0);
              return <button key={key} type="button" aria-current={sections[tab] === key ? 'page' : undefined}
                onClick={() => navigate(key)}
                className="relative flex min-h-20 min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl border border-white/20 px-1.5 py-2 text-center text-xs font-semibold leading-tight text-teal-50 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-200 aria-[current=page]:bg-[#287a70]">
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="break-words">{label}</span>
                {count > 0 && <span className="absolute right-1 top-1 rounded-full bg-emerald-200 px-1.5 py-0.5 text-[10px] font-bold leading-none text-teal-950">{count > 99 ? '99+' : count}</span>}
              </button>;
            })}
          </nav>
          <nav aria-label={tr('Πλοήγηση διαχειριστή', 'Admin navigation')} className="hidden space-y-1 px-4 py-3 lg:block">
            {mainItems.map(navButton)}
          </nav>

        </div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-40 flex items-center justify-between gap-2 border-b border-[#d9d8d0] bg-[#faf8f2] px-3 py-2 sm:grid sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-3 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-2 text-xs font-medium sm:text-sm">
            <button type="button" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-teal-300 bg-white px-2.5 text-sm font-semibold text-teal-900 lg:hidden" aria-label={tr('Μενού', 'Menu')} aria-expanded={menu} onClick={() => setMenu(!menu)}><Menu className="h-5 w-5" /><span>{tr('Μενού', 'Menu')}</span></button>
            <CalendarDays className="hidden h-5 w-5 shrink-0 sm:block" /><span className="hidden sm:inline"><AdminDate greek={greek} /></span>
          </div>
          <button type="button" onClick={onBack} title={tr('Αρχική σελίδα', 'Home page')}
            className="whitespace-nowrap text-base font-bold sm:justify-self-center sm:text-lg tracking-tight text-teal-800 hover:text-teal-600">Book@Class</button>
          <div className="flex items-center justify-end gap-1">
          <details ref={bell} className="relative" onKeyDown={e => { if (e.key === 'Escape' && bell.current) { bell.current.open = false; bell.current.querySelector('summary')?.focus(); } }}>
            <summary aria-label={tr('Ειδοποιήσεις', 'Notifications')} className="relative flex cursor-pointer list-none items-center gap-1 rounded-lg p-2 hover:bg-emerald-100 [&::-webkit-details-marker]:hidden">
              <Bell className="h-5 w-5" />
              {total > 0 && <span className="rounded-full bg-emerald-700 px-1.5 text-xs font-bold text-white">{total > 99 ? '99+' : total}</span>}
            </summary>
            <div className="absolute right-0 z-30 mt-2 w-72 rounded-xl border border-stone-200 bg-white p-3 text-teal-950 shadow-lg">
              <h2 className="mb-2 font-bold">{tr('Ειδοποιήσεις', 'Notifications')}</h2>
              {total === 0 ? <p className="p-2 text-sm text-stone-600">{tr('Δεν υπάρχουν νέες ειδοποιήσεις.', 'No new notifications.')}</p>
                : noticeItems.filter(n => n.count > 0).map(n => <button key={n.key} type="button" onClick={() => navigate(n.key)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-emerald-50">
                  {n.label}{badge(n.count)}
                </button>)}
            </div>
          </details>
          <details className="relative">
            <summary aria-label={tr('Λογαριασμός διαχειριστή', 'Admin account')} className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg p-2 font-semibold"><UserCircle className="h-6 w-6" /><span className="hidden sm:inline">{tr('Διαχειριστής', 'Admin')}</span><ChevronDown className="hidden h-4 w-4 sm:block" /></summary>
            <div className="absolute right-0 z-30 mt-1 min-w-48 rounded-xl border border-stone-200 bg-white p-2 shadow-lg">
              <p className="break-all px-2 py-1 text-xs text-stone-500">{email}</p>
              <button onClick={() => navigate('settings')} className="block w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-teal-50">{tr('Ρυθμίσεις λογαριασμού', 'Account settings')}</button>
              <button onClick={onBack} className="block w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-teal-50">{tr('Επιστροφή στο site', 'Return to site')}</button>
              <button onClick={onSignOut} disabled={signingOut} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-teal-50"><LogOut className="h-4 w-4" />{tr('Αποσύνδεση', 'Sign out')}</button>
            </div>
          </details>
          </div>
        </header>
        <div className="space-y-3 p-3 sm:space-y-5 sm:p-6">
          {relatedItems.length > 1 && <nav aria-label={tr('Ενότητες', 'Sections')} className="flex flex-wrap gap-2">
            {relatedItems.map(({ key, label }) => <button key={key} type="button" aria-current={tab === key ? 'page' : undefined}
              onClick={() => navigate(key)} className="rounded-lg border border-teal-200 bg-white px-3 py-1.5 text-sm font-semibold text-teal-900 hover:bg-teal-50 aria-[current=page]:bg-teal-100">{label}</button>)}
          </nav>}
          {children}
        </div>
      </div>
      <aside className="hidden bg-[#073d3b] px-3 py-4 text-white lg:block lg:min-h-screen">
        <AdminWorldClocks greek={greek} />
      </aside>
    </div>
  </div>;
}
