import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const source = await readFile(new URL("../src-renderer/spiderclaw-layer-review-model.js", import.meta.url), "utf8");
const review = vm.runInNewContext(`${source}\nreviewLayerEvidence`);
const now = Date.parse("2026-11-21T20:00:00.000Z");
const at = (delta) => new Date(now + delta).toISOString();
const fixture = () => ({
  schema: "spiderclaw.layer-evidence-review.v1",
  baseline: { scope: "lab", observedAt: at(-3600000), expiresAt: at(3600000),
    entries: [{ device: "a", port: "p1", vlan: 10 }, { device: "b", port: "p3", vlan: 10 }] },
  snapshot: { scope: "lab", observedAt: at(-1000), expiresAt: at(3600000),
    entries: [{ device: "a", port: "p2", vlan: 10 }, { device: "c", port: "p4", vlan: 12 }] },
  mint: { evaluatedAt: at(-1000), qualification: {
    manifestVersion: "1.0.0", status: "BLOCKED", qualified: false,
    gates: [{ id: "release", status: "blocked", missingEvidenceTypes: ["digest"], invalidEvidenceTypes: [], expiredEvidenceTypes: [] }],
  } },
});

test("describes differences and recorded blockers without assuming cause or impact", () => {
  const r = review(fixture(), now);
  assert.equal(r.layerTwo.findings.length, 3);
  assert.match(r.layerTwo.findings[0], /p1 \/ 10 to p2 \/ 10/);
  assert.match(r.layerTwo.findings[2], /not observed/);
  assert.match(r.layerThree.findings[0], /Missing: digest/);
  assert.match(r.layerThree.summary, /No Layer 3 impact was independently verified/);
});

test("expired and empty evidence never yields a current no-change report", () => {
  const record = fixture();
  record.snapshot.entries = [];
  assert.match(review(record, now).layerTwo.summary, /Incomplete coverage/);
  const result = review(record, now + 86400000);
  assert.match(result.layerTwo.summary, /Historical only/);
  assert.match(result.layerThree.summary, /Historical only/);
  assert.equal(result.layerTwo.findings.length + result.layerThree.findings.length, 0);
});

test("rejects mixed scopes, duplicate aliases, unsafe labels and contradictory Layer 3 results", () => {
  for (const [mutate, error] of [
    [(r) => { r.snapshot.scope = "other"; }, /share a scope/],
    [(r) => { r.snapshot.entries.push(r.snapshot.entries[0]); }, /unique device aliases/],
    [(r) => { r.snapshot.entries[0].port = "<script>"; }, /port aliases/],
    [(r) => { r.snapshot.observedAt = at(1); }, /valid observation/],
    [(r) => { r.mint.qualification.gates[0].status = "satisfied"; }, /disagrees/],
    [(r) => { r.mint.qualification.gates = []; }, /incomplete/],
  ]) {
    const record = fixture();
    mutate(record);
    assert.throws(() => review(record, now), error);
  }
});
