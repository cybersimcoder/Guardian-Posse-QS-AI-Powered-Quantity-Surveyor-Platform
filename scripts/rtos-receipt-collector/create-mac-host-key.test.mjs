import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
const exec = promisify(execFile);
const original = await fs.readFile(new URL('./create-mac-host-key.sh', import.meta.url), 'utf8');
const nativeDump = await fs.readFile(new URL('./fixtures/sshd-10.5-macos-host-identity.txt', import.meta.url), 'utf8');

async function fixture({ custom = false, agent = 'none', existing = false, failPublic = false, badConfig = false, emptyKeys = false, mixedCase = false, recordedDump = null } = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'gp-hostkey-fixture-'));
  const target = `${root}/ssh_host_ed25519_key`;
  const writeTool = async (name, body) => {
    const file = `${root}/${name}`;
    await fs.writeFile(file, `#!/bin/bash\nset -eu\n${body}\n`, { mode: 0o700 });
    return file;
  };
  try {
    const uname = await writeTool('uname', 'printf "Darwin\\n"');
    const sshd = await writeTool('sshd', badConfig ? 'exit 1' : recordedDump !== null ?
      `cat <<'GP_FIXTURE_DUMP'\n${recordedDump.replaceAll('/etc/ssh', root)}\nGP_FIXTURE_DUMP` : emptyKeys ? `printf 'hostkeyagent none\\n'` :
      `printf '%s\\n' '${mixedCase ? '  HostKey' : 'hostkey'} ${custom ? '/opt/custom/server_identity' : target}' '${mixedCase ? 'HostKeyAgent' : 'hostkeyagent'} ${agent}'`);
    const keygen = await writeTool('keygen', `
if [[ "$1" == -q ]]; then
  while [[ "$1" != -f ]]; do shift; done
  printf 'synthetic-private-fixture' > "$2"
  printf 'synthetic-public-fixture' > "$2.pub"
else
  printf '256 SHA256:syntheticFixturePublicFingerprint (ED25519)\\n'
fi`);
    const ln = await writeTool('ln', `
if [[ "$1" == -h ]]; then shift; fi
${failPublic ? 'if [[ "$2" == *.pub ]]; then exit 1; fi' : ':'}
exec /bin/ln -n "$@"`);
    assert.ok(original.includes('"$EUID" != 0'));
    const source = original.replaceAll('/etc/ssh', root)
      .replaceAll('/usr/bin/uname', uname).replaceAll('/usr/sbin/sshd', sshd)
      .replaceAll('/usr/bin/ssh-keygen', keygen).replaceAll('/bin/ln', ln)
      .replace('"$EUID" != 0', '"0" != 0');
    const script = `${root}/run.sh`;
    await fs.writeFile(script, source);
    if (existing) await fs.writeFile(target, 'preserve-existing-fixture');
    const result = await exec('/bin/bash', [script]).then(r => ({ ...r, code: 0 }), e => ({ code: e.code, stdout: e.stdout, stderr: e.stderr }));
    return {
      ...result,
      privateText: await fs.readFile(target, 'utf8').catch(() => null),
      publicText: await fs.readFile(`${target}.pub`, 'utf8').catch(() => null),
      privateMode: await fs.stat(target).then(s => s.mode & 0o777, () => null),
      publicMode: await fs.stat(`${target}.pub`).then(s => s.mode & 0o777, () => null),
      hostKeyFiles: (await fs.readdir(root)).filter(n => n.startsWith('ssh_host_')).sort(),
      stages: (await fs.readdir(root)).filter(n => n.startsWith('.gp-ed25519.')),
    };
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}

test('publishes only a new fixture pair with correct permissions and clears staging', async () => {
  const r = await fixture();
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.privateText, 'synthetic-private-fixture');
  assert.equal(r.publicText, 'synthetic-public-fixture');
  assert.equal(r.privateMode, 0o600);
  assert.equal(r.publicMode, 0o644);
  assert.deepEqual(r.stages, []);
  assert.match(r.stdout, /Public fingerprint/);
});
test('custom host-key paths or key agents stop before writes', async () => {
  for (const options of [{ custom: true }, { agent: '/custom/agent.sock' }]) {
    const r = await fixture(options);
    assert.notEqual(r.code, 0);
    assert.equal(r.privateText, null);
    assert.equal(r.publicText, null);
  }
});
test('existing key is never overwritten', async () => {
  const r = await fixture({ existing: true });
  assert.notEqual(r.code, 0);
  assert.equal(r.privateText, 'preserve-existing-fixture');
  assert.equal(r.publicText, null);
});
test('failure publishing the public key rolls back only the newly created private link', async () => {
  const r = await fixture({ failPublic: true });
  assert.notEqual(r.code, 0);
  assert.equal(r.privateText, null);
  assert.equal(r.publicText, null);
  assert.deepEqual(r.stages, []);
});
test('uninspectable server configuration does not create keys', async () => {
  const r = await fixture({ badConfig: true });
  assert.notEqual(r.code, 0);
  assert.equal(r.privateText, null);
});
test('empty extracted host-key list is unknown rather than a custom path', async () => {
  const r = await fixture({ emptyKeys: true });
  assert.notEqual(r.code, 0);
  assert.match(r.stderr, /configuration is UNKNOWN, not custom/);
  assert.equal(r.privateText, null);
  assert.equal(r.publicText, null);
  assert.deepEqual(r.stages, []);
});
test('recognizes case-insensitive option names and leading whitespace', async () => {
  const r = await fixture({ mixedCase: true });
  assert.equal(r.code, 0, r.stderr);
});
test('accepts the reported macOS OpenSSH 10.5 rows but creates only Ed25519', async () => {
  const r = await fixture({ recordedDump: nativeDump });
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.privateText, 'synthetic-private-fixture');
  assert.equal(r.publicText, 'synthetic-public-fixture');
  assert.deepEqual(r.hostKeyFiles, ['ssh_host_ed25519_key', 'ssh_host_ed25519_key.pub']);
  assert.deepEqual(r.stages, []);
});
test('a lookalike of the additional standard host-key path remains rejected', async () => {
  const r = await fixture({ recordedDump: nativeDump.replace('ssh_host_mldsa44_ed25519_key', 'ssh_host_mldsa44_ed25519_key.other') });
  assert.notEqual(r.code, 0);
  assert.equal(r.privateText, null);
  assert.equal(r.publicText, null);
});
