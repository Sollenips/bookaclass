import { supabase } from '@/lib/supabase';

export async function loadAttendance(ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const { data } = await supabase.rpc('booking_attendance_times', { p_booking_ids: ids });
  return new Map<string, string>(((data ?? []) as { booking_id: string; last_attended_at: string }[])
    .map(({ booking_id, last_attended_at }) => [booking_id, last_attended_at]));
}
