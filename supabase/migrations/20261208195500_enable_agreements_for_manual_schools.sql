BEGIN;
ALTER TABLE public.pre_registrations ADD COLUMN agreement_only boolean NOT NULL DEFAULT false;
ALTER TABLE public.pre_registrations ADD CONSTRAINT agreement_only_requires_admin_record
  CHECK (NOT agreement_only OR (role = 'store' AND approved_at IS NOT NULL AND email_status IS NOT DISTINCT FROM 'skipped'));
ALTER TABLE public.pre_registrations DROP CONSTRAINT pre_registrations_email_key;
CREATE UNIQUE INDEX pre_registrations_application_email_key ON public.pre_registrations(email) WHERE NOT agreement_only;
CREATE UNIQUE INDEX pre_registrations_agreement_store_key ON public.pre_registrations(store_id) WHERE agreement_only;

CREATE FUNCTION public.admin_prepare_school_agreement(p_store uuid DEFAULT NULL, p_email text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  school public.stores%ROWTYPE;
  application_id uuid;
  ready boolean;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501'; END IF;
  SELECT EXISTS (SELECT 1 FROM public.school_agreement_versions WHERE approved_at <= clock_timestamp()) INTO ready;
  IF p_store IS NULL OR NOT ready THEN RETURN jsonb_build_object('ready', ready); END IF;

  SELECT * INTO school FROM public.stores WHERE id = p_store FOR UPDATE;
  IF NOT FOUND OR school.email IS NULL OR lower(btrim(school.email)) IS DISTINCT FROM lower(btrim(p_email))
    OR nullif(btrim(school.name), '') IS NULL OR nullif(btrim(school.address), '') IS NULL THEN
    RAISE EXCEPTION 'School details are incomplete or have changed';
  END IF;

  SELECT id INTO application_id FROM public.pre_registrations
    WHERE store_id = p_store AND role = 'store' AND rejected_at IS NULL AND approved_at IS NOT NULL
    ORDER BY agreement_only, approved_at DESC LIMIT 1;
  IF application_id IS NULL THEN
    INSERT INTO public.pre_registrations (email, role, name, address, area, store_id, approved_at, email_status, agreement_only)
    VALUES (lower(btrim(school.email)), 'store', btrim(school.name), btrim(school.address), school.area,
      p_store, clock_timestamp(), 'skipped', true)
    RETURNING id INTO application_id;
  END IF;
  RETURN jsonb_build_object('ready', true, 'application_id', application_id);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_prepare_school_agreement(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_prepare_school_agreement(uuid,text) TO authenticated;
COMMIT;
