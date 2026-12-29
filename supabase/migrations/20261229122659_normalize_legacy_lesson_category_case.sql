-- Normalize spelling case against the existing allowed category names.
-- Preserve the validation list and all legacy-category aliases.
DO $$
DECLARE definition text; allowed text; normalization text;
BEGIN
  SELECT pg_get_functiondef(oid) INTO STRICT definition FROM pg_proc
    WHERE pronamespace='public'::regnamespace AND proname='apply_selected_lesson_category';
  allowed := (regexp_match(definition,'selected_category NOT IN \((.*?)\)','s'))[1];
  IF allowed IS NULL THEN RAISE EXCEPTION 'Category validation list not found'; END IF;
  normalization := '  SELECT value INTO selected_category FROM unnest(ARRAY[' || allowed || ']::text[]) AS value WHERE lower(value)=lower(btrim(selected_category));' || E'\n';
  definition := replace(definition,'  IF selected_category IS NULL OR selected_category NOT IN (',normalization || '  IF selected_category IS NULL OR selected_category NOT IN (');
  EXECUTE definition;
  EXECUTE 'UPDATE public.classes AS lesson SET category=allowed.value FROM unnest(ARRAY[' || allowed || ']::text[]) AS allowed(value) WHERE lower(btrim(lesson.category))=lower(allowed.value) AND lesson.category IS DISTINCT FROM allowed.value';
END;
$$;
