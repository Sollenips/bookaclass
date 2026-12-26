import { useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, ChevronRight, Search } from 'lucide-react';
import type { SchoolGroup } from '@/lib/schoolGroups';
import { normalizeSearch } from '@/lib/classSearch';

export type SchoolPanel = 'profile' | 'lessons' | 'owner' | 'teachers' | 'bookings' | 'reviews' | 'history';

export function AdminSchoolWorkspace({ greek, groups, selectedId, onSelect, panel, onPanel, listActions, children }: {
  greek: boolean; groups: SchoolGroup[]; selectedId: string | null;
  onSelect: (id: string | null) => void; panel: SchoolPanel; onPanel: (panel: SchoolPanel) => void;
  listActions?: ReactNode;
  children: (group: SchoolGroup, panel: SchoolPanel) => ReactNode;
}) {
  const tr = (el: string, en: string) => greek ? el : en;
  const [query, setQuery] = useState('');
  const selected = groups.find(g => g.storeIds.has(selectedId ?? ''));
  const filtered = useMemo(() => {
    const q = normalizeSearch(query);
    return [...groups].filter(g => !q || g.stores.some(s => normalizeSearch([s.name, s.area, s.address, s.email ?? ''].join(' ')).includes(q)))
      .sort((a, b) => a.school.name.localeCompare(b.school.name, greek ? 'el' : 'en'));
  }, [groups, query, greek]);
  const panels: { key: SchoolPanel; label: string }[] = [
    { key: 'profile', label: tr('Στοιχεία σχολής', 'School details') },
    { key: 'lessons', label: tr('Μαθήματα', 'Classes') },
    { key: 'owner', label: tr('Ιδιοκτήτης', 'Owner') },
    { key: 'teachers', label: tr('Εκπαιδευτές', 'Teachers') },
    { key: 'bookings', label: tr('Κρατήσεις', 'Bookings') },
    { key: 'reviews', label: tr('Αξιολογήσεις', 'Reviews') },
    { key: 'history', label: tr('Ιστορικό ιδιοκτήτη', 'Owner history') },
  ];
  return <section className="space-y-4">
    {selected ? <>
      <button type="button" onClick={() => onSelect(null)} className="inline-flex items-center gap-2 text-sm font-semibold text-teal-800">
        <ArrowLeft className="h-4 w-4" />{tr('Όλες οι σχολές', 'All schools')}
      </button>
      <div className="rounded-2xl border border-teal-100 bg-white p-5">
        <h1 className="text-2xl font-bold text-teal-950">{selected.school.name}</h1>
        <p className="mt-1 text-sm text-stone-600">{selected.school.area} · {selected.school.address}</p>
        <div className="mt-4 flex flex-wrap gap-2" aria-label={tr('Καρτέλες σχολής', 'School sections')}>
          {panels.map(p => <button key={p.key} type="button" aria-pressed={panel === p.key} onClick={() => onPanel(p.key)}
            className="rounded-lg border border-teal-200 px-3 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-50 aria-pressed:bg-teal-100">{p.label}</button>)}
        </div>
      </div>
      {children(selected, panel)}
    </> : <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-teal-950">{tr('Διαχείριση σχολών', 'School management')}</h1>
        {listActions}
      </div>
      <p className="text-sm text-stone-600">{tr('Επίλεξε σχολή για τα στοιχεία, τα μαθήματα και το ιστορικό της.', 'Select a school to manage its details, classes and history.')}</p>
      <label className="relative block">
        <Search className="absolute left-3 top-3 h-4 w-4 text-stone-500" />
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder={tr('Αναζήτηση σχολής, περιοχής ή email', 'Search school, area or email')}
          className="w-full rounded-xl border border-teal-200 bg-white py-2.5 pl-10 pr-3 text-sm" />
      </label>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.map(g => <button key={g.school.id} type="button" onClick={() => onSelect(g.school.id)}
          className="flex items-center justify-between gap-2 rounded-xl border border-teal-100 bg-white p-4 text-left hover:border-teal-400">
          <span><strong className="block text-teal-950">{g.school.name}</strong>
            <span className="text-sm text-stone-600">{g.school.area} · {g.school.address}</span></span>
          <ChevronRight className="h-4 w-4 shrink-0 text-teal-700" />
        </button>)}
      </div>
      {!filtered.length && <p className="text-sm text-stone-600">{tr('Δεν βρέθηκαν σχολές.', 'No schools found.')}</p>}
    </>}
  </section>;
}
