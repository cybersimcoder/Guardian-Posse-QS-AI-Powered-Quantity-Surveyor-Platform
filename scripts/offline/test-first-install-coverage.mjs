import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { auditFirstInstall } from "./audit-first-install-coverage.mjs";

test("maintained critical-stack source coverage never means installation ready", () => {
  const report = auditFirstInstall();
  assert.equal(report.status, "SOURCE_COVERAGE_PASS", JSON.stringify(report.components));
  assert.equal(report.installationReady, false);
  assert.equal(report.components.length, 3);
  assert.ok(report.requiredTargetEvidence.includes("four_session_isabelle_kernel_and_smt"));
});

test("a fresh tree with missing components fails explicitly, without provisioning", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-first-install-"));
  try {
    const report = auditFirstInstall(root);
    assert.equal(report.status, "SOURCE_COVERAGE_FAILED");
    assert.equal(report.installationReady, false);
    assert.ok(report.components.every(component => component.gaps.length > 0));
    assert.deepEqual(fs.readdirSync(root), []);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test("links do not substitute for captured critical source", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-first-install-link-"));
  try {
    const directory = path.join(root, "artifacts/api-server/src/services");
    fs.mkdirSync(directory, { recursive: true });
    fs.symlinkSync(new URL("../../artifacts/api-server/src/services/verigateNativeEvidence.ts", import.meta.url),
      path.join(directory, "verigateNativeEvidence.ts"));
    const report = auditFirstInstall(root);
    assert.ok(report.components.find(c => c.component === "verigate_native_readback").gaps
      .includes("missing: artifacts/api-server/src/services/verigateNativeEvidence.ts"));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test("losing either browser-auth exception is a source regression", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-first-install-wiring-"));
  try {
    const empty = auditFirstInstall(root);
    const paths = new Set(empty.components.flatMap(c => c.gaps.map(g => g.match(/^(?:missing|wiring): ([^ ]+)/)?.[1]).filter(Boolean)));
    for (const relative of paths) {
      const destination = path.join(root, relative);
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.copyFileSync(new URL(`../../${relative}`, import.meta.url), destination);
    }
    assert.equal(auditFirstInstall(root).status, "SOURCE_COVERAGE_PASS");
    const app = path.join(root, "artifacts/api-server/src/app.ts");
    fs.writeFileSync(app, fs.readFileSync(app, "utf8").replace(
      "if (isNucleusFieldSignedPost(req.method, req.originalUrl)) return next();", ""));
    const report = auditFirstInstall(root);
    assert.equal(report.status, "SOURCE_COVERAGE_FAILED");
    assert.ok(report.components.find(c => c.component === "nucleus_signed_sessions").gaps.some(g => g.startsWith("wiring:")));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
