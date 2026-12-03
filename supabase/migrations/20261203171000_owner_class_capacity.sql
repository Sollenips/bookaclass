BEGIN;

CREATE OR REPLACE FUNCTION public.owner_set_class_capacity(
  class_id uuid, expected_capacity integer, new_capacity integer
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  saved_capacity integer;
BEGIN
  IF auth.uid() IS NULL OR new_capacity IS NULL OR new_capacity < 0 OR expected_capacity IS NULL THEN
    RAISE EXCEPTION 'Invalid capacity update' USING ERRCODE = '22023';
  END IF;

  UPDATE public.classes AS lesson
  SET capacity = new_capacity
  WHERE lesson.id = class_id
    AND lesson.capacity = expected_capacity
    AND public.is_store_owner(lesson.store_id)
  RETURNING lesson.capacity INTO saved_capacity;

  RETURN saved_capacity;
END;
$$;

REVOKE ALL ON FUNCTION public.owner_set_class_capacity(uuid, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_set_class_capacity(uuid, integer, integer) TO authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_publication WHERE pubname = 'supabase_realtime')
    AND NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'classes'
    )
  THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.classes;
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
COMMIT;
