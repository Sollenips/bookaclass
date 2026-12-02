import { CalendarCheck } from 'lucide-react';

export function BrandLogo({ onDark = false }: { onDark?: boolean }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-2">
      <span className="grid h-8 w-8 place-items-center rounded-xl bg-teal-600 text-white sm:h-9 sm:w-9">
        <CalendarCheck className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className={`whitespace-nowrap text-base font-bold tracking-tight sm:text-xl ${onDark ? 'text-white' : 'text-stone-900'}`}>
        Book<span className={onDark ? 'text-teal-300' : 'text-teal-600'}>@Class</span>
      </span>
    </span>
  );
}
