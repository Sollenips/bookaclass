import { useEffect, useState } from 'react';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import { useI18n } from '@/lib/i18nContext';
import {
  CONSENT_KEY, RECOMMENDATION_KEY, dismissRecommendation, readConsent, readRecommendation, recommendationSession,
} from '@/lib/classRecommendations';
import { matchesClassCategory } from '@/lib/classSearch';
import type { ClassItem } from '@/lib/supabase';

export function ClassRecommendations({ classes, onSelect, onOpenClass }: {
  classes: ClassItem[];
  onSelect: (category: string) => void;
  onOpenClass: (lesson: ClassItem) => void;
}) {
  const { lang, tCat } = useI18n();
  const [category, setCategory] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => {
      // Session storage is only used after personalization consent.
      const sessionId = readConsent()?.personalization ? recommendationSession() : null;
      setCategory(readRecommendation(sessionId));
    };
    const sync = (event: StorageEvent) => {
      if (event.key === null || event.key === CONSENT_KEY || event.key === RECOMMENDATION_KEY) refresh();
    };
    refresh();
    window.addEventListener('storage', sync);
    document.addEventListener('bookaclass:consent', refresh);
    return () => {
      window.removeEventListener('storage', sync);
      document.removeEventListener('bookaclass:consent', refresh);
    };
  }, []);

  if (!category) return null;
  const suggestions: ClassItem[] = [];
  const seen = new Set<string>();
  for (const lesson of classes) {
    if (!matchesClassCategory(lesson, category)) continue;
    const key = JSON.stringify([lesson.store_id, lesson.title]);
    if (seen.has(key)) continue;
    seen.add(key);
    suggestions.push(lesson);
    if (suggestions.length === 3) break;
  }
  if (!suggestions.length) return null;
  const dismiss = () => {
    dismissRecommendation();
    setCategory(null);
  };
  const el = lang === 'el';
  return (
    <aside aria-label={el ? 'Προτάσεις μαθημάτων' : 'Class recommendations'}
      className="fixed bottom-4 right-4 z-40 w-[calc(100vw-2rem)] max-w-[340px] rounded-2xl border border-teal-200 bg-white p-4 text-stone-900 shadow-lg">
      <button type="button" onClick={dismiss} aria-label={el ? 'Κλείσιμο προτάσεων' : 'Dismiss recommendations'}
        className="absolute right-3 top-3 rounded-full p-1 text-stone-500 hover:bg-stone-100">
        <X aria-hidden="true" className="h-4 w-4" />
      </button>
      <h2 className="flex items-center gap-2 pr-6 text-base font-bold text-teal-900">
        <Sparkles aria-hidden="true" className="h-5 w-5" /> {el ? 'Προτάσεις για εσένα' : 'Suggestions for you'}
      </h2>
      <p className="mt-1 text-sm text-stone-600">
        {el ? 'Είχες δείξει ενδιαφέρον για' : 'You previously showed interest in'} {tCat(category)}.
      </p>
      <ul className="mt-2 space-y-1">
        {suggestions.map((lesson) => (
          <li key={lesson.id}>
            <button type="button" onClick={() => { dismiss(); onOpenClass(lesson); }}
              className="w-full rounded-lg bg-teal-50 px-3 py-2 text-left text-sm text-teal-950 hover:bg-teal-100">
              <span className="block font-semibold">{lesson.title}</span>
              {lesson.store?.name && <span className="block text-xs text-stone-600">{lesson.store.name}</span>}
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex items-center gap-3">
        <button type="button" onClick={() => { dismiss(); onSelect(category); }}
          className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800">
          {el ? 'Δες μαθήματα' : 'View classes'} <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </button>
        <button type="button" onClick={dismiss} className="text-sm text-stone-600 underline">
          {el ? 'Όχι τώρα' : 'Not now'}
        </button>
      </div>
    </aside>
  );
}
