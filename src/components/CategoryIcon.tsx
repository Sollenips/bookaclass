import type { SVGProps } from 'react';
import { Bot, Brain, Building2, Dumbbell, Drama, Footprints, GraduationCap, Languages, Music2, Palette, Pencil, Shapes, Swords, Waves, Amphora, Hand, BookOpenText, PenLine, Clapperboard, Camera, CookingPot, Paintbrush, Landmark } from 'lucide-react';
import { BoxingGloves, FootballBall, YogaPose, PilatesPose } from '@/components/SportIcons';

const icons = {
  fitness: Dumbbell, ceramics: Amphora, 'sensory play': Hand, 'fine arts': Paintbrush,
  storytime: BookOpenText, 'creative writing': PenLine, cinema: Clapperboard,
  psychology: Brain, photography: Camera, cooking: CookingPot, history: Landmark, arts: Landmark,
  art: Palette, painting: Palette, theater: Drama, theatre: Drama, languages: Languages,
  'foreign languages': Languages, 'secondary education': Pencil, robotics: Bot,
  'martial arts': Swords, 'kick boxing': BoxingGloves, boxing: BoxingGloves,
  music: Music2, dance: Footprints, yoga: YogaPose, pilates: PilatesPose, swimming: Waves,
  chess: Brain, seminars: GraduationCap, workshops: GraduationCap, gym: Dumbbell,
  sports: Dumbbell, 'cross training': Dumbbell, basketball: Dumbbell, tennis: Dumbbell,
  football: FootballBall, 'multi purpose venue': Building2,
};

export function CategoryIcon({ category, ...props }: SVGProps<SVGSVGElement> & { category: string }) {
  const key = category.trim().toLowerCase().replace(/[_-]+/g, ' ');
  const Icon = icons[key as keyof typeof icons] ?? Shapes;
  return <Icon {...props} aria-hidden="true" />;
}
