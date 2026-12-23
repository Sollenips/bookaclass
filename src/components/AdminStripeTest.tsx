import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { MemberPlan } from '@/lib/memberPlans';

type Payment = { id: string; amount_cents: number; fee_cents: number; status: string; created_at: string; student_email: string | null };
type Status = { account: boolean; connected: boolean; payments: Payment[]; schools: { id: string; name: string }[] };
type Quote = { first_enrollment: boolean; discount_eligible: boolean; price_cents: number; discount_cents: number; amount_cents: number; fee_cents: number; school_cents: number };

export function AdminStripeTest({ greek }: { greek: boolean }) {
  const tr = (el: string, en: string) => greek ? el : en;
  const [status, setStatus] = useState<Status | null>(null);
  const [email, setEmail] = useState('student@example.com');
  const [schoolId, setSchoolId] = useState('');
  const [plan, setPlan] = useState<MemberPlan>('free');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const money = (cents: number) => new Intl.NumberFormat(greek ? 'el-GR' : 'en-IE', {
    style: 'currency', currency: 'EUR',
  }).format(cents / 100);

  const ready = Boolean(status && schoolId && email.trim());
  useEffect(() => {
    setQuote(null);
    if (!ready) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void supabase.functions.invoke('stripe-test', {
        body: { action: 'quote', email: email.trim(), schoolId, plan },
      }).then(({ data, error: failure }) => {
        if (active && !failure && data && !data.error) setQuote(data as Quote);
      });
    }, 350);
    return () => { active = false; window.clearTimeout(timer); };
  }, [ready, email, schoolId, plan]);

  async function run(action: 'status' | 'onboard' | 'checkout', connected = false) {
    setBusy(true);
    setError('');
    try {
      const { data, error: failure } = await supabase.functions.invoke('stripe-test', {
        body: { action, connected, email: email.trim(), schoolId, plan },
      });
      if (failure || data?.error) throw new Error('Stripe unavailable');
      if (action === 'status') {
        const next = data as Status;
        setStatus(next);
        setSchoolId(current => current || next.schools[0]?.id || '');
      }
      else if (typeof data?.url === 'string') {
        const url = new URL(data.url);
        if (url.protocol !== 'https:' || !['checkout.stripe.com', 'connect.stripe.com'].includes(url.hostname)) throw new Error('Invalid URL');
        window.location.assign(url.toString());
      }
    } catch {
      setError(tr('Ο δοκιμαστικός έλεγχος Stripe απέτυχε.', 'Stripe test request failed.'));
    } finally { setBusy(false); }
  }
  const button = 'rounded-lg border border-teal-300 px-4 py-2 font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50';
  return <section className="space-y-3 rounded-xl border border-teal-200 bg-white p-5">
    <h2 className="text-xl font-bold">{tr('Stripe · Δοκιμαστικό περιβάλλον', 'Stripe · Test environment')}</h2>
    <p className="text-sm text-stone-600">{tr('Προσομοίωση εγγραφής χωρίς πραγματική χρέωση.', 'Simulated enrollment without a real charge.')}</p>
    {status && <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1">{tr('Δοκιμαστικό πακέτο', 'Test plan')}
        <select value={plan} onChange={e => setPlan(e.target.value as MemberPlan)} className="rounded border px-3 py-2">
          <option value="free">{tr('Δωρεάν', 'Free')}</option>
          <option value="premium">Premium</option>
          <option value="platinum">Platinum</option>
        </select>
      </label>
      <label className="grid gap-1">{tr('Email δοκιμαστικού μαθητή', 'Test student email')}
        <input type="email" value={email} onChange={e => setEmail(e.target.value)} className="rounded border px-3 py-2" />
      </label>
      <label className="grid gap-1">{tr('Σχολή', 'School')}
        <select value={schoolId} onChange={e => setSchoolId(e.target.value)} className="rounded border px-3 py-2">
          <option value="">{tr('Επιλέξτε σχολή', 'Select school')}</option>
          {status.schools.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
    </div>}
    {quote && <><p className="text-sm font-semibold">{quote.first_enrollment && !quote.discount_eligible
      ? tr('Πρώτη εγγραφή χωρίς διαθέσιμη έκπτωση πακέτου', 'First enrollment outside the plan discount limit')
      : quote.first_enrollment
      ? tr('Πρώτη πληρωμένη εγγραφή στη σχολή', 'First paid enrollment at this school')
      : tr('Επόμενη εγγραφή στη σχολή', 'Returning student at this school')}</p>
    <div className="grid gap-2 sm:grid-cols-2">
      {[
        [tr('Αρχική τιμή', 'Original price'), quote.price_cents],
        [tr('Έκπτωση μαθητή', 'Student discount'), quote.discount_cents],
        [tr('Πληρωμή μαθητή', 'Student payment'), quote.amount_cents],
        [tr('Σχολή', 'School'), quote.school_cents],
        [tr('Book@Class πριν από έξοδα Stripe', 'Book@Class before Stripe fees'), quote.fee_cents],
      ].map(([label, cents]) => <div key={label} className="rounded-lg bg-teal-50 p-3">
        <span className="text-sm">{label}</span> <strong>{money(Number(cents))}</strong>
      </div>)}
    </div></>}
    <div className="flex flex-wrap gap-2">
      <button disabled={busy} className={button} onClick={() => void run('status')}>{tr('Έλεγχος σύνδεσης', 'Check connection')}</button>
      {status && <>
        <button disabled={busy} className={button} onClick={() => void run('onboard')}>{tr('Δοκιμαστική σχολή Connect', 'Test Connect school')}</button>
        <button disabled={busy || !quote} className={button} onClick={() => void run('checkout')}>{tr('Δοκιμαστική πληρωμή', 'Test checkout')}</button>
        <button disabled={busy || !status.connected || !quote} className={button} onClick={() => void run('checkout', true)}>{tr('Πληρωμή προς σχολή', 'Checkout to school')}</button>
      </>}
    </div>
    {status && <p className="text-sm">{status.connected ? tr('Connect ενεργό', 'Connect active') : status.account ? tr('Connect σε αναμονή', 'Connect pending') : tr('Δεν έχει δημιουργηθεί δοκιμαστική σχολή', 'No test school yet')}</p>}
    {error && <p role="alert" className="text-rose-700">{error}</p>}
    {status?.payments.map(p => <p key={p.id} className="text-sm text-stone-600">
      {new Date(p.created_at).toLocaleString(greek ? 'el-GR' : 'en-GB')} · {p.student_email ?? '—'} · {money(p.amount_cents)} · Book@Class {money(p.fee_cents)} · {p.status}
    </p>)}
  </section>;
}
