BEGIN;

ALTER TABLE public.pre_registrations ADD COLUMN IF NOT EXISTS rejected_at timestamptz;

CREATE TABLE public.school_agreement_versions (
  version text PRIMARY KEY,
  agreement_text text NOT NULL,
  privacy_text text NOT NULL,
  commission_percent numeric NOT NULL DEFAULT 15 CHECK (commission_percent = 15),
  vat_terms text,
  attribution_days integer CHECK (attribution_days > 0),
  payment_deadline_days integer CHECK (payment_deadline_days > 0),
  approved_at timestamptz,
  CHECK (approved_at IS NULL OR (
    nullif(btrim(vat_terms), '') IS NOT NULL AND attribution_days IS NOT NULL
    AND payment_deadline_days IS NOT NULL AND btrim(agreement_text) <> '' AND btrim(privacy_text) <> ''
  ))
);

CREATE FUNCTION public.format_approved_school_agreement() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.approved_at IS NOT NULL THEN
    NEW.agreement_text := concat(btrim(NEW.agreement_text), E'\n\nΟριστικοί οικονομικοί όροι\n',
      'Μεταχείριση ΦΠΑ: ', btrim(NEW.vat_terms), E'\n',
      'Παράθυρο απόδοσης από την ημερομηνία του δοκιμαστικού: ', NEW.attribution_days, E' ημέρες\n',
      'Προθεσμία πληρωμής από την έκδοση του παραστατικού: ', NEW.payment_deadline_days, ' ημέρες');
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER format_approved_school_agreement BEFORE INSERT
  ON public.school_agreement_versions FOR EACH ROW EXECUTE FUNCTION public.format_approved_school_agreement();

CREATE TABLE public.school_agreement_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES public.pre_registrations(id),
  version text NOT NULL REFERENCES public.school_agreement_versions(version),
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  email text NOT NULL,
  school_name text NOT NULL,
  address text NOT NULL,
  issued_by uuid NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL DEFAULT (clock_timestamp() + interval '72 hours'),
  revoked_at timestamptz,
  delivery text NOT NULL DEFAULT 'sending' CHECK (delivery IN ('sending', 'sent', 'failed'))
);
CREATE INDEX school_agreement_invitation_application_idx
  ON public.school_agreement_invitations(application_id, issued_at DESC);

CREATE TABLE public.school_agreement_acceptances (
  application_id uuid PRIMARY KEY REFERENCES public.pre_registrations(id),
  invitation_id uuid NOT NULL UNIQUE REFERENCES public.school_agreement_invitations(id),
  version text NOT NULL REFERENCES public.school_agreement_versions(version),
  agreement_text text NOT NULL,
  privacy_text text NOT NULL,
  commission_percent numeric NOT NULL,
  school_name text NOT NULL,
  address text NOT NULL,
  email text NOT NULL,
  representative text NOT NULL,
  representative_role text NOT NULL,
  terms_accepted boolean NOT NULL CHECK (terms_accepted),
  privacy_acknowledged boolean NOT NULL CHECK (privacy_acknowledged),
  authorized_representative boolean NOT NULL CHECK (authorized_representative),
  accepted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  user_agent text NOT NULL
);

CREATE TABLE public.school_agreement_receipts (
  application_id uuid PRIMARY KEY REFERENCES public.school_agreement_acceptances(application_id),
  attempted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  attempts integer NOT NULL DEFAULT 1,
  delivery text NOT NULL CHECK (delivery IN ('sending', 'sent', 'failed'))
);

-- Existing store IDs retain their publication eligibility.
CREATE TABLE public.school_agreement_legacy_stores (
  store_id uuid PRIMARY KEY REFERENCES public.stores(id) ON DELETE CASCADE
);
INSERT INTO public.school_agreement_legacy_stores SELECT id FROM public.stores;

CREATE POLICY admin_insert_school_application ON public.pre_registrations FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() AND role = 'store' AND email_status = 'skipped'
    AND approved_at IS NULL AND rejected_at IS NULL AND store_id IS NULL);

CREATE TABLE public.school_agreement_publications (
  application_id uuid PRIMARY KEY REFERENCES public.school_agreement_acceptances(application_id),
  store_id uuid NOT NULL UNIQUE REFERENCES public.stores(id) ON DELETE CASCADE
);

DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'school_agreement_versions', 'school_agreement_invitations', 'school_agreement_acceptances',
    'school_agreement_receipts', 'school_agreement_legacy_stores', 'school_agreement_publications'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated, service_role', table_name);
  END LOOP;
  GRANT SELECT ON public.school_agreement_acceptances TO service_role;
  GRANT SELECT, INSERT, UPDATE ON public.school_agreement_receipts TO service_role;
  GRANT UPDATE (delivery) ON public.school_agreement_invitations TO service_role;
  GRANT SELECT (id) ON public.school_agreement_invitations TO service_role;
END;
$$;

CREATE FUNCTION public.prevent_school_agreement_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Agreement records are immutable';
END;
$$;
CREATE TRIGGER immutable_school_agreement_version BEFORE UPDATE OR DELETE
  ON public.school_agreement_versions FOR EACH ROW EXECUTE FUNCTION public.prevent_school_agreement_mutation();
CREATE TRIGGER immutable_school_agreement_acceptance BEFORE UPDATE OR DELETE
  ON public.school_agreement_acceptances FOR EACH ROW EXECUTE FUNCTION public.prevent_school_agreement_mutation();

INSERT INTO public.school_agreement_versions(version, agreement_text, privacy_text)
VALUES ('el-draft-1', $draft$
ΣΧΕΔΙΟ ΠΡΟΣ ΝΟΜΙΚΟ ΕΛΕΓΧΟ — Ιδιωτικό συμφωνητικό συνεργασίας σχολών

1. Μέρη και αντικείμενο
Ο φορέας του Book a Class [πλήρη εταιρικά στοιχεία] παρέχει στη συνεργαζόμενη σχολή προβολή της καταχώρισής της και δυνατότητα παραπομπής ενδιαφερόμενων μαθητών. Η καταχώριση είναι δωρεάν και η μηνιαία συνδρομή είναι 0,00 €.

2. Προμήθεια
Για κάθε νέο μαθητή που αποδίδεται στο Book a Class, η σχολή οφείλει προμήθεια 15% επί των διδάκτρων του πρώτου μήνα φοίτησης του συγκεκριμένου μαθητή. Ο κανόνας εφαρμόζεται αυτοτελώς για κάθε μαθητή. Περιλαμβάνει τόσο τις απευθείας εγγραφές από την πλατφόρμα όσο και τις εγγραφές που προκύπτουν από δοκιμαστικό μέσω της πλατφόρμας εντός του συμφωνημένου παραθύρου απόδοσης. Το δωρεάν δοκιμαστικό καθαυτό έχει μηδενική προμήθεια. Για τους επόμενους μήνες του ίδιου μαθητή η προμήθεια είναι μηδενική.

3. Απόδοση εγγραφών και ενημέρωση
Η σχολή ενημερώνει το Book a Class για τις εγγραφές που προκύπτουν από τεκμηριωμένες παραπομπές, με τα ελάχιστα αναγκαία στοιχεία για την αντιστοίχιση. Η ολοκλήρωση της εγγραφής ή πληρωμής απευθείας στη σχολή δεν αίρει την προμήθεια όταν πληρούνται οι συμφωνημένοι κανόνες απόδοσης.

4. Εκκαθάριση
Με βάση τις αποδιδόμενες εγγραφές εκδίδεται το αντίστοιχο παραστατικό. Εκκρεμούν προς έγκριση η μεταχείριση ΦΠΑ, το παράθυρο απόδοσης σε ημέρες και η προθεσμία πληρωμής από την έκδοση του παραστατικού. Τα στοιχεία αυτά συμπληρώνονται στο τελικό κείμενο πριν από οποιαδήποτε αποστολή.

5. Καταχώριση και αποδοχή
Η σχολή παρέχει ακριβή στοιχεία καταχώρισης και εξουσιοδοτεί το Book a Class να προβάλλει τα στοιχεία που προορίζονται για δημοσίευση. Ο εκπρόσωπος αποδέχεται ηλεκτρονικά τη συγκεκριμένη έκδοση του συμφωνητικού και λαμβάνει αντίγραφο στο email της σχολής.

6. Λήξη συνεργασίας
Κάθε μέρος μπορεί να ζητήσει γραπτώς τη λήξη της συνεργασίας και την απόσυρση της καταχώρισης. Η λήξη δεν διαγράφει προμήθειες που έχουν ήδη προκύψει σύμφωνα με τους όρους του συμφωνητικού.
$draft$, $privacy$
Ενημέρωση απορρήτου συνεργασίας — σχέδιο προς έγκριση

Το Book a Class τηρεί το email της σχολής, το όνομα και την ιδιότητα του εκπροσώπου, τις δηλώσεις και τον χρόνο αποδοχής, την έκδοση του συμφωνητικού και το τεχνικό στοιχείο του προγράμματος περιήγησης για τη διαχείριση της συνεργασίας και την τεκμηρίωση της αποδοχής. Πριν από την ενεργοποίηση συμπληρώνονται τα στοιχεία υπευθύνου επεξεργασίας, οι σκοποί και βάσεις, οι αποδέκτες, οι χρόνοι τήρησης και οι τρόποι άσκησης δικαιωμάτων.
$privacy$);

CREATE FUNCTION public.issue_school_agreement(p_application uuid, p_admin uuid, p_email text, p_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  application public.pre_registrations%ROWTYPE;
  agreement public.school_agreement_versions%ROWTYPE;
  invitation public.school_agreement_invitations%ROWTYPE;
BEGIN
  SELECT * INTO application FROM public.pre_registrations WHERE id = p_application FOR UPDATE;
  IF NOT FOUND OR application.role IS DISTINCT FROM 'store' OR application.rejected_at IS NOT NULL
    OR application.approved_at IS NOT NULL OR lower(btrim(application.email)) IS DISTINCT FROM p_email
    OR nullif(btrim(application.name), '') IS NULL OR nullif(btrim(application.address), '') IS NULL
    OR EXISTS (SELECT 1 FROM public.school_agreement_acceptances WHERE application_id = p_application) THEN
    RETURN jsonb_build_object('error', 'unavailable');
  END IF;
  SELECT * INTO agreement FROM public.school_agreement_versions
    WHERE approved_at <= clock_timestamp() ORDER BY approved_at DESC, version DESC LIMIT 1;
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'draft'); END IF;
  IF EXISTS (
    SELECT 1 FROM public.school_agreement_invitations
    WHERE application_id = p_application AND revoked_at IS NULL AND delivery = 'sending'
      AND issued_at > clock_timestamp() - interval '1 minute'
  ) THEN RETURN jsonb_build_object('error', 'sending'); END IF;
  UPDATE public.school_agreement_invitations SET revoked_at = clock_timestamp()
    WHERE application_id = p_application AND revoked_at IS NULL;
  INSERT INTO public.school_agreement_invitations
    (application_id, version, token_hash, email, school_name, address, issued_by)
    VALUES (p_application, agreement.version, p_hash, p_email, btrim(application.name), btrim(application.address), p_admin)
    RETURNING * INTO invitation;
  RETURN jsonb_build_object('id', invitation.id, 'expires_at', invitation.expires_at);
END;
$$;

CREATE FUNCTION public.redeem_school_agreement(p_hash text, p_accept jsonb, p_agent text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  invitation public.school_agreement_invitations%ROWTYPE;
  application public.pre_registrations%ROWTYPE;
  agreement public.school_agreement_versions%ROWTYPE;
  acceptance public.school_agreement_acceptances%ROWTYPE;
BEGIN
  SELECT * INTO invitation FROM public.school_agreement_invitations WHERE token_hash = p_hash;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT * INTO application FROM public.pre_registrations WHERE id = invitation.application_id FOR UPDATE;
  SELECT * INTO invitation FROM public.school_agreement_invitations WHERE token_hash = p_hash;
  IF invitation.revoked_at IS NOT NULL OR invitation.expires_at <= clock_timestamp()
    OR application.role IS DISTINCT FROM 'store' OR application.rejected_at IS NOT NULL
    OR application.approved_at IS NOT NULL OR lower(btrim(application.email)) IS DISTINCT FROM invitation.email
    OR btrim(application.name) IS DISTINCT FROM invitation.school_name
    OR btrim(application.address) IS DISTINCT FROM invitation.address
    OR EXISTS (SELECT 1 FROM public.school_agreement_acceptances WHERE application_id = application.id) THEN
    RETURN NULL;
  END IF;
  SELECT * INTO STRICT agreement FROM public.school_agreement_versions WHERE version = invitation.version;
  IF p_accept IS NULL THEN
    RETURN jsonb_build_object('version', agreement.version, 'agreement_text', agreement.agreement_text,
      'privacy_text', agreement.privacy_text, 'school_name', invitation.school_name, 'address', invitation.address,
      'email', invitation.email, 'expires_at', invitation.expires_at);
  END IF;
  IF NOT (p_accept @> '{"terms":true,"privacy":true,"authorized":true}'::jsonb)
    OR coalesce(char_length(btrim(p_accept->>'name')), 0) NOT BETWEEN 2 AND 160
    OR coalesce(char_length(btrim(p_accept->>'role')), 0) NOT BETWEEN 2 AND 120 THEN
    RETURN jsonb_build_object('error', 'invalid');
  END IF;
  INSERT INTO public.school_agreement_acceptances (
    application_id, invitation_id, version, agreement_text, privacy_text, commission_percent, school_name, address,
    email, representative, representative_role, terms_accepted, privacy_acknowledged, authorized_representative, user_agent
  ) VALUES (
    application.id, invitation.id, agreement.version, agreement.agreement_text, agreement.privacy_text,
    agreement.commission_percent, invitation.school_name, invitation.address, invitation.email,
    btrim(p_accept->>'name'), btrim(p_accept->>'role'), true, true, true, left(coalesce(p_agent, ''), 500)
  ) RETURNING * INTO acceptance;
  RETURN to_jsonb(acceptance);
END;
$$;

CREATE FUNCTION public.admin_school_agreement(p_application uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE result jsonb;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501'; END IF;
  SELECT jsonb_build_object(
    'ready', EXISTS (SELECT 1 FROM public.school_agreement_versions WHERE approved_at <= clock_timestamp()),
    'invitation', (
      SELECT jsonb_build_object('email', i.email, 'issued_at', i.issued_at, 'issued_by', i.issued_by,
        'expires_at', i.expires_at, 'delivery', i.delivery, 'revoked_at', i.revoked_at)
      FROM public.school_agreement_invitations i WHERE i.application_id = r.id ORDER BY i.issued_at DESC LIMIT 1
    ),
    'acceptance', to_jsonb(a), 'receipt', to_jsonb(receipt),
    'can_publish', a.application_id IS NOT NULL AND a.email = lower(btrim(r.email))
      AND a.school_name = btrim(r.name) AND a.address = btrim(r.address)
  ) INTO result
  FROM public.pre_registrations r
  LEFT JOIN public.school_agreement_acceptances a ON a.application_id = r.id
  LEFT JOIN public.school_agreement_receipts receipt ON receipt.application_id = r.id
  WHERE r.id = p_application AND r.role = 'store';
  RETURN result;
END;
$$;

CREATE FUNCTION public.claim_school_agreement_receipt(p_application uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.school_agreement_receipts(application_id, delivery)
    VALUES (p_application, 'sending')
  ON CONFLICT (application_id) DO UPDATE SET delivery = 'sending', attempted_at = clock_timestamp(),
    attempts = public.school_agreement_receipts.attempts + 1
  WHERE public.school_agreement_receipts.delivery = 'failed'
    OR (public.school_agreement_receipts.delivery = 'sending'
      AND public.school_agreement_receipts.attempted_at < clock_timestamp() - interval '5 minutes');
  RETURN FOUND;
END;
$$;

CREATE FUNCTION public.require_school_agreement_for_publication()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.published_at IS NULL THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM public.school_agreement_legacy_stores WHERE store_id = NEW.id) THEN RETURN NEW; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.school_agreement_publications p
    JOIN public.school_agreement_acceptances a ON a.application_id = p.application_id
    WHERE p.store_id = NEW.id
      AND a.email = lower(btrim(NEW.email)) AND a.school_name = btrim(NEW.name) AND a.address = btrim(NEW.address)
  ) THEN
    RAISE EXCEPTION 'An accepted partner agreement is required to publish this school' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER require_school_agreement_for_publication BEFORE INSERT OR UPDATE OF published_at ON public.stores
  FOR EACH ROW EXECUTE FUNCTION public.require_school_agreement_for_publication();

CREATE OR REPLACE FUNCTION public.publish_school_application(application_id uuid, school_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  target_application ALIAS FOR $1;
  target_school ALIAS FOR $2;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501'; END IF;
  PERFORM 1 FROM public.pre_registrations WHERE id = target_application FOR UPDATE;
  IF (public.admin_school_agreement(target_application)->>'can_publish')::boolean IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'An accepted agreement matching the application is required';
  END IF;
  UPDATE public.pre_registrations SET approved_at = coalesce(approved_at, clock_timestamp()), store_id = target_school
    WHERE id = target_application AND role = 'store' AND rejected_at IS NULL
      AND (store_id IS NULL OR store_id = target_school);
  IF NOT FOUND THEN RAISE EXCEPTION 'School application is missing or unavailable'; END IF;
  INSERT INTO public.school_agreement_publications AS existing (application_id, store_id)
    VALUES (target_application, target_school)
  ON CONFLICT ON CONSTRAINT school_agreement_publications_pkey DO UPDATE SET store_id = EXCLUDED.store_id
    WHERE existing.store_id = EXCLUDED.store_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'This agreement is already linked to a different school'; END IF;
  UPDATE public.stores SET published_at = coalesce(published_at, clock_timestamp())
    WHERE id = target_school AND EXISTS (
      SELECT 1 FROM public.pre_registrations r WHERE r.id = target_application
      AND lower(btrim(r.email)) = lower(btrim(stores.email)) AND btrim(r.name) = btrim(stores.name)
      AND btrim(r.address) = btrim(stores.address)
    );
  IF NOT FOUND THEN RAISE EXCEPTION 'School does not match the application'; END IF;
END;
$$;

-- Prepare and publish under the application lock so simultaneous attempts cannot
-- create two schools or leave unpublished rows when any write fails.
CREATE FUNCTION public.approve_school_partner_application(
  p_application uuid, p_proposed_store uuid, p_location jsonb, p_classes jsonb
)
RETURNS jsonb LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  application public.pre_registrations%ROWTYPE;
  school public.stores%ROWTYPE;
  reused boolean;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501'; END IF;
  SELECT * INTO application FROM public.pre_registrations WHERE id = p_application FOR UPDATE;
  IF NOT FOUND OR application.role IS DISTINCT FROM 'store' OR application.rejected_at IS NOT NULL
    OR (public.admin_school_agreement(p_application)->>'can_publish')::boolean IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'An accepted agreement matching the application is required';
  END IF;
  IF application.approved_at IS NOT NULL AND application.store_id IS NOT NULL THEN
    RETURN jsonb_build_object('location_known', true);
  END IF;
  SELECT * INTO school FROM public.stores s
    WHERE s.name = btrim(application.name) AND lower(btrim(s.email)) = lower(btrim(application.email))
      AND s.address = btrim(application.address) AND s.area = coalesce(application.area, '')
    ORDER BY s.created_at ASC, s.id ASC LIMIT 1 FOR UPDATE;
  reused := FOUND;
  IF NOT reused THEN
    INSERT INTO public.stores (
      id, name, description, category, area, address, phone, email, image_url, photo_url_1, photo_url_2,
      school_manager, disability_access, accessibility_info, rate_info, weekly_schedule, latitude, longitude, geocoded_at
    ) VALUES (
      p_proposed_store, btrim(application.name), btrim(coalesce(application.description, '')),
      coalesce(nullif(application.category, ''), p_location->>'fallback_category'), coalesce(application.area, ''),
      btrim(application.address), coalesce(application.phone, ''), application.email,
      p_location->>'image_url', p_location->>'photo_url_1', p_location->>'photo_url_2',
      application.school_manager, coalesce(application.disability_access, false), application.accessibility_info,
      application.rate_info, application.weekly_schedule, (p_location->>'latitude')::double precision,
      (p_location->>'longitude')::double precision,
      CASE WHEN p_location->>'latitude' IS NOT NULL AND p_location->>'longitude' IS NOT NULL THEN clock_timestamp() END
    ) RETURNING * INTO school;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.classes c WHERE c.store_id = school.id) THEN
    INSERT INTO public.classes (
      store_id, schedule_key, schedule_ages, schedule_cost, schedule_availability, title, description,
      category, instructor, age_min, age_max, price_eur, duration_minutes, capacity, weekly_schedule, image_url
    )
    SELECT school.id, replace(c.schedule_key, p_proposed_store::text, school.id::text), c.schedule_ages,
      c.schedule_cost, c.schedule_availability, c.title, c.description, c.category, c.instructor,
      c.age_min, c.age_max, c.price_eur, c.duration_minutes, c.capacity, c.weekly_schedule, c.image_url
    FROM jsonb_populate_recordset(NULL::public.classes, p_classes) c;
  END IF;
  PERFORM public.publish_school_application(p_application, school.id);
  RETURN jsonb_build_object('location_known', reused OR school.geocoded_at IS NOT NULL);
END;
$$;

REVOKE ALL ON FUNCTION public.issue_school_agreement(uuid, uuid, text, text),
  public.redeem_school_agreement(text, jsonb, text), public.claim_school_agreement_receipt(uuid),
  public.admin_school_agreement(uuid), public.require_school_agreement_for_publication(),
  public.prevent_school_agreement_mutation(), public.format_approved_school_agreement(),
  public.approve_school_partner_application(uuid, uuid, jsonb, jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.issue_school_agreement(uuid, uuid, text, text),
  public.redeem_school_agreement(text, jsonb, text), public.claim_school_agreement_receipt(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_school_agreement(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_school_partner_application(uuid, uuid, jsonb, jsonb) TO authenticated;

COMMIT;
