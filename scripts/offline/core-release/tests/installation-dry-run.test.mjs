import test from "node:test";
import assert from "node:assert/strict";
import { buildReport, ROLES } from "../../dry-run-installation.mjs";

const input = {
  role: "machub", platform: "darwin", arch: "arm64", nodeVersion: "22.0.0",
  commit: "a".repeat(40), expectedCommit: "a".repeat(40), clean: true,
  missingFiles: [], missingDependencies: [], memoryGiB: 16, observations: [],
};
test("available prerequisites never certify or qualify native release", () => {
  const result = buildReport(input);
  assert.equal(result.status, "NOT_RELEASE_READY");
  assert.equal(result.installed, false);
  assert.equal(result.certified, false);
  assert.deepEqual(result.mutations, []);
  assert.equal(result.checks.find((x) => x.id === "signed-release-and-hardware-acceptance").status, "blocked");
  assert.equal(result.checks.find((x) => x.id === "agent-governance-evidence").status, "blocked");
});
test("source pin mismatch and field edits remain explicit blockers", () => {
  const result = buildReport({ ...input, expectedCommit: "b".repeat(40), clean: false });
  for (const id of ["source-commit", "clean-checkout"]) assert.equal(result.checks.find((x) => x.id === id).status, "blocked");
});
test("x64 cloud execution cannot be promoted to ARM64 Pi acceptance", () => {
  const result = buildReport({ ...input, role: "pi1", platform: "linux", arch: "x64" });
  assert.equal(result.checks.find((x) => x.id === "native-platform").status, "blocked");
});
test("dedicated SpiderClaw Pi remains distinct from existing roles", () => {
  assert.ok(ROLES.pi1 && ROLES.pi2 && ROLES["spiderclaw-pi"]);
  const result = buildReport({ ...input, role: "spiderclaw-pi", platform: "linux", memoryGiB: 2 });
  assert.equal(result.checks.find((x) => x.id === "memory-planning-floor").status, "blocked");
});
test("missing files, tools, and failed service probes are not silently passed", () => {
  const result = buildReport({ ...input, missingFiles: ["role-source"], missingDependencies: ["pnpm"], observations: [{ id: "hub-api", status: "blocked", detail: "denied" }] });
  for (const id of ["source-files", "dependencies", "hub-api"]) assert.equal(result.checks.find((x) => x.id === id).status, "blocked");
});
test("unknown roles cannot select a legacy installer implicitly", () => {
  assert.throws(() => buildReport({ ...input, role: "legacy-edge" }), /Unknown role/);
  assert.throws(() => buildReport({ ...input, role: "__proto__" }), /Unknown role/);
});