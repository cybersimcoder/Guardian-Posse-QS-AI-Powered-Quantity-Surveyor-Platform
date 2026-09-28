import assert from 'node:assert/strict';
import { File } from 'node:buffer';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createCustomerApi, CustomerApiError, validateLogo } from '../src/lib/customer-api.ts';

let identity = 'clerk-a';
let clerkToken = 'clerk-jwt-a';
const api = createCustomerApi({ userId: 'clerk-a', currentUserId: () => identity, getToken: async () => clerkToken });
const originalFetch = globalThis.fetch;

test('membership directory and member profile use Clerk bearer identity and cookies, without client-selected tenant', async () => {
  const seen = [];
  globalThis.fetch = async (url, init) => {
    seen.push({ url, init });
    return new Response(JSON.stringify(url.endsWith('/me') && url.includes('/tenant-a/')
      ? { email: 'a@example.com', role: 'member', status: 'active', lastSeen: null, passwordGuidance: { provider: 'platform', changePassword: 'Request a sign-in link.' } }
      : { memberships: [{ slug: 'tenant-a', role: 'member', status: 'active' }], canProvision: false }), { status: 200 });
  };
  try {
    const directory = await api.me();
    assert.equal(directory.memberships[0].slug, 'tenant-a');
    assert.equal((await api.profile('tenant-a')).role, 'member');
    assert.match(seen[0].url, /\/api\/white-label-customers\/me$/);
    assert.equal(seen[0].init.credentials, 'include');
    assert.equal(seen[0].init.headers.get('Authorization'), 'Bearer clerk-jwt-a');
  } finally { globalThis.fetch = originalFetch; }
});

test('an in-flight response cannot cross an account switch', async () => {
  let release;
  globalThis.fetch = () => new Promise(resolve => { release = resolve; });
  try {
    const pending = api.keys('tenant-a');
    await Promise.resolve();
    identity = 'clerk-b';
    release(new Response(JSON.stringify({ keys: [{ id: 13 }] }), { status: 200 }));
    await assert.rejects(pending, CustomerApiError);
  } finally { identity = 'clerk-a'; globalThis.fetch = originalFetch; }
});

test('missing or changed Clerk session blocks requests before fetch and does not fall back to gp_token', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('must not reach fetch'); };
  try {
    const absent = createCustomerApi({ userId: null, getToken: async () => null, currentUserId: () => null });
    await assert.rejects(absent.me(), CustomerApiError);
    clerkToken = '';
    await assert.rejects(api.me(), CustomerApiError);
    assert.equal(calls, 0);
  } finally { clerkToken = 'clerk-jwt-a'; globalThis.fetch = originalFetch; }
});

test('logo validates format/size and uploads multipart logo with no JSON content type', async () => {
  assert.match(validateLogo(new File(['x'], 'logo.svg', { type: 'image/svg+xml' })), /PNG/);
  assert.match(validateLogo(new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'huge.png', { type: 'image/png' })), /2 MiB/);
  const file = new File(['abc'], 'brand.png', { type: 'image/png' });
  globalThis.fetch = async (url, init) => {
    assert.match(url, /\/tenant-a\/logo$/);
    assert.equal(init.method, 'PUT');
    assert.equal(init.body.get('logo'), file);
    assert.equal(init.headers.has('Content-Type'), false);
    return new Response(JSON.stringify({ uploaded: true }), { status: 200 });
  };
  try { assert.equal((await api.uploadLogo('tenant-a', file)).uploaded, true); }
  finally { globalThis.fetch = originalFetch; }
});

test('credential is memory-only and UI clears on identity, workspace, tab and focus changes', () => {
  const ui = readFileSync(new URL('../src/pages/customer-access.tsx', import.meta.url), 'utf8');
  assert.match(ui, /<CustomerAccessSession key=\{session\.userId/);
  assert.match(ui, /const onFocus = \(\) => \{[\s\S]*?setSecret\(''\);[\s\S]*?void refreshDirectory\(\)/);
  assert.match(ui, /setSecret\(''\); setCopied\(false\); setProfile\(null\)/);
  assert.match(ui, /setTab\(value\); setSecret\(''\)/);
  assert.doesNotMatch(ui, /(?:localStorage|sessionStorage)\.setItem\(/);
  const client = readFileSync(new URL('../src/lib/customer-api.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(client, /gp_token|localStorage|sessionStorage/);
  assert.match(client, /useAuth/);
  assert.match(ui, /x-white-label-key/);
  assert.match(ui, /GET \/white-label\/connect\/status/);
});