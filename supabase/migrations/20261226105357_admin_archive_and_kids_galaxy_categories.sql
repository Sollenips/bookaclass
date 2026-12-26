BEGIN;

CREATE OR REPLACE FUNCTION public.owner_archive_class(p_class_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  admin boolean := coalesce(public.is_admin(), false);
  cls public.classes%ROWTYPE;
  school public.stores%ROWTYPE;
  schedule jsonb;
  rows_data jsonb;
  remaining jsonb;
  matching integer;
  old_schedule text;
  new_schedule text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501'; END IF;
  SELECT * INTO cls FROM public.classes WHERE id = p_class_id;
  IF NOT FOUND OR (NOT admin AND NOT coalesce(public.is_store_owner(cls.store_id), false)) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO school FROM public.stores WHERE id = cls.store_id FOR UPDATE;
  SELECT * INTO cls FROM public.classes WHERE id = p_class_id AND store_id = school.id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Class not found'; END IF;
  IF cls.archived_at IS NOT NULL THEN RETURN true; END IF;
  old_schedule := school.weekly_schedule;
  IF nullif(btrim(old_schedule), '') IS NOT NULL THEN
    BEGIN
      schedule := old_schedule::jsonb;
      IF jsonb_typeof(schedule) = 'string' THEN schedule := (schedule #>> '{}')::jsonb; END IF;
    EXCEPTION WHEN invalid_text_representation THEN
      RAISE EXCEPTION 'Please update the school schedule before removing this class';
    END;
    rows_data := CASE WHEN jsonb_typeof(schedule) = 'object' THEN schedule->'rows' ELSE schedule END;
    IF jsonb_typeof(rows_data) IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Please update the school schedule before removing this class';
    END IF;
    SELECT count(*) INTO matching FROM public.classes c
      WHERE c.store_id = cls.store_id AND lower(btrim(c.title)) = lower(btrim(cls.title))
        AND c.archived_at IS NULL;
    IF matching > 1 AND (cls.schedule_ages IS NULL OR cls.schedule_cost IS NULL OR cls.schedule_availability IS NULL) THEN
      RAISE EXCEPTION 'Ambiguous class schedule';
    END IF;
    SELECT coalesce(jsonb_agg(r.value ORDER BY r.ordinality), '[]'::jsonb) INTO remaining
    FROM jsonb_array_elements(rows_data) WITH ORDINALITY AS r(value, ordinality)
    WHERE NOT (
      lower(btrim(coalesce(r.value->>'lesson', ''))) = lower(btrim(cls.title))
      AND (matching = 1 OR (
        btrim(coalesce(r.value->>'ages', '')) = cls.schedule_ages
        AND btrim(coalesce(r.value->>'cost', '')) = cls.schedule_cost
        AND btrim(coalesce(r.value->>'availability', '')) = cls.schedule_availability
      ))
    );
    schedule := CASE WHEN jsonb_typeof(schedule) = 'object'
      THEN jsonb_set(schedule, '{rows}', remaining) ELSE remaining END;
    new_schedule := schedule::text;
    IF remaining = '[]'::jsonb AND (jsonb_typeof(schedule) <> 'object' OR coalesce(schedule->>'notes', '') = '') THEN
      new_schedule := NULL;
    END IF;
    UPDATE public.stores SET weekly_schedule = new_schedule WHERE id = cls.store_id;
  END IF;
  UPDATE public.classes SET archived_at = now(), published_at = NULL, schedule_key = NULL WHERE id = cls.id;
  IF NOT admin THEN
    INSERT INTO public.school_owner_activity(store_id, actor_user_id, field_name, old_value, new_value)
      VALUES (cls.store_id, auth.uid(), 'class_removed', cls.title, NULL);
  END IF;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.owner_archive_class(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.owner_archive_class(uuid) TO authenticated;
-- Categorize the already-published Kids Galaxy lessons and their schedule rows together.
WITH categories(title, value) AS (
  VALUES ('clay play', 'Ceramics'), ('messy play', 'Sensory Play')
)
UPDATE public.classes AS lesson
SET category = categories.value,
    category_selected = true,
    schedule_key = CASE
      WHEN lesson.schedule_key IS JSON ARRAY THEN
        CASE jsonb_array_length(lesson.schedule_key::jsonb)
          WHEN 3 THEN regexp_replace(lesson.schedule_key, '\s*\]$', ',' || to_json(categories.value)::text || ']')
          WHEN 4 THEN regexp_replace(lesson.schedule_key, ',\s*"[^"]*"\s*\]$', ',' || to_json(categories.value)::text || ']')
          ELSE lesson.schedule_key
        END
      ELSE lesson.schedule_key
    END
FROM public.stores AS school, categories
WHERE lesson.store_id = school.id
  AND lower(btrim(school.name)) = 'kids galaxy'
  AND lower(btrim(lesson.title)) = categories.title
  AND lesson.category = 'Activities'
  AND lesson.archived_at IS NULL;

UPDATE public.stores AS school
SET weekly_schedule = (
  SELECT jsonb_agg(
    CASE lower(btrim(entry.value->>'lesson'))
      WHEN 'clay play' THEN jsonb_set(entry.value, '{category}', to_jsonb('Ceramics'::text))
      WHEN 'messy play' THEN jsonb_set(entry.value, '{category}', to_jsonb('Sensory Play'::text))
      ELSE entry.value
    END ORDER BY entry.ordinality)::text
  FROM jsonb_array_elements(school.weekly_schedule::jsonb) WITH ORDINALITY AS entry(value, ordinality)
)
WHERE lower(btrim(school.name)) = 'kids galaxy'
  AND school.weekly_schedule IS JSON ARRAY;

-- Remove the specific Friday entry already selected for removal by the administrator.
-- Retain the published Monday Story Time and any booking or review history.
WITH archived AS (
  UPDATE public.classes AS lesson
  SET archived_at = now(), published_at = NULL, schedule_key = NULL
  FROM public.stores AS school
  WHERE lesson.store_id = school.id
    AND lower(btrim(school.name)) = 'kids galaxy'
    AND lesson.title = 'sTORY TIME'
    AND lesson.weekly_schedule = 'Fri 16:00-17:00'
    AND lesson.schedule_ages = '6-8'
    AND NOT coalesce(lesson.category_selected, false)
    AND lesson.archived_at IS NULL
  RETURNING lesson.store_id
)
UPDATE public.stores AS school
SET weekly_schedule = (
  SELECT coalesce(jsonb_agg(entry.value ORDER BY entry.ordinality), '[]'::jsonb)::text
  FROM jsonb_array_elements(school.weekly_schedule::jsonb) WITH ORDINALITY AS entry(value, ordinality)
  WHERE NOT (
    lower(btrim(coalesce(entry.value->>'lesson', ''))) = 'story time'
    AND entry.value->>'day' IS NOT DISTINCT FROM 'friday'
    AND entry.value->>'time' IS NOT DISTINCT FROM '16:00-17:00'
    AND entry.value->>'ages' IS NOT DISTINCT FROM '6-8'
  )
)
WHERE school.id IN (SELECT store_id FROM archived) AND school.weekly_schedule IS JSON ARRAY;

NOTIFY pgrst, 'reload schema';
COMMIT;
