import { useState } from 'react';
import { isStrongPassword, MIN_PASSWORD_LENGTH } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

export function OwnerPasswordSetup({ el, onDone }: { el: boolean; onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const valid = isStrongPassword(password) && password === confirmation;

  return (
    <form className="mx-auto my-12 max-w-md space-y-4 rounded-2xl border bg-white p-6"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!valid || pending) return;
        setPending(true);
        setFailed(false);
        try {
          const { error } = await supabase.auth.updateUser({ password });
          if (error) setFailed(true);
          else onDone();
        } catch {
          setFailed(true);
        } finally {
          setPending(false);
        }
      }}>
      <h1 className="text-xl font-bold">{el ? 'Δημιούργησε κωδικό συνεργάτη' : 'Set your partner password'}</h1>
      <label className="block text-sm font-medium">
        {el ? 'Νέος κωδικός' : 'New password'}
        <input type="password" autoComplete="new-password" required minLength={MIN_PASSWORD_LENGTH}
          value={password} onChange={(event) => setPassword(event.target.value)}
          className="mt-1 block w-full rounded-lg border px-3 py-2" />
      </label>
      <p className="text-sm text-stone-600">
        {el ? 'Χρησιμοποίησε τουλάχιστον 8 χαρακτήρες, έναν αριθμό και ένα σύμβολο.' : 'Use at least 8 characters, a number and a symbol.'}
      </p>
      <label className="block text-sm font-medium">
        {el ? 'Επιβεβαίωση κωδικού' : 'Confirm password'}
        <input type="password" autoComplete="new-password" required value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)} className="mt-1 block w-full rounded-lg border px-3 py-2" />
      </label>
      {confirmation && password !== confirmation && <p className="text-sm text-rose-700">
        {el ? 'Οι κωδικοί πρέπει να είναι ίδιοι.' : 'The passwords must match.'}
      </p>}
      {failed && <p role="alert" className="text-sm text-rose-700">
        {el ? 'Ο κωδικός δεν αποθηκεύτηκε. Δοκίμασε ξανά ή ζήτησε νέα πρόσκληση.' : 'The password was not saved. Try again or request a new invitation.'}
      </p>}
      <button type="submit" disabled={!valid || pending}
        className="w-full rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white disabled:opacity-50">
        {el ? 'Αποθήκευση και είσοδος' : 'Save and sign in'}
      </button>
    </form>
  );
}
