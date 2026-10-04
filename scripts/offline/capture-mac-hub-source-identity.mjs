import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const sourceFiles = [
  "scripts/offline/install-mac-hub.sh",
  "scripts/offline/verify-mac-hub-source-pin.sh",
  "artifacts/api-server/src/lib/guardianPosseRelay.ts",
  "artifacts/api-server/src/routes/fleet-ops.ts",
  "artifacts/guardian-qs/src/pages/FleetOpsPanel.tsx",
];

/** Read source metadata and allowlisted bytes; never execute application code. */
export function captureSourceIdentity({ root = process.cwd(), run = spawnSync,
  platform = process.platform, arch = process.arch } = {}) {
  root = fs.realpathSync(root);
  // Remove Git redirection/config injection without logging any environment.
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (key.startsWith("GIT_")) delete env[key];
  Object.assign(env, {
    GIT_OPTIONAL_LOCKS: "0", GIT_NO_REPLACE_OBJECTS: "1",
    GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_TERMINAL_PROMPT: "0",
  });
  // The Apple Git wrapper can request a toolchain install. Refuse that path
  // when developer tools are unavailable; never install tools as a capture.
  const toolsAvailable = platform !== "darwin" ||
    run("/usr/bin/xcode-select", ["-p"], { encoding: "utf8", timeout: 5000,
      stdio: ["ignore", "pipe", "pipe"] }).status === 0;
  const git = (args) => {
    if (!toolsAvailable) return null;
    const result = run("git", ["--no-pager", "-c", "core.fsmonitor=false",
      "-c", "core.hooksPath=/dev/null", ...args], {
      cwd: root, env, encoding: "utf8", timeout: 5000, maxBuffer: 262144,
      stdio: ["ignore", "pipe", "pipe"],
    });
    return result.status === 0 && !result.error && !result.signal ? result.stdout.trim() : null;
  };
  const top = git(["rev-parse", "--show-toplevel"]);
  let isRoot = false;
  try { isRoot = top !== null && fs.realpathSync(top) === root; } catch { /* Unknown remains unverified. */ }
  const candidate = isRoot ? git(["rev-parse", "--verify", "HEAD"]) : null;
  const sourceCommit = /^[a-f0-9]{40}(?:[a-f0-9]{24})?$/.test(candidate ?? "") ? candidate : null;
  const files = sourceFiles.map(file => {
    let sha256 = null;
    let status = "MISSING_OR_UNREADABLE";
    try {
      const location = path.join(root, file);
      const stat = fs.lstatSync(location);
      const resolved = fs.realpathSync(location);
      if (!stat.isFile() || !resolved.startsWith(root + path.sep) || stat.size > 4194304) {
        status = "NOT_CAPTURED";
      } else {
        sha256 = createHash("sha256").update(fs.readFileSync(location)).digest("hex");
        status = "BYTES_OBSERVED";
      }
    } catch { /* Do not expose paths, contents or operating-system errors. */ }
    return { file, status, sha256 };
  });
  return {
    schema: "gp.mac-hub.selected-source-identity.v1",
    capturedAt: new Date().toISOString(), collectorRuntime: { platform, arch },
    selectionScope: "operator-selected-directory-not-verified-running-process",
    gitRootVerified: isRoot, sourceCommit,
    sourceState: sourceCommit ? "COMMIT_OBSERVED_NOT_CLEAN_VERIFIED" : "GIT_IDENTITY_UNVERIFIED",
    files, inventoryScope: "five-allowlisted-source-files-only",
    localChanges: "NOT_INSPECTED", ignoredRuntimeAssets: "NOT_INSPECTED",
    // Avoid status/diff: repository clean filters can execute arbitrary code.
    gitStatusNotRun: "preserve-read-only-boundary-no-repository-filter-execution",
    runtimeSourceBinding: "UNVERIFIED", signature: "NOT_PROVIDED",
    authority: "OBSERVATION_ONLY", productionReady: false, missionStartReady: false,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length > 3) throw new Error();
    console.log(JSON.stringify(captureSourceIdentity({ root: process.argv[2] ?? process.cwd() }), null, 2));
  } catch {
    console.error("Source identity capture failed. No source, service, credential or Git reference was changed.");
    process.exitCode = 1;
  }
}