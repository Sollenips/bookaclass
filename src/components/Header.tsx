import { BrandLogo } from '@/components/BrandLogo';
import { LayoutDashboard, ChevronDown, LogIn, Eye, Instagram, ListChecks, UserPlus, Store as StoreIcon } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { useI18n } from '@/lib/i18n';
import { profileAvatar, useAuth } from '@/lib/auth';
import { useAccessibility } from '@/lib/accessibility';
import { LanguageFlags } from '@/components/LanguageFlags';

type Props = {
  onLogoClick: () => void;
  onAdminClick: () => void;
  onMemberClick: () => void;
  onHowItWorks: () => void;
  onListSchool: () => void;
};

const navAction = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-600 font-semibold text-white shadow-sm transition-colors hover:bg-teal-700';
const desktopAction = navAction + ' px-3.5 py-1.5';
const mobileAction = navAction + ' min-w-0 justify-center gap-1 px-1.5 py-2 text-[11px] min-[380px]:text-xs [&_svg]:h-3.5 [&_svg]:w-3.5';

function SchoolOptions({ onListSchool, actionClass }: { onListSchool: () => void; actionClass: string }) {
  const { t } = useI18n();
  const options = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !options.current?.contains(event.target)) {
        options.current?.removeAttribute('open');
      }
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, []);

  const optionClass = 'flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-stone-800 hover:bg-teal-50';
  return (
    <details ref={options} className="lg:relative" onKeyDown={(event) => {
      if (event.key === 'Escape' && options.current?.open) {
        options.current.open = false;
        options.current.querySelector('summary')?.focus();
      }
    }}>
      <summary className={actionClass + ' cursor-pointer list-none [&::-webkit-details-marker]:hidden'}>
        <StoreIcon className="h-4 w-4" aria-hidden="true" />
        {t('nav.yourSchool')}
        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
      </summary>
      <div className="absolute left-0 top-full z-50 mt-1.5 w-56 rounded-xl border border-stone-200 bg-white p-1.5 shadow-lg lg:left-auto lg:right-0">
        <button type="button" className={optionClass} onClick={() => {
          options.current?.removeAttribute('open');
          onListSchool();
        }}>
          <StoreIcon className="h-4 w-4 text-teal-700" aria-hidden="true" />
          {t('nav.listSchool')}
        </button>
        <a href="https://schools.bookaclass.gr/" className={optionClass}>
          <LogIn className="h-4 w-4 text-teal-700" aria-hidden="true" />
          {t('nav.partnerSignIn')}
        </a>
      </div>
    </details>
  );
}

const instagramUrl = 'https://www.instagram.com/book.a.class/';
const tiktokUrl = 'https://www.tiktok.com/@bookaclass';
const socialClass = 'grid h-7 w-7 shrink-0 sm:h-8 sm:w-8 place-items-center rounded-lg transition hover:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700';

export function Header({ onLogoClick, onAdminClick, onMemberClick, onHowItWorks, onListSchool }: Props) {
  const { t, lang } = useI18n();
  const { user, isAdmin, isMember } = useAuth();
  const fullName = user?.user_metadata.full_name;
  const nameParts = typeof fullName === 'string' ? fullName.trim().split(/\s+/).filter(Boolean) : [];
  const initials = nameParts.length > 1
    ? [...nameParts[0]][0] + [...nameParts[nameParts.length - 1]][0]
    : [...(nameParts[0] || user?.email || '')][0] ?? '';
  const ProfileIcon = profileAvatar(user?.user_metadata.profile_avatar).Icon;
  const { cbMode, setCbMode } = useAccessibility();
  const [accessibilityOpen, setAccessibilityOpen] = useState(false);
  const a11yMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (a11yMenuRef.current?.contains(target)) return;
      setAccessibilityOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const cbOptions = [
    { value: 'off' as const, label: lang === 'en' ? 'Off' : 'Ανενεργό' },
    { value: 'protanopia' as const, label: lang === 'en' ? 'Red-blind (Protanopia)' : 'Κόκκινο-τυφλός (Πρωτανοπία)' },
    { value: 'deuteranopia' as const, label: lang === 'en' ? 'Green-blind (Deuteranopia)' : 'Πράσινο-τυφλός (Δευτερανοπία)' },
    { value: 'tritanopia' as const, label: lang === 'en' ? 'Blue-blind (Tritanopia)' : 'Μπλε-τυφλός (Τριτανοπία)' },
  ];

  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-stone-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 2xl:max-w-none 2xl:pl-[max(2rem,calc((100%-80rem)/2+2rem))] 2xl:pr-[max(1rem,calc((100%-90rem)/2+2rem-clamp(14px,1.8vw,26px)-7rem))]">
        <div className="flex min-h-[4.25rem] items-center justify-between gap-2 py-2 max-[380px]:flex-wrap sm:min-h-20">
          <button
            type="button"
            onClick={onLogoClick}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
            aria-label="Book@Class home"
          >
            <BrandLogo />
          </button>

          <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1 sm:gap-3">
            <nav className="hidden lg:flex items-center gap-2 xl:gap-4 text-sm font-medium text-stone-600">
              <a href="#how-it-works" onClick={(event) => { event.preventDefault(); onHowItWorks(); }} className={desktopAction}>
                <ListChecks className="h-4 w-4" aria-hidden="true" />
                {t('nav.howItWorks')}
              </a>
              {!user && (
                <button type="button" onClick={onMemberClick} className={desktopAction}>
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  {t('student.join')}
                </button>
              )}
              <SchoolOptions onListSchool={onListSchool} actionClass={desktopAction} />
            </nav>

            {/* Colorblind accessibility toggle */}
            <div className="relative" ref={a11yMenuRef}>
              <button
                onClick={() => setAccessibilityOpen((open) => !open)}
                className={`inline-flex items-center gap-1.5 px-2 py-2 sm:px-3 sm:py-1.5 rounded-lg border text-sm font-semibold transition-colors ${
                  cbMode !== 'off'
                    ? 'border-teal-500 text-teal-700 bg-teal-50'
                    : 'border-stone-200 text-stone-600 hover:border-teal-300 hover:text-teal-600'
                }`}
                aria-label="Colorblind mode"
                aria-expanded={accessibilityOpen}
              >
                <Eye className="w-4 h-4" />
              </button>
              {accessibilityOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white rounded-xl border border-stone-200 shadow-lg py-2 z-50">
                  <p className="px-3 py-1.5 text-xs font-semibold text-stone-400 uppercase tracking-wide">
                    {t('nav.colorblindMode')}
                  </p>
                  {cbOptions.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => {
                        setCbMode(opt.value);
                        setAccessibilityOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 text-sm transition-colors ${
                        cbMode === opt.value
                          ? 'bg-teal-50 text-teal-700 font-semibold'
                          : 'text-stone-600 hover:bg-stone-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={onAdminClick}
              aria-label={user && isAdmin ? t('admin.title') : t('auth.signIn')}
              title={user && isAdmin ? t('admin.title') : t('auth.signIn')}
              className="inline-flex items-center gap-1.5 px-2 py-2 sm:px-3 sm:py-1.5 rounded-lg border border-stone-200 text-sm font-semibold text-stone-600 hover:border-teal-300 hover:text-teal-600 transition-colors"
            >
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
            </button>

            {isMember && (
              <button type="button" onClick={onMemberClick} aria-label={t('student.profile')} title={t('student.profile')}
                className="relative ml-1.5 flex shrink-0 items-center gap-1 rounded-full text-teal-800 sm:ml-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700 sm:gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-full border border-teal-200 bg-teal-50 hover:bg-teal-100 sm:h-9 sm:w-9">
                  <ProfileIcon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-xs font-bold sm:text-sm" aria-hidden="true">{initials.toLocaleUpperCase(lang)}</span>
              </button>
            )}
            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <LanguageFlags />
              <a href={instagramUrl} target="_blank" rel="noopener noreferrer" aria-label={lang === 'el' ? 'Book@Class στο Instagram' : 'Book@Class on Instagram'}
                className={socialClass + ' bg-[radial-gradient(circle_at_25%_105%,#ffdc80_0%,#fcaf45_22%,#f56040_39%,#e1306c_57%,#c13584_72%,#833ab4_88%,#405de6_100%)] text-white ml-[clamp(0.75rem,2.4vw,2.5rem)] 2xl:ml-[calc(6.73rem+19.5px)]'}>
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
          </div>
        </div>
        <nav className={`relative grid ${user ? 'grid-cols-2' : 'grid-cols-[1.15fr_0.72fr_1.13fr]'} items-center gap-1.5 pb-2 text-xs font-semibold text-stone-600 lg:hidden`}>
          <a href="#how-it-works" onClick={(event) => { event.preventDefault(); onHowItWorks(); }} className={mobileAction}>
            <ListChecks className="h-4 w-4" aria-hidden="true" />
            {t('nav.howItWorks')}
          </a>
          {!user && (
            <button type="button" onClick={onMemberClick} className={mobileAction}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              {t('student.join')}
            </button>
          )}
          <SchoolOptions onListSchool={onListSchool} actionClass={mobileAction} />
        </nav>
      </div>
    </header>
  );
}
