BEGIN;

CREATE FUNCTION public.can_manage_school_bookings(target_store uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL AND (
    coalesce(public.is_store_owner(target_store), false)
    OR EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = target_store AND public.is_store_owner(s.parent_store_id)
    )
  );
$$;
REVOKE ALL ON FUNCTION public.can_manage_school_bookings(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.check_in_booking(p_booking_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  booking public.bookings%ROWTYPE;
  lesson public.classes%ROWTYPE;
  local_now timestamp := now() AT TIME ZONE 'Europe/Athens';
  local_start timestamp;
  visit_start timestamptz;
  visit_end timestamptz;
  inserted integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'check_in_unavailable'; END IF;
  SELECT b.* INTO booking FROM public.bookings b WHERE b.id = p_booking_id FOR UPDATE;
  SELECT c.* INTO lesson FROM public.classes c WHERE c.id = booking.class_id;
  IF lesson.id IS NULL OR NOT public.can_manage_school_bookings(lesson.store_id)
     OR (booking.store_id IS NOT NULL AND booking.store_id <> lesson.store_id)
     OR booking.status NOT IN ('confirmed', 'approved') OR lesson.duration_minutes <= 0
     OR booking.kind NOT IN ('trial', 'enrollment')
     OR (booking.kind = 'enrollment' AND now() >=
       coalesce(booking.status_updated_at, booking.created_at) + interval '1 month') THEN
    RAISE EXCEPTION 'check_in_unavailable';
  END IF;

  IF booking.kind = 'trial' OR (booking.preferred_date IS NOT NULL AND booking.preferred_time IS NOT NULL) THEN
    local_start := booking.preferred_date + booking.preferred_time;
  ELSE
    -- Recurring enrollment uses the same class slots maintained by the school.
    SELECT local_now::date + slot.start_time INTO local_start
    FROM public.class_slots slot
    WHERE slot.class_id = lesson.id AND slot.weekday = extract(isodow FROM local_now)
      AND local_now >= local_now::date + slot.start_time - interval '30 minutes'
      AND local_now < local_now::date + slot.start_time + make_interval(mins => lesson.duration_minutes)
    ORDER BY (local_now >= local_now::date + slot.start_time) DESC,
      abs(extract(epoch FROM (local_now - (local_now::date + slot.start_time))))
    LIMIT 1;
  END IF;
  IF local_start IS NULL THEN RAISE EXCEPTION 'check_in_outside_schedule'; END IF;
  visit_start := local_start AT TIME ZONE 'Europe/Athens';
  visit_end := visit_start + make_interval(mins => lesson.duration_minutes);
  IF NOT EXISTS (
    SELECT 1 FROM public.booking_attendance a WHERE a.booking_id = booking.id AND a.starts_at = visit_start
  ) AND (now() < visit_start - interval '30 minutes' OR now() >= visit_end) THEN
    RAISE EXCEPTION 'check_in_outside_schedule';
  END IF;

  INSERT INTO public.booking_attendance (booking_id, starts_at, ends_at)
    VALUES (booking.id, visit_start, visit_end) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS inserted = ROW_COUNT;
  IF inserted > 0 THEN
    INSERT INTO public.booking_review_delivery (booking_id, due_at)
      VALUES (booking.id, visit_end) ON CONFLICT DO NOTHING;
  END IF;
  RETURN jsonb_build_object('already_recorded', inserted = 0, 'student', booking.participant_name,
    'lesson', lesson.title, 'starts_at', visit_start);
END;
$$;

CREATE OR REPLACE FUNCTION public.booking_attendance_times(p_booking_ids uuid[])
RETURNS TABLE (booking_id uuid, last_attended_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT a.booking_id, max(a.starts_at)
  FROM public.booking_attendance a
  JOIN public.bookings b ON b.id = a.booking_id
  JOIN public.classes c ON c.id = b.class_id
  WHERE auth.uid() IS NOT NULL AND a.booking_id = ANY(p_booking_ids)
    AND (b.member_id = auth.uid() OR (
      (b.store_id IS NULL OR b.store_id = c.store_id) AND public.can_manage_school_bookings(c.store_id)
    ))
  GROUP BY a.booking_id;
$$;

CREATE OR REPLACE FUNCTION public.partner_list_booking_details(target_store uuid)
RETURNS TABLE (
  id uuid, class_title text, status text, preferred_date text, preferred_time text,
  kind text, participant_name text, participant_age integer, guardian_name text,
  booker_phone text, booker_email text, booking_code text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT b.id, c.title, b.status::text, b.preferred_date::text, b.preferred_time::text,
    b.kind::text, b.participant_name, b.participant_age, b.guardian_name,
    b.booker_phone, b.booker_email, b.booking_code
  FROM public.bookings b JOIN public.classes c ON c.id = b.class_id
  WHERE c.store_id = target_store AND (b.store_id IS NULL OR b.store_id = target_store)
    AND public.can_manage_school_bookings(target_store)
  ORDER BY b.created_at DESC;
$$;

CREATE FUNCTION public.owner_list_branch_lessons(target_store uuid)
RETURNS TABLE (id uuid, store_id uuid, title text, weekly_schedule text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT c.id, c.store_id, c.title::text, c.weekly_schedule::text
  FROM public.classes c JOIN public.stores s ON s.id = c.store_id
  WHERE s.parent_store_id = target_store
    AND auth.uid() IS NOT NULL AND public.is_store_owner(target_store)
  ORDER BY c.title, c.id;
$$;
REVOKE ALL ON FUNCTION public.owner_list_branch_lessons(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.owner_list_branch_lessons(uuid) TO authenticated;

COMMIT;
