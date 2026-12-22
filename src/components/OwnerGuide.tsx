import { BookOpen, CalendarCheck, KeyRound, ScanLine, X } from 'lucide-react';
import { useRef } from 'react';
import loginEl from './guide-login-el.webp';
import loginEn from './guide-login-en.webp';
import resetEl from './guide-reset-el.webp';
import resetEn from './guide-reset-en.webp';

type Props = { el: boolean; onBookings?: () => void; onSupport?: () => void };

export function OwnerGuide({ el, onBookings, onSupport }: Props) {
  const button = 'rounded-lg border border-teal-200 bg-white px-3 py-2 font-semibold text-teal-800 hover:bg-teal-50';
  const card = 'space-y-3 rounded-2xl border border-teal-100 bg-white p-4 sm:p-5';
  const heading = 'flex items-center gap-2 text-base font-bold text-teal-900';
  return (
    <section aria-labelledby="owner-guide-title" className="space-y-4 text-sm leading-6 text-stone-700">
      <h1 id="owner-guide-title" className="text-xl font-bold text-stone-900">{el ? 'Οδηγίες για ιδιοκτήτες σχολών' : 'School owner guide'}</h1>
      <div className="grid gap-4 md:grid-cols-2">
        <article className={card}>
          <h2 className={heading}><KeyRound size={19} aria-hidden="true" />{el ? 'Σύνδεση από το κινητό' : 'Sign in on your phone'}</h2>
          <p>{el ? 'Ανοίξτε το ' : 'Open '}<a href="https://schools.bookaclass.gr/" target="_blank" rel="noopener noreferrer" className="font-semibold text-teal-800 underline">schools.bookaclass.gr</a>{el
            ? ' στο πρόγραμμα περιήγησης που ανοίγει τους συνδέσμους της κάμερας. Στο «Email» γράψτε το δηλωμένο email της σχολής, στο «Κωδικός» τον προσωπικό σας κωδικό και πατήστε «Σύνδεση».'
            : ' in the browser your camera opens. Enter the registered school email in Email and your password in Password, then tap Sign in.'}</p>
          <details>
            <summary className="cursor-pointer font-semibold text-teal-800">{el ? 'Δείτε τη φόρμα σύνδεσης' : 'View the sign-in form'}</summary>
            <img loading="lazy" src={el ? loginEl : loginEn} className="mx-auto mt-2 w-full max-w-xs rounded-xl border border-stone-200"
              alt={el ? 'Παράδειγμα με τα πεδία Email και Κωδικός και το κουμπί Σύνδεση' : 'Example showing Email, Password and Sign In'} />
          </details>
          <details>
            <summary className="cursor-pointer font-semibold text-teal-800">{el ? 'Πρώτη σύνδεση' : 'First sign-in'}</summary>
            <p>{el ? 'Ανοίξτε τον σύνδεσμο στην πρόσκληση που λάβατε με email. Γράψτε τον νέο κωδικό δύο φορές και πατήστε «Αποθήκευση και είσοδος».'
              : 'Open the invitation link in your email. Enter your new password twice and tap Save and sign in.'}</p>
          </details>
          <details>
            <summary className="cursor-pointer font-semibold text-teal-800">{el ? 'Ξέχασα τον κωδικό μου' : 'Forgot my password'}</summary>
            <p>{el ? 'Κάτω από το κουμπί «Σύνδεση» πατήστε «Ξέχασα τον κωδικό μου». Συμπληρώστε το email σύνδεσης και πατήστε «Αποστολή συνδέσμου». Ελέγξτε και τα ανεπιθύμητα. Ανοίξτε τον σύνδεσμο, γράψτε δύο φορές τον νέο κωδικό και πατήστε «Αποθήκευση και είσοδος».'
              : 'Tap Forgot my password below Sign in. Enter your sign-in email and tap Send reset link. Check your spam folder too. Open the link, enter your new password twice and tap Save and sign in.'}</p>
            <img loading="lazy" src={el ? resetEl : resetEn} className="mx-auto mt-2 w-full max-w-xs rounded-xl border border-stone-200"
              alt={el ? 'Παράδειγμα επαναφοράς με το πεδίο Email σύνδεσης και το κουμπί Αποστολή συνδέσμου' : 'Reset form example with Sign-in email and Send reset link'} />
          </details>
        </article>
        <article className={card}>
          <h2 className={heading}><CalendarCheck size={19} aria-hidden="true" />{el ? 'Πριν φτάσει ο μαθητής' : 'Before the student arrives'}</h2>
          <p>{el ? 'Κάθε φορά που περιμένετε μαθητή μέσω Book@Class, βεβαιωθείτε ότι είστε συνδεδεμένοι στο κινητό σας. Ανοίξτε τις «Κρατήσεις». Αν έχετε παραρτήματα, επιλέξτε τη σωστή «Τοποθεσία σχολής».'
            : 'Whenever you expect a student through Book@Class, make sure you are signed in on your phone. Open Bookings. If you have branches, select the correct School location.'}</p>
          <p>{el ? 'Ελέγξτε το όνομα, το μάθημα και την ώρα. Η σάρωση ισχύει για επιβεβαιωμένα ή εγκεκριμένα δοκιμαστικά και εγγραφές. Για εγγραφές ισχύει τον πρώτο μήνα από την έγκριση.'
            : 'Check the name, class and time. Only confirmed or approved trials and enrollments qualify. For enrollments, check-in is available for the first month after approval.'}</p>
          {onBookings && <button className={button} type="button" onClick={onBookings}>{el ? 'Κρατήσεις' : 'Bookings'}</button>}
        </article>
      </div>
      <div className="rounded-2xl bg-teal-800 p-4 text-white sm:p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold"><ScanLine aria-hidden="true" />{el ? 'Υποδοχή μαθητή με QR' : 'Check in a student with QR'}</h2>
        <p className="mt-2 font-semibold text-teal-50">{el ? 'Από 30 λεπτά πριν την έναρξη μέχρι τη λήξη του μαθήματος' : 'From 30 minutes before class until it ends'}</p>
        <ol className="mt-3 list-decimal space-y-2 pl-5 marker:font-bold">
          <li>{el ? 'Όταν φτάσει ο μαθητής, ζητήστε από τον ίδιο ή τον κηδεμόνα του το QR της συγκεκριμένης κράτησης. Τα μέλη το βρίσκουν στις «Κρατήσεις» του λογαριασμού τους.'
            : 'When the student arrives, ask them or their guardian for the QR code for this booking. Members can find it under Bookings in their account.'}</li>
          <li>{el ? 'Ανοίξτε την κάμερα του κινητού σας, στρέψτε τη στο QR και πατήστε τον σύνδεσμο που εμφανίζεται. Αν σας ζητηθεί, συνδεθείτε ξανά με τον λογαριασμό της σχολής.'
            : 'Point your phone camera at the code and tap the link. If prompted, sign in again with your school account.'}</li>
          <li>{el ? 'Η καταγραφή γίνεται αυτόματα. Περιμένετε το μήνυμα «Η παρουσία καταγράφηκε.» και ελέγξτε το όνομα και το μάθημα. Αν δείτε «Η παρουσία έχει ήδη καταγραφεί.», δεν χρειάζεται νέα σάρωση.'
            : 'Check-in is automatic. Wait for “Attendance recorded.” Check the name and class. If you see “Attendance was already recorded.”, no further scan is needed.'}</li>
        </ol>
        <p className="mt-3 border-t border-teal-600 pt-3">{el ? 'Για έλεγχο, πατήστε «Κρατήσεις σχολής» και δείτε την «Τελευταία παρουσία» στην κράτηση.' : 'To verify, tap School bookings and check Last attendance in the booking.'}</p>
      </div>
      <div className={card}>
        <h2 className={heading}>{el ? 'Η παρουσία δεν καταγράφηκε;' : 'Check-in failed?'}</h2>
        <p>{el ? 'Ελέγξτε τη σύνδεση στο διαδίκτυο, τον λογαριασμό της σχολής, την ώρα και το QR της κράτησης. Αν το πρόβλημα επιμένει, στείλτε μας τον κωδικό κράτησης από τη «Βοήθεια». Αν δεν μπορείτε να συνδεθείτε, γράψτε στο '
          : 'Check your internet connection, school account, class time and booking QR. If the problem persists, send the booking code via Support. If you cannot sign in, email '}
          <a className="font-semibold text-teal-800 underline" href="mailto:info@bookaclass.gr">info@bookaclass.gr</a>{el ? '. Μην στείλετε τον κωδικό πρόσβασής σας.' : '. Never share your password.'}</p>
        {onSupport && <button className={button} type="button" onClick={onSupport}>{el ? 'Βοήθεια' : 'Support'}</button>}
      </div>
    </section>
  );
}

export function OwnerGuideButton({ el }: { el: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" aria-haspopup="dialog" className="flex items-center gap-1.5 font-semibold text-teal-800 hover:underline" onClick={() => dialog.current?.showModal()}>
        <BookOpen size={18} aria-hidden="true" />{el ? 'Οδηγίες' : 'Guide'}
      </button>
      <dialog ref={dialog} aria-labelledby="owner-guide-title" className="m-auto max-h-[90dvh] w-[94vw] max-w-4xl overscroll-contain rounded-2xl bg-stone-50 p-0 backdrop:bg-black/50">
        <div className="sticky top-0 flex justify-end bg-stone-50 px-4 py-2">
          <button type="button" onClick={() => dialog.current?.close()} className="flex items-center gap-1 rounded-lg p-2 font-semibold text-teal-800 hover:bg-teal-50">
            {el ? 'Κλείσιμο' : 'Close'}<X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="px-4 pb-5 sm:px-6"><OwnerGuide el={el} /></div>
      </dialog>
    </>
  );
}
