BEGIN;

-- Public school applications go through the Turnstile-verified Edge Function,
-- which writes with the service role. Do not allow direct anonymous inserts.
DROP POLICY IF EXISTS public_insert_pre_registrations ON public.pre_registrations;
REVOKE INSERT ON TABLE public.pre_registrations FROM PUBLIC, anon;

-- The existing admin_insert_school_application policy keeps manual admin
-- entries working, while limiting those inserts to the intended pending state.

COMMIT;
