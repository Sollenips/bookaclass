CREATE TABLE public.school_owner_reminder_batches (
  id uuid PRIMARY KEY,
  created_by uuid NOT NULL REFERENCES auth.users(id),
  template_key text NOT NULL,
  subject text NOT NULL CHECK (length(subject) BETWEEN 1 AND 180 AND subject !~ E'[\r\n]'),
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 10000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.school_owner_reminder_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES public.school_owner_reminder_batches(id),
  store_id uuid NOT NULL REFERENCES public.stores(id),
  school_name text NOT NULL,
  email text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sending','sent','unknown')),
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  UNIQUE (batch_id, email)
);
CREATE INDEX school_owner_reminder_history ON public.school_owner_reminder_deliveries(created_at DESC);
ALTER TABLE public.school_owner_reminder_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_owner_reminder_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.school_owner_reminder_batches, public.school_owner_reminder_deliveries FROM anon, authenticated;
GRANT SELECT ON public.school_owner_reminder_batches, public.school_owner_reminder_deliveries TO authenticated;
GRANT ALL ON public.school_owner_reminder_batches, public.school_owner_reminder_deliveries TO service_role;
CREATE POLICY admin_read_reminder_batches ON public.school_owner_reminder_batches FOR SELECT TO authenticated USING ((SELECT public.is_admin()));
CREATE POLICY admin_read_reminder_deliveries ON public.school_owner_reminder_deliveries FOR SELECT TO authenticated USING ((SELECT public.is_admin()));

CREATE FUNCTION public.admin_prepare_school_reminders(p_id uuid, p_template text, p_subject text, p_body text, p_targets jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE existing public.school_owner_reminder_batches%rowtype; target record; batch_exists boolean;
BEGIN
  IF auth.uid() IS NULL OR NOT coalesce(public.is_admin(), false) THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
  IF p_id IS NULL OR coalesce(length(btrim(p_subject)),0) NOT BETWEEN 1 AND 180 OR p_subject ~ E'[\r\n]'
    OR coalesce(length(btrim(p_body)),0) NOT BETWEEN 1 AND 10000
    OR p_template IS NULL OR length(p_template)>80
    OR jsonb_typeof(p_targets) IS DISTINCT FROM 'array' OR jsonb_array_length(p_targets) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'Invalid reminder' USING ERRCODE='22023';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(p_targets) AS t(store_id uuid,email text)
    WHERE NOT EXISTS (SELECT 1 FROM public.admin_list_school_owner_access() a
      JOIN public.stores s ON s.id=a.store_id AND s.published_at IS NOT NULL
      WHERE a.store_id=t.store_id AND lower(btrim(a.email))=lower(btrim(t.email)))
    OR t.email IS NULL OR t.email ~ E'[\r\n]') THEN
    RAISE EXCEPTION 'Recipient is not a school owner' USING ERRCODE='42501';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(p_id::text));
  SELECT * INTO existing FROM public.school_owner_reminder_batches WHERE id=p_id;
  batch_exists := FOUND;
  IF batch_exists THEN
    IF existing.created_by<>auth.uid() OR existing.subject<>btrim(p_subject) OR existing.body<>btrim(p_body)
      OR existing.template_key<>p_template
      OR (SELECT array_agg(email ORDER BY email) FROM public.school_owner_reminder_deliveries WHERE batch_id=p_id)
        IS DISTINCT FROM (SELECT array_agg(email ORDER BY email) FROM (SELECT DISTINCT lower(btrim(t.email)) email FROM jsonb_to_recordset(p_targets) t(email text)) x)
    THEN RAISE EXCEPTION 'Reminder already exists with different details' USING ERRCODE='22023'; END IF;
  ELSE
    INSERT INTO public.school_owner_reminder_batches(id,created_by,template_key,subject,body)
      VALUES(p_id,auth.uid(),p_template,btrim(p_subject),btrim(p_body));
    FOR target IN SELECT DISTINCT ON (lower(btrim(t.email))) t.store_id, lower(btrim(t.email)) email, s.name
      FROM jsonb_to_recordset(p_targets) t(store_id uuid,email text) JOIN public.stores s ON s.id=t.store_id
      ORDER BY lower(btrim(t.email)),t.store_id LOOP
      INSERT INTO public.school_owner_reminder_deliveries(batch_id,store_id,school_name,email)
        VALUES(p_id,target.store_id,target.name,target.email);
    END LOOP;
  END IF;
  RETURN (SELECT jsonb_agg(jsonb_build_object('id',id,'email',email,'school_name',school_name,'status',status) ORDER BY school_name,email)
    FROM public.school_owner_reminder_deliveries WHERE batch_id=p_id);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_prepare_school_reminders(uuid,text,text,text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_prepare_school_reminders(uuid,text,text,text,jsonb) TO authenticated;
NOTIFY pgrst, 'reload schema';
