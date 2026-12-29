import { useId, useState } from 'react';
import { ChevronDown, ChevronUp, Code2, Copy, Facebook, Instagram, Link2, Globe } from 'lucide-react';
import { schoolBookingButtonHtml, schoolBookingLink, type SchoolLinkSource } from '@/lib/schoolBookingLinks';

function TikTokMark({ className }: { className?: string }) {
  const note = 'M13 3h3c.3 2.4 1.8 4 4 4.5v3a8 8 0 0 1-4-1.6v6.2a5.8 5.8 0 1 1-5.8-5.8c.5 0 1 .1 1.5.2v3.2a2.8 2.8 0 1 0 1.3 2.4z';
  return <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path d={note} fill="#25f4ee" transform="translate(-1 0)" />
    <path d={note} fill="#fe2c55" transform="translate(1 1)" />
    <path d={note} fill="currentColor" />
  </svg>;
}

const channels = [
  { key: 'instagram', title: 'Instagram', icon: Instagram },
  { key: 'facebook', title: 'Facebook', icon: Facebook },
  { key: 'tiktok', title: 'TikTok', icon: TikTokMark },
  { key: 'website', title: 'Web', icon: Globe },
] as const;

export function OwnerBookingLinks({ storeId, el }: { storeId: string; el: boolean }) {
  const [selected, setSelected] = useState<SchoolLinkSource | null>(null);
  const [expanded, setExpanded] = useState(false);
  const instructionsId = useId();
  const [copied, setCopied] = useState<string | null>(null);
  const [manual, setManual] = useState<string | null>(null);
  const link = selected ? schoolBookingLink(storeId, selected) : '';
  const label = el ? 'Κλείσε μάθημα μέσω Book@Class' : 'Book a class via Book@Class';

  async function copy(key: string, value: string) {
    setCopied(null);
    setManual(null);
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
    } catch {
      setManual(key);
    }
  }

  return (
    <section className="order-2 rounded-xl border border-teal-100 bg-white px-4 py-3 lg:order-none">
      <div className="flex items-start justify-between gap-2">
      <h2 className="flex items-center gap-2 text-sm font-bold text-stone-800">
        <Link2 className="h-4 w-4 text-teal-700" aria-hidden="true" />
        {el ? 'Σύνδεσμοι κρατήσεων της σχολής' : 'School booking links'}
      </h2>
      {selected && <button type="button" aria-expanded={expanded} aria-controls={instructionsId}
        aria-label={el ? (expanded ? 'Κλείσιμο οδηγιών' : 'Άνοιγμα οδηγιών') : (expanded ? 'Collapse instructions' : 'Expand instructions')}
        onClick={() => setExpanded(!expanded)}
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-teal-200 text-teal-800 hover:bg-teal-50">
        {expanded ? <ChevronUp className="h-5 w-5" aria-hidden="true" /> : <ChevronDown className="h-5 w-5" aria-hidden="true" />}
      </button>}
      </div>
      <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
      <div className="flex shrink-0 flex-wrap gap-2">
        {channels.map(({ key, title, icon: Icon }) => (
          <button key={key} type="button" aria-pressed={selected === key}
            onClick={() => { setExpanded(selected === key ? !expanded : true); setSelected(key); setCopied(null); setManual(null); }}
            className={`flex h-16 w-16 flex-col items-center justify-center gap-1 rounded-lg border text-[11px] font-semibold transition-colors ${
              selected === key ? 'border-teal-600 bg-teal-50 text-teal-900' : 'border-teal-100 bg-white text-teal-800 hover:bg-teal-50'
            }`}>
            <Icon className="h-5 w-5" aria-hidden="true" />{title}
          </button>
        ))}
      </div>

        <div className="min-w-0 text-sm leading-relaxed text-stone-600 sm:border-s sm:border-stone-200 sm:ps-5">
          <p>{el
            ? 'Βάλε έναν σύνδεσμο στη σελίδα της σχολής σου. Όποιος τον πατάει βλέπει τα μαθήματά σου και μπορεί να κάνει κράτηση.'
            : 'Add a link to your school’s page. Anyone who taps it can see your classes and make a booking.'}</p>
          <p className="mt-1 font-medium text-teal-800">{el
            ? 'Πάτησε ένα από τα τέσσερα εικονίδια. Θα σου δείξουμε τι να κάνεις, βήμα βήμα.'
            : 'Choose one of the four icons. We’ll show you what to do, step by step.'}</p>
        </div>
      </div>
      <div id={instructionsId} hidden={!expanded}>
      {selected && expanded && <div className="mt-3 space-y-3 border-t border-stone-100 pt-3">
        <h3 className="text-sm font-semibold text-stone-800">{el ? 'Πώς το βάζω' : 'How to add it'} · {channels.find(channel => channel.key === selected)?.title}</h3>
        <ol className="list-decimal space-y-1.5 ps-5 text-sm leading-relaxed text-stone-700">
          <li>{el ? 'Πάτησε «Αντιγραφή συνδέσμου» παρακάτω.' : 'Press “Copy link” below.'}</li>
          {selected === 'instagram' && <>
            <li>{el ? 'Άνοιξε το Instagram της σχολής και πάτησε «Επεξεργασία προφίλ».' : 'Open your school’s Instagram profile and choose “Edit profile”.'}</li>
            <li>{el ? 'Στους «Συνδέσμους», πρόσθεσε τον σύνδεσμο που αντέγραψες. Ως τίτλο γράψε «Κλείσε μάθημα» και αποθήκευσε.' : 'Under “Links”, add the link you copied. Use “Book a class” as the title and save.'}</li>
          </>}
          {selected === 'facebook' && <>
            <li>{el ? 'Άνοιξε τη σελίδα της σχολής στο Facebook και την επεξεργασία των στοιχείων της.' : 'Open your school’s Facebook Page and edit its details.'}</li>
            <li>{el ? 'Στο πεδίο για ιστότοπο ή σύνδεσμο, βάλε αυτόν που αντέγραψες και αποθήκευσε.' : 'Paste the copied link into the website or links field and save.'}</li>
          </>}
          {selected === 'tiktok' && <>
            <li>{el ? 'Άνοιξε το TikTok της σχολής και πάτησε «Επεξεργασία προφίλ».' : 'Open your school’s TikTok profile and choose “Edit profile”.'}</li>
            <li>{el ? 'Αν υπάρχει επιλογή για σύνδεσμο ή ιστότοπο, βάλε αυτόν που αντέγραψες και αποθήκευσε.' : 'If a links or website option is available, paste the copied link there and save.'}</li>
          </>}
          {selected === 'website' && <>
            <li>{el ? 'Στείλε τον σύνδεσμο στον άνθρωπο που διαχειρίζεται το site της σχολής.' : 'Send the link to the person who manages your school’s website.'}</li>
            <li>{el ? 'Ζήτησέ του να προσθέσει κουμπί «Κλείσε μάθημα» που να ανοίγει αυτόν τον σύνδεσμο.' : 'Ask them to add a “Book a class” button that opens this link.'}</li>
          </>}
        </ol>
        <p className="text-xs leading-relaxed text-stone-600">{el
          ? 'Για να βάλεις τον σύνδεσμο σε ένα πεδίο, στο κινητό κράτησε πατημένο μέσα στο πεδίο και διάλεξε «Επικόλληση». Στον υπολογιστή κάνε δεξί κλικ μέσα στο πεδίο και διάλεξε «Επικόλληση».'
          : 'To paste the link into a field, touch and hold inside it on your phone, then choose “Paste”. On a computer, right-click inside the field and choose “Paste”.'}</p>
        {selected === 'tiktok' && <p className="rounded-lg bg-stone-50 p-2 text-xs text-stone-600">{el
          ? 'Δεν βλέπεις πεδίο συνδέσμου; Το TikTok δεν το διαθέτει σε όλους τους λογαριασμούς. Μπορείς να χρησιμοποιήσεις τον σύνδεσμο στο Instagram ή στο Facebook της σχολής.'
          : 'Can’t see a link field? TikTok does not offer it to every account. You can use your school’s Instagram or Facebook link instead.'}</p>}
        <div className="flex flex-wrap gap-2">
          <input aria-label={el ? 'Σύνδεσμος κράτησης' : 'Booking link'} readOnly value={link}
            onFocus={(event) => event.currentTarget.select()}
            className="min-w-0 flex-1 basis-48 rounded-lg border border-stone-200 px-3 py-2 text-xs text-stone-700" />
          <button type="button" onClick={() => void copy('link', link)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800">
            <Copy className="h-4 w-4" aria-hidden="true" />{el ? 'Αντιγραφή συνδέσμου' : 'Copy link'}
          </button>
        </div>
        {manual === 'link' && <p role="status" className="text-sm text-stone-600">{el
          ? 'Δεν έγινε αυτόματη αντιγραφή. Πάτησε μέσα στο πλαίσιο του συνδέσμου για να τον επιλέξεις και διάλεξε «Αντιγραφή» από το μενού της συσκευής σου.'
          : 'Automatic copying did not work. Tap the link field to select it, then choose “Copy” from your device’s menu.'}</p>}
        {copied === 'link' && <p role="status" className="text-sm font-medium text-teal-800">{el
          ? 'Ο σύνδεσμος αντιγράφηκε! Συνέχισε με το βήμα 2 παραπάνω.'
          : 'Link copied! Continue with step 2 above.'}</p>}
        <a href={link} target="_blank" rel="noopener noreferrer" className="inline-block text-sm font-medium text-teal-800 underline underline-offset-2">
          {el ? 'Δες τη σελίδα που θα ανοίγει στους πελάτες σου' : 'Preview the page your customers will see'}
        </a>
        {selected === 'website' && <details className="rounded-lg border border-stone-200 p-3">
          <summary className="cursor-pointer text-sm font-medium text-teal-800">{el ? 'Για τον διαχειριστή του site σου' : 'For your website manager'}</summary>
          <p className="mt-2 text-sm text-stone-600">{el ? 'Ο διαχειριστής μπορεί να χρησιμοποιήσει τον σύνδεσμο παραπάνω ή να ενσωματώσει το έτοιμο κουμπί με τον παρακάτω κώδικα.' : 'Your website manager can use the link above or embed the ready-made button using the code below.'}</p>
          <button type="button" onClick={() => void copy('html', schoolBookingButtonHtml(storeId, label))}
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-teal-200 px-3 py-2 text-sm font-semibold text-teal-800">
            <Code2 className="h-4 w-4" aria-hidden="true" />{el ? 'Αντιγραφή κώδικα κουμπιού' : 'Copy button code'}
          </button>
          {manual === 'html' && <textarea readOnly value={schoolBookingButtonHtml(storeId, label)}
            onFocus={(event) => event.currentTarget.select()} aria-label={el ? 'Κώδικας κουμπιού' : 'Button code'}
            className="mt-2 w-full rounded-lg border border-stone-300 p-2 text-xs" />}
          {copied === 'html' && <p role="status" className="mt-2 text-sm text-teal-800">{el ? 'Ο κώδικας κουμπιού αντιγράφηκε.' : 'Button code copied.'}</p>}
        </details>}
      </div>}
      </div>
    </section>
  );
}
