/** Read-only readiness check for validation prerequisites, not release admission. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { computeApiBuildInputDigest } from "../../artifacts/api-server/scripts/api-build-input-digest.ts";
import { sourceSbomInputDigest } from "../../artifacts/api-server/src/enclave/sbom.ts";
import { verifiedFrontendIdentity } from "../lib/pi-web-build-provenance.mjs";

const root = path.resolve(fileURLToPath(new URL("../../", import.meta.url)));
try {
  const recorded = fs.readFileSync(path.join(root, "artifacts/api-server/dist/build-inputs.sha256"), "utf8").trim();
  if (recorded !== computeApiBuildInputDigest(root)) throw new Error("API build inputs changed");
  for (const app of ["guardian-qs", "guardianposse-grid"]) verifiedFrontendIdentity(root, app);
  const sbom = JSON.parse(fs.readFileSync(path.join(root, "deploy/airgap/out/sbom.spdx.json"), "utf8"));
  const binding = sbom.creationInfo?.comment?.match(/SOURCE_INPUT_SHA256=([a-f0-9]{64})/)?.[1];
  if (!binding || binding !== sourceSbomInputDigest(root)) throw new Error("Source SBOM inputs changed");
  execFileSync(process.execPath, [path.join(root, "scripts/generate-sovereign-package-integrity.mjs"), "--check"],
    { cwd: root, stdio: "pipe" });
} catch (error) {
  if (!process.argv.includes("--quiet")) {
    const detail = error instanceof Error ? error.message : "Unknown readiness error";
    console.error(`Validation build evidence is missing or stale; prepare matching builds first. ${detail}`);
  }
  process.exit(10);
}
