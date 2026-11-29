import crypto from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

export const API_BUILD_INPUTS = [
  "artifacts/api-server/src",
  "artifacts/api-server/build.ts",
  "artifacts/api-server/scripts/build-pi1-governance.ts",
  "scripts/spiderclaw-pi",
  "scripts/lib/pi-web-build-provenance.mjs",
  "scripts/lib/file-digest.mjs",
  "scripts/release-content-gate.py",
  "scripts/pi-telemetry/pi-fleet-agent.mjs",
  "scripts/pi-telemetry/install-pi-fleet-agent.sh",
  "native/gp-rtos-harness/Makefile",
  "native/gp-rtos-harness/FreeRTOSConfig.h",
  "native/gp-rtos-harness/README.md",
  "native/gp-rtos-harness/include",
  "native/gp-rtos-harness/src",
  "native/gp-rtos-harness/demo",
  "native/gp-rtos-harness/service",
  "native/vendor/freertos-kernel",
  "artifacts/api-server/package.json",
  "docs/defense/qualification-manifest.json",
  "lib",
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "tsconfig.base.json",
];
const RUNTIME_GENERATED_INPUTS = new Set([
  "artifacts/api-server/src/data/sovereign-package-manifest.json",
  "artifacts/api-server/src/data/sovereign-package-shared-runtime-integrity.json",
]);

function collectFiles(root: string, relativePath: string, found: string[]): void {
  const absolute = path.join(root, relativePath);
  if (!existsSync(absolute)) throw new Error(`Required API build input is missing: ${relativePath}`);
  const stat = statSync(absolute);
  if (stat.isFile()) {
    const normalized = relativePath.split(path.sep).join("/");
    // These are regenerated after the API build and loaded as runtime data,
    // not compiled into the esbuild graph. Their own integrity check governs
    // freshness without creating a build -> integrity -> stale-build cycle.
    if (!RUNTIME_GENERATED_INPUTS.has(normalized)) found.push(normalized);
    return;
  }
  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".cache" || entry.name.endsWith(".tsbuildinfo")) continue;
    collectFiles(root, path.join(relativePath, entry.name), found);
  }
}

export function computeApiBuildInputDigest(workspaceRoot: string): string {
  const files: string[] = [];
  for (const input of API_BUILD_INPUTS) collectFiles(workspaceRoot, input, files);
  files.sort();
  const digest = crypto.createHash("sha256");
  for (const file of files) {
    digest.update(file);
    digest.update("\0");
    digest.update(readFileSync(path.join(workspaceRoot, file)));
    digest.update("\0");
  }
  return digest.digest("hex");
}

export function assertApiBuildInputsUnchanged(workspaceRoot: string, initialDigest: string): void {
  if (computeApiBuildInputDigest(workspaceRoot) !== initialDigest) {
    throw new Error("API production inputs changed during the build; no freshness marker issued. Rebuild from stable reviewed sources.");
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const workspaceRoot = path.resolve(import.meta.dirname, "../../..");
  const actual = computeApiBuildInputDigest(workspaceRoot);
  const markerPath = path.join(workspaceRoot, "artifacts/api-server/dist/build-inputs.sha256");
  if (process.argv.includes("--check")) {
    if (!existsSync(markerPath)) {
      console.error("API build-input marker is missing; rebuild @workspace/api-server.");
      process.exit(1);
    }
    const recorded = readFileSync(markerPath, "utf8").trim();
    if (recorded !== actual) {
      console.error("API production inputs changed after dist was built; rebuild @workspace/api-server.");
      process.exit(1);
    }
    console.log(`API build-input fingerprint matches: ${actual}`);
  } else {
    console.log(actual);
  }
}