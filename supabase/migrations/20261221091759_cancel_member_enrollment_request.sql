CREATE OR REPLACE FUNCTION public.cancel_my_enrollment_request(booking_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN false; END IF;
  PERFORM 1 FROM public.bookings b
  WHERE b.id = booking_id AND b.member_id = auth.uid()
  FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;

  UPDATE public.bookings b SET status = 'cancelled'
  WHERE b.id = booking_id AND b.member_id = auth.uid()
    AND b.kind = 'enrollment'
    AND b.status IN ('pending', 'approved', 'confirmed')
    AND (b.preferred_date IS NULL OR b.preferred_time IS NULL
      OR (b.preferred_date + b.preferred_time) AT TIME ZONE 'Europe/Athens' > now())
    AND NOT EXISTS (SELECT 1 FROM public.booking_attendance a WHERE a.booking_id = b.id);
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.cancel_my_enrollment_request(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_my_enrollment_request(uuid) TO authenticated;
