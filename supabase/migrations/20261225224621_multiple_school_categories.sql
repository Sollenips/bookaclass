BEGIN;

ALTER TABLE public.stores ADD COLUMN IF NOT EXISTS categories text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.pre_registrations ADD COLUMN IF NOT EXISTS categories text[] NOT NULL DEFAULT '{}';
UPDATE public.stores SET categories = ARRAY[category] WHERE category IS NOT NULL AND category <> '' AND cardinality(categories) = 0;
UPDATE public.pre_registrations SET categories = ARRAY[category] WHERE category IS NOT NULL AND category <> '' AND cardinality(categories) = 0;
GRANT SELECT (categories) ON public.stores TO anon, authenticated;
GRANT SELECT (categories) ON public.pre_registrations TO authenticated;

CREATE OR REPLACE FUNCTION public.normalize_school_categories()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  item text;
  clean text[] := '{}';
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.category IS DISTINCT FROM OLD.category AND NEW.categories IS NOT DISTINCT FROM OLD.categories THEN
      NEW.categories := ARRAY[NEW.category] || coalesce(OLD.categories[2:cardinality(OLD.categories)], '{}'::text[]);
    END IF;
  END IF;
  IF coalesce(cardinality(NEW.categories), 0) = 0 AND nullif(btrim(NEW.category), '') IS NOT NULL THEN
    NEW.categories := ARRAY[NEW.category];
  END IF;
  FOREACH item IN ARRAY coalesce(NEW.categories, '{}'::text[]) LOOP
    item := btrim(item);
    IF item = 'Clay' THEN item := 'Ceramics'; END IF;
    IF item = 'Messy Play' THEN item := 'Sensory Play'; END IF;
    IF item IS NOT NULL AND item <> '' AND NOT (item = ANY(clean)) THEN
      IF length(item) > 100 THEN RAISE EXCEPTION 'Invalid school category' USING ERRCODE = '22023'; END IF;
      clean := array_append(clean, item);
    END IF;
  END LOOP;
  IF cardinality(clean) > 3 THEN RAISE EXCEPTION 'At most three school categories are allowed' USING ERRCODE = '22023'; END IF;
  NEW.categories := clean;
  IF cardinality(clean) > 0 THEN NEW.category := clean[1]; END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER normalize_school_categories BEFORE INSERT OR UPDATE OF category, categories ON public.stores
FOR EACH ROW EXECUTE FUNCTION public.normalize_school_categories();
CREATE TRIGGER normalize_school_categories BEFORE INSERT OR UPDATE OF category, categories ON public.pre_registrations
FOR EACH ROW EXECUTE FUNCTION public.normalize_school_categories();

CREATE OR REPLACE FUNCTION public.restrict_school_owner_profile_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  profile_fields constant text[] := ARRAY[
    'name', 'description', 'category', 'categories', 'area', 'address', 'image_url', 'photo_url_1',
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
    'name', 'description', 'category', 'categories', 'area', 'address', 'image_url', 'photo_url_1',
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
AFTER UPDATE OF name, description, category, categories, area, address, image_url, photo_url_1,
  photo_url_2, photo_url_3, photo_url_4, school_manager, offers_free_trial,
  disability_access, accessibility_info, rate_info, weekly_schedule, latitude, longitude, geocoded_at
ON public.stores FOR EACH ROW EXECUTE FUNCTION public.audit_school_owner_profile_update();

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
      id, name, description, category, categories, area, address, phone, email, image_url,
      photo_url_1, photo_url_2, photo_url_3, photo_url_4, school_manager,
      disability_access, accessibility_info, rate_info, weekly_schedule, latitude,
      longitude, geocoded_at
    ) VALUES (
      p_proposed_store, btrim(application.name), btrim(coalesce(application.description, '')),
      coalesce(nullif(application.category, ''), p_location->>'fallback_category'), application.categories, coalesce(application.area, ''),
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

CREATE OR REPLACE FUNCTION public.owner_submit_school_branch(p_parent uuid, p_details jsonb, p_lessons jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  branch_id uuid;
  lesson jsonb;
  key_parts jsonb;
  photo text;
  photo_path text;
  category_name text;
BEGIN
  IF auth.uid() IS NULL OR NOT coalesce(public.is_store_owner(p_parent), false) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;
  IF p_details IS NULL OR jsonb_typeof(p_details) <> 'object'
     OR p_lessons IS NULL OR jsonb_typeof(p_lessons) <> 'array'
     OR jsonb_array_length(p_lessons) > 500
     OR coalesce(char_length(btrim(p_details->>'name')), 0) NOT BETWEEN 2 AND 200
     OR coalesce(char_length(btrim(p_details->>'category')), 0) NOT BETWEEN 1 AND 100
     OR coalesce(char_length(btrim(p_details->>'phone')), 0) NOT BETWEEN 5 AND 40
     OR coalesce(char_length(btrim(p_details->>'email')), 0) NOT BETWEEN 5 AND 254
     OR (p_details->>'email') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     OR coalesce(char_length(btrim(p_details->>'school_manager')), 0) NOT BETWEEN 2 AND 160
     OR length(coalesce(p_details->>'description', '')) > 20000
     OR length(coalesce(p_details->>'weekly_schedule', '')) > 250000 THEN
    RAISE EXCEPTION 'Invalid branch details' USING ERRCODE = '22023';
  END IF;
  FOREACH photo IN ARRAY ARRAY[p_details->>'image_url', p_details->>'photo_url_1',
    p_details->>'photo_url_2', p_details->>'photo_url_3', p_details->>'photo_url_4'] LOOP
    IF photo IS NOT NULL AND photo <> '' THEN
      photo_path := substring(photo FROM '/storage/v1/object/public/studio-images/([0-9a-fA-F-]{36}\.(?:jpg|png|webp))$');
      IF photo !~ '^https://[a-z0-9]+\.supabase\.co/storage/' OR photo_path IS NULL
         OR NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'studio-images' AND o.name = photo_path) THEN
        RAISE EXCEPTION 'Invalid photo' USING ERRCODE = '22023';
      END IF;
    END IF;
  END LOOP;

  branch_id := public.owner_request_school_branch(p_parent, p_details->>'area', p_details->>'address',
    (p_details->>'latitude')::double precision, (p_details->>'longitude')::double precision);
  UPDATE public.stores SET
    name = btrim(p_details->>'name'), description = coalesce(p_details->>'description', ''),
    category = btrim(p_details->>'category'), categories = coalesce(ARRAY(SELECT jsonb_array_elements_text(p_details->'categories')), ARRAY[btrim(p_details->>'category')]), phone = btrim(p_details->>'phone'),
    email = lower(btrim(p_details->>'email')), school_manager = btrim(p_details->>'school_manager'),
    image_url = nullif(p_details->>'image_url', ''), photo_url_1 = nullif(p_details->>'photo_url_1', ''),
    photo_url_2 = nullif(p_details->>'photo_url_2', ''), photo_url_3 = nullif(p_details->>'photo_url_3', ''),
    photo_url_4 = nullif(p_details->>'photo_url_4', ''),
    offers_free_trial = coalesce((p_details->>'offers_free_trial')::boolean, false),
    disability_access = coalesce((p_details->>'disability_access')::boolean, false),
    accessibility_info = nullif(left(p_details->>'accessibility_info', 2000), ''),
    rate_info = nullif(left(p_details->>'rate_info', 5000), ''),
    weekly_schedule = p_details->>'weekly_schedule'
    WHERE id = branch_id;

  FOR lesson IN SELECT value FROM jsonb_array_elements(p_lessons) LOOP
    IF coalesce(btrim(lesson->>'title'), '') = '' OR length(lesson->>'title') > 200
       OR coalesce(btrim(lesson->>'weekly_schedule'), '') = '' OR length(lesson->>'weekly_schedule') > 500
       OR lesson->>'capacity' IS NULL OR (lesson->>'capacity')::integer < 0
       OR lesson->>'age_min' IS NULL OR (lesson->>'age_min')::integer NOT BETWEEN 0 AND 120
       OR ((lesson->>'age_max') IS NOT NULL AND
           (lesson->>'age_max')::integer NOT BETWEEN (lesson->>'age_min')::integer AND 120)
       OR lesson->>'price_eur' IS NULL OR (lesson->>'price_eur')::numeric NOT BETWEEN 0 AND 99999999.99
       OR lesson->>'duration_minutes' IS NULL OR (lesson->>'duration_minutes')::integer NOT BETWEEN 1 AND 1440 THEN
      RAISE EXCEPTION 'Invalid lesson details' USING ERRCODE = '22023';
    END IF;
    key_parts := (lesson->>'schedule_key')::jsonb;
    IF key_parts IS NULL OR jsonb_typeof(key_parts) <> 'array' OR jsonb_array_length(key_parts) NOT BETWEEN 3 AND 4
       OR key_parts->>0 IS DISTINCT FROM p_parent::text THEN
      RAISE EXCEPTION 'Invalid lesson key' USING ERRCODE = '22023';
    END IF;
    category_name := coalesce(nullif(lesson->>'category', ''), p_details->>'category');
    INSERT INTO public.classes (
      store_id, title, description, category, instructor, weekly_schedule, capacity, age_min, age_max,
      price_eur, duration_minutes, schedule_key, schedule_ages, schedule_cost, schedule_availability, published_at
    ) VALUES (
      branch_id, lesson->>'title', lesson->>'title', category_name, p_details->>'name',
      lesson->>'weekly_schedule', (lesson->>'capacity')::integer, (lesson->>'age_min')::integer,
      (lesson->>'age_max')::integer, (lesson->>'price_eur')::numeric, (lesson->>'duration_minutes')::integer,
      regexp_replace(lesson->>'schedule_key', p_parent::text, branch_id::text), lesson->>'schedule_ages', lesson->>'schedule_cost', lesson->>'schedule_availability', NULL
    );
  END LOOP;
  RETURN branch_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.normalize_school_categories() FROM PUBLIC, anon, authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
