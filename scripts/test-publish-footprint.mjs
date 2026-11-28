#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { compressSource, PUBLISH_IGNORE_RULES, scanWorkspace } from "./publish-footprint.mjs";

const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "publish-footprint-"));
const write = (relative, content) => {
  const file = path.join(workspace, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};
try {
  write("artifacts/api-server/dist/index.mjs", "runtime");
  write("artifacts/demo/src/App.tsx", "source");
  write("artifacts/demo/dist/app.js", "generated");
  write("desktop/lsoa-agent/release/app.zip", "release");
  write("desktop/lsoa-agent/release/linux-unpacked/app", "staging");
  write("node_modules/pkg/index.js", "dependency");
  write("screenshots/approved.png", "data");
  write(".cache/tool.bin", "cache");
  write("generated-artifacts/review/nested/dependency.js", "workspace-only build copy");
  write("coverage/root-level.bin", "root coverage");
  write(".agents/outputs/retained-report.json", "historical evidence stays local");
  write(".agents/skills/explain-governance-records/SKILL.md", "runtime skill source stays");
  write("nested/.agents/outputs/not-root.json", "anchored rule must not hide unrelated source");
  write("artifacts/guardianposse-grid/public/field-toolkit/Guardian-Posse-Operator-Manual.html", "generated manual");
  write("docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md", "canonical manual source");
  write(".replitignore", `${PUBLISH_IGNORE_RULES.join("\n")}\n`);

  const report = scanWorkspace({ workspace });
  assert.ok(report.publishPayload.bytes >= 0);
  assert.ok(report.policy.publishIgnoreRules.includes("desktop/lsoa-agent/release/mac-arm64"));
  assert.equal(report.policy.ignoreFileVerified, true);
  assert.ok(report.policy.publishIgnoreRules.includes("/generated-artifacts/"));
  assert.equal(report.policy.compressionRoots.includes("screenshots"), true);
  assert.equal(report.publishPayload.byCategory["release-staging"].files, 1);
  assert.equal(report.excludedFromPublish.byCategory["release-staging"].files, 1);
  assert.equal(report.excludedFromPublish.files >= 4, true, "root-level coverage follows Dockerignore ** semantics");
  assert.equal(report.byArtifact[".agents"].files, 1, "Keep skill source, exclude internal report output");
  assert.equal(report.byArtifact.nested.files, 1, "Root-anchored exclusions cannot hide nested source");
  assert.equal(report.byArtifact.docs.files, 1, "Keep the canonical operator manual");
  assert.equal(report.byArtifact["artifacts/guardianposse-grid"], undefined, "Generated manual follows its real exclusion");
  const actualRules = fs.readFileSync(new URL("../.replitignore", import.meta.url), "utf8")
    .split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith("#")).sort();
  assert.deepEqual([...PUBLISH_IGNORE_RULES].sort(), actualRules, "Measure the actual committed publishing policy, not only a self-generated fixture");

  const archive = compressSource("screenshots", "tmp/workspace-archives/screenshots.tar.gz", { workspace });
  assert.equal(archive.source, "screenshots");
  assert.equal(archive.sourceRetained, true);
  assert.equal(typeof archive.sourceSha256, "string");
  assert.equal(fs.existsSync(path.join(workspace, "screenshots/approved.png")), true);
  assert.equal(spawnSync("tar", ["-tzf", path.join(workspace, archive.archive)], { encoding: "utf8" }).status, 0);
  const restore = fs.mkdtempSync(path.join(os.tmpdir(), "publish-footprint-restore-"));
  try {
    assert.equal(spawnSync("tar", ["-xzf", path.join(workspace, archive.archive), "-C", restore]).status, 0);
    assert.equal(fs.readFileSync(path.join(restore, "screenshots/approved.png"), "utf8"), "data");
  } finally {
    fs.rmSync(restore, { recursive: true, force: true });
  }
  assert.throws(
    () => compressSource("artifacts/api-server/src", "tmp/protected.tar.gz", { workspace }),
    /not an approved data root/,
  );
  assert.throws(
    () => compressSource("screenshots", "artifacts/api-server/dist/index.mjs", { workspace }),
    /must be under tmp\/workspace-archives/,
  );
  const danglingArchive = path.join(workspace, "tmp/workspace-archives/dangling.tar.gz");
  fs.symlinkSync(path.join(workspace, "outside-archive"), danglingArchive);
  assert.throws(
    () => compressSource("screenshots", "tmp/workspace-archives/dangling.tar.gz", { workspace }),
    /Refusing to overwrite existing archive/,
  );
  const manifestTarget = path.join(workspace, "tmp/workspace-archives/manifest-target.tar.gz");
  fs.symlinkSync(path.join(workspace, "outside-manifest"), `${manifestTarget}.manifest.json`);
  assert.throws(
    () => compressSource("screenshots", "tmp/workspace-archives/manifest-target.tar.gz", { workspace }),
    /Refusing to overwrite existing archive manifest/,
  );
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "publish-footprint-outside-"));
  try {
    fs.symlinkSync(outside, path.join(workspace, "screenshots/link"));
    assert.throws(
      () => compressSource("screenshots/link", "tmp/workspace-archives/link.tar.gz", { workspace }),
      /contains a symlink/,
    );
    fs.symlinkSync(outside, path.join(workspace, "tmp/workspace-archives/output-link"));
    assert.throws(
      () => compressSource("screenshots", "tmp/workspace-archives/output-link/archive.tar.gz", { workspace }),
      /contains a symlink/,
    );
  } finally {
    fs.rmSync(outside, { recursive: true, force: true });
  }
  process.stdout.write("publish footprint tests passed\n");
} finally {
  fs.rmSync(workspace, { recursive: true, force: true });
}
