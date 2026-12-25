DO $migration$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pre_registrations' AND column_name = 'agreement_only'
  ) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS pre_registrations_current_email_key
      ON public.pre_registrations (email)
      WHERE NOT agreement_only AND NOT (role = 'store' AND approved_at IS NOT NULL AND store_id IS NULL);
  ELSE
    CREATE UNIQUE INDEX IF NOT EXISTS pre_registrations_current_email_key
      ON public.pre_registrations (email)
      WHERE NOT (role = 'store' AND approved_at IS NOT NULL AND store_id IS NULL);
  END IF;
  ALTER TABLE public.pre_registrations DROP CONSTRAINT IF EXISTS pre_registrations_email_key;
  DROP INDEX IF EXISTS public.pre_registrations_application_email_key;
END
$migration$;
