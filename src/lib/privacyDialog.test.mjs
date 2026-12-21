import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('privacy dialog renders for the school portal and public footer', async () => {
  const server = await createServer({
    configLoader: 'runner',
    server: { middlewareMode: true },
    appType: 'custom',
  });
  try {
    const { PrivacyPolicyDialog } = await server.ssrLoadModule('/src/components/PrivacyPolicyDialog.tsx');
    const { I18nProvider } = await server.ssrLoadModule('/src/lib/i18n.tsx');
    for (const props of [{ forSchools: true }, { combined: true }]) {
      const html = renderToStaticMarkup(React.createElement(I18nProvider, null,
        React.createElement(PrivacyPolicyDialog, { ...props, open: true, onClose() {} })));
      assert.match(html, /role="dialog"/);
      assert.match(html, /aria-pressed="true"/);
      assert.match(html, /aria-pressed="false"/);
      assert.match(html, /Data controller/);
      assert.match(html, /School terms/);
    }
  } finally {
    await server.close();
  }
});
