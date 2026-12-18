CREATE FUNCTION public.owner_list_school_branches(target_store uuid)
RETURNS TABLE (id uuid, name text, area text, address text, published_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT s.id, s.name::text, s.area::text, s.address::text, s.published_at
  FROM public.stores s
  WHERE s.parent_store_id = target_store
    AND auth.uid() IS NOT NULL
    AND public.is_store_owner(target_store)
  ORDER BY s.area, s.name, s.id;
$$;
REVOKE ALL ON FUNCTION public.owner_list_school_branches(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.owner_list_school_branches(uuid) TO authenticated;
