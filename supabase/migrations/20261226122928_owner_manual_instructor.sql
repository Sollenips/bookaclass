CREATE FUNCTION public.owner_edit_class_with_instructor(
  p_class_id uuid, p_weekly_schedule text, p_capacity integer,
  p_price_eur numeric, p_schedule_cost text, p_description text,
  p_age_min integer, p_age_max integer, p_with_companion boolean,
  p_title text, p_category text, p_teacher_id uuid, p_instructor text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE saved jsonb; target_store uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  IF p_instructor IS NOT NULL AND (btrim(p_instructor) = '' OR length(btrim(p_instructor)) > 160 OR p_teacher_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Invalid instructor' USING ERRCODE = '22023';
  END IF;
  saved := public.owner_edit_class(p_class_id, p_weekly_schedule, p_capacity, p_price_eur,
    p_schedule_cost, p_description, p_age_min, p_age_max, p_with_companion, p_title, p_category, p_teacher_id);
  IF p_instructor IS NOT NULL THEN
    UPDATE public.classes SET instructor = btrim(p_instructor), teacher_id = NULL
      WHERE id = p_class_id AND public.is_store_owner(store_id) RETURNING store_id INTO target_store;
    IF NOT FOUND THEN RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501'; END IF;
    saved := saved || jsonb_build_object('instructor', btrim(p_instructor));
  ELSIF p_teacher_id IS NULL THEN
    saved := saved || public.owner_assign_class_teacher(p_class_id, NULL);
  END IF;
  RETURN saved;
END;
$$;
REVOKE ALL ON FUNCTION public.owner_edit_class_with_instructor(uuid,text,integer,numeric,text,text,integer,integer,boolean,text,text,uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_edit_class_with_instructor(uuid,text,integer,numeric,text,text,integer,integer,boolean,text,text,uuid,text) TO authenticated;
NOTIFY pgrst, 'reload schema';
