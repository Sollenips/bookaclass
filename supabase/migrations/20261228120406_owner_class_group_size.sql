ALTER TABLE public.classes ADD COLUMN group_max_size integer
  CHECK (group_max_size IS NULL OR group_max_size > 0);
COMMENT ON COLUMN public.classes.group_max_size IS 'Optional maximum total group size, independent of remaining bookable capacity.';

CREATE FUNCTION public.owner_save_class_with_group(
  p_class_id uuid, p_weekly_schedule text, p_capacity integer,
  p_price_eur numeric, p_schedule_cost text, p_description text,
  p_age_min integer, p_age_max integer, p_with_companion boolean,
  p_title text, p_category text, p_teacher_id uuid, p_instructor text, p_image_url text,
  p_edit_details boolean, p_group_max_size integer
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE saved jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.classes c WHERE c.id = p_class_id AND c.archived_at IS NULL
      AND public.is_store_owner(c.store_id)
  ) THEN RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501'; END IF;
  IF p_edit_details AND p_group_max_size IS NOT NULL AND p_group_max_size < 1 THEN
    RAISE EXCEPTION 'Group size must be a positive integer' USING ERRCODE = '22023';
  END IF;
  saved := public.owner_save_class_synced(p_class_id, p_weekly_schedule, p_capacity,
    p_price_eur, p_schedule_cost, p_description, p_age_min, p_age_max, p_with_companion,
    p_title, p_category, p_teacher_id, p_instructor, p_image_url, p_edit_details);
  IF p_edit_details THEN
    UPDATE public.classes SET group_max_size = p_group_max_size
      WHERE id = p_class_id AND public.is_store_owner(store_id);
    IF NOT FOUND THEN RAISE EXCEPTION 'Class not updated' USING ERRCODE = '42501'; END IF;
  END IF;
  RETURN saved || jsonb_build_object('group_max_size',
    (SELECT group_max_size FROM public.classes WHERE id = p_class_id));
END;
$$;
REVOKE ALL ON FUNCTION public.owner_save_class_with_group(uuid,text,integer,numeric,text,text,integer,integer,boolean,text,text,uuid,text,text,boolean,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_save_class_with_group(uuid,text,integer,numeric,text,text,integer,integer,boolean,text,text,uuid,text,text,boolean,integer) TO authenticated;
NOTIFY pgrst, 'reload schema';
