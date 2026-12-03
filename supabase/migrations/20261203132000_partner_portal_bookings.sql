BEGIN;

CREATE OR REPLACE FUNCTION public.partner_list_bookings(target_store uuid)
RETURNS TABLE (id uuid, class_title text, status text, preferred_date text, preferred_time text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT b.id, c.title, b.status::text, b.preferred_date::text, b.preferred_time::text
  FROM public.bookings AS b
  JOIN public.classes AS c ON c.id = b.class_id
  WHERE c.store_id = target_store
    AND (b.store_id IS NULL OR b.store_id = target_store)
    AND public.is_store_owner(target_store)
  ORDER BY b.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.partner_list_bookings(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.partner_list_bookings(uuid) TO authenticated;

COMMIT;
