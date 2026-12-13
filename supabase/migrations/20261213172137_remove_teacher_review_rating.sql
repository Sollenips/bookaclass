CREATE OR REPLACE FUNCTION public.submit_school_review(invite uuid, stars integer, review_comment text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  reservation public.bookings%rowtype;
  reservation_id uuid;
BEGIN
  IF stars IS NULL OR stars NOT BETWEEN 1 AND 5 OR char_length(review_comment) > 600 THEN
    RAISE EXCEPTION 'review_invalid';
  END IF;

  UPDATE public.school_review_invites i
    SET used_at = now()
    WHERE i.token_hash = sha256(convert_to(invite::text, 'UTF8'))
      AND i.used_at IS NULL AND i.expires_at > now()
    RETURNING i.booking_id INTO reservation_id;

  SELECT * INTO reservation FROM public.bookings WHERE id = reservation_id;
  IF NOT FOUND OR reservation.status NOT IN ('approved', 'confirmed')
    OR NOT EXISTS (
      SELECT 1 FROM public.stores s
      WHERE s.id = reservation.store_id AND s.published_at IS NOT NULL
    ) THEN
    RAISE EXCEPTION 'review_invite_unavailable';
  END IF;

  INSERT INTO public.school_reviews
    (store_id, class_id, booking_id, author_name, rating, comment)
  VALUES (
    reservation.store_id,
    reservation.class_id,
    reservation.id,
    left(split_part(btrim(reservation.booker_name), ' ', 1), 60),
    stars,
    nullif(btrim(review_comment), '')
  );
END
$function$;

DROP INDEX IF EXISTS public.school_reviews_teacher_id_idx;
ALTER TABLE public.school_reviews
  DROP CONSTRAINT IF EXISTS school_reviews_teacher_id_fkey,
  DROP COLUMN IF EXISTS teacher_id;
