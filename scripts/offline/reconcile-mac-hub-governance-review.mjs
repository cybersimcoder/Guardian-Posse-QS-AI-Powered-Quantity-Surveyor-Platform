#!/usr/bin/env node
/** Workspace-only review preparation. Never reads or writes the physical Mac. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { spawnSync, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { patchLocalGateway } from "./prepare-mac-hub-local-governor-review.mjs";

const require = createRequire(import.meta.url);
const { verify } = require("./verify-mac-hub-local-governor-review.cjs");
export const API_APP = "artifacts/api-server/src/app.ts";
export const REPORTED_MAC_BLOB = "e1fefed038560aa68b38012be6709c1868941f07";
const BASE_BLOB = "3f7edc797bb619fc7641b54f9a5e3a069c598bbb";
export const EXCEPTION = String.raw`  // Local offline readiness probe exception: metadata-only GETs, never writes.
  if (req.method === "GET" &&
      /^\/(?:api|api-server\/api)\/(?:spiderclaw\/field\/status|log-agg\/install-readiness)\/?$/.test(req.originalUrl.split("?")[0])) {
    return next();
  }
`;
export const PRESERVED_CHANGED_PATHS = [
  ".nucleus/state/governed-compression-manifest.json",
  "artifacts/api-server/src/lib/offlineReadinessProbe.ts",
  "artifacts/guardianposse-grid/public/bridge/VeriGate-Bridge-Integration-Whitepaper.pdf",
  "artifacts/guardianposse-grid/public/field-toolkit/VG-HOW-001-VeriGate-Howto.pdf",
  "artifacts/guardianposse-grid/public/oscal/atombeam-cmmc-oscal.json",
  "artifacts/guardianposse-grid/public/testbed/nucleus-cmmc-mapping.pdf",
  "artifacts/guardianposse-grid/src/data/oscalExport.generated.json",
  "artifacts/guardianposse-grid/src/data/whitepaperSource.generated.json",
  "pnpm-lock.yaml",
  "scripts/offline/start.sh",
];
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
export function blob(text) {
  const bytes = Buffer.from(text);
  return crypto.createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}
export function reconstructMacApp(base) {
  if (blob(base) !== BASE_BLOB) throw Error("Pinned API baseline mismatch");
  const anchor = "  return (clerkMiddleware((req) => ({";
  if (base.split(anchor).length !== 3 || base.includes(EXCEPTION))
    throw Error("Expected exactly two original Clerk fallthroughs");
  const before = base.split(anchor).join(EXCEPTION + anchor);
  if (blob(before) !== REPORTED_MAC_BLOB) throw Error("Reconstruction does not match operator-reported hash");
  return before;
}
function sourcePatch(beforeFile, afterFile) {
  const result = spawnSync("git", ["diff", "--no-index", "--no-ext-diff", "--no-textconv",
    beforeFile, afterFile], { encoding: "utf8", maxBuffer: 1024 * 1024 });
  if (result.status !== 1) throw Error("Expected bounded API source diff");
  return result.stdout.split("\n").map(line =>
    line.startsWith("diff --git ") ? `diff --git a/${API_APP} b/${API_APP}` :
    line.startsWith("--- ") ? `--- a/${API_APP}` :
    line.startsWith("+++ ") ? `+++ b/${API_APP}` : line).join("\n");
}
export function reconcile({ prior, output }) {
  prior = fs.realpathSync(prior);
  output = path.resolve(output);
  if (output === prior || output.startsWith(prior + path.sep)) throw Error("Output must be separate from prior review");
  for (const file of [output, output + ".tar.gz", output + ".tar.gz.sha256"])
    if (fs.existsSync(file)) throw Error("Output already exists; refusing overwrite");
  verify(prior);
  const manifest = JSON.parse(fs.readFileSync(path.join(prior, "manifest.json")));
  if (manifest.baseline !== "66c163fe0898bf34fc20f5e7a13d394c2d1ff248")
    throw Error("Unexpected retained baseline");
  const before = reconstructMacApp(fs.readFileSync(path.join(prior, "review/API-app.baseline"), "utf8"));
  const candidate = patchLocalGateway(before);
  if (candidate.split(EXCEPTION).length !== 3)
    throw Error("Reconciliation lost Mac readiness exceptions");
  const touched = [...manifest.patches.map(row => row.target), ...manifest.payload.map(row => row.path)];
  if (PRESERVED_CHANGED_PATHS.some(file => touched.includes(file)))
    throw Error("Review would touch a preserved Mac path");
  fs.cpSync(prior, output, { recursive: true, errorOnExist: true, force: false });
  const save = (relative, bytes) => {
    fs.writeFileSync(path.join(output, relative), bytes, { mode: 0o600 });
    const entry = { path: relative, sha256: hash(Buffer.from(bytes)), bytes: Buffer.byteLength(bytes) };
    const index = manifest.files.findIndex(row => row.path === relative);
    if (index < 0) manifest.files.push(entry); else manifest.files[index] = entry;
  };
  const priorValidation = fs.readFileSync(path.join(prior, "validation.json"));
  save("review/prior-validation.json", priorValidation);
  save("review/API-app.baseline", before);
  save("review/API-app.candidate", candidate);
  const patch = sourcePatch(path.join(output, "review/API-app.baseline"), path.join(output, "review/API-app.candidate"));
  save("patches/API-app.patch", patch);
  const appPatch = manifest.patches.find(row => row.target === API_APP);
  appPatch.baselineBlob = blob(before);
  appPatch.beforeSha256 = hash(Buffer.from(before));
  appPatch.candidateSha256 = hash(Buffer.from(candidate));
  const dependency = manifest.baselineDependencies.find(row => row.path === API_APP);
  dependency.blob = blob(before);
  dependency.sha256 = hash(Buffer.from(before));
  const observation = {
    schema: "gp.mac-hub.operator-source-observation.v1",
    observedAt: new Date().toISOString(),
    basis: "Operator supplied Terminal output; no direct Mac access",
    baseline: manifest.baseline,
    reportedApiAppBlob: REPORTED_MAC_BLOB,
    apiAppReconstruction: "Exact Git blob match; two supplied GET-only exceptions",
    reportedMatchingPreimages: [
      "artifacts/guardian-qs/src/App.tsx",
      "artifacts/guardian-qs/src/lib/authContext.tsx",
      "artifacts/api-server/src/routes/index.ts",
      "lib/db/src/schema/index.ts",
    ],
    otherChangedPaths: PRESERVED_CHANGED_PATHS,
    otherChangedBytes: "NOT_OBTAINED_OR_MODIFIED",
    targetSourceCheck: "NOT_RUN",
    untrackedPaths: "PRESERVE; new-file absence must be checked on exact target",
  };
  save("review/mac-source-observation.json", JSON.stringify(observation, null, 2) + "\n");
  save("review/source-tools/reconcile-mac-hub-governance-review.mjs", fs.readFileSync(fileURLToPath(import.meta.url)));
  save("review/source-tools/test-reconcile-mac-hub-governance-review.mjs",
    fs.readFileSync(new URL("./test-reconcile-mac-hub-governance-review.mjs", import.meta.url)));
  manifest.status = "RECONCILED_SOURCE_REVIEW_CANDIDATE";
  manifest.reconciliation = {
    priorManifestSha256: hash(fs.readFileSync(path.join(prior, "manifest.json"))),
    priorReview: "Preserved unchanged; payload and three non-API patches retained byte-for-byte",
    macApiPreimageBlob: REPORTED_MAC_BLOB,
    preservedExceptions: 2,
    preservedChangedPaths: PRESERVED_CHANGED_PATHS,
    observation: "review/mac-source-observation.json",
    originalSourceTools: "Historical preparation provenance; do not use them to overwrite this reconciled preimage",
  };
  manifest.validation = {
    recordedIn: "validation.json", status: "PENDING_WORKSPACE_CHECKS",
    priorRecordedIn: "review/prior-validation.json",
    fullApiTypecheck: "NOT_RERUN; prior full check timed out",
    scope: "Reconstructed source and retained payload only; no native build or target check",
  };
  manifest.limitations.push(
    "The changed offlineReadinessProbe.ts, lockfile and startup bytes were not supplied; their native compatibility remains unverified",
    "No GlobalNav/Sidebar update, SpiderClaw runtime upgrade or all-product governance activation is included",
  );
  const notes = `# Reconciled Mac Hub governance source review

PREPARATION ONLY — unsigned source, not an installer, complete checkout, or latest full SpiderClaw release.
No mission is active. No apply, SQL-execution or service-control commands are provided.

## Reconciliation

The API before-snapshot was reconstructed from the retained baseline plus the
operator-supplied GET-only readiness exception at both Clerk fallthroughs.
Its Git blob exactly matches the operator-reported ${REPORTED_MAC_BLOB}.
The candidate preserves both exceptions and adds only the previously reviewed
local Governor gateway integration. Three other patches and all 31 payload files
are retained byte-for-byte from the previous source review.

All ten other reported content-changed paths, including Nucleus state, startup,
lockfile, readiness-probe source and generated documents, are outside the patch
and payload inventory. Untracked runtime state and backups must also stay untouched.
Their bytes have not been collected; absence from this review is not validation.

The frontend App patch adds the import and /hub-governance route. It is not
installed, so the Mac's browser 404 is not yet resolved. Navigation updates made
later in the workspace are not part of this bounded baseline-relative package.

## What the review includes

The retained local-project registration UI, owner-scoped API and additive SQL
remain included FOR REVIEW ONLY. Registration receipts are not Governor execution,
signatures, enforcement, approval or compliance. No email-based ownership joins,
existing journal imports, login-provider replacement or account migration.
This is not a route-only fix; backend and schema approval are separate gates.

## Read-only checks after separately authorized private transfer

Compare the archive checksum with the separately supplied checksum.
A checksum is not a signature or independent trust anchor.

    node verify-sources.cjs
    node verify-sources.cjs --target-source /Users/kojie/GuardianPosseHub

The second command checks exact source preimages and new-file absence only.
It stops on a mismatch. Do not force a patch or overwrite an occupied path.
It does not inspect the database, startup, running processes, held power
settings, models or actual served UI.

## Separate gates before cutover

1. Preserve the exact dirty source, untracked state, keys, receipts and backups.
2. Complete the target-source check; reconcile any further differences.
3. Review the Mac's changed readiness probe, startup and lockfile privately.
4. Review the actual database schema/catalog and recovery backup. Included
   CREATE IF NOT EXISTS SQL is not a compatibility check or execution approval.
5. Stage off the live directory and complete the full native build without
   replacing the working dependency set. This workspace did not run that build.
6. Separately approve exact source/schema publication and bounded restart with
   a verified recovery path. No pull/reset/clean, reinstall or dependency prune.
7. Verify existing login, owner boundaries, Nucleus visibility, probe behavior,
   source/UI freshness and approved disposable local-project tests on the Mac.

Original notes and validation are retained under review/ for provenance, not
fresh native evidence. Target verification, native acceptance, installation and
schema execution remain NOT_RUN/NOT_VERIFIED. Production readiness remains false.
`;
  save("review/prior-README.md", fs.readFileSync(path.join(prior, "README.md")));
  save("README.md", notes);
  save("validation.json", JSON.stringify({
    status: "PENDING_WORKSPACE_CHECKS", productionReady: false, signature: "NOT_PROVIDED",
    nativeAcceptance: "NOT_VERIFIED", nativeBuild: "NOT_RUN", targetSourceCheck: "NOT_RUN",
  }, null, 2) + "\n");
  fs.writeFileSync(path.join(output, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", { mode: 0o600 });
  verify(output);
  return { output, apiBeforeBlob: blob(before), exceptionsPreserved: 2, productionReady: false };
}
export function finalize(output, report) {
  if (fs.existsSync(output + ".tar.gz")) throw Error("Sealed review is immutable");
  if (report.status !== "SOURCE_CHECKS_PASSED" || report.productionReady !== false ||
      report.nativeAcceptance !== "NOT_VERIFIED" || report.signature !== "NOT_PROVIDED")
    throw Error("Validation must remain source-only");
  const bytes = Buffer.from(JSON.stringify(report, null, 2) + "\n");
  const manifestPath = path.join(output, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath));
  fs.writeFileSync(path.join(output, "validation.json"), bytes, { mode: 0o600 });
  Object.assign(manifest.files.find(row => row.path === "validation.json"), { sha256: hash(bytes), bytes: bytes.length });
  manifest.validation.status = report.status;
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", { mode: 0o600 });
  verify(output);
  const archive = output + ".tar.gz";
  if (fs.existsSync(archive + ".sha256")) throw Error("Checksum destination already exists");
  execFileSync("tar", ["-czf", archive, "-C", path.dirname(output), path.basename(output)], { timeout: 30000 });
  fs.chmodSync(archive, 0o600);
  const digest = hash(fs.readFileSync(archive));
  fs.writeFileSync(archive + ".sha256", `${digest}  ${path.basename(archive)}\n`, { flag: "wx", mode: 0o600 });
  return { archive, sha256: digest, signature: "NOT_PROVIDED", productionReady: false };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.length !== 4 || args[0] !== "--prior" || args[2] !== "--output")
      throw Error("Usage: --prior <retained-review-directory> --output <new-private-directory>");
    console.log(JSON.stringify(reconcile({ prior: args[1], output: args[3] }), null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}