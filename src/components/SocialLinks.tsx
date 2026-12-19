import { Instagram } from 'lucide-react';
import { useI18n } from '@/lib/i18nContext';

const instagramUrl = 'https://www.instagram.com/book.a.class/';
const tiktokUrl = 'https://www.tiktok.com/@bookaclass';
const socialClass = 'grid h-7 w-7 shrink-0 sm:h-8 sm:w-8 place-items-center rounded-lg transition hover:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700';

export function SocialLinks({ className }: { className: string }) {
  const { lang } = useI18n();
  return (
    <div className={className}>
      <a href={instagramUrl} target="_blank" rel="noopener noreferrer" aria-label={lang === 'el' ? 'Book@Class στο Instagram' : 'Book@Class on Instagram'}
        className={socialClass + ' bg-[radial-gradient(circle_at_25%_105%,#ffdc80_0%,#fcaf45_22%,#f56040_39%,#e1306c_57%,#c13584_72%,#833ab4_88%,#405de6_100%)] text-white '}>
        <Instagram className="h-[18px] w-[18px] drop-shadow-sm" strokeWidth={2.2} aria-hidden="true" />
      </a>
      <a href={tiktokUrl} target="_blank" rel="noopener noreferrer" aria-label={lang === 'el' ? 'Book@Class στο TikTok' : 'Book@Class on TikTok'}
        className={socialClass + ' border border-stone-700 bg-black text-white'}>
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
          <path fill="#25f4ee" transform="translate(-.65 .55)" d="M15.5 2h2.7c.3 2.3 1.6 3.7 3.8 4v2.8a7 7 0 0 1-3.8-1.3v7.6a5.8 5.8 0 1 1-5.8-5.8h.8v2.9a3 3 0 1 0 2.3 2.9Z" />
          <path fill="#fe2c55" transform="translate(.65 -.4)" d="M15.5 2h2.7c.3 2.3 1.6 3.7 3.8 4v2.8a7 7 0 0 1-3.8-1.3v7.6a5.8 5.8 0 1 1-5.8-5.8h.8v2.9a3 3 0 1 0 2.3 2.9Z" />
          <path fill="currentColor" d="M15.5 2h2.7c.3 2.3 1.6 3.7 3.8 4v2.8a7 7 0 0 1-3.8-1.3v7.6a5.8 5.8 0 1 1-5.8-5.8h.8v2.9a3 3 0 1 0 2.3 2.9Z" />
        </svg>
      </a>
      <a href="https://www.facebook.com/profile.php?id=61597058687977" target="_blank" rel="noopener noreferrer"
        aria-label={lang === 'el' ? 'Book.A.Class στο Facebook' : 'Book.A.Class on Facebook'}
        className={socialClass + ' bg-[#0866ff] text-white'}>
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true">
          <path d="M14 22v-8h2.8l.5-3.3H14V8.6c0-1 .4-1.6 1.7-1.6h1.7V4a22 22 0 0 0-2.5-.2c-2.6 0-4.4 1.6-4.4 4.5v2.4H8V14h2.5v8z" />
        </svg>
      </a>
    </div>
  );
}
