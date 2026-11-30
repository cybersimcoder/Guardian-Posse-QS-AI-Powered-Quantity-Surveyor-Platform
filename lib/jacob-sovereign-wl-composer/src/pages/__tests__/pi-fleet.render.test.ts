import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, createElement } from 'react';
import { JSDOM } from '../../../../../artifacts/api-server/node_modules/jsdom/lib/api.js';
import PiFleetPage from '../pi-fleet';
import { CustomerSessionProvider, type CustomerSession } from '../../lib/customer-api';
import { activeKey, configKey } from '../../lib/workspace-scope';

const signed = (id: string, status = 'online') => ({
  capturedAt: new Date().toISOString(), freshnessSeconds: 150,
  nodes: [{ nodeId: id, keyId: 'retained-key', status, role: 'sovereign-pi-1',
    lastVerifiedAt: status === 'online' ? new Date().toISOString() : null,
    lastReceivedAt: null, lastIssuedAt: null, receiptHash: status === 'online' ? 'a'.repeat(64) : null, payload: {} }],
});
const fleet = (id: string) => ({ ok: true, nodes: [{ node_id: id, wl_id: 'demo', health: 'online',
  health_score: 90, pending_cmds: 0, open_alerts: 0, arc_enrolled: true }],
  total: 1, online: 1, stale: 0, dead: 0, fleetScore: 90 });
type Reply = { status?: number; body: unknown };

async function harness(route: (url: string, init: RequestInit) => Reply | Promise<Reply>, initial: string | null = 'user_a') {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://preview.example/sovereign-wl-composer/pi-fleet' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, localStorage: dom.window.localStorage,
    HTMLElement: dom.window.HTMLElement, Node: dom.window.Node, Element: dom.window.Element,
    CustomEvent: dom.window.CustomEvent, IS_REACT_ACT_ENVIRONMENT: true });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: dom.window.navigator });
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; init: RequestInit }> = [];
  globalThis.fetch = (async (url: any, init: RequestInit = {}) => {
    calls.push({ url: String(url), init });
    const reply = await route(String(url), init);
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(dom.window.document.getElementById('root')!);
  let owner = initial;
  let signedIn = !!owner;
  let signIns = 0;
  const session = (): CustomerSession => ({ isLoaded: true, isSignedIn: signedIn, needsVerification: false,
    userId: owner, currentUserId: () => owner, getToken: async () => { throw Error('Clerk bearer transport forbidden'); },
    openSignIn: () => { signIns++; }, openUserProfile() {}, signOut: async () => {} });
  const render = async () => { await act(async () => root.render(createElement(CustomerSessionProvider,
    { session: session(), children: createElement(PiFleetPage) }))); };
  const flush = async () => { await act(async () => { await new Promise(r => setTimeout(r, 5)); }); };
  await render(); await flush();
  return { dom, calls, flush, root, render,
    text: () => dom.window.document.body.textContent ?? '',
    signIns: () => signIns,
    switchOwner: async (next: string | null) => { owner = next; signedIn = !!next; await render(); await flush(); },
    workspace: async (slug: string) => {
      const keyOwner = owner ? `u:${owner}` : 'anon';
      localStorage.setItem(activeKey(keyOwner), slug);
      localStorage.setItem(configKey(keyOwner, slug), JSON.stringify({ workspaceSlug: slug, partnerRegistrySlug: slug }));
      await act(async () => { dom.window.dispatchEvent(new dom.window.Event('storage')); });
      await flush();
    },
    selectLocal: async () => {
      const select = dom.window.document.querySelector('select')!;
      await act(async () => { select.value = 'hub-local'; select.dispatchEvent(new dom.window.Event('change', { bubbles: true })); });
      await flush();
    },
    close: async () => { await act(async () => root.unmount()); dom.window.close(); globalThis.fetch = originalFetch; },
  };
}

function normal(url: string): Reply {
  if (url.includes('/signed-fleet/')) return { body: signed('retained-pi-1', 'enrolled') };
  if (url.includes('/hcc/fleet')) return { body: fleet('workspace-node') };
  if (url.includes('/hcc/alerts')) return { body: { alerts: [] } };
  return { body: { audit: [] } };
}

test('cookie-only Composer sign-in reads fleet, survives remount/reload, and never sends a stored browser bearer', async () => {
  const h = await harness(normal);
  try {
    localStorage.setItem('gp_token', 'unrelated-local-token');
    assert.match(h.text(), /retained-pi-1/);
    assert.match(h.text(), /Enrolled; offline/);
    assert.doesNotMatch(h.text(), /Sign in with the enrolled Pi fleet owner/);
    await h.switchOwner(null);
    assert.doesNotMatch(h.text(), /retained-pi-1|workspace-node/);
    await h.switchOwner('user_a');
    assert.match(h.text(), /retained-pi-1/);
    // A new page tree has no token-derived identity prerequisite.
    await h.workspace('reloaded-workspace');
    assert.match(h.text(), /retained-pi-1/);
    assert.ok(h.calls.length >= 8);
    for (const call of h.calls) {
      assert.equal(call.init.credentials, 'include');
      assert.equal(new Headers(call.init.headers).get('Authorization'), null);
      assert.equal(call.init.cache, 'no-store');
      assert.equal(call.init.method ?? 'GET', 'GET');
    }
  } finally { await h.close(); }
});

test('signed-out view makes no fleet requests and offers Composer sign-in', async () => {
  const h = await harness(normal, null);
  try {
    assert.equal(h.calls.length, 0);
    assert.match(h.text(), /Sign in to Composer/);
    const button = [...h.dom.window.document.querySelectorAll('button')].find(b => b.textContent === 'Sign in to Composer')!;
    await act(async () => { button.click(); });
    assert.equal(h.signIns(), 1);
    assert.doesNotMatch(h.text(), /No nodes enrolled/);
  } finally { await h.close(); }
});

test('workspace access denial and alert failure do not hide independent signed receipts or audit', async () => {
  const h = await harness(url => {
    if (url.includes('/hcc/fleet')) return { status: 403, body: { error: 'workspace_access_required' } };
    if (url.includes('/hcc/alerts')) return { status: 503, body: { error: 'db_unavailable' } };
    if (url.includes('/hcc/audit')) return { body: { audit: [{ id: 'a', node_id: 'audit-survived', status: 'pending', issued_at: new Date().toISOString() }] } };
    return { body: signed('owner-receipt') };
  });
  try {
    assert.match(h.text(), /Access denied/);
    assert.match(h.text(), /Alerts: Source unavailable/);
    assert.match(h.text(), /owner-receipt/);
    const audit = [...h.dom.window.document.querySelectorAll('button')].find(b => b.textContent?.includes('Command receipts'))!;
    await act(async () => { audit.click(); });
    assert.match(h.text(), /audit-survived/);
    assert.doesNotMatch(h.text(), /No nodes enrolled/);
  } finally { await h.close(); }
});

test('late fleet, alerts, audit and signed responses cannot restore a former account or workspace', async () => {
  let release!: () => void;
  const gate = new Promise<void>(r => { release = r; });
  let delayed = true;
  const h = await harness(async url => {
    if (delayed) { await gate; return url.includes('/signed-fleet/') ? { body: signed('private-old-signed') } :
      url.includes('/hcc/fleet') ? { body: fleet('private-old-fleet') } :
      url.includes('/alerts') ? { body: { alerts: [{ id: 'old-alert', node_id: 'private-old-alert', message: 'private-old-alert' }] } } :
      { body: { audit: [{ id: 'old-audit', node_id: 'private-old-audit' }] } }; }
    return normal(url);
  });
  try {
    delayed = false;
    await h.switchOwner('user_b');
    await h.workspace('workspace-b');
    assert.match(h.text(), /retained-pi-1/);
    await act(async () => { release(); await gate; }); await h.flush();
    assert.doesNotMatch(h.text(), /private-old/);
    await h.switchOwner(null);
    assert.doesNotMatch(h.text(), /retained-pi-1|workspace-node|private-old/);
  } finally { release(); await h.close(); }
});

test('local custody selection discards cloud nodes and explains unreachable Mac without enrollment writes', async () => {
  const h = await harness(url => url.includes('/hub-local/')
    ? { status: 409, body: { error: 'mac_hub_required' } } : normal(url));
  try {
    assert.match(h.text(), /retained-pi-1/);
    await h.selectLocal();
    assert.doesNotMatch(h.text(), /retained-pi-1/);
    assert.match(h.text(), /Local Hub source disconnected/);
    assert.match(h.text(), /no enrollment has been changed/);
    assert.ok(h.calls.some(c => c.url.includes('/hub-local/signed-fleet/mine')));
    assert.ok(h.calls.every(c => (c.init.method ?? 'GET') === 'GET'));
  } finally { await h.close(); }
});

test('workspace-only switch discards late old readings even while one independent source hangs', async () => {
  let release!: () => void;
  const gate = new Promise<void>(r => { release = r; });
  let oldWorkspace = true;
  const h = await harness(async url => {
    if (oldWorkspace && url.includes('/hcc/')) {
      await gate;
      return url.includes('/fleet') ? { body: fleet('former-workspace-private') } :
        url.includes('/alerts') ? { body: { alerts: [] } } : { body: { audit: [] } };
    }
    return normal(url);
  });
  try {
    // Signed source has already rendered despite stalled workspace reads.
    assert.match(h.text(), /retained-pi-1/);
    oldWorkspace = false;
    await h.workspace('new-workspace');
    assert.match(h.text(), /workspace-node/);
    await act(async () => { release(); await gate; }); await h.flush();
    assert.doesNotMatch(h.text(), /former-workspace-private/);
  } finally { release(); await h.close(); }
});

test('revoked and stale signed records remain distinct from enrolled offline', async () => {
  const h = await harness(url => url.includes('/signed-fleet/') ? { body: {
    ...signed('revoked-pi', 'revoked'), nodes: [...signed('revoked-pi', 'revoked').nodes, ...signed('stale-pi', 'stale').nodes],
  } } : normal(url));
  try {
    assert.match(h.text(), /Enrollment revoked; no active signed key/);
    assert.match(h.text(), /Stale receipt \/ freshness gap/);
  } finally { await h.close(); }
});

test('enrollment and explicit rotation send cookie-only POSTs and clear one-time delivery on account switch', async () => {
  const posts: any[] = [];
  const h = await harness((url, init) => {
    if (url.endsWith('/arc/enroll')) {
      assert.equal(init.credentials, 'include');
      assert.equal(new Headers(init.headers).get('Authorization'), null);
      posts.push(JSON.parse(String(init.body)));
      return { body: { nodeId: 'test-node', nodeArcSecret: 'test-only-one-time-secret' } };
    }
    return normal(url);
  });
  try {
    const button = (text: string) => [...h.dom.window.document.querySelectorAll('button')].find(b => b.textContent === text)!;
    await act(async () => { button('Enroll / rotate').click(); });
    const input = h.dom.window.document.querySelector('input[placeholder="existing-workspace-node-id"]')!;
    const props = Object.keys(input).find(k => k.startsWith('__reactProps$'))!;
    await act(async () => { (input as any)[props].onChange({ target: { value: 'test-node' } }); });
    await act(async () => { button('Enroll node').click(); }); await h.flush();
    assert.equal(posts.length, 1);
    assert.equal(posts[0].forceReenroll, false);
    assert.match(h.text(), /test-only-one-time-secret/);
    // The form clears its node ID after successful enrollment.
    await act(async () => { (input as any)[Object.keys(input).find(k => k.startsWith('__reactProps$'))!].onChange({ target: { value: 'test-node' } }); });
    const checkbox = h.dom.window.document.querySelector('input[type="checkbox"]')!;
    await act(async () => { (checkbox as any)[Object.keys(checkbox).find(k => k.startsWith('__reactProps$'))!].onChange({ target: { checked: true } }); });
    let approvals = 0;
    h.dom.window.confirm = () => { approvals++; return true; };
    await act(async () => { button('Rotate credential').click(); }); await h.flush();
    assert.equal(approvals, 1);
    assert.equal(posts.length, 2);
    assert.equal(posts[1].forceReenroll, true);
    await h.switchOwner('user_b');
    assert.doesNotMatch(h.text(), /test-only-one-time-secret/);
  } finally { await h.close(); }
});
