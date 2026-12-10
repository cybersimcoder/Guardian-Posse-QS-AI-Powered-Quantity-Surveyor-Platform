import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, createElement } from 'react';
import { JSDOM } from '../../../../api-server/node_modules/jsdom/lib/api.js';
import CustomerBranding from '../customer-branding';
import { CustomerSessionProvider, type CustomerSession } from '../../lib/customer-api';

const session: CustomerSession = { isLoaded: true, isSignedIn: true, needsVerification: false, userId: 'fixture-owner',
  getToken: async () => 'fixture-token', currentUserId: () => 'fixture-owner', openSignIn() {}, openUserProfile() {}, signOut: async () => {} };

async function harness(role: string, signedIn = true, rejectMe = false) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost/' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement,
    HTMLInputElement: dom.window.HTMLInputElement, Node: dom.window.Node, Element: dom.window.Element,
    Event: dom.window.Event, IS_REACT_ACT_ENVIRONMENT: true });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: dom.window.navigator });
  const calls: { url: string; method: string }[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (url: any, init: any) => {
    calls.push({ url: String(url), method: init?.method ?? 'GET' });
    if (init?.method === 'PUT') return new Response(JSON.stringify({ uploaded: true }), { headers: { 'Content-Type': 'application/json' } });
    if (String(url).endsWith('/me')) return new Response(JSON.stringify(rejectMe ? { error: 'membership_unavailable' } : {
      memberships: [{ slug: 'fixture-workspace', name: 'Fixture workspace', role }],
    }), { status: rejectMe ? 503 : 200, headers: { 'Content-Type': 'application/json' } });
    return new Response('fixture-logo-bytes', { headers: { 'Content-Type': 'image/png' } });
  }) as typeof fetch;
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(dom.window.document.getElementById('root')!);
  await act(async () => root.render(createElement(CustomerSessionProvider, {
    session: { ...session, isSignedIn: signedIn, userId: signedIn ? session.userId : null },
  }, createElement(CustomerBranding))));
  const flush = async () => { for (let i = 0; i < 5; i++) await act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); }); };
  await flush();
  return { dom, calls, flush, dispose: async () => { await act(async () => root.unmount()); dom.window.close(); globalThis.fetch = originalFetch; } };
}
test('saved branding loads server membership and logo, not browser preview settings', async () => {
  const h = await harness('superuser');
  try {
    assert.ok(h.dom.window.document.querySelector('[data-testid="img-saved-logo"]'));
    assert.ok(h.dom.window.document.querySelector('[data-testid="input-logo-file"]'));
    assert.ok(h.calls.some(call => call.url.endsWith('/fixture-workspace/logo')));
    assert.equal(h.dom.window.document.querySelector('[data-testid="input-org-name"]'), null);
    assert.equal(h.dom.window.document.querySelector('[data-testid="button-bfs-preset"]'), null);
    const input = h.dom.window.document.querySelector('[data-testid="input-logo-file"]') as any;
    const props = Object.keys(input).find(key => key.startsWith('__reactProps$'))!;
    await act(async () => input[props].onChange({ target: { files: [new File(['fixture'], 'logo.png', { type: 'image/png' })], value: 'logo.png' } }));
    await h.flush();
    assert.ok(h.calls.some(call => call.method === 'PUT' && call.url.endsWith('/fixture-workspace/logo')));
    assert.match(h.dom.window.document.body.textContent ?? '', /Logo saved privately for \/fixture-workspace/);
  } finally { await h.dispose(); }
});
test('viewer retains saved logo read access without upload controls', async () => {
  const h = await harness('viewer');
  try {
    assert.ok(h.dom.window.document.querySelector('[data-testid="img-saved-logo"]'));
    assert.equal(h.dom.window.document.querySelector('[data-testid="input-logo-file"]'), null);
  } finally { await h.dispose(); }
});
test('signed-out visitor keeps sign-in action and sends no customer requests', async () => {
  const h = await harness('viewer', false);
  try {
    assert.ok(h.dom.window.document.querySelector('[data-testid="button-logo-clerk-sign-in"]'));
    assert.equal(h.calls.length, 0);
  } finally { await h.dispose(); }
});
test('membership failure is visible and does not become an empty successful workspace', async () => {
  const h = await harness('viewer', true, true);
  try {
    assert.ok(h.dom.window.document.querySelector('[role="alert"]'));
    assert.equal(h.dom.window.document.querySelector('[data-testid="input-logo-file"]'), null);
    assert.doesNotMatch(h.dom.window.document.body.textContent ?? '', /No customer membership found/);
  } finally { await h.dispose(); }
});
