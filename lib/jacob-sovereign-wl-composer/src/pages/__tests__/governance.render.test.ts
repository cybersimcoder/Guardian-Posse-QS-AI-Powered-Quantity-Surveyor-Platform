import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, createElement } from 'react';
import { JSDOM } from '../../../../../artifacts/api-server/node_modules/jsdom/lib/api.js';
import GovernancePage from '../governance';
import { GovernanceActivity } from '../../components/launch/governance-activity';
import { CustomerApiError, CustomerSessionProvider, type CustomerSession } from '../../lib/customer-api';

const session: CustomerSession = { isLoaded: true, isSignedIn: true, needsVerification: false, userId: 'owner',
  getToken: async () => 'test', currentUserId: () => 'owner', openSignIn() {}, openUserProfile() {}, signOut: async () => {} };
const event = (id: number, note = 'Review complete') => ({ id, actor: 'owner@example.invalid', action: 'governance_note_added', target: 'alpha',
  details: { note }, createdAt: '2026-11-15T20:00:00Z' });

async function harness(child: any, url = 'http://localhost/governance?workspace=alpha') {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location,
    history: dom.window.history, addEventListener: dom.window.addEventListener.bind(dom.window),
    removeEventListener: dom.window.removeEventListener.bind(dom.window), HTMLElement: dom.window.HTMLElement,
    HTMLInputElement: dom.window.HTMLInputElement, Node: dom.window.Node, Element: dom.window.Element,
    Event: dom.window.Event, IS_REACT_ACT_ENVIRONMENT: true });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: dom.window.navigator });
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(dom.window.document.getElementById('root')!);
  const render = async (el: any) => { await act(async () => { root.render(createElement(CustomerSessionProvider, { session, children: el })); }); };
  await render(child);
  const flush = async () => { await act(async () => { await new Promise(r => setTimeout(r, 15)); }); };
  const $ = (id: string) => dom.window.document.querySelector(`[data-testid="${id}"]`) as any;
  const click = async (id: string) => { await act(async () => { $(id).click(); }); await flush(); };
  const type = async (id: string, value: string) => {
    const n = $(id); const k = Object.keys(n).find(k => k.startsWith('__reactProps$'))!;
    await act(async () => { n[k].onChange({ target: { value } }); });
  };
  const close = async () => { await act(async () => root.unmount()); dom.window.close(); };
  return { $, click, type, flush, close, render, dom, text: () => dom.window.document.body.textContent ?? '' };
}

test('notes save once on submit, reload from server, and retain older audit pages on refresh', async () => {
  let pages = [event(3)];
  const saves: string[] = [];
  const api: any = {
    audit: async (_slug: string, before?: number) => before
      ? { events: [event(2), event(1)], nextBeforeId: null }
      : { events: pages, nextBeforeId: 3 },
    addGovernanceNote: async (_slug: string, text: string) => {
      saves.push(text); pages = [event(4, text), event(3)];
      return { receipt: event(4, text) };
    },
  };
  let h = await harness(createElement(GovernanceActivity, { api, slug: 'alpha', role: 'superuser' }));
  try {
    await h.flush(); await h.click('button-audit-older');
    assert.ok(h.$('row-audit-1'));
    await h.type('input-governance-note', '  Newly reviewed  ');
    assert.equal(saves.length, 0);
    await act(async () => h.$('form-governance-note').dispatchEvent(new h.dom.window.Event('submit', { bubbles: true, cancelable: true })));
    await h.flush();
    assert.deepEqual(saves, ['Newly reviewed']);
    assert.ok(h.$('status-note-saved')); assert.ok(h.$('row-audit-4')); assert.ok(h.$('row-audit-1'));
    await h.click('button-audit-refresh');
    assert.equal(saves.length, 1);
    assert.equal(h.dom.window.document.querySelectorAll('[data-testid="row-audit-3"]').length, 1);
    await h.type('input-audit-filter', 'Newly reviewed');
    assert.ok(h.$('row-audit-4')); assert.equal(h.$('row-audit-3'), null);
  } finally { await h.close(); }
  h = await harness(createElement(GovernanceActivity, { api, slug: 'alpha', role: 'superuser' }));
  try { await h.flush(); assert.match(h.text(), /Newly reviewed/); } finally { await h.close(); }
});

test('availability keeps visibly stale rows; revocation clears them and an in-flight older page cannot restore them', async () => {
  let failure: Error | null = null;
  let resolveOlder: (v: any) => void = () => {};
  const api: any = { audit: async (_slug: string, before?: number) => {
    if (before) return new Promise(resolve => { resolveOlder = resolve; });
    if (failure) throw failure;
    return { events: [event(3)], nextBeforeId: 3 };
  } };
  const h = await harness(createElement(GovernanceActivity, { api, slug: 'alpha', role: 'superuser' }));
  try {
    await h.flush(); await h.click('button-audit-older');
    failure = new Error('Service unavailable');
    await h.click('button-audit-refresh');
    assert.ok(h.$('row-audit-3')); assert.ok(h.$('error-audit-stale'));
    failure = new CustomerApiError(403, 'Membership revoked');
    await h.click('button-audit-refresh');
    assert.equal(h.$('row-audit-3'), null); assert.ok(h.$('error-audit-denied'));
    await act(async () => resolveOlder({ events: [event(1, 'Private old note')], nextBeforeId: null }));
    await h.flush(); assert.doesNotMatch(h.text(), /Private old note/);
  } finally { await h.close(); }
});

test('member roles make no audit request and workspace switching clears old notes immediately', async () => {
  let requests = 0;
  const api: any = { audit: async (slug: string) => { requests++; return { events: [event(1, `${slug} private note`)], nextBeforeId: null }; } };
  const h = await harness(createElement(GovernanceActivity, { api, slug: 'alpha', role: 'viewer' }));
  try {
    assert.equal(requests, 0); assert.ok(h.$('governance-activity-restricted'));
    await h.render(createElement(GovernanceActivity, { api, slug: 'alpha', role: 'superuser' }));
    await h.flush(); assert.match(h.text(), /alpha private note/);
    await h.render(createElement(GovernanceActivity, { api, slug: 'beta', role: 'superuser' }));
    await h.flush(); assert.doesNotMatch(h.text(), /alpha private note/); assert.match(h.text(), /beta private note/);
  } finally { await h.close(); }
});

test('dashboard reopens bookmarked workspace, preserves setup scope, and refreshes on focus', async () => {
  let workspaceReads = 0;
  globalThis.fetch = (async (url: any) => {
    const u = String(url);
    const body = u.endsWith('/me') ? { memberships: [{ slug: 'alpha', name: 'Alpha', status: 'active', role: 'superuser' }], canProvision: false }
      : u.endsWith('/audit') ? { events: [event(3)], nextBeforeId: null }
      : { workspace: { slug: 'alpha', name: `Alpha ${++workspaceReads}`, status: 'active', role: 'superuser', primaryColor: '#112233', licensedModules: [] },
        governance: [], limitations: [], launchApprovalMatchesCurrentConfiguration: true };
    return new Response(JSON.stringify(body), { status: 200 });
  }) as any;
  const h = await harness(createElement(GovernancePage));
  try {
    await h.flush(); assert.match(h.$('text-governance-name').textContent, /Alpha 1/);
    assert.match(h.$('link-open-workspace').getAttribute('href'), /workspace\.html\?workspace=alpha/);
    assert.match(h.$('link-governance-setup').getAttribute('href'), /setup\?workspace=alpha/);
    await act(async () => h.dom.window.dispatchEvent(new h.dom.window.Event('focus')));
    await h.flush(); assert.match(h.$('text-governance-name').textContent, /Alpha 2/);
  } finally { await h.close(); }
});
