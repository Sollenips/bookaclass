import './HowItWorks.css';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, CalendarDays, MapPin, Search, Star, Store } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

const STEPS = [
  { icon: Search, en: 'CLICK', el: '\u0392\u03c1\u03b5\u03c2', title: 'how.s1.title', desc: 'how.s1.desc' },
  { icon: CalendarDays, en: 'BOOK', el: '\u039a\u03bb\u03b5\u03af\u03c3\u03b5', title: 'how.s2.title', desc: 'how.s2.desc' },
  { icon: MapPin, en: 'GO', el: '\u03a0\u03ae\u03b3\u03b1\u03b9\u03bd\u03b5', title: 'how.s3.title', desc: 'how.s3.desc' },
  { icon: Star, en: 'Join', el: '\u0393\u03af\u03bd\u03b5 \u03bc\u03ad\u03bb\u03bf\u03c2', title: 'student.join', desc: 'student.benefits' },
] as const;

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
  const [shareStatus, setShareStatus] = useState<'copied' | 'manual' | null>(null);
  const shareUrl = 'https://bookaclass.gr/';

  async function shareBookaclass() {
    setShareStatus(null);
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Book@Class', url: shareUrl });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareStatus('copied');
    } catch {
      setShareStatus('manual');
    }
  }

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
    <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16 scroll-mt-20">
      <div className="text-center mb-10">
        <h2 className="text-3xl font-extrabold text-stone-900 mb-2">{t('how.title')}</h2>
        <p className="text-stone-500">{t('how.subtitle')}</p>
      </div>
      <div className={`how-step-grid mx-auto grid max-w-5xl grid-cols-2 gap-3 sm:gap-6 ${onJoin ? 'grid-cols-3 lg:grid-cols-4' : 'md:grid-cols-3'}`}>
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
              className={`how-step-card flex min-h-[126px] min-w-0 flex-col items-center justify-center gap-2 rounded-2xl border p-2 text-center text-xs font-bold text-stone-900 shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 sm:min-h-[204px] sm:gap-5 sm:rounded-[1.4rem] sm:p-5 sm:text-lg ${index === 3 ? 'col-start-2 lg:col-start-auto' : ''}`}>
              <span className="how-step-icon grid h-14 w-14 place-items-center rounded-2xl sm:h-24 sm:w-24 sm:rounded-[1.4rem]" aria-hidden="true">
                <Icon className="h-7 w-7 sm:h-11 sm:w-11" strokeWidth={2.25} />
              </span>
              <span>{item[lang]}</span>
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
            <div className="mb-4 flex items-start gap-4">
              <span className="how-step-dialog-icon grid h-14 w-14 place-items-center rounded-xl">
                <step.icon className="h-7 w-7" aria-hidden="true" />
              </span>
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

      <div className="mt-14 flex flex-col gap-4 rounded-2xl border border-teal-100 bg-teal-50/70 px-6 py-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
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
      <div className="mt-8 text-center">
        <button type="button" className="bk-suggest" onClick={shareBookaclass}>
          <svg viewBox="0 0 72 64" fill="none" aria-hidden="true">
            <rect x="5" y="25" width="9" height="14" rx="2.5" fill="#ffffff"/>
            <path d="M14 25 L38 12 V52 L14 39 Z" fill="#ffffff"/>
            <rect x="37" y="9" width="6" height="46" rx="3" fill="#a7f3e4"/>
            <path d="M19 40 L24 55 H32 L28 43 Z" fill="#a7f3e4"/>
            <path className="bk-wave" d="M49 22 A14 14 0 0 1 49 42" stroke="#ffffff" strokeWidth="4" strokeLinecap="round"/>
            <path className="bk-wave" d="M55 14 A26 26 0 0 1 55 50" stroke="#ffffff" strokeWidth="4" strokeLinecap="round"/>
            <path className="bk-wave" d="M61 7 A36 36 0 0 1 61 57" stroke="#ffffff" strokeWidth="4" strokeLinecap="round"/>
          </svg>
          {t('how.share')}
        </button>
        <div aria-live="polite">
          {shareStatus === 'copied' && <p className="mt-2 text-sm text-teal-800">{t('how.shareCopied')}</p>}
          {shareStatus === 'manual' && (
            <input aria-label={t('how.shareUrl')} value={shareUrl} readOnly onFocus={(event) => event.currentTarget.select()}
              className="mt-3 w-full max-w-xs rounded-lg border border-teal-200 px-3 py-2 text-center text-sm" />
          )}
        </div>
      </div>
    </section>
  );
}
