import test from 'node:test';
import assert from 'node:assert/strict';
import { BOUNDARY_COPY, MODEL_STATUS, modelRequirements, receiptHref, receiptLinks } from './receipt-links.ts';

test('receipt links are absolute source-app paths', () => {
  assert.equal(receiptHref('governance-chains'), '/governance-chains');
  assert.ok(receiptLinks().length > 0);
  for (const l of receiptLinks()) assert.ok(l.href.startsWith('/') && l.evidenceBoundary);
});
test('boundary copy is explicit about hosted/offline', () => {
  assert.match(BOUNDARY_COPY.hosted, /never reads native Hub receipts/);
  assert.match(BOUNDARY_COPY.offline, /unavailable, not empty/);
});
test('model status stays unqualified', () => {
  assert.equal(MODEL_STATUS, 'UNQUALIFIED');
  assert.match(BOUNDARY_COPY.model, /not training/);
  assert.ok(modelRequirements().length > 0);
});
