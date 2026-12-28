import { parseFormattedSchedule } from './scheduleDisplay.ts';
import { scheduleAgeDetails, agesWithCompanion } from './listingForm.ts';
import type { ClassItem } from '@/lib/supabase';

type Fields = {
  title: string; description: string; category: string; instructor: string; image_url: string | null;
  weekly_schedule: string; age_min: number; age_max: number | null; price_eur: number;
  capacity: number; duration_minutes: number; schedule_cost: string | null;
};

const norm = (s: string) => s.trim().normalize('NFC').toLowerCase();
const days: Record<string, string> = {
  mon: 'monday', tue: 'tuesday', wed: 'wednesday', thu: 'thursday', fri: 'friday', sat: 'saturday', sun: 'sunday',
  monday: 'monday', tuesday: 'tuesday', wednesday: 'wednesday', thursday: 'thursday', friday: 'friday', saturday: 'saturday', sunday: 'sunday',
  'any-day': 'any-day',
};

function sessions(text: string): { day: string; time: string }[] {
  return text.split(/[,;\n]+/).flatMap(part => {
    const match = part.trim().match(/^(.+?)\s+(\d{1,2}:\d{2}(?:\s*[-–—]\s*\d{1,2}:\d{2})?)$/);
    if (!match) throw new Error('Invalid schedule');
    return match[1].split(/\s*&\s*|\s+and\s+/i).map(day => {
      const key = days[norm(day)];
      if (!key) throw new Error('Invalid schedule');
      return { day: key, time: match[2].trim() };
    });
  });
}

/** Preserve other lessons and schedule notes. Refuse ambiguous legacy matches. */
export function prepareAdminClassSchedule(cls: ClassItem, fields: Fields, weekly: string | null, siblings: ClassItem[]) {
  let document: unknown = weekly;
  let wrapped = false;
  try {
    document = JSON.parse(weekly ?? 'null');
    if (typeof document === 'string') { wrapped = true; document = JSON.parse(document); }
  } catch {
    // Older published schools store the form's readable, one-lesson-per-line text.
    // Accept it only when every line can be parsed, preserving all other lessons.
    const parsed = parseFormattedSchedule(weekly ?? '');
    if (!parsed) throw new Error('Unrecognized school schedule');
    document = parsed;
    wrapped = false;
  }
  const object = document && typeof document === 'object' && !Array.isArray(document) ? document as Record<string, unknown> : null;
  const rows = object?.rows ?? document;
  if (!Array.isArray(rows) || !rows.every(r => r && typeof r === 'object' && !Array.isArray(r))) throw new Error('Unrecognized school schedule');
  const candidates = rows.map((row: Record<string, unknown>, index: number) => ({ row, index }))
    .filter(({ row }) => norm(String(row.lesson ?? '')) === norm(cls.title));
  let key: unknown;
  try { key = JSON.parse(cls.schedule_key ?? 'null'); } catch { key = null; }
  const submitted = Array.isArray(key) && key[2] && typeof key[2] === 'object' ? key[2] as Record<string, string> : null;
  const sameTitle = siblings.filter(c => c.store_id === cls.store_id && norm(c.title) === norm(cls.title));
  const matched = submitted ? candidates.filter(({ row }) =>
    ['ages', 'cost', 'availability'].every(k => String(row[k] ?? '').trim() === String(submitted[k] ?? '').trim())
    && (!row.category || norm(String(row.category)) === norm(cls.category))) : [];
  const distinctRows = new Set(candidates.map(({ row }) => JSON.stringify(
    ['ages', 'cost', 'availability', 'category'].map(k => String(row[k] ?? '').trim()))));
  const chosen = matched.length ? matched : sameTitle.length === 1 && distinctRows.size === 1 ? candidates : [];
  if (!chosen.length) throw new Error('Ambiguous school schedule');
  const oldAges = cls.schedule_ages ?? submitted?.ages ?? String(chosen[0].row.ages ?? '');
  const ages = fields.age_min === cls.age_min && fields.age_max === cls.age_max ? oldAges
    : agesWithCompanion(fields.age_max == null ? `${fields.age_min}+` : `${fields.age_min}-${fields.age_max}`, scheduleAgeDetails(oldAges).withCompanion);
  const cost = fields.schedule_cost ?? '';
  const availability = fields.capacity === cls.capacity ? cls.schedule_availability ?? submitted?.availability ?? String(chosen[0].row.availability ?? '')
    : fields.capacity === 2147483647 ? 'unlimited' : String(fields.capacity);
  const nextFields = { lesson: fields.title, category: fields.category, ages, cost, availability,
    ...(fields.duration_minutes !== cls.duration_minutes ? { duration: String(fields.duration_minutes) } : {}) };
  const indexes = new Set(chosen.map(c => c.index));
  let nextRows: Record<string, unknown>[];
  if (fields.weekly_schedule === cls.weekly_schedule) {
    nextRows = rows.map((row, i) => indexes.has(i) ? { ...row, ...nextFields } : row);
  } else {
    const nextSessions = sessions(fields.weekly_schedule);
    const template = chosen[0].row;
    nextRows = rows.flatMap((row, i) => i === chosen[0].index
      ? nextSessions.map(s => ({ ...template, ...nextFields, ...s }))
      : indexes.has(i) ? [] : [row]);
  }
  const result = JSON.stringify(object ? { ...object, rows: nextRows } : nextRows);
  return {
    schedule: wrapped ? JSON.stringify(result) : result,
    lesson: { id: cls.id, ...fields, schedule_ages: ages, schedule_cost: cost,
      schedule_availability: availability,
      schedule_key: JSON.stringify([cls.store_id, norm(fields.title), { ages, cost, availability }, fields.category]) },
  };
}
