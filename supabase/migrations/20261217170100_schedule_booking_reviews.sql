BEGIN;

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'bookaclass_review_worker_secret') THEN
    PERFORM vault.create_secret(gen_random_uuid()::text || gen_random_uuid()::text, 'bookaclass_review_worker_secret');
  END IF;
END;
$$;

SELECT cron.schedule('bookaclass-booking-reviews', '* * * * *', $job$
  SELECT net.http_post(
    url := 'https://tmmefgitgfcvlptywwnc.supabase.co/functions/v1/deliver-booking-reviews',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-review-worker-secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'bookaclass_review_worker_secret')),
    timeout_milliseconds := 55000
  );
$job$);

COMMIT;
