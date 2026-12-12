BEGIN;

CREATE TABLE IF NOT EXISTS public.school_owner_activity (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  field_name text NOT NULL,
  old_value text,
  new_value text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.school_owner_activity ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS admin_read_school_owner_activity ON public.school_owner_activity;
CREATE POLICY admin_read_school_owner_activity ON public.school_owner_activity
  FOR SELECT TO authenticated
  USING (public.is_admin());

REVOKE ALL ON TABLE public.school_owner_activity FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.school_owner_activity TO authenticated;

CREATE OR REPLACE FUNCTION public.audit_school_owner_profile_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  profile_fields constant text[] := ARRAY[
    'name', 'description', 'category', 'area', 'address', 'image_url', 'photo_url_1',
    'photo_url_2', 'school_manager', 'offers_free_trial', 'disability_access',
    'accessibility_info', 'rate_info', 'weekly_schedule', 'latitude', 'longitude', 'geocoded_at'
  ];
  field_name text;
  old_json jsonb;
  new_json jsonb;
BEGIN
  IF auth.uid() IS NULL OR public.is_admin() OR NOT public.is_store_owner(NEW.id) THEN
    RETURN NEW;
  END IF;

  FOREACH field_name IN ARRAY profile_fields LOOP
    old_json := to_jsonb(OLD) -> field_name;
    new_json := to_jsonb(NEW) -> field_name;
    IF old_json IS DISTINCT FROM new_json THEN
      INSERT INTO public.school_owner_activity (store_id, actor_user_id, field_name, old_value, new_value)
      VALUES (
        NEW.id,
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

DROP TRIGGER IF EXISTS audit_school_owner_profile_update ON public.stores;
CREATE TRIGGER audit_school_owner_profile_update
AFTER UPDATE OF name, description, category, area, address, image_url, photo_url_1,
  photo_url_2, school_manager, offers_free_trial, disability_access,
  accessibility_info, rate_info, weekly_schedule, latitude, longitude, geocoded_at
ON public.stores
FOR EACH ROW EXECUTE FUNCTION public.audit_school_owner_profile_update();

CREATE OR REPLACE FUNCTION public.audit_school_owner_availability_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL
    OR NEW.capacity IS NOT DISTINCT FROM OLD.capacity
    OR public.is_admin()
    OR NOT public.is_store_owner(NEW.store_id)
  THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.school_owner_activity (store_id, actor_user_id, field_name, old_value, new_value)
  VALUES (NEW.store_id, auth.uid(), 'capacity', OLD.capacity::text, NEW.capacity::text);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_school_owner_availability_update ON public.classes;
CREATE TRIGGER audit_school_owner_availability_update
AFTER UPDATE OF capacity ON public.classes
FOR EACH ROW EXECUTE FUNCTION public.audit_school_owner_availability_update();

CREATE OR REPLACE FUNCTION public.admin_list_school_owner_activity()
RETURNS TABLE (
  id bigint,
  store_id uuid,
  school_name text,
  owner_email text,
  field_name text,
  old_value text,
  new_value text,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT coalesce(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT activity.id,
      activity.store_id,
      school.name::text,
      account.email::text,
      activity.field_name,
      activity.old_value,
      activity.new_value,
      activity.created_at
    FROM public.school_owner_activity AS activity
    JOIN public.stores AS school ON school.id = activity.store_id
    LEFT JOIN auth.users AS account ON account.id = activity.actor_user_id
    ORDER BY activity.created_at DESC, activity.id DESC
    LIMIT 500;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_school_owner_activity() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_school_owner_activity() TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
