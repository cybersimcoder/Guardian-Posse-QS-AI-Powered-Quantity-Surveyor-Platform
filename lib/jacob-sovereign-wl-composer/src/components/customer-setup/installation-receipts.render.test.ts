import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, createElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { JSDOM } from '../../../../api-server/node_modules/jsdom/lib/api.js';
import InstallationReceipts from './installation-receipts';
import { CustomerSessionProvider, type CustomerSession } from '../../lib/customer-api';

test('a feed authorization denial removes cached receipts from the rendered customer view', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });
  const previousFetch = globalThis.fetch;
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const previousHTMLElement = globalThis.HTMLElement;
  const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const previousActEnvironment = globalThis.IS_REACT_ACT_ENVIRONMENT;
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: dom.window.navigator,
  });
  const { createRoot } = await import('react-dom/client');
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  let denyFeed = false;
  globalThis.fetch = async (input) => {
    const path = String(input);
    if (path.endsWith('/white-label-customers/me')) {
      return new Response(JSON.stringify({
        memberships: [{ slug: 'tenant-rendered', name: 'Rendered tenant', role: 'member', status: 'active' }],
        canProvision: false,
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (path.endsWith('/white-label-workspaces/tenant-rendered/installation-receipts')) {
      if (denyFeed) {
        return new Response(JSON.stringify({ error: 'workspace_access_required' }), {
          status: 403,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({
        format: 'gp.white-label-installation-receipt-feed/v1',
        workspace: { slug: 'tenant-rendered', name: 'Rendered tenant' },
        generatedAt: new Date().toISOString(),
        freshnessSeconds: 1,
        feedStatus: 'available',
        mappingRequirement: null,
        targets: [],
        receipts: [{
          receiptId: 'cached-secret-receipt-0001',
          target: { mappingId: 'map-1', nodeId: 'pi-public-1', role: 'field', platform: 'linux', architecture: 'aarch64', productId: 'sovereign-pi' },
          sequence: 1,
          issuedAt: new Date().toISOString(),
          installedAt: new Date().toISOString(),
          receivedAt: new Date().toISOString(),
          receiptHash: 'a'.repeat(64),
          signature: { status: 'verified', keyId: 'public-key-1', currentKeyStatus: 'active' },
          freshness: { status: 'fresh', ageSeconds: 1 },
          status: 'unqualified',
          sourceReferences: ['urn:customer:receipt:cached-secret-receipt-0001'],
          installedArtifactDigests: ['b'.repeat(64)],
          claimedResult: 'signed metadata only',
          releaseQualification: { status: 'BLOCKED', reasons: ['Native release qualification remains blocked.'] },
          nativeReadiness: { status: 'NOT_RELEASE_READY', reason: 'A receipt does not establish readiness.' },
        }],
        limitations: ['Signed metadata is not hardware attestation.'],
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    throw new Error(`Unexpected test request: ${path}`);
  };

  const session: CustomerSession = {
    isLoaded: true,
    isSignedIn: true,
    needsVerification: false,
    userId: 'rendered-user',
    getToken: async () => 'test-token',
    currentUserId: () => 'rendered-user',
    openSignIn: () => {},
    openUserProfile: () => {},
    signOut: async () => {},
  };
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => {
      root.render(createElement(QueryClientProvider, { client: queryClient },
        createElement(CustomerSessionProvider, { session },
          createElement(InstallationReceipts),
        ),
      ));
    });
    for (let attempt = 0; attempt < 50 && !host.textContent?.includes('cached-secret-receipt-0001'); attempt++) {
      await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    }
    assert.match(host.textContent ?? '', /cached-secret-receipt-0001/);
    assert.match(host.textContent ?? '', /not a dedicated collector-agent enrollment or receipt/i);
    assert.ok(queryClient.getQueryData(['installation-receipts', 'rendered-user', 'tenant-rendered']));

    denyFeed = true;
    await act(async () => {
      await queryClient.invalidateQueries({
        queryKey: ['installation-receipts', 'rendered-user', 'tenant-rendered'],
        exact: true,
      });
    });
    for (let attempt = 0; attempt < 50 && !host.textContent?.includes('Workspace access denied.'); attempt++) {
      await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    }
    assert.match(host.textContent ?? '', /Workspace access denied/);
    assert.doesNotMatch(host.textContent ?? '', /cached-secret-receipt-0001/);
    assert.equal(queryClient.getQueryData(['installation-receipts', 'rendered-user', 'tenant-rendered']), undefined);
  } finally {
    await act(async () => root.unmount());
    queryClient.clear();
    globalThis.fetch = previousFetch;
    Object.assign(globalThis, {
      window: previousWindow,
      document: previousDocument,
      HTMLElement: previousHTMLElement,
      IS_REACT_ACT_ENVIRONMENT: previousActEnvironment,
    });
    if (previousNavigator) Object.defineProperty(globalThis, 'navigator', previousNavigator);
    else delete (globalThis as { navigator?: Navigator }).navigator;
    dom.window.close();
  }
});

test('an options authorization denial removes cached superuser choices and blocks mapping and import', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });
  const previousFetch = globalThis.fetch;
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const previousHTMLElement = globalThis.HTMLElement;
  const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const previousActEnvironment = globalThis.IS_REACT_ACT_ENVIRONMENT;
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: dom.window.navigator });
  const { createRoot } = await import('react-dom/client');
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  let denyOptions = false;
  let directoryRequests = 0;
  globalThis.fetch = async (input) => {
    const path = String(input);
    if (path.endsWith('/white-label-customers/me')) {
      directoryRequests++;
      return new Response(JSON.stringify({
        memberships: [{ slug: 'tenant-superuser', name: 'Superuser tenant', role: 'superuser', status: 'active' }],
        canProvision: false,
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (path.endsWith('/white-label-workspaces/tenant-superuser/installation-receipts')) {
      return new Response(JSON.stringify({
        format: 'gp.white-label-installation-receipt-feed/v1',
        workspace: { slug: 'tenant-superuser', name: 'Superuser tenant' },
        generatedAt: new Date().toISOString(),
        freshnessSeconds: 1,
        feedStatus: 'mapping-required',
        mappingRequirement: 'A server mapping is required.',
        targets: [],
        receipts: [],
        limitations: ['Metadata receipts do not prove physical installation.'],
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (path.endsWith('/white-label-workspaces/tenant-superuser/installation-target-options')) {
      if (denyOptions) {
        return new Response(JSON.stringify({ error: 'workspace_access_required' }), {
          status: 403,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({
        workspace: { slug: 'tenant-superuser', name: 'Superuser tenant' },
        targets: [{ nodeId: 'pi-public-superuser', keyId: 'public-key-superuser', role: 'field', productId: 'sovereign-pi' }],
        releases: [{
          releaseId: 'cached-release-secret-01',
          componentId: 'spiderclaw',
          componentVersion: '1.0.0',
          bindingStatus: 'current',
          qualificationStatus: 'BLOCKED',
          qualificationReasons: ['Native target signing remains blocked.'],
          mappingEligible: true,
        }],
        choices: [{
          cataloguePackageId: 'nucleus-sdk',
          releaseId: 'cached-release-secret-01',
          componentId: 'spiderclaw',
          componentVersion: '1.0.0',
          platform: 'macos',
          architecture: 'aarch64',
          catalogueTargetSupport: 'supported',
          qualificationStatus: 'BLOCKED',
          qualificationReasons: ['Native target signing remains blocked.'],
        }],
        choicesTruncated: false,
        releasesTruncated: false,
        source: 'server-derived target and release records',
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    throw new Error(`Unexpected test request: ${path}`);
  };

  const session: CustomerSession = {
    isLoaded: true,
    isSignedIn: true,
    needsVerification: false,
    userId: 'superuser-rendered',
    getToken: async () => 'test-token',
    currentUserId: () => 'superuser-rendered',
    openSignIn: () => {},
    openUserProfile: () => {},
    signOut: async () => {},
  };
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const optionsKey = ['installation-receipt-target-options', 'superuser-rendered', 'tenant-superuser'];
  const feedKey = ['installation-receipts', 'superuser-rendered', 'tenant-superuser'];
  try {
    await act(async () => {
      root.render(createElement(QueryClientProvider, { client: queryClient },
        createElement(CustomerSessionProvider, { session }, createElement(InstallationReceipts)),
      ));
    });
    for (let attempt = 0; attempt < 50 && !host.textContent?.includes('cached-release-secret-01'); attempt++) {
      await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    }
    assert.match(host.textContent ?? '', /cached-release-secret-01/);
    assert.ok(queryClient.getQueryData(optionsKey));
    assert.ok(queryClient.getQueryData(feedKey));
    const importInput = host.querySelector<HTMLInputElement>('[data-testid="signed-receipt-import"] input[type="file"]');
    assert.equal(importInput?.disabled, false);

    denyOptions = true;
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: optionsKey, exact: true });
    });
    for (let attempt = 0; attempt < 50
      && (!host.textContent?.includes('Workspace receipt authorization needs revalidation.') || directoryRequests < 2); attempt++) {
      await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    }
    assert.match(host.textContent ?? '', /Workspace receipt authorization needs revalidation/);
    assert.doesNotMatch(host.textContent ?? '', /cached-release-secret-01|pi-public-superuser/);
    assert.equal(host.querySelector('[data-testid="installation-target-mapping"]'), null);
    const deniedImportInput = host.querySelector<HTMLInputElement>('[data-testid="signed-receipt-import"] input[type="file"]');
    assert.ok(!deniedImportInput || deniedImportInput.disabled);
    assert.equal(queryClient.getQueryData(optionsKey), undefined);
    assert.equal(queryClient.getQueryData(feedKey), undefined);
    assert.ok(directoryRequests >= 2, 'workspace membership authority should be revalidated after denial');
  } finally {
    await act(async () => root.unmount());
    queryClient.clear();
    globalThis.fetch = previousFetch;
    Object.assign(globalThis, {
      window: previousWindow,
      document: previousDocument,
      HTMLElement: previousHTMLElement,
      IS_REACT_ACT_ENVIRONMENT: previousActEnvironment,
    });
    if (previousNavigator) Object.defineProperty(globalThis, 'navigator', previousNavigator);
    else delete (globalThis as { navigator?: Navigator }).navigator;
    dom.window.close();
  }
});