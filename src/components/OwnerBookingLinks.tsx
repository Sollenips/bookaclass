import { useState } from 'react';
import { Code2, Copy, Facebook, Instagram, Link2, Globe } from 'lucide-react';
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
      <h2 className="flex items-center gap-2 text-sm font-bold text-stone-800">
        <Link2 className="h-4 w-4 text-teal-700" aria-hidden="true" />
        {el ? 'Σύνδεσμοι κρατήσεων της σχολής' : 'School booking links'}
      </h2>
      <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
      <div className="flex shrink-0 flex-wrap gap-2">
        {channels.map(({ key, title, icon: Icon }) => (
          <button key={key} type="button" aria-pressed={selected === key}
            onClick={() => { setSelected(selected === key ? null : key); setCopied(null); setManual(null); }}
            className={`flex h-16 w-16 flex-col items-center justify-center gap-1 rounded-lg border text-[11px] font-semibold transition-colors ${
              selected === key ? 'border-teal-600 bg-teal-50 text-teal-900' : 'border-teal-100 bg-white text-teal-800 hover:bg-teal-50'
            }`}>
            <Icon className="h-5 w-5" aria-hidden="true" />{title}
          </button>
        ))}
      </div>

        <div className="min-w-0 text-xs leading-relaxed text-stone-600 sm:border-s sm:border-stone-200 sm:ps-5">
          <p>{el
            ? 'Διάλεξε ένα εικονίδιο για να αντιγράψεις τον σύνδεσμο της σχολής σου. Οι επισκέπτες βλέπουν τα μαθήματά σου στο Book@Class και μπορούν να κάνουν κράτηση.'
            : 'Choose an icon to copy your school link. Visitors can view your classes and book on Book@Class.'}</p>
          <p className="mt-1">{el
            ? 'Για τα social, βάλε τον σύνδεσμο στο bio ή σε διαθέσιμο πεδίο συνδέσμου. Για το site, πάτησε Web και αντέγραψε τον κώδικα κουμπιού στο πεδίο HTML της σελίδας σου.'
            : 'For social media, paste the link in your bio or a supported link field. For your site, select Web and copy the button code into your page’s HTML block.'}</p>
        </div>
      </div>
      {selected && <div className="mt-3 space-y-2 border-t border-stone-100 pt-3">
        <div className="flex flex-wrap gap-2">
          <input aria-label={el ? 'Σύνδεσμος κράτησης' : 'Booking link'} readOnly value={link}
            onFocus={(event) => event.currentTarget.select()}
            className="min-w-0 flex-1 rounded-lg border border-stone-200 px-2 py-1.5 text-xs text-stone-700" />
          <button type="button" onClick={() => void copy('link', link)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50">
            <Copy className="h-4 w-4" aria-hidden="true" />{el ? 'Αντιγραφή' : 'Copy'}
          </button>
        </div>
        {selected === 'website' && <>
          <a href={link} target="_blank" rel="noopener noreferrer"
            className="inline-block rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white">{label}</a>
          <button type="button" onClick={() => void copy('html', schoolBookingButtonHtml(storeId, label))}
            className="ms-2 inline-flex items-center gap-1 text-xs font-semibold text-teal-800">
            <Code2 className="h-4 w-4" aria-hidden="true" />{el ? 'Αντιγραφή κώδικα κουμπιού' : 'Copy button code'}
          </button>
        </>}
        {manual === 'html' && <textarea readOnly value={schoolBookingButtonHtml(storeId, label)}
          onFocus={(event) => event.currentTarget.select()} aria-label={el ? 'Κώδικας κουμπιού' : 'Button code'}
          className="w-full rounded-lg border border-stone-300 p-2 text-xs" />}
        {manual === 'link' && <p className="text-xs text-stone-600">{el ? 'Επιλέξτε τον σύνδεσμο για χειροκίνητη αντιγραφή.' : 'Select the link to copy it manually.'}</p>}
        {copied && <p role="status" className="text-xs text-teal-800">{el ? 'Αντιγράφηκε.' : 'Copied.'}</p>}
      </div>}
    </section>
  );
}
