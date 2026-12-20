CREATE FUNCTION public.admin_sync_school_lessons(p_store_ids uuid[], p_lessons jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  lesson jsonb;
  changed integer := 0;
  affected integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;
  IF p_store_ids IS NULL OR cardinality(p_store_ids) = 0 OR p_lessons IS NULL
     OR jsonb_typeof(p_lessons) <> 'array' OR jsonb_array_length(p_lessons) > 500 THEN
    RAISE EXCEPTION 'Invalid schedule' USING ERRCODE = '22023';
  END IF;
  FOR lesson IN SELECT value FROM jsonb_array_elements(p_lessons) LOOP
    IF coalesce(btrim(lesson->>'weekly_schedule'), '') = ''
       OR length(lesson->>'weekly_schedule') > 500
       OR (lesson->>'capacity')::integer < 0
       OR (lesson->>'age_min')::integer NOT BETWEEN 0 AND 120
       OR ((lesson->>'age_max') IS NOT NULL AND
           (lesson->>'age_max')::integer NOT BETWEEN (lesson->>'age_min')::integer AND 120)
       OR (lesson->>'price_eur')::numeric NOT BETWEEN 0 AND 99999999.99
       OR (lesson->>'duration_minutes')::integer NOT BETWEEN 1 AND 1440
       OR lesson->>'capacity' IS NULL OR lesson->>'age_min' IS NULL
       OR lesson->>'price_eur' IS NULL OR lesson->>'duration_minutes' IS NULL THEN
      RAISE EXCEPTION 'Invalid lesson details' USING ERRCODE = '22023';
    END IF;
    UPDATE public.classes SET
      weekly_schedule = lesson->>'weekly_schedule',
      capacity = (lesson->>'capacity')::integer,
      age_min = (lesson->>'age_min')::integer,
      age_max = (lesson->>'age_max')::integer,
      price_eur = (lesson->>'price_eur')::numeric,
      duration_minutes = (lesson->>'duration_minutes')::integer,
      schedule_key = lesson->>'schedule_key',
      schedule_ages = lesson->>'schedule_ages',
      schedule_cost = lesson->>'schedule_cost',
      schedule_availability = lesson->>'schedule_availability'
    WHERE id = (lesson->>'id')::uuid AND store_id = ANY(p_store_ids) AND published_at IS NOT NULL;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> 1 THEN RAISE EXCEPTION 'Published lesson not found'; END IF;
    changed := changed + 1;
  END LOOP;
  RETURN changed;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_sync_school_lessons(uuid[], jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_sync_school_lessons(uuid[], jsonb) TO authenticated;
