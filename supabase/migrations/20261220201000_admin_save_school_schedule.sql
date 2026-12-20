CREATE FUNCTION public.admin_save_school_schedule(p_store_ids uuid[], p_weekly_schedule text, p_lessons jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE affected integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;
  IF p_store_ids IS NULL OR cardinality(p_store_ids) = 0 THEN
    RAISE EXCEPTION 'Invalid school' USING ERRCODE = '22023';
  END IF;
  UPDATE public.stores SET weekly_schedule = p_weekly_schedule WHERE id = ANY(p_store_ids);
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> cardinality(p_store_ids) THEN RAISE EXCEPTION 'School not found'; END IF;
  RETURN public.admin_sync_school_lessons(p_store_ids, p_lessons);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_save_school_schedule(uuid[], text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_save_school_schedule(uuid[], text, jsonb) TO authenticated;
