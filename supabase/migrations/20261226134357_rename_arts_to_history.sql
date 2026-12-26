-- Rename the lesson category Arts to History, keeping existing lessons and schedules.
DO $migration$
DECLARE
  definition text;
BEGIN
  definition := pg_get_functiondef('public.apply_selected_lesson_category()'::regprocedure);
  definition := replace(definition, '''Arts''', '''History''');
  definition := replace(definition, 'WHEN ''Clay'' THEN', 'WHEN ''Arts'' THEN ''History'' WHEN ''Clay'' THEN');
  EXECUTE definition;

  definition := pg_get_functiondef('public.owner_edit_class(uuid,text,integer,numeric,text,text,integer,integer,boolean,text,text,uuid)'::regprocedure);
  definition := replace(definition, '''Arts''', '''History''');
  definition := replace(definition, 'IF auth.uid() IS NULL THEN', 'IF p_category = ''Arts'' THEN p_category := ''History''; END IF; IF auth.uid() IS NULL THEN');
  EXECUTE definition;
END;
$migration$;

DO $migration$
DECLARE
  lesson record;
  key_parts jsonb;
  school record;
  schedule jsonb;
  rows_data jsonb;
  updated_rows jsonb;
  wrapped boolean;
BEGIN
  FOR lesson IN SELECT id, schedule_key FROM public.classes WHERE category = 'Arts' LOOP
    BEGIN
      key_parts := lesson.schedule_key::jsonb;
    EXCEPTION WHEN invalid_text_representation THEN
      key_parts := NULL;
    END;
    IF jsonb_typeof(key_parts) = 'array' AND jsonb_array_length(key_parts) = 4 AND key_parts->>3 = 'Arts' THEN
      UPDATE public.classes SET category = 'History', schedule_key = jsonb_set(key_parts, '{3}', '"History"'::jsonb)::text WHERE id = lesson.id;
    ELSE
      UPDATE public.classes SET category = 'History' WHERE id = lesson.id;
    END IF;
  END LOOP;

  FOR school IN SELECT id, weekly_schedule FROM public.stores WHERE weekly_schedule LIKE '%"Arts"%' LOOP
    BEGIN
      schedule := school.weekly_schedule::jsonb;
      wrapped := jsonb_typeof(schedule) = 'string';
      IF wrapped THEN schedule := (schedule #>> '{}')::jsonb; END IF;
    EXCEPTION WHEN invalid_text_representation THEN
      CONTINUE;
    END;
    rows_data := CASE WHEN jsonb_typeof(schedule) = 'object' THEN schedule->'rows' ELSE schedule END;
    IF jsonb_typeof(rows_data) <> 'array' OR rows_data IS NULL THEN CONTINUE; END IF;
    SELECT jsonb_agg(CASE WHEN value->>'category' = 'Arts'
      THEN jsonb_set(value, '{category}', '"History"'::jsonb) ELSE value END ORDER BY ordinality)
      INTO updated_rows FROM jsonb_array_elements(rows_data) WITH ORDINALITY;
    IF updated_rows IS DISTINCT FROM rows_data AND updated_rows IS NOT NULL THEN
      schedule := CASE WHEN jsonb_typeof(schedule) = 'object' THEN jsonb_set(schedule, '{rows}', updated_rows) ELSE updated_rows END;
      UPDATE public.stores SET weekly_schedule = CASE WHEN wrapped THEN to_jsonb(schedule::text)::text ELSE schedule::text END WHERE id = school.id;
    END IF;
  END LOOP;
END;
$migration$;

