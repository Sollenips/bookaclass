-- Restrict school phone and email while preserving public address and map fields.
REVOKE SELECT ON TABLE public.stores FROM PUBLIC, anon, authenticated;
REVOKE SELECT (phone, email) ON TABLE public.stores FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, published_at, name, description, category, area, address, image_url, photo_url_1, photo_url_2, school_manager, disability_access, accessibility_info, rate_info, weekly_schedule, latitude, longitude, geocoded_at, created_at
) ON TABLE public.stores TO anon, authenticated;

CREATE FUNCTION public.admin_list_stores()
RETURNS SETOF public.stores
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT coalesce(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT s.* FROM public.stores s ORDER BY s.created_at ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_stores() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_stores() TO authenticated;
