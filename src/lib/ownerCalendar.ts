import { ownerScheduleDays, parseOwnerSchedule } from './ownerSchedule.ts';

export type CalendarLesson = {
  id: string;
  title: string;
  weekly_schedule: string | null;
  duration_minutes?: number;
  published_at: string | null;
  location?: string;
};

export function athensCalendarToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Athens', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => Number(parts.find((item) => item.type === type)?.value);
  return new Date(Date.UTC(part('year'), part('month') - 1, part('day')));
}

export function calendarMonthCells(month: Date) {
  const year = month.getUTCFullYear();
  const index = month.getUTCMonth();
  const first = new Date(Date.UTC(year, index, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
  return Array.from({ length: Math.ceil((offset + count) / 7) * 7 }, (_, i) =>
    i < offset || i >= offset + count ? null : new Date(Date.UTC(year, index, i - offset + 1)));
}

export function lessonsOnCalendarDay(lessons: CalendarLesson[], date: Date) {
  const weekday = ownerScheduleDays[(date.getUTCDay() + 6) % 7];
  return lessons.flatMap((lesson) => {
    if (!lesson.weekly_schedule?.trim()) return [];
    const seen = new Set<string>();
    return parseOwnerSchedule(lesson.weekly_schedule, lesson.duration_minutes ?? 0)
      .filter((slot) => {
        if (slot.day !== weekday || !slot.start || seen.has(slot.start)) return false;
        seen.add(slot.start);
        return true;
      })
      .map((slot) => ({ lesson, start: slot.start, end: lesson.duration_minutes ? slot.end : '' }));
  }).sort((a, b) => a.start.localeCompare(b.start) || a.lesson.title.localeCompare(b.lesson.title));
}
