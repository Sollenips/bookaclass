import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('multi-purpose venues appear in home search and admin studio creation in both languages', async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), 'bookaclass-venue-'));
  const server = await createServer({
    configFile: false,
    resolve: { alias: { '@': fileURLToPath(new URL('../', import.meta.url)) } },
    esbuild: { jsx: 'automatic' },
    cacheDir,
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
    plugins: [{
      name: 'stub-supabase-for-form-rendering',
      enforce: 'pre',
      resolveId(id) {
        if (id === '@/lib/supabase' || id.endsWith('/lib/supabase')) return '\0test-supabase';
      },
      load(id) {
        if (id === '\0test-supabase') return 'export const supabase = {};';
      },
    }],
  });
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  try {
    const { Hero } = await server.ssrLoadModule('/src/components/Hero.tsx');
    const { SchoolListingFields } = await server.ssrLoadModule('/src/components/SchoolListingFields.tsx');
    const { emptyListingValues } = await server.ssrLoadModule('/src/lib/listingForm.ts');
    const { StudioCreateModal } = await server.ssrLoadModule('/src/components/StudioCreateModal.tsx');
    const { I18nProvider } = await server.ssrLoadModule('/src/lib/i18n.tsx');

    for (const [lang, label] of [['el', '\u03a0\u03bf\u03bb\u03c5\u03c7\u03ce\u03c1\u03bf\u03c2'], ['en', 'Multi-purpose Venue']]) {
      globalThis.window = {};
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true, value: { getItem: () => lang },
      });
      const render = (component, props) => renderToStaticMarkup(
        React.createElement(I18nProvider, null, React.createElement(component, props)),
      );

      const home = render(Hero, {
        schoolAreas: [], searchValue: '', filterArea: 'all', filterAge: 'all',
        filterCategory: 'Multi-purpose Venue',
      });
      assert.match(home, new RegExp(`lucide-building-?2[^>]*>.*?</svg>.*?>${label}<`, 's'));
      const admin = render(StudioCreateModal, {});
      const importLabel = lang === 'el' ? 'Εισαγωγή προγράμματος από φωτογραφία' : 'Import timetable from photo';
      assert.ok(admin.includes(importLabel));
      assert.ok(!render(SchoolListingFields, { values: emptyListingValues(), onChange() {} }).includes(importLabel));
      assert.match(admin, new RegExp(`<option value="Multi-purpose Venue">.*?${label}</option>`));
      const lessonLabel = lang === 'el' ? '\u039a\u03b1\u03c4\u03b7\u03b3\u03bf\u03c1\u03af\u03b1 \u03bc\u03b1\u03b8\u03ae\u03bc\u03b1\u03c4\u03bf\u03c2' : 'Lesson category';
      const lessonSelect = [...admin.matchAll(/<select\b[^>]*>[\s\S]*?<\/select>/g)]
        .find(([html]) => html.includes(`aria-label="${lessonLabel}"`));
      assert.ok(lessonSelect, 'the admin form renders the lesson category select');
      assert.doesNotMatch(lessonSelect[0], /\p{Extended_Pictographic}/u);
      const cooking = lang === 'el' ? '\u039c\u03b1\u03b3\u03b5\u03b9\u03c1\u03b9\u03ba\u03ae' : 'Cooking';
      const sewing = lang === 'el' ? '\u03a1\u03b1\u03c0\u03c4\u03b9\u03ba\u03ae' : 'Sewing';
      assert.ok(lessonSelect[0].includes(`<option value="Cooking">${cooking}</option>`));
      assert.ok(lessonSelect[0].includes(`<option value="Sewing">${sewing}</option>`));
      for (const value of ['Activities', 'Art', 'Fine Arts', 'Storytime', 'Role Academy', 'Study', 'Cooking', 'Sewing', 'Multi-purpose Venue']) {
        assert.match(lessonSelect[0], new RegExp(`<option value="${value}">`));
      }
    }
  } finally {
    delete globalThis.window;
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
    await server.close();
    await rm(cacheDir, { recursive: true, force: true });
  }
});
