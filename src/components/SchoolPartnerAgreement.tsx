import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

type Agreement = {
  school_name: string;
  address: string;
  email: string;
  version: string;
  agreement_text: string;
  privacy_text: string;
  expires_at: string;
};

const fieldClass = 'mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2';
const buttonClass = 'rounded-xl bg-teal-700 px-5 py-3 font-semibold text-white disabled:opacity-50';
const invalidLink = 'Ο σύνδεσμος έχει λήξει, έχει χρησιμοποιηθεί ή έχει αντικατασταθεί. Επικοινωνήστε με το Book a Class.';

export function SchoolPartnerAgreement() {
  const [token] = useState(() => window.location.hash.slice(1));
  const [agreement, setAgreement] = useState<Agreement>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [acceptance, setAcceptance] = useState({ name: '', role: '', terms: false, privacy: false, authorized: false });
  const [saved, setSaved] = useState<{ accepted_at: string; copy_sent: boolean }>();
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    if (!/^[a-f0-9]{64}$/.test(token)) {
      setLoading(false);
      setError(invalidLink);
      return;
    }
    void supabase.functions.invoke('school-partner-agreement', { body: { action: 'view', token } })
      .then(({ data, error: requestError }) => {
        if (!active) return;
        if (requestError) setError('Η φόρτωση απέτυχε. Ανοίξτε ξανά τον σύνδεσμο από το email σας.');
        else if (!data || data.error) setError(invalidLink);
        else setAgreement(data as Agreement);
        setLoading(false);
      });
    return () => { active = false; };
  }, [token]);

  const canAccept = acceptance.name.trim().length >= 2 && acceptance.role.trim().length >= 2
    && acceptance.terms && acceptance.privacy && acceptance.authorized;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canAccept || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const { data, error: requestError } = await supabase.functions.invoke('school-partner-agreement', {
        body: { action: 'accept', token, acceptance },
      });
      if (requestError) setError('Η επιβεβαίωση απέτυχε. Δοκιμάστε ξανά ή επικοινωνήστε με το Book a Class.');
      else if (data?.accepted_at) setSaved(data);
      else if (data?.error === 'unavailable') {
        setAgreement(undefined);
        setError(invalidLink);
      } else setError('Ελέγξτε τα στοιχεία και τις δηλώσεις αποδοχής.');
    } finally {
      setBusy(false);
      submitting.current = false;
    }
  };

  return (
    <main lang="el" className="min-h-screen bg-stone-100 px-4 py-10 text-stone-900">
      <div className="mx-auto max-w-3xl space-y-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-8">
        <p className="font-semibold text-teal-700">Book a Class</p>
        <h1 className="text-2xl font-bold">Ολοκλήρωση καταχώρισης σχολής</h1>
        {loading && <p role="status">Φόρτωση συμφωνητικού…</p>}
        {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-rose-800">{error}</p>}
        {saved && (
          <div role="status" className="rounded-lg bg-teal-50 p-4">
            <p className="font-semibold">Η αποδοχή του συμφωνητικού καταγράφηκε.</p>
            <p>{saved.copy_sent ? 'Στείλαμε αντίγραφο στο email της σχολής.' : 'Η αποστολή του αντιγράφου εκκρεμεί. Μπορείτε να αποθηκεύσετε το κείμενο σε PDF από την εκτύπωση.'}</p>
            <button type="button" onClick={() => window.print()} className="mt-2 font-semibold text-teal-800 underline">Εκτύπωση συμφωνητικού</button>
          </div>
        )}
        {agreement && (
          <>
            <p>{agreement.school_name} · {agreement.address} · {agreement.email}</p>
            <section className="rounded-xl border border-stone-200 bg-stone-50 p-4">
              <h2 className="font-semibold">Οικονομικοί όροι συνεργασίας</h2>
              <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
                <div><dt>Κόστος καταχώρισης</dt><dd className="font-bold">0,00 €</dd></div>
                <div><dt>Μηνιαία συνδρομή</dt><dd className="font-bold">0,00 €</dd></div>
                <div><dt>Προμήθεια πρώτου μήνα ανά νέο μαθητή</dt><dd className="font-bold">15%</dd></div>
              </dl>
            </section>
            <section id="agreement-terms" aria-labelledby="agreement-heading">
              <h2 id="agreement-heading" className="font-semibold">Ιδιωτικό συμφωνητικό · {agreement.version}</h2>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed">{agreement.agreement_text.trim()}</p>
            </section>
            <section id="agreement-privacy" aria-labelledby="privacy-heading">
              <h2 id="privacy-heading" className="font-semibold">Ενημέρωση απορρήτου</h2>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed">{agreement.privacy_text.trim()}</p>
            </section>
            {!saved && (
              <form onSubmit={submit} className="space-y-4 border-t border-stone-200 pt-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label>Ονοματεπώνυμο εκπροσώπου
                    <input className={fieldClass} autoComplete="name" required maxLength={160} value={acceptance.name} onChange={(e) => setAcceptance({ ...acceptance, name: e.target.value })} />
                  </label>
                  <label>Ιδιότητα εκπροσώπου
                    <input className={fieldClass} autoComplete="organization-title" required maxLength={120} value={acceptance.role} onChange={(e) => setAcceptance({ ...acceptance, role: e.target.value })} />
                  </label>
                </div>
                {([
                  ['terms', 'Έχω διαβάσει και αποδέχομαι τους όρους συνεργασίας και την προμήθεια 15% στον πρώτο μήνα κάθε νέου μαθητή που αποδίδεται στο Book a Class.'],
                  ['privacy', 'Έχω λάβει γνώση της ενημέρωσης απορρήτου.'],
                  ['authorized', 'Δηλώνω ότι είμαι νόμιμος εκπρόσωπος ή έχω εξουσιοδότηση να συνάψω τη συμφωνία για λογαριασμό της σχολής.'],
                ] as const).map(([field, label]) => (
                  <label key={field} className="flex items-start gap-3 text-sm">
                    <input type="checkbox" className="mt-1 accent-teal-700" required checked={acceptance[field]} onChange={(e) => setAcceptance({ ...acceptance, [field]: e.target.checked })} />
                    <span>{label}</span>
                  </label>
                ))}
                <button type="submit" className={buttonClass} disabled={!canAccept || busy}>
                  {busy ? 'Καταχώριση αποδοχής…' : 'Αποδοχή συμφωνητικού'}
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </main>
  );
}
