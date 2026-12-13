ALTER TABLE public.classes
  ADD COLUMN teacher_id uuid REFERENCES public.teachers(id) ON DELETE SET NULL;

CREATE INDEX classes_teacher_id_idx ON public.classes (teacher_id);

CREATE OR REPLACE FUNCTION public.owner_assign_class_teacher(p_class_id uuid, p_teacher_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  target_store uuid;
  school_name text;
  instructor_name text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT lesson.store_id, school.name INTO target_store, school_name
  FROM public.classes lesson
  JOIN public.stores school ON school.id = lesson.store_id
  WHERE lesson.id = p_class_id AND public.is_store_owner(lesson.store_id);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Class not found or access denied' USING ERRCODE = '42501';
  END IF;

  IF p_teacher_id IS NOT NULL THEN
    SELECT instructor.name INTO instructor_name
    FROM public.teachers instructor
    WHERE instructor.id = p_teacher_id AND instructor.store_id = target_store;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Instructor does not belong to this school' USING ERRCODE = '22023';
    END IF;
  ELSE
    instructor_name := school_name;
  END IF;

  UPDATE public.classes
  SET teacher_id = p_teacher_id, instructor = instructor_name
  WHERE id = p_class_id;

  RETURN pg_catalog.jsonb_build_object(
    'id', p_class_id,
    'teacher_id', p_teacher_id,
    'instructor', instructor_name
  );
END
$function$;

REVOKE ALL ON FUNCTION public.owner_assign_class_teacher(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_assign_class_teacher(uuid, uuid) TO authenticated;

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

  SELECT coalesce(c.teacher_id, (
    SELECT t.id FROM public.teachers t
    WHERE t.store_id = c.store_id
      AND lower(btrim(t.name)) = lower(btrim(c.instructor))
      AND t.status = 'published'
    ORDER BY t.created_at ASC LIMIT 1
  )) INTO linked_teacher
  FROM public.classes c
  WHERE c.id = reservation.class_id AND c.store_id = reservation.store_id;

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
