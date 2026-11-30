import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { frontendSnapshot } from "./lifecycle/managed-frontend.mjs";
import { makeFrontendTree } from "./fixtures/prebuilt-frontend-tree.mjs";
import { beginFrontendBuild, finishFrontendBuild } from "../lib/pi-web-build-provenance.mjs";

function fixture(run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp prebuilt identity "));
  try { return run(root, makeFrontendTree(root)); }
  finally { fs.rmSync(root, { recursive: true, force: true }); }
}
test("prebuilt admission verifies content, includes white-label entries and hides metadata", () => fixture((root, qs) => {
  const snapshot = frontendSnapshot(root);
  assert.equal(snapshot.files.has("index.html"), true);
  assert.equal(snapshot.files.has("brown-federal-demo/index.html"), true);
  assert.equal(snapshot.files.has("owner-access-build.json"), false);
  const source = path.join(qs, "src/app.ts");
  fs.utimesSync(source, new Date(0), new Date());
  assert.equal(frontendSnapshot(root).identity, snapshot.identity);
  fs.appendFileSync(source, "changed");
  assert.throws(() => frontendSnapshot(root), /stale/);
}));
test("missing records and modified compiled assets fail admission", () => fixture((root, qs) => {
  const asset = path.join(qs, "dist/public/assets/app.js");
  fs.appendFileSync(asset, "changed");
  assert.throws(() => frontendSnapshot(root), /stale/);
  fs.rmSync(path.join(qs, "dist/public/pi-web-build.json"));
  assert.throws(() => frontendSnapshot(root), /ENOENT/);
}));
test("a checksum-valid cloud or login-free build is not an authorized Windows auth profile", () => fixture((root, qs) => {
  for (const flags of [
    { authMode: "clerk", localOperatorAccess: "disabled" },
    { authMode: "local", localOperatorAccess: "loopback" },
  ]) {
    const build = beginFrontendBuild(root, "guardian-qs", "/");
    fs.writeFileSync(path.join(qs, "dist/public/owner-access-build.json"), JSON.stringify({
      schema: "gp.owner-access.frontend-build.v1", nodeEnv: "production", flags,
    }));
    finishFrontendBuild(root, build);
    assert.throws(() => frontendSnapshot(root), /LOCAL_AUTH_BUILD/);
  }
}));
test("compiled file symlinks are refused rather than served or re-sealed", () => fixture((root, qs) => {
  const asset = path.join(qs, "dist/public/assets/app.js");
  fs.unlinkSync(asset);
  fs.symlinkSync(path.join(qs, "src/app.ts"), asset);
  assert.throws(() => frontendSnapshot(root), /Symlink/);
}));

function consolidateSyntheticTools(root) {
  const canonical = path.join(root, "lib/jacob-kojie-tools");
  const original = path.join(root, "artifacts/kojie-tools");
  fs.mkdirSync(canonical, { recursive: true });
  fs.writeFileSync(path.join(canonical, "package.json"), '{"name":"synthetic-jacob-tools"}');
  fs.renameSync(path.join(original, "src"), path.join(canonical, "src"));
  fs.symlinkSync("../../lib/jacob-kojie-tools/src", path.join(original, "src"));
  fs.symlinkSync("../../artifacts/kojie-tools/public", path.join(canonical, "public"));
  return canonical;
}

test("consolidated source aliases bind real source and public asset bytes", () => fixture((root) => {
  const canonical = consolidateSyntheticTools(root);
  const build = beginFrontendBuild(root, "guardian-qs", "/");
  finishFrontendBuild(root, build);
  assert.ok(frontendSnapshot(root).identity);
  fs.appendFileSync(path.join(canonical, "src/app.ts"), "source changed");
  assert.throws(() => frontendSnapshot(root), /stale/);
}));

test("consolidation never admits a substituted public alias or arbitrary source symlink", () => fixture(root => {
  const canonical = consolidateSyntheticTools(root);
  fs.unlinkSync(path.join(canonical, "public"));
  fs.symlinkSync("../../artifacts/guardian-qs/public", path.join(canonical, "public"));
  assert.throws(() => beginFrontendBuild(root, "guardian-qs", "/"), /Unexpected Jacob public asset alias/);
  fs.unlinkSync(path.join(canonical, "public"));
  fs.symlinkSync("../../artifacts/kojie-tools/public", path.join(canonical, "public"));
  fs.symlinkSync("../package.json", path.join(canonical, "src/unexpected.json"));
  assert.throws(() => beginFrontendBuild(root, "guardian-qs", "/"), /Symlink/);
}));
