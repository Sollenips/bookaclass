CREATE FUNCTION public.owner_edit_class(
  p_class_id uuid, p_weekly_schedule text, p_capacity integer,
  p_price_eur numeric, p_schedule_cost text, p_description text,
  p_age_min integer, p_age_max integer, p_with_companion boolean,
  p_title text, p_category text, p_teacher_id uuid
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  previous public.classes%ROWTYPE;
  school public.stores%ROWTYPE;
  saved jsonb;
  edited public.classes%ROWTYPE;
  key_parts jsonb;
  submitted jsonb;
  schedule jsonb;
  rows_data jsonb;
  updated_schedule text;
  same_title integer;
  ambiguous boolean;
  next_title text := btrim(p_title);
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  IF next_title IS NULL OR next_title = '' OR length(next_title) > 160 THEN
    RAISE EXCEPTION 'Invalid class title' USING ERRCODE = '22023';
  END IF;
  IF p_category IS NOT NULL AND p_category NOT IN (
    'Martial Arts', 'Music', 'Dance', 'Art', 'Yoga', 'Swimming', 'Languages',
    'Secondary Education', 'Tennis', 'Basketball', 'Gym', 'Theater', 'Football',
    'Seminars', 'Workshops', 'Chess', 'Robotics', 'Sports', 'Other',
    'Activities', 'Fine Arts', 'Storytime', 'Role Academy', 'Study',
    'Cooking', 'Sewing', 'Ceramics', 'Sensory Play', 'Cinema', 'Creative Writing',
    'Photography', 'Psychology', 'Arts'
  ) THEN
    RAISE EXCEPTION 'Invalid lesson category' USING ERRCODE = '22023';
  END IF;

  SELECT s.* INTO school FROM public.stores s
  JOIN public.classes c ON c.store_id = s.id
  WHERE c.id = p_class_id AND public.is_store_owner(s.id)
  FOR UPDATE OF s;
  IF NOT FOUND THEN RAISE EXCEPTION 'Class not found or access denied' USING ERRCODE = '42501'; END IF;

  SELECT * INTO previous FROM public.classes
    WHERE id = p_class_id AND store_id = school.id AND archived_at IS NULL
      AND public.is_store_owner(store_id) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Class not found or access denied' USING ERRCODE = '42501'; END IF;

  saved := public.owner_update_class_details(p_class_id, p_weekly_schedule, p_capacity,
    p_price_eur, p_schedule_cost, p_description, p_age_min, p_age_max, p_with_companion);
  IF p_teacher_id IS DISTINCT FROM previous.teacher_id THEN
    saved := saved || public.owner_assign_class_teacher(p_class_id, p_teacher_id);
  END IF;

  IF next_title IS DISTINCT FROM previous.title OR p_category IS NOT NULL THEN
    BEGIN
      key_parts := previous.schedule_key::jsonb;
    EXCEPTION WHEN invalid_text_representation THEN
      key_parts := NULL;
    END;
    IF jsonb_typeof(key_parts) = 'array' AND jsonb_array_length(key_parts) IN (3, 4)
      AND jsonb_typeof(key_parts->2) = 'object' THEN
      submitted := key_parts->2;
      key_parts := jsonb_set(key_parts, '{1}', to_jsonb(lower(normalize(next_title))));
      IF p_category IS NOT NULL THEN
        key_parts := jsonb_set(key_parts, '{3}', to_jsonb(p_category));
      END IF;
    ELSE
      key_parts := NULL;
    END IF;
    submitted := coalesce(submitted, jsonb_build_object(
      'ages', previous.schedule_ages, 'cost', previous.schedule_cost, 'availability', previous.schedule_availability));

    BEGIN
      schedule := school.weekly_schedule::jsonb;
      IF jsonb_typeof(schedule) = 'string' THEN schedule := (schedule #>> '{}')::jsonb; END IF;
    EXCEPTION WHEN invalid_text_representation THEN
      schedule := NULL;
    END;
    rows_data := CASE WHEN jsonb_typeof(schedule) = 'object' THEN schedule->'rows' ELSE schedule END;
    IF jsonb_typeof(rows_data) = 'array' THEN
      SELECT count(*) INTO same_title FROM public.classes c
      WHERE c.store_id = school.id AND c.archived_at IS NULL
        AND lower(normalize(btrim(c.title))) = lower(normalize(btrim(previous.title)));

      WITH school_rows AS (
        SELECT value, ordinality,
          lower(normalize(btrim(coalesce(value->>'lesson', '')))) = lower(normalize(btrim(previous.title))) AS title_matches,
          btrim(coalesce(value->>'ages', '')) = submitted->>'ages'
            AND btrim(coalesce(value->>'cost', '')) = submitted->>'cost'
            AND btrim(coalesce(value->>'availability', '')) = submitted->>'availability'
            AND (coalesce(value->>'category', '') = '' OR value->>'category' = previous.category) AS details_match
        FROM jsonb_array_elements(rows_data) WITH ORDINALITY
      )
      SELECT coalesce(jsonb_agg(
        CASE WHEN title_matches AND (same_title = 1 OR details_match) THEN
          value || jsonb_build_object('lesson', next_title)
            || CASE WHEN p_category IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('category', p_category) END
        ELSE value END ORDER BY ordinality), '[]'::jsonb),
        coalesce(bool_or(title_matches), false) AND same_title > 1 AND (
          NOT coalesce(bool_or(title_matches AND details_match), false)
          OR EXISTS (
            SELECT 1 FROM public.classes c
            WHERE c.store_id = school.id AND c.archived_at IS NULL AND c.id <> previous.id
              AND lower(normalize(btrim(c.title))) = lower(normalize(btrim(previous.title)))
              AND c.schedule_ages IS NOT DISTINCT FROM previous.schedule_ages
              AND c.schedule_cost IS NOT DISTINCT FROM previous.schedule_cost
              AND c.schedule_availability IS NOT DISTINCT FROM previous.schedule_availability
          )
        )
      INTO rows_data, ambiguous FROM school_rows;

      IF ambiguous THEN RAISE EXCEPTION 'Ambiguous class schedule' USING ERRCODE = '22023'; END IF;
      updated_schedule := (CASE WHEN jsonb_typeof(schedule) = 'object'
        THEN jsonb_set(schedule, '{rows}', rows_data) ELSE rows_data END)::text;
      IF updated_schedule IS DISTINCT FROM schedule::text THEN
        UPDATE public.stores SET weekly_schedule = updated_schedule WHERE id = school.id;
      END IF;
    END IF;

    UPDATE public.classes SET title = next_title, category = coalesce(p_category, category),
      category_selected = CASE WHEN p_category IS NULL THEN category_selected ELSE true END,
      schedule_key = coalesce(key_parts::text, schedule_key)
    WHERE id = p_class_id RETURNING * INTO edited;

    IF NOT public.is_admin() THEN
      INSERT INTO public.school_owner_activity(store_id, actor_user_id, field_name, old_value, new_value)
      SELECT school.id, auth.uid(), change.field, change.old_value, change.new_value
      FROM (VALUES ('title', previous.title, next_title),
                   ('category', previous.category, coalesce(p_category, previous.category)))
        AS change(field, old_value, new_value)
      WHERE change.old_value IS DISTINCT FROM change.new_value;
    END IF;
  END IF;

  RETURN saved || jsonb_build_object(
    'title', coalesce(edited.title, previous.title), 'category', coalesce(edited.category, previous.category),
    'category_selected', coalesce(edited.category_selected, previous.category_selected, false),
    'schedule_key', coalesce(edited.schedule_key, previous.schedule_key),
    'school_weekly_schedule', coalesce(updated_schedule, school.weekly_schedule));
END;
$$;

REVOKE ALL ON FUNCTION public.owner_edit_class(uuid,text,integer,numeric,text,text,integer,integer,boolean,text,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_edit_class(uuid,text,integer,numeric,text,text,integer,integer,boolean,text,text,uuid) TO authenticated;
NOTIFY pgrst, 'reload schema';

