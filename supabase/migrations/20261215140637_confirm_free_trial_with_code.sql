BEGIN;

ALTER TABLE public.bookings ADD COLUMN booking_code text UNIQUE;

CREATE FUNCTION public.confirm_free_trial(
  p_class_id uuid, p_name text, p_age integer, p_guardian text,
  p_email text, p_phone text, p_date date, p_time time, p_consent boolean,
  p_member_id uuid
)
RETURNS TABLE (code text, class_title text, school_name text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  selected_class public.classes%ROWTYPE;
  new_id uuid;
  new_code text;
BEGIN
  IF p_consent IS DISTINCT FROM true OR p_email IS NULL OR p_name IS NULL
    OR p_age IS NULL OR p_phone IS NULL OR p_date IS NULL OR p_time IS NULL THEN
    RAISE EXCEPTION 'invalid_booking';
  END IF;

  IF (p_date + p_time) AT TIME ZONE 'Europe/Athens' <= now() THEN
    RAISE EXCEPTION 'slot_unavailable';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('trial:' || lower(btrim(p_email)), 0));
  IF (SELECT count(*) FROM public.bookings WHERE lower(booker_email) = lower(btrim(p_email))
      AND kind = 'trial' AND created_at >= now() - interval '1 hour') >= 3 THEN
    RAISE EXCEPTION 'trial_rate_limit';
  END IF;

  SELECT c.* INTO selected_class
  FROM public.classes c JOIN public.stores s ON s.id = c.store_id
  WHERE c.id = p_class_id AND c.published_at IS NOT NULL AND s.published_at IS NOT NULL
  FOR UPDATE OF c;
  IF NOT FOUND OR selected_class.capacity <= 0 OR
    (SELECT count(*) FROM public.bookings WHERE class_id = p_class_id
      AND preferred_date = p_date AND preferred_time = p_time
      AND kind = 'trial' AND status IN ('pending', 'approved', 'confirmed')) >= selected_class.capacity THEN
    RAISE EXCEPTION 'slot_unavailable';
  END IF;

  INSERT INTO public.bookings (
    class_id, kind, participant_name, participant_age, guardian_name, booker_name,
    booker_email, booker_phone, preferred_date, preferred_time, privacy_accepted_at
  ) VALUES (
    p_class_id, 'trial', p_name, p_age, p_guardian, coalesce(p_guardian, p_name),
    p_email, p_phone, p_date, p_time, now()
  ) RETURNING id INTO new_id;

  new_code := 'BK-' || upper(left(replace(new_id::text, '-', ''), 12));
  UPDATE public.bookings SET status = 'confirmed', booking_code = new_code, member_id = p_member_id
    WHERE id = new_id;

  RETURN QUERY SELECT new_code, selected_class.title, s.name
    FROM public.stores s WHERE s.id = selected_class.store_id;
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_free_trial(uuid,text,integer,text,text,text,date,time,boolean,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_free_trial(uuid,text,integer,text,text,text,date,time,boolean,uuid) TO service_role;

DROP FUNCTION IF EXISTS public.partner_list_booking_details(uuid);
CREATE FUNCTION public.partner_list_booking_details(target_store uuid)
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
    AND public.is_store_owner(target_store)
  ORDER BY b.created_at DESC;
$$;
REVOKE ALL ON FUNCTION public.partner_list_booking_details(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.partner_list_booking_details(uuid) TO authenticated;

COMMIT;
