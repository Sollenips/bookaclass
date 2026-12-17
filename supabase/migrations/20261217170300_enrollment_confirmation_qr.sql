BEGIN;

CREATE TABLE public.enrollment_confirmation_delivery (
  booking_id uuid PRIMARY KEY REFERENCES public.bookings(id) ON DELETE CASCADE,
  queued_at timestamptz NOT NULL DEFAULT now(),
  lease_until timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  sent_at timestamptz
);
ALTER TABLE public.enrollment_confirmation_delivery ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.enrollment_confirmation_delivery FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.queue_enrollment_confirmation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.kind = 'enrollment' AND NEW.status IN ('confirmed', 'approved') THEN
    INSERT INTO public.enrollment_confirmation_delivery (booking_id)
    VALUES (NEW.id) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER queue_enrollment_confirmation
  AFTER INSERT OR UPDATE OF status ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.queue_enrollment_confirmation();

CREATE FUNCTION public.claim_enrollment_confirmation(p_secret text)
RETURNS TABLE (id uuid, email text, title text, school text, attempt integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE queued_id uuid;
BEGIN
  IF p_secret IS NULL OR NOT EXISTS (
    SELECT 1 FROM vault.decrypted_secrets WHERE name = 'bookaclass_review_worker_secret'
      AND decrypted_secret = p_secret
  ) THEN RAISE EXCEPTION 'forbidden'; END IF;

  SELECT d.booking_id INTO queued_id
  FROM public.enrollment_confirmation_delivery d JOIN public.bookings b ON b.id = d.booking_id
  JOIN public.classes c ON c.id = b.class_id JOIN public.stores s ON s.id = c.store_id
  WHERE d.sent_at IS NULL AND d.attempts < 5
    AND (d.lease_until IS NULL OR d.lease_until <= now())
    AND b.kind = 'enrollment' AND b.status IN ('approved', 'confirmed')
    AND b.store_id = s.id AND s.published_at IS NOT NULL
  ORDER BY d.queued_at
  LIMIT 1 FOR UPDATE OF d SKIP LOCKED;
  IF NOT FOUND THEN RETURN; END IF;

  RETURN QUERY
  UPDATE public.enrollment_confirmation_delivery d
    SET lease_until = now() + interval '10 minutes', attempts = d.attempts + 1
    FROM public.bookings b JOIN public.classes c ON c.id = b.class_id
    JOIN public.stores s ON s.id = c.store_id
    WHERE d.booking_id = queued_id AND b.id = d.booking_id
    RETURNING b.id, b.booker_email::text, c.title::text, s.name::text, d.attempts;
END;
$$;

CREATE FUNCTION public.complete_enrollment_confirmation(p_booking_id uuid, p_attempt integer)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.enrollment_confirmation_delivery SET sent_at = now()
    WHERE booking_id = p_booking_id AND attempts = p_attempt AND sent_at IS NULL;
$$;

REVOKE ALL ON FUNCTION public.queue_enrollment_confirmation(),
  public.claim_enrollment_confirmation(text), public.complete_enrollment_confirmation(uuid, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_enrollment_confirmation(text),
  public.complete_enrollment_confirmation(uuid, integer) TO service_role;

COMMIT;
