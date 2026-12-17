import { useEffect, useRef, useState } from 'react';
import { toDataURL } from 'qrcode';
import { supabase } from '@/lib/supabase';

export function BookingQr({ bookingId, el }: { bookingId: string; el: boolean }) {
  const [image, setImage] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const url = new URL(import.meta.env.DEV ? window.location.origin : 'https://schools.bookaclass.gr/');
    if (import.meta.env.DEV) url.searchParams.set('portal', 'schools');
    url.searchParams.set('check-in', bookingId);
    toDataURL(url.href, { width: 200, margin: 3 }).then(
      (data) => { if (active) setImage(data); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [bookingId]);

  return failed ? <p role="alert">{el ? 'Το QR δεν είναι διαθέσιμο.' : 'The QR code is unavailable.'}</p>
    : image ? <img src={image} width={200} height={200} alt={el ? 'QR παρουσίας για τη σχολή' : 'School check-in QR code'} />
    : <p role="status">{el ? 'Φόρτωση QR…' : 'Loading QR…'}</p>;
}

type CheckInResult = { already_recorded: boolean; student: string; lesson: string };
type CheckInState = { result: CheckInResult | null; error: string | null };

export function BookingCheckIn({ bookingId, el, onBack }: { bookingId: string; el: boolean; onBack: () => void }) {
  const [state, setState] = useState<CheckInState | null>(null);
  const attempt = useRef<PromiseLike<CheckInState> | null>(null);

  useEffect(() => {
    let active = true;
    attempt.current ??= supabase.rpc('check_in_booking', { p_booking_id: bookingId }).then(({ data, error }) => ({
      result: data as CheckInResult | null,
      error: error?.message ?? null,
    }));
    Promise.resolve(attempt.current).then(
      (next) => { if (active) setState(next); },
      () => { if (active) setState({ result: null, error: 'network' }); },
    );
    return () => { active = false; };
  }, [bookingId]);

  const result = state?.result;
  return (
    <section className="mx-auto my-12 max-w-lg space-y-3 rounded-2xl border border-teal-100 bg-white p-6">
      <h1 className="text-xl font-bold">{el ? 'Καταγραφή παρουσίας' : 'Class check-in'}</h1>
      {!state ? <p role="status">{el ? 'Έλεγχος κράτησης…' : 'Checking booking…'}</p>
        : result ? (
          <div role="status" className="rounded-xl bg-teal-50 p-4 text-teal-900">
            <p className="font-semibold">{result.already_recorded
              ? (el ? 'Η παρουσία έχει ήδη καταγραφεί.' : 'Attendance was already recorded.')
              : (el ? 'Η παρουσία καταγράφηκε.' : 'Attendance recorded.')}</p>
            <p>{result.student} · {result.lesson}</p>
          </div>
        ) : <p role="alert" className="text-rose-700">{state.error === 'check_in_outside_schedule'
          ? (el ? 'Η σάρωση γίνεται από 30 λεπτά πριν την έναρξη έως τη λήξη του μαθήματος.' : 'Check-in opens 30 minutes before the class and closes when it ends.')
          : (el ? 'Η παρουσία δεν καταγράφηκε. Έλεγξε τον σύνδεσμο και τον λογαριασμό της σχολής.' : 'Check-in failed. Check the link and school account.')}</p>}
      <button type="button" onClick={onBack} className="text-sm font-semibold text-teal-800 underline">
        {el ? 'Κρατήσεις σχολής' : 'School bookings'}
      </button>
    </section>
  );
}

export async function loadAttendance(ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const { data } = await supabase.rpc('booking_attendance_times', { p_booking_ids: ids });
  return new Map<string, string>(((data ?? []) as { booking_id: string; last_attended_at: string }[])
    .map(({ booking_id, last_attended_at }) => [booking_id, last_attended_at]));
}
