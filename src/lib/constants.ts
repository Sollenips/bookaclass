export const AREAS = [
  'Pagrati',
  'Ilioupoli',
  'Zografou',
  'Acharnes',
  'Kato Patisia',
  'Kato Petralona',
  'Petralona',
  'Kerameikos',
  'Vironas',
  'Kaisariani',
  'Psychiko',
  'Neo Psychiko',
] as const;
export type Area = (typeof AREAS)[number];

export const MULTIPURPOSE_VENUE = 'Multi-purpose Venue';

const ACTIVITY_CATEGORIES = [
  'Martial Arts',
  'Music',
  'Dance',
  'Art',
  'Fine Arts',
  'Chess',
  'Sports',
  'Ceramics',
  'Sensory Play',
  'Yoga',
  'Swimming',
  'Languages',
  'Secondary Education',
  'Robotics',
  'Tennis',
  'Basketball',
  'Gym',
  'Theater',
  'Football',
  'Seminars',
  'Workshops',
] as const;
export const CATEGORIES = [...ACTIVITY_CATEGORIES] as const;
export type Category = (typeof CATEGORIES)[number];
export function currentCategory(category: string) {
  if (category === 'Arts') return 'History';
  if (category === 'Clay') return 'Ceramics';
  if (category === 'Messy Play') return 'Sensory Play';
  return category;
}
const SEMINAR_TOPICS = ['Cinema', 'Creative Writing', 'Photography', 'Psychology', 'History'] as const;

export const LESSON_CATEGORIES = [
  ...ACTIVITY_CATEGORIES,
  ...SEMINAR_TOPICS,
  'Activities', 'Storytime', 'Role Academy', 'Study', 'Cooking', 'Sewing', 'Pilates', 'Fitness',
  'Other',
] as const;

export const INTEREST_OPTIONS = [...CATEGORIES, ...SEMINAR_TOPICS, 'Pilates', 'Fitness', 'Kick Boxing', 'Cross Training'] as const;

/** Keep category choices as plain text in native selects. */
export function categoryOptionLabel(category: string, label: string) {
  return label || category;
}

const activityPatterns: Record<string, RegExp> = {
  'Kick Boxing': /(?:^| )(?:kick ?boxing|κικ ?μποξινγκ?)(?: |$)/u,
  'Cross Training': /(?:^| )(?:cross ?training|κρος ?τρεινινγκ?)(?: |$)/u,
  Yoga: /(?:^| )(?:yoga|γιογκα)(?: |$)/u,
};

function normalizeInterest(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}]+/gu, ' ').trim();
}

export function matchesInterest(interest: string, category: string, title = '') {
  if (interest === 'all') return true;
  const normalizedCategory = normalizeInterest(currentCategory(category));
  if (normalizedCategory === normalizeInterest(interest)) return true;
  const pattern = activityPatterns[interest];
  return Boolean(normalizeInterest(title) === normalizeInterest(interest) || (pattern && (pattern.test(normalizedCategory) || pattern.test(normalizeInterest(title)))));
}


export const CATEGORY_COLORS: Record<string, string> = {
  'Martial Arts': 'bg-rose-100 text-rose-800',
  Music: 'bg-violet-100 text-violet-800',
  Dance: 'bg-pink-100 text-pink-800',
  Art: 'bg-amber-100 text-amber-800',
  Ceramics: 'bg-orange-100 text-orange-800',
  'Sensory Play': 'bg-cyan-100 text-cyan-800',
  Yoga: 'bg-emerald-100 text-emerald-800',
  Swimming: 'bg-sky-100 text-sky-800',
  Languages: 'bg-indigo-100 text-indigo-800',
  'Secondary Education': 'bg-blue-100 text-blue-800',
  Robotics: 'bg-teal-100 text-teal-800',
  Tennis: 'bg-lime-100 text-lime-800',
  Basketball: 'bg-orange-100 text-orange-800',
  Gym: 'bg-red-100 text-red-800',
  Theater: 'bg-rose-100 text-rose-800',
  Football: 'bg-green-100 text-green-800',
};

export const CATEGORY_CB_BADGES: Record<string, string> = {
  'Martial Arts': 'ring-2 ring-stone-900',
  Music: 'ring-2 ring-stone-800',
  Dance: 'ring-2 ring-stone-600',
  Art: 'ring-2 ring-stone-500',
  Ceramics: 'ring-2 ring-stone-500',
  'Sensory Play': 'ring-2 ring-stone-400',
  Yoga: 'ring-2 ring-stone-700',
  Swimming: 'ring-2 ring-stone-400',
  Languages: 'ring-2 ring-stone-900',
  'Secondary Education': 'ring-2 ring-stone-600',
  Robotics: 'ring-2 ring-stone-500',
  Tennis: 'ring-2 ring-stone-600',
  Basketball: 'ring-2 ring-stone-500',
  Gym: 'ring-2 ring-stone-700',
  Theater: 'ring-2 ring-stone-800',
  Football: 'ring-2 ring-stone-400',
};

export const AGE_GROUPS = [
  { key: '4-6', min: 4, max: 6 },
  { key: '7-9', min: 7, max: 9 },
  { key: '10-12', min: 10, max: 12 },
  { key: '13-17', min: 13, max: 17 },
  { key: '18plus', min: 18, max: null },
] as const;

export const QUALIFICATIONS = [
  'sports_science',
  'education',
  'conservatory',
  'fine_arts',
  'postgraduate',
  'doctorate',
  'martial_arts',
  'university',
  'certified_coach',
  'federation_license',
  'first_aid',
  // Keep the old combined entry readable/editable for existing profiles only.
  'arts',
] as const;
