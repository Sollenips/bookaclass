BEGIN;

ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS category_selected boolean NOT NULL DEFAULT false;

-- Schedule keys with a fourth element carry the owner's explicit lesson category.
-- Older three-element keys retain their existing category and display behaviour.
CREATE OR REPLACE FUNCTION public.apply_selected_lesson_category()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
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
  IF selected_category IS NULL OR selected_category NOT IN (
    'Martial Arts', 'Music', 'Dance', 'Art', 'Yoga', 'Swimming', 'Languages',
    'Secondary Education', 'Tennis', 'Basketball', 'Gym', 'Theater', 'Football',
    'Seminars', 'Workshops', 'Chess', 'Robotics', 'Sports', 'Other'
  ) THEN
    RAISE EXCEPTION 'Invalid lesson category' USING ERRCODE = '22023';
  END IF;
  NEW.category := selected_category;
  NEW.category_selected := true;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS apply_selected_lesson_category ON public.classes;
CREATE TRIGGER apply_selected_lesson_category
  BEFORE INSERT OR UPDATE OF schedule_key ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.apply_selected_lesson_category();

-- Restore explicit categories already saved in older schedule keys.
WITH saved AS (
  SELECT id, CASE WHEN schedule_key IS JSON ARRAY THEN schedule_key::jsonb END AS parts
  FROM public.classes
), selected AS (
  SELECT id, parts->>3 AS category FROM saved
  WHERE jsonb_array_length(parts) = 4 AND jsonb_typeof(parts->3) = 'string'
    AND parts->>3 IN (
      'Martial Arts', 'Music', 'Dance', 'Art', 'Yoga', 'Swimming', 'Languages',
      'Secondary Education', 'Tennis', 'Basketball', 'Gym', 'Theater', 'Football',
      'Seminars', 'Workshops', 'Chess', 'Robotics', 'Sports', 'Other'
    )
)
UPDATE public.classes c SET category = selected.category, category_selected = true
FROM selected WHERE c.id = selected.id
  AND (c.category IS DISTINCT FROM selected.category OR NOT c.category_selected);

-- Normalize legacy spellings so older clients also show a single tile.
UPDATE public.classes SET category = 'Languages' WHERE lower(btrim(category)) = 'languages' AND category <> 'Languages';
UPDATE public.classes SET category = 'Martial Arts' WHERE lower(btrim(category)) = 'martial_arts';
UPDATE public.classes SET category = 'Robotics' WHERE lower(btrim(category)) = 'robotics' AND category <> 'Robotics';

NOTIFY pgrst, 'reload schema';
COMMIT;
