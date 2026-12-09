BEGIN;
ALTER TABLE public.stores ADD COLUMN offers_free_trial boolean NOT NULL DEFAULT true;
ALTER TABLE public.pre_registrations ADD COLUMN offers_free_trial boolean NOT NULL DEFAULT true;
GRANT SELECT (offers_free_trial) ON public.stores TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.publish_school_application(application_id uuid, school_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  target_application ALIAS FOR $1;
  target_school ALIAS FOR $2;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501'; END IF;
  PERFORM 1 FROM public.pre_registrations WHERE id = target_application FOR UPDATE;
  UPDATE public.pre_registrations SET approved_at = coalesce(approved_at, clock_timestamp()), store_id = target_school
    WHERE id = target_application AND role = 'store' AND rejected_at IS NULL
      AND (store_id IS NULL OR store_id = target_school);
  IF NOT FOUND THEN RAISE EXCEPTION 'School application is missing or unavailable'; END IF;
  IF (public.admin_school_agreement(target_application)->>'can_publish')::boolean IS TRUE THEN
    INSERT INTO public.school_agreement_publications AS existing (application_id, store_id)
      VALUES (target_application, target_school)
    ON CONFLICT ON CONSTRAINT school_agreement_publications_pkey DO UPDATE SET store_id = EXCLUDED.store_id
      WHERE existing.store_id = EXCLUDED.store_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'This agreement is already linked to a different school'; END IF;
  END IF;
  UPDATE public.stores SET published_at = coalesce(published_at, clock_timestamp()),
    offers_free_trial = (SELECT r.offers_free_trial FROM public.pre_registrations r WHERE r.id = target_application)
    WHERE id = target_school AND EXISTS (
      SELECT 1 FROM public.pre_registrations r WHERE r.id = target_application
      AND lower(btrim(r.email)) = lower(btrim(stores.email)) AND btrim(r.name) = btrim(stores.name)
      AND btrim(r.address) = btrim(stores.address)
    );
  IF NOT FOUND THEN RAISE EXCEPTION 'School does not match the application'; END IF;
END;
$$;

CREATE FUNCTION public.check_school_trial_available()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.kind = 'trial' AND EXISTS (
    SELECT 1 FROM public.classes c JOIN public.stores s ON s.id = c.store_id
    WHERE c.id = NEW.class_id AND NOT s.offers_free_trial
  ) THEN
    RAISE EXCEPTION 'This school does not offer a free trial' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.check_school_trial_available() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER check_school_trial_available BEFORE INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.check_school_trial_available();
COMMIT;
