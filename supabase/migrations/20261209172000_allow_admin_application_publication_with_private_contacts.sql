-- The admin-only publication function needs to read private store fields.
BEGIN;
ALTER FUNCTION public.approve_school_partner_application(uuid, uuid, jsonb, jsonb) SECURITY DEFINER;
REVOKE EXECUTE ON FUNCTION public.approve_school_partner_application(uuid, uuid, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_school_partner_application(uuid, uuid, jsonb, jsonb) TO authenticated;
COMMIT;
