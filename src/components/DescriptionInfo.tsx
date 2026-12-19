import { useEffect, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { useI18n } from '@/lib/i18nContext';

type Props = {
  description: string | null | undefined;
  name: string;
  subject: 'class' | 'school';
  placement?: 'inline' | 'photo';
};

export function DescriptionInfo({ description, name, subject, placement = 'inline' }: Props) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const containerRef = useRef<HTMLSpanElement>(null);
  const text = description?.trim();
  const isLong = (text?.length ?? 0) > 220;

  useEffect(() => {
    if (!open) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  if (!text) return null;

  const heading = subject === 'class' ? t('info.classDescription') : t('info.schoolDescription');

  const photoPlacement = placement === 'photo';

  return (
    <span ref={containerRef} className={`group/info relative ${photoPlacement ? 'absolute right-3 top-3 z-30' : 'inline-flex shrink-0 align-middle'}`} onClick={(event) => event.stopPropagation()}>
      <button
        type="button"
        aria-label={t('info.showDescription', { subject: name })}
        aria-expanded={open}
        className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-teal-200 bg-white/95 text-teal-800 shadow-sm transition hover:border-teal-400 hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        onClick={() => setOpen((value) => !value)}
      >
        <Info aria-hidden="true" className="h-3.5 w-3.5" />
      </button>
      <span
        role="group"
        aria-label={heading}
        className={`absolute ${photoPlacement ? 'right-0' : 'left-0'} top-full z-[60] mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-teal-100 bg-white p-3 text-left shadow-xl transition duration-150 ${open
          ? 'visible translate-y-0 opacity-100'
          : 'invisible translate-y-1 opacity-0 group-hover/info:visible group-hover/info:translate-y-0 group-hover/info:opacity-100 group-focus-within/info:visible group-focus-within/info:translate-y-0 group-focus-within/info:opacity-100'}`}
      >
        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-teal-800">{heading}</span>
        <span className={`block whitespace-pre-line text-sm font-normal leading-relaxed text-stone-700 ${isLong && !expanded ? 'line-clamp-4' : 'max-h-48 overflow-y-auto'}`}>{text}</span>
        {isLong && (
          <button type="button" className="mt-2 text-xs font-semibold text-teal-800 underline underline-offset-2"
            onClick={() => setExpanded((value) => !value)}>
            {t(expanded ? 'info.readLess' : 'info.readMore')}
          </button>
        )}
      </span>
    </span>
  );
}
