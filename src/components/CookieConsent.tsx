import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, Cookie, X } from 'lucide-react';
import { useI18n } from '@/lib/i18nContext';
import { clearRecommendations, CONSENT_KEY, CONSENT_VERSION, readConsent, type CookieConsent } from '@/lib/classRecommendations';

type CookieContextValue = { openSettings: () => void; openPolicy: () => void };
const CookieContext = createContext<CookieContextValue | null>(null);

export function CookieConsentProvider({ children }: { children: ReactNode }) {
  const { lang } = useI18n();
  const el = lang === 'el';
  const [consent, setConsent] = useState<CookieConsent | null>(readConsent);
  const [panel, setPanel] = useState<'banner' | 'settings' | null>(() => readConsent() ? null : 'banner');
  const [policyOpen, setPolicyOpen] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [personalization, setPersonalization] = useState(false);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== CONSENT_KEY && event.key !== null) return;
      const next = readConsent();
      if (!next?.personalization) clearRecommendations();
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

  function save(a: boolean, m: boolean, p: boolean) {
    const next: CookieConsent = { necessary: true, analytics: a, marketing: m, personalization: p, date: new Date().toISOString(), version: CONSENT_VERSION };
    try { localStorage.setItem(CONSENT_KEY, JSON.stringify(next)); } catch { /* Storage unavailable. */ }
    if (!p) clearRecommendations();
    setConsent(next);
    setPanel(null);
    document.dispatchEvent(new CustomEvent('bookaclass:consent', { detail: next, bubbles: true }));
  }

  function openSettings() {
    setAnalytics(consent?.analytics ?? false);
    setMarketing(consent?.marketing ?? false);
    setPersonalization(consent?.personalization ?? false);
    setPanel('settings');
  }

  const buttonClass = 'rounded-lg border border-teal-700 px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700';
  return (
    <CookieContext.Provider value={{ openSettings, openPolicy: () => setPolicyOpen(true) }}>
      {children}
      {panel && (
        <section role="region" aria-labelledby="cookie-consent-title"
          className="fixed bottom-4 left-4 z-[70] max-h-[85vh] w-[calc(100vw-2rem)] max-w-[390px] overflow-y-auto rounded-2xl border border-teal-100 bg-white p-4 text-stone-900 shadow-xl">
          {panel === 'settings' && (
            <button type="button" onClick={() => setPanel('banner')}
              className="mb-2 inline-flex items-center gap-1.5 rounded text-sm font-semibold text-teal-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">
              <ArrowLeft aria-hidden="true" className="h-4 w-4" /> {el ? 'Πίσω' : 'Back'}
            </button>
          )}
          <h2 id="cookie-consent-title" className="mb-1.5 flex items-center gap-2 text-base font-bold text-teal-900">
            <Cookie aria-hidden="true" className="h-5 w-5" /> Book@Class Cookies
          </h2>
          <p className="text-sm leading-snug text-stone-600">
            {el ? 'Χρησιμοποιούμε απαραίτητη αποθήκευση για τη λειτουργία του site. Προαιρετικά μπορείς να επιτρέψεις εξατομικευμένες προτάσεις μαθημάτων.'
              : 'We use essential storage to run the site. You can optionally allow personalized class recommendations.'}
          </p>
          {panel === 'settings' && (
            <div className="mt-3 space-y-2 border-t border-teal-100 pt-3 text-sm">
              <label className="flex items-center justify-between gap-3">
                <span>{el ? 'Απαραίτητα' : 'Essential'}</span><input type="checkbox" checked disabled />
              </label>
              <label className="flex items-center justify-between gap-3">
                <span>{el ? 'Αναλυτικά' : 'Analytics'}</span>
                <input type="checkbox" checked={analytics} onChange={(e) => setAnalytics(e.target.checked)} className="accent-teal-700" />
              </label>
              <label className="flex items-center justify-between gap-3">
                <span>{el ? 'Μάρκετινγκ' : 'Marketing'}</span>
                <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} className="accent-teal-700" />
              </label>
              <label className="flex items-center justify-between gap-3">
                <span>{el ? 'Εξατομικευμένες προτάσεις' : 'Personalized recommendations'}</span>
                <input type="checkbox" checked={personalization} onChange={(e) => setPersonalization(e.target.checked)} className="accent-teal-700" />
              </label>
              <p className="text-xs text-stone-500">{el ? 'Θυμόμαστε την τελευταία κατηγορία ενδιαφέροντος στη συσκευή σου για 30 ημέρες. Τα αναλυτικά και το μάρκετινγκ δεν είναι ενεργά.'
                : 'We remember your last interest category on this device for 30 days. Analytics and marketing tools are not currently enabled.'}</p>
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {panel === 'banner' ? <>
              <button type="button" className={buttonClass} onClick={() => save(true, true, true)}>{el ? 'Αποδοχή όλων' : 'Accept all'}</button>
              <button type="button" className={buttonClass} onClick={() => save(false, false, false)}>{el ? 'Απόρριψη όλων' : 'Reject all'}</button>
              <button type="button" className={buttonClass} onClick={openSettings}>{el ? 'Ρυθμίσεις' : 'Settings'}</button>
            </> : <>
              <button type="button" className={buttonClass} onClick={() => save(analytics, marketing, personalization)}>{el ? 'Αποθήκευση' : 'Save choices'}</button>
              <button type="button" className={buttonClass} onClick={() => save(false, false, false)}>{el ? 'Απόρριψη όλων' : 'Reject all'}</button>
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
            <p>{el ? 'Το Book@Class χρησιμοποιεί αποθήκευση στον browser για τη σύνδεση, τη γλώσσα, την προσβασιμότητα και τις προτιμήσεις σου.'
              : 'Book@Class uses browser storage for account sessions, language, accessibility settings and preferences.'}</p>
            <p className="mt-3">{el ? 'Με τη συγκατάθεσή σου αποθηκεύουμε στην ίδια συσκευή την τελευταία κατηγορία που αναζήτησες, για έως 30 ημέρες, ώστε να προτείνουμε σχετικά μαθήματα σε επόμενη επίσκεψη. Δεν αποθηκεύουμε εδώ το κείμενο αναζήτησης. Μπορείς να ανακαλέσεις τη συγκατάθεση στις ρυθμίσεις cookies και να διαγραφεί η προτίμηση.'
              : 'With your consent, we store your last searched category on this device for up to 30 days to suggest related classes on a later visit. We do not store the search text for this purpose. You can withdraw consent in Cookie settings to delete the preference.'}</p>
            <p className="mt-3">{el ? 'Η επιλογή cookies παραμένει στον browser μέχρι να την αλλάξεις ή να διαγράψεις τα δεδομένα του site. Τα εργαλεία αναλυτικών και διαφήμισης δεν είναι ενεργά.'
              : 'Your cookie choice stays in your browser until you change it or clear site data. Analytics and advertising tools are not currently enabled.'}</p>
            <p className="mt-3">{el ? 'Όταν ανοίγεις τον χάρτη, οι εικόνες του φορτώνονται από το OpenStreetMap. Δες την ' : 'When you open the map, tiles are loaded from OpenStreetMap. See its '}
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
