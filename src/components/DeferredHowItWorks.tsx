import { lazy, Suspense, useEffect, useRef, useState, type ComponentProps } from 'react';
import type { HowItWorks } from '@/components/HowItWorks';

const LazyHowItWorks = lazy(() => import('@/components/HowItWorks').then(m => ({ default: m.HowItWorks })));

export function DeferredHowItWorks(props: ComponentProps<typeof HowItWorks>) {
  const section = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!section.current || near) return;
    if (!('IntersectionObserver' in window)) {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setNear(true);
        observer.disconnect();
      }
    }, { rootMargin: '500px' });
    observer.observe(section.current);
    return () => observer.disconnect();
  }, [near]);
  return <div id="how-it-works" ref={section} className="min-h-px scroll-mt-20">
    {near && <Suspense fallback={<div className="min-h-48" />}><LazyHowItWorks {...props} /></Suspense>}
  </div>;
}
