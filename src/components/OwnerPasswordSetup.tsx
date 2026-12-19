import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { isStrongPassword, MIN_PASSWORD_LENGTH } from '@/lib/authUtils';
import { supabase, verifyAccountPassword } from '@/lib/supabase';

const inputClass = 'mt-1 block w-full rounded-lg border border-stone-200 px-3 py-2';
const buttonClass = 'w-full rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white disabled:opacity-50';

function PasswordField({ label, el, current = false, value, onChange }: {
  label: string;
  el: boolean;
  current?: boolean;
  value: string;
  onChange: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <label className="block text-sm font-medium">
        {label}
        <input type={visible ? 'text' : 'password'} required
          autoComplete={current ? 'current-password' : 'new-password'}
          value={value} onChange={(event) => onChange(event.target.value)}
          className={inputClass + ' pr-12'} />
      </label>
      <button type="button" onClick={() => setVisible((previous) => !previous)}
        aria-label={visible ? (el ? 'Απόκρυψη κωδικού' : 'Hide password') : (el ? 'Εμφάνιση κωδικού' : 'Show password')}
        className="absolute bottom-0 right-0 grid h-10 w-11 place-items-center rounded-lg text-stone-600 hover:text-teal-700 focus-visible:outline-teal-700">
        {visible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
      </button>
    </div>
  );
}

type Props = {
  el: boolean;
  onDone?: () => void;
  account?: { id: string; email: string };
  recovery?: boolean;
};

export function OwnerPasswordSetup({ el, onDone, account, recovery = false }: Props) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [nonce, setNonce] = useState('');
  const [needsNonce, setNeedsNonce] = useState(false);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<'saved' | 'current' | 'error' | null>(null);
  const valid = isStrongPassword(password) && new TextEncoder().encode(password).length <= 72
    && password === confirmation && (!account || Boolean(currentPassword))
    && (!needsNonce || Boolean(nonce.trim()));

  return (
    <form className="mx-auto my-12 max-w-md space-y-4 rounded-2xl border border-teal-100 bg-white p-6"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!valid || pending) return;
        setPending(true);
        setFeedback(null);
        try {
          if (account && !(await verifyAccountPassword(account.email, currentPassword, account.id))) {
            setFeedback('current');
            return;
          }
          const { error } = await supabase.auth.updateUser({ password, nonce: needsNonce ? nonce.trim() : undefined });
          if (error?.code === 'reauthentication_needed' && !needsNonce) {
            const result = await supabase.auth.reauthenticate();
            if (result.error) throw result.error;
            setNeedsNonce(true);
            return;
          }
          if (error) throw error;
          setCurrentPassword('');
          setPassword('');
          setConfirmation('');
          setNonce('');
          setNeedsNonce(false);
          setFeedback('saved');
          onDone?.();
        } catch {
          setFeedback('error');
        } finally {
          setPending(false);
        }
      }}>
      <h1 className="text-xl font-bold">
        {account ? (el ? 'Ο λογαριασμός μου' : 'My account')
          : recovery ? (el ? 'Όρισε νέο κωδικό' : 'Set a new password')
          : (el ? 'Δημιούργησε κωδικό συνεργάτη' : 'Set your partner password')}
      </h1>
      {account && (
        <dl className="rounded-lg bg-teal-50 p-3 text-sm">
          <dt className="font-medium">{el ? 'Email σύνδεσης' : 'Sign-in email'}</dt>
          <dd className="break-all">{account.email}</dd>
        </dl>
      )}
      <fieldset disabled={pending} className="space-y-4">
        {account && <PasswordField el={el} current label={el ? 'Τωρινός κωδικός' : 'Current password'}
          value={currentPassword} onChange={setCurrentPassword} />}
        <PasswordField el={el} label={el ? 'Νέος κωδικός' : 'New password'} value={password} onChange={setPassword} />
        <p className="text-sm text-stone-600">
          {el ? 'Τουλάχιστον ' + MIN_PASSWORD_LENGTH + ' χαρακτήρες, με έναν αριθμό και ένα σύμβολο.'
            : 'At least ' + MIN_PASSWORD_LENGTH + ' characters, including a number and a symbol.'}
        </p>
        <PasswordField el={el} label={el ? 'Επιβεβαίωση κωδικού' : 'Confirm password'}
          value={confirmation} onChange={setConfirmation} />
        {needsNonce && <label className="block text-sm font-medium">
          {el ? 'Κωδικός επιβεβαίωσης από το email σου' : 'Verification code from your email'}
          <input required autoComplete="one-time-code" value={nonce} onChange={(event) => setNonce(event.target.value)} className={inputClass} />
        </label>}
      </fieldset>
      {confirmation && password !== confirmation && <p className="text-sm text-rose-700">
        {el ? 'Οι κωδικοί πρέπει να είναι ίδιοι.' : 'The passwords must match.'}
      </p>}
      {feedback === 'saved' && <p role="status" className="text-sm text-teal-800">
        {el ? 'Ο κωδικός ενημερώθηκε.' : 'Your password was updated.'}
      </p>}
      {(feedback === 'current' || feedback === 'error') && <p role="alert" className="text-sm text-rose-700">
        {feedback === 'current' ? (el ? 'Δεν επιβεβαιώθηκε ο τωρινός κωδικός.' : 'The current password could not be verified.')
          : (el ? 'Ο κωδικός δεν αποθηκεύτηκε. Δοκίμασε ξανά.' : 'The password was not saved. Try again.')}
      </p>}
      <button type="submit" disabled={!valid || pending} className={buttonClass}>
        {account ? (el ? 'Αλλαγή κωδικού' : 'Change password') : (el ? 'Αποθήκευση και είσοδος' : 'Save and sign in')}
      </button>
    </form>
  );
}

export function OwnerPasswordRecovery({ el, email, onBack }: { el: boolean; email: string; onBack: () => void }) {
  const [address, setAddress] = useState(email);
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  return (
    <div className="member-auth-background relative isolate flex min-h-[calc(100vh-4rem)] items-center justify-center overflow-hidden px-4 py-12">
      <form className="relative z-10 w-full max-w-md space-y-4 rounded-2xl border bg-white p-6"
        onSubmit={async (event) => {
          event.preventDefault();
          if (status === 'sending' || status === 'sent') return;
          setStatus('sending');
          try {
            const { error } = await supabase.auth.resetPasswordForEmail(address.trim(), {
              redirectTo: 'https://schools.bookaclass.gr/?setup=owner',
            });
            setStatus(error ? 'error' : 'sent');
          } catch {
            setStatus('error');
          }
        }}>
        <h1 className="text-xl font-bold">{el ? 'Επαναφορά κωδικού' : 'Reset your password'}</h1>
        {status === 'sent' ? <p role="status" className="text-sm text-teal-800">
          {el ? 'Αν υπάρχει λογαριασμός με αυτό το email, θα λάβεις σύνδεσμο επαναφοράς.'
            : 'If an account exists for this email, you’ll receive a reset link.'}
        </p> : <>
          <label className="block text-sm font-medium">
            {el ? 'Email σύνδεσης' : 'Sign-in email'}
            <input type="email" autoComplete="email" required value={address} disabled={status === 'sending'}
              onChange={(event) => setAddress(event.target.value)} className={inputClass} />
          </label>
          {status === 'error' && <p role="alert" className="text-sm text-rose-700">
            {el ? 'Η αποστολή απέτυχε. Δοκίμασε ξανά σε λίγο.' : 'Could not send the reset link. Try again shortly.'}
          </p>}
          <button type="submit" disabled={status === 'sending'} className={buttonClass}>
            {el ? 'Αποστολή συνδέσμου' : 'Send reset link'}
          </button>
        </>}
        <button type="button" onClick={onBack} className="text-sm font-semibold text-teal-800">
          {el ? 'Πίσω στη σύνδεση' : 'Back to sign-in'}
        </button>
      </form>
    </div>
  );
}
