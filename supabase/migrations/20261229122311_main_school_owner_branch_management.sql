-- A main-school owner also manages its direct branches. A branch-only owner
-- keeps access to that branch and does not gain access to its parent or siblings.
CREATE OR REPLACE FUNCTION public.is_store_owner(target_store uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.store_owners ownership
    WHERE ownership.user_id = auth.uid()
      AND (ownership.store_id = target_store OR ownership.store_id = (
        SELECT school.parent_store_id FROM public.stores school WHERE school.id = target_store
      ))
  );
$$;
NOTIFY pgrst,'reload schema';
