BEGIN;

DROP FUNCTION public.my_booking_requests();

CREATE FUNCTION public.my_booking_requests()
RETURNS TABLE (
  id uuid, class_id uuid, title text, school text, category text, area text,
  kind text, status text, preferred_date text, preferred_time text, booking_code text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT b.id, b.class_id, c.title::text, s.name::text, c.category::text, s.area::text,
         b.kind::text, b.status::text, b.preferred_date::text, b.preferred_time::text, b.booking_code
  FROM public.bookings AS b
  JOIN public.classes AS c ON c.id = b.class_id
  LEFT JOIN public.stores AS s ON s.id = c.store_id
  WHERE b.member_id = (SELECT auth.uid())
  ORDER BY b.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.my_booking_requests() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_booking_requests() TO authenticated;

COMMIT;
