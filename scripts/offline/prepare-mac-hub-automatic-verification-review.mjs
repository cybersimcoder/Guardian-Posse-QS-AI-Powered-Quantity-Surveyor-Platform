#!/usr/bin/env node
/** New immutable workspace review. No Mac execution, apply, SQL or publishing. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { reconcile, finalize } from "./reconcile-mac-hub-governance-review.mjs";
import { buildMonitor } from "./build-hub-governance-monitor.mjs";

const require = createRequire(import.meta.url);
const { verify } = require("./verify-mac-hub-local-governor-review.cjs");
const sha = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const updates = [
  "artifacts/guardian-qs/src/components/HubGovernanceTelemetry.tsx",
  "artifacts/guardian-qs/src/components/HubGovernanceTelemetry.test.tsx",
  "artifacts/guardian-qs/src/hooks/use-hub-governance-telemetry.ts",
  "artifacts/guardian-qs/src/hooks/use-hub-governance-telemetry.test.tsx",
];
const additions = [
  "artifacts/guardian-qs/src/lib/hub-governance-assurance.ts",
  "scripts/offline/hub-governance-monitor-core.mjs",
  "scripts/offline/hub-governance-monitor.mjs",
  "scripts/offline/build-hub-governance-monitor.mjs",
  "scripts/offline/test-hub-governance-monitor.mjs",
  "scripts/offline/hub-governance-monitor-notes.md",
];
export async function prepareAutomaticReview({ prior, output, report, sourceRoot = process.cwd() }) {
  if (report.status !== "SOURCE_CHECKS_PASSED" || report.nativeAcceptance !== "NOT_VERIFIED" ||
      report.productionReady !== false || report.signature !== "NOT_PROVIDED") throw Error("Source-only validation required");
  const inputs = [...updates, ...additions].map(relative => {
    const file = path.join(sourceRoot, relative);
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink()) throw Error("Source must be a regular file");
    return [relative, fs.readFileSync(file)];
  });
  // The original pinned tree must not already occupy new source paths.
  const tree = JSON.parse(fs.readFileSync(path.join(sourceRoot, ".local/mac-hub-governance-review/base/git-tree.json")));
  if (tree.baseline !== "66c163fe0898bf34fc20f5e7a13d394c2d1ff248") throw Error("Pinned tree mismatch");
  for (const file of additions) if (tree.files.some(row => row.path === file)) throw Error("New source path occupied in baseline: " + file);
  reconcile({ prior, output });
  const manifestPath = path.join(output, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath));
  const save = (relative, bytes) => {
    fs.mkdirSync(path.dirname(path.join(output, relative)), { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(output, relative), bytes, { mode: 0o600 });
    const entry = { path: relative, sha256: sha(bytes), bytes: bytes.length };
    const index = manifest.files.findIndex(row => row.path === relative);
    if (index < 0) manifest.files.push(entry); else manifest.files[index] = entry;
  };
  for (const [file, bytes] of inputs) {
    if (!manifest.payload.some(row => row.path === file)) manifest.payload.push({ path: file, expectedBefore: "ABSENT" });
    save("payload/" + file, bytes);
  }
  const monitorDir = path.join(output, "native-review");
  await buildMonitor(monitorDir, sourceRoot);
  for (const name of fs.readdirSync(monitorDir))
    save("native-review/" + name, fs.readFileSync(path.join(monitorDir, name)));
  save("review/source-tools/prepare-mac-hub-automatic-verification-review.mjs", fs.readFileSync(fileURLToPath(import.meta.url)));
  const oldReadme = fs.readFileSync(path.join(output, "README.md"), "utf8");
  const notes = fs.readFileSync(path.join(sourceRoot, "scripts/offline/hub-governance-monitor-notes.md"), "utf8");
  save("README.md", Buffer.from(`# Mac Hub automatic verification candidate

SOURCE REVIEW AND UNSIGNED NODE BUILD ONLY. Nothing installed or activated.

This candidate adds the user-approved verification-only automation to the
reconciled governance source. Four previously retained frontend payload files
are updated and six new files are included. All four baseline-relative patches
are unchanged from the reconciled review, including both Mac readiness exceptions.
Other reported content-changed files and runtime state remain outside the payload.

The native-review directory contains an unsigned Node 22+ Mac-only monitor build
with no runtime package dependencies. It has no credentials, target configuration
or launchd service. It is not a signed customer/native application release.

The inherited validation is historical only. New validation is in validation.json.
The original review and prior archives are retained unchanged.

${notes}

## Retained baseline-relative review and cutover requirements

${oldReadme}
`));
  manifest.status = "AUTOMATIC_VERIFICATION_SOURCE_REVIEW_CANDIDATE";
  manifest.scope = "verification-only-monitor-plus-local-registration-ui-backend-and-additive-schema";
  manifest.automaticGovernance = {
    mode: "monitor-and-verify; human-approval-required-for-system-changes",
    allowed: ["authentication-checks", "schema-and-owner-scope-verification", "sha256", "receipt-chain-checks", "monitor-observation-recording"],
    nativeBuild: "UNSIGNED_NODE_REVIEW_BUILD", nativeAcceptance: "NOT_VERIFIED",
    serviceInstallation: "NOT_RUN", supervision: "NOT_INSTALLED",
    coverage: ["local-registration-receipts-only", "selected-online-governor-v1-project-export"],
    updatedPayload: updates, newPayload: additions,
    preserved: ["all four reconciled patches", "both readiness exceptions", "original review archives"],
  };
  manifest.reconciliation.priorReview =
    "Original archive preserved; four frontend payloads updated, six files added; all four reconciled patches unchanged";
  manifest.validation = {
    status: "PENDING_WORKSPACE_CHECKS", recordedIn: "validation.json", priorRecordedIn: "review/prior-validation.json",
    scope: "Workspace frontend build/typecheck/tests and Node bundle/synthetic checks; not native acceptance",
  };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", { mode: 0o600 });
  verify(output);
  return finalize(output, report);
}