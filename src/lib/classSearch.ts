import { LESSON_CATEGORIES, MULTIPURPOSE_VENUE, currentCategory } from './constants.ts';

export type ClassSearchItem = {
  title: string;
  category: string | null;
  category_selected?: boolean;
  schedule_key?: string | null;
  age_min?: number;
  age_max?: number | null;
  store?: { category?: string | null } | null;
};

export function normalizeSearch(value: string) {
  return value.toLocaleLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim();
}

export function includesSearch(query: string, ...values: (string | null | undefined)[]) {
  return !query || values.some((value) => value != null && normalizeSearch(value).includes(query));
}

export function matchesAge(cls: { age_min: number; age_max: number | null }, ageKey: string) {
  const ranges: Record<string, [number, number]> = {
    '4': [4, 6], '7': [7, 9], '10': [10, 12], '13': [13, 17], '18': [18, 99],
  };
  const range = ranges[ageKey];
  if (!range) return true;
  return cls.age_min <= range[1] && (cls.age_max ?? 99) >= range[0];
}

function normalizedCategory(value: string) {
  return normalizeSearch(value).replace(/ς/g, 'σ').replace(/[_-]+/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();
}

const categoryAliases = new Map<string, string>([
  ...LESSON_CATEGORIES.map((name): [string, string] => [normalizedCategory(name), name]),
  ...Object.entries({
    'Αισθητηριακά παιχνίδια': 'Sensory Play', 'Sensory Games': 'Sensory Play',
    'Clay': 'Ceramics', 'Πηλός': 'Ceramics', 'Κεραμική': 'Ceramics', 'Messy Play': 'Sensory Play', 'Παιχνίδι με υλικά (Messy Play)': 'Sensory Play',
    'Foreign Languages': 'Languages', 'Ξένες γλώσσες': 'Languages',
    'Martial Art': 'Martial Arts', 'Πολεμικές Τέχνες': 'Martial Arts',
    'Κινηματογράφος': 'Cinema', 'Film': 'Cinema', 'Δημιουργική γραφή': 'Creative Writing',
    'Φωτογραφία': 'Photography', 'Ψυχολογία': 'Psychology', 'Τέχνη': 'Arts',
    'Θέατρο': 'Theater', 'Σεμινάρια': 'Seminars',
    'Πολυχώρος': MULTIPURPOSE_VENUE,
    'Μέση Εκπαίδευση': 'Secondary Education', 'Theatre': 'Theater',
  }).map(([alias, name]): [string, string] => [normalizedCategory(alias), name]),
]);

function canonicalCategory(value: string) {
  return currentCategory(categoryAliases.get(normalizedCategory(value)) ?? value.trim());
}

function selectedCategoryForClass(lesson: Pick<ClassSearchItem, 'category' | 'category_selected' | 'schedule_key'>) {
  if (lesson.category_selected && lesson.category) return canonicalCategory(lesson.category);
  // Older saves recorded the explicit category in the fourth schedule-key element.
  try {
    const key: unknown = JSON.parse(lesson.schedule_key ?? 'null');
    if (Array.isArray(key) && key.length === 4 && typeof key[3] === 'string') {
      const category = categoryAliases.get(normalizedCategory(key[3]));
      return category ? currentCategory(category) : undefined;
    }
  } catch { /* Legacy keys can be plain text. */ }
  return undefined;
}

function isMartialArts(value: string) {
  return canonicalCategory(value) === 'Martial Arts';
}

export function categoryForClass(lesson: Pick<ClassSearchItem, 'category' | 'title' | 'category_selected' | 'schedule_key'>) {
  const selected = selectedCategoryForClass(lesson);
  if (selected) return selected;
  const title = normalizedCategory(lesson.title);
  if (title.includes('ρομποτικ') || title.includes('robotics')) return 'Robotics';
  if (title.includes('ζωγραφ') || title.includes('painting')) return 'Art';
  if (title.includes('θεατρ') || title.includes('theatre') || title.includes('theater')) return 'Theater';
  if (['χορο', 'zumba', 'latin', 'dance', 'k pop', 'hip hop'].some((term) => title.includes(term))) return 'Dance';
  if (isMartialArts(lesson.category ?? '')) return 'Martial Arts';
  return canonicalCategory(lesson.category ?? '') || 'Other';
}

const seminarTopics = [
  ['Photography', /φωτογραφ|photograph/u],
  ['Psychology', /ψυχολογ|psycholog|art therapy|εικαστικη θεραπεια/u],
  ['Arts', /συγχρονησ? τεχνη|ιστορια τεχνη|επιμελεια εκθεσ|contemporary art|art history|exhibition curat/u],
  ['Cinema', /κινηματογραφ|μονταζ|ντοκιμαντερ|σκηνοθεσ|σεναρι|cinema|documentary|video editing|directing|screenwriting|filmmaking/u],
  ['Theater', /θεατρ|υποκριτικ|ορθοφων|σκηνογραφ|theater|theatre|acting|scenography/u],
  ['Creative Writing', /δημιουργικη γραφη|ποιηση|στιχουργ|συγγραφ|creative writing|poetry|songwriting/u],
] as const;

export function seminarTopicForClass(lesson: ClassSearchItem) {
  const category = selectedCategoryForClass(lesson) ?? canonicalCategory(lesson.category ?? '');
  if (category !== 'Seminars') return undefined;
  const title = normalizedCategory(lesson.title);
  return seminarTopics.find(([, pattern]) => pattern.test(title))?.[0];
}

export function matchesClassCategory(lesson: ClassSearchItem, selectedCategory: string) {
  const selected = normalizedCategory(canonicalCategory(selectedCategory));
  const category = normalizedCategory(categoryForClass(lesson));
  const title = normalizedCategory(lesson.title);
  if (selected === 'all') return true;
  if (selected === normalizedCategory(MULTIPURPOSE_VENUE)) return false;
  const seminarTopic = seminarTopicForClass(lesson);
  if (seminarTopic && (selected === 'seminars' || selected === normalizedCategory(seminarTopic))) return true;
  if (selectedCategoryForClass(lesson)) return category === selected;
  if (selected === 'workshops') {
    if (category === 'robotics') return false;
    return category === 'workshops' || normalizedCategory(lesson.store?.category ?? '') === 'workshops';
  }
  if (isMartialArts(selectedCategory)) return isMartialArts(categoryForClass(lesson)) || (!lesson.category_selected && isMartialArts(lesson.title));
  if (selected === 'theater' || selected === 'theatre') return category === 'theater' || category === 'theatre';
  if (selected === 'art') return category === 'art' || category === 'painting' || category === 'ceramics' || category === 'crafts';
  return category === selected || title === selected;
}

export const CLASS_GROUPS = [
  { key: 'groupMartial', categories: ['Martial Arts', 'Kick Boxing'] },
  { key: 'groupDance', categories: ['Dance'] },
  { key: 'groupMusic', categories: ['Music'] },
  { key: 'groupArt', categories: ['Art', 'Fine Arts', 'Ceramics', 'Painting', 'Crafts'] },
  { key: 'groupPlay', categories: ['Sensory Play'] },
  { key: 'groupLanguages', categories: ['Languages', 'Foreign Languages'] },
  { key: 'groupSports', categories: ['Sports', 'Yoga', 'Swimming', 'Tennis', 'Basketball', 'Gym', 'Football', 'Cross Training', 'Pilates'] },
  { key: 'groupTheater', categories: ['Theater', 'Theatre'] },
  { key: 'groupStudy', categories: ['Study', 'Tutoring', 'School Support'] },
  { key: 'groupSecondary', categories: ['Secondary Education'] },
  { key: 'groupRobotics', categories: ['Robotics'] },
  { key: 'groupOther', categories: [] },
] as const;

export type ClassGroup = (typeof CLASS_GROUPS)[number]['key'];

export function classGroup(lesson: ClassSearchItem): ClassGroup {
  const selected = selectedCategoryForClass(lesson);
  if (selected) {
    const category = normalizedCategory(selected);
    return CLASS_GROUPS.find(({ categories }) => categories.some((candidate) => normalizedCategory(candidate) === category))?.key ?? 'groupOther';
  }
  const value = normalizedCategory(`${categoryForClass(lesson)} ${lesson.title}`);
  if (isMartialArts(categoryForClass(lesson)) || isMartialArts(lesson.category ?? '') || isMartialArts(lesson.title)) return 'groupMartial';
  if (value.includes('χορο') || value.includes('dance') || value.includes('zumba') || value.includes('latin')) return 'groupDance';
  if (value.includes('θεατρ') || value.includes('theater') || value.includes('theatre')) return 'groupTheater';
  if (value.includes('φροντιστ') || value.includes('μελετη') || value.includes('tutoring') || value.includes('school support')) return 'groupStudy';
  if (value.includes('κεραμικ') || value.includes('πηλ') || value.includes('pottery') || value.includes('ceramic')) return 'groupArt';
  if (normalizedCategory(lesson.category ?? '').includes('cross training')) return 'groupSports';
  return CLASS_GROUPS.find(({ categories }) => categories.some((candidate) => normalizedCategory(candidate) === normalizedCategory(canonicalCategory(lesson.category ?? ''))))?.key ?? 'groupOther';
}

export function categoryTileForClass(lesson: ClassSearchItem) {
  const category = categoryForClass(lesson);
  const seminarTopic = seminarTopicForClass(lesson);
  if (seminarTopic) return seminarTopic;
  if (category === MULTIPURPOSE_VENUE) return 'Other';
  if (selectedCategoryForClass(lesson)) return category;
  if (category === 'Robotics') return category;
  if (isMartialArts(category) || isMartialArts(lesson.title)) return 'Martial Arts';
  if (matchesClassCategory(lesson, 'Workshops')) return 'Workshops';
  const title = normalizedCategory(lesson.title);
  if (title.includes('ζωγραφ') || title.includes('painting')) return 'Art';
  if (title.includes('θεατρ') || title.includes('theatre') || title.includes('theater')) return 'Theater';
  if (title.includes('ρομποτ') || title.includes('robotics')) return 'Robotics';
  if (category === 'Artistic Activities') return 'Other';
  return category || 'Other';
}

export function groupClassesByCategory<T extends ClassSearchItem>(lessons: readonly T[]) {
  const grouped = new Map<string, T[]>();
  for (const lesson of lessons) {
    const category = categoryTileForClass(lesson);
    if (category === 'Other') continue;
    const group = grouped.get(category) ?? [];
    group.push(lesson);
    grouped.set(category, group);
  }
  return grouped;
}
