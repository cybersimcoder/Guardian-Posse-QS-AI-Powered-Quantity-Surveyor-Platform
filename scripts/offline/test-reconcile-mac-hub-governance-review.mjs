import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createRequire } from "node:module";
import { reconcile, reconstructMacApp, blob, EXCEPTION, REPORTED_MAC_BLOB,
  PRESERVED_CHANGED_PATHS, finalize } from "./reconcile-mac-hub-governance-review.mjs";
const require = createRequire(import.meta.url);
const { verify } = require("./verify-mac-hub-local-governor-review.cjs");
const prior = path.resolve(".local/exports/mac-hub-local-governor-source-review");
const base = fs.readFileSync(path.join(prior, "review/API-app.baseline"), "utf8");
const withOutput = fn => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-reconciled-review-"));
  try { return fn(path.join(root, "review")); }
  finally { fs.rmSync(root, { recursive: true, force: true }); }
};
test("reconstructed API source exactly matches reported Mac hash and both exceptions", () => {
  const before = reconstructMacApp(base);
  assert.equal(blob(before), REPORTED_MAC_BLOB);
  assert.equal(before.split(EXCEPTION).length, 3);
  assert.throws(() => reconstructMacApp(base + "\n"), /baseline mismatch/);
  assert.throws(() => reconstructMacApp(before), /baseline mismatch/);
});
test("reconciled review preserves prior bytes, payload, other patches and local exceptions", () => withOutput(output => {
  const priorManifest = fs.readFileSync(path.join(prior, "manifest.json"));
  reconcile({ prior, output });
  assert.deepEqual(fs.readFileSync(path.join(prior, "manifest.json")), priorManifest);
  assert.equal(verify(output).targetPreimages, "NOT_CHECKED");
  const m = JSON.parse(fs.readFileSync(path.join(output, "manifest.json")));
  assert.equal(m.productionReady, false);
  assert.equal(m.patches.find(r => r.target.endsWith("/src/app.ts")).baselineBlob, REPORTED_MAC_BLOB);
  const candidate = fs.readFileSync(path.join(output, "review/API-app.candidate"), "utf8");
  assert.equal(candidate.split(EXCEPTION).length, 3);
  assert.equal(candidate.match(/isLocalGovernorAuthPath\(req.originalUrl\)/g).length, 2);
  for (const row of m.payload)
    assert.deepEqual(fs.readFileSync(path.join(output, "payload", row.path)),
      fs.readFileSync(path.join(prior, "payload", row.path)));
  for (const row of m.patches.filter(r => !r.target.endsWith("/src/app.ts")))
    assert.deepEqual(fs.readFileSync(path.join(output, row.patchPath)), fs.readFileSync(path.join(prior, row.patchPath)));
  const touched = [...m.patches.map(r => r.target), ...m.payload.map(r => r.path)];
  assert.ok(PRESERVED_CHANGED_PATHS.every(p => !touched.includes(p)));
  assert.throws(() => reconcile({ prior, output }), /already exists/);
}));
test("read-only target check accepts exact reconstructed source and refuses a differing preimage", () => withOutput(output => {
  reconcile({ prior, output });
  const target = path.join(path.dirname(output), "synthetic-target");
  const m = JSON.parse(fs.readFileSync(path.join(output, "manifest.json")));
  const retainedRoots = [".local/mac-hub-governance-review/base", ".local/mac-hub-local-governor-review/base"];
  for (const row of m.baselineDependencies) {
    const file = path.join(target, row.path);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const bytes = row.path.endsWith("/src/app.ts")
      ? Buffer.from(reconstructMacApp(base))
      : fs.readFileSync(retainedRoots.map(root => path.join(root, row.path)).find(p => fs.existsSync(p)));
    fs.writeFileSync(file, bytes);
  }
  assert.equal(verify(output, target).targetPreimages, "CHECKED_SOURCE_ONLY");
  const payloadPath = path.join(target, m.payload[0].path);
  fs.mkdirSync(path.dirname(payloadPath), { recursive: true });
  fs.writeFileSync(payloadPath, "occupied");
  assert.throws(() => verify(output, target), /already exists/);
  fs.unlinkSync(payloadPath);
  fs.appendFileSync(path.join(target, "artifacts/api-server/src/app.ts"), "\n");
  assert.throws(() => verify(output, target), /preimage differs/);
}));
test("reconciler rejects nested outputs and byte-tampered inputs", () => withOutput(output => {
  assert.throws(() => reconcile({ prior, output: path.join(prior, "nested") }), /separate/);
  const copy = path.join(path.dirname(output), "tampered-prior");
  fs.cpSync(prior, copy, { recursive: true });
  fs.appendFileSync(path.join(copy, "review/API-app.baseline"), "\n");
  assert.throws(() => reconcile({ prior: copy, output }), /checksum mismatch/);
  assert.ok(!fs.existsSync(output));
}));
test("finalization cannot claim native acceptance or replace a sealed archive", () => withOutput(output => {
  reconcile({ prior, output });
  assert.throws(() => finalize(output, { status: "SOURCE_CHECKS_PASSED", productionReady: true }), /source-only/);
  const result = finalize(output, { status: "SOURCE_CHECKS_PASSED", productionReady: false,
    signature: "NOT_PROVIDED", nativeAcceptance: "NOT_VERIFIED", nativeBuild: "NOT_RUN" });
  const archive = fs.readFileSync(result.archive);
  assert.equal(verify(output).status, "REVIEW_SOURCE_BYTES_VERIFIED");
  assert.throws(() => finalize(output, {}), /immutable/);
  assert.deepEqual(fs.readFileSync(result.archive), archive);
}));