BEGIN;

CREATE FUNCTION public.cancel_my_free_trial(booking_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  UPDATE public.bookings AS b
  SET status = 'cancelled'
  WHERE b.id = booking_id
    AND b.member_id = (SELECT auth.uid())
    AND b.kind = 'trial'
    AND b.status IN ('pending', 'approved', 'confirmed')
    AND (b.preferred_date + b.preferred_time) AT TIME ZONE 'Europe/Athens' > now();
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_my_free_trial(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_my_free_trial(uuid) TO authenticated;

COMMIT;
