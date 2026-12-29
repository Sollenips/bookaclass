CREATE FUNCTION public.admin_link_existing_school_owner(p_store_id uuid, p_email text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE account_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT coalesce(public.is_admin(),false) THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE='42501';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.stores WHERE id=p_store_id AND published_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Published school not found' USING ERRCODE='22023';
  END IF;
  SELECT id INTO account_id FROM auth.users WHERE lower(email)=lower(btrim(p_email)) AND deleted_at IS NULL;
  IF account_id IS NULL THEN RETURN false; END IF;
  INSERT INTO public.store_owners(user_id,store_id) VALUES(account_id,p_store_id) ON CONFLICT DO NOTHING;
  DELETE FROM public.studio_owner_invites WHERE lower(email)=lower(btrim(p_email)) AND store_id=p_store_id;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_link_existing_school_owner(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_link_existing_school_owner(uuid,text) TO authenticated;

CREATE FUNCTION public.owner_primary_store()
RETURNS uuid LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT s.id FROM public.store_owners o JOIN public.stores s ON s.id=o.store_id
  WHERE o.user_id=auth.uid()
  ORDER BY (s.parent_store_id IS NULL) DESC, s.created_at ASC, s.id
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.owner_primary_store() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.owner_primary_store() TO authenticated;
NOTIFY pgrst,'reload schema';
