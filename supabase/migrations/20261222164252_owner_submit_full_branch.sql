BEGIN;

-- Some installations predate the two additional photo slots.
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS photo_url_3 text,
  ADD COLUMN IF NOT EXISTS photo_url_4 text;
GRANT SELECT (photo_url_3, photo_url_4) ON public.stores TO anon, authenticated;

CREATE FUNCTION public.owner_submit_school_branch(p_parent uuid, p_details jsonb, p_lessons jsonb)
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
    category = btrim(p_details->>'category'), phone = btrim(p_details->>'phone'),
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
    IF key_parts IS NULL OR jsonb_typeof(key_parts) <> 'array' OR jsonb_array_length(key_parts) NOT BETWEEN 3 AND 4 THEN
      RAISE EXCEPTION 'Invalid lesson key' USING ERRCODE = '22023';
    END IF;
    key_parts := jsonb_set(key_parts, '{0}', to_jsonb(branch_id::text));
    category_name := coalesce(nullif(lesson->>'category', ''), p_details->>'category');
    INSERT INTO public.classes (
      store_id, title, description, category, instructor, weekly_schedule, capacity, age_min, age_max,
      price_eur, duration_minutes, schedule_key, schedule_ages, schedule_cost, schedule_availability, published_at
    ) VALUES (
      branch_id, lesson->>'title', lesson->>'title', category_name, p_details->>'name',
      lesson->>'weekly_schedule', (lesson->>'capacity')::integer, (lesson->>'age_min')::integer,
      (lesson->>'age_max')::integer, (lesson->>'price_eur')::numeric, (lesson->>'duration_minutes')::integer,
      key_parts::text, lesson->>'schedule_ages', lesson->>'schedule_cost', lesson->>'schedule_availability', NULL
    );
  END LOOP;
  RETURN branch_id;
END;
$$;
REVOKE ALL ON FUNCTION public.owner_submit_school_branch(uuid, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.owner_submit_school_branch(uuid, jsonb, jsonb) TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
