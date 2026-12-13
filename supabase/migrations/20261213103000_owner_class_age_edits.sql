BEGIN;

DROP FUNCTION IF EXISTS public.owner_update_class_details(uuid, text, integer, numeric, text, text);

CREATE FUNCTION public.owner_update_class_details(
  p_class_id uuid,
  p_weekly_schedule text,
  p_capacity integer,
  p_price_eur numeric,
  p_schedule_cost text,
  p_description text,
  p_age_min integer,
  p_age_max integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  saved public.classes%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_weekly_schedule IS NULL OR pg_catalog.btrim(p_weekly_schedule) = ''
    OR pg_catalog.length(p_weekly_schedule) > 500
    OR p_capacity IS NULL OR p_capacity < 0
    OR p_price_eur IS NULL OR p_price_eur < 0 OR p_price_eur > 99999999.99
    OR p_schedule_cost IS NULL OR pg_catalog.length(p_schedule_cost) > 100
    OR p_description IS NULL OR pg_catalog.length(p_description) > 1000
    OR p_age_min IS NULL OR p_age_min < 0 OR p_age_min > 120
    OR p_age_max IS NOT NULL AND (p_age_max < p_age_min OR p_age_max > 120)
  THEN
    RAISE EXCEPTION 'Invalid class details' USING ERRCODE = '22023';
  END IF;

  UPDATE public.classes AS lesson
  SET weekly_schedule = pg_catalog.btrim(p_weekly_schedule),
      capacity = p_capacity,
      schedule_availability = CASE
        WHEN p_capacity = 2147483647 THEN 'unlimited'
        ELSE p_capacity::text
      END,
      price_eur = p_price_eur,
      schedule_cost = p_schedule_cost,
      description = pg_catalog.btrim(p_description),
      age_min = p_age_min,
      age_max = p_age_max
  WHERE lesson.id = p_class_id
    AND public.is_store_owner(lesson.store_id)
  RETURNING lesson.* INTO saved;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Class not found or access denied' USING ERRCODE = '42501';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'id', saved.id,
    'description', saved.description,
    'age_min', saved.age_min,
    'age_max', saved.age_max,
    'weekly_schedule', saved.weekly_schedule,
    'capacity', saved.capacity,
    'schedule_availability', saved.schedule_availability,
    'price_eur', saved.price_eur,
    'schedule_cost', saved.schedule_cost
  );
END;
$$;

REVOKE ALL ON FUNCTION public.owner_update_class_details(uuid, text, integer, numeric, text, text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_update_class_details(uuid, text, integer, numeric, text, text, integer, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.audit_school_owner_availability_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  field_name text;
  old_json jsonb;
  new_json jsonb;
BEGIN
  IF auth.uid() IS NULL OR public.is_admin() OR NOT public.is_store_owner(NEW.store_id) THEN
    RETURN NEW;
  END IF;

  FOREACH field_name IN ARRAY ARRAY[
    'capacity', 'weekly_schedule', 'price_eur', 'schedule_cost', 'description', 'age_min', 'age_max'
  ] LOOP
    old_json := pg_catalog.to_jsonb(OLD) -> field_name;
    new_json := pg_catalog.to_jsonb(NEW) -> field_name;
    IF old_json IS DISTINCT FROM new_json THEN
      INSERT INTO public.school_owner_activity (store_id, actor_user_id, field_name, old_value, new_value)
      VALUES (
        NEW.store_id,
        auth.uid(),
        field_name,
        CASE WHEN old_json = 'null'::jsonb THEN NULL ELSE old_json #>> '{}' END,
        CASE WHEN new_json = 'null'::jsonb THEN NULL ELSE new_json #>> '{}' END
      );
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_school_owner_availability_update ON public.classes;
CREATE TRIGGER audit_school_owner_availability_update
AFTER UPDATE OF capacity, weekly_schedule, price_eur, schedule_cost, description, age_min, age_max ON public.classes
FOR EACH ROW EXECUTE FUNCTION public.audit_school_owner_availability_update();

NOTIFY pgrst, 'reload schema';
COMMIT;
