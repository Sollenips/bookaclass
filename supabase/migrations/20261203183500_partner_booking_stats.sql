BEGIN;

CREATE OR REPLACE FUNCTION public.partner_booking_stats(target_store uuid, period_days integer)
RETURNS TABLE (day date, trials integer, enrollments integer, confirmed integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH bounds AS (
    SELECT (now() AT TIME ZONE 'Europe/Athens')::date AS today
    WHERE period_days IN (7, 30) AND public.is_store_owner(target_store)
  ),
  totals AS (
    SELECT (b.created_at AT TIME ZONE 'Europe/Athens')::date AS booking_day,
           count(*) FILTER (WHERE b.kind = 'trial')::integer AS trials,
           count(*) FILTER (WHERE b.kind = 'enrollment')::integer AS enrollments,
           count(*) FILTER (WHERE b.status = 'confirmed')::integer AS confirmed
    FROM bounds
    JOIN public.classes c ON c.store_id = target_store
    JOIN public.bookings b ON b.class_id = c.id
    WHERE (b.store_id IS NULL OR b.store_id = target_store)
      AND b.created_at >= ((bounds.today - (period_days - 1))::timestamp AT TIME ZONE 'Europe/Athens')
      AND b.created_at < ((bounds.today + 1)::timestamp AT TIME ZONE 'Europe/Athens')
    GROUP BY 1
  )
  SELECT bounds.today - offsets.days_ago AS day,
         coalesce(totals.trials, 0), coalesce(totals.enrollments, 0), coalesce(totals.confirmed, 0)
  FROM bounds
  CROSS JOIN generate_series(0, period_days - 1) AS offsets(days_ago)
  LEFT JOIN totals ON totals.booking_day = bounds.today - offsets.days_ago
  ORDER BY 1;
$$;

REVOKE ALL ON FUNCTION public.partner_booking_stats(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.partner_booking_stats(uuid, integer) TO authenticated;
NOTIFY pgrst, 'reload schema';

COMMIT;
