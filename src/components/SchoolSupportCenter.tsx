import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, LifeBuoy, Mail, MessageSquare, Plus, Send } from 'lucide-react';
import { supabase } from '@/lib/supabase';

type Thread = {
  id: string; store_id: string; subject: string; status: 'waiting' | 'answered' | 'closed';
  owner_unread: boolean; admin_unread: boolean; created_at: string; updated_at: string;
  stores?: { name: string } | null;
};
type Message = { id: string; sender_role: 'owner' | 'admin'; body: string; created_at: string };
const changed = () => window.dispatchEvent(new Event('school-support-changed'));
const action = (args: Record<string, unknown>) => supabase.rpc('school_support_action', args);

export function SchoolSupportCenter({ greek, role, storeId }: {
  greek: boolean; role: 'owner' | 'admin'; storeId?: string;
}) {
  const tr = (el: string, en: string) => greek ? el : en;
  const [threads, setThreads] = useState<Thread[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [compose, setCompose] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const generation = useRef(0);
  const invalidate = useCallback(() => { generation.current++; }, []);
  const current = threads.find(t => t.id === selected);
  const refresh = useCallback(async () => {
    const request = ++generation.current;
    let query = supabase.from('school_support_threads').select('*, stores(name)').order('updated_at', { ascending: false });
    if (role === 'owner') {
      if (!storeId) return;
      query = query.eq('store_id', storeId);
    }
    const result = await query;
    if (request !== generation.current) return;
    if (result.error) { setError(greek ? 'Δεν φορτώθηκαν τα μηνύματα.' : 'Could not load messages.'); return; }
    const rows = (result.data ?? []) as Thread[];
    setThreads(rows);
    if (selected) {
      const thread = rows.find(t => t.id === selected);
      if (!thread) return;
      const result = await supabase.from('school_support_messages').select('*').eq('thread_id', selected)
        .order('created_at').order('id');
      if (request !== generation.current) return;
      if (result.error) { setError(greek ? 'Δεν φορτώθηκε η συζήτηση.' : 'Could not load conversation.'); return; }
      setMessages((result.data ?? []) as Message[]);
      if (role === 'admin' ? thread.admin_unread : thread.owner_unread) {
        const read = await action({ p_action: 'read', p_thread: selected, p_seen_at: thread.updated_at });
        if (!read.error) changed();
      }
    }
  }, [role, storeId, selected, greek]);
  useEffect(() => {
    let live = true;
    setLoading(true);
    const run = async () => { await refresh(); if (live) setLoading(false); };
    void run();
    const timer = window.setInterval(() => { if (!document.hidden) void run(); }, 30000);
    const resume = () => { if (!document.hidden) void run(); };
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', resume);
    return () => { live = false; invalidate(); window.clearInterval(timer); window.removeEventListener('focus', resume); document.removeEventListener('visibilitychange', resume); };
  }, [refresh, reload, invalidate]);
  const reset = () => { setSelected(null); setCompose(false); setBody(''); setSubject(''); setMessages([]); setError(''); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    const result = await action(compose
      ? { p_action: 'create', p_store: storeId, p_subject: subject.trim(), p_body: body.trim() }
      : { p_action: 'reply', p_thread: selected, p_body: body.trim() });
    setBusy(false);
    if (result.error) {
      setError(tr('Το μήνυμα δεν στάλθηκε. Δοκιμάστε ξανά.', 'Message could not be sent. Please try again.'));
      return;
    }
    setBody(''); setSubject(''); setCompose(false);
    if (compose) setSelected(result.data as string);
    setReload(n => n + 1); changed();
  };
  const close = async () => {
    if (!selected || busy) return;
    setBusy(true); setError('');
    const result = await action({ p_action: 'close', p_thread: selected });
    setBusy(false);
    if (result.error) { setError(tr('Δεν ολοκληρώθηκε το αίτημα.', 'Could not close the request.')); return; }
    setReload(n => n + 1); changed();
  };
  const status = (s: Thread['status']) => s === 'waiting' ? tr('Αναμονή απάντησης', 'Awaiting reply')
    : s === 'answered' ? tr('Απαντήθηκε', 'Answered') : tr('Ολοκληρώθηκε', 'Closed');
  const date = (d: string) => new Date(d).toLocaleString(greek ? 'el-GR' : 'en-GB', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Athens' });
  const primary = 'inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white hover:bg-teal-800 disabled:opacity-50';
  return <section className="space-y-4 rounded-2xl border border-teal-100 bg-white p-4 text-slate-900 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="flex items-center gap-2 text-xl font-bold"><LifeBuoy className="h-5 w-5 text-teal-700" />{tr('Κέντρο βοήθειας', 'Support center')}</h1>
      {role === 'owner' && !compose && !selected && <button className={primary} onClick={() => { reset(); setCompose(true); }}><Plus className="h-4 w-4" />{tr('Νέο αίτημα', 'New request')}</button>}
    </div>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {(compose || selected) && <button onClick={reset} className="inline-flex items-center gap-2 text-sm font-semibold text-teal-700"><ArrowLeft className="h-4 w-4" />{tr('Όλα τα αιτήματα', 'All requests')}</button>}
    {compose ? <form onSubmit={submit} className="space-y-3">
      <label className="block text-sm font-semibold">{tr('Θέμα', 'Subject')}
        <input required maxLength={160} value={subject} onChange={e => setSubject(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-3" />
      </label>
      <label className="block text-sm font-semibold">{tr('Μήνυμα', 'Message')}
        <textarea required maxLength={4000} rows={5} value={body} onChange={e => setBody(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-3" />
      </label>
      <button disabled={busy || !subject.trim() || !body.trim()} className={primary}><Send className="h-4 w-4" />{tr('Αποστολή', 'Send')}</button>
    </form> : selected ? current ? <div className="space-y-4">
      <div><h2 className="text-lg font-bold">{current.subject}</h2>
        <p className="text-sm text-slate-600">{current.stores?.name} · {status(current.status)}</p></div>
      <div className="space-y-3">
        {messages.map(m => <article key={m.id} className={m.sender_role === role ? 'rounded-xl bg-teal-50 p-3' : 'rounded-xl bg-slate-100 p-3'}>
          <p className="text-xs font-semibold text-teal-800">{m.sender_role === 'admin' ? tr('Διαχειριστής', 'Administrator') : tr('Σχολή', 'School')} · {date(m.created_at)}</p>
          <p className="mt-1 whitespace-pre-wrap break-words">{m.body}</p>
        </article>)}
      </div>
      <form onSubmit={submit} className="space-y-2">
        <label className="block text-sm font-semibold">{tr('Απάντηση', 'Reply')}
          <textarea required maxLength={4000} rows={3} value={body} onChange={e => setBody(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-3" />
        </label>
        <div className="flex flex-wrap gap-2">
          <button disabled={busy || !body.trim()} className={primary}><Send className="h-4 w-4" />{tr('Αποστολή', 'Send')}</button>
          {role === 'admin' && current.status !== 'closed' && <button type="button" disabled={busy} onClick={() => void close()} className="rounded-lg border border-teal-300 px-4 py-2 text-teal-800">{tr('Ολοκλήρωση', 'Close request')}</button>}
        </div>
      </form>
    </div> : <p>{tr('Φόρτωση συζήτησης…', 'Loading conversation…')}</p> : loading ? <p>{tr('Φόρτωση…', 'Loading…')}</p>
      : threads.length === 0 ? <p className="text-slate-600">{tr('Δεν υπάρχουν αιτήματα ακόμη.', 'No requests yet.')}</p>
      : <div className="space-y-2">{threads.map(t => <button key={t.id} onClick={() => { reset(); setSelected(t.id); }}
          className="flex w-full items-start gap-3 rounded-xl border border-teal-100 p-3 text-left hover:bg-teal-50">
          <MessageSquare className="mt-1 h-5 w-5 shrink-0 text-teal-700" />
          <span className="min-w-0 flex-1"><span className="block break-words font-semibold">{t.subject}</span>
            <span className="block text-sm text-slate-600">{role === 'admin' && t.stores?.name ? t.stores.name + ' · ' : ''}{status(t.status)} · {date(t.updated_at)}</span></span>
          {(role === 'admin' ? t.admin_unread : t.owner_unread) && <span className="rounded-full bg-teal-700 px-2 py-1 text-xs text-white">{tr('Νέο', 'New')}</span>}
        </button>)}</div>}
    {role === 'owner' && <p className="flex flex-wrap items-center gap-2 border-t border-teal-100 pt-3 text-sm text-slate-600"><Mail className="h-4 w-4" />
      {tr('Εναλλακτικά', 'Alternatively')} <a className="font-semibold text-teal-700 underline" href="mailto:info@bookaclass.gr">info@bookaclass.gr</a></p>}
  </section>;
}
