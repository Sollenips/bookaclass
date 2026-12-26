BEGIN;

-- Public applications upload through the verified submission function.
DROP POLICY IF EXISTS public_upload_studio_images ON storage.objects;
DROP POLICY IF EXISTS authorized_upload_studio_images ON storage.objects;
CREATE POLICY authorized_upload_studio_images ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'studio-images' AND (
      public.is_admin() OR EXISTS (
        SELECT 1 FROM public.store_owners WHERE user_id = auth.uid()
      )
    )
  );

UPDATE storage.buckets SET file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id IN ('studio-images', 'school-photos');

-- Only remove application-owned objects that are not referenced elsewhere.
CREATE OR REPLACE FUNCTION public.can_delete_rejected_school_photo(p_id uuid, p_path text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp AS $$
  SELECT p_path ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/(image_url|photo_url_[1-4])[.](jpg|jpeg|png|webp)$'
    AND EXISTS (
      SELECT 1 FROM public.pre_registrations p
      WHERE p.id = p_id AND p.role = 'store' AND p.store_id IS NULL AND p.rejected_at IS NOT NULL AND p.approved_at IS NULL
        AND position(p_path in to_jsonb(p)::text) > 0
    )
    AND NOT EXISTS (SELECT 1 FROM public.pre_registrations p WHERE p.id <> p_id AND position(p_path in to_jsonb(p)::text) > 0)
    AND NOT EXISTS (SELECT 1 FROM public.stores s WHERE position(p_path in to_jsonb(s)::text) > 0)
    AND NOT EXISTS (SELECT 1 FROM public.classes c WHERE position(p_path in to_jsonb(c)::text) > 0)
    AND NOT EXISTS (SELECT 1 FROM public.teachers t WHERE position(p_path in to_jsonb(t)::text) > 0);
$$;
REVOKE ALL ON FUNCTION public.can_delete_rejected_school_photo(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_delete_rejected_school_photo(uuid, text) TO service_role;
COMMIT;
