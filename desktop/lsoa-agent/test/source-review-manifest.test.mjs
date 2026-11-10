import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.join(root, "docs/lsoa/source-review-manifest.json"), "utf8"));
const pack = JSON.parse(fs.readFileSync(path.join(root, manifest.baselinePack.path), "utf8"));
const sha = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const readable = text => text.replace(/[*`>]/g, "").replace(/\s+/g, " ");

// A deliberately fixed inventory, not directory discovery or an admission allowlist.
const inventory = new Set([
  "docs/offline-edition/LSOA_GOVERNANCE_CORPUS.md",
  "docs/nucleus-codec-position.md",
  "docs/compliance/spiderclaw-cmmc-operating-boundary.md",
  "docs/compliance/cmmc-readonly-pilot.md",
  "docs/security/nrc-cmmc-pre-decision-evidence-preflight.md",
  "docs/security/gp-engineering-math-connection-boundary.md",
  "research/sources/doe-nuclear-project-controls-source-register.md",
  "research/sources/gao-26-107820-doe-cleanup-cost-schedule.md",
]);

test("source-review inventory stays non-admitted and distinct from the runtime pack", () => {
  assert.equal(manifest.schema, "lsoa-source-review-v1");
  assert.equal(manifest.runtimeAdmission, false);
  assert.equal(pack.packVersion, manifest.baselinePack.packVersion);
  assert.equal(pack.packHash, manifest.baselinePack.packHash);
  assert.equal(pack.sources.length, manifest.baselinePack.sourceCount);
  assert.equal(manifest.candidates.length, 12);
  assert.equal(new Set(manifest.candidates.map(c => c.id)).size, manifest.candidates.length);
  assert.deepEqual(new Set(manifest.candidates.map(c => c.domain)),
    new Set(["gp-software", "cmmc", "nuclear", "project-controls"]));
  for (const candidate of manifest.candidates) {
    assert.equal(candidate.admitted, false, candidate.id);
    assert.equal(candidate.ownerReview, null, "Do not fabricate owner approval");
    assert.ok(["PENDING_OWNER_SELECTION", "BLOCKED_CONFLICT", "LOCATOR_ONLY"].includes(candidate.reviewStatus));
    assert.equal(candidate.distributionRights, "UNCONFIRMED");
    for (const field of ["title", "versionOrStatus", "provenance", "gap", "limitations", "classification"]) {
      assert.ok(candidate[field]?.trim(), `${candidate.id}: missing ${field}`);
    }
    assert.ok(!pack.sources.some(s => s.sourceId === candidate.id
      || (candidate.documentPath && s.documentPath === candidate.documentPath)),
    `${candidate.id} must not silently enter runtime context`);
  }
});

function verifySnapshot(candidate, bytes) {
  assert.equal(sha(bytes), candidate.documentSha256, `${candidate.id}: source drift requires renewed review`);
  assert.ok(readable(bytes.toString("utf8")).includes(readable(candidate.proposedExcerpt)),
    `${candidate.id}: proposed excerpt is not present in pinned document`);
}

test("local candidates bind exact bytes and literal excerpts without scanning repository material", () => {
  const seen = new Set();
  for (const candidate of manifest.candidates.filter(c => c.documentPath)) {
    assert.ok(inventory.has(candidate.documentPath), "Unknown path requires deliberate inventory review");
    assert.ok(!seen.has(candidate.documentPath), "Duplicate source path");
    seen.add(candidate.documentPath);
    assert.match(candidate.documentSha256, /^[a-f0-9]{64}$/);
    assert.ok(candidate.citation && candidate.proposedExcerpt);
    verifySnapshot(candidate, fs.readFileSync(path.join(root, candidate.documentPath)));
  }
  assert.deepEqual(seen, inventory);
});

test("changed document bytes and invented excerpts fail snapshot checks", () => {
  const candidate = manifest.candidates[0];
  const bytes = fs.readFileSync(path.join(root, candidate.documentPath));
  assert.throws(() => verifySnapshot(candidate, Buffer.concat([bytes, Buffer.from("\nchanged")])),
    /source drift requires renewed review/);
  assert.throws(() => verifySnapshot({ ...candidate, proposedExcerpt: "INVENTED EXCERPT NOT IN SOURCE" }, bytes),
    /proposed excerpt is not present/);
});

test("publisher locators do not pretend that source bytes or review exist", () => {
  const locators = manifest.candidates.filter(c => !c.documentPath);
  assert.equal(locators.length, 4);
  for (const candidate of locators) {
    assert.equal(candidate.reviewStatus, "LOCATOR_ONLY");
    assert.equal(new URL(candidate.sourceUrl).protocol, "https:");
    assert.equal(candidate.documentSha256, undefined);
    assert.equal(candidate.proposedExcerpt, undefined);
  }
  assert.equal(manifest.candidates.find(c => c.id === "gp-codec-historical-conflict").reviewStatus,
    "BLOCKED_CONFLICT");
});
