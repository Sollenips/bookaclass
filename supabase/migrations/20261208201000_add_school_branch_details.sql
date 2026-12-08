BEGIN;
ALTER TABLE public.pre_registrations ADD COLUMN branch_details jsonb;
ALTER TABLE public.stores ADD COLUMN parent_store_id uuid REFERENCES public.stores(id) ON DELETE SET NULL;
CREATE INDEX stores_parent_store_id_idx ON public.stores(parent_store_id);
COMMIT;
