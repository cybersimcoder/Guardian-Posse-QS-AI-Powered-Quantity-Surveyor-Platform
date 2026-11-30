import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, createElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { JSDOM } from '../../../../api-server/node_modules/jsdom/lib/api.js';
import WorkspacePackage from './workspace-package';
import { useManifest } from './use-setup-data';
import { CustomerSessionProvider, type CustomerSession } from '../../lib/customer-api';

test('workspace package saves approved roles, never requests a preview tenant, and hides denied cached data', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });
  const previous = {
    fetch: globalThis.fetch, window: globalThis.window, document: globalThis.document,
    HTMLElement: globalThis.HTMLElement, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT,
  };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
  const { createRoot } = await import('react-dom/client');
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const paths: string[] = [];
  let deny = false;
  let saved: any = null;
  const snapshot = () => ({
    workspace: { slug: 'owned', name: 'Owned workspace', role: 'superuser' },
    manifest: { manifestVersion: 'test', components: [{ id: 'spiderclaw', name: 'Private component marker', deliveryMode: 'native-service' }] },
    manifestDigest: 'a'.repeat(64), generatedAt: new Date().toISOString(),
    spiderclaw: { required: true, desiredState: saved ? 'enabled' : 'not_configured', roleIds: saved?.roleIds ?? [], skillPackIds: saved?.skillPackIds ?? [], configuredAt: saved ? new Date().toISOString() : null, runtimeState: 'not_observed' },
    roleCatalog: [{ id: 'evidence-collector', name: 'Evidence collector', description: 'Approved metadata only' }],
    skillCatalog: [{ id: 'existing-pack', name: 'Existing pack', description: 'Reference knowledge' }],
    limitations: ['No remote installation or execution.'],
  });
  globalThis.fetch = async (input, init) => {
    const path = String(input); paths.push(path);
    if (path.endsWith('/white-label-customers/me')) return Response.json({
      memberships: [{ slug: 'owned', name: 'Owned workspace', role: 'superuser', status: 'active' }], canProvision: false,
    });
    if (path.endsWith('/owned/spiderclaw-settings')) {
      saved = JSON.parse(String(init?.body)); return Response.json(snapshot());
    }
    if (path.endsWith('/owned/package-manifest')) return deny
      ? Response.json({ error: 'workspace_membership_required' }, { status: 403 }) : Response.json(snapshot());
    throw new Error(`Unexpected request: ${path}`);
  };
  const session: CustomerSession = {
    isLoaded: true, isSignedIn: true, userId: 'package-test-owner',
    getToken: async () => 'test-session-only', currentUserId: () => 'package-test-owner',
    openSignIn: () => {}, openUserProfile: () => {}, signOut: async () => {}, needsVerification: false,
  };
  function Harness() { return createElement(WorkspacePackage, { model: useManifest('untrusted-preview-slug') }); }
  const host = document.createElement('div'); document.body.append(host);
  const root = createRoot(host);
  async function settle() { for (let i = 0; i < 5; i++) await act(async () => new Promise(resolve => setTimeout(resolve, 0))); }
  try {
    await act(async () => root.render(createElement(QueryClientProvider, { client },
      createElement(CustomerSessionProvider, { session }, createElement(Harness)))));
    await settle();
    assert.match(host.textContent ?? '', /Private component marker/);
    assert.equal(paths.some(path => path.includes('untrusted-preview-slug')), false);
    assert.match(host.textContent ?? '', /NOT OBSERVED/);
    assert.doesNotMatch(host.textContent ?? '', /Suspend workspace desired state/);
    const checkboxes = host.querySelectorAll<HTMLInputElement>('input[type=checkbox]');
    await act(async () => { checkboxes[0].click(); checkboxes[1].click(); });
    await act(async () => host.querySelectorAll<HTMLInputElement>('input[type=checkbox]')[2].click());
    const saveButton = [...host.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.includes('Save required'));
    assert.ok(saveButton); assert.equal(saveButton.disabled, false);
    await act(async () => saveButton.click()); await settle();
    assert.deepEqual(saved.roleIds, ['evidence-collector']);
    assert.deepEqual(saved.skillPackIds, ['existing-pack']);
    assert.equal(saved.enabled, true); assert.equal(saved.confirm, true);
    assert.match(host.textContent ?? '', /awaiting target handoff/);
    deny = true;
    await act(async () => { await client.refetchQueries({ queryKey: ['workspace-package-manifest'] }); });
    await settle();
    assert.doesNotMatch(host.textContent ?? '', /Private component marker/);
    assert.equal(host.querySelector('input[type=checkbox]'), null);
  } finally {
    await act(async () => root.unmount()); client.clear(); Object.assign(globalThis, previous); dom.window.close();
  }
});
