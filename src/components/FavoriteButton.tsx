import { Heart } from 'lucide-react';
import { useI18n } from '@/lib/i18nContext';

export function FavoriteButton({ title, saved, onToggle, className = '' }: {
  title: string;
  saved: boolean;
  onToggle: () => void;
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <button type="button" onClick={onToggle} aria-pressed={saved}
      aria-label={`${t('student.favoriteToggle')} · ${title}`}
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border border-rose-100 bg-white text-rose-700 shadow-sm hover:bg-rose-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700 ${className}`}>
      <Heart aria-hidden="true" className={saved ? 'h-5 w-5 fill-current' : 'h-5 w-5'} />
    </button>
  );
}
