import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, createElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { JSDOM } from '../../../../api-server/node_modules/jsdom/lib/api.js';
import SetupPage from '../setup';
import { CustomerSessionProvider, type CustomerSession } from '../../lib/customer-api';

for (const requested of ['owned', 'unauthorized']) {
  test(`setup binds to server membership, not preview storage: ${requested}`, async () => {
    const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: `http://localhost/setup?workspace=${requested}` });
    const old = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement,
      fetch: globalThis.fetch, localStorage: globalThis.localStorage, location: globalThis.location,
      history: globalThis.history, addEventListener: globalThis.addEventListener, removeEventListener: globalThis.removeEventListener,
      IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
    Object.assign(globalThis, { window: dom.window, document: dom.window.document,
      HTMLElement: dom.window.HTMLElement, localStorage: dom.window.localStorage, location: dom.window.location,
      history: dom.window.history, addEventListener: dom.window.addEventListener.bind(dom.window),
      removeEventListener: dom.window.removeEventListener.bind(dom.window), IS_REACT_ACT_ENVIRONMENT: true });
    dom.window.localStorage.setItem('sovereign_wl_preview_v3:active:u:setup-owner', 'wrong-preview');
    dom.window.localStorage.setItem('sovereign_wl_preview_v3:config:u:setup-owner:wrong-preview',
      JSON.stringify({ organizationName: 'WRONG PREVIEW ORGANIZATION', workspaceSlug: 'wrong-preview' }));
    const paths: string[] = [];
    globalThis.fetch = async (input) => {
      const url = String(input); paths.push(url);
      if (url.endsWith('/white-label-customers/me')) return Response.json({
        memberships: [{ slug: 'owned', name: 'Saved customer', role: 'superuser', status: 'active' }], canProvision: false });
      if (url.endsWith('/owned/package-manifest')) return Response.json({
        workspace: { slug: 'owned', name: 'Saved customer', role: 'superuser' },
        manifest: { components: [] }, manifestDigest: 'a'.repeat(64), generatedAt: new Date().toISOString(),
        spiderclaw: { required: true, desiredState: 'not_configured', roleIds: [], skillPackIds: [], runtimeState: 'not_observed' },
        roleCatalog: [], skillCatalog: [], limitations: [],
      });
      return Response.json({ error: 'fixture_feed_unavailable' }, { status: 503 });
    };
    const { createRoot } = await import('react-dom/client');
    const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    const session: CustomerSession = { isLoaded: true, isSignedIn: true, needsVerification: false, userId: 'setup-owner',
      getToken: async () => 'synthetic-session', currentUserId: () => 'setup-owner',
      openSignIn() {}, openUserProfile() {}, signOut: async () => {} };
    try {
      await act(async () => root.render(createElement(QueryClientProvider, { client },
        createElement(CustomerSessionProvider, { session, children: createElement(SetupPage) }))));
      for (let i = 0; i < 12; i++) await act(async () => new Promise(resolve => setTimeout(resolve, 5)));
      assert.equal(paths.some(p => p.includes('wrong-preview') || p.includes('/unauthorized/')), false);
      assert.doesNotMatch(host.textContent ?? '', /WRONG PREVIEW ORGANIZATION/);
      if (requested === 'owned') {
        assert.match(host.textContent ?? '', /Setup guide \/ owned/);
        assert.ok(paths.some(p => p.endsWith('/owned/package-manifest')));
        assert.equal(host.querySelector('[data-testid="link-jacob-product"]')?.getAttribute('href'), '/lsoa-desktop-agent/#capabilities');
        assert.match(host.textContent ?? '', /does not install, brand, activate, or verify Jacob/);
      } else {
        assert.match(host.textContent ?? '', /requested workspace is not an active membership/);
        assert.equal(paths.some(p => p.includes('/package-manifest')), false);
        assert.equal(host.querySelector('[data-testid="status-operator-progress"]'), null);
      }
    } finally {
      await act(async () => root.unmount()); client.clear(); Object.assign(globalThis, old); dom.window.close();
    }
  });
}
