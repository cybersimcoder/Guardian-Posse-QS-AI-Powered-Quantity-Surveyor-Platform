import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { prepareFreshReview, FRESH_PIN, patchFreshGateway } from "./prepare-mac-hub-fresh-governance-review.mjs";
import { EXCEPTION } from "./reconcile-mac-hub-governance-review.mjs";

const require = createRequire(import.meta.url);
const { verify } = require("./verify-mac-hub-local-governor-review.cjs");
const prior = ".local/exports/mac-hub-automatic-verification-source-review";
const baselineDir = ".local/mac-hub-fresh-governance-review/base";
const observation = JSON.parse(fs.readFileSync(".local/mac-hub-fresh-governance-review/source-observation.json"));
const validation = { status: "SOURCE_CHECKS_PASSED", productionReady: false, nativeAcceptance: "NOT_VERIFIED" };
test("rebased review preserves payload and native bytes and all fresh source additions", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-fresh-review-"));
  try {
    const output = path.join(root, "review");
    prepareFreshReview({ prior, output, baselineDir, observation, validation });
    const m = JSON.parse(fs.readFileSync(path.join(output, "manifest.json")));
    assert.equal(m.baseline, FRESH_PIN);
    assert.equal(verify(output, baselineDir).targetPreimages, "CHECKED_SOURCE_ONLY");
    for (const row of m.payload)
      assert.deepEqual(fs.readFileSync(path.join(output, "payload", row.path)), fs.readFileSync(path.join(prior, "payload", row.path)));
    for (const name of fs.readdirSync(path.join(prior, "native-review")))
      assert.deepEqual(fs.readFileSync(path.join(output, "native-review", name)), fs.readFileSync(path.join(prior, "native-review", name)));
    const app = fs.readFileSync(path.join(output, "review/API-app.candidate"), "utf8");
    assert.equal(app.split(EXCEPTION).length, 3);
    assert.equal(app.split("isPublicOverwatchCatalogPath(req.method, req.originalUrl)").length, 3);
    const router = fs.readFileSync(path.join(output, "review/API-router.candidate"), "utf8");
    assert.ok(router.indexOf("router.use(localGovernorRouter)") < router.indexOf("router.use(protectedRouter)"));
    for (const expected of ["whiteLabelInstallationReceiptsRouter", "piComplianceIntelligenceRouter", "otcomplyReadObservationRouter"])
      assert.ok(router.includes(expected));
    const schema = fs.readFileSync(path.join(output, "review/DB-schema-index.candidate"), "utf8");
    for (const expected of ["otcomply-read-observations", "recruiting-scout-plans", "local-governor"])
      assert.ok(schema.includes(expected));
    // Actual application to disposable source bytes; never to a Mac or live source tree.
    const target = path.join(root, "synthetic");
    fs.cpSync(baselineDir, target, { recursive: true });
    for (const patch of m.patches) {
      const result = spawnSync("git", ["apply", path.join(output, patch.patchPath)], { cwd: target, encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
      const label = path.basename(patch.patchPath, ".patch");
      assert.deepEqual(fs.readFileSync(path.join(target, patch.target)), fs.readFileSync(path.join(output, `review/${label}.candidate`)));
    }
    const esbuild = createRequire(path.resolve("artifacts/api-server/package.json"))("esbuild");
    for (const patch of m.patches) {
      const label = path.basename(patch.patchPath, ".patch");
      assert.ok(esbuild.transformSync(fs.readFileSync(path.join(output, `review/${label}.candidate`), "utf8"),
        { loader: patch.target.endsWith(".tsx") ? "tsx" : "ts", format: "esm" }).code);
    }
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test("changed pin, incomplete tree and occupied payload stop before creating a review", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-fresh-refusal-"));
  try {
    for (const changed of [
      { ...observation, pin: "0".repeat(40) },
      { ...observation, treeComplete: false },
      { ...observation, entries: [...observation.entries, { path: "artifacts/guardian-qs/src/pages/HubGovernance.tsx" }] },
    ]) {
      const output = path.join(root, "refused");
      assert.throws(() => prepareFreshReview({ prior, output, baselineDir, observation: changed, validation }));
      assert.ok(!fs.existsSync(output));
    }
    assert.throws(() => patchFreshGateway("incompatible gateway"));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});