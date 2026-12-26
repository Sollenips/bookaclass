CREATE OR REPLACE FUNCTION public.apply_selected_lesson_category()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  key_parts jsonb;
  selected_category text;
BEGIN
  IF NEW.schedule_key IS NULL OR left(NEW.schedule_key, 1) <> '[' THEN RETURN NEW; END IF;
  BEGIN
    key_parts := NEW.schedule_key::jsonb;
  EXCEPTION WHEN invalid_text_representation THEN
    RETURN NEW;
  END;
  IF jsonb_typeof(key_parts) <> 'array' OR jsonb_array_length(key_parts) <> 4 THEN RETURN NEW; END IF;
  selected_category := key_parts->>3;
  -- Accept older saved schedule keys using the current category names.
  selected_category := CASE selected_category
    WHEN 'Clay' THEN 'Ceramics'
    WHEN 'Messy Play' THEN 'Sensory Play'
    ELSE selected_category
  END;
  IF selected_category IS NULL OR selected_category NOT IN (
    'Martial Arts', 'Music', 'Dance', 'Art', 'Yoga', 'Swimming', 'Languages',
    'Secondary Education', 'Tennis', 'Basketball', 'Gym', 'Theater', 'Football',
    'Seminars', 'Workshops', 'Chess', 'Robotics', 'Sports', 'Other',
    'Activities', 'Fine Arts', 'Storytime', 'Role Academy', 'Study', 'Multi-purpose Venue',
    'Cooking', 'Sewing', 'Ceramics', 'Sensory Play', 'Cinema', 'Creative Writing', 'Photography', 'Psychology', 'Arts'
  ) THEN
    RAISE EXCEPTION 'Invalid lesson category' USING ERRCODE = '22023';
  END IF;
  NEW.category := selected_category;
  NEW.category_selected := true;
  RETURN NEW;
END;
$function$
;

