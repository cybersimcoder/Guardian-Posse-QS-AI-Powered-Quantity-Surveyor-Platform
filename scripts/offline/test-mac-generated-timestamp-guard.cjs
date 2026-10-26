"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { isTimestampOnlyGeneratedChange: check } = require("./mac-generated-timestamp-guard.cjs");
const oscal = "artifacts/guardianposse-grid/src/data/oscalExport.generated.json";
const whitepaper = "artifacts/guardianposse-grid/src/data/whitepaperSource.generated.json";
const encode = value => Buffer.from(JSON.stringify(value, null, 2) + "\n");
const original = encode({ generatedAt: "2026-10-01T21:01:24Z", familyCount: 14, bytes: 56688 });
const updated = encode({ generatedAt: "2026-10-06T21:56:34Z", familyCount: 14, bytes: 56688 });
test("accepts only the literal UTC timestamp change for the two exact paths", () => {
  for (const p of [oscal, whitepaper]) assert.equal(check(p, original, updated), true);
  for (const p of ["src/data/oscalExport.generated.json", oscal + ".backup", "artifacts/guardianposse-grid/src/data/other.generated.json",
    "artifacts/api-server/src/app.ts", "artifacts/guardianposse-grid/src/data/../data/oscalExport.generated.json"])
    assert.equal(check(p, original, updated), false);
});
test("stable fields, source hashes, layout, unknown fields and duplicate timestamp fields remain fail-closed", () => {
  for (const text of [
    updated.toString().replace('"familyCount": 14', '"familyCount": 15'),
    updated.toString().replace('"bytes": 56688', '"bytes": 56689'),
    updated.toString().replace('"familyCount"', '"unexpectedField"'),
    updated.toString().replace(/\n/g, "\r\n"),
    updated.toString() + " ",
    updated.toString().replace('"generatedAt": ', '"generatedAt":"2026-10-06T21:56:34Z", "generatedAt": '),
    updated.toString().replace('"familyCount": 14', '"familyCount": {"nested":true}'),
  ]) assert.equal(check(oscal, original, Buffer.from(text)), false);
  const old = encode({ generatedAt: "2026-10-01T21:01:24Z", markdownSha256: "a".repeat(64) });
  assert.equal(check(whitepaper, old, encode({ generatedAt: "2026-10-06T21:56:34Z", markdownSha256: "b".repeat(64) })), false);
});
test("rejects invalid calendars, noncanonical dates, malformed JSON, invalid UTF-8 and oversized inputs", () => {
  for (const stamp of ["2026-02-30T21:56:34Z", "2026-10-06T25:56:34Z", "2026-10-06T21:56:34.000Z",
    "2026-10-06T21:56:34+00:00", "yesterday"]) {
    assert.equal(check(oscal, original, Buffer.from(updated.toString().replace("2026-10-06T21:56:34Z", stamp))), false);
  }
  assert.equal(check(oscal, original, Buffer.from(updated.toString().slice(0, -2))), false);
  assert.equal(check(oscal, original, Buffer.concat([updated, Buffer.from([0xff])])), false);
  assert.equal(check(oscal, original, Buffer.alloc(8193)), false);
  assert.equal(check(oscal, original.toString(), updated), false);
});
test("operator-reported exact before/after hashes reproduce with only generatedAt changed", () => {
  // Retained public metadata preimages; no dependency on an uploaded file or mutable generated outputs.
  const cases = [
    [oscal, { model: "component-definition", oscalVersion: "1.1.2", docVersion: "2026.06.07",
      generatedAt: "2026-10-01T21:01:24Z", familyCount: 14, evidenceLinkCount: 37,
      href: "/guardianposse-grid/oscal/atombeam-cmmc-oscal.json", bytes: 56688 },
      "c3bb1f2a2ee80d797e099ffc7a5e9fd582f9785c4c06b73f155c725e41440cf9",
      "ec8dbb87b75629b9bc910be48d763995e792b59db71d8a540b1561b98c6df254"],
    [whitepaper, { markdownSha256: "145b61c4d53ec7b2b2ec4126f66e293d9f3c7ee40fbe77e1610bfd372c3a3edd",
      generatedAt: "2026-10-01T21:01:25Z" },
      "a9b1873c2ba361ba9bafde96993b6ea1050a562a9339c819d32d245574e14310",
      "6626e1662dc878a9e0613ae06c7b5333b9dfec5c1afbd376c6323777f44bea91"],
  ];
  const hash = b => crypto.createHash("sha256").update(b).digest("hex");
  for (const [p, value, beforeSha256, afterSha256] of cases) {
    const before = encode(value);
    assert.equal(hash(before), beforeSha256);
    value.generatedAt = "2026-10-06T21:56:34Z";
    const after = encode(value);
    assert.equal(hash(after), afterSha256); assert.equal(check(p, before, after), true);
  }
});
