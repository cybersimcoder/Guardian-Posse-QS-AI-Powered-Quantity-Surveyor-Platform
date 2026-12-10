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

// One owner-approved exception, pinned independently so retirement cannot become
// a general-purpose missing-file bypass or silently rewrite historical provenance.
const retiredSource = {
  id: "gp-codec-historical-conflict",
  documentPath: "docs/nucleus-codec-position.md",
  documentSha256: "fcda691929c8b7eaebb6d3aebae8ee2666abadbdfa85f4ca565e1e062f7b4e41",
  citation: "Section 3, AtomBeam IP current state",
  proposedExcerpt: "Until AtomBeam delivers their SDK, there is zero AtomBeam IP in Guardian Posse's production value chain.",
};
const retirementReview = {
  decision: "APPROVED_HISTORICAL_TOMBSTONE",
  authority: "Authorized owner approval in the task conversation",
  approvalRecord: "docs/lsoa/source-review.md#historical-source-retirement",
  reason: "Historical conflicting source is absent from workspace HEAD; retain inventory provenance without restoring its contents.",
  bytesAvailable: false,
  scope: "Inventory retirement only; no source admission, hash refresh or installer-reference reapproval.",
};

function verifyLocalInventory(candidates, read = file => fs.readFileSync(path.join(root, file)),
  exists = file => fs.existsSync(path.join(root, file))) {
  const seen = new Set();
  for (const candidate of candidates) {
    if (candidate.id === retiredSource.id) {
      for (const [field, value] of Object.entries(retiredSource)) {
        assert.equal(candidate[field], value, `Historical ${field} must remain pinned`);
      }
      assert.equal(candidate.sourceDisposition, "RETIRED_SOURCE_TOMBSTONE");
      assert.deepEqual(candidate.retirementReview, retirementReview);
      assert.equal(candidate.reviewStatus, "BLOCKED_CONFLICT");
      assert.equal(candidate.admitted, false);
      assert.equal(candidate.ownerReview, null);
      assert.equal(exists(candidate.documentPath), false, "Retired source reappeared; requires owner review");
    } else {
      assert.equal(candidate.sourceDisposition, undefined, "Unknown source disposition requires owner review");
      assert.equal(candidate.retirementReview, undefined, "Unexpected retirement requires owner review");
    }
    if (!candidate.documentPath) continue;
    assert.ok(inventory.has(candidate.documentPath), "Unknown path requires deliberate inventory review");
    assert.ok(!seen.has(candidate.documentPath), "Duplicate source path");
    seen.add(candidate.documentPath);
    assert.match(candidate.documentSha256, /^[a-f0-9]{64}$/);
    assert.ok(candidate.citation && candidate.proposedExcerpt);
    if (candidate.id !== retiredSource.id) verifySnapshot(candidate, read(candidate.documentPath));
  }
  assert.deepEqual(seen, inventory);
  assert.equal(candidates.filter(c => c.id === retiredSource.id).length, 1);
}

test("local candidates bind exact bytes and excerpts, with one explicit historical tombstone", () => {
  verifyLocalInventory(manifest.candidates);
});

test("unexpectedly missing active sources still fail rather than becoming retired", () => {
  for (const candidate of manifest.candidates.filter(c => c.documentPath && c.id !== retiredSource.id)) {
    assert.throws(() => verifyLocalInventory(manifest.candidates, file => {
      if (file === candidate.documentPath) {
        const error = new Error(`Missing active source: ${file}`);
        error.code = "ENOENT";
        throw error;
      }
      return fs.readFileSync(path.join(root, file));
    }), { code: "ENOENT" });
  }
});

test("only the exact approved historical source can be retired, without refreshing its pins", () => {
  const change = (id, fields) => manifest.candidates.map(c => c.id === id ? { ...c, ...fields } : c);
  for (const candidate of manifest.candidates.filter(c => c.id !== retiredSource.id)) {
    assert.throws(() => verifyLocalInventory(change(candidate.id, {
      sourceDisposition: "RETIRED_SOURCE_TOMBSTONE", retirementReview,
    })), /Unknown source disposition/);
    assert.throws(() => verifyLocalInventory(change(candidate.id, { retirementReview })),
      /Unexpected retirement/);
  }
  for (const fields of [
    { sourceDisposition: undefined },
    { retirementReview: null },
    { documentPath: undefined },
    { documentSha256: "0".repeat(64) },
    { citation: "changed" },
    { proposedExcerpt: "changed" },
    { reviewStatus: "PENDING_OWNER_SELECTION" },
    { admitted: true },
    { ownerReview: "approved" },
  ]) {
    assert.throws(() => verifyLocalInventory(change(retiredSource.id, fields)));
  }
  assert.throws(() => verifyLocalInventory(manifest.candidates, undefined, () => true),
    /Retired source reappeared/);
  assert.throws(() => verifyLocalInventory(manifest.candidates.filter(c => c.id !== retiredSource.id)));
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
