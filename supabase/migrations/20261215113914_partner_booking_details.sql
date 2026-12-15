BEGIN;

CREATE FUNCTION public.partner_list_booking_details(target_store uuid)
RETURNS TABLE (
  id uuid, class_title text, status text, preferred_date text, preferred_time text,
  kind text, participant_name text, participant_age integer, guardian_name text,
  booker_phone text, booker_email text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT b.id, c.title, b.status::text, b.preferred_date::text, b.preferred_time::text,
    b.kind::text, b.participant_name, b.participant_age, b.guardian_name,
    b.booker_phone, b.booker_email
  FROM public.bookings AS b
  JOIN public.classes AS c ON c.id = b.class_id
  WHERE c.store_id = target_store
    AND (b.store_id IS NULL OR b.store_id = target_store)
    AND public.is_store_owner(target_store)
  ORDER BY b.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.partner_list_booking_details(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.partner_list_booking_details(uuid) TO authenticated;

COMMIT;
