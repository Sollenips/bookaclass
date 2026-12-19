import { createContext, useContext } from 'react';

export type Lang = 'en' | 'el';
type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (key: string, params?: Record<string, string | number>) => string; tCat: (cat: string, language?: Lang) => string; tArea: (area: string) => string };

export const I18nContext = createContext<Ctx | null>(null);

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
