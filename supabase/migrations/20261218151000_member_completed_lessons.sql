CREATE FUNCTION public.my_completed_lessons()
RETURNS TABLE (booking_id uuid, lesson_date text, lesson_time text, rating integer, comment text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT b.id, (a.starts_at AT TIME ZONE 'Europe/Athens')::date::text,
    (a.starts_at AT TIME ZONE 'Europe/Athens')::time::text, r.rating, r.comment
  FROM public.booking_attendance a
  JOIN public.bookings b ON b.id = a.booking_id
  LEFT JOIN public.booking_review_delivery d ON d.booking_id = b.id AND d.due_at = a.ends_at
  LEFT JOIN public.school_reviews r ON r.booking_id = d.booking_id
  WHERE auth.uid() IS NOT NULL AND b.member_id = auth.uid() AND a.ends_at <= now()
  ORDER BY a.starts_at DESC, b.id;
$$;
REVOKE ALL ON FUNCTION public.my_completed_lessons() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.my_completed_lessons() TO authenticated;
