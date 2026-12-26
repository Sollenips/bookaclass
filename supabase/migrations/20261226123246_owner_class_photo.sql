CREATE FUNCTION public.owner_edit_class_with_photo(
  p_class_id uuid, p_weekly_schedule text, p_capacity integer,
  p_price_eur numeric, p_schedule_cost text, p_description text,
  p_age_min integer, p_age_max integer, p_with_companion boolean,
  p_title text, p_category text, p_teacher_id uuid, p_instructor text, p_image_url text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE saved jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  IF p_image_url IS DISTINCT FROM (SELECT image_url FROM public.classes WHERE id = p_class_id AND public.is_store_owner(store_id))
    AND p_image_url IS NOT NULL AND p_image_url !~ '^https://[^/]+/storage/v1/object/public/(studio-images/[0-9a-fA-F-]{36}\.(jpg|png|webp)|school-photos/[0-9a-fA-F-]{36}/(image_url|photo_url_[1-4])\.(jpe?g|png|webp))$' THEN
    RAISE EXCEPTION 'Invalid photo URL' USING ERRCODE = '22023';
  END IF;
  saved := public.owner_edit_class_with_instructor(p_class_id, p_weekly_schedule, p_capacity,
    p_price_eur, p_schedule_cost, p_description, p_age_min, p_age_max, p_with_companion,
    p_title, p_category, p_teacher_id, p_instructor);
  UPDATE public.classes SET image_url = p_image_url
    WHERE id = p_class_id AND public.is_store_owner(store_id);
  IF NOT FOUND THEN RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501'; END IF;
  RETURN saved || jsonb_build_object('image_url', p_image_url);
END;
$$;
REVOKE ALL ON FUNCTION public.owner_edit_class_with_photo(uuid,text,integer,numeric,text,text,integer,integer,boolean,text,text,uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_edit_class_with_photo(uuid,text,integer,numeric,text,text,integer,integer,boolean,text,text,uuid,text,text) TO authenticated;
NOTIFY pgrst, 'reload schema';
