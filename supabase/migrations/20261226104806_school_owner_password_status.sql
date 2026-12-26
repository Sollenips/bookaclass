BEGIN;

CREATE TABLE public.school_owner_password_updates (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  updated_at timestamptz NOT NULL
);
ALTER TABLE public.school_owner_password_updates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.school_owner_password_updates FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.track_school_owner_password_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF nullif(NEW.encrypted_password, '') IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.store_owners WHERE user_id = NEW.id
  ) THEN
    INSERT INTO public.school_owner_password_updates (user_id, updated_at)
    VALUES (NEW.id, pg_catalog.clock_timestamp())
    ON CONFLICT (user_id) DO UPDATE SET updated_at = EXCLUDED.updated_at;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.track_school_owner_password_update() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER track_school_owner_password_update
AFTER UPDATE OF encrypted_password ON auth.users
FOR EACH ROW WHEN (OLD.encrypted_password IS DISTINCT FROM NEW.encrypted_password)
EXECUTE FUNCTION public.track_school_owner_password_update();

DROP FUNCTION public.admin_list_school_owner_access();
CREATE FUNCTION public.admin_list_school_owner_access()
RETURNS TABLE (
  store_id uuid, email text, status text,
  last_sign_in_at timestamptz, password_updated_at timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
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
      END,
      account.last_sign_in_at, activity.updated_at
    FROM public.store_owners AS link
    JOIN auth.users AS account ON account.id = link.user_id
    LEFT JOIN public.school_owner_password_updates AS activity ON activity.user_id = account.id
    WHERE account.deleted_at IS NULL
    UNION ALL
    SELECT invite.store_id, invite.email, 'reserved', NULL::timestamptz, NULL::timestamptz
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

NOTIFY pgrst, 'reload schema';
COMMIT;
