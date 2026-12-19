BEGIN;

-- Only administrators can read participant information. All times are Athens local time.
CREATE FUNCTION public.admin_live_activity()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  local_day date := (now() AT TIME ZONE 'Europe/Athens')::date;
  day_start timestamptz := local_day::timestamp AT TIME ZONE 'Europe/Athens';
  day_end timestamptz := (local_day + 1)::timestamp AT TIME ZONE 'Europe/Athens';
  result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT coalesce(public.is_admin(), false) THEN RAISE EXCEPTION 'forbidden'; END IF;
  WITH sessions AS (
    SELECT c.id AS class_id, c.title, s.name AS school, s.area,
      (local_day + slot.start_time) AT TIME ZONE 'Europe/Athens' AS starts_at,
      ((local_day + slot.start_time) AT TIME ZONE 'Europe/Athens') + make_interval(mins => c.duration_minutes) AS ends_at
    FROM public.class_slots slot JOIN public.classes c ON c.id = slot.class_id
    JOIN public.stores s ON s.id = c.store_id
    WHERE slot.weekday = extract(isodow FROM local_day)
      AND c.published_at IS NOT NULL AND s.published_at IS NOT NULL AND c.duration_minutes > 0
    ORDER BY slot.start_time, c.title LIMIT 500
  ), relevant AS (
    SELECT b.id, b.participant_name, b.kind, b.status, b.created_at, b.status_updated_at,
      c.title, s.name AS school, s.area,
      coalesce(a.starts_at, CASE
        WHEN b.preferred_date = local_day AND b.preferred_time IS NOT NULL
          THEN (local_day + b.preferred_time) AT TIME ZONE 'Europe/Athens'
        WHEN b.kind = 'enrollment' AND b.preferred_date IS NULL AND slot.start_time IS NOT NULL
          THEN (local_day + slot.start_time) AT TIME ZONE 'Europe/Athens'
      END) AS starts_at,
      a.scanned_at, d.due_at, d.sent_at, d.attempts, d.lease_until,
      r.created_at AS reviewed_at, r.rating
    FROM public.bookings b JOIN public.classes c ON c.id = b.class_id
    JOIN public.stores s ON s.id = c.store_id
    LEFT JOIN LATERAL (
      SELECT x.starts_at, x.scanned_at FROM public.booking_attendance x
      WHERE x.booking_id = b.id AND x.starts_at >= day_start AND x.starts_at < day_end
      ORDER BY x.scanned_at DESC LIMIT 1
    ) a ON true
    LEFT JOIN LATERAL (
      SELECT x.start_time FROM public.class_slots x WHERE x.class_id = c.id
        AND x.weekday = extract(isodow FROM local_day)
      ORDER BY x.start_time LIMIT 1
    ) slot ON true
    LEFT JOIN public.booking_review_delivery d ON d.booking_id = b.id
    LEFT JOIN LATERAL (
      SELECT x.created_at, x.rating FROM public.school_reviews x WHERE x.booking_id = b.id
      ORDER BY x.created_at DESC LIMIT 1
    ) r ON true
    WHERE (b.store_id IS NULL OR b.store_id = s.id) AND (
      b.status = 'pending'
      OR a.starts_at IS NOT NULL
      OR (b.status IN ('confirmed', 'approved') AND (
        b.preferred_date = local_day
        OR (b.kind = 'enrollment' AND b.preferred_date IS NULL AND slot.start_time IS NOT NULL
          AND coalesce(b.status_updated_at, b.created_at) + interval '1 month' > day_start)
      ))
      OR d.sent_at >= day_start AND d.sent_at < day_end
      OR r.created_at >= day_start AND r.created_at < day_end
    )
    ORDER BY coalesce(a.scanned_at, b.status_updated_at, b.created_at) DESC LIMIT 500
  )
  SELECT jsonb_build_object('now', now(), 'day', local_day,
    'sessions', coalesce((SELECT jsonb_agg(to_jsonb(s)) FROM sessions s), '[]'::jsonb),
    'bookings', coalesce((SELECT jsonb_agg(to_jsonb(b)) FROM relevant b), '[]'::jsonb))
  INTO result;
  RETURN result;
END;
$$;

-- Requeue only an unsent job after its current lease expires. The worker sends it.
CREATE FUNCTION public.admin_retry_review_email(p_booking_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT coalesce(public.is_admin(), false) THEN RAISE EXCEPTION 'forbidden'; END IF;
  UPDATE public.booking_review_delivery d SET attempts = 0, lease_until = NULL
  FROM public.bookings b
  WHERE d.booking_id = p_booking_id AND b.id = d.booking_id
    AND b.status IN ('confirmed', 'approved') AND d.sent_at IS NULL
    AND d.attempts > 0 AND d.due_at <= now()
    AND (d.lease_until IS NULL OR d.lease_until <= now());
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_live_activity(), public.admin_retry_review_email(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_live_activity(), public.admin_retry_review_email(uuid) TO authenticated;

COMMIT;
