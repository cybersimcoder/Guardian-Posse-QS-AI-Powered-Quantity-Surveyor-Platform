'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const cyber = require('../index.cjs');

function fixtureRunner(fixtures, calls = []) {
  return async (command, limits) => {
    calls.push({ command, limits });
    const fixture = fixtures[command.file] || {};
    return typeof fixture === 'function' ? fixture(command, limits) : fixture;
  };
}

test('catalog is shared, immutable, canonical, and fully checksummed', () => {
  const { CATALOG } = cyber;
  assert.equal(CATALOG.schemaVersion, 'gp-overwatch-catalog/v1');
  assert.equal(CATALOG.version, 1);
  assert.deepEqual(CATALOG.integrations, ['desktop', 'spiderclaw']);
  assert.match(CATALOG.checksum, /^[a-f0-9]{64}$/);
  assert.equal(CATALOG.checksumAlgorithm, 'sha256');
  assert.equal('signature' in CATALOG, false);
  assert.equal(Object.isFrozen(CATALOG), true);
  assert.equal(Object.isFrozen(CATALOG.skills), true);
  assert.equal(cyber.verifyCatalogIntegrity(), true);

  const readOnlyIds = CATALOG.skills.filter((skill) => skill.access === 'read_only').map((skill) => skill.id);
  assert.deepEqual(readOnlyIds, ['host.processes', 'host.listeners', 'host.security-posture']);
  for (const id of ['defense.stop-process', 'defense.isolate-host']) {
    const skill = CATALOG.skills.find((entry) => entry.id === id);
    assert.equal(skill.executionStatus, 'unavailable');
  }

  const tampered = {
    ...CATALOG,
    skills: CATALOG.skills.map((skill, index) => (
      index === 0 ? { ...skill, description: 'tampered' } : skill
    )),
  };
  assert.equal(cyber.verifyCatalogIntegrity(tampered), false);
  assert.notEqual(cyber.checksumCatalog(tampered), CATALOG.checksum);
});

test('unknown and defense skill IDs cannot reach an injected runner', async () => {
  let calls = 0;
  const runner = async () => {
    calls += 1;
    return { stdout: '', exitCode: 0 };
  };
  await assert.rejects(
    cyber.executeReadOnlySkill('host.processes; injected', { platform: 'darwin', runner }),
    /Unknown Cyber Overwatch skill ID/,
  );
  for (const id of ['defense.stop-process', 'defense.isolate-host']) {
    const result = await cyber.executeReadOnlySkill(id, { platform: 'darwin', runner });
    assert.equal(result.status, 'unavailable');
    assert.equal(result.executionStatus, 'unavailable');
  }
  assert.equal(calls, 0);
});

test('macOS process observation uses fixed argv and parses typed process records', async () => {
  const calls = [];
  const result = await cyber.executeReadOnlySkill('host.processes', {
    platform: 'darwin',
    timeoutMs: 999999,
    maxStdoutBytes: 9999999,
    runner: fixtureRunner({
      '/bin/ps': {
        stdout: '  PID  PPID UID COMM\n   42     1 501 /usr/bin/demo\n',
        exitCode: 0,
      },
    }, calls),
  });
  assert.equal(result.status, 'observed');
  assert.deepEqual(result.processes[0], {
    pid: 42,
    parentPid: 1,
    uid: 501,
    command: '/usr/bin/demo',
    platform: 'darwin',
  });
  assert.deepEqual(calls[0].command, { file: '/bin/ps', args: ['-axo', 'pid,ppid,uid,comm'] });
  assert.equal(calls[0].limits.timeoutMs <= 10000, true);
  assert.equal(calls[0].limits.timeoutMs, 10000);
  assert.equal(calls[0].limits.maxStdoutBytes, 256 * 1024);
});

test('macOS listener observation parses concrete, wildcard, and loopback binds', async () => {
  const result = await cyber.executeReadOnlySkill('host.listeners', {
    platform: 'darwin',
    runner: fixtureRunner({
      '/usr/sbin/lsof': {
        stdout: [
          'COMMAND  PID USER   FD   TYPE DEVICE SIZE/OFF NODE NAME',
          'nginx    90 root    6u  IPv4  10001      0t0  TCP *:443 (LISTEN)',
          'node    100 user   19u  IPv4  10002      0t0  TCP 127.0.0.1:8080 (LISTEN)',
          'agent   101 user   20u  IPv6  10003      0t0  TCP [::1]:9090 (LISTEN)',
        ].join('\n'),
        exitCode: 0,
      },
    }),
  });
  assert.equal(result.status, 'observed');
  assert.deepEqual(result.listeners.map(({ host, port }) => ({ host, port })), [
    { host: '*', port: 443 },
    { host: '127.0.0.1', port: 8080 },
    { host: '::1', port: 9090 },
  ]);
});

test('posture preserves permission denial and partial nonzero results as unknown', async () => {
  const calls = [];
  const result = await cyber.executeReadOnlySkill('host.security-posture', {
    platform: 'darwin',
    runner: fixtureRunner({
      '/usr/libexec/ApplicationFirewall/socketfilterfw': {
        stdout: '',
        stderr: 'Operation not permitted',
        exitCode: 1,
      },
      '/usr/bin/fdesetup': {
        stdout: 'FileVault is On.\n',
        exitCode: 0,
      },
    }, calls),
  });
  assert.equal(calls.length, 2);
  assert.equal(result.status, 'denied');
  assert.equal(result.components.firewall.value, 'unknown');
  assert.equal(result.components.diskEncryption.value, 'enabled');
  assert.equal(result.posture, 'unknown');

  const partial = await cyber.executeReadOnlySkill('host.security-posture', {
    platform: 'darwin',
    runner: fixtureRunner({
      '/usr/libexec/ApplicationFirewall/socketfilterfw': {
        stdout: 'Firewall is enabled.\n',
        exitCode: 0,
      },
      '/usr/bin/fdesetup': {
        stdout: 'FileVault status unavailable',
        stderr: 'could not read status',
        exitCode: 2,
      },
    }),
  });
  assert.equal(partial.status, 'partial');
  assert.equal(partial.components.firewall.value, 'enabled');
  assert.equal(partial.components.diskEncryption.value, 'unknown');
  assert.equal(partial.posture, 'unknown');
});

test('timed out command result remains unknown and Linux posture is explicitly unsupported', async () => {
  const timedOut = await cyber.executeReadOnlySkill('host.listeners', {
    platform: 'darwin',
    runner: async () => ({
      stdout: 'COMMAND PID USER FD TYPE DEVICE SIZE/OFF NODE NAME\n',
      exitCode: null,
      timedOut: true,
    }),
  });
  assert.equal(timedOut.status, 'unknown');
  assert.match(timedOut.reason, /timed out/);

  let calls = 0;
  const unsupported = await cyber.executeReadOnlySkill('host.security-posture', {
    platform: 'linux',
    runner: async () => {
      calls += 1;
      return { stdout: '', exitCode: 0 };
    },
  });
  assert.equal(unsupported.status, 'unsupported');
  assert.equal(calls, 0);
});

test('Linux listener command is fixed and an empty successful inventory is a valid observation', async () => {
  const calls = [];
  const result = await cyber.executeReadOnlySkill('host.listeners', {
    platform: 'linux',
    runner: fixtureRunner({
      '/usr/bin/ss': { stdout: 'State Recv-Q Send-Q Local Address:Port Peer Address:Port Process\n', exitCode: 0 },
    }, calls),
  });
  assert.deepEqual(calls[0].command, { file: '/usr/bin/ss', args: ['-ltnp'] });
  assert.equal(result.status, 'observed');
  assert.deepEqual(result.listeners, []);
});

test('listener planner detects wildcard/loopback overlap and distinct binds', () => {
  const observed = {
    status: 'observed',
    listeners: [
      { protocol: 'tcp', state: 'LISTEN', host: '0.0.0.0', port: 8443, pid: 10 },
      { protocol: 'tcp', state: 'LISTEN', host: '127.0.0.1', port: 9000, pid: 11 },
      { protocol: 'tcp', state: 'LISTEN', host: '127.0.0.2', port: 9100, pid: 12 },
    ],
  };
  const assessment = cyber.evaluateListenerConflicts(observed, [
    { id: 'api', role: 'api', host: '127.0.0.1', port: 8443, tls: true },
    { id: 'metrics', role: 'telemetry', host: '127.0.0.1', port: 9000 },
    { id: 'independent', role: 'admin', host: '127.0.0.1', port: 9100 },
  ]);
  assert.equal(assessment.status, 'conflicts');
  assert.equal(assessment.conflicts.length, 2);
  assert.equal(assessment.conflicts.every((conflict) => conflict.status === 'conflict'), true);
  assert.equal(assessment.conflicts[0].tlsDoesNotAvoidBindCollision, true);
  assert.equal(assessment.conflicts[0].services.some((service) => service.role === 'api'), true);
  assert.equal(assessment.hostSafety, 'not_assumed');
});

test('uncertain hostnames and cross-family wildcard binding are not treated as safe', () => {
  const assessment = cyber.evaluateListenerConflicts({
    status: 'observed',
    listeners: [
      { protocol: 'tcp', state: 'LISTEN', host: 'localhost', port: 8080 },
      { protocol: 'tcp', state: 'LISTEN', host: '::', port: 8081 },
    ],
  }, [
    { id: 'one', role: 'frontend', host: '127.0.0.1', port: 8080 },
    { id: 'two', role: 'backend', host: '127.0.0.1', port: 8081 },
  ]);
  assert.equal(assessment.status, 'uncertain');
  assert.deepEqual(assessment.conflicts.map((conflict) => conflict.status), ['uncertain', 'uncertain']);
  assert.throws(
    () => cyber.evaluateListenerConflicts([], [{ id: 'missing-role', host: '127.0.0.1', port: 8 }]),
    /role/,
  );
  assert.throws(
    () => cyber.evaluateListenerConflicts([], [{ id: 'missing-host', role: 'api', port: 8 }]),
    /host/,
  );
});

test('readiness is always NOT_READY and differentiates checksum parity from trust evidence', () => {
  const allCallerBooleans = cyber.getResponseReadiness({
    ready: true,
    signatureValid: true,
    hostAccepted: true,
    evidence: {
      parityChecksum: { status: 'verified', evidenceId: 'catalog-hash' },
      signedNodeIdentity: true,
      freshness: { status: 'verified', evidenceId: 'freshness-proof' },
      policy: { status: 'verified', evidenceId: 'policy-proof' },
      coordination: { status: 'verified', evidenceId: 'coordination-proof' },
      hostAcceptance: true,
    },
  });
  assert.equal(allCallerBooleans.status, 'NOT_READY');
  assert.equal(allCallerBooleans.ready, false);
  assert.equal(allCallerBooleans.dimensions.parityChecksum.status, 'verified');
  assert.equal(allCallerBooleans.dimensions.signedNodeIdentity.status, 'untrusted_assertion');
  assert.equal(allCallerBooleans.dimensions.hostAcceptance.status, 'untrusted_assertion');
  assert.equal(allCallerBooleans.dimensions.containment.status, 'unsupported');
  assert.ok(allCallerBooleans.reasons.includes('containment:unsupported'));

  const verifiedContext = Object.fromEntries([
    'parityChecksum',
    'signedNodeIdentity',
    'freshness',
    'policy',
    'coordination',
    'hostAcceptance',
  ].map((key) => [key, { status: 'verified', evidenceId: `${key}-record` }]));
  const stillNotReady = cyber.getResponseReadiness({ evidence: verifiedContext });
  assert.equal(stillNotReady.status, 'NOT_READY');
  assert.ok(stillNotReady.reasons.includes('containment:unsupported'));
});