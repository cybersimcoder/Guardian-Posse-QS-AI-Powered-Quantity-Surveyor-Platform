import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { verifyScan } from './host-key-probe.mjs';
const blob = Buffer.concat([Buffer.from('0000000b', 'hex'), Buffer.from('ssh-ed25519'),
  Buffer.from('00000020', 'hex'), Buffer.alloc(32, 7)]);
const row = `[127.0.0.1]:12345 ssh-ed25519 ${blob.toString('base64')}`;
const fingerprint = `SHA256:${createHash('sha256').update(blob).digest('base64').replace(/=+$/, '')}`;

test('matches exactly the independently supplied fingerprint', () => {
  assert.equal(verifyScan(`# untrusted banner\n${row}\n`, fingerprint).fingerprint, fingerprint);
});
test('fingerprint mismatch fails closed with only the public observed fingerprint', () => {
  assert.throws(() => verifyScan(row, `SHA256:${'A'.repeat(43)}`),
    error => error.message === 'host_key_fingerprint_mismatch' && error.observedFingerprint === fingerprint);
});
test('refuses empty, ambiguous and non-Ed25519 results', () => {
  for (const output of ['', `${row}\n${row}`, row.replace(' ssh-ed25519 ', ' ssh-rsa '), 'host ssh-ed25519 YQ=='])
    assert.throws(() => verifyScan(output, fingerprint));
});
