"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const crypto = require("node:crypto"), { execFileSync, spawnSync } = require("node:child_process");
const { stageSource } = require("./stage-mac-hub-governance-source.cjs");
const sha = b => crypto.createHash("sha256").update(b).digest("hex");
const blob = b => crypto.createHash("sha1").update(`blob ${b.length}\0`).update(b).digest("hex");
function fixture(extra = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-stage-test-"));
  fs.chmodSync(root, 0o700);
  const source = path.join(root, "fresh"), review = path.join(root, "review");
  fs.mkdirSync(source); fs.mkdirSync(review);
  const git = args => execFileSync("git", ["-c", "core.hooksPath=/dev/null",
    "-c", "core.fsmonitor=false", "-c", "commit.gpgSign=false",
    "-c", "core.excludesFile=/dev/null", "-c", "core.ignorecase=false",
    "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "-C", source, ...args]);
  git(["init", "-q"]);
  const dependencies = [];
  for (let n = 0; n < 15; n++) {
    const relative = `src/base-${n}.ts`, bytes = Buffer.from(`export const value${n} = 0;\n`);
    fs.mkdirSync(path.dirname(path.join(source, relative)), { recursive: true });
    fs.writeFileSync(path.join(source, relative), bytes);
    dependencies.push({ path: relative, sha256: sha(bytes), blob: blob(bytes) });
  }
  for (const [relative, bytes] of Object.entries(extra)) {
    fs.mkdirSync(path.dirname(path.join(source, relative)), { recursive: true });
    fs.writeFileSync(path.join(source, relative), bytes);
  }
  git(["add", "--force", "."]); git(["commit", "-qm", "Fixture"]);
  const pin = git(["rev-parse", "HEAD"]).toString().trim();
  const tree = git(["rev-parse", "HEAD^{tree}"]).toString().trim();
  const files = [], payload = [], patches = [];
  const save = (relative, bytes) => {
    bytes = Buffer.from(bytes);
    fs.mkdirSync(path.dirname(path.join(review, relative)), { recursive: true });
    fs.writeFileSync(path.join(review, relative), bytes);
    files.push({ path: relative, bytes: bytes.length, sha256: sha(bytes) });
  };
  save("verify-sources.cjs", fs.readFileSync(path.join(__dirname, "verify-mac-hub-local-governor-review.cjs")));
  for (let n = 0; n < 37; n++) {
    const relative = `src/payload-${n}.ts`;
    save("payload/" + relative, `export const payload${n} = true;\n`);
    payload.push({ path: relative, expectedBefore: "ABSENT" });
  }
  for (let n = 0; n < 4; n++) {
    const row = dependencies[n], after = Buffer.from(`export const value${n} = 1;\n`);
    const patchPath = `patches/change-${n}.patch`;
    save(patchPath, `diff --git a/${row.path} b/${row.path}\n--- a/${row.path}\n+++ b/${row.path}\n@@ -1 +1 @@\n-export const value${n} = 0;\n+export const value${n} = 1;\n`);
    patches.push({ target: row.path, patchPath, beforeSha256: row.sha256, candidateSha256: sha(after) });
  }
  for (let n = 0; n < 31; n++) save(`review/note-${n}.txt`, "Source fixture only.\n");
  const manifest = { schema: "gp.mac-hub.local-governor-source-review.v1",
    baseline: pin, productionReady: false, signature: "NOT_PROVIDED",
    files, payload, patches, baselineDependencies: dependencies };
  fs.writeFileSync(path.join(review, "manifest.json"), JSON.stringify(manifest));
  const options = { source, review, destination: path.join(root, "stage"),
    expectedPin: pin, expectedTree: tree,
    expectedManifestHash: sha(fs.readFileSync(path.join(review, "manifest.json"))) };
  return { root, source, review, git, options, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}
test("stages exact committed bytes, four patches and 37 new files, without working state", () => {
  const f = fixture({ "scripts/launch.sh": "#!/bin/sh\nexit 0\n" });
  try {
    fs.writeFileSync(path.join(f.source, ".env.offline"), "fixture-do-not-copy\n");
    fs.mkdirSync(path.join(f.source, "node_modules"));
    fs.writeFileSync(path.join(f.source, "node_modules", "fixture.txt"), "do-not-copy\n");
    const before = fs.readFileSync(path.join(f.source, "src/base-0.ts"));
    const report = stageSource(f.options);
    assert.equal(report.status, "SOURCE_STAGED_NOT_BUILT");
    assert.equal(report.productionReady, false);
    assert.equal(report.originalTrackedFiles, 16);
    assert.equal(report.nativeBuild, "NOT_RUN");
    assert.equal(report.newPayloadFiles, 37);
    assert.equal(report.patchedFiles, 4);
    const staged = report.sourceDirectory;
    assert.equal(fs.readFileSync(path.join(staged, "src/base-0.ts"), "utf8"), "export const value0 = 1;\n");
    assert.deepEqual(fs.readFileSync(path.join(f.source, "src/base-0.ts")), before);
    assert.equal(f.git(["rev-parse", "HEAD"]).toString().trim(), f.options.expectedPin);
    for (const item of [".git", ".env.offline", "node_modules"]) assert.ok(!fs.existsSync(path.join(staged, item)));
    assert.equal(fs.readFileSync(path.join(f.source, ".env.offline"), "utf8"), "fixture-do-not-copy\n");
    assert.equal(JSON.parse(fs.readFileSync(path.join(f.options.destination, "staging-receipt.json"))).status, report.status);
    assert.equal(sha(fs.readFileSync(path.join(f.options.destination, report.inventoryFile))), report.finalSourceInventorySha256);
    assert.throws(() => stageSource(f.options), /new separate destination/);
  } finally { f.cleanup(); }
});
test("refuses changed source, occupied new paths, wrong HEAD and tampered review before staging", () => {
  for (const kind of ["source", "payload", "head", "tree", "review", "verifier"]) {
    const f = fixture();
    try {
      if (kind === "source") fs.appendFileSync(path.join(f.source, "src/base-0.ts"), "// changed\n");
      if (kind === "payload") fs.writeFileSync(path.join(f.source, "src/payload-0.ts"), "// occupied\n");
      if (kind === "head") f.git(["commit", "--allow-empty", "-qm", "Different head"]);
      if (kind === "tree") f.options.expectedTree = "0".repeat(40);
      if (kind === "review") fs.appendFileSync(path.join(f.review, "payload/src/payload-0.ts"), "// changed\n");
      if (kind === "verifier") fs.appendFileSync(path.join(f.review, "verify-sources.cjs"), "// changed\n");
      assert.throws(() => stageSource(f.options));
      assert.ok(!fs.existsSync(f.options.destination), kind);
    } finally { f.cleanup(); }
  }
});
test("refuses existing, nested and symlink destinations, and linked source preimages", () => {
  for (const kind of ["existing", "nested", "parent-link", "broken-link", "source-link"]) {
    const f = fixture();
    try {
      if (kind === "existing") fs.mkdirSync(f.options.destination);
      if (kind === "nested") f.options.destination = path.join(f.source, "nested");
      if (kind === "parent-link") {
        fs.symlinkSync(f.root, path.join(f.root, "linked"));
        f.options.destination = path.join(f.root, "linked", "stage");
      }
      if (kind === "broken-link") fs.symlinkSync(path.join(f.root, "missing"), f.options.destination);
      if (kind === "source-link") {
        fs.renameSync(path.join(f.source, "src/base-0.ts"), path.join(f.root, "base-copy"));
        fs.symlinkSync(path.join(f.root, "base-copy"), path.join(f.source, "src/base-0.ts"));
      }
      assert.throws(() => stageSource(f.options));
      assert.ok(!fs.existsSync(path.join(f.options.destination, "staging-receipt.json")));
    } finally { f.cleanup(); }
  }
});
test("tracked secret paths and case collisions are refused before staging", () => {
  for (const extra of [{ ".env": "fixture-only\n" },
    { "src/Case.ts": "a\n", "src/case.ts": "b\n" }]) {
    const f = fixture(extra);
    try {
      assert.throws(() => stageSource(f.options));
      assert.ok(!fs.existsSync(f.options.destination));
    } finally { f.cleanup(); }
  }
});
test("archive attribute substitutions never become an accepted source candidate", () => {
  const f = fixture({ ".gitattributes": "src/base-0.ts export-ignore\n" });
  try {
    assert.throws(() => stageSource(f.options), /archive omitted or added/);
    assert.ok(!fs.existsSync(path.join(f.options.destination, "staging-receipt.json")));
    assert.equal(JSON.parse(fs.readFileSync(path.join(f.options.destination, "staging-failed.json"))).status, "STAGING_FAILED");
    assert.throws(() => stageSource(f.options), /new separate destination/);
  } finally { f.cleanup(); }
});
test("partial clones and Git-tracked links are refused before creating a stage", () => {
  for (const kind of ["promisor", "link"]) {
    const f = fixture();
    try {
      if (kind === "promisor") f.git(["config", "remote.origin.promisor", "true"]);
      if (kind === "link") {
        fs.symlinkSync("base-0.ts", path.join(f.source, "src/link.ts"));
        f.git(["add", "--force", "."]);
        f.git(["commit", "-qm", "Link fixture"]);
        f.options.expectedPin = f.git(["rev-parse", "HEAD"]).toString().trim();
        f.options.expectedTree = f.git(["rev-parse", "HEAD^{tree}"]).toString().trim();
        const file = path.join(f.review, "manifest.json");
        const m = JSON.parse(fs.readFileSync(file));
        m.baseline = f.options.expectedPin;
        fs.writeFileSync(file, JSON.stringify(m));
        f.options.expectedManifestHash = sha(fs.readFileSync(file));
      }
      assert.throws(() => stageSource(f.options));
      assert.ok(!fs.existsSync(f.options.destination));
    } finally { f.cleanup(); }
  }
});
test("CLI refuses Linux without creating a destination", { skip: process.platform === "darwin" }, () => {
  const result = spawnSync(process.execPath, [path.join(__dirname, "stage-mac-hub-governance-source.cjs")], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Mac operator/);
});