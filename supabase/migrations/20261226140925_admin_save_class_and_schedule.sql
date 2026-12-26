CREATE OR REPLACE FUNCTION public.admin_save_class_and_schedule(
  p_class_id uuid, p_expected_schedule text, p_schedule text, p_lesson jsonb
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  target public.classes%ROWTYPE;
  current_schedule text;
  updated integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO target FROM public.classes WHERE id = p_class_id AND archived_at IS NULL FOR UPDATE;
  IF NOT FOUND OR target.published_at IS NULL THEN RAISE EXCEPTION 'Published class not found'; END IF;
  SELECT weekly_schedule INTO current_schedule FROM public.stores WHERE id = target.store_id FOR UPDATE;
  IF NOT FOUND OR current_schedule IS DISTINCT FROM p_expected_schedule THEN
    RAISE EXCEPTION 'School schedule changed. Reload and retry.' USING ERRCODE = '40001';
  END IF;
  IF coalesce(btrim(p_lesson->>'title'), '') = '' OR length(p_lesson->>'title') > 160
     OR coalesce(btrim(p_lesson->>'category'), '') = ''
     OR jsonb_typeof((p_lesson->>'schedule_key')::jsonb) <> 'array'
     OR (p_lesson->>'schedule_key')::jsonb->>0 <> target.store_id::text
     OR (p_lesson->>'schedule_key')::jsonb->>3 <> p_lesson->>'category' THEN
    RAISE EXCEPTION 'Invalid class details' USING ERRCODE = '22023';
  END IF;
  UPDATE public.stores SET weekly_schedule = p_schedule WHERE id = target.store_id;
  updated := public.admin_sync_school_lessons(ARRAY[target.store_id], jsonb_build_array(p_lesson || jsonb_build_object('id', p_class_id)));
  IF updated <> 1 THEN RAISE EXCEPTION 'Class not updated'; END IF;
  UPDATE public.classes SET title = p_lesson->>'title', description = coalesce(p_lesson->>'description', ''),
    instructor = coalesce(p_lesson->>'instructor', ''), image_url = p_lesson->>'image_url',
    category = p_lesson->>'category', category_selected = true
    WHERE id = p_class_id;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_save_class_and_schedule(uuid,text,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_save_class_and_schedule(uuid,text,text,jsonb) TO authenticated;

