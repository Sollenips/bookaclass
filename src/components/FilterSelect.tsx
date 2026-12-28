import { forwardRef, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ComponentType, type SVGProps } from 'react';
import { BoxingGloves, FootballBall, YogaPose, PilatesPose } from '@/components/SportIcons';
import { Bot, Amphora, Hand } from 'lucide-react';
import { createPortal } from 'react-dom';
import {
  Check, ChevronDown, LayoutGrid, Swords, Music2, Footprints, Palette, Waves,
  Camera, Brain, PenLine, Languages, Dribbble, Dumbbell, Drama, Pencil, GraduationCap, BookOpen, Zap, BookOpenText, Clapperboard, CookingPot, Paintbrush, Landmark,
  type LucideIcon, type LucideProps,
} from 'lucide-react';

type Option = { value: string; label: string };
const TennisRacket = forwardRef<SVGSVGElement, LucideProps>(function TennisRacket(props, ref) {
  return (
    <svg ref={ref} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" {...props}>
      <g transform="rotate(35 14 8)">
        <ellipse cx="14" cy="8" rx="5" ry="7" />
        <path d="M12 14.5l2 3 2-3m-2 3v5" />
        <path d="M12 3.5v9M16 3.5v9M9.5 6h9M9.5 9h9M11 12h6" strokeWidth="1" />
      </g>
    </svg>
  );
});
const categoryIcons: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
  Pilates: PilatesPose, Fitness: Dumbbell, Ceramics: Amphora, 'Sensory Play': Hand, 'Fine Arts': Paintbrush, Chess: LayoutGrid, Sports: Dumbbell,
  all: LayoutGrid, 'Martial Arts': Swords, Music: Music2, Dance: Footprints, Art: Palette,
  Yoga: YogaPose, Swimming: Waves, Languages, Tennis: TennisRacket, Basketball: Dribbble,
  Photography: Camera, Psychology: Brain, History: Landmark, Arts: Landmark,
  Cinema: Clapperboard, 'Creative Writing': PenLine, Storytime: BookOpenText, Cooking: CookingPot,
  Gym: Dumbbell, Theater: Drama, Football: FootballBall, Seminars: GraduationCap,
  'Secondary Education': Pencil, Boxing: BoxingGloves,
  Robotics: Bot,
  Workshops: BookOpen, 'Kick Boxing': BoxingGloves, 'Cross Training': Zap,
};

export function FilterSelect({ label, value, options, onChange, icon, category = false }: {
  label: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  icon?: LucideIcon;
  category?: boolean;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [position, setPosition] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  const selected = Math.max(0, options.findIndex((option) => option.value === value));
  const SelectedIcon = category ? categoryIcons[options[selected]?.value] : icon;

  function show() {
    setActive(selected);
    setPosition(null);
    setOpen(true);
  }
  function choose(index: number) {
    if (options[index]) onChange(options[index].value);
    setOpen(false);
    trigger.current?.focus();
  }

  useLayoutEffect(() => {
    if (!open) return;
    const place = (event?: Event) => {
      if (event?.target instanceof Node && menu.current?.contains(event.target)) return;
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(Math.max(rect.width, 240), window.innerWidth - 24);
      const below = window.innerHeight - rect.bottom - 12;
      const above = rect.top - 12;
      const desired = Math.min(options.length * 38 + 12, 340);
      const up = below < desired && above > below;
      const maxHeight = Math.max(48, Math.min(desired, up ? above : below));
      const next = {
        width, maxHeight,
        left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
        top: up ? Math.max(8, rect.top - maxHeight - 5) : rect.bottom + 5,
      };
      setPosition((previous) => previous && previous.top === next.top && previous.left === next.left
        && previous.width === next.width && previous.maxHeight === next.maxHeight ? previous : next);
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!trigger.current?.contains(event.target as Node) && !menu.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  useEffect(() => {
    if (!open || !position) return;
    const container = menu.current;
    const item = container?.children[active] as HTMLElement | undefined;
    if (!container || !item) return;
    if (item.offsetTop < container.scrollTop) container.scrollTop = item.offsetTop;
    else if (item.offsetTop + item.offsetHeight > container.scrollTop + container.clientHeight) {
      container.scrollTop = item.offsetTop + item.offsetHeight - container.clientHeight;
    }
  }, [active, open, position]);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'Escape' || event.key === 'Tab') {
      setOpen(false);
      if (event.key === 'Escape' && open) event.preventDefault();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) show();
      else setActive((index) => Math.max(0, Math.min(options.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))));
    } else if (open && (event.key === 'Home' || event.key === 'End')) {
      event.preventDefault();
      setActive(event.key === 'Home' ? 0 : options.length - 1);
    } else if (open && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      choose(active);
    }
  }

  return (
    <div className="min-w-0">
      <span id={id + '-label'} className="mb-1 ml-1 block text-[11px] font-semibold uppercase tracking-wide text-stone-500">{label}</span>
      <button ref={trigger} type="button" role="combobox" aria-labelledby={id + '-label ' + id + '-value'}
        aria-expanded={open} aria-controls={open ? id + '-list' : undefined}
        aria-haspopup="listbox" aria-activedescendant={open ? id + '-option-' + active : undefined}
        onKeyDown={onKeyDown} onBlur={() => setOpen(false)} onClick={() => open ? setOpen(false) : show()}
        className="flex w-full items-center gap-2 rounded-xl border border-teal-200 bg-stone-50 px-2.5 py-3 text-left text-sm font-medium text-stone-800 outline-none transition-colors hover:border-teal-400 focus-visible:border-teal-500 focus-visible:ring-4 focus-visible:ring-teal-500/15 sm:px-4">
        {category && SelectedIcon && <SelectedIcon aria-hidden="true" className="h-4 w-4 shrink-0 text-teal-700" />}
        <span id={id + '-value'} className="min-w-0 flex-1 truncate">{options[selected]?.label}</span>
        <ChevronDown aria-hidden="true" className={'h-4 w-4 shrink-0 text-teal-700 transition-transform ' + (open ? 'rotate-180' : '')} />
      </button>
      {open && position && createPortal(
        <div ref={menu} id={id + '-list'} role="listbox" aria-labelledby={id + '-label'}
          style={{ ...position, position: 'fixed' }}
          onMouseDown={(event) => event.preventDefault()}
          className="z-[100] overflow-y-auto overscroll-contain rounded-2xl border border-emerald-200/60 bg-[#287568]/95 p-1.5 text-white shadow-xl shadow-teal-950/30 backdrop-blur-xl">
          {options.map((option, index) => {
            const Icon = category ? categoryIcons[option.value] : icon;
            return (
              <div key={option.value} id={id + '-option-' + index} role="option" aria-selected={value === option.value}
                onMouseEnter={() => setActive(index)} onClick={() => choose(index)}
                className={'flex min-h-[38px] cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ' +
                  (index === active ? 'bg-white/10' : value === option.value ? 'bg-white/10' : '')}>
                {Icon && <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-100" />}
                <span className="flex-1">{option.label}</span>
                {value === option.value && <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-100" />}
              </div>
            );
          })}
        </div>, document.body
      )}
    </div>
  );
}
