BEGIN;

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS photo_url_3 text,
  ADD COLUMN IF NOT EXISTS photo_url_4 text;

ALTER TABLE public.pre_registrations
  ADD COLUMN IF NOT EXISTS photo_url_3 text,
  ADD COLUMN IF NOT EXISTS photo_url_4 text;

GRANT SELECT (photo_url_3, photo_url_4) ON TABLE public.stores TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.restrict_school_owner_profile_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  profile_fields constant text[] := ARRAY[
    'name', 'description', 'category', 'area', 'address', 'image_url', 'photo_url_1',
    'photo_url_2', 'photo_url_3', 'photo_url_4', 'school_manager', 'offers_free_trial',
    'disability_access', 'accessibility_info', 'rate_info', 'weekly_schedule',
    'latitude', 'longitude', 'geocoded_at'
  ];
BEGIN
  IF current_user = 'authenticated' AND NOT coalesce(public.is_admin(), false)
    AND (to_jsonb(NEW) - profile_fields) IS DISTINCT FROM (to_jsonb(OLD) - profile_fields)
  THEN
    RAISE EXCEPTION 'Only administrators can change protected school fields' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.audit_school_owner_profile_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  profile_fields constant text[] := ARRAY[
    'name', 'description', 'category', 'area', 'address', 'image_url', 'photo_url_1',
    'photo_url_2', 'photo_url_3', 'photo_url_4', 'school_manager', 'offers_free_trial',
    'disability_access', 'accessibility_info', 'rate_info', 'weekly_schedule',
    'latitude', 'longitude', 'geocoded_at'
  ];
  field_name text;
  old_json jsonb;
  new_json jsonb;
BEGIN
  IF auth.uid() IS NULL OR public.is_admin() OR NOT public.is_store_owner(NEW.id) THEN
    RETURN NEW;
  END IF;

  FOREACH field_name IN ARRAY profile_fields LOOP
    old_json := to_jsonb(OLD) -> field_name;
    new_json := to_jsonb(NEW) -> field_name;
    IF old_json IS DISTINCT FROM new_json THEN
      INSERT INTO public.school_owner_activity (store_id, actor_user_id, field_name, old_value, new_value)
      VALUES (
        NEW.id,
        auth.uid(),
        field_name,
        CASE WHEN old_json = 'null'::jsonb THEN NULL ELSE old_json #>> '{}' END,
        CASE WHEN new_json = 'null'::jsonb THEN NULL ELSE new_json #>> '{}' END
      );
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_school_owner_profile_update ON public.stores;
CREATE TRIGGER audit_school_owner_profile_update
AFTER UPDATE OF name, description, category, area, address, image_url, photo_url_1,
  photo_url_2, photo_url_3, photo_url_4, school_manager, offers_free_trial,
  disability_access, accessibility_info, rate_info, weekly_schedule, latitude,
  longitude, geocoded_at
ON public.stores
FOR EACH ROW EXECUTE FUNCTION public.audit_school_owner_profile_update();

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
      id, name, description, category, area, address, phone, email, image_url,
      photo_url_1, photo_url_2, photo_url_3, photo_url_4, school_manager,
      disability_access, accessibility_info, rate_info, weekly_schedule, latitude,
      longitude, geocoded_at
    ) VALUES (
      p_proposed_store, btrim(application.name), btrim(coalesce(application.description, '')),
      coalesce(nullif(application.category, ''), p_location->>'fallback_category'), coalesce(application.area, ''),
      btrim(application.address), coalesce(application.phone, ''), application.email,
      p_location->>'image_url', p_location->>'photo_url_1', p_location->>'photo_url_2',
      p_location->>'photo_url_3', p_location->>'photo_url_4', application.school_manager,
      coalesce(application.disability_access, false), application.accessibility_info,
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

NOTIFY pgrst, 'reload schema';

COMMIT;
