import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { agentRequest, prepareAgentKey, denyAllKeyLine } from './prepare-ssh.mjs';

test('draft key is pinned to a tailnet address and denies all commands', () => {
  const key = 'ssh-ed25519 Zml4dHVyZQ== gp-rtos-receipt-reader';
  assert.match(denyAllKeyLine(key, '100.64.1.2'), /^restrict,from="100\.64\.1\.2",command="\/usr\/bin\/false"/);
  assert.throws(() => denyAllKeyLine(`${key}\ncommand="sh"`, '100.64.1.2'));
  assert.throws(() => denyAllKeyLine(key, '192.168.1.2'));
  assert.throws(() => denyAllKeyLine(key, '100.200.1.2'));
});

test('real native agent signs without any private-key file', async t => {
  // Start a dedicated foreground agent outside this test runner. Nested native
  // OpenSSH process startup is not supported by this workspace's process layer.
  const socket = path.resolve('generated-artifacts/rtos-collector/ssh-agent.sock');
  if (!(await fs.lstat(socket).then(s => s.isSocket(), () => false))) {
    t.skip('A dedicated external foreground-agent fixture is required'); return;
  }
  const identities = await agentRequest(socket, Buffer.from([11]));
  if (identities[0] !== 12 || identities.length !== 5 || identities.readUInt32BE(1) !== 0) {
    t.skip('Never modify an agent that already contains a real identity'); return;
  }
  const root = await fs.mkdtemp('/dev/shm/gp-agent-test-');
  let publicBlob;
  try {
    const output = `${root}/public`;
    const prepared = await prepareAgentKey({ agentSocket: socket, outputDirectory: output, sourceIp: '100.64.1.2' });
    publicBlob = Buffer.from((await fs.readFile(prepared.publicFile, 'utf8')).trim().split(' ')[1], 'base64');
    assert.equal(prepared.agentSignatureTestPassed, true);
    assert.equal(prepared.macChanged, false);
    assert.equal(prepared.sshLoginStarted, false);
    assert.equal(prepared.privateKeyStorage, 'process_and_native_agent_memory_only');
    assert.match(prepared.fingerprint, /^SHA256:/);
    assert.deepEqual((await fs.readdir(output)).sort(), ['authorized-key.deny-all', 'collector_ed25519.pub']);
    assert.doesNotMatch(JSON.stringify(prepared), /PRIVATE KEY/);
    await assert.rejects(prepareAgentKey({ agentSocket: socket, outputDirectory: output, sourceIp: '100.64.1.2' }),
      /dedicated_agent_must_be_empty/);
  } finally {
    if (publicBlob) {
      const size = Buffer.alloc(4); size.writeUInt32BE(publicBlob.length);
      const removed = await agentRequest(socket, Buffer.concat([Buffer.from([18]), size, publicBlob]));
      assert.equal(removed[0], 6);
    }
    await fs.rm(root, { recursive: true, force: true });
  }
});
