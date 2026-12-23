import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useI18n } from '@/lib/i18nContext';
import { PrivacyPolicyDialog } from '@/components/PrivacyPolicyDialog';
import { CookieFooterLinks } from '@/components/CookieConsent';

export function Footer({ forSchools = false }: { forSchools?: boolean }) {
  const { lang } = useI18n();
  const el = lang === 'el';
  const [privacyOpen, setPrivacyOpen] = useState(false);

  return (
    <footer className="mt-auto border-t border-[#d9f0ec] bg-white px-6 pb-4 pt-5 text-[#5b6b6a]">
      <div className="mx-auto max-w-[1100px] text-center">
        <nav aria-label={el ? 'Νομικές πληροφορίες' : 'Legal information'} className="flex flex-col items-center gap-2 text-sm">
          <button type="button" onClick={() => setPrivacyOpen(true)}
            className="inline-flex items-center gap-1.5 rounded text-base font-semibold text-[#0f9b8e] hover:text-[#0b7a70] focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            {el ? 'Πολιτική απορρήτου και όροι σχολών' : 'Privacy policy and school terms'}
          </button>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <CookieFooterLinks />
          </div>
        </nav>
        <div className="mt-4 border-t border-[#e8efee] pt-3 text-[13px] text-[#617371]">
          <a className="hover:text-[#0f9b8e]" href={forSchools ? 'https://bookaclass.gr/' : '/'}>Book@Class</a>
          {' · '}
          <a className="hover:text-[#0f9b8e]" href="mailto:info@bookaclass.gr">info@bookaclass.gr</a>
        </div>
      </div>
      <PrivacyPolicyDialog open={privacyOpen} forSchools={forSchools} combined onClose={() => setPrivacyOpen(false)} />
    </footer>
  );
}
