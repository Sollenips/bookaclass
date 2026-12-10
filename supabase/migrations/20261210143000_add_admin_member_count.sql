BEGIN;

CREATE FUNCTION public.admin_member_count()
RETURNS bigint
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT coalesce(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN (
    SELECT count(*)
    FROM auth.users AS member
    WHERE member.deleted_at IS NULL
      AND NOT coalesce(member.is_anonymous, false)
      AND NOT EXISTS (SELECT 1 FROM public.app_admins AS admin WHERE admin.user_id = member.id)
      AND NOT EXISTS (SELECT 1 FROM public.store_owners AS owner WHERE owner.user_id = member.id)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_member_count() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_member_count() TO authenticated;

COMMIT;
