import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { advanceHistory, authenticReceipt, canonical, GENESIS_TAG, HISTORY_GENESIS, keyConfiguration, verifyAurExtension,
  configurationFromEnvironment, receiptCommitment, receiptMac, sha256, verifyAurBundle } from "../../lib/governance-documents/aur-integrity.mjs";
const A = "public-test-fixture-key-a".repeat(3), B = "public-test-fixture-key-b".repeat(3);
function append(rows, { version = 2, key = A, keyId = "legacy", resourceId = "fixture", actionSummaryHash = sha256("declaration") } = {}) {
  const previous = rows.at(-1);
  const row = { formatVersion: version, aurSerial: rows.length + 1, eventType: "data_access",
    actor: "fixture@example.invalid", resourceId, actionSummaryHash, outcome: "success", issuedAt: "2026-11-12T12:00:00.000Z",
    keyed: !!key, aurTag: null, prevAurTag: previous?.aurTag ?? GENESIS_TAG };
  if (version === 2) Object.assign(row, { keyId: key ? keyId : null,
    previousCommitment: previous ? receiptCommitment(previous) : GENESIS_TAG,
    prefixSnapshotDigest: !previous || previous.formatVersion === 1 || (key && !previous.keyed)
      ? rows.reduce(advanceHistory, HISTORY_GENESIS) : null });
  row.aurTag = key ? receiptMac(row, key) : null; rows.push(row); return row;
}
const bundle = rows => ({ schema: "gp.aur.verification-bundle.v1", capture: { complete: true, totalCount: rows.length }, receipts: structuredClone(rows), events: [] });
const config = () => keyConfiguration({ currentKey: A });
const verify = (rows, keys = config()) => verifyAurBundle(bundle(rows), keys);

describe("portable full AUR verification", () => {
  it("accepts legitimate append growth without mistaking it for a changed baseline", () => {
    const rows = []; append(rows); const baseline = bundle(rows), pin = verify(rows).snapshotDigest;
    append(rows); append(rows);
    assert.equal(verifyAurExtension(bundle(rows), baseline, config(), pin).state, "continuity-verified");
    assert.equal(verifyAurExtension(bundle(rows), baseline, config(), pin).addedCount, 2);
    assert.equal(verifyAurExtension(bundle([]), baseline, config(), pin).continuityValid, false);
    assert.equal(verifyAurExtension(bundle(rows), baseline, config(), "f".repeat(64)).continuityValid, false);
  });
  it("does not convert a pinned unsigned history into authenticated history", () => {
    const rows = []; append(rows, { key: null }); const baseline = bundle(rows), pin = verify(rows).snapshotDigest;
    append(rows);
    const result = verifyAurExtension(bundle(rows), baseline, config(), pin);
    assert.equal(result.continuityValid, true); assert.equal(result.wholeHistoryAuthenticated, false);
    assert.equal(result.state, "historical-gaps");
    rows[0].resourceId = "changed";
    assert.equal(verifyAurExtension(bundle(rows), baseline, config(), pin).continuityValid, false);
  });
  it("matches the original v1 HMAC byte protocol independently", () => {
    const rows = []; const row = append(rows, { version: 1 });
    assert.equal(row.aurTag, createHmac("sha256", A).update([row.eventType, row.actor, row.resourceId,
      row.actionSummaryHash, row.outcome, row.issuedAt, row.prevAurTag].join("\0")).digest("hex"));
    assert.equal(verify(rows).cryptographicallyValid, true);
  });
  it("requires a separately supplied exact snapshot pin for complete verification", () => {
    const rows = []; append(rows); append(rows);
    const unanchored = verify(rows);
    assert.equal(unanchored.verdict, "verified-unanchored"); assert.equal(unanchored.completeForPinnedSnapshot, false);
    assert.equal(verifyAurBundle(bundle(rows), config(), unanchored.snapshotDigest).completeForPinnedSnapshot, true);
  });
  it("verifies rotation using current plus retired keys, including legacy v1", () => {
    const rows = []; append(rows, { version: 1 }); append(rows); append(rows, { key: B, keyId: "second" });
    const rotated = keyConfiguration({ currentKey: B, currentKeyId: "second", retired: [{ keyId: "legacy", key: A }] });
    assert.equal(verify(rows, rotated).verifiedCount, 3);
    assert.equal(authenticReceipt(rows[0], rotated), "verified");
    const missing = verify(rows, keyConfiguration({ currentKey: B, currentKeyId: "second" }));
    assert.equal(missing.verdict, "historical-gaps"); assert.equal(missing.missingKeyCount, 2);
  });
  it("binds unsigned retained history without retroactively authenticating it", () => {
    const rows = []; append(rows, { version: 1, key: null }); append(rows); append(rows);
    const result = verify(rows);
    assert.equal(result.verdict, "historical-gaps"); assert.equal(result.cryptographicallyValid, false);
    assert.equal(result.authenticatedSuffixFromSerial, 2); assert.equal(result.authenticatedSuffixCount, 2);
    assert.equal(result.historicalSnapshotsVerified, 1);
    assert.equal(verifyAurBundle(bundle(rows), config(), result.snapshotDigest).authenticatedSuffixForPinnedSnapshot, true);
    rows[0].actor = "altered@example.invalid";
    assert.equal(verify(rows).verdict, "invalid");
  });
  it("binds an unsigned gap in versioned history", () => {
    const rows = []; append(rows); append(rows, { key: null }); append(rows);
    assert.equal(verify(rows).authenticatedSuffixFromSerial, 3);
    rows[1].resourceId = "altered";
    assert.equal(verify(rows).verdict, "invalid");
  });
  it("rejects deletion, duplicates, reordering and a missing boundary", () => {
    const rows = []; append(rows); append(rows); append(rows);
    for (const altered of [[rows[0], rows[2]], [rows[0], rows[0], rows[2]], [rows[1], rows[0], rows[2]]])
      assert.equal(verify(altered).verdict, "invalid");
    const altered = structuredClone(rows); altered[0].prefixSnapshotDigest = null;
    assert.equal(verify(altered).verdict, "invalid");
  });
  it("detects tail removal against an external pin and refuses partial captures", () => {
    const rows = []; append(rows); append(rows); const pin = verify(rows).snapshotDigest;
    assert.equal(verifyAurBundle(bundle(rows.slice(0, 1)), config(), pin).verdict, "invalid");
    const partial = bundle(rows); partial.capture.complete = false;
    assert.equal(verifyAurBundle(partial, config(), pin).completeForPinnedSnapshot, false);
    partial.capture.complete = true; partial.capture.totalCount++;
    assert.equal(verifyAurBundle(partial, config(), pin).verdict, "invalid");
  });
  it("rejects tampering of each v2 sealed field", () => {
    const rows = []; append(rows);
    for (const [field, value] of Object.entries({ actor: "other", eventType: "admin_action", resourceId: "other",
      actionSummaryHash: sha256("other"), outcome: "failure", issuedAt: "2026-11-12T13:00:00.000Z",
      keyId: "other", previousCommitment: sha256("other"), prefixSnapshotDigest: sha256("other"), aurSerial: 2 })) {
      const altered = structuredClone(rows); altered[0][field] = value;
      const result = verify(altered); assert.equal(result.completeForPinnedSnapshot, false, field);
      assert.ok(result.errors.length || result.missingKeyCount, field);
    }
  });
  it("rejects unknown formats, ambiguous legacy NUL payloads and format downgrades", () => {
    const rows = []; append(rows); append(rows, { version: 1 });
    assert.equal(verify(rows).verdict, "invalid");
    rows[0].formatVersion = 3; assert.equal(verify(rows).verdict, "invalid");
    const legacy = []; append(legacy, { version: 1 }); legacy[0].actor += "\0";
    assert.equal(verify(legacy).verdict, "invalid");
  });
  it("never substitutes retired material for the current signing key", () => {
    const keys = keyConfiguration({ retired: [{ keyId: "legacy", key: A }] });
    assert.equal(keys.currentKey, null);
    assert.throws(() => keyConfiguration({ currentKey: A, retired: [{ keyId: "legacy", key: B }] }));
    assert.throws(() => configurationFromEnvironment({ COMPLIANCE_RECEIPT_KEY_RING: '{"secret":"not printed"}' }));
    assert.throws(() => configurationFromEnvironment({ COMPLIANCE_RECEIPT_KEY_RING: "not-json" }));
  });
  it("checks exact API preimages and source fields, not just receipt labels", () => {
    const details = { schema: "gp.api-audit.v2", requestId: "fixture", method: "GET", resource: "/fixture",
      statusCode: 200, latencyMs: 1, outcome: "success" };
    const rows = []; append(rows, { resourceId: "api-audit:1", actionSummaryHash: sha256(canonical(details)) });
    const input = bundle(rows);
    input.events = [{ id: 1, userEmail: "fixture@example.invalid", method: "GET", path: "/fixture", statusCode: 200,
      latencyMs: 1, metadata: { requestId: "fixture", audit: details, receiptPreimage: details } }];
    assert.equal(verifyAurBundle(input, config()).apiBindingsChecked, 1);
    input.events[0].path = "/changed";
    assert.equal(verifyAurBundle(input, config()).verdict, "invalid");
    input.events = []; assert.equal(verifyAurBundle(input, config()).missingSourceCount, 1);
  });
  it("does not treat an empty archive as verification", () => { assert.equal(verify([]).verdict, "empty"); });
  it("verifies v3 interrupted observations only as partial, null-status source bindings", () => {
    const check = change => {
      const details = { schema: "gp.api-audit.v3", requestId: "interruption", method: "POST", resource: "/fixture",
        statusCode: null, latencyMs: 1, outcome: "partial", completion: "interrupted",
        startedAt: "2026-11-16T12:00:00Z", terminalAt: "2026-11-16T12:00:00.001Z", ...change };
      const rows = [];
      const receipt = append(rows, { resourceId: "api-audit:1", actionSummaryHash: sha256(canonical(details)) });
      receipt.outcome = details.outcome; receipt.aurTag = receiptMac(receipt, A);
      const input = bundle(rows);
      input.events = [{ id: 1, userEmail: receipt.actor, method: details.method, path: details.resource,
        statusCode: details.statusCode, latencyMs: details.latencyMs,
        metadata: { requestId: details.requestId, collection: details.completion === "interrupted"
          ? "api-response-interrupted" : "api-response-completed", audit: details, receiptPreimage: details } }];
      return verifyAurBundle(input, config());
    };
    assert.equal(check({}).apiBindingsChecked, 1);
    for (const change of [{ outcome: "success" }, { statusCode: 200 }, { completion: "other" },
      { startedAt: "unobserved" }, { terminalAt: null }, { latencyMs: -1 }, { latencyMs: 1.5 },
      { completion: "completed", outcome: "success" }]) {
      assert.equal(check(change).verdict, "invalid", JSON.stringify(change));
    }
    assert.equal(check({ completion: "completed", outcome: "success", statusCode: 204 }).apiBindingsChecked, 1);
    assert.equal(check({ completion: "completed", outcome: "failure", statusCode: 503 }).apiBindingsChecked, 1);
    assert.equal(check({ completion: "completed", outcome: "success", statusCode: 99 }).verdict, "invalid");
  });
});

describe("offline command", () => {
  it("runs without network/dependencies, uses private files, returns nonzero for gaps, and never prints keys", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "aur-offline-"));
    try {
      const rows = []; append(rows);
      const bundleFile = path.join(directory, "bundle.json"), keyFile = path.join(directory, "keys.json");
      fs.writeFileSync(bundleFile, JSON.stringify(bundle(rows)), { mode: 0o600 });
      fs.writeFileSync(keyFile, JSON.stringify({ currentKey: A }), { mode: 0o600 });
      const cli = path.resolve("scripts/offline/verify-aur.mjs");
      const invoke = (extra = [], executable = cli) => spawnSync(process.execPath,
        [executable, "--bundle", bundleFile, "--keys", keyFile, ...extra], { encoding: "utf8" });
      assert.equal(invoke().status, 2);
      const args = ["--expected-snapshot", verify(rows).snapshotDigest];
      const success = invoke(args); assert.equal(success.status, 0, success.stderr);
      assert.equal(JSON.parse(success.stdout).qualifiedForRequestedScope, true);
      assert.ok(!success.stdout.includes(A));
      const linked = path.join(directory, "verify.mjs"); fs.symlinkSync(cli, linked);
      assert.equal(invoke(args, linked).status, 0);
      fs.chmodSync(keyFile, 0o644); const denied = invoke(args); assert.equal(denied.status, 1);
      assert.ok(!denied.stderr.includes(A)); assert.equal(denied.stdout, "");
      fs.chmodSync(keyFile, 0o600);
      const linkKey = path.join(directory, "linked-key.json"); fs.symlinkSync(keyFile, linkKey);
      assert.equal(spawnSync(process.execPath, [cli, "--bundle", bundleFile, "--keys", linkKey]).status, 1);
    } finally { fs.rmSync(directory, { recursive: true, force: true }); }
  });
});
