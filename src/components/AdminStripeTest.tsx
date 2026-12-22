import { useState } from 'react';
import { supabase } from '@/lib/supabase';

type Payment = { id: string; amount_cents: number; fee_cents: number; status: string; created_at: string };
type Status = { account: boolean; connected: boolean; payments: Payment[] };

export function AdminStripeTest({ greek }: { greek: boolean }) {
  const tr = (el: string, en: string) => greek ? el : en;
  const [status, setStatus] = useState<Status | null>(null);
  const [first, setFirst] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const money = (cents: number) => new Intl.NumberFormat(greek ? 'el-GR' : 'en-IE', {
    style: 'currency', currency: 'EUR',
  }).format(cents / 100);

  async function run(action: 'status' | 'onboard' | 'checkout', connected = false) {
    setBusy(true);
    setError('');
    try {
      const { data, error: failure } = await supabase.functions.invoke('stripe-test', {
        body: { action, connected, firstEnrollment: first },
      });
      if (failure || data?.error) throw new Error('Stripe unavailable');
      if (action === 'status') setStatus(data as Status);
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
    <label className="flex items-center gap-2">
      <input type="checkbox" checked={first} onChange={e => setFirst(e.target.checked)} />
      {tr('Πρώτη εγγραφή με έκπτωση 5%', 'First enrollment with 5% discount')}
    </label>
    <div className="grid gap-2 sm:grid-cols-2">
      {[
        [tr('Αρχική τιμή', 'Original price'), 5000],
        [tr('Έκπτωση μαθητή', 'Student discount'), first ? 250 : 0],
        [tr('Πληρωμή μαθητή', 'Student payment'), first ? 4750 : 5000],
        [tr('Σχολή', 'School'), 4250],
        [tr('Book@Class πριν από έξοδα Stripe', 'Book@Class before Stripe fees'), first ? 500 : 750],
      ].map(([label, cents]) => <div key={label} className="rounded-lg bg-teal-50 p-3">
        <span className="text-sm">{label}</span> <strong>{money(Number(cents))}</strong>
      </div>)}
    </div>
    <div className="flex flex-wrap gap-2">
      <button disabled={busy} className={button} onClick={() => void run('status')}>{tr('Έλεγχος σύνδεσης', 'Check connection')}</button>
      {status && <>
        <button disabled={busy} className={button} onClick={() => void run('onboard')}>{tr('Δοκιμαστική σχολή Connect', 'Test Connect school')}</button>
        <button disabled={busy} className={button} onClick={() => void run('checkout')}>{tr('Δοκιμαστική πληρωμή', 'Test checkout')}</button>
        <button disabled={busy || !status.connected} className={button} onClick={() => void run('checkout', true)}>{tr('Πληρωμή προς σχολή', 'Checkout to school')}</button>
      </>}
    </div>
    {status && <p className="text-sm">{status.connected ? tr('Connect ενεργό', 'Connect active') : status.account ? tr('Connect σε αναμονή', 'Connect pending') : tr('Δεν έχει δημιουργηθεί δοκιμαστική σχολή', 'No test school yet')}</p>}
    {error && <p role="alert" className="text-rose-700">{error}</p>}
    {status?.payments.map(p => <p key={p.id} className="text-sm text-stone-600">
      {new Date(p.created_at).toLocaleString(greek ? 'el-GR' : 'en-GB')} · {money(p.amount_cents)} · {tr('Book@Class', 'Book@Class')} {money(p.fee_cents)} · {p.status}
    </p>)}
  </section>;
}
