import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { exportReceipt, makeInstaller, installReceiptKey } from './receipt-only-install.mjs';
const exec = promisify(execFile);
const blob = Buffer.concat([Buffer.from('0000000b', 'hex'), Buffer.from('ssh-ed25519'),
  Buffer.from('00000020', 'hex'), Buffer.alloc(32, 7)]);
const publicKey = `ssh-ed25519 ${blob.toString('base64')} gp-rtos-receipt-reader`;
const hostFingerprint = `SHA256:${createHash('sha256').update(blob).digest('base64').replace(/=+$/, '')}`;
const stamp = s => [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs].map(String).join(':');
let parserDirectory, parserBinary;
before(async () => {
  parserDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'gp-openssh-parser-'));
  parserBinary = `${parserDirectory}/dequote`;
  await exec('cc', ['-std=c99', '-Wall', '-Wextra', '-Werror',
    fileURLToPath(new URL('./fixtures/openssh-opt-dequote.c', import.meta.url)), '-o', parserBinary]);
});
after(async () => { if (parserDirectory) await fs.rm(parserDirectory, { recursive: true, force: true }); });
const nativeDequote = async encoded => (await exec(parserBinary, [`"${encoded}"`])).stdout;

async function fixture(fn) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'gp-receipt-install-'));
  try {
    const receiptPath = `${root}/receipt.json`;
    await fs.writeFile(receiptPath, '{"fixture":"not customer data"}');
    const stat = await fs.stat(receiptPath, { bigint: true });
    const c = { home: root, account: os.userInfo().username, nodePath: process.execPath,
      receiptPath, expectedBytes: Number(stat.size), expectedMtime: Number(stat.mtimeNs / 1000000000n),
      publicKey, hostFingerprint, expiresAt: Date.now() + 300_000,
      sourceIp: '100.64.1.2', macIp: '100.64.1.3', stamp: stamp(stat) };
    const env = { ...process.env, HOME: root, SSH_ORIGINAL_COMMAND: 'gp-rtos-receipt-v1',
      SSH_CONNECTION: `${c.sourceIp} 12345 ${c.macIp} 22` };
    const run = async (code, extra = {}) => exec(process.execPath, ['--input-type=commonjs', '-e', code],
      { env: { ...env, ...extra } }).then(r => ({ ...r, code: 0 }),
      e => ({ code: e.code, stdout: e.stdout, stderr: e.stderr }));
    await fn({ c, root, receiptPath, run, env });
  } finally { await fs.rm(root, { recursive: true, force: true }); }
}

test('export returns only the pinned synthetic file with an unsigned checksum', () => fixture(async ({ c, run }) => {
  const r = await run(`(${exportReceipt.toString()})(${JSON.stringify(c)});`);
  assert.equal(r.code, 0, r.stderr);
  const payload = JSON.parse(r.stdout);
  const content = Buffer.from(payload.contentBase64, 'base64');
  assert.equal(content.toString(), '{"fixture":"not customer data"}');
  assert.equal(payload.sha256, createHash('sha256').update(content).digest('hex'));
  assert.equal(payload.receiptVerification, 'NOT_VERIFIED');
}));
test('arbitrary commands, interactive requests, different peers and expired authority produce no content', () => fixture(async ({ c, run }) => {
  for (const [change, env] of [
    [{}, { SSH_ORIGINAL_COMMAND: 'cat /etc/passwd' }],
    [{}, { SSH_ORIGINAL_COMMAND: '' }],
    [{}, { SSH_CONNECTION: '100.64.9.9 12345 100.64.1.3 22' }],
    [{ expiresAt: Date.now() - 1 }, {}],
  ]) {
    const r = await run(`(${exportReceipt.toString()})(${JSON.stringify({ ...c, ...change })});`, env);
    assert.notEqual(r.code, 0);
    assert.equal(r.stdout, '');
  }
}));
test('changed or symlinked files are denied rather than exporting a new inode', () => fixture(async ({ c, run, receiptPath, root }) => {
  await fs.rename(receiptPath, `${root}/original`);
  await fs.writeFile(receiptPath, 'different private fixture');
  let r = await run(`(${exportReceipt.toString()})(${JSON.stringify(c)});`);
  assert.notEqual(r.code, 0); assert.equal(r.stdout, '');
  await fs.unlink(receiptPath);
  await fs.symlink(`${root}/original`, receiptPath);
  r = await run(`(${exportReceipt.toString()})(${JSON.stringify(c)});`);
  assert.notEqual(r.code, 0); assert.equal(r.stdout, '');
}));
test('installer preserves existing public entries and pins a bounded forced command without reading receipt data', () => fixture(async ({ c, root, run }) => {
  await fs.mkdir(`${root}/.ssh`, { mode: 0o700 });
  const old = 'ssh-ed25519 synthetic-existing-entry';
  await fs.writeFile(`${root}/.ssh/authorized_keys`, old, { mode: 0o600 });
  const host = `${root}/host.pub`;
  await fs.writeFile(host, publicKey);
  // Fixture-only substitutions; the production function remains Mac-only.
  const fn = installReceiptKey.toString().replace('process.platform !== "darwin"', 'false')
    .replace('/etc/ssh/ssh_host_ed25519_key.pub', host);
  const r = await run(`(${fn})(${JSON.stringify(c)},${JSON.stringify(exportReceipt.toString())});`);
  assert.equal(r.code, 0, r.stderr);
  const report = JSON.parse(r.stdout);
  assert.equal(report.receiptContentsRead, false);
  const saved = await fs.readFile(`${root}/.ssh/authorized_keys`, 'utf8');
  assert.equal(saved.trimEnd().split('\n').length, 2, 'the full forced command must remain on one authorized_keys line');
  assert.ok(saved.startsWith(`${old}\nrestrict,from="${c.sourceIp}",expiry-time="`));
  assert.match(saved, /command="/);
  assert.ok(Buffer.byteLength(saved.split('\n')[1]) < 7800);
  // Decode only the generated OpenSSH command option, then exercise it through
  // a real shell with synthetic input, proving both quote layers round-trip.
  const match = saved.match(/,command="((?:\\.|[^"\\])*)"/);
  assert.ok(match);
  const command = await nativeDequote(match[1]);
  const exported = await exec('/bin/sh', ['-c', command], { env: {
    ...process.env, SSH_ORIGINAL_COMMAND: 'gp-rtos-receipt-v1',
    SSH_CONNECTION: `${c.sourceIp} 12345 ${c.macIp} 22`,
    NODE_OPTIONS: '--require=/nonexistent-must-not-be-loaded',
    NODE_PATH: '/nonexistent-must-not-be-used',
  } });
  assert.equal(JSON.parse(exported.stdout).receiptVerification, 'NOT_VERIFIED');
  const again = await run(`(${fn})(${JSON.stringify(c)},${JSON.stringify(exportReceipt.toString())});`);
  assert.notEqual(again.code, 0);
  assert.equal(await fs.readFile(`${root}/.ssh/authorized_keys`, 'utf8'), saved);
}));
test('legacy backslash doubling reproduces scope denial through OpenSSH C parser despite matching inputs', () => fixture(async ({ c, root, run, env }) => {
  const host = `${root}/host.pub`;
  await fs.writeFile(host, publicKey);
  const legacy = installReceiptKey.toString().replace('process.platform !== "darwin"', 'false')
    .replace('/etc/ssh/ssh_host_ed25519_key.pub', host)
    .replace(/const optionQuote = [^\n]+;/, String.raw`const optionQuote = s => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');`);
  const installed = await run(`(${legacy})(${JSON.stringify(c)},${JSON.stringify(exportReceipt.toString())});`);
  assert.equal(installed.code, 0, installed.stderr);
  const saved = await fs.readFile(`${root}/.ssh/authorized_keys`, 'utf8');
  const encoded = saved.match(/,command="((?:\\.|[^"\\])*)"/)[1];
  const command = await nativeDequote(encoded);
  assert.ok(command.includes(String.raw`.split(/\\s+/)`), 'native parser preserves the doubled regex backslash');
  const denied = await exec('/bin/sh', ['-c', command], { env })
    .then(r => ({ ...r, code: 0 }), e => ({ code: e.code, stdout: e.stdout, stderr: e.stderr }));
  assert.notEqual(denied.code, 0);
  assert.equal(denied.stdout, '');
  assert.match(denied.stderr, /DENIED: receipt-only/);
}));
test('public installer generator rejects unsafe scope values', () => {
  assert.throws(() => makeInstaller({ home: '/tmp' }));
});
test('public generator produces syntactically valid Mac-only installer code', () => {
  const code = makeInstaller({
    account: 'fixture', home: '/Users/fixture', nodePath: '/Users/fixture/tools/node',
    receiptPath: '/Users/fixture/receipt.json', publicKey, hostFingerprint,
    sourceIp: '100.64.1.2', macIp: '100.64.1.3',
    expectedBytes: 123, expectedMtime: 1700000000, expiresAt: Date.now() + 300_000,
  });
  assert.doesNotThrow(() => new Function(code));
  assert.match(code, /process\.platform !== "darwin"/);
  assert.match(code, /receiptContentsRead: false/);
});
test('expired installer and wrong host identity stop before authorized_keys is created', () => fixture(async ({ c, root, run }) => {
  const host = `${root}/host.pub`;
  await fs.writeFile(host, publicKey);
  const fn = installReceiptKey.toString().replace('process.platform !== "darwin"', 'false')
    .replace('/etc/ssh/ssh_host_ed25519_key.pub', host);
  for (const change of [{ expiresAt: Date.now() - 1 }, { hostFingerprint: `SHA256:${'A'.repeat(43)}` }]) {
    const r = await run(`(${fn})(${JSON.stringify({ ...c, ...change })},${JSON.stringify(exportReceipt.toString())});`);
    assert.notEqual(r.code, 0);
    assert.equal(await fs.lstat(`${root}/.ssh/authorized_keys`).then(() => true, () => false), false);
  }
}));
test('hard-linked authorized_keys is not appended to', () => fixture(async ({ c, root, run }) => {
  const host = `${root}/host.pub`;
  await fs.writeFile(host, publicKey);
  await fs.mkdir(`${root}/.ssh`, { mode: 0o700 });
  await fs.writeFile(`${root}/other-file`, 'preserve this file', { mode: 0o600 });
  await fs.link(`${root}/other-file`, `${root}/.ssh/authorized_keys`);
  const fn = installReceiptKey.toString().replace('process.platform !== "darwin"', 'false')
    .replace('/etc/ssh/ssh_host_ed25519_key.pub', host);
  const r = await run(`(${fn})(${JSON.stringify(c)},${JSON.stringify(exportReceipt.toString())});`);
  assert.notEqual(r.code, 0);
  assert.equal(await fs.readFile(`${root}/other-file`, 'utf8'), 'preserve this file');
}));
test('renewed grant checks the operator-confirmed full file identity before appending', () => fixture(async ({ c, root, run, receiptPath }) => {
  const host = `${root}/host.pub`;
  await fs.writeFile(host, publicKey);
  const fn = installReceiptKey.toString().replace('process.platform !== "darwin"', 'false')
    .replace('/etc/ssh/ssh_host_ed25519_key.pub', host);
  await fs.rename(receiptPath, `${root}/earlier-file`);
  await fs.writeFile(receiptPath, '{"fixture":"not customer data"}');
  await fs.utimes(receiptPath, new Date(), new Date(c.expectedMtime * 1000));
  const r = await run(`(${fn})(${JSON.stringify({ ...c, expectedStamp: c.stamp })},${JSON.stringify(exportReceipt.toString())});`);
  assert.notEqual(r.code, 0);
  assert.match(r.stderr, /receipt_identity_changed_since_operator_check/);
  assert.equal(await fs.lstat(`${root}/.ssh/authorized_keys`).then(() => true, () => false), false);
}));
test('matching operator-confirmed file identity permits the renewed local fixture', () => fixture(async ({ c, root, run }) => {
  const host = `${root}/host.pub`;
  await fs.writeFile(host, publicKey);
  const fn = installReceiptKey.toString().replace('process.platform !== "darwin"', 'false')
    .replace('/etc/ssh/ssh_host_ed25519_key.pub', host);
  const r = await run(`(${fn})(${JSON.stringify({ ...c, expectedStamp: c.stamp })},${JSON.stringify(exportReceipt.toString())});`);
  assert.equal(r.code, 0, r.stderr);
}));
