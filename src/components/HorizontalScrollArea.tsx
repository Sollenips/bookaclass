import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { useI18n } from '@/lib/i18nContext';

/** A horizontal scrollbar that stays at the bottom of the enclosing scroll view. */
export function HorizontalScrollArea({ children }: { children: ReactNode }) {
  const { lang } = useI18n();
  const id = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointer: number; offset: number } | null>(null);
  const [metrics, setMetrics] = useState({ visible: false, size: 100, position: 0 });

  useLayoutEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const update = () => {
      const max = element.scrollWidth - element.clientWidth;
      const size = Math.min(100, Math.max(8, 100 * element.clientWidth / Math.max(1, element.scrollWidth)));
      const position = max > 0 ? (element.scrollLeft / max) * (100 - size) : 0;
      setMetrics({ visible: max > 1, size, position });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    if (element.firstElementChild) observer.observe(element.firstElementChild);
    element.addEventListener('scroll', update, { passive: true });
    return () => { observer.disconnect(); element.removeEventListener('scroll', update); };
  }, []);

  const moveTo = (left: number) => {
    if (viewport.current) viewport.current.scrollLeft = left;
  };
  const pointerPosition = (event: PointerEvent<HTMLDivElement>, offset: number) => {
    const rect = track.current?.getBoundingClientRect();
    const element = viewport.current;
    if (!rect || !element || !rect.width) return;
    const fraction = Math.max(0, Math.min(1, ((event.clientX - rect.left - offset) / rect.width) / (1 - metrics.size / 100)));
    moveTo(fraction * (element.scrollWidth - element.clientWidth));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const element = viewport.current;
    if (!element) return;
    const step = event.key === 'ArrowLeft' ? -40 : event.key === 'ArrowRight' ? 40
      : event.key === 'PageUp' ? -element.clientWidth : event.key === 'PageDown' ? element.clientWidth : 0;
    if (step) { event.preventDefault(); moveTo(element.scrollLeft + step); }
    else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault(); moveTo(event.key === 'Home' ? 0 : element.scrollWidth);
    }
  };
  const label = lang === 'el' ? 'Οριζόντια κύλιση' : 'Horizontal scrolling';
  return <div className="min-w-0 rounded-xl border border-stone-200">
    <div id={id} ref={viewport} tabIndex={metrics.visible ? 0 : undefined}
      className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {children}
    </div>
    {metrics.visible && <div className="sticky bottom-0 z-[5] rounded-b-xl border-t border-stone-200 bg-white/95 px-2 py-1.5">
      <div ref={track} role="scrollbar" aria-label={label} aria-controls={id} aria-orientation="horizontal"
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(100 * metrics.position / (100 - metrics.size))}
        tabIndex={0} onKeyDown={onKeyDown}
        className="relative h-4 touch-none cursor-pointer rounded-full bg-stone-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          const rect = event.currentTarget.getBoundingClientRect();
          const thumbStart = rect.width * metrics.position / 100;
          const thumbWidth = rect.width * metrics.size / 100;
          const x = event.clientX - rect.left;
          const offset = x >= thumbStart && x <= thumbStart + thumbWidth ? x - thumbStart : thumbWidth / 2;
          drag.current = { pointer: event.pointerId, offset };
          event.currentTarget.setPointerCapture(event.pointerId);
          pointerPosition(event, offset);
        }}
        onPointerMove={(event) => {
          if (drag.current?.pointer === event.pointerId) pointerPosition(event, drag.current.offset);
        }}
        onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
        onLostPointerCapture={() => { drag.current = null; }}>
        <div className="pointer-events-none absolute inset-y-0.5 rounded-full bg-stone-400 hover:bg-stone-500"
          style={{ width: `${metrics.size}%`, left: `${metrics.position}%` }} />
      </div>
    </div>}
  </div>;
}
