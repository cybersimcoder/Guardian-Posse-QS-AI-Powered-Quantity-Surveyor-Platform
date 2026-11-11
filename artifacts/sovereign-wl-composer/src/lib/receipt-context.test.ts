import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReceiptContext } from './receipt-context.ts';
import { receiptHref, receiptLinks } from './receipt-links.ts';

const lan = { hostname: '192.168.1.20', protocol: 'http:' };
test('hosted keeps same-origin root paths, even on a LAN-looking host', () => {
  const c = buildReceiptContext({}, lan);
  assert.equal(c, undefined);
  assert.equal(receiptHref('/governance-chains', c), '/governance-chains');
});
test('native LAN and custom port resolve to Guardian QS origin', () => {
  const c = buildReceiptContext({ VITE_GP_AUTH_MODE: 'local', VITE_GP_GUARDIAN_PORT: '6200', VITE_GP_GUARDIAN_BASE_PATH: '/qs/' }, lan);
  assert.equal(receiptHref('/pcm4-stack', c), 'http://192.168.1.20:6200/qs/pcm4-stack');
  assert.ok(receiptLinks(c).every(l => l.href.startsWith('http://192.168.1.20:6200/qs/')));
});
test('default base path', () => {
  const c = buildReceiptContext({ VITE_GP_AUTH_MODE: 'local', VITE_GP_GUARDIAN_PORT: '5173' }, { hostname: 'localhost', protocol: 'http:' });
  assert.equal(receiptHref('/verigate-admission', c), 'http://localhost:5173/verigate-admission');
});
test('bad config throws instead of guessing', () => {
  const base = { VITE_GP_AUTH_MODE: 'local' };
  assert.throws(() => receiptLinks(buildReceiptContext(base, lan)));
  assert.throws(() => receiptLinks(buildReceiptContext({ ...base, VITE_GP_GUARDIAN_PORT: '99999' }, lan)));
  assert.throws(() => receiptLinks(buildReceiptContext({ ...base, VITE_GP_GUARDIAN_PORT: '5173', VITE_GP_GUARDIAN_BASE_PATH: 'x/..' }, lan)));
  assert.throws(() => receiptLinks(buildReceiptContext({ ...base, VITE_GP_GUARDIAN_PORT: '5173' }, { hostname: 'a b', protocol: 'http:' })));
  assert.throws(() => receiptHref('/a?b=1', undefined));
});
