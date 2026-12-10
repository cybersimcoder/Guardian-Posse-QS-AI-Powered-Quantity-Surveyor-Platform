import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { REVIEW_FILES, reviewJacobHubUpdate } from "./review-jacob-hub-update.mjs";

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "jacob-update-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const file of REVIEW_FILES) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), `source: ${file}`);
  }
  return root;
}

test("binds selected source bytes without claiming release or native acceptance", t => {
  const root = fixture(t);
  const report = reviewJacobHubUpdate(root);
  assert.equal(report.sourceObservationComplete, true);
  assert.deepEqual(JSON.parse(report.fingerprintPreimage), report.files);
  assert.equal(report.sourceFingerprint, createHash("sha256").update(report.fingerprintPreimage).digest("hex"));
  assert.equal(report.productionReady, false);
  assert.equal(report.activationAuthorized, false);
  assert.ok(Object.values(report.effects).every(value => value === false));
  assert.equal(report.gates.releaseContentReview, "NOT_VERIFIED_REQUIRES_COMPLETE_STAGED_CONTENT_CHECK");
  assert.deepEqual(report, reviewJacobHubUpdate(root));
  fs.appendFileSync(path.join(root, REVIEW_FILES[0]), " changed");
  assert.notEqual(report.sourceFingerprint, reviewJacobHubUpdate(root).sourceFingerprint);
});

test("missing inputs and oversized inputs remain explicit", t => {
  const root = fixture(t);
  fs.unlinkSync(path.join(root, REVIEW_FILES[0]));
  fs.truncateSync(path.join(root, REVIEW_FILES[1]), 4 * 1024 * 1024 + 1);
  const report = reviewJacobHubUpdate(root);
  assert.equal(report.sourceObservationComplete, false);
  assert.equal(report.files[0].status, "MISSING_OR_UNREADABLE");
  assert.equal(report.files[1].status, "NOT_CAPTURED");
});

test("does not read linked source, private configuration or proposal contents", t => {
  const root = fixture(t);
  const secret = "DO_NOT_READ_OR_EMIT_PRIVATE_CONFIGURATION";
  const privateFile = path.join(root, ".env.offline");
  fs.writeFileSync(privateFile, secret);
  fs.unlinkSync(path.join(root, REVIEW_FILES[0]));
  fs.symlinkSync(privateFile, path.join(root, REVIEW_FILES[0]));
  fs.mkdirSync(path.join(root, "darpa"));
  fs.writeFileSync(path.join(root, "darpa", "proposal.md"), secret);
  const report = reviewJacobHubUpdate(root);
  assert.equal(report.files[0].status, "NOT_CAPTURED");
  assert.equal(report.legacyInputStates[0].state, "PRESENT_REVIEW_REQUIRED");
  assert.ok(!JSON.stringify(report).includes(secret));
  assert.equal(fs.readFileSync(privateFile, "utf8"), secret);
  assert.equal(fs.readFileSync(path.join(root, "darpa", "proposal.md"), "utf8"), secret);
});

test("an absent top-level legacy directory is not a release-content pass", t => {
  const root = fixture(t);
  fs.mkdirSync(path.join(root, "nested", "darpa"), { recursive: true });
  const report = reviewJacobHubUpdate(root);
  assert.equal(report.legacyInputStates[0].state, "ABSENT_OBSERVED");
  assert.match(report.gates.releaseContentReview, /^NOT_VERIFIED/);
  assert.equal(report.activationAuthorized, false);
});

test("refuses source through symlinked parents", t => {
  const root = fixture(t);
  const original = path.join(root, "desktop");
  const renamed = path.join(root, "retained-desktop");
  fs.renameSync(original, renamed);
  fs.symlinkSync(renamed, original);
  const report = reviewJacobHubUpdate(root);
  assert.equal(report.sourceObservationComplete, false);
  assert.ok(report.files.filter(file => file.file.startsWith("desktop/")).every(file => file.status === "NOT_CAPTURED"));
});
