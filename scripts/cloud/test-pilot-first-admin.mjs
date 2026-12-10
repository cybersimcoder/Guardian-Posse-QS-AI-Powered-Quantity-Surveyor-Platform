import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { assess } from "./assess-pilot-first-admin.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const release = path.join(root, "generated-artifacts/gp-cloud-signing-candidate-20261114");
const assessment = path.join(root, "scripts/cloud/assess-pilot-first-admin.mjs");
const inventory = path.join(root, "generated-artifacts/pilot-readiness-review/static-inventory.json");

function authenticatedFixture() {
  const report = JSON.parse(fs.readFileSync(inventory, "utf8"));
  const app = spawnSync("tar", ["-xOf", path.join(release, "payloads/api-server.tar.gz"),
    "./dist/chunk-RQL3OHEU.mjs"], { maxBuffer: 10 * 1024 * 1024 });
  assert.equal(app.status, 0, app.stderr?.toString());
  return { report, app: app.stdout };
}

test("reverifies signed release and emits a fail-closed authorization assessment", () => {
  const temporary = fs.mkdtempSync(path.join(root, "generated-artifacts/auth-fixture-"));
  try {
    const output = path.join(temporary, "qualification.json");
    const result = spawnSync("node", [assessment, release, output], {
      cwd: root, encoding: "utf8", timeout: 120000, maxBuffer: 1024 * 1024,
    });
    assert.equal(result.status, 0, result.stderr);
    const report = JSON.parse(fs.readFileSync(output, "utf8"));
    assert.equal(report.status, "FIRST_ADMIN_AND_AUTH_COVERAGE_NOT_QUALIFIED");
    assert.equal(report.routes.length, 10);
    assert.equal(report.routes.find(route => route.path === "/platform/setup").handlerArguments, 1);
    assert.equal(report.routes.find(route => route.path === "/platform/users").handlerArguments, 3);
    assert.equal(report.observations.ownerAuthorizationEstablished, false);
    assert.equal(report.observations.publicSetupBypassIndependentOfLocalMode, true);
    assert.equal(report.observations.otherRoutesAuthorizationQualified, false);
    assert.equal(report.applicationStarted, false);
    assert.equal(report.schemaChanged, false);
    assert.equal(report.signedCodeExecuted, false);
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
});

test("changed source, route middleware, public bypass or claims never yield a qualified result", () => {
  const { report, app } = authenticatedFixture();
  const valid = assess(report, app);
  assert.equal(valid.status, "FIRST_ADMIN_AND_AUTH_COVERAGE_NOT_QUALIFIED");
  assert.throws(() => assess(report, Buffer.concat([app, Buffer.from("\n")])), /unverified/);
  for (const mutate of [
    r => { r.publisherSignatureVerified = false; },
    r => { r.applicationStarted = true; },
    r => { r.files.find(f => f.file === "dist/chunk-RQL3OHEU.mjs").sha256 = "0".repeat(64); },
    r => { r.files.find(f => f.file === "dist/chunk-RQL3OHEU.mjs")
      .routeDeclarations.find(route => route.path === "/platform/setup").handlerArguments = 2; },
    r => { r.files.find(f => f.file === "dist/chunk-RQL3OHEU.mjs")
      .routeDeclarations = r.files.find(f => f.file === "dist/chunk-RQL3OHEU.mjs")
        .routeDeclarations.filter(route => route.path !== "/platform/setup"); },
  ]) {
    const altered = structuredClone(report);
    mutate(altered);
    assert.throws(() => assess(altered, app));
  }
});

test("output file outside ignored directory is never created", () => {
  const result = spawnSync("node", [assessment, release, "/tmp/pilot-auth-qualification.json"], {
    cwd: root, encoding: "utf8", timeout: 20000, maxBuffer: 1024 * 1024,
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Output must be a new file inside ignored generated-artifacts/);
});
