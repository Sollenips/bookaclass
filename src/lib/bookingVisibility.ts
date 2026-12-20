type BookingVisibility = {
  status: string;
  status_updated_at: string | null;
  created_at: string;
};

const REJECTED_RETENTION_MS = 24 * 60 * 60 * 1000;

export function rejectedBookingExpiresAt(booking: BookingVisibility): number | null {
  if (booking.status !== 'rejected') return null;
  const rejectedAt = Date.parse(booking.status_updated_at ?? booking.created_at);
  return Number.isFinite(rejectedAt) ? rejectedAt + REJECTED_RETENTION_MS : null;
}

export function isBookingVisible(booking: BookingVisibility, now: number): boolean {
  const expiresAt = rejectedBookingExpiresAt(booking);
  return expiresAt === null || now < expiresAt;
}
