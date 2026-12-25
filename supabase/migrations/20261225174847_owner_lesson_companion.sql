CREATE FUNCTION public.owner_update_class_details(
  p_class_id uuid, p_weekly_schedule text, p_capacity integer,
  p_price_eur numeric, p_schedule_cost text, p_description text,
  p_age_min integer, p_age_max integer, p_with_companion boolean
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  previous public.classes%ROWTYPE;
  saved jsonb;
  age_text text;
BEGIN
  IF auth.uid() IS NULL OR p_with_companion IS NULL THEN
    RAISE EXCEPTION 'Invalid class update' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO previous
    FROM public.classes
    WHERE id = p_class_id AND public.is_store_owner(store_id)
    FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Class not found or access denied' USING ERRCODE = '42501';
  END IF;

  saved := public.owner_update_class_details(p_class_id, p_weekly_schedule, p_capacity,
    p_price_eur, p_schedule_cost, p_description, p_age_min, p_age_max);

  IF previous.age_min = p_age_min AND previous.age_max IS NOT DISTINCT FROM p_age_max THEN
    age_text := nullif(pg_catalog.btrim(pg_catalog.regexp_replace(
      coalesce(previous.schedule_ages, ''),
      '(?:^|[[:space:]]*[*·][[:space:]]*|[[:space:]]+)\(?(?:με συνοδ[όο]|with companion|accompanied by an adult)\)?[[:space:]]*$',
      '', 'i')), '');
  END IF;

  age_text := coalesce(age_text, p_age_min::text || CASE
    WHEN p_age_max IS NULL THEN '+' ELSE '–' || p_age_max::text END);
  IF p_with_companion THEN age_text := age_text || ' · με συνοδό'; END IF;

  UPDATE public.classes SET schedule_ages = age_text WHERE id = p_class_id;
  RETURN saved || pg_catalog.jsonb_build_object('schedule_ages', age_text);
END;
$$;

REVOKE ALL ON FUNCTION public.owner_update_class_details(uuid,text,integer,numeric,text,text,integer,integer,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_update_class_details(uuid,text,integer,numeric,text,text,integer,integer,boolean) TO authenticated;
NOTIFY pgrst, 'reload schema';
