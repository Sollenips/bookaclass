import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, Loader2, Pencil, RefreshCw } from 'lucide-react';
import { UNLIMITED_CAPACITY } from '@/lib/availability';
import { parseScheduleRows, type ScheduleDisplayRow } from '@/lib/scheduleDisplay';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18nContext';
import { AdminActivityLessonEditor } from '@/components/AdminActivityLessonEditor';
import { AdminPhotoPreview } from '@/components/AdminPhotoPreview';
import { AdminActivityPhotoEditor } from '@/components/AdminActivityPhotoEditor';
import { isPhotoField } from '@/lib/schoolPhotoFields';

type OwnerActivity = { id: number; store_id: string; school_name: string; owner_email: string | null; field_name: string; old_value: string | null; new_value: string | null; created_at: string };

function activitySections(items: OwnerActivity[]) {
  const sections: OwnerActivity[][] = [];
  for (const item of items) {
    const previous = sections[sections.length - 1];
    if (isPhotoField(item.field_name) && previous && isPhotoField(previous[0].field_name)) previous.push(item);
    else sections.push([item]);
  }
  return sections;
}

const labels: Record<string, { el: string; en: string }> = {
  name: { el: '\u039f\u03bd\u03bf\u03bc\u03b1 \u03c3\u03c7\u03bf\u03bb\u03ae\u03c2', en: 'School name' },
  description: { el: '\u03a0\u03b5\u03c1\u03b9\u03b3\u03c1\u03b1\u03c6\u03ae', en: 'Description' },
  category: { el: '\u039a\u03b1\u03c4\u03b7\u03b3\u03bf\u03c1\u03af\u03b1', en: 'Category' },
  area: { el: '\u03a0\u03b5\u03c1\u03b9\u03bf\u03c7\u03ae', en: 'Area' },
  address: { el: '\u0394\u03b9\u03b5\u03cd\u03b8\u03c5\u03bd\u03c3\u03b7', en: 'Address' },
  image_url: { el: '\u039a\u03b5\u03bd\u03c4\u03c1\u03b9\u03ba\u03ae \u03c6\u03c9\u03c4\u03bf\u03b3\u03c1\u03b1\u03c6\u03af\u03b1', en: 'Main photo' },
  photo_url_1: { el: '\u03a6\u03c9\u03c4\u03bf\u03b3\u03c1\u03b1\u03c6\u03af\u03b1 1', en: 'Photo 1' },
  photo_url_2: { el: '\u03a6\u03c9\u03c4\u03bf\u03b3\u03c1\u03b1\u03c6\u03af\u03b1 2', en: 'Photo 2' },
  photo_url_3: { el: '\u03a6\u03c9\u03c4\u03bf\u03b3\u03c1\u03b1\u03c6\u03af\u03b1 3', en: 'Photo 3' },
  photo_url_4: { el: '\u03a6\u03c9\u03c4\u03bf\u03b3\u03c1\u03b1\u03c6\u03af\u03b1 4', en: 'Photo 4' },
  school_manager: { el: '\u03a5\u03c0\u03b5\u03cd\u03b8\u03c5\u03bd\u03bf\u03c2 \u03c3\u03c7\u03bf\u03bb\u03ae\u03c2', en: 'School manager' },
  offers_free_trial: { el: '\u0394\u03c9\u03c1\u03b5\u03ac\u03bd \u03b4\u03bf\u03ba\u03b9\u03bc\u03b1\u03c3\u03c4\u03b9\u03ba\u03cc', en: 'Free trial' },
  disability_access: { el: '\u03a0\u03c1\u03cc\u03c3\u03b2\u03b1\u03c3\u03b7 \u0391\u03bc\u0395\u0391', en: 'Disability access' },
  accessibility_info: { el: '\u03a0\u03bb\u03b7\u03c1\u03bf\u03c6\u03bf\u03c1\u03af\u03b5\u03c2 \u03c0\u03c1\u03bf\u03c3\u03b2\u03b1\u03c3\u03b9\u03bc\u03cc\u03c4\u03b7\u03c4\u03b1\u03c2', en: 'Accessibility information' },
  rate_info: { el: '\u03a4\u03b9\u03bc\u03ad\u03c2', en: 'Prices' },
  weekly_schedule: { el: '\u0395\u03b2\u03b4\u03bf\u03bc\u03b1\u03b4\u03b9\u03b1\u03af\u03bf \u03c0\u03c1\u03cc\u03b3\u03c1\u03b1\u03bc\u03bc\u03b1', en: 'Weekly schedule' },
  latitude: { el: '\u03a3\u03c5\u03bd\u03c4\u03b5\u03c4\u03b1\u03b3\u03bc\u03ad\u03bd\u03b5\u03c2 \u03c7\u03ac\u03c1\u03c4\u03b7', en: 'Map coordinates' }, longitude: { el: '\u03a3\u03c5\u03bd\u03c4\u03b5\u03c4\u03b1\u03b3\u03bc\u03ad\u03bd\u03b5\u03c2 \u03c7\u03ac\u03c1\u03c4\u03b7', en: 'Map coordinates' },
  geocoded_at: { el: '\u03a4\u03bf\u03c0\u03bf\u03b8\u03b5\u03c3\u03af\u03b1 \u03c7\u03ac\u03c1\u03c4\u03b7', en: 'Map location' },
  capacity: { el: '\u0394\u03b9\u03b1\u03b8\u03ad\u03c3\u03b9\u03bc\u03b5\u03c2 \u03b8\u03ad\u03c3\u03b5\u03b9\u03c2', en: 'Available places' },
  price_eur: { el: '\u03a4\u03b9\u03bc\u03ae', en: 'Price' },
  schedule_cost: { el: '\u03a4\u03b9\u03bc\u03ae \u03bc\u03b1\u03b8\u03ae\u03bc\u03b1\u03c4\u03bf\u03c2', en: 'Class price' },
  age_min: { el: '\u0395\u03bb\u03ac\u03c7\u03b9\u03c3\u03c4\u03b7 \u03b7\u03bb\u03b9\u03ba\u03af\u03b1', en: 'Minimum age' },
  age_max: { el: '\u039c\u03ad\u03b3\u03b9\u03c3\u03c4\u03b7 \u03b7\u03bb\u03b9\u03ba\u03af\u03b1', en: 'Maximum age' },
};

function displayValue(field: string, value: string | null, el: boolean) {
  if (value === null || value === '') return el ? '\u039a\u03b5\u03bd\u03cc' : 'Empty';
  if (field === 'capacity' && Number(value) === UNLIMITED_CAPACITY) return el ? '\u0391\u03c0\u03b5\u03c1\u03b9\u03cc\u03c1\u03b9\u03c3\u03c4\u03b5\u03c2' : 'Unlimited';
  if (['offers_free_trial', 'disability_access'].includes(field)) return value === 'true' ? (el ? '\u039d\u03b1\u03b9' : 'Yes') : value === 'false' ? (el ? '\u038c\u03c7\u03b9' : 'No') : value;
  return value;
}

function WeeklyScheduleValue({ value, el, t, storeId }: { value: string | null; el: boolean; t: (key: string) => string; storeId?: string }) {
  const rows = parseScheduleRows(value);
  if (!rows) return <p className="whitespace-pre-wrap break-words">{displayValue('weekly_schedule', value, el)}</p>;

  const groups = new Map<string, ScheduleDisplayRow[]>();
  for (const row of rows) {
    const key = JSON.stringify([row.lesson, row.ages, row.cost, row.availability, row.duration]);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }

  const weekdays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  const dayLabel = (day: string) => {
    const normalized = day.trim().toLowerCase();
    if (normalized === 'any-day' || normalized === 'any day') return el ? '\u039a\u03ac\u03b8\u03b5 \u03b7\u03bc\u03ad\u03c1\u03b1' : 'Any day';
    const weekday = weekdays.find((name) => normalized === name || normalized === name.slice(0, 3));
    return weekday ? t(`lf.${weekday}`) : day;
  };

  return <div className="space-y-3">
    {[...groups.values()].map((group, groupIndex) => {
      const byDay = new Map<string, string[]>();
      for (const row of group) byDay.set(row.day, [...(byDay.get(row.day) ?? []), row.time].filter(Boolean));
      const days = [...byDay].sort(([a], [b]) => weekdays.indexOf(a.toLowerCase()) - weekdays.indexOf(b.toLowerCase()));
      const [first] = group;
      const details = [
        first.ages && `${el ? '\u0397\u03bb\u03b9\u03ba\u03af\u03b5\u03c2' : 'Ages'}: ${first.ages}`,
        first.cost && `${el ? '\u039a\u03cc\u03c3\u03c4\u03bf\u03c2' : 'Cost'}: ${first.cost}`,
        first.duration && `${el ? '\u0394\u03b9\u03ac\u03c1\u03ba\u03b5\u03b9\u03b1' : 'Duration'}: ${first.duration}`,
        first.availability && `${el ? '\u0398\u03ad\u03c3\u03b5\u03b9\u03c2' : 'Places'}: ${first.availability.toLowerCase() === 'unlimited' ? (el ? '\u0391\u03c0\u03b5\u03c1\u03b9\u03cc\u03c1\u03b9\u03c3\u03c4\u03b5\u03c2' : 'Unlimited') : first.availability}`,
      ].filter(Boolean);

      const content = <>
        {details.length > 0 && <p className="mt-1 text-xs leading-relaxed text-stone-500">{details.join(' · ')}</p>}
        <ul className="mt-2 space-y-1.5">
          {days.map(([day, times]) => <li key={day} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
            <span className="min-w-20 font-medium text-stone-700">{dayLabel(day)}</span>
            <span className="text-teal-900">{times.join(' · ') || (el ? '\u03a9\u03c1\u03af\u03bf \u03b4\u03b5\u03bd \u03bf\u03c1\u03af\u03c3\u03c4\u03b7\u03ba\u03b5' : 'Time not specified')}</span>
          </li>)}
        </ul>
      </>;
      if (storeId) return <AdminActivityLessonEditor key={groupIndex} storeId={storeId} title={first.lesson}
        el={el}>{content}</AdminActivityLessonEditor>;
      return <section key={groupIndex} className="rounded-lg border border-stone-200/80 bg-white/80 p-3">
        <h4 className="font-semibold text-stone-800">{first.lesson || (el ? 'Μάθημα' : 'Class')}</h4>{content}
      </section>;
    })}
  </div>;
}

export function AdminOwnerActivityTab({ seenKey, onRead, onEditSchool, storeIds }: {
  seenKey: string; onRead: () => void; onEditSchool: (storeId: string) => void; storeIds?: Set<string>;
}) {
  const { lang, t } = useI18n();
  const el = lang === 'el';
  const [rows, setRows] = useState<OwnerActivity[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [expandedSchoolId, setExpandedSchoolId] = useState<string | null>(null);
  const load = useCallback(async () => {
    setFailed(false);
    try {
      const { data, error } = await supabase.rpc('admin_list_school_owner_activity');
      if (error || !Array.isArray(data)) throw error ?? new Error('Invalid owner activity list');
      setRows(data as OwnerActivity[]);
    } catch { setFailed(true); }
  }, []);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 30_000);
    return () => window.clearInterval(timer);
  }, [attempt, load]);
  const [history, setHistory] = useState(Boolean(storeIds));
  const [seenAt, setSeenAt] = useState(() => {
    try { return Date.parse(localStorage.getItem(seenKey) ?? '') || 0; }
    catch { return 0; }
  });
  const recentUnread = (rows ?? []).filter(({ created_at }) =>
    Date.parse(created_at) > seenAt && Date.parse(created_at) >= Date.now() - 86_400_000);
  const visibleRows = (history ? rows ?? [] : recentUnread).filter(row => !storeIds || storeIds.has(row.store_id));
  const fieldLabel = (field: string) => labels[field]?.[el ? 'el' : 'en'] ?? field;
  const timeLabel = (value: string) => new Date(value).toLocaleString(el ? 'el-GR' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Athens' });
  const schoolGroups = [...visibleRows.reduce((groups, row) => {
    const group = groups.get(row.store_id);
    if (group) {
      group.items.push(row);
      if (new Date(row.created_at).getTime() > new Date(group.latest).getTime()) group.latest = row.created_at;
    } else {
      groups.set(row.store_id, { store_id: row.store_id, school_name: row.school_name, owner_email: row.owner_email, items: [row], latest: row.created_at });
    }
    return groups;
  }, new Map<string, { store_id: string; school_name: string; owner_email: string | null; items: OwnerActivity[]; latest: string }>()).values()]
    .sort((a, b) => new Date(b.latest).getTime() - new Date(a.latest).getTime());
  return <section className="space-y-4" aria-labelledby="owner-activity-title">
    <div className="flex flex-wrap items-center justify-between gap-3"><div>
      <h2 id="owner-activity-title" className="text-lg font-bold text-stone-900">{el ? '\u0391\u03bb\u03bb\u03b1\u03b3\u03ad\u03c2 \u03b9\u03b4\u03b9\u03bf\u03ba\u03c4\u03b7\u03c4\u03ce\u03bd \u03c3\u03c7\u03bf\u03bb\u03ce\u03bd' : 'School owner changes'}</h2>
      <p className="mt-1 text-sm text-stone-500">{el ? '\u0391\u03bb\u03bb\u03b1\u03b3\u03ad\u03c2 \u03c3\u03c4\u03b1 \u03c0\u03c1\u03bf\u03c6\u03af\u03bb \u03ba\u03b1\u03b9 \u03c3\u03c4\u03b9\u03c2 \u03b4\u03b9\u03b1\u03b8\u03ad\u03c3\u03b9\u03bc\u03b5\u03c2 \u03b8\u03ad\u03c3\u03b5\u03b9\u03c2 \u03c4\u03c9\u03bd \u03c3\u03c7\u03bf\u03bb\u03ce\u03bd.' : 'Changes to school profiles and available places.'}</p>
    </div><button type="button" onClick={() => setAttempt((v) => v + 1)} className="inline-flex items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50"><RefreshCw className="h-4 w-4" aria-hidden="true" />{el ? '\u0391\u03bd\u03b1\u03bd\u03ad\u03c9\u03c3\u03b7' : 'Refresh'}</button></div>
    <div className="flex flex-wrap gap-2">
      <button type="button" aria-pressed={history} className="rounded-lg border bg-white px-3 py-2 text-sm text-teal-800" onClick={() => setHistory(!history)}>
        {history ? (el ? 'Πρόσφατες αδιάβαστες' : 'Recent unread') : (el ? 'Ιστορικό αλλαγών' : 'Change history')}
      </button>
      {!storeIds && recentUnread.length > 0 && !history && (
        <button type="button" className="rounded-lg border bg-white px-3 py-2 text-sm text-teal-800" onClick={() => {
          const latest = Math.max(...recentUnread.map((row) => Date.parse(row.created_at)));
          try { localStorage.setItem(seenKey, new Date(latest).toISOString()); } catch { /* storage may be unavailable */ }
          setSeenAt(latest);
          onRead();
        }}>{el ? 'Σήμανση ως διαβασμένες' : 'Mark as read'}</button>
      )}
    </div>
    {rows === null && !failed ? <div role="status" className="flex items-center justify-center rounded-xl border bg-white py-12 text-stone-500"><Loader2 className="me-2 h-5 w-5 animate-spin" />{el ? '\u03a6\u03cc\u03c1\u03c4\u03c9\u03c3\u03b7 \u03b1\u03bb\u03bb\u03b1\u03b3\u03ce\u03bd\u2026' : 'Loading changes…'}</div>
      : failed ? <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><p>{el ? '\u0394\u03b5\u03bd \u03ae\u03c4\u03b1\u03bd \u03b4\u03c5\u03bd\u03b1\u03c4\u03ae \u03b7 \u03c6\u03cc\u03c1\u03c4\u03c9\u03c3\u03b7 \u03c4\u03c9\u03bd \u03b1\u03bb\u03bb\u03b1\u03b3\u03ce\u03bd.' : 'Could not load owner changes.'}</p><button type="button" className="mt-2 font-semibold underline" onClick={() => setAttempt((v) => v + 1)}>{el ? '\u0394\u03bf\u03ba\u03b9\u03bc\u03ae \u03be\u03b1\u03bd\u03ac' : 'Try again'}</button></div>
      : !visibleRows.length ? <p className="rounded-xl border border-stone-200 bg-white p-6 text-sm text-stone-600">{!history ? (el ? 'Δεν υπάρχουν πρόσφατες αδιάβαστες αλλαγές.' : 'No recent unread changes.') : el ? '\u0394\u03b5\u03bd \u03ad\u03c7\u03bf\u03c5\u03bd \u03ba\u03b1\u03c4\u03b1\u03b3\u03c1\u03b1\u03c6\u03b5\u03af \u03b1\u03ba\u03cc\u03bc\u03b1 \u03b1\u03bb\u03bb\u03b1\u03b3\u03ad\u03c2 \u03b9\u03b4\u03b9\u03bf\u03ba\u03c4\u03b7\u03c4\u03ce\u03bd \u03c3\u03c7\u03bf\u03bb\u03ce\u03bd.' : 'No school owner changes have been recorded.'}</p>
      : <ol className="space-y-2">{schoolGroups.map((group, groupIndex) => {
        const expanded = expandedSchoolId === group.store_id;
        const panelId = `school-change-group-${groupIndex}`;
        return <li key={group.store_id} className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
          <button type="button" aria-expanded={expanded} aria-controls={panelId} onClick={() => setExpandedSchoolId(expanded ? null : group.store_id)}
            className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-start transition-colors hover:bg-teal-50/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-teal-700">
            <span className="min-w-0 flex-1">
              <span className="block break-words font-semibold text-stone-900">{group.school_name}</span>
              {group.owner_email && <span className="mt-0.5 block break-all text-xs text-stone-500">{group.owner_email}</span>}
              <span className="mt-2 inline-flex flex-wrap items-center gap-2 text-sm">
                <span className="rounded-full bg-teal-50 px-2.5 py-1 font-medium text-teal-900">{group.items.length} {el ? '\u03b1\u03bb\u03bb\u03b1\u03b3\u03ad\u03c2' : 'changes'}</span>
                <span className="text-xs text-stone-500">{el ? '\u03a4\u03b5\u03bb\u03b5\u03c5\u03c4\u03b1\u03af\u03b1 \u03b5\u03bd\u03b7\u03bc\u03ad\u03c1\u03c9\u03c3\u03b7:' : 'Latest update:'} {timeLabel(group.latest)}</span>
              </span>
            </span>
            <ChevronDown className={`h-5 w-5 shrink-0 text-teal-800 transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
          <div id={panelId} hidden={!expanded} className="border-t border-stone-100 bg-stone-50/50 p-3 sm:p-4">
            <ol className="space-y-3">{activitySections(group.items).map((section) => {
              const row = section[0];
              if (isPhotoField(row.field_name)) return <li key={row.id}
                className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {section.map(photo => <article key={photo.id}
                  className="min-w-0 rounded-xl border border-teal-100 bg-teal-50/60 p-2.5">
                  <h4 className="text-sm font-semibold text-teal-900">{fieldLabel(photo.field_name)}</h4>
                  <time dateTime={photo.created_at} className="mb-2 block text-[11px] text-stone-500">{timeLabel(photo.created_at)}</time>
                  {photo.new_value ? <AdminPhotoPreview value={photo.new_value} label={fieldLabel(photo.field_name)} tile />
                    : <p className="text-xs text-stone-500">{el ? 'Χωρίς φωτογραφία' : 'No photo'}</p>}
                  {isPhotoField(photo.field_name) && <AdminActivityPhotoEditor storeId={photo.store_id}
                    field={photo.field_name} label={fieldLabel(photo.field_name)} el={el} />}
                </article>)}
              </li>;
              const renderValue = (value: string | null, after = false) => row.field_name === 'weekly_schedule'
                ? <WeeklyScheduleValue value={value} el={el} t={t} storeId={after ? row.store_id : undefined} />
                : value && (row.field_name === 'image_url' || /^photo_url_\d+$/.test(row.field_name))
                ? <AdminPhotoPreview value={value} label={fieldLabel(row.field_name)} />
                : displayValue(row.field_name, value, el);
              return <li key={row.id} className="rounded-xl border border-stone-200 bg-white p-3 shadow-sm sm:p-4">
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <h4 className="font-semibold text-teal-900">{fieldLabel(row.field_name)}</h4>
                  <time dateTime={row.created_at} className="text-xs text-stone-500">{timeLabel(row.created_at)}</time>
                </div>
                <div className={`grid gap-3 text-sm ${isPhotoField(row.field_name) ? '' : 'sm:grid-cols-2'}`}>
                  {!isPhotoField(row.field_name) && <div className="min-w-0 rounded-xl bg-stone-50 p-3 text-stone-700">
                    <h5 className="mb-2 font-semibold text-stone-600">{el ? '\u03a0\u03c1\u03b9\u03bd' : 'Before'}</h5>
                    {renderValue(row.old_value)}
                  </div>}
                  <div className="min-w-0 rounded-xl bg-teal-50/80 p-3 text-teal-950">
                    <h5 className="mb-2 font-semibold text-teal-800">{el ? '\u039c\u03b5\u03c4\u03ac' : 'After'}</h5>
                    {renderValue(row.new_value, true)}
                    {isPhotoField(row.field_name) && <AdminActivityPhotoEditor storeId={row.store_id}
                      field={row.field_name} label={fieldLabel(row.field_name)} el={el} />}
                    {row.field_name !== 'weekly_schedule' && !isPhotoField(row.field_name) && <button type="button" onClick={() => onEditSchool(row.store_id)}
                      className="mt-3 inline-flex items-center gap-2 rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50">
                      <Pencil className="h-3.5 w-3.5" />
                      {el ? 'Επεξεργασία σχολής' : 'Edit school'}
                    </button>}
                  </div>
                </div>
              </li>;
            })}</ol>
          </div>
        </li>;
      })}</ol>}
  </section>;
}
