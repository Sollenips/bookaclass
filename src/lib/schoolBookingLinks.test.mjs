import test from 'node:test';
import assert from 'node:assert/strict';
import { schoolBookingLink, schoolIdFromSearch, schoolBookingButtonHtml } from './schoolBookingLinks.ts';

const id = '12345678-1234-1234-1234-123456789abc';

test('school links identify the school and sharing channel', () => {
  for (const source of ['instagram', 'facebook', 'tiktok', 'website']) {
    const url = new URL(schoolBookingLink(id, source));
    assert.equal(url.origin, 'https://bookaclass.gr');
    assert.equal(url.searchParams.get('via'), source);
    assert.equal(schoolIdFromSearch(url.search), id);
  }
});

test('invalid school identifiers are ignored', () => {
  assert.equal(schoolIdFromSearch('?school=invalid'), null);
  assert.equal(schoolIdFromSearch(''), null);
});

test('website button escapes its label and URL', () => {
  const html = schoolBookingButtonHtml(id, '<Book & class>');
  assert.match(html, /&amp;via=website/);
  assert.match(html, /&lt;Book &amp; class&gt;/);
});
