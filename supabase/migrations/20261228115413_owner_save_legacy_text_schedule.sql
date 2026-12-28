-- Parse only the complete, labelled schedules emitted by the older listing form.
CREATE OR REPLACE FUNCTION public.parse_legacy_school_schedule(p_text text)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  line text; parts text[]; part text; fields text[]; dt text[];
  day_key text; label_key text; row_data jsonb; result jsonb := '[]'::jsonb;
  seen_day boolean;
BEGIN
  FOR line IN SELECT btrim(value) FROM regexp_split_to_table(coalesce(p_text, ''), E'\r?\n') value LOOP
    IF line = '' THEN CONTINUE; END IF;
    parts := string_to_array(line, ' — ');
    IF cardinality(parts) < 2 OR btrim(parts[1]) = '' THEN RETURN NULL; END IF;
    row_data := jsonb_build_object('lesson', btrim(parts[1]), 'day', '', 'time', '',
      'ages', '', 'cost', '', 'availability', '', 'duration', '');
    seen_day := false;
    FOREACH part IN ARRAY parts[2:cardinality(parts)] LOOP
      fields := regexp_match(btrim(part), '^([^:]+):[[:space:]]*(.*)$');
      label_key := CASE lower(btrim(fields[1]))
        WHEN 'eligible ages' THEN 'ages' WHEN 'ages' THEN 'ages'
        WHEN 'ηλικίες συμμετοχής' THEN 'ages' WHEN 'ηλικίες' THEN 'ages' WHEN 'ηλικία' THEN 'ages'
        WHEN 'cost' THEN 'cost' WHEN 'κόστος' THEN 'cost'
        WHEN 'availability' THEN 'availability' WHEN 'διαθεσιμότητα' THEN 'availability' END;
      IF label_key IS NOT NULL THEN
        row_data := row_data || jsonb_build_object(label_key, btrim(fields[2]));
        CONTINUE;
      END IF;
      dt := regexp_match(btrim(part), '^(.+?)[[:space:]]+([0-9]{1,2}:[0-9]{2}([[:space:]]*[-–—][[:space:]]*[0-9]{1,2}:[0-9]{2})?)$');
      IF dt IS NULL OR seen_day THEN RETURN NULL; END IF;
      day_key := CASE lower(btrim(dt[1]))
        WHEN 'δευτέρα' THEN 'monday' WHEN 'monday' THEN 'monday'
        WHEN 'τρίτη' THEN 'tuesday' WHEN 'tuesday' THEN 'tuesday'
        WHEN 'τετάρτη' THEN 'wednesday' WHEN 'wednesday' THEN 'wednesday'
        WHEN 'πέμπτη' THEN 'thursday' WHEN 'thursday' THEN 'thursday'
        WHEN 'παρασκευή' THEN 'friday' WHEN 'friday' THEN 'friday'
        WHEN 'σάββατο' THEN 'saturday' WHEN 'saturday' THEN 'saturday'
        WHEN 'κυριακή' THEN 'sunday' WHEN 'sunday' THEN 'sunday' END;
      IF day_key IS NULL THEN RETURN NULL; END IF;
      seen_day := true;
      row_data := row_data || jsonb_build_object('day', day_key, 'time', btrim(dt[2]));
    END LOOP;
    IF NOT seen_day THEN RETURN NULL; END IF;
    result := result || jsonb_build_array(row_data);
  END LOOP;
  RETURN CASE WHEN jsonb_array_length(result) > 0 THEN result ELSE NULL END;
END;
$$;
REVOKE ALL ON FUNCTION public.parse_legacy_school_schedule(text) FROM PUBLIC, anon, authenticated;

-- Save the class and its school schedule together. Legacy ambiguous rows are left untouched.
CREATE OR REPLACE FUNCTION public.owner_save_class_synced(
  p_class_id uuid, p_weekly_schedule text, p_capacity integer,
  p_price_eur numeric, p_schedule_cost text, p_description text,
  p_age_min integer, p_age_max integer, p_with_companion boolean,
  p_title text, p_category text, p_teacher_id uuid, p_instructor text, p_image_url text,
  p_edit_details boolean
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  old_class public.classes%ROWTYPE;
  new_class public.classes%ROWTYPE;
  school public.stores%ROWTYPE;
  doc jsonb; rows_data jsonb; result_rows jsonb := '[]'::jsonb; generated_rows jsonb := '[]'::jsonb;
  chosen integer[] := '{}';
  wrapped boolean; row_data jsonb; template jsonb; item record;
  key_data jsonb; submitted jsonb; saved jsonb; patch jsonb;
  same_title integer; parts text[]; day_part text; time_part text;
  slot text; day_key text; first_chosen integer; matched_row jsonb;
  next_ages text; next_cost text; next_availability text; create_row boolean := false;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  SELECT s.* INTO school FROM public.stores s JOIN public.classes c ON c.store_id = s.id
    WHERE c.id = p_class_id AND public.is_store_owner(s.id) FOR UPDATE OF s;
  IF NOT FOUND THEN RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501'; END IF;
  SELECT * INTO old_class FROM public.classes WHERE id = p_class_id AND store_id = school.id
    AND archived_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Class not found'; END IF;
  BEGIN
    doc := coalesce(nullif(btrim(school.weekly_schedule), ''), '[]')::jsonb;
    wrapped := jsonb_typeof(doc) = 'string';
    IF wrapped THEN doc := (doc #>> '{}')::jsonb; END IF;
  EXCEPTION WHEN invalid_text_representation THEN
    doc := public.parse_legacy_school_schedule(school.weekly_schedule);
    wrapped := false;
  END;
  BEGIN
    key_data := old_class.schedule_key::jsonb;
  EXCEPTION WHEN invalid_text_representation THEN
    key_data := NULL;
  END;
  rows_data := CASE WHEN jsonb_typeof(doc) = 'object' THEN doc->'rows' ELSE doc END;
  IF jsonb_typeof(rows_data) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Unrecognized school schedule; review it before saving' USING ERRCODE = '22023';
  END IF;
  submitted := CASE WHEN jsonb_typeof(key_data) = 'array' AND jsonb_typeof(key_data->2) = 'object'
    THEN key_data->2 ELSE jsonb_build_object('ages', old_class.schedule_ages,
      'cost', old_class.schedule_cost, 'availability', old_class.schedule_availability) END;
  SELECT count(*) INTO same_title FROM public.classes
    WHERE store_id = school.id AND archived_at IS NULL
      AND lower(btrim(title)) = lower(btrim(old_class.title));
  FOR item IN SELECT value, ordinality FROM jsonb_array_elements(rows_data) WITH ORDINALITY LOOP
    row_data := item.value;
    IF lower(btrim(coalesce(row_data->>'lesson', ''))) = lower(btrim(old_class.title))
      AND (coalesce(row_data->>'category', '') = '' OR row_data->>'category' = old_class.category)
      AND (same_title = 1 OR (
        btrim(coalesce(row_data->>'ages', '')) = coalesce(submitted->>'ages', '')
        AND btrim(coalesce(row_data->>'cost', '')) = coalesce(submitted->>'cost', '')
        AND btrim(coalesce(row_data->>'availability', '')) = coalesce(submitted->>'availability', '')
      )) THEN
      chosen := array_append(chosen, item.ordinality::integer);
    END IF;
  END LOOP;
  IF cardinality(chosen) = 0 THEN
    IF same_title = 1 AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(rows_data) r
      WHERE lower(btrim(coalesce(r->>'lesson', ''))) = lower(btrim(old_class.title))
    ) THEN
      create_row := true;
      template := '{}'::jsonb;
    ELSE
      RAISE EXCEPTION 'Ambiguous class schedule' USING ERRCODE = '22023';
    END IF;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.classes c WHERE c.store_id = school.id AND c.id <> p_class_id
      AND c.archived_at IS NULL AND lower(btrim(c.title)) = lower(btrim(old_class.title))
      AND c.schedule_ages IS NOT DISTINCT FROM old_class.schedule_ages
      AND c.schedule_cost IS NOT DISTINCT FROM old_class.schedule_cost
      AND c.schedule_availability IS NOT DISTINCT FROM old_class.schedule_availability
  ) THEN RAISE EXCEPTION 'Ambiguous class schedule' USING ERRCODE = '22023'; END IF;

  IF p_edit_details THEN
    saved := public.owner_edit_class_with_photo(p_class_id, p_weekly_schedule, p_capacity,
      p_price_eur, p_schedule_cost, p_description, p_age_min, p_age_max, p_with_companion,
      p_title, p_category, p_teacher_id, p_instructor, p_image_url);
  ELSE
    saved := public.owner_update_class_details(p_class_id, p_weekly_schedule, p_capacity,
      p_price_eur, p_schedule_cost, p_description, p_age_min, p_age_max);
  END IF;
  SELECT * INTO new_class FROM public.classes WHERE id = p_class_id;
  next_ages := coalesce(new_class.schedule_ages, old_class.schedule_ages, '');
  next_cost := coalesce(new_class.schedule_cost, '');
  next_availability := CASE WHEN new_class.capacity = old_class.capacity
    THEN coalesce(submitted->>'availability', old_class.schedule_availability, '')
    ELSE coalesce(new_class.schedule_availability, '') END;
  UPDATE public.classes SET schedule_ages = next_ages, schedule_availability = next_availability,
    schedule_key = jsonb_build_array(school.id::text, lower(normalize(btrim(new_class.title))),
      jsonb_build_object('ages', next_ages, 'cost', next_cost, 'availability', next_availability),
      new_class.category)::text WHERE id = p_class_id;
  patch := jsonb_build_object('lesson', new_class.title, 'category', new_class.category,
    'ages', next_ages, 'cost', next_cost, 'availability', next_availability);
  IF NOT create_row AND new_class.weekly_schedule IS NOT DISTINCT FROM old_class.weekly_schedule THEN
    FOR item IN SELECT value, ordinality FROM jsonb_array_elements(rows_data) WITH ORDINALITY LOOP
      result_rows := result_rows || jsonb_build_array(CASE WHEN item.ordinality = ANY(chosen)
        THEN item.value || patch ELSE item.value END);
    END LOOP;
  ELSE
    first_chosen := chosen[1];
    IF NOT create_row THEN template := rows_data->(first_chosen - 1); END IF;
    FOR slot IN SELECT btrim(value) FROM regexp_split_to_table(new_class.weekly_schedule, ',') AS value LOOP
      parts := regexp_match(slot, '^([a-zA-Z &]+)[[:space:]]+([0-9]{1,2}:[0-9]{2}([[:space:]]*[-–—][[:space:]]*[0-9]{1,2}:[0-9]{2})?)$');
      IF parts IS NULL THEN RAISE EXCEPTION 'Invalid class schedule'; END IF;
      time_part := btrim(parts[2]);
      FOREACH day_part IN ARRAY regexp_split_to_array(parts[1], '[[:space:]]*&[[:space:]]*') LOOP
        day_key := lower(btrim(day_part));
        IF day_key NOT IN ('monday','tuesday','wednesday','thursday','friday','saturday','sunday',
          'mon','tue','wed','thu','fri','sat','sun') THEN RAISE EXCEPTION 'Invalid class day'; END IF;
        SELECT value INTO matched_row FROM jsonb_array_elements(rows_data) WITH ORDINALITY
          WHERE ordinality = ANY(chosen)
            AND left(lower(btrim(value->>'day')), 3) = left(day_key, 3)
            AND replace(btrim(value->>'time'), ' ', '') = replace(time_part, ' ', '')
          LIMIT 1;
        generated_rows := generated_rows || jsonb_build_array(coalesce(matched_row, template) || patch
          || jsonb_build_object('day', day_key, 'time', time_part));
      END LOOP;
    END LOOP;
    FOR item IN SELECT value, ordinality FROM jsonb_array_elements(rows_data) WITH ORDINALITY LOOP
      IF item.ordinality = first_chosen THEN
        result_rows := result_rows || generated_rows;
      ELSIF NOT (item.ordinality = ANY(chosen)) THEN
        result_rows := result_rows || jsonb_build_array(item.value);
      END IF;
    END LOOP;
    IF create_row THEN result_rows := result_rows || generated_rows; END IF;
  END IF;
  doc := CASE WHEN jsonb_typeof(doc) = 'object' THEN jsonb_set(doc, '{rows}', result_rows) ELSE result_rows END;
  UPDATE public.stores SET weekly_schedule = CASE WHEN wrapped THEN to_jsonb(doc::text)::text ELSE doc::text END
    WHERE id = school.id;
  RETURN saved || jsonb_build_object('schedule_ages', next_ages,
    'schedule_key', (SELECT schedule_key FROM public.classes WHERE id = p_class_id),
    'school_weekly_schedule', CASE WHEN wrapped THEN to_jsonb(doc::text)::text ELSE doc::text END);
END;
$$;
REVOKE ALL ON FUNCTION public.owner_save_class_synced(uuid,text,integer,numeric,text,text,integer,integer,boolean,text,text,uuid,text,text,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_save_class_synced(uuid,text,integer,numeric,text,text,integer,integer,boolean,text,text,uuid,text,text,boolean) TO authenticated;
NOTIFY pgrst, 'reload schema';
