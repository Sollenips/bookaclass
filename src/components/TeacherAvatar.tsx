import { GraduationCap, UserRound } from 'lucide-react';
import type { TeacherAvatarStyle } from '@/lib/supabase';

type Props = {
  name: string;
  photoUrl: string | null;
  style: TeacherAvatarStyle | null;
  className?: string;
};

const avatarColors: Record<TeacherAvatarStyle, string> = {
  male: 'bg-sky-50 text-sky-700',
  female: 'bg-pink-50 text-pink-700',
  other: 'bg-teal-50 text-teal-700',
};

export function TeacherAvatar({ name, photoUrl, style, className = '' }: Props) {
  if (photoUrl) {
    return <img src={photoUrl} alt={name} className={`rounded-xl object-cover ${className}`} />;
  }

  return (
    <div role="img" aria-label={name} className={`flex flex-col items-center justify-center gap-0.5 rounded-xl ${style ? avatarColors[style] : 'bg-stone-100 text-stone-400'} ${className}`}>
      <GraduationCap className="h-5 w-5" aria-hidden="true" />
      <UserRound className="h-7 w-7" aria-hidden="true" />
    </div>
  );
}
