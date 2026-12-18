CREATE FUNCTION public.owner_list_branch_lesson_activity(target_store uuid)
RETURNS TABLE (
  id uuid, store_id uuid, title text, weekly_schedule text, published_at timestamptz,
  last_attended_start timestamptz, last_attended_end timestamptz, completed boolean, reviewed boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT c.id, c.store_id, c.title::text, c.weekly_schedule::text, c.published_at,
    visit.starts_at, visit.ends_at, coalesce(visit.ends_at <= now(), false),
    coalesce(visit.reviewed, false)
  FROM public.classes c
  JOIN public.stores s ON s.id = c.store_id
  LEFT JOIN LATERAL (
    SELECT a.starts_at, a.ends_at,
      EXISTS (
        SELECT 1 FROM public.school_reviews r
        WHERE r.booking_id = b.id AND r.class_id = c.id AND r.store_id = c.store_id
          AND r.created_at >= a.ends_at
      ) AS reviewed
    FROM public.bookings b
    JOIN public.booking_attendance a ON a.booking_id = b.id
    WHERE b.class_id = c.id AND (b.store_id IS NULL OR b.store_id = c.store_id)
    ORDER BY a.starts_at DESC, a.scanned_at DESC, a.booking_id
    LIMIT 1
  ) visit ON true
  WHERE s.parent_store_id = target_store
    AND auth.uid() IS NOT NULL AND public.is_store_owner(target_store)
  ORDER BY c.title, c.id;
$$;
REVOKE ALL ON FUNCTION public.owner_list_branch_lesson_activity(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.owner_list_branch_lesson_activity(uuid) TO authenticated;
