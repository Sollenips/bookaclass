ALTER TABLE public.teachers
  ADD COLUMN IF NOT EXISTS avatar_style text
  CHECK (avatar_style IS NULL OR avatar_style IN ('male', 'female', 'other'));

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
    IF (NEW.store_id, NEW.name, NEW.photo_url, NEW.avatar_style, NEW.academic_status, NEW.other_qualification,
        NEW.experience_years, NEW.experience, NEW.age_min, NEW.age_max)
       IS DISTINCT FROM
       (OLD.store_id, OLD.name, OLD.photo_url, OLD.avatar_style, OLD.academic_status, OLD.other_qualification,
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
