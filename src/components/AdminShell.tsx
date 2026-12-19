import { useState, type ReactNode } from 'react';
import { BarChart3, Bell, BookOpen, CalendarDays, ChevronDown, Home, LogOut, Menu, Settings, Store, UserCircle, UsersRound, ClipboardList, GraduationCap, ListChecks, Clock3, Star } from 'lucide-react';
import { AdminDate, AdminWorldClocks } from '@/components/AdminWorldClocks';

export type AdminTab = 'overview' | 'live' | 'bookings' | 'reports' | 'settings' | 'classes' | 'trials' | 'enrollments' | 'studios' | 'teachers' | 'requests' | 'waitlist' | 'members' | 'owners' | 'activity' | 'reviews';

export function AdminShell({ greek, tab, onTab, unread, email, onBack, onSignOut, signingOut, children }: {
  greek: boolean; tab: AdminTab; onTab: (tab: AdminTab) => void; unread: number; email?: string;
  onBack: () => void; onSignOut: () => void; signingOut: boolean; children: ReactNode;
}) {
  const [menu, setMenu] = useState(false);
  const tr = (el: string, en: string) => greek ? el : en;
  const primary = [
    { key: 'overview', label: tr('Πίνακας διαχείρισης', 'Dashboard'), icon: Home },
    { key: 'live', label: tr('Σήμερα · Live', 'Today · Live'), icon: Clock3 },
    { key: 'requests', label: tr('Αιτήσεις σχολών', 'School applications'), icon: ClipboardList },
    { key: 'reviews', label: tr('Αξιολογήσεις', 'Reviews'), icon: Star },
    { key: 'reports', label: tr('Αναφορές', 'Reports'), icon: BarChart3 },
  ] as const;
  const extra = [
    { key: 'bookings', label: tr('Κρατήσεις', 'Bookings'), icon: CalendarDays },
    { key: 'studios', label: tr('Σχολές', 'Schools'), icon: Store },
    { key: 'members', label: tr('Χρήστες', 'Users'), icon: UsersRound },
    { key: 'classes', label: tr('Μαθήματα', 'Classes'), icon: ListChecks },
    { key: 'teachers', label: tr('Εκπαιδευτές', 'Teachers'), icon: GraduationCap },
    { key: 'waitlist', label: tr('Λίστα αναμονής', 'Waitlist'), icon: Clock3 },
    { key: 'owners', label: tr('Ιδιοκτήτες σχολών', 'School owners'), icon: UsersRound },
    { key: 'activity', label: tr('Αλλαγές ιδιοκτητών', 'Owner changes'), icon: ClipboardList },
  ] as const;
  const navigate = (key: AdminTab) => { onTab(key); setMenu(false); };
  const navButton = ({ key, label, icon: Icon }: typeof primary[number] | typeof extra[number]) =>
    <button key={key} type="button" aria-current={tab === key ? 'page' : undefined} onClick={() => navigate(key)}
      className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium text-teal-50 transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-200 aria-[current=page]:bg-[#287a70]">
      <Icon className="h-5 w-5 shrink-0" /><span className="flex-1">{label}</span>
    </button>;
  return <div className="min-h-screen bg-[#f5f3ed] text-[#173c38]">
    <div className="lg:grid lg:grid-cols-[clamp(260px,24vw,355px)_minmax(0,1fr)]">
      <aside className="bg-[#073d3b] text-white lg:min-h-screen">
        <div className="flex items-center justify-between border-b border-teal-200/20 px-5 py-4">
          <button type="button" onClick={onBack} className="flex items-center gap-2 font-bold" aria-label={tr('Επιστροφή στο site', 'Return to site')}>
            <BookOpen className="h-7 w-7" /><span className="text-xl">Book@Class</span>
          </button>
          <span className="hidden text-xs text-teal-100 sm:block">{tr('Διαχειριστής', 'Admin')}</span>
          <button type="button" className="rounded p-2 lg:hidden" aria-label={tr('Μενού', 'Menu')} aria-expanded={menu} onClick={() => setMenu(!menu)}><Menu className="h-5 w-5" /></button>
        </div>
        <div className={menu ? 'block' : 'hidden lg:block'}>
          <nav aria-label={tr('Πλοήγηση διαχειριστή', 'Admin navigation')} className="space-y-1 px-4 py-3">
            {primary.map(navButton)}
            <details className="pt-1" open={extra.some(x => x.key === tab) || undefined}>
              <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-teal-200">{tr('Περισσότερα', 'More')}</summary>
              {extra.map(navButton)}
            </details>
          </nav>
          <div className="mx-5 border-t border-teal-200/30 py-4">
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold"><CalendarDays className="h-5 w-5" /><AdminDate greek={greek} /></div>
            <AdminWorldClocks greek={greek} />
          </div>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="flex flex-wrap items-center justify-end gap-3 border-b border-[#d9d8d0] bg-[#faf8f2] px-4 py-3 sm:px-6">
          <span className="mr-auto flex items-center gap-2 text-sm font-medium"><CalendarDays className="h-5 w-5" /><AdminDate greek={greek} /></span>
          <button type="button" onClick={() => navigate('settings')} aria-label={tr('Ρυθμίσεις', 'Settings')}
            title={tr('Ρυθμίσεις', 'Settings')} aria-current={tab === 'settings' ? 'page' : undefined}
            className="rounded-lg p-2 hover:bg-emerald-100 aria-[current=page]:bg-emerald-100">
            <Settings className="h-5 w-5" />
          </button>
          <button type="button" onClick={() => navigate('activity')} aria-label={tr('Ειδοποιήσεις αλλαγών', 'Change notifications')} className="relative rounded-lg p-2 hover:bg-emerald-100">
            <Bell className="h-5 w-5" />{unread > 0 && <span className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full bg-emerald-600" />}
          </button>
          <details className="relative">
            <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg p-2 font-semibold"><UserCircle className="h-6 w-6" />{tr('Διαχειριστής', 'Admin')}<ChevronDown className="h-4 w-4" /></summary>
            <div className="absolute right-0 z-30 mt-1 min-w-48 rounded-xl border border-stone-200 bg-white p-2 shadow-lg">
              <p className="break-all px-2 py-1 text-xs text-stone-500">{email}</p>
              <button onClick={onBack} className="block w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-teal-50">{tr('Επιστροφή στο site', 'Return to site')}</button>
              <button onClick={onSignOut} disabled={signingOut} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-teal-50"><LogOut className="h-4 w-4" />{tr('Αποσύνδεση', 'Sign out')}</button>
            </div>
          </details>
        </header>
        <div className="space-y-5 p-4 sm:p-6">{children}</div>
      </div>
    </div>
  </div>;
}
