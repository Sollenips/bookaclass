import test from 'node:test';
import assert from 'node:assert/strict';
import { adminClassGroups, latestPublishedClasses, publicationDate, recentPublishedClasses, nextPublicationWindowChange, PUBLICATION_DAY_MS } from './adminClassGroups.ts';

test('admin groups lessons by category and sorts lessons within each group', () => {
  const lessons = [
    { id: '1', title: 'Violin', category: 'Music', category_selected: true },
    { id: '2', title: 'Piano', category: 'music', category_selected: true },
    { id: '3', title: 'Math', category: 'Secondary Education', category_selected: true },
  ];
  const groups = adminClassGroups(lessons, (value) => value, 'en-GB');
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0].lessons.map((lesson) => lesson.title), ['Piano', 'Violin']);
});

test('publication history uses publication date and excludes unpublished or invalid dates', () => {
  const lessons = [
    { id: '1', published_at: '2026-12-19T10:00:00Z' },
    { id: '2', published_at: null },
    { id: '3', published_at: '2026-12-21T10:00:00Z' },
    { id: '4', published_at: 'invalid' },
  ];
  assert.deepEqual(latestPublishedClasses(lessons).map((lesson) => lesson.id), ['3', '1']);
  assert.ok(publicationDate(lessons[0].published_at, 'el-GR').length);
});

test('publication badge covers 24 hours and the list expires after 48 hours', () => {
  const now = Date.parse('2026-12-21T12:00:00Z');
  const at = (age) => new Date(now - age).toISOString();
  const lessons = [
    { id: 'recent', published_at: at(PUBLICATION_DAY_MS - 1) },
    { id: 'yesterday', published_at: at(PUBLICATION_DAY_MS) },
    { id: 'expired', published_at: at(2 * PUBLICATION_DAY_MS) },
    { id: 'future', published_at: at(-1000) },
    { id: 'pending', published_at: null },
  ];
  assert.deepEqual(recentPublishedClasses(lessons, now, 1).map((lesson) => lesson.id), ['recent']);
  assert.deepEqual(recentPublishedClasses(lessons, now, 2).map((lesson) => lesson.id), ['recent', 'yesterday']);
  assert.equal(nextPublicationWindowChange(lessons, now), now + 1);
});
