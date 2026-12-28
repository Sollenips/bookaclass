import { BookOpen, KeyRound, QrCode, CalendarCheck, X } from 'lucide-react';
import { useRef } from 'react';
import loginEl from './guide-login-el.webp';
import loginEn from './guide-login-en.webp';
import resetEl from './guide-reset-el.webp';
import resetEn from './guide-reset-en.webp';

type Props = { el: boolean; onBookings?: () => void; onSupport?: () => void };
const card = 'flex min-w-0 flex-col gap-3 rounded-2xl border border-teal-200 bg-white p-5 shadow-sm';

export function OwnerGuideLink({ el, onOpen, compact = false }: { el: boolean; onOpen: () => void; compact?: boolean }) {
  return (
    <button type="button" onClick={onOpen}
      className={compact
        ? 'inline-flex items-center gap-2 rounded-lg border border-teal-300 bg-white px-3 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-50'
        : 'flex w-full items-center gap-3 rounded-xl border border-teal-300 bg-white px-4 py-3 text-lg font-bold text-teal-900 shadow-sm hover:bg-teal-50'}>
      {el ? 'Οδηγίες προσέλευσης μαθητών' : 'Student attendance instructions'}
    </button>
  );
}

function SignInInstructions({ el }: { el: boolean }) {
  return (
    <section className="space-y-4 text-sm leading-6 text-stone-700">
      <h2 className="flex items-center gap-2 text-xl font-bold text-teal-900"><KeyRound size={22} />{el ? 'Σύνδεση ιδιοκτήτη' : 'Owner sign-in'}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <article className={card}>
          <h3 className="text-lg font-bold text-teal-900">{el ? 'Σύνδεση' : 'Sign in'}</h3>
          <ol className="list-decimal space-y-2 pl-5">
            <li>{el ? 'Συμπληρώστε το δηλωμένο email σας.' : 'Enter your registered email.'}</li>
            <li>{el ? 'Γράψτε τον κωδικό σας.' : 'Enter your password.'}</li>
            <li>{el ? 'Πατήστε «Σύνδεση».' : 'Tap Sign In.'}</li>
          </ol>
          <img src={el ? loginEl : loginEn} className="mt-auto w-full rounded-xl border border-stone-200" alt={el ? 'Πεδία σύνδεσης' : 'Sign-in fields'} />
        </article>
        <article className={card}>
          <h3 className="text-lg font-bold text-teal-900">{el ? 'Ξεχάσατε τον κωδικό;' : 'Forgot your password?'}</h3>
          <ol className="list-decimal space-y-2 pl-5">
            <li>{el ? 'Πατήστε «Ξέχασα τον κωδικό μου».' : 'Tap Forgot my password.'}</li>
            <li>{el ? 'Συμπληρώστε το email και πατήστε «Αποστολή συνδέσμου».' : 'Enter your email and tap Send reset link.'}</li>
            <li>{el ? 'Ανοίξτε τον σύνδεσμο στο email για να ορίσετε νέο κωδικό.' : 'Open the email link to set a new password.'}</li>
          </ol>
          <img src={el ? resetEl : resetEn} className="mt-auto w-full rounded-xl border border-stone-200" alt={el ? 'Φόρμα επαναφοράς κωδικού' : 'Password reset form'} />
        </article>
      </div>
    </section>
  );
}

export function OwnerGuide({ el, onBookings, onSupport }: Props) {
  const button = 'rounded-lg border border-teal-200 bg-white px-4 py-2 font-semibold text-teal-800 hover:bg-teal-50';
  return (
    <section className="space-y-4 text-sm leading-6 text-stone-700">
      <h1 className="flex items-center gap-3 text-2xl font-bold text-teal-900"><BookOpen size={26} />{el ? 'Οδηγίες προσέλευσης μαθητών' : 'Student attendance instructions'}</h1>
      <div className="grid items-stretch gap-4 md:grid-cols-3">
        <article className={card}>
          <CalendarCheck size={30} className="text-teal-700" />
          <h2 className="text-xl font-bold text-teal-900">{el ? '1. Συνδεθείτε' : '1. Sign in'}</h2>
          <p className="text-base">{el ? 'Μπείτε στην καρτέλα της σχολής σας από το κινητό πριν φτάσει ο μαθητής.' : 'Sign in to your school account on your phone before the student arrives.'}</p>
          <p className="mt-auto rounded-lg bg-teal-50 p-3 font-semibold text-teal-900">{el ? 'Μείνετε συνδεδεμένοι.' : 'Stay signed in.'}</p>
        </article>
        <article className="flex min-w-0 flex-col gap-3 rounded-2xl border border-teal-700 bg-teal-800 p-5 text-white shadow-sm">
          <QrCode size={30} aria-hidden="true" />
          <h2 className="text-xl font-bold">{el ? '2. Σκανάρετε το QR' : '2. Scan the QR'}</h2>
          <p className="text-base">{el ? 'Ζητήστε το QR της κράτησης από τον μαθητή. Ανοίξτε την κάμερα του κινητού και πατήστε τον σύνδεσμο που εμφανίζεται.' : 'Ask for the booking QR. Open your phone camera and tap the link that appears.'}</p>
          <p className="mt-auto rounded-lg bg-white/10 p-3">{el ? 'Από 30 λεπτά πριν την έναρξη έως τη λήξη του μαθήματος.' : 'From 30 minutes before class until it ends.'}</p>
        </article>
        <article className={card}>
          <BookOpen size={30} className="text-teal-700" />
          <h2 className="text-xl font-bold text-teal-900">{el ? '3. Αυτόματη καταγραφή' : '3. Automatic check-in'}</h2>
          <p className="text-base">{el ? 'Η παρουσία καταγράφεται αυτόματα. Θα δείτε το μήνυμα επιβεβαίωσης με το όνομα και το μάθημα.' : 'Attendance is recorded automatically. You will see confirmation with the student and class.'}</p>
          <p className="mt-auto rounded-lg bg-teal-50 p-3 font-semibold text-teal-900">{el ? 'Δεν χρειάζεται άλλη ενέργεια.' : 'No further action needed.'}</p>
        </article>
      </div>
      {(onBookings || onSupport) && <div className="flex flex-wrap gap-2">
        {onBookings && <button className={button + " hidden lg:inline-flex"} type="button" onClick={onBookings}>{el ? 'Κρατήσεις' : 'Bookings'}</button>}
        {onSupport && <button className={button} type="button" onClick={onSupport}>{el ? 'Βοήθεια' : 'Support'}</button>}
      </div>}
    </section>
  );
}

export function OwnerGuideButton({ el }: { el: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" aria-haspopup="dialog" className="flex items-center gap-1.5 font-semibold text-teal-800 hover:underline" onClick={() => dialog.current?.showModal()}>
        {el ? 'Οδηγίες' : 'Need help'}
      </button>
      <dialog ref={dialog} aria-label={el ? 'Σύνδεση ιδιοκτήτη' : 'Owner sign-in'} className="m-auto max-h-[90dvh] w-[94vw] max-w-2xl overflow-auto rounded-2xl bg-white p-5 backdrop:bg-black/50">
        <div className="mb-3 flex justify-end"><button type="button" aria-label={el ? 'Κλείσιμο' : 'Close'} onClick={() => dialog.current?.close()}><X /></button></div>
        <SignInInstructions el={el} />
      </dialog>
    </>
  );
}
