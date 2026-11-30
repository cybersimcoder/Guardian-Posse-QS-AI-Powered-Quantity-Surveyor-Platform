import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, createElement } from 'react';
import { JSDOM } from '../../../../api-server/node_modules/jsdom/lib/api.js';
import CommunicationsPage from '../communications';
import { CustomerSessionProvider, type CustomerSession } from '../../lib/customer-api';

const session = (uid = 'u1'): CustomerSession => ({ isLoaded: true, isSignedIn: true, needsVerification: false, userId: uid, getToken: async () => 't', currentUserId: () => uid, openSignIn() {}, openUserProfile() {}, signOut: async () => {} });
const D = 'a'.repeat(64);
const msg = (status: string, reviewedDigest?: string) => ({ id: '11111111-1111-4111-8111-111111111111', author: 'me@x.com', recipient: 'bo@x.com', channel: 'messenger', subject: 'Hi', body: 'Exact body', status, digest: D, expiresAt: '2030-01-01T00:00:00Z', read: false, ...(reviewedDigest ? { reviewedDigest } : {}) });
const view = (m: any[]) => ({ classification: 'NON_CUI', role: 'member', email: 'me@x.com', days: 30, domains: ['x.com'], recipients: [{ email: 'bo@x.com', approved: true }], messages: m, connected: false, audit: [], limits: ['Local deletion does not recall delivered mail.'] });
const me = { memberships: [{ slug: 'one', name: 'One', role: 'member', status: 'active' }, { slug: 'two', name: 'Two', role: 'member', status: 'active' }], canProvision: false };

async function harness(routes: (m: string, u: string, b: any) => { status?: number; body: unknown }, el: any) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' });
  const calls: string[] = [];
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location,
    history: dom.window.history, addEventListener: dom.window.addEventListener.bind(dom.window),
    removeEventListener: dom.window.removeEventListener.bind(dom.window),
    HTMLElement: dom.window.HTMLElement, HTMLInputElement: dom.window.HTMLInputElement, Node: dom.window.Node, Element: dom.window.Element, Event: dom.window.Event, IS_REACT_ACT_ENVIRONMENT: true });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: dom.window.navigator });
  globalThis.fetch = (async (u: any, init: any) => { const m = init?.method ?? 'GET'; calls.push(`${m} ${String(u).replace(/^.*api/, '')}`); const r = routes(m, String(u), init?.body ? JSON.parse(init.body) : undefined); return new Response(JSON.stringify(r.body), { status: r.status ?? 200 }); }) as any;
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(dom.window.document.getElementById('root') ?? dom.window.document.body.appendChild(dom.window.document.createElement('div')));
  await act(async () => { root.render(el); });
  const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => { await new Promise(r => setTimeout(r, 5)); }); };
  const $ = (id: string) => dom.window.document.querySelector(`[data-testid="${id}"]`) as any;
  const type = async (id: string, v: string) => { const n = $(id); const set = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!; set.call(n, v); const pk = Object.keys(n).find(k => k.startsWith('__reactProps$'))!; await act(async () => { n[pk].onChange({ target: n, currentTarget: n }); }); };
  const click = async (id: string) => { await act(async () => { $(id).dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); }); await flush(); };
  return { calls, flush, $, type, click, root, dom, text: () => dom.window.document.body.textContent ?? '' };
}


test('review is recorded before a separate authorized send with the readback digest', async () => {
  let state = 'draft'; const posts: any[] = [];
  const h = await harness((m, u, b) => {
    if (u.endsWith('/white-label-customers/me')) return { body: me };
    if (u.endsWith('/communications')) return { body: { projects: [{ id: 7, name: 'Proj' }], ownedProjects: [] } };
    if (m === 'POST') { posts.push(b); state = b.action === 'review' ? 'reviewed' : 'sent'; }
    return { body: view([msg(state, state !== 'draft' ? D : undefined)]) };
  }, createElement(CustomerSessionProvider, { session: session(), children: createElement(CommunicationsPage) }));
  await h.flush();
  await h.click('row-message-11111111-1111-4111-8111-111111111111');
  assert.match(h.$('review-body').textContent, /Exact body/);
  assert.ok(h.$('button-send').disabled);
  assert.ok(h.$('button-review').disabled);
  await h.click('checkbox-review-authorize'); await h.click('button-review');
  assert.deepEqual(posts[0], { action: 'review', id: msg('draft').id, digest: D, authorized: true });
  assert.equal(posts.length, 1);
  assert.ok(h.$('button-send').disabled);
  await h.click('checkbox-send-authorize'); await h.click('button-send');
  assert.equal(posts[1].action, 'send'); assert.equal(posts[1].digest, D);
  h.root.unmount();
});

test('switching workspace clears the previous scope before new data arrives', async () => {
  let release: () => void = () => {}; const gate = new Promise<void>(r => { release = r; });
  const h = await harness((_m, u) => {
    if (u.endsWith('/white-label-customers/me')) return { body: me };
    if (u.endsWith('/one/communications')) return { body: { projects: [{ id: 7, name: 'Proj One' }], ownedProjects: [] } };
    if (u.endsWith('/two/communications')) return { body: { projects: [], ownedProjects: [{ id: 9, name: 'Owned Two' }] } };
    return { body: view([msg('sent')]) };
  }, createElement(CustomerSessionProvider, { session: session(), children: createElement(CommunicationsPage) }));
  await h.flush();
  assert.ok(h.$('row-message-11111111-1111-4111-8111-111111111111'));
  const sel = h.$('select-workspace'); sel.value = 'two';
  await act(async () => { sel.dispatchEvent(new h.dom.window.Event('change', { bubbles: true })); });
  assert.equal(h.$('row-message-11111111-1111-4111-8111-111111111111'), null);
  await h.flush(); release(); void gate;
  assert.equal(h.$('row-message-11111111-1111-4111-8111-111111111111'), null);
  assert.ok(h.$('button-bind-project').disabled);
  h.root.unmount();
});

test('Gmail connect sends explicit owner authorization and displays server connection state', async () => {
  let connected = false; const posts: any[] = [];
  const h = await harness((method, url, body) => {
    if (url.endsWith('/white-label-customers/me')) return { body: me };
    if (url.endsWith('/communications')) return { body: { projects: [{ id: 7, name: 'Fixture' }], ownedProjects: [] } };
    if (method === 'POST') {
      posts.push(body);
      if (body.action === 'connect' && body.authorized !== true) return { status: 403, body: { error: 'explicit_mailbox_owner_authorization_required' } };
      connected = body.action === 'connect';
    }
    return { body: { ...view([]), connected } };
  }, createElement(CustomerSessionProvider, { session: session(), children: createElement(CommunicationsPage) }));
  await h.flush();
  assert.ok(h.$('button-gmail-connect').disabled);
  await h.click('checkbox-gmail-authorize');
  await h.click('button-gmail-connect');
  assert.deepEqual(posts[0], { action: 'connect', authorized: true });
  assert.match(h.$('status-gmail').textContent, /Connected to your own mailbox/);
  await h.click('button-gmail-disconnect');
  assert.match(h.$('status-gmail').textContent, /Not connected/);
  assert.ok(h.$('button-gmail-connect').disabled);
  await act(async () => h.root.unmount());
});
