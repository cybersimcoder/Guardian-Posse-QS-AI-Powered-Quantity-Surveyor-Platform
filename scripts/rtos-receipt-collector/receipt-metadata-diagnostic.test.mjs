import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { diagnoseReceiptMetadata } from './receipt-metadata-diagnostic.mjs';
import { exportReceipt } from './receipt-only-install.mjs';
const exec = promisify(execFile);
const digest = value => createHash('sha256').update(value).digest('hex');

async function fixture(fn) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'gp-metadata-only-'));
  try {
    await fs.mkdir(`${root}/.ssh`, { mode: 0o700 });
    const receiptPath = `${root}/receipt.json`;
    await fs.writeFile(receiptPath, 'synthetic-content-must-not-be-read');
    const stat = await fs.lstat(receiptPath, { bigint: true });
    const expiresAt = Date.now() + 300000;
    const pin = { receiptPath, sourceIp: '100.64.1.2', macIp: '100.64.1.3',
      stamp: [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].map(String).join(':'), expiresAt };
    const prefix = `(${exportReceipt.toString().replace(/[\r\n]+/g, ' ')})`;
    const quote = s => "'" + s.replace(/'/g, "'\\''") + "'";
    const expiry = new Date(expiresAt).toISOString().replace(/[-:T]/g, '').slice(0, 14) + 'Z';
    const makeRule = (body, legacy = false) => {
      const code = `${body}(${JSON.stringify(pin)});`;
      const command = `${quote(process.execPath)} --input-type=commonjs -e ${quote(code)}`;
      const option = (legacy ? command.replace(/\\/g, '\\\\') : command).replace(/"/g, '\\"');
      return `restrict,from="${pin.sourceIp}",expiry-time="${expiry}",command="${option}" ssh-ed25519 Zml4dHVyZQ== gp-rtos-receipt-reader`;
    };
    const line = makeRule(prefix);
    const keyFile = `${root}/.ssh/authorized_keys`;
    await fs.writeFile(keyFile, `${line}\n`, { mode: 0o600 });
    const c = { home: root, account: os.userInfo().username, receiptPath,
      keyBlob: 'Zml4dHVyZQ==', sourceIp: pin.sourceIp, macIp: pin.macIp,
      attemptStartedUtc: new Date(expiresAt - 60000).toISOString(), expectedExpiry: expiresAt,
      exporterPrefixSha256: digest(prefix) };
    const run = async (prelude = '') => {
      const functionSource = diagnoseReceiptMetadata.toString().replace('process.platform !== "darwin"', 'false');
      // Fail the test if the diagnostic ever tries to read receipt contents.
      const guard = `const fs=require("node:fs"), original=fs.readFileSync, originalOpen=fs.openSync;fs.readFileSync=function(p,...a){if(p===${JSON.stringify(receiptPath)})throw Error("receipt_content_read_forbidden");return original.call(this,p,...a)};fs.openSync=function(p,...a){if(p===${JSON.stringify(receiptPath)})throw Error("receipt_open_forbidden");return originalOpen.call(this,p,...a)};`;
      return exec(process.execPath, ['--input-type=commonjs', '-e',
        `${guard}${prelude}(${functionSource})(${JSON.stringify(c)});`], { env: { ...process.env, HOME: root } })
        .then(r => ({ code: 0, ...r }), e => ({ code: e.code, stdout: e.stdout, stderr: e.stderr }));
    };
    await fn({ run, keyFile, receiptPath, line, expiresAt, c, root, prefix, makeRule });
  } finally { await fs.rm(root, { recursive: true, force: true }); }
}
test('reports matching metadata without running exporter or reading receipt body', () => fixture(async ({ run, keyFile, line }) => {
  const r = await run();
  assert.equal(r.code, 0, r.stderr);
  const report = JSON.parse(r.stdout);
  assert.equal(report.allPinnedMetadataMatchesNow, true);
  assert.equal(report.exporterCodeMatchesPreparedVersion, true);
  assert.equal(report.receiptContentsRead, false);
  assert.equal(report.sshAttempted, false);
  assert.equal(await fs.readFile(keyFile, 'utf8'), `${line}\n`);
  assert.doesNotMatch(r.stdout, /synthetic-content/);
}));
test('current expiry does not get classified as the historical failure cause', () => fixture(async ({ run, expiresAt }) => {
  const r = await run(`Date.now=()=>${expiresAt + 1000};`);
  const report = JSON.parse(r.stdout);
  assert.equal(report.expiredNowByMacClock, true);
  assert.equal(report.attemptBeforeDeadlineByWorkspaceClock, true);
  assert.equal(report.historicalCauseEstablished, false);
}));
test('changed file metadata is reported without opening its contents', () => fixture(async ({ run, receiptPath }) => {
  await fs.writeFile(receiptPath, 'replacement fixture');
  const r = await run();
  assert.equal(r.code, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).allPinnedMetadataMatchesNow, false);
}));
test('duplicate matching rules stop rather than selecting one', () => fixture(async ({ run, keyFile, line }) => {
  await fs.appendFile(keyFile, `${line}\n`);
  const r = await run();
  assert.notEqual(r.code, 0);
  assert.match(r.stderr, /expected_exactly_one_matching_rule/);
  assert.equal(r.stdout, '');
}));
test('untrusted exporter code is compared as text and never executed', () => fixture(async ({ run, keyFile, root, prefix, makeRule }) => {
  const marker = `${root}/must-not-exist`;
  const tampered = prefix.replace('let fd;', `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "bad"); let fd;`);
  await fs.writeFile(keyFile, `${makeRule(tampered)}\n`);
  const r = await run();
  assert.equal(r.code, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).exporterCodeMatchesPreparedVersion, false);
  assert.equal(await fs.lstat(marker).then(() => true, () => false), false);
}));
test('legacy rule keeps metadata but only the incorrect decoder claims matching exporter code', () => fixture(async ({ run, keyFile, prefix, makeRule }) => {
  await fs.writeFile(keyFile, `${makeRule(prefix, true)}\n`);
  const r = await run();
  assert.equal(r.code, 0, r.stderr);
  const report = JSON.parse(r.stdout);
  assert.equal(report.allPinnedMetadataMatchesNow, true);
  assert.equal(report.exporterCodeMatchesPreparedVersion, false);
  assert.equal(report.nativeCommandDiffersFromOldFixture, true);
  assert.equal(report.onlyOldFixtureDecoderMatchesPreparedVersion, true);
}));
