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
      assert.match(admin, new RegExp(`<option value="Multi-purpose Venue">.*?${label}</option>`));
    }
  } finally {
    delete globalThis.window;
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
    await server.close();
    await rm(cacheDir, { recursive: true, force: true });
  }
});
