BEGIN;

CREATE FUNCTION public.admin_list_members()
RETURNS jsonb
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
    SELECT coalesce(jsonb_agg(to_jsonb(member) ORDER BY member.created_at DESC, member.id), '[]'::jsonb)
    FROM (
      SELECT account.id,
        nullif(btrim(account.raw_user_meta_data->>'full_name'), '') AS full_name,
        account.email,
        account.created_at,
        account.email_confirmed_at IS NOT NULL AS email_confirmed,
        (SELECT count(*) FROM public.bookings b WHERE b.member_id = account.id) AS request_count
      FROM auth.users AS account
      WHERE account.deleted_at IS NULL
        AND NOT coalesce(account.is_anonymous, false)
        AND NOT EXISTS (SELECT 1 FROM public.app_admins AS admin WHERE admin.user_id = account.id)
        AND NOT EXISTS (SELECT 1 FROM public.store_owners AS owner WHERE owner.user_id = account.id)
    ) AS member
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_members() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_members() TO authenticated;

COMMIT;
