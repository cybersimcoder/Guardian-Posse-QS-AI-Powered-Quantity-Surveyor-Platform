#!/usr/bin/env node
// Source-only review. Never execute a candidate, inspect host state, or package it.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

export const REVIEW_FILES = Object.freeze([
  "artifacts/guardian-qs/src/components/JacobHubIdentity.tsx",
  "artifacts/guardian-qs/src/components/JacobHubIdentity.css",
  "artifacts/guardian-qs/src/assets/jacob-nuclear-landing.png",
  "artifacts/guardian-qs/src/pages/KojieHub.tsx",
  "artifacts/guardian-qs/src/pages/LsoaDashboard.tsx",
  "artifacts/guardian-qs/src/lib/hubUrl.ts",
  "desktop/lsoa-agent/src-main/hub-dashboard.ts",
  "desktop/lsoa-agent/src-renderer/hub-dashboard.js",
  "desktop/lsoa-agent/src-renderer/index.html",
  "desktop/lsoa-agent/src-renderer/app.js",
  "scripts/offline/stage-safe-update.sh",
  "scripts/offline/apply-update.sh",
  "docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md",
  "scripts/offline/review-jacob-hub-update.mjs",
]);
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

/** Fixed public-source allowlist only; no config, model, database or upload reads. */
export function reviewJacobHubUpdate(root) {
  const workspace = fs.realpathSync(root);
  const files = REVIEW_FILES.map(file => {
    try {
      const location = path.join(workspace, file);
      const stat = fs.lstatSync(location);
      // Refuse links in every path component, even links resolving inside root.
      if (!stat.isFile() || stat.size > 4 * 1024 * 1024 ||
          fs.realpathSync(location) !== location) return { file, status: "NOT_CAPTURED" };
      const bytes = fs.readFileSync(location);
      return { file, status: "BYTES_OBSERVED", bytes: bytes.length, sha256: sha256(bytes) };
    } catch {
      return { file, status: "MISSING_OR_UNREADABLE" };
    }
  });
  // Metadata presence only: do not read potentially sensitive proposal contents.
  const retiredInputs = [
    "darpa",
    "artifacts/guardianposse-grid/public/testbed/neurpac-cmmc-mapping.pdf",
    "artifacts/guardianposse-grid/public/testbed/neurpac-measurement-report.pdf",
    "artifacts/guardianposse-grid/public/testbed/neurpac-telemetry.jsonl",
  ];
  const legacyInputStates = retiredInputs.map(file => {
    try {
      fs.lstatSync(path.join(workspace, file));
      return { file, state: "PRESENT_REVIEW_REQUIRED" };
    } catch (error) {
      return { file, state: error.code === "ENOENT" ? "ABSENT_OBSERVED" : "UNKNOWN" };
    }
  });
  const complete = files.every(file => file.status === "BYTES_OBSERVED");
  const fingerprintPreimage = JSON.stringify(files);
  return {
    schema: "gp.jacob-hub.update-source-review.v1",
    status: "PREPARATION_ONLY_NOT_READY_FOR_INSTALLATION",
    sourceObservationComplete: complete,
    files,
    fingerprintPreimage,
    sourceFingerprint: sha256(fingerprintPreimage),
    fingerprintScope: "SELECTED_SOURCE_BYTES_NOT_COMPLETE_RELEASE_OR_SIGNATURE",
    legacyInputStates,
    gates: {
      releaseContentReview: "NOT_VERIFIED_REQUIRES_COMPLETE_STAGED_CONTENT_CHECK",
      nativeRuntimeSource: "NOT_VERIFIED",
      nativeFieldFixPreservation: "NOT_VERIFIED",
      databaseRecovery: "NOT_VERIFIED",
      macSigningAndNotarization: "NOT_VERIFIED",
      operatorCutoverApproval: "NOT_PROVIDED",
      signedInWorkflowAcceptance: "NOT_VERIFIED",
    },
    effects: {
      writes: false, network: false, applicationExecution: false,
      configReads: false, serviceChanges: false, databaseAccess: false,
      sourceArchiveCreated: false,
    },
    productionReady: false,
    activationAuthorized: false,
    limitations: [
      "An operator-selected directory is not evidence of the running Mac source.",
      "Absent known legacy paths do not establish a clean release; nested copies and content require separate review.",
      "This output contains no build, release-signature, native acceptance or recovery evidence.",
      "Do not use the white-label signed updater to apply an unsigned source candidate.",
    ],
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length > 3) throw new Error("ARGUMENTS");
    const report = reviewJacobHubUpdate(process.argv[2] ?? process.cwd());
    console.log(JSON.stringify(report, null, 2));
    // Zero means observation completed, never permission to install.
    process.exitCode = report.sourceObservationComplete ? 0 : 1;
  } catch {
    console.error("Source review unavailable. No candidate was executed or changed.");
    process.exitCode = 1;
  }
}
