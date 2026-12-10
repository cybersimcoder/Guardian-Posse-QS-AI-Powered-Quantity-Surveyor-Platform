import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { cleanupDeploymentArtifacts } from "./cleanup-deployment-artifacts.mjs";

test("removes isolated generated directories and tolerates missing glob matches", () => {
  const root = mkdtempSync(path.join(tmpdir(), "deploy-cleanup-test-"));
  try {
    const target = path.join(root, "generated");
    mkdirSync(target);
    writeFileSync(path.join(target, "artifact"), "fixture");
    cleanupDeploymentArtifacts([target, path.join(root, "desktop/*/dist")]);
    assert.equal(existsSync(target), false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("uses bounded filesystem retries for every cleanup target", () => {
  const calls = [];
  cleanupDeploymentArtifacts([".cache", ".local"], {
    remove: (target, options) => calls.push({ target, options }),
  });
  assert.equal(calls.length, 2);
  for (const { options } of calls) {
    assert.deepEqual(options, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});

test("warns on a persistent optional-cache ENOTEMPTY and continues required cleanup", () => {
  const calls = [], warnings = [];
  cleanupDeploymentArtifacts([".cache", ".local"], {
    remove: target => {
      calls.push(target);
      if (target === ".cache") throw Object.assign(new Error("fixture race"), { code: "ENOTEMPTY" });
    },
    warn: warning => warnings.push(warning),
  });
  assert.deepEqual(calls, [".cache", ".local"]);
  assert.equal(warnings.length, 1);
});

test("required cleanup failures are never swallowed", () => {
  for (const target of ["attached_assets", ".local", "desktop/lsoa-agent/release/mac-arm64"]) {
    assert.throws(() => cleanupDeploymentArtifacts([target], {
      remove: () => { throw Object.assign(new Error("fixture failure"), { code: "ENOTEMPTY" }); },
    }), { code: "ENOTEMPTY" });
  }
});

test("cache permission and I/O errors remain fatal", () => {
  for (const code of ["EACCES", "EIO"]) {
    assert.throws(() => cleanupDeploymentArtifacts([".cache"], {
      remove: () => { throw Object.assign(new Error("fixture failure"), { code }); },
    }), { code });
  }
});

const config = readFileSync(new URL("../.replit", import.meta.url), "utf8");
const postBuild = config.match(/\[deployment\.postBuild\][\s\S]*?"(set -e;[^"\n]+)"\s*[,\]]/)?.[1];

for (const stageStatus of [0, 47]) {
  test(`configured postBuild preserves staging failure boundaries (stage exit ${stageStatus})`, () => {
    assert.ok(postBuild, "Configured postBuild command must be found");
    const root = mkdtempSync(path.join(tmpdir(), "deploy-postbuild-test-"));
    const marker = path.join(root, "attached_assets", "fixture");
    const dependency = path.join(root, "artifacts/api-server/node_modules/fixture/index.js");
    const buildDependency = path.join(root, "node_modules/build-only/index.js");
    const archive = path.join(root, "desktop/lsoa-agent/release/fixture.pkg");
    const candidate = path.join(root, "generated-artifacts/old-review/node_modules/fixture/index.js");
    const manifest = path.join(root, "generated-artifacts/signed-release/release-manifest.json");
    const internalReport = path.join(root, ".agents/outputs/retained-report.json");
    const manual = path.join(root, "docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md");
    const manualInput = path.join(root, "docs/offline-edition/FULL_HUB_INSTALL.md");
    const skill = path.join(root, ".agents/skills/explain-governance-records/SKILL.md");
    const evidence = path.join(root, "patent-filing/fixture.md");
    try {
      for (const file of [marker, dependency, buildDependency, archive, candidate, manifest,
        internalReport, manual, manualInput, skill, evidence]) {
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(file, "fixture");
      }
      mkdirSync(path.join(root, "scripts"));
      writeFileSync(path.join(root, "scripts/stage-api-production-runtime.sh"), `exit ${stageStatus}\n`);
      writeFileSync(path.join(root, "scripts/cleanup-deployment-artifacts.mjs"),
        readFileSync(new URL("./cleanup-deployment-artifacts.mjs", import.meta.url)));
      mkdirSync(path.join(root, "bin"));
      writeFileSync(path.join(root, "bin/pnpm"), "#!/bin/sh\nprintf fixture > store-prune-ran\n", { mode: 0o700 });
      const result = spawnSync("bash", ["-lc", `export PATH="$PWD/bin:$PATH"; ${postBuild}`], {
        cwd: root, encoding: "utf8",
      });
      assert.equal(result.status, stageStatus, result.stderr);
      assert.equal(existsSync(marker), stageStatus !== 0);
      assert.equal(existsSync(path.join(root, "store-prune-ran")), stageStatus === 0);
      assert.equal(existsSync(dependency), true, "Staged runtime dependencies must survive cleanup");
      assert.equal(existsSync(buildDependency), stageStatus !== 0,
        "Root build dependencies are removed only after successful production staging");
      assert.equal(existsSync(archive), true, "Final native media must survive cleanup");
      assert.equal(existsSync(candidate), stageStatus !== 0,
        "Disposable candidate dependencies must not remain in the published image");
      assert.equal(existsSync(manifest), stageStatus !== 0,
        "Workspace-only release staging is removed from the image only after successful production staging");
      assert.equal(existsSync(internalReport), stageStatus !== 0,
        "Internal reports leave only the production image, and only after staging succeeds");
      for (const protectedFile of [manual, manualInput, skill, evidence]) {
        assert.equal(existsSync(protectedFile), true, "Required documentation, skills and evidence survive image cleanup");
      }
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
}
