DO $$
DECLARE target record; definition text; updated text;
BEGIN
  FOR target IN SELECT oid FROM pg_proc WHERE pronamespace = 'public'::regnamespace
    AND proname IN ('apply_selected_lesson_category', 'owner_edit_class') LOOP
    definition := pg_get_functiondef(target.oid);
    updated := replace(definition, '''Photography'', ''Psychology'', ''History''',
      '''Photography'', ''Psychology'', ''History'', ''Pilates & Fitness''');
    IF updated = definition THEN RAISE EXCEPTION 'Lesson category validation not found'; END IF;
    EXECUTE updated;
  END LOOP;
END;
$$;
NOTIFY pgrst, 'reload schema';
