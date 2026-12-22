BEGIN;

-- Owners may request a location for their own school. Publication remains an
-- administrator action through the existing school approval screen.
CREATE FUNCTION public.owner_request_school_branch(
  p_parent uuid, p_area text, p_address text,
  p_latitude double precision DEFAULT NULL, p_longitude double precision DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  parent public.stores%ROWTYPE;
  branch_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT coalesce(public.is_store_owner(p_parent), false) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO parent FROM public.stores
    WHERE id = p_parent AND parent_store_id IS NULL AND published_at IS NOT NULL
    FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'School unavailable' USING ERRCODE = '42501'; END IF;
  IF coalesce(char_length(btrim(p_area)), 0) NOT BETWEEN 1 AND 100
     OR coalesce(char_length(btrim(p_address)), 0) NOT BETWEEN 3 AND 250 THEN
    RAISE EXCEPTION 'Invalid address' USING ERRCODE = '22023';
  END IF;
  IF (p_latitude IS NULL) <> (p_longitude IS NULL)
     OR (p_latitude IS NOT NULL AND NOT (p_latitude BETWEEN -90 AND 90 AND p_longitude BETWEEN -180 AND 180)) THEN
    RAISE EXCEPTION 'Invalid coordinates' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.stores s
    WHERE (s.id = p_parent OR s.parent_store_id = p_parent)
      AND lower(regexp_replace(btrim(s.area), '\s+', ' ', 'g')) = lower(regexp_replace(btrim(p_area), '\s+', ' ', 'g'))
      AND lower(regexp_replace(btrim(s.address), '\s+', ' ', 'g')) = lower(regexp_replace(btrim(p_address), '\s+', ' ', 'g'))
  ) THEN
    RAISE EXCEPTION 'branch_already_exists' USING ERRCODE = '23505';
  END IF;
  INSERT INTO public.stores (
    parent_store_id, name, description, category, area, address, phone, email,
    school_manager, disability_access, latitude, longitude, geocoded_at, published_at
  ) VALUES (
    parent.id, parent.name, parent.description, parent.category, btrim(p_area), btrim(p_address),
    parent.phone, parent.email, parent.school_manager, false, p_latitude, p_longitude,
    CASE WHEN p_latitude IS NOT NULL THEN now() END, NULL
  ) RETURNING id INTO branch_id;
  RETURN branch_id;
END;
$$;

REVOKE ALL ON FUNCTION public.owner_request_school_branch(uuid, text, text, double precision, double precision)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.owner_request_school_branch(uuid, text, text, double precision, double precision)
  TO authenticated;

COMMIT;
