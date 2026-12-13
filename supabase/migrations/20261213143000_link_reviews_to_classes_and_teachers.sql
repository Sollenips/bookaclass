ALTER TABLE public.school_reviews
  ADD COLUMN class_id uuid,
  ADD COLUMN teacher_id uuid,
  ADD COLUMN booking_id uuid;

ALTER TABLE public.school_reviews
  ADD CONSTRAINT school_reviews_class_id_fkey
    FOREIGN KEY (class_id) REFERENCES public.classes(id) ON DELETE SET NULL,
  ADD CONSTRAINT school_reviews_teacher_id_fkey
    FOREIGN KEY (teacher_id) REFERENCES public.teachers(id) ON DELETE SET NULL,
  ADD CONSTRAINT school_reviews_booking_id_fkey
    FOREIGN KEY (booking_id) REFERENCES public.bookings(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX school_reviews_booking_id_unique
  ON public.school_reviews (booking_id) WHERE booking_id IS NOT NULL;
CREATE INDEX school_reviews_class_id_idx ON public.school_reviews (class_id);
CREATE INDEX school_reviews_teacher_id_idx ON public.school_reviews (teacher_id);

DROP POLICY IF EXISTS review_owner_read_visible ON public.school_reviews;
CREATE POLICY review_owner_read_visible ON public.school_reviews FOR SELECT
  TO authenticated USING (NOT hidden AND public.is_store_owner(store_id));

CREATE OR REPLACE FUNCTION public.submit_school_review(invite uuid, stars integer, review_comment text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  reservation public.bookings%rowtype;
  reservation_id uuid;
  linked_teacher uuid;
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

  SELECT t.id INTO linked_teacher
  FROM public.classes c
  JOIN public.teachers t ON t.store_id = c.store_id
    AND lower(btrim(t.name)) = lower(btrim(c.instructor))
    AND t.status = 'published'
  WHERE c.id = reservation.class_id AND c.store_id = reservation.store_id
  ORDER BY t.created_at ASC
  LIMIT 1;

  INSERT INTO public.school_reviews
    (store_id, class_id, teacher_id, booking_id, author_name, rating, comment)
  VALUES (
    reservation.store_id,
    reservation.class_id,
    linked_teacher,
    reservation.id,
    left(split_part(btrim(reservation.booker_name), ' ', 1), 60),
    stars,
    nullif(btrim(review_comment), '')
  );
END
$function$;
