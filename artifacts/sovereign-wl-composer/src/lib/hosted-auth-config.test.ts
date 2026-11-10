import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveComposerPublishableKey, type ComposerAuthInput } from './hosted-auth-config';

const key = 'pk_live_' + Buffer.from('clerk.example.test$').toString('base64');
const base: ComposerAuthInput = {
  key, multiAppAuth: '1', multiAppOrigin: 'https://example.test',
  multiAppIssuer: 'https://clerk.example.test', production: true, origin: 'https://example.test',
};
const pass = (_h: string, k: string) => k;

test('accepts only a fully consistent production identity', () => {
  assert.equal(resolveComposerPublishableKey(base, pass, 'example.test'), key);
});
for (const [name, patch] of Object.entries({
  'local mode': { mode: 'local' },
  'no key': { key: undefined },
  'wrong origin': { multiAppOrigin: 'https://other.test' },
  'not production build': { production: false },
  'flag not one': { multiAppAuth: '0' },
  'test key': { key: 'pk_test_abc' },
  'issuer mismatch': { multiAppIssuer: 'https://clerk.other.test' },
  'insecure issuer': { multiAppIssuer: 'http://clerk.example.test' },
  'garbage issuer': { multiAppIssuer: 'nope' },
})) {
  test(`fails closed: ${name}`, () => {
    assert.equal(resolveComposerPublishableKey({ ...base, ...patch } as ComposerAuthInput, pass, 'example.test'), undefined);
  });
}
test('without multi-app inputs the existing key behaviour is unchanged', () => {
  assert.equal(resolveComposerPublishableKey({ key: 'pk_test_abc', production: false, origin: 'x' }, pass, 'h'), 'pk_test_abc');
});
test('a throwing host resolver yields unavailable', () => {
  assert.equal(resolveComposerPublishableKey(base, () => { throw new Error('x'); }, 'h'), undefined);
});
