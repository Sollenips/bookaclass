import { useEffect, useRef } from 'react';
import { useI18n } from '@/lib/i18nContext';
import { PRIVACY_POLICY_HTML } from '@/lib/privacyPolicy';

export const MEMBER_LEGAL_VERSION = '2026-12-02';

const memberTerms = {
  el: [
    ['Ο λογαριασμός σου', 'Χρησιμοποίησε ακριβή στοιχεία και κράτα τον κωδικό σου ασφαλή. Αν ο συμμετέχων είναι ανήλικος, τον λογαριασμό δημιουργεί ο γονέας ή ο νόμιμος κηδεμόνας με τα δικά του στοιχεία.'],
    ['Αιτήματα μαθημάτων', 'Το Book@Class βοηθά να βρίσκεις σχολές και να στέλνεις αιτήματα για μαθήματα. Η σχολή παρέχει το μάθημα. Η υποβολή αιτήματος δεν εξασφαλίζει θέση. Η θέση οριστικοποιείται εφόσον υπάρχει διαθεσιμότητα στο μάθημα.'],
    ['Χρήση της υπηρεσίας', 'Μη χρησιμοποιείς τον λογαριασμό για να υποβάλεις ψευδή στοιχεία, να παρενοχλείς άλλους ή να αποκτάς πρόσβαση σε λογαριασμούς τρίτων.'],
    ['Διαχείριση λογαριασμού', 'Μπορείς να ζητήσεις κλείσιμο του λογαριασμού σου ή να αναφέρεις πρόβλημα στο email επικοινωνίας παρακάτω.'],
  ],
  en: [
    ['Your account', 'Provide accurate information and keep your password secure. If the participant is a minor, their parent or legal guardian creates the account using their own details.'],
    ['Class requests', 'Book@Class helps you find schools and submit class requests. The school provides the class. Submitting a request does not reserve a place. Your place is confirmed if a spot is available in the class.'],
    ['Use of the service', 'Do not use the account to submit false information, harass others or access other people’s accounts.'],
    ['Managing your account', 'You can request account closure or report a problem using the contact email below.'],
  ],
};

export function MemberLegalDialog({ privacy, onClose }: { privacy: boolean; onClose: () => void }) {
  const { t, lang } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  const sections = privacy ? [] : memberTerms[lang];

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="member-legal-title"
      className="m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl backdrop:bg-stone-950/60 sm:p-8">
      <h2 id="member-legal-title" className="mb-6 text-2xl font-bold text-stone-900">
        {t(privacy ? 'student.privacyTitle' : 'student.termsTitle')}
      </h2>
      {privacy && <div
        className="text-sm leading-relaxed text-stone-700 [&_h3]:mb-2 [&_h3]:mt-5 [&_h3]:font-semibold [&_p]:mb-2 [&_a]:text-teal-800 [&_a]:underline"
        dangerouslySetInnerHTML={{ __html: PRIVACY_POLICY_HTML[lang] }} />}
      {sections.map(([title, text]) => (
        <section key={title} className="mb-5">
          <h3 className="font-semibold text-stone-900">{title}</h3>
          <p className="mt-1 text-sm leading-relaxed text-stone-700">{text}</p>
        </section>
      ))}
      <a className="text-sm font-semibold text-teal-800 underline" href="mailto:info@bookaclass.gr">info@bookaclass.gr</a>
      <div className="mt-6 flex justify-end">
        <button type="button" onClick={() => ref.current?.close()}
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800">
          {t('listing.close')}
        </button>
      </div>
    </dialog>
  );
}
