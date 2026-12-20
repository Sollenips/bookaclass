CREATE TABLE public.school_support_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES auth.users(id),
  subject text NOT NULL CHECK (char_length(btrim(subject)) BETWEEN 1 AND 160),
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','answered','closed')),
  owner_unread boolean NOT NULL DEFAULT false,
  admin_unread boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.school_support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES public.school_support_threads(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES auth.users(id),
  sender_role text NOT NULL CHECK (sender_role IN ('owner','admin')),
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX school_support_threads_store_idx ON public.school_support_threads(store_id, updated_at DESC);
CREATE INDEX school_support_threads_unread_idx ON public.school_support_threads(updated_at DESC) WHERE admin_unread;
CREATE INDEX school_support_messages_thread_idx ON public.school_support_messages(thread_id, created_at, id);
ALTER TABLE public.school_support_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_support_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.school_support_threads, public.school_support_messages FROM anon, authenticated;
GRANT SELECT ON public.school_support_threads, public.school_support_messages TO authenticated;
CREATE POLICY support_threads_read ON public.school_support_threads FOR SELECT TO authenticated
  USING (public.is_admin() OR public.is_store_owner(store_id));
CREATE POLICY support_messages_read ON public.school_support_messages FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.school_support_threads t WHERE t.id = thread_id));

CREATE FUNCTION public.school_support_action(
  p_action text, p_store uuid DEFAULT NULL, p_thread uuid DEFAULT NULL,
  p_subject text DEFAULT NULL, p_body text DEFAULT NULL, p_seen_at timestamptz DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_admin boolean;
  v_thread public.school_support_threads%ROWTYPE;
  v_id uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  v_admin := public.is_admin();
  IF p_action = 'create' THEN
    IF p_store IS NULL OR NOT public.is_store_owner(p_store) THEN
      RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
    END IF;
    IF p_subject IS NULL OR char_length(btrim(p_subject)) NOT BETWEEN 1 AND 160
       OR p_body IS NULL OR char_length(btrim(p_body)) NOT BETWEEN 1 AND 4000 THEN
      RAISE EXCEPTION 'Invalid subject or message' USING ERRCODE = '22023';
    END IF;
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_store::text, 0));
    IF (SELECT count(*) FROM public.school_support_threads WHERE store_id = p_store AND created_at > now() - interval '10 minutes') >= 10 THEN
      RAISE EXCEPTION 'Too many requests' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.school_support_threads(store_id, created_by, subject)
      VALUES (p_store, v_user, btrim(p_subject)) RETURNING id INTO v_id;
    INSERT INTO public.school_support_messages(thread_id, sender_id, sender_role, body)
      VALUES (v_id, v_user, 'owner', btrim(p_body));
    RETURN v_id;
  END IF;
  SELECT * INTO v_thread FROM public.school_support_threads WHERE id = p_thread FOR UPDATE;
  IF NOT FOUND OR NOT (v_admin OR public.is_store_owner(v_thread.store_id)) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;
  IF p_action = 'read' THEN
    IF p_seen_at IS NOT NULL AND v_thread.updated_at <= p_seen_at THEN
      IF v_admin THEN
        UPDATE public.school_support_threads SET admin_unread = false WHERE id = p_thread;
      ELSE
        UPDATE public.school_support_threads SET owner_unread = false WHERE id = p_thread;
      END IF;
    END IF;
  ELSIF p_action = 'reply' THEN
    IF p_body IS NULL OR char_length(btrim(p_body)) NOT BETWEEN 1 AND 4000 THEN
      RAISE EXCEPTION 'Invalid message' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.school_support_messages(thread_id, sender_id, sender_role, body)
      VALUES (p_thread, v_user, CASE WHEN v_admin THEN 'admin' ELSE 'owner' END, btrim(p_body));
    UPDATE public.school_support_threads SET updated_at = clock_timestamp(),
      status = CASE WHEN v_admin THEN 'answered' ELSE 'waiting' END,
      admin_unread = NOT v_admin, owner_unread = v_admin WHERE id = p_thread;
  ELSIF p_action = 'close' THEN
    IF NOT v_admin THEN RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501'; END IF;
    UPDATE public.school_support_threads SET status = 'closed', updated_at = clock_timestamp(),
      owner_unread = true, admin_unread = false WHERE id = p_thread;
  ELSE
    RAISE EXCEPTION 'Unknown action' USING ERRCODE = '22023';
  END IF;
  RETURN p_thread;
END;
$$;
REVOKE ALL ON FUNCTION public.school_support_action(text,uuid,uuid,text,text,timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.school_support_action(text,uuid,uuid,text,text,timestamptz) TO authenticated;
