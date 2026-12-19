BEGIN;

CREATE INDEX IF NOT EXISTS idx_bookings_normalized_email_kind_created
  ON public.bookings (lower(btrim(booker_email)), kind, created_at);
CREATE INDEX IF NOT EXISTS idx_waitlist_normalized_email_created
  ON public.waitlist_entries (lower(btrim(email)), created_at);

-- Enforce limits at the table boundary, including requests made outside the UI.
-- The existing confirmation RPC takes the same trial lock before the class lock.
CREATE OR REPLACE FUNCTION public.guard_booking_request_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  email_key text := lower(btrim(NEW.booker_email));
  class_capacity integer;
BEGIN
  IF NEW.kind IS NULL OR NEW.kind NOT IN ('trial', 'enrollment')
     OR email_key IS NULL OR email_key !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
     OR char_length(email_key) > 200 THEN
    RAISE EXCEPTION 'invalid_booking';
  END IF;

  -- Clients cannot choose IDs, confirmation codes, timestamps or status.
  NEW.id := gen_random_uuid();
  NEW.id := gen_random_uuid();
  NEW.booking_code := NULL;
  NEW.status := 'pending';
  NEW.status_updated_at := NULL;
  NEW.created_at := now();

  IF NEW.kind = 'trial' THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('trial:' || email_key, 0));
    IF (SELECT count(*) FROM public.bookings b WHERE lower(btrim(b.booker_email)) = email_key
        AND b.kind = 'trial' AND b.created_at >= now() - interval '1 hour') >= 3 THEN
      RAISE EXCEPTION 'booking_rate_limit';
    END IF;
    IF NEW.preferred_date IS NULL OR NEW.preferred_time IS NULL OR
       (NEW.preferred_date + NEW.preferred_time) AT TIME ZONE 'Europe/Athens' <= now() THEN
      RAISE EXCEPTION 'slot_unavailable';
    END IF;
    -- Serialize requests for the last available trial seat.
    SELECT c.capacity INTO class_capacity FROM public.classes c
      JOIN public.stores s ON s.id = c.store_id
      WHERE c.id = NEW.class_id AND c.published_at IS NOT NULL AND s.published_at IS NOT NULL
      FOR UPDATE OF c;
    IF NOT FOUND OR class_capacity <= 0 OR
      (class_capacity IS NOT NULL AND (SELECT count(*) FROM public.bookings b WHERE b.class_id = NEW.class_id
       AND b.preferred_date = NEW.preferred_date AND b.preferred_time = NEW.preferred_time
       AND b.kind = 'trial' AND b.status IN ('pending', 'approved', 'confirmed')) >= class_capacity) THEN
      RAISE EXCEPTION 'slot_unavailable';
    END IF;
  ELSE
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('enrollment:' || email_key, 0));
    IF (SELECT count(*) FROM public.bookings b WHERE lower(btrim(b.booker_email)) = email_key
        AND b.kind = 'enrollment' AND b.created_at >= now() - interval '1 hour') >= 5 THEN
      RAISE EXCEPTION 'booking_rate_limit';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.classes c JOIN public.stores s ON s.id = c.store_id
        WHERE c.id = NEW.class_id AND c.published_at IS NOT NULL AND s.published_at IS NOT NULL
          AND (c.capacity IS NULL OR c.capacity > 0)) THEN
      RAISE EXCEPTION 'slot_unavailable';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_waitlist_request_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  email_key text := lower(btrim(NEW.email));
BEGIN
  IF email_key IS NULL OR email_key !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
     OR char_length(email_key) > 254 OR coalesce(char_length(btrim(NEW.name)), 0) NOT BETWEEN 2 AND 120
     OR coalesce(char_length(btrim(NEW.phone)), 0) NOT BETWEEN 5 AND 40 THEN
    RAISE EXCEPTION 'invalid_waitlist';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('waitlist:' || email_key, 0));
  IF (SELECT count(*) FROM public.waitlist_entries w WHERE lower(btrim(w.email)) = email_key
      AND w.created_at >= now() - interval '1 hour') >= 5 THEN
    RAISE EXCEPTION 'booking_rate_limit';
  END IF;
  NEW.id := gen_random_uuid();
  NEW.created_at := now();
  NEW.status := 'waiting';
  NEW.email_status := 'pending';
  NEW.email_attempts := 0;
  NEW.email_sent_at := NULL;
  NEW.email_error := NULL;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_booking_request_insert(), public.guard_waitlist_request_insert()
  FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS aa_guard_booking_request ON public.bookings;
CREATE TRIGGER aa_guard_booking_request BEFORE INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.guard_booking_request_insert();
DROP TRIGGER IF EXISTS aa_guard_waitlist_request ON public.waitlist_entries;
CREATE TRIGGER aa_guard_waitlist_request BEFORE INSERT ON public.waitlist_entries
  FOR EACH ROW EXECUTE FUNCTION public.guard_waitlist_request_insert();

COMMIT;
