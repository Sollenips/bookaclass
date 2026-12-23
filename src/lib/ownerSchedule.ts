export type DayKey = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';
export type ScheduleSlot = { day: DayKey | ''; start: string; end: string };

export const ownerScheduleDays: DayKey[] = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

/** Insert a new time slot beside the existing slots for the same day. */
export function addOwnerTimeForDay(slots: ScheduleSlot[], day: DayKey): ScheduleSlot[] {
  let last = -1;
  slots.forEach((slot, index) => { if (slot.day === day) last = index; });
  const next = [...slots];
  next.splice(last < 0 ? next.length : last + 1, 0, { day, start: '', end: '' });
  return next;
}
const dayAliases: Record<DayKey, string[]> = {
  monday: ['monday', 'δευτερα'],
  tuesday: ['tuesday', 'τριτη'],
  wednesday: ['wednesday', 'τεταρτη'],
  thursday: ['thursday', 'πεμπτη'],
  friday: ['friday', 'παρασκευη'],
  saturday: ['saturday', 'σαββατο'],
  sunday: ['sunday', 'κυριακη'],
};

function normalize(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

function dayKeysIn(text: string) {
  const normalized = normalize(text);
  return ownerScheduleDays.filter((day) => dayAliases[day].some((alias) => normalized.includes(alias)));
}

export function parseOwnerSchedule(value: string, duration: number): ScheduleSlot[] {
  const slots = value.split(/[,;\n]+/).map((part) => part.trim()).filter(Boolean).flatMap((part) => {
    const time = part.match(/(\d{1,2}:\d{2})(?:\s*[-–—]\s*(\d{1,2}:\d{2}))?/);
    if (!time) return [];
    const dayText = part.slice(0, time.index).trim();
    const shortDays = ownerScheduleDays.filter((day) => new RegExp('\\b' + day.slice(0, 3) + '\\b', 'i').test(dayText));
    const foundDays = [...new Set([...dayKeysIn(dayText), ...shortDays])].sort((a, b) => ownerScheduleDays.indexOf(a) - ownerScheduleDays.indexOf(b));
    if (foundDays.length === 0) return [];
    const isRange = /\b(?:to|through|until)\b/i.test(dayText) || normalize(dayText).includes('εως') || normalize(dayText).includes('μεχρι');
    const selectedDays = isRange && foundDays.length >= 2
      ? ownerScheduleDays.slice(ownerScheduleDays.indexOf(foundDays[0]), ownerScheduleDays.indexOf(foundDays[foundDays.length - 1]) + 1)
      : foundDays;
    const start = time[1].padStart(5, '0');
    const [hour, minute] = start.split(':').map(Number);
    const endMinutes = hour * 60 + minute + (duration > 0 ? duration : 60);
    const end = time[2]?.padStart(5, '0') ?? (endMinutes < 1440
      ? String(Math.floor(endMinutes / 60)).padStart(2, '0') + ':' + String(endMinutes % 60).padStart(2, '0') : '');
    return selectedDays.map((day) => ({ day, start, end }));
  });
  return slots.length > 0 ? slots : [{ day: '', start: '', end: '' }];
}

