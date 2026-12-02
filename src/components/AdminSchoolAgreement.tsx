import { useCallback, useEffect, useState } from 'react';
import { supabase, type PreRegistration } from '@/lib/supabase';

type Summary = {
  ready: boolean;
  can_publish: boolean;
  invitation: { email: string; issued_at: string; expires_at: string; delivery: string; revoked_at: string | null } | null;
  acceptance: {
    version: string;
    agreement_text: string;
    privacy_text: string;
    representative: string;
    representative_role: string;
    email: string;
    accepted_at: string;
    commission_percent: number;
    invitation_id: string;
    user_agent: string;
  } | null;
  receipt: { delivery: string; attempted_at: string; attempts: number } | null;
};

const button = 'rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-semibold disabled:opacity-50';
const formatDate = (time: string) => new Date(time).toLocaleString('el-GR', {
  timeZone: 'Europe/Athens', dateStyle: 'medium', timeStyle: 'short',
});

export function AdminSchoolAgreement({ request, onPublishEligibility, archived = false }: {
  request: PreRegistration;
  onPublishEligibility?: (eligible: boolean) => void;
  archived?: boolean;
}) {
  const [summary, setSummary] = useState<Summary>();
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    const { data, error: requestError } = await supabase.rpc('admin_school_agreement', { p_application: request.id });
    if (requestError) {
      setSummary(undefined);
      setError('Η κατάσταση του συμφωνητικού δεν ήταν διαθέσιμη.');
    } else {
      setSummary(data as Summary);
    }
    onPublishEligibility?.(!requestError && data?.can_publish === true);
  }, [request.id, onPublishEligibility]);

  useEffect(() => {
    void refresh();
    if (archived) return;
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 30_000);
    return () => window.clearInterval(timer);
  }, [archived, refresh]);

  const perform = async (action: 'invite' | 'retry_copy') => {
    setBusy(true);
    setError('');
    try {
      const { data, error: requestError } = await supabase.functions.invoke('school-partner-agreement', {
        body: { action, applicationId: request.id, email: request.email, verified },
      });
      if (requestError || data?.error || data?.delivery === 'failed' || data?.copy_sent === false) {
        setError(data?.error === 'draft' ? 'Απαιτείται εγκεκριμένη έκδοση του συμφωνητικού.' : 'Η αποστολή δεν επιβεβαιώθηκε.');
      }
      if (action === 'invite') setVerified(false);
    } finally {
      await refresh();
      setBusy(false);
    }
  };

  if (archived && !summary?.acceptance && !error) return null;
  const invitation = summary?.invitation;
  const acceptance = summary?.acceptance;
  const expired = invitation && (invitation.revoked_at || Date.parse(invitation.expires_at) <= Date.now());
  const status = acceptance ? 'Αποδεκτό συμφωνητικό'
    : expired ? 'Η πρόσκληση έχει λήξει ή ανακληθεί'
    : invitation?.delivery === 'sent' ? 'Αναμονή αποδοχής'
    : invitation?.delivery === 'failed' ? 'Αποτυχία αποστολής πρόσκλησης'
    : invitation?.delivery === 'sending' ? 'Η αποστολή πρόσκλησης εκκρεμεί'
    : summary ? 'Εκκρεμεί συμφωνητικό' : 'Έλεγχος συμφωνητικού…';
  return (
    <section lang="el" className="mt-4 space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-3 text-sm text-stone-800">
      {archived && <h3 className="font-bold">{request.name}</h3>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">{status}</p>
        <button type="button" className={button} disabled={busy} onClick={() => { setError(''); void refresh(); }}>Ανανέωση κατάστασης</button>
      </div>
      {error && <p role="alert" className="text-rose-700">{error}</p>}
      {invitation && <p>{invitation.email} · Πρόσκληση {formatDate(invitation.issued_at)} · Λήξη {formatDate(invitation.expires_at)}</p>}
      {summary && !acceptance && !archived && (summary.ready ? (
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1 accent-teal-700" checked={verified} onChange={(e) => setVerified(e.target.checked)} />
            <span>Έχω επαληθεύσει ανεξάρτητα ότι το {request.email} ανήκει στη σχολή.</span>
          </label>
          <button type="button" className={button} disabled={busy || !verified} onClick={() => void perform('invite')}>
            {invitation ? 'Αποστολή νέας πρόσκλησης' : 'Αποστολή συμφωνητικού'}
          </button>
          {invitation && !expired && <p className="text-xs">Η νέα πρόσκληση ακυρώνει τον προηγούμενο σύνδεσμο.</p>}
        </div>
      ) : <p>Η αποστολή θα ενεργοποιηθεί όταν εγκριθεί η τελική έκδοση των όρων.</p>)}
      {acceptance && (
        <>
          <p>{acceptance.representative} · {acceptance.representative_role} · {acceptance.email} · {formatDate(acceptance.accepted_at)}</p>
          <p>Έκδοση {acceptance.version} · Προμήθεια {acceptance.commission_percent}% · Μηνιαία συνδρομή 0,00 €</p>
          {!summary.can_publish && !archived && <p role="alert">Τα τρέχοντα στοιχεία της σχολής διαφέρουν από τα στοιχεία κατά την αποδοχή.</p>}
          <details>
            <summary className="cursor-pointer font-semibold">Προβολή συμφωνητικού και στοιχείων αποδοχής</summary>
            <p className="mt-2">Καταγράφηκαν και οι τρεις δηλώσεις αποδοχής. Αναγνωριστικό πρόσκλησης {acceptance.invitation_id}.</p>
            {acceptance.user_agent && <p className="break-all text-xs">{acceptance.user_agent}</p>}
            <p className="mt-3 whitespace-pre-wrap break-words">{acceptance.agreement_text.trim()}</p>
            <p className="mt-3 whitespace-pre-wrap break-words">{acceptance.privacy_text.trim()}</p>
          </details>
          {summary.receipt?.delivery === 'sent' ? <p>Το αντίγραφο εστάλη στη σχολή.</p> : (
            <button type="button" className={button} disabled={busy} onClick={() => void perform('retry_copy')}>Επανάληψη αποστολής αντιγράφου</button>
          )}
        </>
      )}
    </section>
  );
}
