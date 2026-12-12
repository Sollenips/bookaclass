import './HowItWorks.css';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, CalendarDays, MapPin, Search, Star, Store, X } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

const STEPS = [
  { icon: Search, en: 'CLICK', el: '\u0392\u03c1\u03b5\u03c2', title: 'how.s1.title', desc: 'how.s1.desc' },
  { icon: CalendarDays, en: 'BOOK', el: '\u039a\u03bb\u03b5\u03af\u03c3\u03b5', title: 'how.s2.title', desc: 'how.s2.desc' },
  { icon: MapPin, en: 'GO', el: '\u03a0\u03ae\u03b3\u03b1\u03b9\u03bd\u03b5', title: 'how.s3.title', desc: 'how.s3.desc' },
  { icon: Star, en: 'Join', el: '\u0393\u03af\u03bd\u03b5 \u03bc\u03ad\u03bb\u03bf\u03c2', title: 'student.join', desc: 'student.benefits' },
] as const;

const STEP_SUMMARIES = {
  el: [
    '\u0391\u03bd\u03b1\u03ba\u03ac\u03bb\u03c5\u03c8\u03b5 \u03bc\u03b1\u03b8\u03ae\u03bc\u03b1\u03c4\u03b1 \u03ba\u03bf\u03bd\u03c4\u03ac \u03c3\u03bf\u03c5',
    '\u0394\u03b9\u03ac\u03bb\u03b5\u03be\u03b5 \u03ce\u03c1\u03b1 \u03ba\u03b1\u03b9 \u03b6\u03ae\u03c4\u03b7\u03c3\u03b5 \u03c4\u03b7 \u03b8\u03ad\u03c3\u03b7 \u03c3\u03bf\u03c5',
    '\u03a0\u03b1\u03c1\u03b1\u03ba\u03bf\u03bb\u03bf\u03cd\u03b8\u03b7\u03c3\u03b5 \u03c4\u03bf \u03bc\u03ac\u03b8\u03b7\u03bc\u03ac \u03c3\u03bf\u03c5',
    '\u039a\u03ad\u03c1\u03b4\u03b9\u03c3\u03b5 \u03c0\u03c1\u03bf\u03bd\u03cc\u03bc\u03b9\u03b1 \u03ba\u03b1\u03b9 \u03bf\u03c1\u03b3\u03ac\u03bd\u03c9\u03c3\u03b5 \u03c4\u03b1 \u03b1\u03b3\u03b1\u03c0\u03b7\u03bc\u03ad\u03bd\u03b1 \u03c3\u03bf\u03c5',
  ],
  en: ['Discover classes near you', 'Choose a time and request your spot', 'Attend your class', 'Get member perks and save your favorites'],
} as const;

const fullPanel = 'polygon(0 0,100% 0,100% 33%,100% 66%,100% 100%,0 100%,0 66%,0 33%)';

function genieFrames(card: HTMLElement, panel: HTMLElement): Keyframe[] {
  const from = card.getBoundingClientRect();
  const to = panel.getBoundingClientRect();
  const x = from.left + from.width / 2 - to.left - to.width / 2;
  const y = from.top + from.height / 2 - to.top - to.height / 2;
  const neck = Math.max(12, Math.min(42, 31 - x / 24));
  const funnel = y >= 0
    ? `polygon(2% 0,98% 0,90% 33%,${neck + 34}% 67%,${neck + 26}% 100%,${neck}% 100%,${neck - 8}% 67%,10% 33%)`
    : `polygon(${neck}% 0,${neck + 26}% 0,${neck + 34}% 33%,90% 67%,98% 100%,2% 100%,10% 67%,${neck - 8}% 33%)`;
  return [
    { transform: 'none', clipPath: fullPanel, opacity: 1 },
    { transform: `translate(${x * .46}px, ${y * .46}px) scale(.79,.92)`, clipPath: funnel, opacity: .92 },
    { transform: `translate(${x}px, ${y}px) scale(${from.width / to.width * .64}, ${from.height / to.height * .64})`, clipPath: funnel, opacity: 0 },
  ];
}

const motionAllowed = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function HowItWorks({ onListSchool, onOpenSearch, onJoin }: { onListSchool: () => void; onOpenSearch: () => void; onJoin?: () => void }) {
  const { t, lang } = useI18n();
  const [selected, setSelected] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const motion = useRef<Animation | null>(null);
  const closing = useRef(false);

  const openStep = (index: number, card: HTMLButtonElement) => {
    if (selected !== null) return;
    trigger.current = card;
    setSelected(index);
  };

  useLayoutEffect(() => {
    const panel = dialog.current;
    const card = trigger.current;
    if (selected === null || !panel || !card) return;
    if (!panel.open) panel.showModal();
    if (motionAllowed()) {
      motion.current = panel.animate(genieFrames(card, panel).reverse(), {
        duration: 520, easing: 'cubic-bezier(.18,.75,.22,1)',
      });
    }
    return () => motion.current?.cancel();
  }, [selected]);

  const dismiss = (next?: () => void) => {
    const panel = dialog.current;
    const card = trigger.current;
    if (!panel?.open || closing.current) return;
    closing.current = true;
    motion.current?.cancel();
    const finish = () => {
      panel.close();
      closing.current = false;
      setSelected(null);
      if (next) next();
      else card?.focus({ preventScroll: true });
    };
    if (!card || !motionAllowed()) {
      finish();
      return;
    }
    motion.current = panel.animate(genieFrames(card, panel), {
      duration: 420, easing: 'cubic-bezier(.45,.04,.62,.94)',
    });
    motion.current.onfinish = finish;
  };

  useEffect(() => {
    if (selected === null) return;
    let closeTimer: number | undefined;
    const handlePointerMove = (event: PointerEvent) => {
      const inside = (element: HTMLElement | null) => {
        if (!element) return false;
        const rect = element.getBoundingClientRect();
        return event.clientX >= rect.left && event.clientX <= rect.right
          && event.clientY >= rect.top && event.clientY <= rect.bottom;
      };

      if (inside(trigger.current) || inside(dialog.current)) {
        window.clearTimeout(closeTimer);
        closeTimer = undefined;
      } else if (closeTimer === undefined) {
        closeTimer = window.setTimeout(() => dismiss(), 350);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.clearTimeout(closeTimer);
    };
  }, [selected]);

  const step = selected === null ? null : STEPS[selected];
  const action = selected === 3 ? onJoin : selected === 0 || selected === 1 ? onOpenSearch : undefined;

  return (
    <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 scroll-mt-20">
      <div className="text-center mb-10">
        <h2 className="text-3xl font-extrabold text-stone-900 mb-2">{t('how.title')}</h2>
        <p className="text-stone-500">{t('how.subtitle')}</p>
      </div>
      <div className={`how-step-grid mx-auto grid max-w-5xl grid-cols-2 gap-3 sm:gap-6 ${onJoin ? 'lg:grid-cols-4' : 'md:grid-cols-3'}`}>
        {STEPS.slice(0, onJoin ? 4 : 3).map((item, index) => {
          const Icon = item.icon;
          return (
            <button type="button" key={item.title} data-step={index} aria-haspopup="dialog"
              onPointerEnter={(event) => {
                if (event.pointerType === 'mouse') openStep(index, event.currentTarget);
              }}
              onClick={(event) => {
                openStep(index, event.currentTarget);
              }}
              className="how-step-card flex min-h-64 flex-col items-center justify-center gap-4 rounded-[1.4rem] border p-5 text-center text-base font-bold text-stone-900 shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 sm:min-h-72 sm:p-6 sm:text-lg">
              <span className="how-step-icon grid h-20 w-20 place-items-center rounded-[1.35rem]" aria-hidden="true">
                <Icon className="h-10 w-10" strokeWidth={2.25} />
              </span>
              <span className="mt-1">{item[lang]}</span>
              <span className="max-w-[15rem] text-sm font-normal leading-relaxed text-stone-500">{STEP_SUMMARIES[lang][index]}</span>
            </button>
          );
        })}
      </div>
      <dialog ref={dialog} data-step={selected ?? undefined} aria-labelledby="how-step-title" aria-describedby="how-step-description"
        onCancel={(event) => { event.preventDefault(); dismiss(); }}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const rect = event.currentTarget.getBoundingClientRect();
          if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dismiss();
        }}
        className="how-step-dialog m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border p-6 text-stone-900 shadow-2xl sm:p-8">
        {step && (
          <>
            <div className="mb-4 flex items-start justify-between gap-4">
              <span className="how-step-dialog-icon grid h-14 w-14 place-items-center rounded-xl">
                <step.icon className="h-7 w-7" aria-hidden="true" />
              </span>
              <button type="button" autoFocus aria-label={lang === 'el' ? 'Κλείσιμο' : 'Close'} onClick={() => dismiss()}
                className="grid h-10 w-10 place-items-center rounded-full text-stone-600 hover:bg-teal-50 focus-visible:outline-teal-700">
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <h3 id="how-step-title" className="text-xl font-bold sm:text-2xl">{t(step.title)}</h3>
            <p id="how-step-description" className="mt-2 text-sm leading-relaxed text-stone-600">
              {selected === 2 ? (lang === 'el'
                ? 'Για δωρεάν δοκιμαστικό, πήγαινε τη μέρα και ώρα που διάλεξες. Για αίτημα εγγραφής, η σχολή επιβεβαιώνει τη θέση σου.'
                : 'For a free trial, go on the day and at the time you picked. For an enrollment request, the school confirms your spot.') : t(step.desc)}
            </p>
            {action && (
              <button type="button" onClick={() => dismiss(action)}
                className="mt-5 how-step-action inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
                {t(selected === 3 ? 'student.join' : 'hero.searchAction')}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </>
        )}
      </dialog>

      <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-teal-100 bg-teal-50/70 px-6 py-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-700">
            <Store className="h-7 w-7" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-xl font-bold text-stone-900">{t('how.owners.title')}</h3>
            <p className="mt-1 text-sm leading-relaxed text-stone-600">{t('how.owners.desc')}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onListSchool}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          {t('nav.listSchool')}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>

      </div>
    </section>
  );
}
