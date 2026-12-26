import { useState } from 'react';
import { ChevronRight, Code2, Copy, Facebook, Instagram, Link2, Music2 } from 'lucide-react';
import { schoolBookingButtonHtml, schoolBookingLink } from '@/lib/schoolBookingLinks';

export function OwnerBookingLinks({ storeId, el }: { storeId: string; el: boolean }) {
  const [copied, setCopied] = useState<string | null>(null);
  const [manual, setManual] = useState<string | null>(null);
  const instagram = schoolBookingLink(storeId, 'instagram');
  const facebook = schoolBookingLink(storeId, 'facebook');
  const tiktok = schoolBookingLink(storeId, 'tiktok');
  const website = schoolBookingLink(storeId, 'website');
  const label = el ? 'Κλείσε μάθημα μέσω Book@Class' : 'Book a class via Book@Class';
  const html = schoolBookingButtonHtml(storeId, label);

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
    <details className="group order-2 rounded-xl border border-teal-100 bg-white px-4 py-3 lg:order-none">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-bold text-stone-800 [&::-webkit-details-marker]:hidden">
        <ChevronRight className="h-4 w-4 shrink-0 text-teal-700 transition-transform group-open:rotate-90" aria-hidden="true" />
        <Link2 className="h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
        {el ? 'Σύνδεσμοι κρατήσεων της σχολής' : 'School booking links'}
        <span className="ms-auto hidden text-xs font-medium text-stone-500 sm:inline">Instagram · Facebook · TikTok · Web</span>
      </summary>
      <div className="mt-3 space-y-3 border-t border-stone-100 pt-3">
      <p className="text-sm text-stone-600">{el
        ? 'Μοιραστείτε τον σύνδεσμο της σχολής σας. Οι επισκέπτες βλέπουν τα δημοσιευμένα μαθήματα στο Book@Class.'
        : 'Share your school link. Visitors can see your published classes on Book@Class.'}</p>
      {[
        { key: 'instagram', title: 'Instagram', value: instagram, icon: Instagram },
        { key: 'facebook', title: 'Facebook', value: facebook, icon: Facebook },
        { key: 'tiktok', title: 'TikTok', value: tiktok, icon: Music2 },
        { key: 'website', title: el ? 'Σύνδεσμος για το site' : 'Website link', value: website, icon: Link2 },
        { key: 'html', title: el ? 'Κουμπί για το site' : 'Website button', value: html, icon: Code2 },
      ].map(({ key, title, value, icon: Icon }) => (
        <div key={key} className="rounded-lg border border-stone-200 px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-stone-800"><Icon className="h-4 w-4 text-teal-700" aria-hidden="true" />{title}</span>
            <button type="button" onClick={() => void copy(key, value)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 px-3 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-50">
              <Copy className="h-4 w-4" aria-hidden="true" />{el ? 'Αντιγραφή' : 'Copy'}
            </button>
          </div>
          {key === 'html' && <a href={website} target="_blank" rel="noopener noreferrer"
            className="mt-2 inline-block rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white">{label}</a>}
          {manual === key && <textarea readOnly value={value} onFocus={(event) => event.currentTarget.select()}
            aria-label={title} className="mt-2 w-full rounded-lg border border-stone-300 p-2 text-xs" />}
          {copied === key && <p role="status" className="mt-2 text-xs text-teal-800">{el ? 'Αντιγράφηκε.' : 'Copied.'}</p>}
        </div>
      ))}
      </div>
    </details>
  );
}
