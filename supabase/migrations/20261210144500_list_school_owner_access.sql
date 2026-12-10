BEGIN;

CREATE FUNCTION public.admin_list_school_owner_access()
RETURNS TABLE (store_id uuid, email text, status text)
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
    SELECT link.store_id, account.email::text,
      CASE
        WHEN account.email_confirmed_at IS NOT NULL THEN 'linked'
        WHEN account.invited_at IS NOT NULL THEN 'pending'
        ELSE 'unconfirmed'
      END
    FROM public.store_owners AS link
    JOIN auth.users AS account ON account.id = link.user_id
    WHERE account.deleted_at IS NULL
    UNION ALL
    SELECT invite.store_id, invite.email, 'reserved'
    FROM public.studio_owner_invites AS invite
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.store_owners AS link
      JOIN auth.users AS account ON account.id = link.user_id
      WHERE link.store_id = invite.store_id
        AND account.deleted_at IS NULL
        AND lower(account.email) = lower(invite.email)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_school_owner_access() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_school_owner_access() TO authenticated;

COMMIT;
