CREATE OR REPLACE FUNCTION public.approve_school_partner_application(
  p_application uuid, p_proposed_store uuid, p_location jsonb, p_classes jsonb
)
RETURNS jsonb LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  application public.pre_registrations%ROWTYPE;
  school public.stores%ROWTYPE;
  reused boolean;
BEGIN
  IF auth.uid() IS NULL OR NOT coalesce(public.is_admin(), false) THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501'; END IF;
  SELECT * INTO application FROM public.pre_registrations WHERE id = p_application FOR UPDATE;
  IF NOT FOUND OR application.role IS DISTINCT FROM 'store' OR application.rejected_at IS NOT NULL THEN
    RAISE EXCEPTION 'School application is missing or unavailable';
  END IF;
  IF application.approved_at IS NOT NULL AND application.store_id IS NOT NULL THEN
    RETURN jsonb_build_object('location_known', true);
  END IF;
  -- Read protected contact details through the existing admin-only lookup.
  SELECT s.* INTO school FROM public.admin_list_stores() s
    WHERE s.name = btrim(application.name) AND lower(btrim(s.email)) = lower(btrim(application.email))
      AND s.address = btrim(application.address) AND s.area = coalesce(application.area, '')
    ORDER BY s.created_at ASC, s.id ASC LIMIT 1;
  reused := FOUND;
  IF reused THEN
    PERFORM 1 FROM public.stores WHERE id = school.id FOR UPDATE;
  END IF;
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
    ) RETURNING id, geocoded_at INTO school.id, school.geocoded_at;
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
REVOKE ALL ON FUNCTION public.approve_school_partner_application(uuid,uuid,jsonb,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_school_partner_application(uuid,uuid,jsonb,jsonb) TO authenticated;
NOTIFY pgrst, 'reload schema';
