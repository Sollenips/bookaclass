import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Mail, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { includesSearch, normalizeSearch } from '@/lib/classSearch';
import { reminderTemplates } from '@/lib/reminderTemplates';

type Recipient = { store_id: string; email: string; school_name: string };
type Owner = { store_id: string; email: string | null };
type School = { id: string; name: string };
type Delivery = { id: string; email: string; school_name: string; status: string };
type History = Delivery & { created_at: string; sent_at: string | null; batch: { subject: string } | null };

export function AdminSchoolReminders({ owners, schools, el }: { owners: Owner[]; schools: School[]; el: boolean }) {
  const [open, setOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const [history, setHistory] = useState<History[] | null>(null);
  const [historyError, setHistoryError] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const recipients = useMemo(() => {
    const names = new Map(schools.map(s => [s.id, s.name]));
    const unique = new Map<string, Recipient>();
    for (const owner of owners) {
      const email = owner.email?.trim().toLowerCase();
      if (email && names.has(owner.store_id) && !unique.has(email)) unique.set(email, { store_id: owner.store_id, email, school_name: names.get(owner.store_id)! });
    }
    return [...unique.values()].sort((a, b) => a.school_name.localeCompare(b.school_name, el ? 'el' : 'en'));
  }, [owners, schools, el]);
  useEffect(() => {
    if (!showHistory) return;
    let active = true;
    void supabase.from('school_owner_reminder_deliveries')
      .select('id,email,school_name,status,created_at,sent_at,batch:school_owner_reminder_batches(subject)')
      .order('created_at', { ascending: false }).limit(50).then(({ data, error }) => {
        if (active) { setHistoryError(Boolean(error)); if (!error) setHistory(data as unknown as History[]); }
      });
    return () => { active = false; };
  }, [showHistory, revision]);
  const status = (value: string) => value === 'sent' ? (el ? 'Στάλθηκε' : 'Sent') : value === 'pending'
    ? (el ? 'Εκκρεμεί' : 'Pending') : (el ? 'Εκκρεμεί επιβεβαίωση αποστολής' : 'Delivery confirmation pending');
  return <div className="mb-4 rounded-xl border border-teal-200 bg-teal-50/60 p-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="flex items-center gap-2 text-sm font-semibold text-teal-950"><Mail aria-hidden="true" className="h-4 w-4" />{el ? 'Υπενθυμίσεις προς σχολές' : 'School reminders'}</h3>
        <p className="mt-1 text-xs text-stone-600">{el ? 'Διάλεξε ένα έτοιμο μήνυμα, κάνε τις αλλαγές σου και στείλε το ξεχωριστά σε κάθε ιδιοκτήτη.' : 'Choose a template, edit the message and send a separate email to each owner.'}</p></div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => { setShowHistory(!showHistory); setRevision(n => n + 1); }} className="rounded-lg border border-teal-200 bg-white px-3 py-2 text-sm text-teal-800">{el ? 'Ιστορικό αποστολών' : 'Delivery history'}</button>
        <button type="button" disabled={!recipients.length} onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><Mail aria-hidden="true" className="h-4 w-4" />{el ? 'Νέα υπενθύμιση' : 'New reminder'}</button>
      </div>
    </div>
    {showHistory && <div className="mt-3 space-y-2 border-t border-teal-100 pt-3 text-xs">
      {historyError ? <p role="alert">{el ? 'Δεν φορτώθηκε το ιστορικό. Πάτησε ξανά «Ιστορικό αποστολών» για επανάληψη.' : 'Could not load history. Open delivery history again to retry.'}</p>
        : history === null ? <p role="status">{el ? 'Φόρτωση…' : 'Loading…'}</p>
        : !history.length ? <p>{el ? 'Δεν έχουν καταγραφεί υπενθυμίσεις.' : 'No reminders recorded.'}</p>
        : history.map(row => <div key={row.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-white p-2">
          <div className="min-w-0"><p className="font-semibold">{row.school_name} · <span className="break-all font-normal">{row.email}</span></p><p>{row.batch?.subject}</p></div>
          <div><p className="font-medium text-teal-800">{status(row.status)}</p><p>{new Date(row.sent_at ?? row.created_at).toLocaleString(el ? 'el-GR' : 'en-GB')}</p></div>
        </div>)}
    </div>}
    {open && <ReminderComposer recipients={recipients} el={el} onClose={() => { setOpen(false); setRevision(n => n + 1); }} />}
  </div>;
}

function ReminderComposer({ recipients, el, onClose }: { recipients: Recipient[]; el: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLElement>(null);
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.querySelector<HTMLSelectElement>('select')?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, []);

  const [templateKey, setTemplateKey] = useState('schedule');
  const [drafts, setDrafts] = useState<Record<string, { subject: string; body: string }>>({});
  const template = reminderTemplates.find(t => t.key === templateKey)!;
  const draft = drafts[templateKey] ?? { subject: template.subject, body: template.body };
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState(false);
  const [batchId] = useState(() => crypto.randomUUID());
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [error, setError] = useState('');
  const visible = recipients.filter(row => includesSearch(normalizeSearch(query), row.school_name, row.email));
  const targets = recipients.filter(row => selected.has(row.email));
  const [previewEmail, setPreviewEmail] = useState('');
  const preview = targets.find(row => row.email === previewEmail) ?? targets[0];
  const ready = targets.length > 0 && targets.length <= 200 && draft.subject.trim().length > 0 && !/[\r\n]/.test(draft.subject) && draft.body.trim().length > 0;
  const finished = deliveries.length > 0 && deliveries.every(row => row.status !== 'pending');
  const update = (patch: Partial<typeof draft>) => setDrafts(current => ({ ...current, [templateKey]: { ...draft, ...patch } }));
  const send = async () => {
    if (!ready || busy) return;
    setBusy(true); setLocked(true); setError('');
    try {
      const prepared = await supabase.functions.invoke('admin-school-reminders', { body: { action: 'prepare', batch_id: batchId,
        template_key: templateKey, subject: draft.subject, body: draft.body, targets: targets.map(({ store_id, email }) => ({ store_id, email })) } });
      if (prepared.error || !Array.isArray(prepared.data?.deliveries)) throw new Error('prepare');
      const jobs: Delivery[] = prepared.data.deliveries;
      setDeliveries(jobs);
      for (const job of jobs) {
        if (job.status !== 'pending') continue;
        const result = await supabase.functions.invoke('admin-school-reminders', { body: { action: 'deliver', id: job.id } });
        if (result.error || !result.data?.status) throw new Error('deliver');
        setDeliveries(current => current.map(row => row.id === job.id ? { ...row, status: result.data.status } : row));
      }
    } catch { setError(el ? 'Η διαδικασία δεν ολοκληρώθηκε. Πάτησε «Συνέχεια αποστολής» για έλεγχο και συνέχιση των εκκρεμών email.' : 'The process did not finish. Choose “Continue sending” to check and continue pending emails.'); }
    finally { setBusy(false); }
  };
  return createPortal(<div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-stone-900/40 p-3 backdrop-blur-sm sm:p-6">
    <section ref={dialog} role="dialog" aria-modal="true" aria-labelledby="reminder-title" onKeyDown={event => {
      if (event.key === 'Escape' && !busy) { event.stopPropagation(); onClose(); }
      if (event.key === 'Tab') {
        const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]')];
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    }} className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-xl">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-5 py-4"><h2 id="reminder-title" className="text-lg font-bold text-teal-950">{el ? 'Αποστολή υπενθύμισης' : 'Send reminder'}</h2><button type="button" disabled={busy} onClick={onClose} aria-label={el ? 'Κλείσιμο' : 'Close'} className="rounded-lg p-2 disabled:opacity-40"><X className="h-5 w-5" /></button></header>
      <div className="space-y-4 p-5">
        <p className="rounded-lg bg-teal-50 p-3 text-sm text-teal-900">{el ? 'Κάθε ιδιοκτήτης θα λάβει ξεχωριστό email. Το μήνυμα θα σταλεί μόνο όταν πατήσεις «Αποστολή».' : 'Each owner receives a separate email. It is sent only when you press “Send”.'}</p>
        <label className="block text-sm font-semibold">{el ? 'Έτοιμο μήνυμα' : 'Message template'}<select disabled={locked} value={templateKey} onChange={event => setTemplateKey(event.target.value)} className="mt-1 w-full rounded-lg border p-2 font-normal disabled:bg-stone-50">{reminderTemplates.map(item => <option key={item.key} value={item.key}>{el ? item.title : item.en}</option>)}</select></label>
        <p className="text-xs text-stone-600">{el ? 'Μπορείς να αλλάξεις το θέμα και το κείμενο παρακάτω. Το αρχικό έτοιμο μήνυμα παραμένει διαθέσιμο.' : 'You can edit the subject and text below. The original template stays available.'}</p>
        <fieldset disabled={locked} className="space-y-2"><legend className="text-sm font-semibold">{el ? `Παραλήπτες (${targets.length})` : `Recipients (${targets.length})`}</legend>
          <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={el ? 'Αναζήτηση σχολής ή email' : 'Search school or email'} aria-label={el ? 'Αναζήτηση παραληπτών' : 'Search recipients'} className="w-full rounded-lg border px-3 py-2 text-sm" />
          <button type="button" onClick={() => setSelected(current => { const next = new Set(current); const all = visible.every(row => next.has(row.email)); for (const row of visible) { if (all) next.delete(row.email); else next.add(row.email); } return next; })} className="text-xs font-semibold text-teal-800 underline">{el ? 'Επιλογή / αποεπιλογή όσων εμφανίζονται' : 'Select / deselect visible recipients'}</button>
          <div className="grid max-h-40 gap-2 overflow-y-auto rounded-lg border p-2 sm:grid-cols-2">{visible.map(row => <label key={row.email} className="flex min-w-0 items-start gap-2 rounded p-1 text-xs"><input type="checkbox" checked={selected.has(row.email)} onChange={e => setSelected(current => { const next = new Set(current); if (e.target.checked) next.add(row.email); else next.delete(row.email); return next; })} /><span className="min-w-0"><span className="block font-semibold">{row.school_name}</span><span className="break-all text-stone-600">{row.email}</span></span></label>)}</div>
        </fieldset>
        <label className="block text-sm font-semibold">{el ? 'Θέμα' : 'Subject'}<input disabled={locked} maxLength={180} value={draft.subject} onChange={e => update({ subject: e.target.value })} className="mt-1 w-full rounded-lg border p-2 font-normal disabled:bg-stone-50" /></label>
        <label className="block text-sm font-semibold">{el ? 'Μήνυμα' : 'Message'}<textarea disabled={locked} rows={7} maxLength={10000} value={draft.body} onChange={e => update({ body: e.target.value })} className="mt-1 w-full rounded-lg border p-2 font-normal disabled:bg-stone-50" /></label>
        {!locked && templateKey !== 'custom' && <button type="button" onClick={() => setDrafts(current => ({ ...current, [templateKey]: { subject: template.subject, body: template.body } }))} className="text-xs text-teal-800 underline">{el ? 'Επαναφορά αρχικού μηνύματος' : 'Restore original template'}</button>}
        <div className="rounded-xl border border-teal-100 bg-teal-50/50 p-4"><h3 className="text-sm font-semibold">{el ? 'Προεπισκόπηση email' : 'Email preview'}</h3>
          {targets.length > 1 && <select value={preview?.email ?? ''} onChange={e => setPreviewEmail(e.target.value)} aria-label={el ? 'Παραλήπτης προεπισκόπησης' : 'Preview recipient'} className="mt-2 max-w-full rounded-lg border p-2 text-xs">{targets.map(row => <option key={row.email} value={row.email}>{row.school_name} · {row.email}</option>)}</select>}
          <p className="mt-2 text-xs text-stone-600">{preview?.email ?? (el ? 'Διάλεξε παραλήπτη για προσωπική προεπισκόπηση.' : 'Choose a recipient for a personalized preview.')}</p>
          <p className="mt-2 font-semibold">{draft.subject}</p><p className="mt-2 text-sm">{preview ? `Καλημέρα στην ομάδα της σχολής ${preview.school_name}!` : 'Καλημέρα στην ομάδα της σχολής σας!'}</p><p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{draft.body}</p>
          <span className="mt-3 inline-block rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white">Άνοιγμα καρτέλας σχολής</span>
        </div>
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        {deliveries.length > 0 && <div role="status" className="space-y-1 text-sm"><p>{el ? `Στάλθηκαν ${deliveries.filter(row => row.status === 'sent').length} από ${deliveries.length} email.` : `Sent ${deliveries.filter(row => row.status === 'sent').length} of ${deliveries.length} emails.`}</p>
          {deliveries.some(row => row.status === 'unknown' || row.status === 'sending') && <p className="text-amber-800">{el ? 'Για ορισμένα email εκκρεμεί επιβεβαίωση. Δεν θα ξανασταλούν αυτόματα. Δες το ιστορικό αποστολών.' : 'Some emails await confirmation. They will not be sent again automatically. Check delivery history.'}</p>}
        </div>}
      </div>
      <footer className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t bg-white px-5 py-4"><button type="button" disabled={busy} onClick={onClose} className="rounded-lg border px-4 py-2 text-sm">{el ? 'Κλείσιμο' : 'Close'}</button><button type="button" disabled={!ready || busy || (finished && !error)} onClick={() => void send()} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? (el ? 'Αποστολή…' : 'Sending…') : finished && !error ? (el ? 'Ολοκληρώθηκε' : 'Finished') : locked ? (el ? 'Συνέχεια αποστολής' : 'Continue sending') : (el ? `Αποστολή ${targets.length} email` : `Send ${targets.length} emails`)}</button></footer>
    </section>
  </div>, document.body);
}
