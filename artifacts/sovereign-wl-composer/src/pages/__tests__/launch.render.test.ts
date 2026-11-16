import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, createElement } from 'react';
import { JSDOM } from '../../../../api-server/node_modules/jsdom/lib/api.js';
import LaunchPage from '../launch';
import WorkspaceRuntime from '../../components/launch/workspace-runtime';
import { CustomerSessionProvider, type CustomerSession } from '../../lib/customer-api';
import { safeLaunchUrl } from '../../lib/launch-logic';

const ws = { slug: 'acme-ops', name: 'Harbor Ops', tagline: 't', primaryColor: '#112233', secondaryColor: '#c98b3c', backgroundColor: '#f6f3ea', status: 'onboarding', role: 'superuser', licensedModules: [] };
const tel = { workspace: { slug: 'acme-ops', name: 'Harbor Ops', tagline: '' }, summary: { sourceCount: 0, onlineCount: 0, staleCount: 0, verifiedEventCount: 0, legacyEventCount: 0, newestEventAt: null }, sources: [], events: [{ id: 'e1', sourceId: 's', sourceLabel: 'Desk', sourceType: 'desktop', eventType: 'heartbeat', receivedAt: '2025-01-01T00:00:00Z', accepted: true, verificationStatus: 'verified', summary: 'x' }], errors: [{ source: 'cloud', message: 'relay down' }] };
const session = (uid = 'u1', cur: () => string | null = () => uid): CustomerSession => ({ isLoaded: true, isSignedIn: true, needsVerification: false, userId: uid, getToken: async () => 't', currentUserId: cur, openSignIn() {}, openUserProfile() {}, signOut: async () => {} });

async function harness(routes: (m: string, u: string) => { status?: number; body: unknown }, el: any) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' });
  const calls: string[] = [];
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location,
    history: dom.window.history, addEventListener: dom.window.addEventListener.bind(dom.window),
    removeEventListener: dom.window.removeEventListener.bind(dom.window),
    HTMLElement: dom.window.HTMLElement, HTMLInputElement: dom.window.HTMLInputElement, Node: dom.window.Node, Element: dom.window.Element, Event: dom.window.Event, IS_REACT_ACT_ENVIRONMENT: true });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: dom.window.navigator });
  globalThis.fetch = (async (u: any, init: any) => { const m = init?.method ?? 'GET'; calls.push(`${m} ${String(u).replace(/^.*api/, '')}`); const r = String(u).endsWith('/audit') ? { body: { events: [], nextBeforeId: null } } : routes(m, String(u)); return new Response(JSON.stringify(r.body), { status: r.status ?? 200 }); }) as any;
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(dom.window.document.getElementById('root') ?? dom.window.document.body.appendChild(dom.window.document.createElement('div')));
  await act(async () => { root.render(el); });
  const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => { await new Promise(r => setTimeout(r, 5)); }); };
  const $ = (id: string) => dom.window.document.querySelector(`[data-testid="${id}"]`) as any;
  const type = async (id: string, v: string) => { const n = $(id); const set = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!; set.call(n, v); const pk = Object.keys(n).find(k => k.startsWith('__reactProps$'))!; await act(async () => { n[pk].onChange({ target: n, currentTarget: n }); }); };
  const click = async (id: string) => { await act(async () => { $(id).dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); }); await flush(); };
  return { calls, flush, $, type, click, root, dom, text: () => dom.window.document.body.textContent ?? '' };
}

test('create, save, explicit launch, runtime link; launch needs confirmation', async () => {
  let launched = false;
  const h = await harness((m, u) => {
    if (u.endsWith('/white-label-customers/me')) return { body: { memberships: [], canProvision: false } };
    if (m === 'POST' && u.endsWith('/self-service')) return { body: { workspace: ws } };
    if (m === 'PATCH') return { body: { workspace: { ...ws, name: 'Renamed' } } };
    if (m === 'POST' && u.endsWith('/launch')) { launched = true; return { body: { workspace: { ...ws, status: 'active' }, launchUrl: 'https://evil.example/x', receipt: { id: 9, action: 'launch', createdAt: '2025-01-01T00:00:00Z' } } }; }
    if (u.includes('/telemetry')) return { body: tel };
    if (u.endsWith('/workspace')) return { body: { workspace: ws, governance: [{ id: 1, action: 'workspace_created', createdAt: '2025-01-01T00:00:00Z' }], limitations: ['not proof'], currentConfigurationDigest: 'abc123', launchApprovalMatchesCurrentConfiguration: false } };
    return { status: 404, body: {} };
  }, createElement(CustomerSessionProvider, { session: session(), children: createElement(LaunchPage) }));
  await h.flush();
  await h.type('input-ws-name', 'Harbor Ops'); await h.type('input-ws-slug', 'acme-ops');
  await act(async () => { h.$('form-branding').dispatchEvent(new h.dom.window.Event('submit', { bubbles: true, cancelable: true })); });
  await h.flush();
  assert.ok(h.calls.some(c => c.startsWith('POST') && c.includes('/self-service')));
  assert.equal(launched, false);
  assert.ok(h.$('button-launch-workspace').disabled);
  assert.match(h.text(), /does not prove GP_RTOS native acceptance/);
  assert.match(h.text(), /relay down/);
  await act(async () => { h.$('form-branding').dispatchEvent(new h.dom.window.Event('submit', { bubbles: true, cancelable: true })); });
  await h.flush();
  assert.ok(h.calls.some(c => c.startsWith('PATCH')));
  assert.match(h.$('status-approval-match').textContent, /No launch approval matches/);
  assert.match(h.$('text-config-digest').textContent, /abc123/);
  await h.click('checkbox-confirm-launch');
  await h.click('button-launch-workspace');
  assert.equal(launched, true);
  assert.match(h.$('link-open-runtime').getAttribute('href'), /workspace\.html\?workspace=acme-ops$/);
  assert.ok(!h.$('link-open-runtime').getAttribute('href').includes('evil'));
  await act(async () => h.root.unmount());
});

test('conflicting creation shows error and does not launch', async () => {
  const h = await harness((m, u) => u.endsWith('/me') ? { body: { memberships: [], canProvision: false } } : { status: 409, body: { error: 'slug_taken' } },
    createElement(CustomerSessionProvider, { session: session(), children: createElement(LaunchPage) }));
  await h.flush();
  await h.type('input-ws-name', 'X'); await h.type('input-ws-slug', 'taken');
  await act(async () => { h.$('form-branding').dispatchEvent(new h.dom.window.Event('submit', { bubbles: true, cancelable: true })); });
  await h.flush();
  assert.match(h.$('error-launch').textContent, /slug taken/);
  assert.equal(h.$('section-launch'), null);
  await act(async () => h.root.unmount());
});

test('runtime: account change fails closed, denial neutral, proof errors scoped', async () => {
  let who = 'u1';
  const h = await harness((m, u) => {
    if (u.includes('/proof')) return { status: 404, body: { error: 'proof_missing' } };
    if (u.includes('/telemetry')) return { body: tel };
    return { body: { workspace: ws, governance: [], limitations: [] } };
  }, createElement(CustomerSessionProvider, { session: session('u1', () => who), children: createElement(WorkspaceRuntime, { search: '?workspace=acme-ops' }) }));
  await h.flush();
  assert.match(h.$('text-runtime-name').textContent, /Harbor Ops/);
  await h.click('button-proof-e1');
  assert.match(h.$('error-proof-e1').textContent, /e1.*acme-ops.*proof missing/);
  assert.match(h.$('status-source-x') ? '' : h.text(), /Mac or desktop report/);
  who = 'u2';
  await h.click('button-refresh-telemetry');
  assert.match(h.$('error-telemetry').textContent, /Clerk/);
  assert.equal(h.$('event-e1'), null);
  await act(async () => h.root.unmount());
});

test('runtime: 403 is neutral denial; unsafe launch urls ignored', async () => {
  const h = await harness(() => ({ status: 403, body: { error: 'forbidden' } }),
    createElement(CustomerSessionProvider, { session: session(), children: createElement(WorkspaceRuntime, { search: '?workspace=acme-ops' }) }));
  await h.flush();
  assert.ok(h.$('runtime-denied'));
  assert.equal(h.$('text-runtime-name'), null);
  assert.ok(!/Guardian|GP /.test(h.text()));
  assert.equal(safeLaunchUrl('//evil.example/?workspace=a', 'a', 'http://localhost'), '/workspace.html?workspace=a');
  await act(async () => h.root.unmount());
});

test('viewer and undefined roles get no enabled save or launch; assignment links keep slug', async () => {
  for (const role of ['viewer', undefined, 'admin'] as const) {
    const h = await harness((m, u) => {
      if (u.endsWith('/white-label-customers/me')) return { body: { memberships: [{ slug: 'acme-ops', role: String(role), status: 'active' }], canProvision: false } };
      if (u.includes('/telemetry')) return { body: { ...tel, errors: [] } };
      return { body: { workspace: { ...ws, role }, governance: [], limitations: [] } };
    }, createElement(CustomerSessionProvider, { session: session(), children: createElement(LaunchPage) }));
    await h.flush();
    await h.click('button-open-acme-ops');
    assert.ok(h.$('button-launch-workspace').disabled, String(role));
    assert.ok(h.$('checkbox-confirm-launch').disabled);
    assert.ok(h.$('button-save-workspace').disabled);
    assert.ok(h.$('text-edit-denied'));
    assert.match(h.$('link-assign-desktop').getAttribute('href'), /setup\?workspace=acme-ops$/);
    assert.match(h.$('link-assign-cloud').getAttribute('href'), /customer-access\?workspace=acme-ops$/);
    await act(async () => h.root.unmount());
  }
});

test('governance refresh failure after save is reported distinctly; runtime shows digest drift', async () => {
  let patched = false;
  const h = await harness((m, u) => {
    if (u.endsWith('/white-label-customers/me')) return { body: { memberships: [{ slug: 'acme-ops', role: 'superuser', status: 'active' }], canProvision: false } };
    if (m === 'PATCH') { patched = true; return { body: { workspace: { ...ws, name: 'Renamed' } } }; }
    if (u.includes('/telemetry')) return { body: { ...tel, errors: [] } };
    if (patched) return { status: 500, body: { error: 'down' } };
    return { body: { workspace: ws, governance: [], limitations: [], currentConfigurationDigest: 'dd1', launchApprovalMatchesCurrentConfiguration: false } };
  }, createElement(CustomerSessionProvider, { session: session(), children: createElement(LaunchPage) }));
  await h.flush();
  await h.click('button-open-acme-ops');
  await act(async () => { h.$('form-branding').dispatchEvent(new h.dom.window.Event('submit', { bubbles: true, cancelable: true })); });
  await h.flush();
  assert.match(h.$('status-launch-note').textContent, /Branding saved/);
  assert.match(h.$('error-refresh').textContent, /Branding was saved, but governance/);
  assert.equal(h.$('error-launch'), null);
  await act(async () => h.root.unmount());

  const r = await harness((m, u) => u.includes('/telemetry') ? { body: tel } : { body: { workspace: { ...ws, status: 'active' }, governance: [], limitations: [], currentConfigurationDigest: 'zz9', launchApprovalMatchesCurrentConfiguration: false } },
    createElement(CustomerSessionProvider, { session: session(), children: createElement(WorkspaceRuntime, { search: '?workspace=acme-ops' }) }));
  await r.flush();
  assert.match(r.$('text-runtime-digest').textContent, /zz9/);
  assert.match(r.$('status-runtime-approval').textContent, /No launch approval matches/);
  await act(async () => r.root.unmount());
});

import LocalOperations from '../../components/launch/local-operations';
import { localConsoleEnabled } from '../../lib/launch-logic';

test('local console gating requires local build AND native=1', () => {
  assert.equal(localConsoleEnabled('?native=1', 'local'), true);
  assert.equal(localConsoleEnabled('?native=1', 'auto'), false);
  assert.equal(localConsoleEnabled('?native=1', undefined), false);
  assert.equal(localConsoleEnabled('', 'local'), false);
  assert.equal(localConsoleEnabled('?native=true', 'local'), false);
  assert.equal(localConsoleEnabled('?native=1&workspace=cloud-tenant', 'local'), false);
});

test('local operations binds real responses, shows per-source errors, is read-only and claims no hardware acceptance', async () => {
  const seen: string[] = [];
  const h = await harness((m, u) => {
    seen.push(`${m} ${u}`);
    if (u.endsWith('/gp-rtos/status')) return { body: { ok: true, version: '1.2.3', taskCount: 7, hostArch: 'arm64', uptimeHuman: '3h 2m' } };
    if (u.endsWith('/gp-rtos/dispatch-log')) return { body: { ok: true, count: 1, events: [{ taskId: 'T-9', status: 'done' }] } };
    if (u.endsWith('/gp-rtos/meza-10/state')) return { status: 500, body: { error: 'store_down' } };
    return { body: { docket: 'GP-MEZA-09-10', verdict: 'bounded', targetExecution: false } };
  }, createElement(LocalOperations));
  await h.flush();
  assert.equal(h.$('field-status-version').textContent, '1.2.3');
  assert.equal(h.$('field-status-taskCount').textContent, '7');
  assert.match(h.$('event-local-0').textContent, /T-9/);
  assert.match(h.$('error-local-meza-10-state').textContent, /500 store down|500 store_down/);
  assert.equal(h.$('field-meza-10-state-docket'), null);
  assert.equal(h.$('field-meza-09-10-proof-targetExecution').textContent, 'false');
  assert.match(h.$('text-local-boundary').textContent, /not native kernel readiness, physical Pi readiness or hardware acceptance/);
  assert.ok(seen.length >= 4 && seen.every(c => c.startsWith('GET ')));
  assert.ok(!seen.some(c => /clerk|white-label|workspace/.test(c)));
  await h.click('button-raw-status');
  assert.match(h.$('raw-status').textContent, /arm64/);
  await act(async () => h.root.unmount());
});

test('unconfigured identity shows an explicit unavailable state with no sign-in control and no requests', async () => {
  const unavailable: CustomerSession = { ...session(), isSignedIn: false, userId: null, identityUnavailable: true };
  const h = await harness(() => ({ status: 500, body: {} }), createElement(CustomerSessionProvider, { session: unavailable, children: createElement(LaunchPage) }));
  await h.flush();
  assert.ok(h.$('launch-identity-unavailable'));
  assert.equal(h.$('button-launch-sign-in'), null);
  assert.equal(h.$('launch-signin'), null);
  assert.match(h.text(), /no account was rejected/);
  assert.deepEqual(h.calls, []);
});

test('a configured but signed-out session keeps the sign-in button', async () => {
  const out: CustomerSession = { ...session(), isSignedIn: false, userId: null };
  const h = await harness(() => ({ body: {} }), createElement(CustomerSessionProvider, { session: out, children: createElement(LaunchPage) }));
  assert.ok(h.$('button-launch-sign-in'));
  assert.equal(h.$('launch-identity-unavailable'), null);
});

test('backend 503 is reported as temporary unavailability, not a rejected account, and offers no create form', async () => {
  const h = await harness(() => ({ status: 503, body: {} }), createElement(CustomerSessionProvider, { session: session(), children: createElement(LaunchPage) }));
  await h.flush();
  const alert = h.$('error-launch-directory');
  assert.ok(alert);
  assert.match(alert.textContent, /temporarily unavailable/);
  assert.match(alert.textContent, /has not been rejected/);
  assert.equal(h.$('form-branding'), null);
});
