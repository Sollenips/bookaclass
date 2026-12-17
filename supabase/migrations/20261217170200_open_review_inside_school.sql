CREATE FUNCTION public.booking_review_school(p_code uuid)
RETURNS TABLE (store_id uuid, class_title text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT s.id, c.title::text
  FROM public.school_review_invites i
  JOIN public.bookings b ON b.id = i.booking_id
  JOIN public.classes c ON c.id = b.class_id
  JOIN public.stores s ON s.id = b.store_id AND s.id = c.store_id
  WHERE i.token_hash = sha256(convert_to(p_code::text, 'UTF8'))
    AND i.used_at IS NULL AND i.expires_at > now()
    AND b.status IN ('confirmed', 'approved') AND s.published_at IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.booking_attendance a WHERE a.booking_id = b.id AND a.ends_at <= now()
    );
$$;
REVOKE ALL ON FUNCTION public.booking_review_school(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_review_school(uuid) TO anon, authenticated;
