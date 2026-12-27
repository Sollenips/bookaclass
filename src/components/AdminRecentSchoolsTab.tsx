import { useEffect, useState } from 'react';
import { Pencil } from 'lucide-react';
import { useI18n } from '@/lib/i18nContext';
import { publicationDate } from '@/lib/adminClassGroups';
import { nextSchoolRegistrationChange, recentSchoolRegistrations } from '@/lib/adminRecentSchools';
import type { SchoolGroup } from '@/lib/schoolGroups';

export function AdminRecentSchoolsTab({ groups, onEdit }: {
  groups: SchoolGroup[]; onEdit: (group: SchoolGroup) => void;
}) {
  const { t, tArea, lang } = useI18n();
  const [registrationClock, setRegistrationClock] = useState(Date.now);
  useEffect(() => {
    const next = nextSchoolRegistrationChange(groups, registrationClock);
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(() => setRegistrationClock(Date.now()), Math.max(1, next - Date.now()));
    return () => window.clearTimeout(timer);
  }, [groups, registrationClock]);
  useEffect(() => {
    const refresh = () => setRegistrationClock(Date.now());
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);
  const recentSchools = recentSchoolRegistrations(groups, registrationClock);
  const dateLocale = lang === 'el' ? 'el-GR' : 'en-GB';
  return (
    <div>
      <h1 className="text-2xl font-bold text-teal-950">{lang === 'el' ? 'Τελευταίες καταχωρήσεις σχολών' : 'Recent school registrations'}</h1>
      <p className="mt-1 text-sm text-stone-600">{lang === 'el' ? 'Τελευταίες 24 ώρες' : 'Last 24 hours'} · {recentSchools.length}</p>
      <section className="mt-4 rounded-xl border border-teal-100 bg-white shadow-sm">
        {recentSchools.length === 0 ? (
          <p className="px-4 py-3 text-sm text-stone-500">{lang === 'el' ? 'Δεν υπάρχουν νέες καταχωρίσεις τις τελευταίες 24 ώρες.' : 'No new registrations in the last 24 hours.'}</p>
        ) : (
          <ul className="divide-y divide-stone-100 border-t border-teal-100">
                {recentSchools.map(({ group: schoolGroup, registered }) => (
                  <li key={schoolGroup.school.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-stone-900">{schoolGroup.school.name}</p>
                      <p className="text-xs text-stone-600">{tArea(schoolGroup.school.area)} · {schoolGroup.school.address}</p>
                      <p className="text-xs text-stone-500">{publicationDate(new Date(registered).toISOString(), dateLocale)}</p>
                    </div>
                    <button type="button" onClick={() => onEdit(schoolGroup)} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50">
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> {t('admin.edit')}
                    </button>
                  </li>
                ))}
              </ul>
        )}
      </section>

    </div>
  );
}
