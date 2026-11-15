import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {APPROVED_PROJECT_ID, auditPreparation, inspectLegacyPackaging, validateProfile} from "./fresh-cloud-preflight.mjs";

const root = path.resolve(import.meta.dirname, "../..");
const profile = JSON.parse(fs.readFileSync(path.join(root, "deploy/google-cloud/fresh-cloud-profile.json"), "utf8"));
const clone = () => structuredClone(profile);

test("selected boundary preserves the approved existing project, organization and billing", () => {
  assert.deepEqual(validateProfile(profile), []);
  assert.deepEqual(profile.destination.projectIds, [APPROVED_PROJECT_ID]);
  assert.equal(profile.reuseExistingProjects, true);
  assert.equal(profile.components.length, 11);
  assert.equal(profile.components.filter(c => c.kind === "web").length, 10);
});

for (const [field, value] of [
  ["dataPolicy", "cui"], ["organization", "new-separate"], ["billing", "new-separate"],
  ["reuseExistingProjects", false], ["includeNativeInstallers", true],
  ["allowLiveData", true], ["allowProductionPromotion", true],
  ["runtimeCandidate", "cloud-run"],
]) {
  test(`rejects unapproved boundary change: ${field}`, () => {
    const p = clone(); p[field] = value;
    assert.notEqual(validateProfile(p).length, 0);
  });
}

test("rejects the receiver and unrelated projects even when exclusions are manipulated", () => {
  for (const id of ["cpwe-ai-pcaas", "unapproved-cloud-project"]) {
    const p = clone(); p.destination.projectIds = [id]; p.excludedProjectIds = [];
    assert.notEqual(validateProfile(p).length, 0);
  }
});

test("rejects an empty destination rather than silently selecting another project", () => {
  const p = clone(); p.destination.projectIds = [];
  assert.notEqual(validateProfile(p).length, 0);
});

test("rejects an exclusion list that still denies the newly approved target", () => {
  const p = clone(); p.excludedProjectIds.push(APPROVED_PROJECT_ID);
  assert.notEqual(validateProfile(p).length, 0);
});

test("malformed exclusion metadata is rejected without throwing", () => {
  const p = clone(); p.excludedProjectIds = {};
  assert.notEqual(validateProfile(p).length, 0);
});

test("rejects unsafe, duplicate or untyped component declarations", () => {
  for (const component of [
    {directory: "../secrets", kind: "web"},
    {directory: "/etc", kind: "api"},
    {directory: "artifacts/guardian-qs", kind: "native"},
    {directory: "artifacts/guardian-qs", kind: "web"},
  ]) {
    const p = clone(); p.components.push(component);
    assert.notEqual(validateProfile(p).length, 0);
  }
});

test("rejects duplicate and malformed destination IDs", () => {
  for (const ids of [["new-test-proj", "new-test-proj"], ["x"], [false]]) {
    const p = clone(); p.destination.projectIds = ids;
    assert.notEqual(validateProfile(p).length, 0);
  }
});

test("legacy coverage comparison distinguishes missing from unselected frontends", () => {
  const results = inspectLegacyPackaging(
    "COPY --from=builder /app/artifacts/guardian-qs/dist/public /web\nCOPY --from=builder /app/artifacts/autospec/dist/public /autospec",
    "FROM node:24-alpine\nRUN pnpm@latest",
    "gcloud run deploy api --min-instances=0",
    profile.components,
  );
  const missing = results.find(r => r.code === "legacy-web-coverage-gap");
  assert.equal(missing.components.length, 9);
  assert.deepEqual(results.find(r => r.code === "legacy-extra-web-components").components, ["artifacts/autospec"]);
  assert.ok(results.some(r => r.code === "legacy-mutable-toolchain"));
  assert.ok(results.some(r => r.code === "legacy-serverless-pipeline"));
});

test("invalid profile cannot trigger source inspection or authorization", () => {
  const report = auditPreparation("/path-that-does-not-exist", {allowProductionPromotion: true});
  assert.equal(report.profileValid, false);
  assert.equal(report.status, "NOT_READY");
  assert.equal(report.deploymentAuthorized, false);
});

test("even complete local fixtures and supplied qualification labels do not grant admission", t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fresh-cloud-test-"));
  t.after(() => fs.rmSync(tmp, {recursive: true, force: true}));
  const p = clone();
  p.destination = {organizationId: "1234567890", billingAccountId: "test-only", projectIds: [APPROVED_PROJECT_ID]};
  p.qualification = {immutableSourcePin: "caller-claim", approvedSigningAuthority: "caller-claim",
    verifiedCloudReleaseDigest: "caller-claim", syntheticTargetAcceptanceReceipt: "caller-claim"};
  for (const c of p.components) {
    const dir = path.join(tmp, c.directory);
    fs.mkdirSync(path.join(dir, "dist/public"), {recursive: true});
    fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({name: "fixture", scripts: {build: "fixture"}}));
    fs.writeFileSync(path.join(dir, c.kind === "api" ? "dist/index.mjs" : "dist/public/index.html"), "fixture");
  }
  for (const f of ["Dockerfile.web", "Dockerfile.api", "cloudbuild.yaml"]) fs.writeFileSync(path.join(tmp, f), "");
  const before = JSON.stringify(p);
  const report = auditPreparation(tmp, p);
  assert.equal(JSON.stringify(p), before);
  assert.equal(report.inventory.length, 11);
  assert.ok(report.inventory.every(c => c.builtEntrypointPresent));
  assert.equal(report.status, "NOT_READY");
  assert.equal(report.deploymentAuthorized, false);
  assert.equal(report.signatureVerified, false);
  assert.ok(report.gaps.some(g => g.code === "signed-cloud-candidate-not-qualified"));
});

test("an entrypoint symlink escaping the checkout is not accepted", t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fresh-cloud-link-"));
  t.after(() => fs.rmSync(tmp, {recursive: true, force: true}));
  const p = clone(); p.components = [{directory: "artifacts/api-server", kind: "api"}];
  const dir = path.join(tmp, "artifacts/api-server");
  fs.mkdirSync(path.join(dir, "dist"), {recursive: true});
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({name: "fixture", scripts: {build: "fixture"}}));
  fs.symlinkSync(process.execPath, path.join(dir, "dist/index.mjs"));
  const report = auditPreparation(tmp, p);
  assert.equal(report.inventory[0].builtEntrypointPresent, false);
  assert.ok(report.gaps.some(g => g.code === "component-source-or-build-missing"));
});
