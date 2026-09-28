import assert from 'node:assert/strict';
import { test } from 'node:test';
import { platformSubject, sameFleetIdentity } from '../src/lib/pi-fleet-identity.mjs';

function token(sub) {
  return `header.${Buffer.from(JSON.stringify({ source: 'platform', sub })).toString('base64url')}.signature`;
}

test('account switch rejects an in-flight response for the former owner, even under the same workspace slug', async () => {
  let activeToken = token('owner-a');
  let visible = null;
  const requested = { token: activeToken, subject: platformSubject(activeToken) };
  let complete;
  const pending = new Promise((resolve) => { complete = resolve; });
  const request = pending.then((fleet) => {
    const current = { token: activeToken, subject: platformSubject(activeToken) };
    if (sameFleetIdentity(requested, current)) visible = { identity: requested, fleet };
  });

  activeToken = token('owner-b'); // same WL slug; new authenticated account
  visible = null;
  assert.equal(sameFleetIdentity(requested, { token: activeToken, subject: platformSubject(activeToken) }), false);
  complete({ nodes: [{ nodeId: 'private-owner-a-node' }] });
  await request;
  assert.equal(visible, null);
  assert.equal(platformSubject(activeToken), 'platform:owner-b');
});

test('missing or opaque auth identities cannot reuse signed fleet cache', () => {
  assert.equal(platformSubject('opaque-cookie-only'), null);
  assert.equal(sameFleetIdentity({ token: token('a'), subject: 'platform:a' }, { token: null, subject: null }), false);
  assert.equal(sameFleetIdentity({ token: token('a'), subject: 'platform:a' }, { token: token('b'), subject: 'platform:b' }), false);
});