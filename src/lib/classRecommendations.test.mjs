import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONSENT_KEY, CONSENT_VERSION, RECOMMENDATION_KEY, readConsent, resolveInterest,
  rememberInterest, readRecommendation, recommendationSession, dismissRecommendation,
} from './classRecommendations.ts';

function storage() {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    clear: () => data.clear(),
  };
}
globalThis.localStorage = storage();
globalThis.sessionStorage = storage();
const consent = (personalization, version = CONSENT_VERSION) =>
  localStorage.setItem(CONSENT_KEY, JSON.stringify({
    necessary: true, analytics: false, marketing: false, personalization, date: new Date().toISOString(), version,
  }));
function reset() { localStorage.clear(); sessionStorage.clear(); }

test('only recognized categories are retained, including Greek without accents', () => {
  const label = (category) => category === 'Dance' ? 'Χορός' : category;
  assert.equal(resolveInterest('ΧΟΡΟΣ', label), 'Dance');
  assert.equal(resolveInterest('Dance', label), 'Dance');
  assert.equal(resolveInterest('my private search', label), null);
});

test('no preference is stored without current explicit consent', () => {
  reset();
  consent(true, 1);
  assert.equal(readConsent(), null);
  rememberInterest('Dance');
  assert.equal(localStorage.getItem(RECOMMENDATION_KEY), null);
  consent(false);
  rememberInterest('Dance');
  assert.equal(localStorage.getItem(RECOMMENDATION_KEY), null);
});

test('suggestions are for later sessions, expire, and stop after dismissal or withdrawal', () => {
  reset();
  consent(true);
  const first = recommendationSession();
  rememberInterest('Dance');
  assert.equal(readRecommendation(first), null);
  assert.equal(readRecommendation('later'), 'Dance');
  consent(false);
  assert.equal(readRecommendation('later'), null);
  consent(true);
  assert.equal(readRecommendation('later', Date.now() + 31 * 86400000), null);
  assert.equal(localStorage.getItem(RECOMMENDATION_KEY), null);
  rememberInterest('Music');
  dismissRecommendation();
  assert.equal(readRecommendation('later'), null);
});
