import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { cleanupCollectorKeys } from './cleanup-collector-keys.mjs';
const exec = promisify(execFile);
const keys = ['Zmlyc3QtZml4dHVyZQ==', 'c2Vjb25kLWZpeHR1cmU='];
const hostBlob = Buffer.from('fixture-host-only').toString('base64');
const hostFingerprint = 'SHA256:' + createHash('sha256').update(Buffer.from(hostBlob, 'base64')).digest('base64').replace(/=+$/, '');
const collector = (key, suffix = '\n') => `restrict,command="echo \\"never execute\\"" ssh-ed25519 ${key} gp-rtos-receipt-reader${suffix}`;
async function fixture(fn) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'gp-key-cleanup-'));
  try {
    await fs.mkdir(`${root}/.ssh`, { mode: 0o700 });
    const hostFile = `${root}/host.pub`, keyFile = `${root}/.ssh/authorized_keys`;
    await fs.writeFile(hostFile, `ssh-ed25519 ${hostBlob} fixture-host`);
    const c = { account: os.userInfo().username, home: root, hostFingerprint, keyBlobs: keys };
    const source = cleanupCollectorKeys.toString().replace('process.platform !== "darwin"', 'false')
      .replace('/etc/ssh/ssh_host_ed25519_key.pub', hostFile);
    const run = async ({ acl = '', attrs = '', prelude = '', clonePreserves = true, changedAfterWrite = false } = {}) => {
      const stub = `const mockFs=require("node:fs"),mockAttrs=new Map([[${JSON.stringify(keyFile)},${JSON.stringify(attrs)}]]);let copiedCandidate;require("node:child_process").execFileSync=(p,a,o)=>{if(o.env?.LC_ALL!=="C"||Object.keys(o.env).length!==2||o.stdio!=="pipe")throw Error("unclean_inspection_environment");if(p==="/bin/ls")return Buffer.from(${JSON.stringify(acl)});if(p==="/bin/cp"){mockFs.copyFileSync(a[3],a[4],mockFs.constants.COPYFILE_EXCL);mockFs.chmodSync(a[4],mockFs.statSync(a[3]).mode&0o777);copiedCandidate=a[4];mockAttrs.set(a[4],${clonePreserves}?(mockAttrs.get(a[3])||""):"");return Buffer.alloc(0)}if(p==="/usr/bin/xattr"){if(a[0]==="-px")return Buffer.from(${changedAfterWrite}&&a[2]===copiedCandidate&&mockFs.statSync(a[2]).size!==mockFs.statSync(${JSON.stringify(keyFile)}).size?"aabb":"01020304");return Buffer.from(mockAttrs.get(a[0])||"")}throw Error("unexpected_external_command")};`;
      return exec(process.execPath, ['--input-type=commonjs', '-e',
        `${stub}${prelude}(${source})(${JSON.stringify(c)});`], { env: { ...process.env, HOME: root } })
        .then(r => ({ code: 0, ...r }), e => ({ code: e.code, stdout: e.stdout, stderr: e.stderr }));
    };
    await fn({ root, keyFile, run, c });
  } finally { await fs.rm(root, { recursive: true, force: true }); }
}
test('only exact key fields are removed; other bytes, modes and a private complete backup survive', () => fixture(async ({ keyFile, run }) => {
  const other = Buffer.concat([
    Buffer.from(`# reference only ${keys[0]}\r\nssh-ed25519 b3RoZXI= "unclosed comment ${keys[1]}\r\n`, 'latin1'),
    Buffer.from('comment \xff remains\n', 'latin1'),
    Buffer.from(`command="echo ssh-ed25519 ${keys[0]}" ssh-rsa b3RoZXI= not-a-target\n`),
    Buffer.from('ssh-ed25519 b3RoZXI= no-final-newline'),
  ]);
  const old = Buffer.concat([Buffer.from(collector(keys[0], '\r\n') + collector(keys[1])), other]);
  await fs.writeFile(keyFile, old, { mode: 0o640 });
  const before = await fs.stat(keyFile);
  const r = await run();
  assert.equal(r.code, 0, r.stderr);
  const report = JSON.parse(r.stdout);
  assert.equal(report.removedEntries, 2);
  assert.deepEqual(await fs.readFile(keyFile), other);
  assert.deepEqual(await fs.readFile(report.backupFile), old);
  assert.equal((await fs.stat(report.backupFile)).mode & 0o777, 0o600);
  const after = await fs.stat(keyFile);
  assert.equal(after.mode & 0o777, before.mode & 0o777);
  assert.equal(after.uid, before.uid); assert.equal(after.gid, before.gid);
  const again = await run();
  assert.equal(JSON.parse(again.stdout).alreadyAbsent, true);
}));
test('duplicate active collector identity stops without rewriting or backing up', () => fixture(async ({ keyFile, root, run }) => {
  const old = collector(keys[0]) + collector(keys[0]) + collector(keys[1]);
  await fs.writeFile(keyFile, old, { mode: 0o600 });
  const r = await run();
  assert.notEqual(r.code, 0);
  assert.match(r.stderr, /duplicate_collector_entries/);
  assert.equal(await fs.readFile(keyFile, 'utf8'), old);
  assert.deepEqual(await fs.readdir(`${root}/.ssh`), ['authorized_keys']);
}));
test('hard links, symlinks and writable-by-others key files stop safely', () => fixture(async ({ keyFile, root, run }) => {
  const old = collector(keys[0]);
  await fs.writeFile(keyFile, old, { mode: 0o600 });
  await fs.link(keyFile, `${root}/alias`);
  assert.notEqual((await run()).code, 0);
  await fs.unlink(keyFile); await fs.symlink(`${root}/alias`, keyFile);
  assert.notEqual((await run()).code, 0);
  await fs.unlink(keyFile); await fs.rename(`${root}/alias`, keyFile); await fs.chmod(keyFile, 0o666);
  assert.notEqual((await run()).code, 0);
  assert.equal(await fs.readFile(keyFile, 'utf8'), old);
}));
test('custom macOS ACLs and extended attributes are refused rather than stripped', () => fixture(async ({ keyFile, run }) => {
  const old = collector(keys[0]);
  await fs.writeFile(keyFile, old, { mode: 0o600 });
  for (const inspection of [{ acl: ' 0: user:fixture allow read\n' }, { attrs: 'com.apple.fixture\n' }]) {
    assert.notEqual((await run(inspection)).code, 0);
    assert.equal(await fs.readFile(keyFile, 'utf8'), old);
  }
}));
test('a concurrent key update before replacement is preserved, with complete backup retained', () => fixture(async ({ keyFile, run }) => {
  const old = collector(keys[0]) + collector(keys[1]);
  await fs.writeFile(keyFile, old, { mode: 0o600 });
  const prelude = `const f=require("node:fs"),sync=f.fsyncSync,open=f.openSync;let backupFd;f.openSync=function(p,...a){const fd=open.call(this,p,...a);if(String(p).includes(".gp-collector-backup-"))backupFd=fd;return fd};f.fsyncSync=function(fd){if(fd===backupFd)f.appendFileSync(${JSON.stringify(keyFile)},"# concurrent update\\n");return sync.call(this,fd)};`;
  const r = await run({ prelude });
  assert.notEqual(r.code, 0);
  const report = JSON.parse(r.stderr);
  assert.equal(report.cleanupCommitted, false);
  assert.equal(report.backupComplete, true);
  assert.equal(await fs.readFile(report.backupFile, 'utf8'), old);
  assert.equal(await fs.readFile(keyFile, 'utf8'), old + '# concurrent update\n');
}));
test('ambiguous quoted target text stops without changing keys', () => fixture(async ({ keyFile, run }) => {
  const old = `command="unterminated ssh-ed25519 ${keys[0]}\n` + collector(keys[1]);
  await fs.writeFile(keyFile, old, { mode: 0o600 });
  const r = await run();
  assert.notEqual(r.code, 0);
  assert.match(r.stderr, /ambiguous_matching_rule/);
  assert.equal(await fs.readFile(keyFile, 'utf8'), old);
}));
test('an existing lock is not broken or deleted', () => fixture(async ({ root, keyFile, run }) => {
  const old = collector(keys[0]);
  await fs.writeFile(keyFile, old, { mode: 0o600 });
  await fs.mkdir(`${root}/.ssh/.gp-collector-cleanup.lock`);
  const r = await run();
  assert.notEqual(r.code, 0);
  assert.match(r.stderr, /cleanup_lock_exists/);
  assert.equal((await fs.stat(`${root}/.ssh/.gp-collector-cleanup.lock`)).isDirectory(), true);
  assert.equal(await fs.readFile(keyFile, 'utf8'), old);
}));
test('post-commit verification failure reports replacement truthfully and preserves the backup', () => fixture(async ({ keyFile, run }) => {
  const other = 'ssh-ed25519 b3RoZXI= keep-me\n';
  const old = collector(keys[0]) + collector(keys[1]) + other;
  await fs.writeFile(keyFile, old, { mode: 0o600 });
  const prelude = `const f=require("node:fs"),rename=f.renameSync,stat=f.lstatSync;let renamed=false;f.renameSync=function(...a){const r=rename.apply(this,a);renamed=true;return r};f.lstatSync=function(p,...a){const s=stat.call(this,p,...a);if(renamed&&p===${JSON.stringify(keyFile)})s.ino+=1n;return s};`;
  const r = await run({ prelude });
  assert.notEqual(r.code, 0);
  const report = JSON.parse(r.stderr);
  assert.equal(report.cleanupCommitted, true);
  assert.equal(report.backupComplete, true);
  assert.equal(await fs.readFile(report.backupFile, 'utf8'), old);
  assert.equal(await fs.readFile(keyFile, 'utf8'), other);
  assert.equal(r.stdout, '');
}));
test('provenance is compared locally across a metadata-preserving copy and edit', () => fixture(async ({ keyFile, run }) => {
  const other = 'ssh-ed25519 b3RoZXI= keep-me\n';
  const old = collector(keys[0]) + collector(keys[1]) + other;
  await fs.writeFile(keyFile, old, { mode: 0o600 });
  const r = await run({ attrs: 'com.apple.provenance\n' });
  assert.equal(r.code, 0, r.stderr);
  const report = JSON.parse(r.stdout);
  assert.equal(report.removedEntries, 2);
  assert.equal(report.protectedAttributesPreserved, true);
  assert.equal(report.attributeValuesDisclosed, false);
  assert.equal(report.backupIsContentOnly, true);
  assert.equal(await fs.readFile(keyFile, 'utf8'), other);
  assert.equal(await fs.readFile(report.backupFile, 'utf8'), old);
  assert.doesNotMatch(r.stdout + r.stderr, /01020304/);
}));
test('a copy that loses provenance stops before replacing the source', () => fixture(async ({ keyFile, root, run }) => {
  const old = collector(keys[0]) + collector(keys[1]);
  await fs.writeFile(keyFile, old, { mode: 0o600 });
  const r = await run({ attrs: 'com.apple.provenance\n', clonePreserves: false });
  assert.notEqual(r.code, 0);
  const report = JSON.parse(r.stderr);
  assert.equal(report.cleanupCommitted, false);
  assert.equal(report.backupComplete, false);
  assert.match(report.error, /protected_metadata_not_preserved_in_copy/);
  assert.equal(await fs.readFile(keyFile, 'utf8'), old);
  assert.deepEqual(await fs.readdir(`${root}/.ssh`), ['authorized_keys']);
}));
test('provenance changing while editing the copy stops before replacing the source', () => fixture(async ({ keyFile, run }) => {
  const old = collector(keys[0]) + collector(keys[1]);
  await fs.writeFile(keyFile, old, { mode: 0o600 });
  const r = await run({ attrs: 'com.apple.provenance\n', changedAfterWrite: true });
  assert.notEqual(r.code, 0);
  const report = JSON.parse(r.stderr);
  assert.equal(report.cleanupCommitted, false);
  assert.equal(report.error, 'protected_metadata_changed_in_candidate');
  assert.equal(await fs.readFile(keyFile, 'utf8'), old);
  assert.doesNotMatch(r.stdout + r.stderr, /01020304|aabb/);
}));
