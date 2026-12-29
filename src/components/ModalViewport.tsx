import { useLayoutEffect, useRef, type HTMLAttributes } from 'react';
import { createPortal } from 'react-dom';

let openViewports = 0;
let previousBodyOverflow = '';

/** Keep dialogs attached to the viewport, including inside filtered accessibility layouts. */
export function ModalViewport({ children, ...props }: HTMLAttributes<HTMLDivElement>) {
  const viewport = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (openViewports++ === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    const overlay = viewport.current;
    const panel = overlay?.firstElementChild;
    if (panel instanceof HTMLElement) panel.scrollTop = 0;
    if (overlay) {
      overlay.scrollTop = 0;
      const firstControl = overlay.querySelector<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)');
      (firstControl ?? overlay).focus({ preventScroll: true });
    }
    return () => {
      if (--openViewports === 0) document.body.style.overflow = previousBodyOverflow;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <div {...props} ref={viewport} tabIndex={-1}
      className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-stone-900/40 p-4 outline-none backdrop-blur-sm sm:p-6">
      {children}
    </div>, document.body,
  );
}
