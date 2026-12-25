import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('multi-purpose venues appear in home search and admin studio creation in both languages', async (context) => {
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
    const { StudioCreateModal } = await server.ssrLoadModule('/src/components/StudioCreateModal.tsx');
    const { I18nProvider } = await server.ssrLoadModule('/src/lib/i18n.tsx');
    await context.test('editing an age range updates the published class at that time', async () => {
      const { schoolLessonUpdates } = await server.ssrLoadModule('/src/lib/syncSchoolLessons.ts');
      const fields = { lesson: 'Art Explorers', category: 'Fine Arts', day: 'wednesday', cost: '0', availability: 'unlimited' };
      const before = [
        { ...fields, time: '16:00-17:00', ages: '5-8' },
        { ...fields, time: '19:00-20:00', ages: '3.5-5' },
      ];
      const after = [{ ...before[0], ages: '6-8' }, before[1]];
      const classes = [
        { id: 'early', store_id: 'school', published_at: '2026-12-25', title: fields.lesson,
          weekly_schedule: 'Wed 16:00-17:00', age_min: 5, age_max: 8, capacity: 10, price_eur: 0, duration_minutes: 60 },
        { id: 'late', store_id: 'school', published_at: '2026-12-25', title: fields.lesson,
          weekly_schedule: 'Wed 19:00-20:00', age_min: 3, age_max: 5, capacity: 10, price_eur: 0, duration_minutes: 60 },
      ];
      const updates = schoolLessonUpdates(before, after, classes);
      assert.deepEqual(updates.map(({ id, schedule_ages }) => [id, schedule_ages]), [['early', '6-8']]);
    });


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
