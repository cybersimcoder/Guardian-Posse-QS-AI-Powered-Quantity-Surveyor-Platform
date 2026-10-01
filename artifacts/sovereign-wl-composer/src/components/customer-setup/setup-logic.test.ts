import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EMPTY, GUIDES, formKey, formatTerms, nativeInstallCommand, parseForm, progressKey } from './setup-logic.ts';

test('attestation cannot unlock native install commands', () => {
  assert.equal(nativeInstallCommand({ releaseAccepted: false, signedMediaVerified: false, operatorCommand: 'x' }), null);
  assert.equal(nativeInstallCommand({ releaseAccepted: true, signedMediaVerified: false, operatorCommand: 'x' }), null);
  assert.equal(nativeInstallCommand({ releaseAccepted: true, signedMediaVerified: true, operatorCommand: 'signed-installer --go' }), 'signed-installer --go');
  const legacy = parseForm(JSON.stringify({ releaseConfirmed: true, releaseMedia: '/Volumes/x', targets: { macHub: true } }));
  assert.equal('releaseConfirmed' in legacy, false);
  assert.equal(legacy.targets.macHub, true);
  for (const k of ['mac-hub', 'sovereign-pi1', 'pentest-pi2']) {
    const d = GUIDES[k].diagnostic!(legacy);
    assert.ok(!/install|ssh|pkg|tar/.test(d.command ?? ''), k);
  }
});

test('defaults imply nothing is selected or released', () => {
  assert.deepEqual(EMPTY.targets, { cloud: false, macHub: false, sovereignPi1: false, pentestPi2: false });
});

test('fabricated filenames and commands are absent from page and logic', () => {
  const src = ['setup-logic.ts', '../../pages/setup.tsx'].map(p => readFileSync(new URL(p, import.meta.url), 'utf8')).join('\n');
  for (const bad of ['SHA256SUMS', './Guardian Hub.app', 'codesign', 'sha256sum -c', 'ssh <', 'ssh $']) assert.ok(!src.includes(bad), bad);
  assert.ok(src.includes('mac-hub-arm64.pkg') && src.includes('manifest.sig') && src.includes('NOT_RELEASE_READY') && src.includes('MANIFEST.sha256'));
});

test('catalog pricing array of label/value renders as text', () => {
  assert.deepEqual(formatTerms([{ label: 'Evaluation', value: 'Free' }, { label: 'Support', value: 4800 }]), ['Evaluation: Free', 'Support: 4800']);
  assert.deepEqual(formatTerms('Contact sales'), ['Contact sales']);
  assert.deepEqual(formatTerms([]), []);
  assert.deepEqual(formatTerms(undefined), []);
  assert.ok(!formatTerms([{ label: 'A', value: 'B' }]).join('').includes('[object'));
});

test('persistence is scoped by account and workspace', () => {
  assert.notEqual(progressKey('user_a', 'ws'), progressKey('user_b', 'ws'));
  assert.notEqual(progressKey('user_a', 'ws1'), progressKey('user_a', 'ws2'));
  assert.notEqual(formKey('user_a', 'ws'), formKey(null, 'ws'));
  assert.ok(progressKey(null, 'ws').includes(':anon:'));
});
