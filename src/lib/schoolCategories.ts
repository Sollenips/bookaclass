import { currentCategory, matchesInterest, MULTIPURPOSE_VENUE } from './constants.ts';

const legacyNames: Record<string, string> = {
  martial_arts: 'Martial Arts', music: 'Music', dance: 'Dance', painting: 'Art',
  languages: 'Languages', theatre: 'Theater',
};

export function schoolCategories(primary?: string | null, additional?: readonly string[] | null) {
  return [...new Set([primary ?? '', ...(additional ?? [])]
    .map((value) => currentCategory(legacyNames[value.trim()] ?? value.trim()))
    .filter((value) => Boolean(value) && value !== MULTIPURPOSE_VENUE))].slice(0, 3);
}

export function matchesSchoolInterest(interest: string, school: { category: string; categories?: string[] | null }) {
  return interest === 'all' || schoolCategories(school.category, school.categories)
    .some((category) => matchesInterest(interest, category));
}
