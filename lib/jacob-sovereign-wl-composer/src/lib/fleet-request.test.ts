import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFleetRequest } from './fleet-request';

test('native local reads use the supported verified token without mixing a Clerk cookie', async () => {
  const original = globalThis.fetch;
  const calls: RequestInit[] = [];
  let verifications = 0;
  globalThis.fetch = (async (url, init) => {
    assert.equal(url, '/api/telemetry/hub-local/signed-fleet/mine');
    calls.push(init!);
    return new Response(JSON.stringify({ nodes: [] }));
  }) as typeof fetch;
  try {
    const read = createFleetRequest({ local: true, isCurrent: () => true,
      localToken: async () => { verifications++; return 'verified-native-token'; } });
    await read('/telemetry/hub-local/signed-fleet/mine');
    assert.equal(verifications, 1);
    assert.equal(calls[0].credentials, 'omit');
    assert.equal(new Headers(calls[0].headers).get('Authorization'), 'Bearer verified-native-token');
  } finally { globalThis.fetch = original; }
});

test('cookie-only web reads never request or forward local or Clerk bearer tokens', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async (_url, init) => {
    assert.equal(init?.credentials, 'include');
    assert.equal(new Headers(init?.headers).get('Authorization'), null);
    return new Response('{}');
  }) as typeof fetch;
  try {
    await createFleetRequest({ local: false, isCurrent: () => true,
      localToken: async () => { throw Error('Must not request a local token'); },
    })('/telemetry/signed-fleet/mine', { headers: { Authorization: 'unrelated-stored-token' } });
  } finally { globalThis.fetch = original; }
});

test('local verification finishing after an account switch cannot send a request', async () => {
  const original = globalThis.fetch;
  let sent = false;
  let current = true;
  globalThis.fetch = (async () => { sent = true; return new Response('{}'); }) as typeof fetch;
  try {
    const read = createFleetRequest({ local: true, isCurrent: () => current,
      localToken: async () => { current = false; return 'old-token'; } });
    await assert.rejects(read('/telemetry/hub-local/signed-fleet/mine'), /Session changed/);
    assert.equal(sent, false);
  } finally { globalThis.fetch = original; }
});
