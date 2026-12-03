import { useMemo, useState } from 'react';

export type FavoriteKind = 'classes' | 'schools';
type Favorites = Record<FavoriteKind, string[]>;
const emptyFavorites: Favorites = { classes: [], schools: [] };

function readFavorites(key: string): Favorites {
  try {
    const saved = JSON.parse(window.localStorage.getItem(key) ?? '{}');
    return {
      classes: Array.isArray(saved?.classes) ? saved.classes.filter((id: unknown) => typeof id === 'string') : [],
      schools: Array.isArray(saved?.schools) ? saved.schools.filter((id: unknown) => typeof id === 'string') : [],
    };
  } catch {
    return emptyFavorites;
  }
}

export function useMemberFavorites(memberId: string | undefined) {
  const key = memberId ? `bookaclass:favorites:${memberId}` : undefined;
  const stored = useMemo(() => key ? readFavorites(key) : emptyFavorites, [key]);
  const [update, setUpdate] = useState<{ key: string; favorites: Favorites; failed: boolean }>();
  const current = update && update.key === key ? update : undefined;
  const favorites = current?.favorites ?? stored;

  function toggleFavorite(kind: FavoriteKind, id: string) {
    if (!key) return;
    const saved = favorites[kind];
    const next = { ...favorites, [kind]: saved.includes(id) ? saved.filter(item => item !== id) : [...saved, id] };
    let failed = false;
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      failed = true;
    }
    setUpdate({ key, favorites: next, failed });
  }

  return { favorites, favoritesFailed: current?.failed ?? false, toggleFavorite };
}
