import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fleetScopeKey } from '../src/lib/pi-fleet-identity.mjs';

test('cookie-only Clerk subjects need no decoded local token as a presentation key', () => {
  assert.notEqual(fleetScopeKey('clerk', 'user_a', 'workspace', 'cloud', true),
    fleetScopeKey('clerk', null, 'workspace', 'cloud', true));
});

test('all identity, workspace, source and loading transitions invalidate late reads', async () => {
  const values = ['clerk', 'user_a', 'workspace', 'cloud', true];
  const old = fleetScopeKey(...values);
  for (const [index, replacement] of [[0, 'platform'], [1, 'user_b'], [1, null],
    [2, 'other-workspace'], [3, 'hub-local'], [4, false]]) {
    let current = old;
    let visible = null;
    let complete;
    const request = new Promise(resolve => { complete = resolve; }).then(fleet => {
      if (current === old) visible = fleet;
    });
    const next = [...values];
    next[index] = replacement;
    current = fleetScopeKey(...next);
    assert.notEqual(current, old);
    complete({ nodes: [{ nodeId: 'private-a' }] });
    await request;
    assert.equal(visible, null);
  }
});
