// Read-only preparation gate. This does not sign, approve or repair evidence.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { computeApiBuildInputDigest } from "../../artifacts/api-server/scripts/api-build-input-digest.ts";
import { checkSbomFreshness } from "../../artifacts/api-server/src/enclave/monitor.ts";
import { verifiedFrontendIdentity } from "../lib/pi-web-build-provenance.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
try {
  const marker = readFileSync(path.join(root, "artifacts/api-server/dist/build-inputs.sha256"), "utf8").trim();
  if (!/^[a-f0-9]{64}$/.test(marker) || marker !== computeApiBuildInputDigest(root)) {
    throw new Error("API source inputs require a fresh build");
  }
  const sbom = checkSbomFreshness(30, path.join(root, "deploy/airgap/out/sbom.spdx.json"), root);
  if (sbom.status !== "pass") throw new Error(`Source SBOM requires preparation: ${sbom.detail}`);
  for (const app of ["guardian-qs", "guardianposse-grid"]) verifiedFrontendIdentity(root, app);
  execFileSync(process.execPath, ["scripts/generate-sovereign-package-integrity.mjs", "--check"], {
    cwd: root, stdio: "inherit",
  });
  console.log("Release validation inputs match current source, dependencies and outputs; not release signing or hardware acceptance.");
} catch (error) {
  console.error(`Release validation preparation required: ${error.message}`);
  process.exitCode = 1;
}
