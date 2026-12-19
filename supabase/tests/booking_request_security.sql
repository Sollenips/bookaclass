-- Run against a staging database with a published trial class and future slots.
-- All test inserts are rolled back, including on failure.
DO $$
DECLARE
  original_role text := current_user;
  test_email text := 'security-test-' || gen_random_uuid()::text || '@example.invalid';
  forged_id uuid := gen_random_uuid();
  fixture record;
  full_class uuid;
  i integer;
BEGIN
  BEGIN
    SELECT c.id, coalesce(c.age_min, 18) AS age, d.day AS visit_date, s.start_time INTO fixture
    FROM public.classes c JOIN public.stores school ON school.id = c.store_id
    JOIN public.class_slots s ON s.class_id = c.id
    CROSS JOIN LATERAL (
      SELECT (now() AT TIME ZONE 'Europe/Athens')::date + n AS day FROM generate_series(1, 7) n
    ) d
    WHERE c.published_at IS NOT NULL AND school.published_at IS NOT NULL AND school.offers_free_trial
      AND (c.age_max IS NULL OR c.age_min <= c.age_max)
      AND s.weekday = extract(isodow FROM d.day)
      AND (c.capacity IS NULL OR c.capacity >= 3 + (
        SELECT count(*) FROM public.bookings b WHERE b.class_id = c.id AND b.kind = 'trial'
          AND b.preferred_date = d.day AND b.preferred_time = s.start_time
          AND b.status IN ('pending', 'approved', 'confirmed')))
    LIMIT 1;
    IF NOT FOUND THEN RAISE EXCEPTION 'No suitable published trial fixture'; END IF;

    PERFORM set_config('role', 'anon', true);
    FOR i IN 1..3 LOOP
      INSERT INTO public.bookings (id, class_id, kind, participant_name, participant_age, guardian_name,
        booker_name, booker_email, booker_phone, preferred_date, preferred_time,
        privacy_accepted_at, status, booking_code, created_at)
      VALUES (forged_id, fixture.id, 'trial', 'Security Test ' || i, fixture.age, 'Test Guardian',
        'Test Guardian', test_email, '2100000000', fixture.visit_date, fixture.start_time,
        now(), 'confirmed', 'FORGED', now() + interval '1 year');
    END LOOP;
    BEGIN
      INSERT INTO public.bookings (class_id, kind, participant_name, participant_age, guardian_name,
        booker_name, booker_email, booker_phone, preferred_date, preferred_time, privacy_accepted_at)
      VALUES (fixture.id, 'trial', 'Security Test 4', fixture.age, 'Test Guardian', 'Test Guardian',
        test_email, '2100000000', fixture.visit_date, fixture.start_time, now());
      RAISE EXCEPTION 'Expected booking rate limit';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM <> 'booking_rate_limit' THEN RAISE; END IF;
    END;

    PERFORM set_config('role', original_role, true);
    IF (SELECT count(*) FROM public.bookings WHERE booker_email = test_email
        AND status = 'pending' AND booking_code IS NULL AND created_at <= now()) <> 3
       OR EXISTS (SELECT 1 FROM public.bookings WHERE id = forged_id) THEN
      RAISE EXCEPTION 'Booking fields were not protected';
    END IF;

    SELECT c.id INTO full_class FROM public.classes c JOIN public.stores s ON s.id = c.store_id
      WHERE c.published_at IS NOT NULL AND s.published_at IS NOT NULL AND c.capacity = 0 LIMIT 1;
    IF FOUND THEN
      PERFORM set_config('role', 'anon', true);
      INSERT INTO public.waitlist_entries (class_id, name, email, phone, privacy_accepted_at,
        status, email_status, email_attempts, email_sent_at)
      VALUES (full_class, 'Security Test', test_email, '2100000000', now(), 'waiting', 'sent', 99, now());
      PERFORM set_config('role', original_role, true);
      IF NOT EXISTS (SELECT 1 FROM public.waitlist_entries WHERE email = test_email
          AND status = 'waiting' AND email_status = 'pending' AND email_attempts = 0 AND email_sent_at IS NULL) THEN
        RAISE EXCEPTION 'Waitlist fields were not protected';
      END IF;
    END IF;
    RAISE EXCEPTION USING ERRCODE = 'ZX001', MESSAGE = 'rollback_security_test';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN
    NULL;
  END;
END;
$$;
