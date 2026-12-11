import { BrandLogo } from '@/components/BrandLogo';
import { useState } from 'react';
import { Instagram } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { PrivacyPolicyDialog } from '@/components/PrivacyPolicyDialog';

const instagramUrl = 'https://www.instagram.com/book.a.class/';
const tiktokUrl = 'https://www.tiktok.com/@bookaclass';
const socialClass = 'grid h-10 w-10 place-items-center rounded-lg transition hover:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

export function Footer() {
  const { t, lang } = useI18n();
  const [privacyOpen, setPrivacyOpen] = useState(false);

  return (
    <footer className="bg-stone-900 text-stone-300 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-6">
          <BrandLogo onDark />
          <div className="min-w-0 space-y-2 text-sm leading-relaxed text-stone-400">
            <p>
              {t('footer.desc')}
            </p>
            <p>{t('footer.schoolInvitation')}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
          <a href={instagramUrl} target="_blank" rel="noopener noreferrer" aria-label={lang === 'el' ? 'Book@Class στο Instagram' : 'Book@Class on Instagram'}
            className={socialClass + ' bg-gradient-to-tr from-amber-400 via-pink-600 to-violet-700 text-white'}>
            <Instagram className="h-5 w-5" aria-hidden="true" />
          </a>
          <a href={tiktokUrl} target="_blank" rel="noopener noreferrer" aria-label={lang === 'el' ? 'Book@Class στο TikTok' : 'Book@Class on TikTok'}
            className={socialClass + ' border border-stone-700 bg-black text-white'}>
            <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
              <path fill="#25f4ee" transform="translate(-.65 .55)" d="M15.5 2h2.7c.3 2.3 1.6 3.7 3.8 4v2.8a7 7 0 0 1-3.8-1.3v7.6a5.8 5.8 0 1 1-5.8-5.8h.8v2.9a3 3 0 1 0 2.3 2.9Z" />
              <path fill="#fe2c55" transform="translate(.65 -.4)" d="M15.5 2h2.7c.3 2.3 1.6 3.7 3.8 4v2.8a7 7 0 0 1-3.8-1.3v7.6a5.8 5.8 0 1 1-5.8-5.8h.8v2.9a3 3 0 1 0 2.3 2.9Z" />
              <path fill="currentColor" d="M15.5 2h2.7c.3 2.3 1.6 3.7 3.8 4v2.8a7 7 0 0 1-3.8-1.3v7.6a5.8 5.8 0 1 1-5.8-5.8h.8v2.9a3 3 0 1 0 2.3 2.9Z" />
            </svg>
          </a>
          </div>
          <figure className="ml-auto hidden shrink-0 items-center gap-3 lg:flex">
            <img src={import.meta.env.BASE_URL + 'bookaclass-qr.png'} width={80} height={80}
              alt={t('hero.qrAlt')} className="h-20 w-20 rounded-lg bg-white" />
            <figcaption className="text-sm text-stone-300">{t('hero.qrCaption')}</figcaption>
          </figure>
        </div>

        <div className="border-t border-stone-800 mt-8 pt-6">
          <p className="text-sm text-stone-500 text-center">
            {t('footer.copyright')}
          </p>
          <div className="mt-2 text-center">
            <button
              type="button"
              onClick={() => setPrivacyOpen(true)}
              className="text-sm text-stone-300 underline underline-offset-4 hover:text-white"
            >
              {t('lf.privacyPolicy')}
            </button>
          </div>
        </div>
      </div>
      <PrivacyPolicyDialog open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </footer>
  );
}
