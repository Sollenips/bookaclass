import { INTEREST_OPTIONS } from './constants.ts';
import { normalizeSearch } from './classSearch.ts';

export const RECOMMENDATION_KEY = 'bookaclass_recommendation_v1';
export const CONSENT_KEY = 'bookaclass_cookie_consent';
export const CONSENT_VERSION = 3;
const SESSION_KEY = 'bookaclass_recommendation_session';
const SESSION_TIME_KEY = 'bookaclass_recommendation_session_time';
const DISMISSED_KEY = 'bookaclass_recommendation_dismissed';
const MAX_AGE = 30 * 24 * 60 * 60 * 1000;

export type CookieConsent = {
  necessary: true;
  analytics: boolean;
  marketing: boolean;
  personalization: boolean;
  date: string;
  version: number;
};

export function readConsent(): CookieConsent | null {
  try {
    const value = JSON.parse(localStorage.getItem(CONSENT_KEY) ?? 'null');
    return value?.version === CONSENT_VERSION && value.necessary === true
      && typeof value.analytics === 'boolean' && typeof value.marketing === 'boolean'
      && typeof value.personalization === 'boolean' && typeof value.date === 'string' ? value : null;
  } catch { return null; }
}

export function clearRecommendations() {
  try {
    localStorage.removeItem(RECOMMENDATION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_TIME_KEY);
    sessionStorage.removeItem(DISMISSED_KEY);
  } catch { /* Storage unavailable. */ }
}

export function resolveInterest(query: string, label: (category: string) => string): string | null {
  const normalized = normalizeSearch(query);
  if (!normalized) return null;
  return INTEREST_OPTIONS.find((category) =>
    normalizeSearch(category) === normalized || normalizeSearch(label(category)) === normalized
  ) ?? null;
}

export function recommendationSession(): string | null {
  try {
    const now = Date.now();
    let id = sessionStorage.getItem(SESSION_KEY);
    const last = Number(sessionStorage.getItem(SESSION_TIME_KEY));
    if (!id || !last || now - last > 30 * 60 * 1000 || now < last) {
      id = globalThis.crypto?.randomUUID?.() ?? `${now}-${Math.random()}`;
      sessionStorage.setItem(SESSION_KEY, id);
      sessionStorage.removeItem(DISMISSED_KEY);
    }
    sessionStorage.setItem(SESSION_TIME_KEY, String(now));
    return id;
  } catch { return null; }
}

export function rememberInterest(category: string | null) {
  if (!category || !INTEREST_OPTIONS.some((item) => item === category) || !readConsent()?.personalization) return;
  const sessionId = recommendationSession();
  if (!sessionId) return;
  try {
    localStorage.setItem(RECOMMENDATION_KEY, JSON.stringify({ category, sessionId, savedAt: Date.now() }));
  } catch { /* Storage unavailable. */ }
}

export function readRecommendation(sessionId: string | null, now = Date.now()): string | null {
  if (!sessionId || !readConsent()?.personalization) return null;
  try {
    if (sessionStorage.getItem(DISMISSED_KEY)) return null;
    const value = JSON.parse(localStorage.getItem(RECOMMENDATION_KEY) ?? 'null');
    if (!value) return null;
    if (typeof value.savedAt !== 'number' || value.savedAt > now || now - value.savedAt > MAX_AGE) {
      clearRecommendations();
      return null;
    }
    return typeof value.sessionId === 'string' && value.sessionId !== sessionId
      && INTEREST_OPTIONS.some((item) => item === value.category) ? value.category : null;
  } catch { return null; }
}

export function dismissRecommendation() {
  try { sessionStorage.setItem(DISMISSED_KEY, '1'); } catch { /* Storage unavailable. */ }
}
