BEGIN;

UPDATE public.classes AS lesson
SET archived_at = now(), published_at = NULL, schedule_key = NULL
FROM public.stores AS school
WHERE lesson.store_id = school.id AND lower(btrim(school.name)) = 'kids galaxy'
  AND lesson.title = 'sTORY TIME'
  AND lesson.weekly_schedule = 'Fri 16:00-17:00' AND lesson.schedule_ages = '6-8'
  AND lesson.archived_at IS NULL;

UPDATE public.classes AS lesson
SET category = 'Sensory Play', category_selected = true,
    schedule_key = CASE WHEN lesson.schedule_key IS JSON ARRAY THEN
      CASE jsonb_array_length(lesson.schedule_key::jsonb)
        WHEN 3 THEN regexp_replace(lesson.schedule_key, '\s*\]$', ',"Sensory Play"]')
        WHEN 4 THEN regexp_replace(lesson.schedule_key, ',\s*"[^"]*"\s*\]$', ',"Sensory Play"]')
        ELSE lesson.schedule_key
      END ELSE lesson.schedule_key END
FROM public.stores AS school
WHERE lesson.store_id = school.id AND lower(btrim(school.name)) = 'kids galaxy'
  AND lower(btrim(lesson.title)) IN ('makedo', 'world travellers')
  AND lesson.category = 'Activities' AND lesson.archived_at IS NULL;

WITH prepared AS (
  SELECT id, weekly_schedule::jsonb AS schedule
  FROM public.stores
  WHERE lower(btrim(name)) = 'kids galaxy' AND weekly_schedule IS JSON
), changed AS (
  SELECT p.id, p.schedule, (
    SELECT coalesce(jsonb_agg(
      CASE WHEN lower(btrim(r.value->>'lesson')) IN ('makedo', 'world travellers')
        THEN jsonb_set(r.value, '{category}', '"Sensory Play"'::jsonb)
        ELSE r.value END ORDER BY r.ordinality), '[]'::jsonb)
    FROM jsonb_array_elements(CASE jsonb_typeof(p.schedule)
      WHEN 'array' THEN p.schedule
      WHEN 'object' THEN CASE WHEN jsonb_typeof(p.schedule->'rows') = 'array' THEN p.schedule->'rows' ELSE '[]'::jsonb END
      ELSE '[]'::jsonb END) WITH ORDINALITY AS r(value, ordinality)
    WHERE NOT (
      lower(btrim(coalesce(r.value->>'lesson', ''))) = 'story time'
      AND r.value->>'day' IS NOT DISTINCT FROM 'friday'
      AND r.value->>'time' IS NOT DISTINCT FROM '16:00-17:00'
      AND r.value->>'ages' IS NOT DISTINCT FROM '6-8'
    )
  ) AS rows
  FROM prepared p
)
UPDATE public.stores AS school
SET weekly_schedule = (CASE WHEN jsonb_typeof(changed.schedule) = 'object'
  THEN jsonb_set(changed.schedule, '{rows}', changed.rows) ELSE changed.rows END)::text
FROM changed
WHERE school.id = changed.id AND (
  jsonb_typeof(changed.schedule) = 'array' OR jsonb_typeof(changed.schedule->'rows') = 'array'
);

COMMIT;
