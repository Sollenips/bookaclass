ALTER TABLE public.teachers
  ADD COLUMN IF NOT EXISTS other_qualification text;

CREATE OR REPLACE FUNCTION public.guard_teacher_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT is_admin() AND NEW.status = 'published' THEN
      RAISE EXCEPTION 'Only admins can publish teacher profiles';
    END IF;
    RETURN NEW;
  END IF;

  IF is_admin() THEN
    IF (NEW.store_id, NEW.name, NEW.photo_url, NEW.academic_status, NEW.other_qualification,
        NEW.experience_years, NEW.experience, NEW.age_min, NEW.age_max)
       IS DISTINCT FROM
       (OLD.store_id, OLD.name, OLD.photo_url, OLD.academic_status, OLD.other_qualification,
        OLD.experience_years, OLD.experience, OLD.age_min, OLD.age_max) THEN
      RAISE EXCEPTION 'Admins can only approve or publish teacher profiles';
    END IF;
  ELSE
    IF NEW.status = 'published' AND OLD.status <> 'published' THEN
      RAISE EXCEPTION 'Only admins can publish teacher profiles';
    END IF;
    IF OLD.status = 'published' THEN
      NEW.status := 'pending';
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

NOTIFY pgrst, 'reload schema';
