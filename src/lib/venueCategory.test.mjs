import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('new categories appear and multi-purpose venues are removed from forms', async (context) => {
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


    await context.test('categorizes both copies of a duplicate session while keeping the other age group separate', async () => {
      const { schoolLessonUpdates } = await server.ssrLoadModule('/src/lib/syncSchoolLessons.ts');
      const fields = { lesson: 'Θεατρικό Εργαστήρι', day: 'saturday', cost: '0 € / class', availability: 'unlimited' };
      const before = [
        { ...fields, time: '13:00-14:00', ages: '4-8' },
        { ...fields, time: '14:00-15:00', ages: '9-12' },
      ];
      const after = before.map((row) => ({ ...row, category: 'Theater' }));
      const base = { store_id: 'school', published_at: '2026-12-25', title: fields.lesson,
        capacity: 10, price_eur: 0, duration_minutes: 60 };
      const early = { ...base, id: 'early', weekly_schedule: 'Sat 13:00-14:00', age_min: 4, age_max: 8 };
      const late = { ...base, id: 'late', weekly_schedule: 'Sat 14:00-15:00', age_min: 9, age_max: 12 };
      const duplicate = { ...late, id: 'duplicate', schedule_availability: '' };
      const classes = [early, late, duplicate];
      const updates = schoolLessonUpdates(before, after, classes);
      assert.deepEqual(updates.map(({ id, category, age_min }) => [id, category, age_min]),
        [['early', 'Theater', 4], ['late', 'Theater', 9], ['duplicate', 'Theater', 9]]);
      assert.throws(() => schoolLessonUpdates(before, [after[0], { ...after[1], ages: '10-12' }], classes),
        /Ambiguous lesson/);
    });

    for (const lang of ['el', 'en']) {
      globalThis.window = {};
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true, value: { getItem: () => lang },
      });
      const render = (component, props) => renderToStaticMarkup(
        React.createElement(I18nProvider, null, React.createElement(component, props)),
      );
      const home = render(Hero, {
        schoolAreas: [], searchValue: '', filterArea: 'all', filterAge: 'all',
        filterCategory: 'Ceramics',
      });
      assert.match(home, /lucide-amphora/);
      assert.ok(home.includes(lang === 'el' ? 'Κεραμική' : 'Ceramics'));
      const admin = render(StudioCreateModal, {});
      for (const value of ['Ceramics', 'Sensory Play']) {
        assert.match(admin, new RegExp(`<option value="${value}">`));
      }
      assert.doesNotMatch(admin, /<option value="Multi-purpose Venue">/);
    }
  } finally {
    delete globalThis.window;
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
    await server.close();
    await rm(cacheDir, { recursive: true, force: true });
  }
});
