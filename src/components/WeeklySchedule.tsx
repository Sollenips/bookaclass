import { useI18n } from '@/lib/i18nContext';
import { formatWeeklyScheduleLines } from '@/lib/scheduleDisplay';

export function WeeklySchedule({ schedule }: { schedule: string }) {
  const { t } = useI18n();
  const lines = formatWeeklyScheduleLines(schedule, t);
  return lines.length ? lines.map((line, index) => <span className="block" key={index}>{line}</span>) : '—';
}
