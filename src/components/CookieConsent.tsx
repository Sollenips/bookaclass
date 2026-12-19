import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Cookie, X } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

const STORAGE_KEY = 'bookaclass_cookie_consent';
const CONSENT_VERSION = 1;
type Consent = { necessary: true; analytics: boolean; marketing: boolean; date: string; version: number };
type CookieContextValue = { openSettings: () => void; openPolicy: () => void };
const CookieContext = createContext<CookieContextValue | null>(null);

function readConsent(): Consent | null {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return value?.version === CONSENT_VERSION && value.necessary === true
      && typeof value.analytics === 'boolean' && typeof value.marketing === 'boolean'
      && typeof value.date === 'string' ? value : null;
  } catch {
    return null;
  }
}

export function CookieConsentProvider({ children }: { children: ReactNode }) {
  const { lang } = useI18n();
  const el = lang === 'el';
  const [consent, setConsent] = useState<Consent | null>(readConsent);
  const [panel, setPanel] = useState<'banner' | 'settings' | null>(() => readConsent() ? null : 'banner');
  const [policyOpen, setPolicyOpen] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY && event.key !== null) return;
      const next = readConsent();
      setConsent(next);
      setPanel(next ? null : 'banner');
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  useEffect(() => {
    if (!policyOpen) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setPolicyOpen(false); };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [policyOpen]);

  function save(a: boolean, m: boolean) {
    const next: Consent = { necessary: true, analytics: a, marketing: m, date: new Date().toISOString(), version: CONSENT_VERSION };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* Choice remains in memory. */ }
    setConsent(next);
    setPanel(null);
    document.dispatchEvent(new CustomEvent('bookaclass:consent', { detail: next, bubbles: true }));
  }

  function openSettings() {
    setAnalytics(consent?.analytics ?? false);
    setMarketing(consent?.marketing ?? false);
    setPanel('settings');
  }

  const buttonClass = 'rounded-lg border border-teal-700 px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700';
  return (
    <CookieContext.Provider value={{ openSettings, openPolicy: () => setPolicyOpen(true) }}>
      {children}
      {panel && (
        <section role="region" aria-labelledby="cookie-consent-title"
          className="fixed bottom-4 left-4 z-[70] w-[calc(100vw-2rem)] max-w-[390px] rounded-2xl border border-teal-100 bg-white p-4 text-stone-900 shadow-xl">
          <h2 id="cookie-consent-title" className="mb-1.5 flex items-center gap-2 text-base font-bold text-teal-900">
            <Cookie aria-hidden="true" className="h-5 w-5" /> Book@Class Cookies
          </h2>
          <p className="text-sm leading-snug text-stone-600">
            {el ? 'Χρησιμοποιούμε απαραίτητη αποθήκευση για τη λειτουργία του site. Επίλεξε αν θέλεις προαιρετικά cookies.'
              : 'We use essential storage to run the site. Choose whether to allow optional cookies.'}
          </p>
          {panel === 'settings' && (
            <div className="mt-3 space-y-2 border-t border-teal-100 pt-3 text-sm">
              <label className="flex items-center justify-between gap-3">
                <span>{el ? 'Απαραίτητα' : 'Essential'}</span>
                <input type="checkbox" checked disabled />
              </label>
              <label className="flex items-center justify-between gap-3">
                <span>{el ? 'Στατιστικά' : 'Analytics'}</span>
                <input type="checkbox" checked={analytics} onChange={(e) => setAnalytics(e.target.checked)} className="accent-teal-700" />
              </label>
              <label className="flex items-center justify-between gap-3">
                <span>{el ? 'Μάρκετινγκ' : 'Marketing'}</span>
                <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} className="accent-teal-700" />
              </label>
              <p className="text-xs text-stone-500">{el ? 'Δεν έχουν ενεργοποιηθεί ακόμη προαιρετικά εργαλεία παρακολούθησης.' : 'Optional tracking tools are not currently enabled.'}</p>
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {panel === 'banner' ? <>
              <button type="button" className={buttonClass} onClick={() => save(true, true)}>{el ? 'Αποδοχή όλων' : 'Accept all'}</button>
              <button type="button" className={buttonClass} onClick={() => save(false, false)}>{el ? 'Απόρριψη όλων' : 'Reject all'}</button>
              <button type="button" className={buttonClass} onClick={openSettings}>{el ? 'Ρυθμίσεις' : 'Settings'}</button>
            </> : <>
              <button type="button" className={buttonClass} onClick={() => save(analytics, marketing)}>{el ? 'Αποθήκευση' : 'Save choices'}</button>
              <button type="button" className={buttonClass} onClick={() => save(false, false)}>{el ? 'Απόρριψη όλων' : 'Reject all'}</button>
              {consent && <button type="button" className={buttonClass} onClick={() => setPanel(null)}>{el ? 'Κλείσιμο' : 'Close'}</button>}
            </>}
          </div>
          <button type="button" onClick={() => setPolicyOpen(true)} className="mt-2 text-xs text-teal-800 underline underline-offset-2">
            {el ? 'Πολιτική cookies' : 'Cookie policy'}
          </button>
        </section>
      )}
      {policyOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-stone-900/50 p-4" onClick={() => setPolicyOpen(false)}>
          <section role="dialog" aria-modal="true" aria-labelledby="cookie-policy-title"
            className="relative max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 text-sm leading-relaxed text-stone-700 shadow-xl"
            onClick={(event) => event.stopPropagation()}>
            <button type="button" autoFocus onClick={() => setPolicyOpen(false)} aria-label={el ? 'Κλείσιμο' : 'Close'}
              className="absolute right-4 top-4 text-stone-600"><X className="h-5 w-5" /></button>
            <h2 id="cookie-policy-title" className="mb-3 pr-7 text-xl font-bold text-teal-900">{el ? 'Πολιτική cookies' : 'Cookie policy'}</h2>
            <p>{el ? 'Το Book@Class χρησιμοποιεί τοπική αποθήκευση στον browser για τη σύνδεση λογαριασμού, τη γλώσσα, τις ρυθμίσεις προσβασιμότητας και τις επιλογές που ζητάς να αποθηκευτούν.'
              : 'Book@Class uses browser storage for account sessions, language, accessibility settings and preferences you ask us to save.'}</p>
            <p className="mt-3">{el ? 'Η επιλογή cookies αποθηκεύεται στον browser μέχρι να την αλλάξεις ή να διαγράψεις τα δεδομένα του site. Μπορείς να την αλλάξεις από τις Ρυθμίσεις cookies στο κάτω μέρος της σελίδας.'
              : 'Your cookie choice is stored in your browser until you change it or clear site data. You can change it using Cookie settings in the footer.'}</p>
            <p className="mt-3">{el ? 'Προαιρετικά εργαλεία στατιστικών ή διαφήμισης δεν είναι ενεργοποιημένα αυτή τη στιγμή. Αν προστεθούν, θα ενεργοποιούνται μόνο με τη συγκατάθεσή σου.'
              : 'Optional analytics and advertising tools are not currently enabled. If added, they will require your consent.'}</p>
            <p className="mt-3">{el ? 'Όταν ανοίγεις τον χάρτη, φορτώνονται πλακίδια από το OpenStreetMap. Δες την ' : 'When you open the map, tiles are loaded from OpenStreetMap. See its '}
              <a className="text-teal-800 underline" href="https://osmfoundation.org/wiki/Privacy_Policy" target="_blank" rel="noreferrer">{el ? 'πολιτική απορρήτου του OpenStreetMap' : 'privacy policy'}</a>.
            </p>
            <button type="button" className={buttonClass + ' mt-4'} onClick={() => { setPolicyOpen(false); openSettings(); }}>
              {el ? 'Ρυθμίσεις cookies' : 'Cookie settings'}
            </button>
          </section>
        </div>
      )}
    </CookieContext.Provider>
  );
}

export function CookieFooterLinks({ dark = false }: { dark?: boolean }) {
  const context = useContext(CookieContext);
  const { lang } = useI18n();
  if (!context) return null;
  const style = 'text-sm underline underline-offset-4 ' + (dark ? 'text-stone-300 hover:text-white' : 'text-teal-800 hover:text-teal-950');
  return <>
    <button type="button" className={style} onClick={context.openSettings}>{lang === 'el' ? 'Ρυθμίσεις cookies' : 'Cookie settings'}</button>
    <button type="button" className={style} onClick={context.openPolicy}>{lang === 'el' ? 'Πολιτική cookies' : 'Cookie policy'}</button>
  </>;
}
