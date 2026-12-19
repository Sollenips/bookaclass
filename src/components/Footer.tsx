import { SocialLinks } from '@/components/SocialLinks';
import { BrandLogo } from '@/components/BrandLogo';
import { useState } from 'react';
import { useI18n } from '@/lib/i18nContext';
import { PrivacyPolicyDialog } from '@/components/PrivacyPolicyDialog';
import { CookieFooterLinks } from '@/components/CookieConsent';

export function Footer() {
  const { t } = useI18n();
  const [privacyOpen, setPrivacyOpen] = useState(false);

  return (
    <footer className="bg-stone-900 text-stone-300 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-col items-start gap-4 lg:flex-row lg:items-center lg:gap-6">
          <BrandLogo onDark />
          <div className="min-w-0 space-y-2 text-sm leading-relaxed text-stone-400">
            <p>
              {t('footer.desc')}
            </p>
            <p>{t('footer.schoolInvitation')}</p>
          </div>
          <figure className="flex shrink-0 items-center gap-3 lg:ml-auto">
            <img src={import.meta.env.BASE_URL + 'bookaclass-qr.png'} width={80} height={80}
              alt={t('hero.qrAlt')} className="h-20 w-20 rounded-lg bg-white" />
            <figcaption className="text-sm text-stone-300">{t('hero.qrCaption')}</figcaption>
          </figure>
          <SocialLinks className="flex items-center gap-2 self-center lg:hidden [&_a]:h-10 [&_a]:w-10" />
        </div>

        <div className="border-t border-stone-800 mt-8 pt-6">
          <p className="text-sm text-stone-500 text-center">
            {t('footer.copyright')}
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-2 text-center">
            <button
              type="button"
              onClick={() => setPrivacyOpen(true)}
              className="text-sm text-stone-300 underline underline-offset-4 hover:text-white"
            >
              {t('lf.privacyPolicy')}
            </button>
            <CookieFooterLinks dark />
          </div>
        </div>
      </div>
      <PrivacyPolicyDialog open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </footer>
  );
}
