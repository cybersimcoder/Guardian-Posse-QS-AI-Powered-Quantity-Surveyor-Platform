import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLLECTOR_TAG, enrollmentKeyRequest, requireCollectorPolicy, requireCollectorPreferences, runCommand, safeStatus } from './temporary-client.mjs';

const target = '100.64.1.2';
const policy = () => ({
  tagOwners: { [COLLECTOR_TAG]: ['autogroup:admin', 'autogroup:owner'] },
  grants: [
    { src: ['autogroup:member'], dst: ['*'], ip: ['*'] },
    { src: [COLLECTOR_TAG], dst: [target], ip: ['tcp:22'] },
  ],
});
test('accepts only the approved collector network boundary', () => {
  assert.doesNotThrow(() => requireCollectorPolicy(policy(), target));
  for (const mutate of [
    p => p.grants[0].src = ['*'],
    p => p.grants[1].ip = ['*'],
    p => p.grants[1].dst = ['*'],
    p => p.grants.push({ src: ['*'], dst: ['*'], ip: ['*'] }),
    p => p.acls = [{ action: 'accept', src: ['*'], dst: ['*:*'] }],
    p => p.tagOwners[COLLECTOR_TAG] = ['autogroup:member'],
  ]) {
    const p = policy(); mutate(p);
    assert.throws(() => requireCollectorPolicy(p, target));
  }
});
test('requests a one-hour single-use ephemeral key without bypassing device approval', () => {
  const key = enrollmentKeyRequest('gp-rtos-reader-test');
  assert.equal(key.expirySeconds, 3600);
  assert.match(key.description, /^[a-z0-9-]+$/);
  assert.deepEqual(key.capabilities.devices.create, {
    reusable: false, ephemeral: true, preauthorized: false, tags: [COLLECTOR_TAG],
  });
  assert.throws(() => enrollmentKeyRequest('unscoped-host'));
});
test('reports only necessary node metadata, not profiles or credentials', () => {
  const report = safeStatus({ BackendState: 'Running', Self: {
    ID: 'fixture-node', TailscaleIPs: [target], Tags: [COLLECTOR_TAG], UserID: 'private-user',
  }, AuthURL: 'private-url', PrivateKey: 'private-key', User: { email: 'private@example.test' } });
  assert.equal(report.nodeId, 'fixture-node');
  assert.doesNotMatch(JSON.stringify(report), /private/);
});

test('provides an actual reopenable stdin pipe without putting its value in arguments', async () => {
  const input = 'synthetic-pipe-fixture';
  const result = await runCommand(process.execPath, [
    '-e', 'console.log(require("node:fs").readFileSync("/dev/stdin","utf8").length)',
  ], input);
  assert.equal(result.code, 0);
  assert.equal(Number(result.out.trim()), input.length);
  assert.doesNotMatch(result.out, /synthetic/);
});

test('refuses route, DNS, SSH-server and incoming-connection authority', () => {
  const prefs = { CorpDNS: false, RouteAll: false, RunSSH: false, ShieldsUp: true, AdvertiseRoutes: [], ExitNodeID: '', ExitNodeIP: '' };
  assert.doesNotThrow(() => requireCollectorPreferences(prefs));
  for (const change of [
    { CorpDNS: true }, { RouteAll: true }, { RunSSH: true }, { ShieldsUp: false },
    { AdvertiseRoutes: ['0.0.0.0/0'] }, { ExitNodeID: 'some-node' }, { ExitNodeIP: '100.64.1.99' },
  ]) assert.throws(() => requireCollectorPreferences({ ...prefs, ...change }));
});
