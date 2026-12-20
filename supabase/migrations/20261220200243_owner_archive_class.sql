BEGIN;

-- Keep bookings and reviews linked to the class after it is removed from listings.
ALTER TABLE public.classes ADD COLUMN archived_at timestamptz;

CREATE FUNCTION public.guard_archived_class()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.archived_at IS NOT NULL AND NEW.published_at IS NOT NULL THEN
    RAISE EXCEPTION 'Archived classes cannot be published' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER guard_archived_class
  BEFORE INSERT OR UPDATE OF archived_at, published_at ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.guard_archived_class();

CREATE OR REPLACE FUNCTION public.publish_lessons_on_school_approval()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF OLD.published_at IS NULL AND NEW.published_at IS NOT NULL THEN
    IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Only administrators can approve schools' USING ERRCODE = '42501';
    END IF;
    UPDATE public.classes SET published_at = NEW.published_at
      WHERE store_id = NEW.id AND published_at IS NULL AND archived_at IS NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.owner_archive_class(p_class_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  cls public.classes%ROWTYPE;
  school public.stores%ROWTYPE;
  schedule jsonb;
  rows_data jsonb;
  remaining jsonb;
  matching integer;
  old_schedule text;
  new_schedule text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501'; END IF;
  SELECT * INTO cls FROM public.classes WHERE id = p_class_id;
  IF NOT FOUND OR NOT public.is_store_owner(cls.store_id) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO school FROM public.stores WHERE id = cls.store_id FOR UPDATE;
  SELECT * INTO cls FROM public.classes WHERE id = p_class_id AND store_id = school.id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Class not found'; END IF;
  IF cls.archived_at IS NOT NULL THEN RETURN true; END IF;
  old_schedule := school.weekly_schedule;
  IF nullif(btrim(old_schedule), '') IS NOT NULL THEN
    BEGIN
      schedule := old_schedule::jsonb;
      IF jsonb_typeof(schedule) = 'string' THEN schedule := (schedule #>> '{}')::jsonb; END IF;
    EXCEPTION WHEN invalid_text_representation THEN
      RAISE EXCEPTION 'Please update the school schedule before removing this class';
    END;
    rows_data := CASE WHEN jsonb_typeof(schedule) = 'object' THEN schedule->'rows' ELSE schedule END;
    IF jsonb_typeof(rows_data) IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Please update the school schedule before removing this class';
    END IF;
    SELECT count(*) INTO matching FROM public.classes c
      WHERE c.store_id = cls.store_id AND lower(btrim(c.title)) = lower(btrim(cls.title))
        AND c.archived_at IS NULL;
    IF matching > 1 AND (cls.schedule_ages IS NULL OR cls.schedule_cost IS NULL OR cls.schedule_availability IS NULL) THEN
      RAISE EXCEPTION 'Ambiguous class schedule';
    END IF;
    SELECT coalesce(jsonb_agg(r.value ORDER BY r.ordinality), '[]'::jsonb) INTO remaining
    FROM jsonb_array_elements(rows_data) WITH ORDINALITY AS r(value, ordinality)
    WHERE NOT (
      lower(btrim(coalesce(r.value->>'lesson', ''))) = lower(btrim(cls.title))
      AND (matching = 1 OR (
        btrim(coalesce(r.value->>'ages', '')) = cls.schedule_ages
        AND btrim(coalesce(r.value->>'cost', '')) = cls.schedule_cost
        AND btrim(coalesce(r.value->>'availability', '')) = cls.schedule_availability
      ))
    );
    schedule := CASE WHEN jsonb_typeof(schedule) = 'object'
      THEN jsonb_set(schedule, '{rows}', remaining) ELSE remaining END;
    new_schedule := schedule::text;
    IF remaining = '[]'::jsonb AND (jsonb_typeof(schedule) <> 'object' OR coalesce(schedule->>'notes', '') = '') THEN
      new_schedule := NULL;
    END IF;
    UPDATE public.stores SET weekly_schedule = new_schedule WHERE id = cls.store_id;
  END IF;
  UPDATE public.classes SET archived_at = now(), published_at = NULL, schedule_key = NULL WHERE id = cls.id;
  INSERT INTO public.school_owner_activity(store_id, actor_user_id, field_name, old_value, new_value)
    VALUES (cls.store_id, auth.uid(), 'class_removed', cls.title, NULL);
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.owner_archive_class(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.owner_archive_class(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.owner_list_branch_lesson_activity(target_store uuid)
RETURNS TABLE (
  id uuid, store_id uuid, title text, weekly_schedule text, published_at timestamptz,
  last_attended_start timestamptz, last_attended_end timestamptz, completed boolean, reviewed boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT c.id, c.store_id, c.title::text, c.weekly_schedule::text, c.published_at,
    visit.starts_at, visit.ends_at, coalesce(visit.ends_at <= now(), false),
    coalesce(visit.reviewed, false)
  FROM public.classes c
  JOIN public.stores s ON s.id = c.store_id
  LEFT JOIN LATERAL (
    SELECT a.starts_at, a.ends_at,
      EXISTS (
        SELECT 1 FROM public.school_reviews r
        WHERE r.booking_id = b.id AND r.class_id = c.id AND r.store_id = c.store_id
          AND r.created_at >= a.ends_at
      ) AS reviewed
    FROM public.bookings b
    JOIN public.booking_attendance a ON a.booking_id = b.id
    WHERE b.class_id = c.id AND (b.store_id IS NULL OR b.store_id = c.store_id)
    ORDER BY a.starts_at DESC, a.scanned_at DESC, a.booking_id
    LIMIT 1
  ) visit ON true
  WHERE c.archived_at IS NULL AND s.parent_store_id = target_store
    AND auth.uid() IS NOT NULL AND public.is_store_owner(target_store)
  ORDER BY c.title, c.id;
$$;
REVOKE ALL ON FUNCTION public.owner_list_branch_lesson_activity(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.owner_list_branch_lesson_activity(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
