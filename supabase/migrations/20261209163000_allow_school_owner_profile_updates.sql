BEGIN;

CREATE OR REPLACE FUNCTION public.restrict_school_owner_profile_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  profile_fields constant text[] := ARRAY[
    'name', 'description', 'category', 'area', 'address', 'image_url', 'photo_url_1',
    'photo_url_2', 'school_manager', 'offers_free_trial', 'disability_access',
    'accessibility_info', 'rate_info', 'weekly_schedule', 'latitude', 'longitude', 'geocoded_at'
  ];
BEGIN
  IF current_user = 'authenticated' AND NOT coalesce(public.is_admin(), false)
    AND (to_jsonb(NEW) - profile_fields) IS DISTINCT FROM (to_jsonb(OLD) - profile_fields)
  THEN
    RAISE EXCEPTION 'Only administrators can change protected school fields' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER restrict_school_owner_profile_update
BEFORE UPDATE ON public.stores
FOR EACH ROW EXECUTE FUNCTION public.restrict_school_owner_profile_update();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'stores' AND policyname = 'owner_update_own_store'
  ) THEN
    CREATE POLICY owner_update_own_store ON public.stores FOR UPDATE TO authenticated
      USING (public.is_store_owner(id))
      WITH CHECK (public.is_store_owner(id));
  END IF;
END;
$$;

COMMIT;
