/**
 * SOURCE / DEPENDENCY SBOM GENERATOR (CM supply-chain evidence)
 * ─────────────────────────────────────────────────────────────────────────────
 * Produces an SPDX 2.3 JSON inventory of the workspace's packages and their
 * INSTALLED dependency versions (read from node_modules), so the continuous
 * monitor's `sbom-freshness` check has a real artifact to gate on.
 *
 * HONESTY BOUNDARY — what kind of SBOM this is:
 *   * This is a SOURCE / dependency SBOM generated from the repo + node_modules.
 *     It is NOT the built-IMAGE SBOM. The authoritative production SBOM is the
 *     one `deploy/airgap/build-airgap.sh` produces with syft over the actual
 *     Docker image (which also captures OS packages and the exact runtime).
 *     This file records that provenance in `creationInfo.comment` so a reader is
 *     never misled about which artifact it describes.
 *   * Versions are the ones RESOLVED in node_modules at generation time; a
 *     dependency that is declared but not installed is listed with its declared
 *     range and marked `installed:false` in the package comment.
 */

import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";

interface PkgJson {
  name?: string;
  version?: string;
  dependencies?: Record<string, string>;
}

export interface SbomPackage {
  SPDXID: string;
  name: string;
  versionInfo: string;
  downloadLocation: string;
  filesAnalyzed: false;
  comment?: string;
}

export interface SourceSbom {
  spdxVersion: "SPDX-2.3";
  dataLicense: "CC0-1.0";
  SPDXID: "SPDXRef-DOCUMENT";
  name: string;
  documentNamespace: string;
  creationInfo: {
    created: string;
    creators: string[];
    comment: string;
  };
  packages: SbomPackage[];
}

function readJson(file: string): PkgJson | null {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as PkgJson;
  } catch {
    return null;
  }
}

function spdxId(name: string): string {
  return "SPDXRef-Package-" + name.replace(/[^a-zA-Z0-9.]+/g, "-");
}

/** Resolve a dependency's installed version from the nearest node_modules. */
function installedVersion(rootDir: string, dep: string): string | null {
  const pj = readJson(path.join(rootDir, "node_modules", dep, "package.json"));
  return pj?.version ?? null;
}

function listWorkspacePackageDirs(rootDir: string): string[] {
  const dirs: string[] = [];
  for (const group of ["artifacts", "lib"]) {
    const base = path.join(rootDir, group);
    if (!existsSync(base)) continue;
    for (const entry of readdirSync(base, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const pjPath = path.join(base, entry.name, "package.json");
      if (existsSync(pjPath)) dirs.push(path.join(base, entry.name));
    }
  }
  return dirs;
}

/**
 * Build a source/dependency SBOM object for the workspace rooted at `rootDir`.
 * Pure with respect to its return value (reads the filesystem, no writes), so it
 * is unit-testable and deterministic given a fixed tree (modulo `created`).
 */
export function buildSourceSbom(
  rootDir: string,
  now: Date = new Date(),
): SourceSbom {
  const packages: SbomPackage[] = [];
  const seen = new Set<string>();

  const add = (name: string, version: string, comment?: string) => {
    const id = spdxId(name + "@" + version);
    if (seen.has(id)) return;
    seen.add(id);
    packages.push({
      SPDXID: id,
      name,
      versionInfo: version,
      downloadLocation: "NOASSERTION",
      filesAnalyzed: false,
      ...(comment ? { comment } : {}),
    });
  };

  for (const dir of listWorkspacePackageDirs(rootDir)) {
    const pj = readJson(path.join(dir, "package.json"));
    if (!pj?.name) continue;
    add(pj.name, pj.version ?? "0.0.0", "workspace package");
    for (const [dep, range] of Object.entries(pj.dependencies ?? {})) {
      if (range.startsWith("workspace:")) continue; // captured as its own pkg
      const resolved = installedVersion(rootDir, dep);
      add(
        dep,
        resolved ?? range,
        resolved ? "installed (node_modules)" : `declared range, installed:false`,
      );
    }
  }

  packages.sort((a, b) => a.name.localeCompare(b.name) || a.versionInfo.localeCompare(b.versionInfo));

  return {
    spdxVersion: "SPDX-2.3",
    dataLicense: "CC0-1.0",
    SPDXID: "SPDXRef-DOCUMENT",
    name: "verification-enclave-source-sbom",
    documentNamespace: `urn:kojie:sbom:source:${now.getTime()}`,
    creationInfo: {
      created: now.toISOString(),
      creators: ["Tool: enclave-source-sbom"],
      comment:
        "SOURCE / dependency SBOM generated from the repo + node_modules. " +
        "NOT the built-image SBOM — the authoritative production SBOM is " +
        "produced by deploy/airgap/build-airgap.sh (syft over the Docker image).",
    },
    packages,
  };
}

// CLI: write the SBOM to deploy/airgap/out/sbom.spdx.json (the path the monitor
// checks). Run via `pnpm --filter @workspace/api-server run enclave:sbom`.
const invokedDirectly = process.argv[1] && process.argv[1].endsWith("sbom.ts");
if (invokedDirectly) {
  const { writeFileSync, mkdirSync } = await import("node:fs");
  const rootDir = path.resolve(process.cwd(), "../..");
  const outDir = path.join(rootDir, "deploy", "airgap", "out");
  const outFile = path.join(outDir, "sbom.spdx.json");
  const sbom = buildSourceSbom(rootDir);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(outFile, JSON.stringify(sbom, null, 2) + "\n", "utf8");
  console.log(
    `[enclave-sbom] wrote ${outFile} — ${sbom.packages.length} packages (SOURCE/dependency SBOM; image SBOM = build-airgap.sh).`,
  );
}
