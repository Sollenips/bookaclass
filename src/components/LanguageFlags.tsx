import { GreekFlag, UkFlag } from '@/components/FlagIcons';
import { useI18n } from '@/lib/i18nContext';

export function LanguageFlags() {
  const { lang, setLang } = useI18n();

  return (
    <div className="flex items-center gap-1.5" role="group" aria-label="Language">
      {(['en', 'el'] as const).map((code) => {
        const active = lang === code;
        return (
          <button
            key={code}
            onClick={() => setLang(code)}
            aria-pressed={active}
            aria-label={code === 'en' ? 'English' : 'Ελληνικά'}
            title={code === 'en' ? 'English' : 'Ελληνικά'}
            className={`w-7 h-6 sm:w-8 rounded-md overflow-hidden border-2 transition-all hover:scale-105 ${
              active ? 'border-teal-600 shadow-sm' : 'border-stone-200 opacity-60 hover:opacity-100'
            }`}
          >
            {code === 'en' ? <UkFlag className="w-full h-full" /> : <GreekFlag className="w-full h-full" />}
          </button>
        );
      })}
    </div>
  );
}
