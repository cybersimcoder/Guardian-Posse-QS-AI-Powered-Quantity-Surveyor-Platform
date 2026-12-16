import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, createElement } from 'react';
import { JSDOM } from '../../../../../artifacts/api-server/node_modules/jsdom/lib/api.js';
import LaunchPage from '../launch';
import WorkspaceRuntime from '../../components/launch/workspace-runtime';
import { CustomerSessionProvider, type CustomerSession } from '../../lib/customer-api';
import { readableOn, safeLaunchUrl } from '../../lib/launch-logic';
import { createHash } from 'node:crypto';
import { brandFileText, exportRecordText, exportRecordFileName } from '../../components/launch/app-store-brand-export';
// @ts-expect-error build-tool module without type declarations
import { checkBrandProvenance } from '../../../../../scripts/offline/macos-app/brand-provenance.mjs';

test('workspace text uses high-contrast black or white across saved brand colors', () => {
  assert.equal(readableOn('#0D1420'), '#ffffff');
  assert.equal(readableOn('#0AA6F1'), '#000000');
  assert.equal(readableOn('#777777'), '#000000');
  assert.equal(readableOn('#757575'), '#ffffff');
});

const ws = { slug: 'acme-ops', name: 'Harbor Ops', tagline: 't', primaryColor: '#112233', secondaryColor: '#c98b3c', backgroundColor: '#f6f3ea', status: 'onboarding', role: 'superuser', licensedModules: [] };
const tel = { workspace: { slug: 'acme-ops', name: 'Harbor Ops', tagline: '' }, summary: { sourceCount: 0, onlineCount: 0, staleCount: 0, verifiedEventCount: 0, legacyEventCount: 0, newestEventAt: null }, sources: [], events: [{ id: 'e1', sourceId: 's', sourceLabel: 'Desk', sourceType: 'desktop', eventType: 'heartbeat', receivedAt: '2025-01-01T00:00:00Z', accepted: true, verificationStatus: 'verified', summary: 'x' }], errors: [{ source: 'cloud', message: 'relay down' }] };
const session = (uid = 'u1', cur: () => string | null = () => uid): CustomerSession => ({ isLoaded: true, isSignedIn: true, needsVerification: false, userId: uid, getToken: async () => 't', currentUserId: cur, openSignIn() {}, openUserProfile() {}, signOut: async () => {} });

const nucleusPreset = { id: 'nucleus', name: 'Nucleus Only', description: 'Data center', products: ['nucleus'], targets: ['data-center'], optionalProducts: [], optionalTargets: [] };
const homePreset = { id: 'home', name: 'Home · Computer + Pi', description: 'One Pi', products: ['home-monitoring'], targets: ['computer', 'pi-1'], optionalProducts: [], optionalTargets: [] };
const profileResponse = (preset: typeof nucleusPreset | null, approved = false) => ({
  version: 1, workspaceSlug: ws.slug, approved, presets: [nucleusPreset, homePreset],
  configuration: preset && { profileId: preset.id, products: preset.products, targets: preset.targets },
  productNames: { nucleus: 'Nucleus compression', 'home-monitoring': 'Home device monitoring' },
  targetNames: { 'data-center': 'Data-center host', 'pi-1': 'Sovereign Pi 1', computer: 'Local computer' },
  products: preset ? [{ id: preset.products[0], name: 'Nucleus compression', entitled: true, canOpen: approved,
    reason: 'Approval required', installation: 'Not observed', runtime: 'Not observed', readiness: 'Not verified' }] : [],
});

type Routed = { status?: number; body: unknown };
async function harness(routes: (m: string, u: string, init?: RequestInit) => Routed | Promise<Routed>, el: any) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' });
  const calls: string[] = [];
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location,
    history: dom.window.history, addEventListener: dom.window.addEventListener.bind(dom.window),
    removeEventListener: dom.window.removeEventListener.bind(dom.window),
    HTMLElement: dom.window.HTMLElement, HTMLInputElement: dom.window.HTMLInputElement, Node: dom.window.Node, Element: dom.window.Element, Event: dom.window.Event, IS_REACT_ACT_ENVIRONMENT: true });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: dom.window.navigator });
  globalThis.fetch = (async (u: any, init: any) => { const m = init?.method ?? 'GET'; calls.push(`${m} ${String(u).replace(/^.*api/, '')}`); const r = String(u).endsWith('/audit') ? { body: { events: [], nextBeforeId: null } } : await routes(m, String(u), init); return new Response(JSON.stringify(r.body), { status: r.status ?? 200 }); }) as any;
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
  const signOut = h.$('button-launch-sign-out');
  assert.ok(signOut.classList.contains('text-card-foreground'), 'card-colored button must not inherit pale hero text');
  assert.ok(signOut.classList.contains('hover:text-secondary-foreground'), 'hover text must match the secondary surface');
  assert.ok(signOut.closest('header')?.classList.contains('text-slate-100'), 'hero text remains light');
  await h.type('input-ws-name', 'Harbor Ops'); await h.type('input-ws-slug', 'acme-ops');
  await act(async () => { h.$('form-branding').dispatchEvent(new h.dom.window.Event('submit', { bubbles: true, cancelable: true })); });
  await h.flush();
  assert.ok(h.calls.some(c => c.startsWith('POST') && c.includes('/self-service')));
  assert.equal(launched, false);
  assert.match(h.text(), /Workspace saved\. It is not launched yet/);
  assert.match(h.$('workspace-setup-link').getAttribute('href'), /setup\?workspace=acme-ops$/);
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

test('saved profile reloads and changes block launch until saved and reconfirmed', async () => {
  let saved = profileResponse(nucleusPreset);
  const h = await harness((method, url) => {
    if (url.endsWith('/me')) return { body: { memberships: [{ slug: ws.slug, role: ws.role, status: 'active' }] } };
    if (url.endsWith('/workspace')) return { body: { workspace: ws, governance: [], limitations: [], deployment: saved, currentConfigurationDigest: '1'.repeat(64) } };
    if (method === 'PATCH' && url.endsWith('/deployment-profile')) {
      saved = profileResponse(homePreset); return { body: saved };
    }
    if (url.includes('/telemetry')) return { body: tel };
    return { status: 404, body: {} };
  }, createElement(CustomerSessionProvider, { session: session(), children: createElement(LaunchPage) }));
  try {
    await h.flush(); await h.click(`button-open-${ws.slug}`);
    assert.equal(h.$('button-profile-nucleus').getAttribute('aria-pressed'), 'true');
    await h.click('checkbox-confirm-launch');
    await h.click('button-profile-home');
    assert.ok(h.$('button-launch-workspace').disabled);
    assert.ok(h.$('required-targets-pi-1'));
    assert.equal(h.$('required-targets-pi-2'), null);
    await h.click('button-profile-save');
    assert.ok(h.calls.some(c => c === `PATCH /white-label-customers/${ws.slug}/deployment-profile`));
    assert.ok(h.$('button-launch-workspace').disabled);
    await h.click(`button-open-${ws.slug}`);
    assert.equal(h.$('button-profile-home').getAttribute('aria-pressed'), 'true');
    assert.ok(h.$('button-profile-save').disabled);
  } finally { await act(async () => h.root.unmount()); }
});

test('approved Nucleus runtime opens the compression workflows without unrelated products', async () => {
  const h = await harness((_method, url) => url.endsWith('/workspace') ?
    { body: { workspace: { ...ws, status: 'active' }, deployment: profileResponse(nucleusPreset, true), currentConfigurationDigest: '2'.repeat(64) } } :
    url.endsWith('/compression') ? { body: { target: 'test target', maxBytes: 8388608, retentionHours: 24, jobs: [],
      modes: { 'data-lossless': { available: true, reason: null },
        'video-lossless': { available: false, reason: 'FFV1 install required' },
        'video-lossy': { available: true, reason: null } } } } : { status: 404, body: {} },
  createElement(CustomerSessionProvider, { session: session(), children: createElement(WorkspaceRuntime, { search: `?workspace=${ws.slug}` }) }));
  try {
    await h.flush();
    assert.ok(h.$('nucleus-compression'));
    assert.match(h.text(), /Data \/ lossless/);
    assert.match(h.text(), /Video \/ lossless/);
    assert.match(h.text(), /Video \/ lossy/);
    assert.match(h.text(), /FFV1 install required/);
    assert.match(h.$('compression-readiness').textContent, /Dependencies available/);
    assert.match(h.$('compression-readiness').textContent, /signature verification and independent installed-target qualification block production acceptance/);
    assert.match(h.$('compression-readiness').textContent, /No verified job result/);
    assert.equal(h.$('button-submit-compression').disabled, true);
    assert.equal(h.$('button-runtime-comms-toggle'), null);
    assert.equal(h.$('link-runtime-governance'), null);
    assert.equal(h.calls.some(c => c.includes('/telemetry')), false);
  } finally { await act(async () => h.root.unmount()); }
});

test('Nucleus console reports refresh failures rather than silently leaving stale availability', async () => {
  let denied = false;
  const h = await harness((_method, url) => url.endsWith('/workspace') ?
    { body: { workspace: { ...ws, status: 'active' }, deployment: profileResponse(nucleusPreset, true) } } :
    url.endsWith('/compression') ? denied ? { status: 403, body: { error: 'operator_revoked' } } : { body: {
      target: 'local fixture', maxBytes: 8388608, retentionHours: 24, jobs: [],
      modes: Object.fromEntries(['data-lossless', 'video-lossless', 'video-lossy'].map(m => [m, { available: true, reason: null }])) } } :
    { status: 404, body: {} },
    createElement(CustomerSessionProvider, { session: session(), children: createElement(WorkspaceRuntime, { search: `?workspace=${ws.slug}` }) }));
  try {
    await h.flush();
    denied = true;
    await h.click('button-refresh-jobs');
    assert.match(h.$('compression-refresh-error').textContent, /Submission is paused/);
    assert.match(h.$('compression-refresh-error').textContent, /operator.revoked/);
    assert.ok(h.$('button-submit-compression').disabled);
    denied = false;
    await h.click('button-refresh-jobs');
    assert.equal(h.$('compression-refresh-error'), null);
  } finally { await act(async () => h.root.unmount()); }
});

test('Nucleus consent-bound submission retries the same request and renders measured expansion and decoder custody', async () => {
  const requests: string[] = [];
  const job = { id: 'a4594317-fcf9-42db-a888-99904a1b7fd3', name: 'fixture.bin', mode: 'data-lossless', crf: null,
    state: 'succeeded', phase: 'verified-result', createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 3600000).toISOString(), error: null,
    receipt: { digest: 'a'.repeat(64), result: { encoder: 'Nucleus NC2-LZ77 v2 / NC2F v1', scope: 'All original file bytes',
      nucleus: 'NC2 strict decode', policyId: 'pcm-compression-v1', pcmVerdict: 'verified_exact_original_bytes',
      inputBytes: 100, outputBytes: 142, decoderOverheadBytes: 2086, netSavingsBytes: -2128, netSavingsPercent: -2128,
      inputSha256: 'b'.repeat(64), outputSha256: 'c'.repeat(64), restoredSha256: 'b'.repeat(64),
      encodeMs: 1, verifyMs: 2, elapsedMs: 4, codebook: null, baseline: { encoder: 'gzip', bytes: 150, encodeMs: 1 },
      details: { decoder: 'Use the matching decoder with Node 20+. No codebook required.', decoderSha256: 'd'.repeat(64) } } } };
  const h = await harness((method, url, init) => {
    if (url.endsWith('/workspace')) return { body: { workspace: { ...ws, status: 'active' }, deployment: profileResponse(nucleusPreset, true) } };
    if (method === 'POST' && url.endsWith('/compression')) {
      const body = init!.body as FormData;
      assert.equal(body.get('custodyConfirmed'), 'true');
      assert.equal(body.get('mode'), 'data-lossless');
      assert.equal(body.has('crf'), false);
      requests.push(String(body.get('requestId')));
      return requests.length === 1 ? { status: 503, body: { error: 'reply_lost' } } : { body: job };
    }
    if (url.endsWith('/compression')) return { body: { target: 'authorized fixture storage', maxBytes: 8388608, retentionHours: 24,
      modes: Object.fromEntries(['data-lossless', 'video-lossless', 'video-lossy'].map(m => [m, { available: true, reason: null }])), jobs: [] } };
    return { status: 404, body: {} };
  }, createElement(CustomerSessionProvider, { session: session(), children: createElement(WorkspaceRuntime, { search: `?workspace=${ws.slug}` }) }));
  try {
    await h.flush();
    const input = h.$('input-compression-file');
    const props = Object.keys(input).find(k => k.startsWith('__reactProps$'))!;
    await act(async () => input[props].onChange({ target: { files: [new File(['fixture'], 'fixture.bin')] } }));
    assert.ok(h.$('button-submit-compression').disabled, 'must obtain custody consent');
    await h.click('checkbox-custody');
    assert.equal(h.$('button-submit-compression').disabled, false);
    await act(async () => h.$('form-compression').dispatchEvent(new h.dom.window.Event('submit', { bubbles: true, cancelable: true })));
    await h.flush();
    assert.ok(h.$('status-submission-lost'));
    await h.click('button-retry-same-request');
    assert.equal(requests.length, 2);
    assert.equal(requests[0], requests[1]);
    assert.match(h.$('text-net-savings').textContent, /output is larger than input/);
    assert.match(h.$('panel-job-detail').textContent, /PCM policy disposition/);
    assert.match(h.$('panel-job-detail').textContent, /Node 20\+/);
    assert.match(h.$('panel-job-detail').textContent, /not a signature/);
    assert.ok(h.$('button-download-output'));
    assert.ok(h.$('button-download-restored'));
  } finally { await act(async () => h.root.unmount()); }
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

test('onboarding checks signed owner presence only on request, never sending a Pi command', async () => {
  let scenario: 'fresh' | 'empty' | 'denied' = 'fresh';
  const capturedAt = '2026-11-23T20:00:00.000Z';
  const h = await harness((method, url) => {
    if (url.endsWith('/me')) return { body: { memberships: [], canProvision: false } };
    if (url.endsWith('/telemetry/signed-fleet/mine')) {
      assert.equal(method, 'GET');
      if (scenario === 'denied') return { status: 403, body: { error: 'access_denied' } };
      return { body: { capturedAt, freshnessSeconds: 300, nodes: scenario === 'empty' ? [] : [
        { nodeId: 'fixture-pi-1', role: 'sovereign-pi', status: 'online', lastVerifiedAt: capturedAt, receiptHash: 'a'.repeat(64) },
      ] } };
    }
    return { status: 404, body: {} };
  }, createElement(CustomerSessionProvider, { session: session(), children: createElement(LaunchPage) }));
  try {
    await h.flush();
    assert.match(h.text(), /Non-CUI only\. Do not submit CUI/);
    assert.equal(h.calls.some(c => c.includes('/telemetry/signed-fleet/mine')), false);
    await h.click('check-signed-presence');
    assert.match(h.text(), /fixture-pi-1.*Fresh at snapshot/);
    assert.equal(h.calls.filter(c => c.includes('/telemetry/signed-fleet/mine')).length, 1);
    scenario = 'empty';
    await h.click('check-signed-presence');
    assert.match(h.text(), /No signed node records are visible/);
    assert.doesNotMatch(h.text(), /fixture-pi-1/);
    scenario = 'denied';
    await h.click('check-signed-presence');
    assert.match(h.text(), /session does not have access to signed fleet records/);
    assert.equal(h.$('signed-presence-snapshot'), null);
    assert.ok(h.calls.every(c => c.startsWith('GET')));
  } finally { await act(async () => h.root.unmount()); }
});

test('saved creation survives detail-refresh failure and is not submitted twice', async () => {
  let creations = 0;
  const h = await harness((m, u) => {
    if (u.endsWith('/me')) return { body: { memberships: [], canProvision: false } };
    if (m === 'POST' && u.endsWith('/self-service')) { creations++; return { body: { workspace: ws } }; }
    if (m === 'PATCH') return { body: { workspace: ws } };
    return { status: 503, body: { error: 'temporarily_unavailable' } };
  }, createElement(CustomerSessionProvider, { session: session(), children: createElement(LaunchPage) }));
  try {
    await h.flush();
    await h.type('input-ws-name', 'Harbor Ops'); await h.type('input-ws-slug', 'acme-ops');
    await act(async () => { h.$('form-branding').dispatchEvent(new h.dom.window.Event('submit', { bubbles: true, cancelable: true })); });
    await h.flush();
    assert.match(h.text(), /Workspace was saved, but details could not be refreshed/);
    assert.ok(h.$('workspace-setup-link'));
    assert.equal(h.$('input-ws-slug').disabled, true);
    await act(async () => { h.$('form-branding').dispatchEvent(new h.dom.window.Event('submit', { bubbles: true, cancelable: true })); });
    await h.flush();
    assert.equal(creations, 1);
  } finally { await act(async () => h.root.unmount()); }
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

test('App Store details are saved on the workspace, need a new approval, and export sends no values', async () => {
  let approved = false;
  let savedDetails: any = null;
  const brand = { id: ws.slug, productName: 'Harbor Ops Jacob', companyName: 'Harbor Ops', assistantName: 'Jacob', appId: 'com.harbor.jacob-client', hostedUrl: 'https://harbor.example/', accentColor: '#112233' };
  let saveBody: any = null;
  let exportBody: any = undefined;
  let workspaceReads = 0;
  const h = await harness((method, url, init) => {
    if (url.endsWith('/me')) return { body: { memberships: [{ slug: ws.slug, role: ws.role, status: 'active' }] } };
    if (url.endsWith('/workspace')) { workspaceReads++; return { body: { workspace: { ...ws, status: approved ? 'active' : 'onboarding' }, governance: [], limitations: [], currentConfigurationDigest: (savedDetails ? 'c' : 'a').repeat(64), launchApprovalMatchesCurrentConfiguration: approved, appStore: savedDetails } }; }
    if (method === 'PUT' && url.endsWith('/app-store-details')) {
      saveBody = JSON.parse(String(init?.body));
      if (saveBody.appId === 'bad') return { status: 422, body: { error: 'app_store_details_not_valid', reasons: ['appId must be a reverse-domain bundle ID, for example com.customer.jacob-client.'] } };
      savedDetails = saveBody; approved = false;
      return { body: { appStore: saveBody, workspace: { ...ws, status: 'onboarding' }, receipt: { id: 5, action: 'workspace_app_store_saved', createdAt: '2025-01-01T00:00:00Z' }, currentConfigurationDigest: 'c'.repeat(64) } };
    }
    if (method === 'POST' && url.endsWith('/app-store-brand')) {
      exportBody = JSON.parse(String(init?.body));
      return { body: { brand, fileName: `${ws.slug}.json`, brandSha256: 'b'.repeat(64), approvalDigest: 'c'.repeat(64), receipt: { id: 77, action: 'app_store_brand_exported', createdAt: '2025-01-01T00:00:00Z' }, limitations: [] } };
    }
    if (url.includes('/telemetry')) return { body: tel };
    return { status: 404, body: {} };
  }, createElement(CustomerSessionProvider, { session: session(), children: createElement(LaunchPage) }));
  try {
    await h.flush(); await h.click(`button-open-${ws.slug}`);
    assert.match(h.$('text-app-store-brand-blocked').textContent, /no App Store details are saved/);
    assert.ok(h.$('button-export-app-store-brand').disabled);
    assert.match(h.$('section-app-store-brand').textContent, /not Apple TestFlight or App Review acceptance/);
    assert.match(h.$('section-app-store-brand').textContent, /needs a new launch approval/);
    await h.type('input-app-store-app-id', 'bad'); await h.type('input-app-store-hosted-url', 'https://harbor.example/');
    await act(async () => { h.$('button-save-app-store-details').closest('form').dispatchEvent(new h.dom.window.Event('submit', { bubbles: true, cancelable: true })); });
    await h.flush();
    assert.match(h.$('error-app-store-brand').textContent, /were not saved[\s\S]*reverse-domain bundle ID/);
    assert.equal(savedDetails, null);
    await h.type('input-app-store-app-id', 'com.harbor.jacob-client');
    const readsBefore = workspaceReads;
    await act(async () => { h.$('button-save-app-store-details').closest('form').dispatchEvent(new h.dom.window.Event('submit', { bubbles: true, cancelable: true })); });
    await h.flush();
    assert.deepEqual(saveBody, { appId: 'com.harbor.jacob-client', hostedUrl: 'https://harbor.example/', assistantName: 'Jacob' });
    assert.ok(workspaceReads > readsBefore, 'saving refreshes the approval state');
    assert.match(h.$('status-launch-note').textContent, /back to onboarding/);
    assert.equal(h.$('input-app-store-app-id').value, 'com.harbor.jacob-client');
    assert.match(h.$('text-app-store-brand-blocked').textContent, /no launch approval that matches its current saved configuration/);
    assert.ok(h.$('button-export-app-store-brand').disabled);
    approved = true;
    await h.click(`button-open-${ws.slug}`);
    assert.equal(h.$('text-app-store-brand-blocked'), null);
    // Unsaved edits block export so the file never differs from what was approved.
    await h.type('input-app-store-assistant', 'Navigator');
    assert.match(h.$('text-app-store-brand-blocked').textContent, /unsaved changes/);
    await h.click('button-discard-app-store-details');
    assert.equal(h.$('text-app-store-brand-blocked'), null);
    await h.click('button-export-app-store-brand');
    await h.flush();
    assert.deepEqual(exportBody, {});
    assert.equal(JSON.parse(h.$('text-app-store-brand-json').textContent).appId, 'com.harbor.jacob-client');
    assert.match(h.$('status-app-store-brand').textContent, /acme-ops\.json/);
    assert.ok(h.$('button-download-app-store-export-record'));
    assert.match(h.$('status-app-store-brand').textContent, /brand-exports\/acme-ops\.json/);
  } finally { await act(async () => h.root.unmount()); }
});

test('the downloaded export record lets the Mac build tools match the exact file and catch edits', () => {
  const brand = { id: 'acme-ops', productName: 'Harbor Ops Jacob', companyName: 'Harbor Ops', assistantName: 'Jacob', appId: 'com.harbor.jacob-client', hostedUrl: 'https://harbor.example/', accentColor: '#112233' };
  const fileText = `${JSON.stringify(brand, null, 2)}\n`;
  const result = { brand, fileName: 'acme-ops.json', brandSha256: createHash('sha256').update(fileText).digest('hex'), approvalDigest: 'a'.repeat(64),
    receipt: { id: 77, action: 'app_store_brand_exported', createdAt: '2025-01-01T00:00:00Z' }, limitations: [] };
  assert.equal(brandFileText(result), fileText);
  assert.equal(exportRecordFileName(result), 'acme-ops.export-record.json');
  const record = JSON.parse(exportRecordText(result));
  assert.equal(record.appleAcceptance, false);
  const matched = checkBrandProvenance({ id: 'acme-ops', brandBytes: Buffer.from(brandFileText(result)), record });
  assert.equal(matched.state, 'MATCHED');
  assert.match(matched.detail, /audit entry 77/);
  const edited = checkBrandProvenance({ id: 'acme-ops', brandBytes: Buffer.from(fileText.replace('harbor.example', 'other.example')), record });
  assert.equal(edited.state, 'EDITED');
});

test('a slow App Store save for one workspace never lands on another workspace', async () => {
  const other = { ...ws, slug: 'beta-ops', name: 'Beta Ops' };
  let releaseSave: () => void = () => {};
  const saves: string[] = [];
  const brandingPatches: string[] = [];
  const h = await harness((method, url, init) => {
    if (url.endsWith('/me')) return { body: { memberships: [{ slug: ws.slug, role: 'superuser', status: 'active' }, { slug: other.slug, role: 'superuser', status: 'active' }] } };
    const target = url.includes(`/${other.slug}/`) ? other : ws;
    if (method === 'PUT' && url.endsWith('/app-store-details')) {
      saves.push(target.slug);
      const appStore = JSON.parse(String(init?.body));
      return new Promise<Routed>(resolve => { releaseSave = () => resolve({ body: { appStore, workspace: { ...target, status: 'onboarding' }, receipt: { id: 1, action: 'workspace_app_store_saved', createdAt: '2025-01-01T00:00:00Z' }, currentConfigurationDigest: 'c'.repeat(64) } }); });
    }
    if (method === 'PATCH' && url.endsWith('/workspace')) { brandingPatches.push(target.slug); return { body: { workspace: target } }; }
    if (url.endsWith('/workspace')) return { body: { workspace: target, governance: [], limitations: [], currentConfigurationDigest: 'a'.repeat(64), launchApprovalMatchesCurrentConfiguration: false, appStore: null } };
    if (url.includes('/telemetry')) return { body: tel };
    return { status: 404, body: {} };
  }, createElement(CustomerSessionProvider, { session: session(), children: createElement(LaunchPage) }));
  try {
    await h.flush(); await h.click(`button-open-${ws.slug}`);
    await h.type('input-app-store-app-id', 'com.harbor.jacob-client'); await h.type('input-app-store-hosted-url', 'https://harbor.example/');
    await act(async () => { h.$('button-save-app-store-details').closest('form').dispatchEvent(new h.dom.window.Event('submit', { bubbles: true, cancelable: true })); });
    await h.flush();
    assert.deepEqual(saves, [ws.slug]);
    // While the save is pending, switching through the workspace list is locked.
    assert.ok(h.$(`button-open-${other.slug}`).disabled);
    // A navigation still switches workspaces; the pending save must not follow it.
    await act(async () => { h.dom.window.history.pushState(null, '', `/?workspace=${other.slug}`); h.dom.window.dispatchEvent(new h.dom.window.PopStateEvent('popstate')); });
    await h.flush();
    assert.match(h.$('status-workspace').textContent, /onboarding/);
    assert.equal(h.$('input-ws-name').value, 'Beta Ops');
    await act(async () => { releaseSave(); });
    await h.flush();
    assert.equal(h.$('input-ws-name').value, 'Beta Ops');
    assert.equal(h.$('status-launch-note'), null);
    assert.equal(h.$('input-app-store-app-id').value, '');
    assert.ok(!h.$(`button-open-${ws.slug}`).disabled);
    // A follow-up branding save still targets the workspace that is shown.
    await act(async () => { h.$('input-ws-name').closest('form').dispatchEvent(new h.dom.window.Event('submit', { bubbles: true, cancelable: true })); });
    await h.flush();
    assert.deepEqual(brandingPatches, [other.slug]);
  } finally { await act(async () => h.root.unmount()); }
});

test('a slow App Store save for one workspace never lands on another workspace', async () => {
  const other = { ...ws, slug: 'beta-ops', name: 'Beta Ops' };
  let releaseSave: () => void = () => {};
  const saves: string[] = [];
  const brandingPatches: string[] = [];
  const h = await harness((method, url, init) => {
    if (url.endsWith('/me')) return { body: { memberships: [{ slug: ws.slug, role: 'superuser', status: 'active' }, { slug: other.slug, role: 'superuser', status: 'active' }] } };
    const target = url.includes(`/${other.slug}/`) ? other : ws;
    if (method === 'PUT' && url.endsWith('/app-store-details')) {
      saves.push(target.slug);
      const appStore = JSON.parse(String(init?.body));
      return new Promise<Routed>(resolve => { releaseSave = () => resolve({ body: { appStore, workspace: { ...target, status: 'onboarding' }, receipt: { id: 1, action: 'workspace_app_store_saved', createdAt: '2025-01-01T00:00:00Z' }, currentConfigurationDigest: 'c'.repeat(64) } }); });
    }
    if (method === 'PATCH' && url.endsWith('/workspace')) { brandingPatches.push(target.slug); return { body: { workspace: target } }; }
    if (url.endsWith('/workspace')) return { body: { workspace: target, governance: [], limitations: [], currentConfigurationDigest: 'a'.repeat(64), launchApprovalMatchesCurrentConfiguration: false, appStore: null } };
    if (url.includes('/telemetry')) return { body: tel };
    return { status: 404, body: {} };
  }, createElement(CustomerSessionProvider, { session: session(), children: createElement(LaunchPage) }));
  try {
    await h.flush(); await h.click(`button-open-${ws.slug}`);
    await h.type('input-app-store-app-id', 'com.harbor.jacob-client'); await h.type('input-app-store-hosted-url', 'https://harbor.example/');
    await act(async () => { h.$('button-save-app-store-details').closest('form').dispatchEvent(new h.dom.window.Event('submit', { bubbles: true, cancelable: true })); });
    await h.flush();
    assert.deepEqual(saves, [ws.slug]);
    // While the save is pending, switching through the workspace list is locked.
    assert.ok(h.$(`button-open-${other.slug}`).disabled);
    // A navigation still switches workspaces; the pending save must not follow it.
    await act(async () => { h.dom.window.history.pushState(null, '', `/?workspace=${other.slug}`); h.dom.window.dispatchEvent(new h.dom.window.PopStateEvent('popstate')); });
    await h.flush();
    assert.match(h.$('status-workspace').textContent, /onboarding/);
    assert.equal(h.$('input-ws-name').value, 'Beta Ops');
    await act(async () => { releaseSave(); });
    await h.flush();
    assert.equal(h.$('input-ws-name').value, 'Beta Ops');
    assert.equal(h.$('status-launch-note'), null);
    assert.equal(h.$('input-app-store-app-id').value, '');
    assert.ok(!h.$(`button-open-${ws.slug}`).disabled);
    // A follow-up branding save still targets the workspace that is shown.
    await act(async () => { h.$('input-ws-name').closest('form').dispatchEvent(new h.dom.window.Event('submit', { bubbles: true, cancelable: true })); });
    await h.flush();
    assert.deepEqual(brandingPatches, [other.slug]);
  } finally { await act(async () => h.root.unmount()); }
});

test('viewers cannot export an App Store brand file', async () => {
  const h = await harness((_m, url) => {
    if (url.endsWith('/me')) return { body: { memberships: [{ slug: ws.slug, role: 'viewer', status: 'active' }] } };
    if (url.endsWith('/workspace')) return { body: { workspace: { ...ws, role: 'viewer', status: 'active' }, governance: [], limitations: [], currentConfigurationDigest: 'a'.repeat(64), launchApprovalMatchesCurrentConfiguration: true } };
    if (url.includes('/telemetry')) return { body: tel };
    return { status: 404, body: {} };
  }, createElement(CustomerSessionProvider, { session: session(), children: createElement(LaunchPage) }));
  try {
    await h.flush(); await h.click(`button-open-${ws.slug}`);
    assert.match(h.$('text-app-store-brand-blocked').textContent, /Only a workspace superuser can/);
    assert.ok(h.$('button-export-app-store-brand').disabled);
    assert.ok(h.$('fieldset-app-store-details').disabled);
  } finally { await act(async () => h.root.unmount()); }
});
