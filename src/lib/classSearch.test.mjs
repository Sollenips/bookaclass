import test from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, INTEREST_OPTIONS, LESSON_CATEGORIES, categoryOptionLabel } from './constants.ts';
import { LISTING_CATEGORIES } from './listingForm.ts';
import {
  categoryForClass,
  categoryTileForClass,
  classGroup,
  groupClassesByCategory,
  includesSearch,
  matchesAge,
  matchesClassCategory,
  normalizeSearch,
} from './classSearch.ts';

test('ceramics and sensory play replace older categories', () => {
  for (const [category, greek] of [
    ['Ceramics', 'Κεραμική'],
    ['Sensory Play', 'Αισθητηριακά παιχνίδια'],
  ]) {
    for (const options of [CATEGORIES, INTEREST_OPTIONS, LESSON_CATEGORIES, LISTING_CATEGORIES.map(item => item.value)]) {
      assert.equal(options.filter(value => value === category).length, 1);
      assert.ok(!options.includes('Clay') && !options.includes('Messy Play'));
    }
    const lesson = { title: 'Creative session', category, category_selected: true };
    assert.equal(categoryTileForClass(lesson), category);
    assert.equal(matchesClassCategory(lesson, greek), true);
  }
  assert.equal(categoryForClass({ title: 'Session', category: 'Clay', category_selected: true }), 'Ceramics');
  assert.equal(categoryForClass({ title: 'Session', category: 'Messy Play', category_selected: true }), 'Sensory Play');
});

test('Greek search ignores accents and capitalization', () => {
  assert.equal(normalizeSearch('Πολεμικές Τέχνες'), normalizeSearch('πολεμικες τεχνες'));
  assert.equal(includesSearch(normalizeSearch('πολεμικες'), 'Πολεμικές τέχνες και αυτοάμυνα'), true);
});

test('activity names correct stale categories', () => {
  assert.equal(categoryForClass({ title: 'Ζωγραφική', category: 'Other' }), 'Art');
  assert.equal(categoryForClass({ title: 'Θεατρικό παιχνίδι', category: 'Art' }), 'Theater');
  assert.equal(categoryForClass({ title: 'Zumba', category: 'Other' }), 'Dance');
});

test('workshops match by lesson or school category', () => {
  const bloomy = { title: 'Workshops', category: 'Workshops', store: { category: 'Workshops' } };
  const sisu = { title: 'Knitting & Crochet', category: 'Art', store: { category: 'Workshops' } };
  assert.equal(matchesClassCategory(bloomy, 'Workshops'), true);
  assert.equal(matchesClassCategory(sisu, 'Workshops'), true);
  assert.equal(categoryTileForClass(sisu), 'Workshops');
  assert.equal(matchesClassCategory({ title: 'Drawing', category: 'Art', store: { category: 'Art' } }, 'Workshops'), false);
});

test('Greek and English martial arts aliases produce one category tile', () => {
  const classes = [
    { title: 'Karate', category: 'Martial Arts' },
    { title: 'Brazilian jiu jitsu', category: 'Πολεμικές Τέχνες' },
    { title: 'Krav Maga', category: 'martial art' },
  ];
  const grouped = groupClassesByCategory(classes);
  assert.deepEqual([...grouped.keys()], ['Martial Arts']);
  assert.equal(grouped.get('Martial Arts').length, 3);
  assert.equal(matchesClassCategory(classes[1], 'Πολεμικές Τέχνες'), true);
  assert.equal(classGroup(classes[1]), 'groupMartial');
});

test('age ranges overlap and unspecified max age is open ended', () => {
  assert.equal(matchesAge({ age_min: 5, age_max: 8 }, '7'), true);
  assert.equal(matchesAge({ age_min: 18, age_max: null }, '18'), true);
  assert.equal(matchesAge({ age_min: 4, age_max: 6 }, '13'), false);
  assert.equal(matchesAge({ age_min: 4, age_max: 6 }, 'all'), true);
});

test('legacy multi-purpose venues do not create a category filter or tile', () => {
  const robotics = { title: 'Robotics', category: 'Robotics', category_selected: true };
  const atVenue = { ...robotics, store: { category: 'Multi-purpose Venue' } };
  assert.equal(matchesClassCategory(atVenue, 'Multi-purpose Venue'), false);
  assert.equal(matchesClassCategory(atVenue, 'Robotics'), true);
  assert.equal(categoryTileForClass(atVenue), 'Robotics');
  assert.equal(categoryTileForClass({ title: 'Session', category: 'Multi-purpose Venue' }), 'Other');
  for (const options of [CATEGORIES, INTEREST_OPTIONS, LESSON_CATEGORIES, LISTING_CATEGORIES.map(item => item.value)]) {
    assert.ok(!options.includes('Multi-purpose Venue'));
  }
});

test('both workshop schools are shown under one Workshops group', () => {
  const results = [
    { title: 'Workshops', category: 'Workshops', store: { category: 'Workshops' } },
    { title: 'Knitting & Crochet', category: 'Art', store: { category: 'Workshops' } },
  ];
  const grouped = groupClassesByCategory(results);
  assert.deepEqual([...grouped.keys()], ['Workshops']);
  assert.equal(grouped.get('Workshops').length, 2);
});

test('secondary education is available in search and its own category group', () => {
  const lesson = { title: 'Mathematics', category: 'Secondary Education' };
  assert.equal(matchesClassCategory(lesson, 'Secondary Education'), true);
  assert.equal(classGroup(lesson), 'groupSecondary');
  assert.equal(categoryTileForClass(lesson), 'Secondary Education');
});

test('an explicitly selected lesson category takes precedence over the school and title', () => {
  const lesson = { title: 'Robotics', category: 'Secondary Education', category_selected: true, store: { category: 'Languages' } };
  assert.equal(categoryForClass(lesson), 'Secondary Education');
  assert.equal(categoryTileForClass(lesson), 'Secondary Education');
  assert.equal(classGroup(lesson), 'groupSecondary');
  assert.equal(matchesClassCategory(lesson, 'Secondary Education'), true);
  assert.equal(matchesClassCategory(lesson, 'Languages'), false);
});

test('legacy saved lesson category overrides the school and deduplicates language tiles', () => {
  const lesson = {
    title: 'Μελέτη Δημοτικού', category: 'Languages', store: { category: 'languages' },
    schedule_key: JSON.stringify(['store', 'μελέτη δημοτικού', { ages: '6-12' }, 'Secondary Education']),
  };
  assert.equal(categoryForClass(lesson), 'Secondary Education');
  assert.equal(matchesClassCategory(lesson, 'Languages'), false);
  assert.equal(matchesClassCategory(lesson, 'Secondary Education'), true);
  assert.equal(classGroup(lesson), 'groupSecondary');
  const grouped = groupClassesByCategory([lesson,
    { title: 'English', category: 'languages' },
    { title: 'French', category: 'Languages' },
    { title: 'German', category: 'Foreign Languages' },
  ]);
  assert.deepEqual([...grouped.keys()], ['Secondary Education', 'Languages']);
  assert.equal(grouped.get('Languages').length, 3);
});

test('a robotics lesson at a language school never appears in the languages filter', () => {
  const school = { category: 'Languages' };
  const robotics = { title: 'Ρομποτική', category: 'Languages', store: school };
  const english = { title: 'Junior English', category: 'Languages', store: school };
  assert.equal(categoryForClass(robotics), 'Robotics');
  assert.equal(categoryTileForClass(robotics), 'Robotics');
  assert.equal(matchesClassCategory(robotics, 'Languages'), false);
  assert.equal(matchesClassCategory(robotics, 'Robotics'), true);
  assert.equal(matchesClassCategory(english, 'Languages'), true);
  assert.deepEqual([...groupClassesByCategory([english, robotics]).keys()], ['Languages', 'Robotics']);
});

test('explicit lesson categories override title inference', () => {
  const lesson = { title: 'Robotics in English', category: 'Languages', category_selected: true };
  assert.equal(categoryForClass(lesson), 'Languages');
  assert.equal(matchesClassCategory(lesson, 'Robotics'), false);
});

test('robotics is available in school, interest and lesson categories', () => {
  for (const options of [CATEGORIES, INTEREST_OPTIONS, LESSON_CATEGORIES]) {
    assert.equal(options.filter((option) => option === 'Robotics').length, 1);
  }
  assert.equal(categoryOptionLabel('Robotics', 'Robotics'), '🤖 Robotics');
  assert.equal(classGroup({ title: 'Robotics', category: 'Robotics', category_selected: true }), 'groupRobotics');
});

test('seminar topics are discoverable and available as lesson categories', () => {
  for (const [title, topic, label] of [
    ['Φωτογραφία', 'Photography', 'Φωτογραφία'],
    ['Ψυχολογία', 'Psychology', 'Ψυχολογία'],
    ['Art Therapy', 'Psychology', 'Ψυχολογία'],
    ['Ιστορία Σύγχρονης Τέχνης', 'History', 'Ιστορία'],
    ['Μοντάζ', 'Cinema', 'Κινηματογράφος'],
    ['Ιστορία Κινηματογράφου', 'Cinema', 'Κινηματογράφος'],
    ['Ορθοφωνία', 'Theater', 'Θέατρο'],
    ['Συγγραφή Θεατρικού Έργου', 'Theater', 'Θέατρο'],
    ['Στιχουργική', 'Creative Writing', 'Δημιουργική γραφή'],
  ]) {
    assert.ok(INTEREST_OPTIONS.includes(topic));
    assert.ok(LESSON_CATEGORIES.includes(topic));
    const lesson = { title, category: 'Seminars', category_selected: true };
    assert.equal(matchesClassCategory(lesson, label), true);
    assert.equal(matchesClassCategory(lesson, 'Seminars'), true);
    assert.equal(categoryTileForClass(lesson), topic);
    assert.equal(matchesClassCategory({ ...lesson, category: 'Music' }, label), false);
    assert.equal(matchesClassCategory({ ...lesson, category: topic }, label), true);
  }
  assert.equal(categoryTileForClass({ title: 'Podcast & Ραδιόφωνο', category: 'Seminars' }), 'Seminars');
});
