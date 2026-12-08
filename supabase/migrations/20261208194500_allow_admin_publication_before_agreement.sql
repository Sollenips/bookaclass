BEGIN;

CREATE OR REPLACE FUNCTION public.require_school_agreement_for_publication()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.published_at IS NULL OR public.is_admin() THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM public.school_agreement_legacy_stores WHERE store_id = NEW.id) THEN RETURN NEW; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.school_agreement_publications p
    JOIN public.school_agreement_acceptances a ON a.application_id = p.application_id
    WHERE p.store_id = NEW.id
      AND a.email = lower(btrim(NEW.email)) AND a.school_name = btrim(NEW.name) AND a.address = btrim(NEW.address)
  ) THEN
    RAISE EXCEPTION 'An accepted partner agreement is required to publish this school' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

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
  UPDATE public.stores SET published_at = coalesce(published_at, clock_timestamp())
    WHERE id = target_school AND EXISTS (
      SELECT 1 FROM public.pre_registrations r WHERE r.id = target_application
      AND lower(btrim(r.email)) = lower(btrim(stores.email)) AND btrim(r.name) = btrim(stores.name)
      AND btrim(r.address) = btrim(stores.address)
    );
  IF NOT FOUND THEN RAISE EXCEPTION 'School does not match the application'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_school_partner_application(
  p_application uuid, p_proposed_store uuid, p_location jsonb, p_classes jsonb
)
RETURNS jsonb LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  application public.pre_registrations%ROWTYPE;
  school public.stores%ROWTYPE;
  reused boolean;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501'; END IF;
  SELECT * INTO application FROM public.pre_registrations WHERE id = p_application FOR UPDATE;
  IF NOT FOUND OR application.role IS DISTINCT FROM 'store' OR application.rejected_at IS NOT NULL THEN
    RAISE EXCEPTION 'School application is missing or unavailable';
  END IF;
  IF application.approved_at IS NOT NULL AND application.store_id IS NOT NULL THEN
    RETURN jsonb_build_object('location_known', true);
  END IF;
  SELECT * INTO school FROM public.stores s
    WHERE s.name = btrim(application.name) AND lower(btrim(s.email)) = lower(btrim(application.email))
      AND s.address = btrim(application.address) AND s.area = coalesce(application.area, '')
    ORDER BY s.created_at ASC, s.id ASC LIMIT 1 FOR UPDATE;
  reused := FOUND;
  IF NOT reused THEN
    INSERT INTO public.stores (
      id, name, description, category, area, address, phone, email, image_url, photo_url_1, photo_url_2,
      school_manager, disability_access, accessibility_info, rate_info, weekly_schedule, latitude, longitude, geocoded_at
    ) VALUES (
      p_proposed_store, btrim(application.name), btrim(coalesce(application.description, '')),
      coalesce(nullif(application.category, ''), p_location->>'fallback_category'), coalesce(application.area, ''),
      btrim(application.address), coalesce(application.phone, ''), application.email,
      p_location->>'image_url', p_location->>'photo_url_1', p_location->>'photo_url_2',
      application.school_manager, coalesce(application.disability_access, false), application.accessibility_info,
      application.rate_info, application.weekly_schedule, (p_location->>'latitude')::double precision,
      (p_location->>'longitude')::double precision,
      CASE WHEN p_location->>'latitude' IS NOT NULL AND p_location->>'longitude' IS NOT NULL THEN clock_timestamp() END
    ) RETURNING * INTO school;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.classes c WHERE c.store_id = school.id) THEN
    INSERT INTO public.classes (
      store_id, schedule_key, schedule_ages, schedule_cost, schedule_availability, title, description,
      category, instructor, age_min, age_max, price_eur, duration_minutes, capacity, weekly_schedule, image_url
    )
    SELECT school.id, replace(c.schedule_key, p_proposed_store::text, school.id::text), c.schedule_ages,
      c.schedule_cost, c.schedule_availability, c.title, c.description, c.category, c.instructor,
      c.age_min, c.age_max, c.price_eur, c.duration_minutes, c.capacity, c.weekly_schedule, c.image_url
    FROM jsonb_populate_recordset(NULL::public.classes, p_classes) c;
  END IF;
  PERFORM public.publish_school_application(p_application, school.id);
  RETURN jsonb_build_object('location_known', reused OR school.geocoded_at IS NOT NULL);
END;
$$;

CREATE OR REPLACE FUNCTION public.issue_school_agreement(p_application uuid, p_admin uuid, p_email text, p_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  application public.pre_registrations%ROWTYPE;
  agreement public.school_agreement_versions%ROWTYPE;
  invitation public.school_agreement_invitations%ROWTYPE;
BEGIN
  SELECT * INTO application FROM public.pre_registrations WHERE id = p_application FOR UPDATE;
  IF NOT FOUND OR application.role IS DISTINCT FROM 'store' OR application.rejected_at IS NOT NULL
    OR lower(btrim(application.email)) IS DISTINCT FROM p_email
    OR nullif(btrim(application.name), '') IS NULL OR nullif(btrim(application.address), '') IS NULL
    OR EXISTS (SELECT 1 FROM public.school_agreement_acceptances WHERE application_id = p_application) THEN
    RETURN jsonb_build_object('error', 'unavailable');
  END IF;
  SELECT * INTO agreement FROM public.school_agreement_versions
    WHERE approved_at <= clock_timestamp() ORDER BY approved_at DESC, version DESC LIMIT 1;
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'draft'); END IF;
  IF EXISTS (
    SELECT 1 FROM public.school_agreement_invitations
    WHERE application_id = p_application AND revoked_at IS NULL AND delivery = 'sending'
      AND issued_at > clock_timestamp() - interval '1 minute'
  ) THEN RETURN jsonb_build_object('error', 'sending'); END IF;
  UPDATE public.school_agreement_invitations SET revoked_at = clock_timestamp()
    WHERE application_id = p_application AND revoked_at IS NULL;
  INSERT INTO public.school_agreement_invitations
    (application_id, version, token_hash, email, school_name, address, issued_by)
    VALUES (p_application, agreement.version, p_hash, p_email, btrim(application.name), btrim(application.address), p_admin)
    RETURNING * INTO invitation;
  RETURN jsonb_build_object('id', invitation.id, 'expires_at', invitation.expires_at);
END;
$$;

CREATE OR REPLACE FUNCTION public.redeem_school_agreement(p_hash text, p_accept jsonb, p_agent text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  invitation public.school_agreement_invitations%ROWTYPE;
  application public.pre_registrations%ROWTYPE;
  agreement public.school_agreement_versions%ROWTYPE;
  acceptance public.school_agreement_acceptances%ROWTYPE;
BEGIN
  SELECT * INTO invitation FROM public.school_agreement_invitations WHERE token_hash = p_hash;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT * INTO application FROM public.pre_registrations WHERE id = invitation.application_id FOR UPDATE;
  SELECT * INTO invitation FROM public.school_agreement_invitations WHERE token_hash = p_hash;
  IF invitation.revoked_at IS NOT NULL OR invitation.expires_at <= clock_timestamp()
    OR application.role IS DISTINCT FROM 'store' OR application.rejected_at IS NOT NULL
    OR lower(btrim(application.email)) IS DISTINCT FROM invitation.email
    OR btrim(application.name) IS DISTINCT FROM invitation.school_name
    OR btrim(application.address) IS DISTINCT FROM invitation.address
    OR EXISTS (SELECT 1 FROM public.school_agreement_acceptances WHERE application_id = application.id) THEN
    RETURN NULL;
  END IF;
  SELECT * INTO STRICT agreement FROM public.school_agreement_versions WHERE version = invitation.version;
  IF p_accept IS NULL THEN
    RETURN jsonb_build_object('version', agreement.version, 'agreement_text', agreement.agreement_text,
      'privacy_text', agreement.privacy_text, 'school_name', invitation.school_name, 'address', invitation.address,
      'email', invitation.email, 'expires_at', invitation.expires_at);
  END IF;
  IF NOT (p_accept @> '{"terms":true,"privacy":true,"authorized":true}'::jsonb)
    OR coalesce(char_length(btrim(p_accept->>'name')), 0) NOT BETWEEN 2 AND 160
    OR coalesce(char_length(btrim(p_accept->>'role')), 0) NOT BETWEEN 2 AND 120 THEN
    RETURN jsonb_build_object('error', 'invalid');
  END IF;
  INSERT INTO public.school_agreement_acceptances (
    application_id, invitation_id, version, agreement_text, privacy_text, commission_percent, school_name, address,
    email, representative, representative_role, terms_accepted, privacy_acknowledged, authorized_representative, user_agent
  ) VALUES (
    application.id, invitation.id, agreement.version, agreement.agreement_text, agreement.privacy_text,
    agreement.commission_percent, invitation.school_name, invitation.address, invitation.email,
    btrim(p_accept->>'name'), btrim(p_accept->>'role'), true, true, true, left(coalesce(p_agent, ''), 500)
  ) RETURNING * INTO acceptance;
  RETURN to_jsonb(acceptance);
END;
$$;

COMMIT;
