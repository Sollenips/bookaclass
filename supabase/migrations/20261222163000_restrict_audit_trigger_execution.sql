-- Trigger functions are invoked by their triggers, not through the public API.
REVOKE EXECUTE ON FUNCTION public.audit_school_owner_availability_update() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.audit_school_owner_profile_update() FROM PUBLIC, anon, authenticated;
