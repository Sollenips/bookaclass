BEGIN;

-- Save the owner's schedule and its class records in one transaction.
-- Lessons for an already published school are published when its owner saves.
CREATE OR REPLACE FUNCTION public.owner_save_school_schedule(
  p_store_id uuid, p_weekly_schedule text, p_lessons jsonb, p_new_lessons jsonb
)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  lesson jsonb;
  school public.stores%ROWTYPE;
  affected integer;
  total integer := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT coalesce(public.is_store_owner(p_store_id), false) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;
  IF p_lessons IS NULL OR p_new_lessons IS NULL
     OR jsonb_typeof(p_lessons) <> 'array' OR jsonb_typeof(p_new_lessons) <> 'array'
     OR jsonb_array_length(p_lessons) + jsonb_array_length(p_new_lessons) > 500
     OR length(coalesce(p_weekly_schedule, '')) > 250000 THEN
    RAISE EXCEPTION 'Invalid schedule' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO school FROM public.stores WHERE id = p_store_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'School not found'; END IF;

  FOR lesson IN SELECT value FROM jsonb_array_elements(p_lessons || p_new_lessons) LOOP
    IF coalesce(btrim(lesson->>'title'), '') = ''
       OR length(lesson->>'title') > 200
       OR coalesce(btrim(lesson->>'weekly_schedule'), '') = ''
       OR length(lesson->>'weekly_schedule') > 500
       OR lesson->>'capacity' IS NULL OR (lesson->>'capacity')::integer < 0
       OR lesson->>'age_min' IS NULL OR (lesson->>'age_min')::integer NOT BETWEEN 0 AND 120
       OR ((lesson->>'age_max') IS NOT NULL AND
           (lesson->>'age_max')::integer NOT BETWEEN (lesson->>'age_min')::integer AND 120)
       OR lesson->>'price_eur' IS NULL OR (lesson->>'price_eur')::numeric NOT BETWEEN 0 AND 99999999.99
       OR lesson->>'duration_minutes' IS NULL OR (lesson->>'duration_minutes')::integer NOT BETWEEN 1 AND 1440
       OR length(coalesce(lesson->>'schedule_key', '')) NOT BETWEEN 1 AND 1000 THEN
      RAISE EXCEPTION 'Invalid lesson details' USING ERRCODE = '22023';
    END IF;
  END LOOP;

  FOR lesson IN SELECT value FROM jsonb_array_elements(p_lessons) LOOP
    UPDATE public.classes SET
      weekly_schedule = lesson->>'weekly_schedule',
      capacity = (lesson->>'capacity')::integer,
      age_min = (lesson->>'age_min')::integer,
      age_max = (lesson->>'age_max')::integer,
      price_eur = (lesson->>'price_eur')::numeric,
      duration_minutes = (lesson->>'duration_minutes')::integer,
      schedule_key = lesson->>'schedule_key',
      schedule_ages = lesson->>'schedule_ages',
      schedule_cost = lesson->>'schedule_cost',
      schedule_availability = lesson->>'schedule_availability',
      published_at = coalesce(published_at, CASE WHEN school.published_at IS NOT NULL THEN now() END)
    WHERE id = (lesson->>'id')::uuid AND store_id = p_store_id;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> 1 THEN RAISE EXCEPTION 'Lesson not found or access denied' USING ERRCODE = '42501'; END IF;
    total := total + 1;
  END LOOP;

  FOR lesson IN SELECT value FROM jsonb_array_elements(p_new_lessons) LOOP
    INSERT INTO public.classes (
      store_id, title, description, category, instructor, weekly_schedule, capacity,
      age_min, age_max, price_eur, duration_minutes, schedule_key, schedule_ages,
      schedule_cost, schedule_availability, published_at
    ) VALUES (
      p_store_id, lesson->>'title', lesson->>'title', school.category, school.name,
      lesson->>'weekly_schedule', (lesson->>'capacity')::integer,
      (lesson->>'age_min')::integer, (lesson->>'age_max')::integer,
      (lesson->>'price_eur')::numeric, (lesson->>'duration_minutes')::integer,
      lesson->>'schedule_key', lesson->>'schedule_ages', lesson->>'schedule_cost',
      lesson->>'schedule_availability', CASE WHEN school.published_at IS NOT NULL THEN now() END
    );
    total := total + 1;
  END LOOP;

  UPDATE public.stores SET weekly_schedule = p_weekly_schedule WHERE id = p_store_id;
  RETURN total;
END;
$$;
REVOKE ALL ON FUNCTION public.owner_save_school_schedule(uuid, text, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.owner_save_school_schedule(uuid, text, jsonb, jsonb) TO authenticated;

-- A newly approved school publishes its saved lessons together with the school.
CREATE OR REPLACE FUNCTION public.publish_lessons_on_school_approval()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF OLD.published_at IS NULL AND NEW.published_at IS NOT NULL THEN
    IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Only administrators can approve schools' USING ERRCODE = '42501';
    END IF;
    UPDATE public.classes SET published_at = NEW.published_at
      WHERE store_id = NEW.id AND published_at IS NULL;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.publish_lessons_on_school_approval() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS publish_lessons_on_school_approval ON public.stores;
CREATE TRIGGER publish_lessons_on_school_approval
  AFTER UPDATE OF published_at ON public.stores
  FOR EACH ROW EXECUTE FUNCTION public.publish_lessons_on_school_approval();
NOTIFY pgrst, 'reload schema';
COMMIT;
