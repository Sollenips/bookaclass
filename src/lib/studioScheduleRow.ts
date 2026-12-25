import type { ScheduleTiming } from '@/lib/listingForm';
import type { ScheduleDisplayRow } from '@/lib/scheduleDisplay';

export type StudioScheduleRow = ScheduleDisplayRow & ScheduleTiming & { id: string; imported?: boolean };

export const newStudioScheduleRow = (): StudioScheduleRow => ({
  id: crypto.randomUUID(),
  lesson: '',
  day: '',
  time: '',
  ages: '',
  cost: '',
  availability: '',
  duration: '',
});

