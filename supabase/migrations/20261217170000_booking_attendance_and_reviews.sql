BEGIN;

CREATE TABLE public.booking_attendance (
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
  scanned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (booking_id, starts_at)
);
ALTER TABLE public.booking_attendance ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.booking_attendance FROM PUBLIC, anon, authenticated;

CREATE TABLE public.booking_review_delivery (
  booking_id uuid PRIMARY KEY REFERENCES public.bookings(id) ON DELETE CASCADE,
  due_at timestamptz NOT NULL,
  token uuid NOT NULL DEFAULT gen_random_uuid(),
  lease_until timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  sent_at timestamptz
);
ALTER TABLE public.booking_review_delivery ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.booking_review_delivery FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.check_in_booking(p_booking_id uuid)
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
  IF lesson.id IS NULL OR NOT coalesce(public.is_store_owner(lesson.store_id), false)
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

CREATE OR REPLACE FUNCTION public.cancel_my_free_trial(booking_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM 1 FROM public.bookings b WHERE b.id = booking_id AND b.member_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE public.bookings b SET status = 'cancelled'
  WHERE b.id = booking_id AND b.kind = 'trial'
    AND b.status IN ('pending', 'approved', 'confirmed')
    AND (b.preferred_date + b.preferred_time) AT TIME ZONE 'Europe/Athens' > now()
    AND NOT EXISTS (SELECT 1 FROM public.booking_attendance a WHERE a.booking_id = b.id);
  RETURN FOUND;
END;
$$;

CREATE FUNCTION public.booking_attendance_times(p_booking_ids uuid[])
RETURNS TABLE (booking_id uuid, last_attended_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT a.booking_id, max(a.starts_at)
  FROM public.booking_attendance a
  JOIN public.bookings b ON b.id = a.booking_id
  JOIN public.classes c ON c.id = b.class_id
  WHERE auth.uid() IS NOT NULL AND a.booking_id = ANY(p_booking_ids)
    AND (b.member_id = auth.uid() OR (
      (b.store_id IS NULL OR b.store_id = c.store_id) AND public.is_store_owner(c.store_id)
    ))
  GROUP BY a.booking_id;
$$;

-- Also enforce the end time for previously issued/manual review links.
CREATE FUNCTION public.require_completed_booking_review()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.booking_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.booking_attendance a WHERE a.booking_id = NEW.booking_id AND a.ends_at <= now()
  ) THEN
    RAISE EXCEPTION 'review_invite_unavailable';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER require_completed_booking_review BEFORE INSERT ON public.school_reviews
  FOR EACH ROW EXECUTE FUNCTION public.require_completed_booking_review();

CREATE TRIGGER require_completed_booking_review_invite
  BEFORE INSERT OR UPDATE OF token_hash, expires_at ON public.school_review_invites
  FOR EACH ROW EXECUTE FUNCTION public.require_completed_booking_review();

CREATE FUNCTION public.claim_booking_review_delivery(p_secret text)
RETURNS TABLE (id uuid, code uuid, email text, title text, school text, attempt integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE queued public.booking_review_delivery%ROWTYPE;
BEGIN
  IF p_secret IS NULL OR NOT EXISTS (
    SELECT 1 FROM vault.decrypted_secrets WHERE name = 'bookaclass_review_worker_secret'
      AND decrypted_secret = p_secret
  ) THEN RAISE EXCEPTION 'forbidden'; END IF;

  SELECT d.* INTO queued FROM public.booking_review_delivery d
  JOIN public.bookings b ON b.id = d.booking_id
  JOIN public.classes c ON c.id = b.class_id
  JOIN public.stores s ON s.id = c.store_id
  WHERE d.sent_at IS NULL AND d.due_at <= now() AND d.attempts < 5
    AND (d.lease_until IS NULL OR d.lease_until <= now())
    AND b.status IN ('confirmed', 'approved') AND b.store_id = s.id AND s.published_at IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.school_reviews r WHERE r.booking_id = b.id)
  ORDER BY d.due_at
  LIMIT 1 FOR UPDATE OF d SKIP LOCKED;
  IF NOT FOUND THEN RETURN; END IF;

  UPDATE public.booking_review_delivery d
    SET lease_until = now() + interval '10 minutes', attempts = d.attempts + 1
    WHERE d.booking_id = queued.booking_id;
  INSERT INTO public.school_review_invites (booking_id, token_hash, expires_at)
    VALUES (queued.booking_id, sha256(convert_to(queued.token::text, 'UTF8')), now() + interval '30 days')
    ON CONFLICT (booking_id) DO UPDATE SET token_hash = excluded.token_hash, expires_at = excluded.expires_at
    WHERE school_review_invites.used_at IS NULL;
  IF NOT FOUND THEN RETURN; END IF;

  RETURN QUERY SELECT b.id, queued.token, b.booker_email::text, c.title::text, s.name::text, queued.attempts + 1
  FROM public.bookings b JOIN public.classes c ON c.id = b.class_id JOIN public.stores s ON s.id = b.store_id
  WHERE b.id = queued.booking_id;
END;
$$;

CREATE FUNCTION public.complete_booking_review_delivery(p_booking_id uuid, p_attempt integer)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.booking_review_delivery SET sent_at = now()
    WHERE booking_id = p_booking_id AND attempts = p_attempt AND sent_at IS NULL;
$$;

REVOKE ALL ON FUNCTION public.check_in_booking(uuid), public.booking_attendance_times(uuid[]),
  public.require_completed_booking_review(), public.claim_booking_review_delivery(text),
  public.complete_booking_review_delivery(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_in_booking(uuid), public.booking_attendance_times(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_booking_review_delivery(text),
  public.complete_booking_review_delivery(uuid, integer) TO service_role;

COMMIT;
