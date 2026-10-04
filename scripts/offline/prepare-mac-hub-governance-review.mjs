#!/usr/bin/env node
/** Workspace-only source staging. No network, installer, restart or apply. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { prepareLocalReview } from "./prepare-mac-hub-local-governor-review.mjs";

export const BASELINE = "66c163fe0898bf34fc20f5e7a13d394c2d1ff248";
export const APP = "artifacts/guardian-qs/src/App.tsx";
const FRONT = "artifacts/guardian-qs/src/";
const BASE_BLOBS = {
  [APP]: "e14eb4c011610dfcdd5938047738eebdf57e2a56",
  [FRONT + "lib/authContext.tsx"]: "3bc896b7f48d39359df49489a368e3d5c204bde3",
  "artifacts/guardian-qs/package.json": "2fd93bbe9d2c9c829e317d240e2f2f8143f39486",
  "artifacts/api-server/src/routes/hubHealth.ts": "8ca3b89e5c4737f498b3fe552170c349b439314e",
  "artifacts/api-server/src/routes/nucleus-field.ts": "c96789027c9911ee5b68b71fc5762992fb5899d7",
  "artifacts/api-server/src/routes/guardian-governor.ts": "8f1b765897ab37043c78e83aaa9de09fb146775c",
  "artifacts/api-server/src/routes/platform-auth.ts": "48502b22284ce20d169975062265bd19d04afa61",
};
export const PAYLOAD = [
  "pages/HubGovernance.tsx",
  "components/HubGovernanceTelemetry.tsx",
  "components/NucleusOperatorTelemetry.tsx",
  "components/LocalHubOperatorSession.tsx",
  "hooks/use-hub-governance-telemetry.ts",
  "hooks/use-nucleus-operator-telemetry.ts",
  "lib/hub-governance-telemetry.ts",
  "lib/nucleus-operator-telemetry.ts",
  "lib/hub-operator-read.ts",
  "lib/hub-operator-auth-source.ts",
  "components/HubGovernanceTelemetry.test.tsx",
  "components/NucleusOperatorTelemetry.test.tsx",
  "components/LocalHubOperatorSession.test.tsx",
  "hooks/use-hub-governance-telemetry.test.tsx",
  "hooks/use-nucleus-operator-telemetry.test.tsx",
  "lib/hub-governance-telemetry.test.ts",
  "lib/nucleus-operator-telemetry.test.ts",
  "lib/hub-operator-auth-source.test.ts",
  "lib/nucleus-operator.fixtures.ts",
  "pages/__tests__/HubGovernance.nativeScope.test.tsx",
].map(p => FRONT + p);
const sha256 = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
export function gitBlob(bytes) {
  return crypto.createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}
export function patchApp(text) {
  const anchorImport = 'import HubProvisionPanel from "@/pages/HubProvisionPanel";';
  const anchorRoute = '            <Route path="/hub-provision-panel" component={HubProvisionPanel} />';
  if (text.includes("/hub-governance") || text.includes('import HubGovernance '))
    throw Error("Governance route already exists; do not duplicate it");
  for (const anchor of [anchorImport, anchorRoute])
    if (text.split(anchor).length !== 2) throw Error("App integration anchor is missing or ambiguous");
  return text.replace(anchorImport, anchorImport + '\nimport HubGovernance from "@/pages/HubGovernance";')
    .replace(anchorRoute, anchorRoute + '\n            <Route path="/hub-governance" component={HubGovernance} />');
}
function readOwnedInput(root, relative) {
  const target = path.join(root, relative);
  if (!fs.lstatSync(target).isFile() || fs.lstatSync(target).isSymbolicLink())
    throw Error(`Not a regular source file: ${relative}`);
  if (!fs.realpathSync(target).startsWith(fs.realpathSync(root) + path.sep))
    throw Error(`Source escapes its root: ${relative}`);
  return fs.readFileSync(target);
}
export function prepare({ baselineDir, output, sourceRoot = process.cwd(), mode = "frontend-only", localBaselineDir }) {
  if (mode === "local-projects") return prepareLocalReview({
    baselineDir, localBaselineDir, output, sourceRoot,
    baselinePin: BASELINE, baselineBlobs: BASE_BLOBS, frontendPayload: PAYLOAD, patchApp,
  });
  if (mode !== "frontend-only") throw Error("Unsupported review profile");
  const baseline = {};
  for (const [file, blob] of Object.entries(BASE_BLOBS)) {
    const bytes = readOwnedInput(baselineDir, file);
    if (gitBlob(bytes) !== blob) throw Error(`Baseline mismatch: ${file}`);
    baseline[file] = bytes.toString("utf8");
  }
  const contracts = {
    verifiedTokenFlow: baseline[FRONT + "lib/authContext.tsx"].includes("getApiToken") &&
      baseline[FRONT + "lib/authContext.tsx"].includes("apiSessionStatus"),
    governanceExport: baseline["artifacts/api-server/src/routes/guardian-governor.ts"].includes('"/evidence"'),
    ownerTelemetry: baseline["artifacts/api-server/src/routes/nucleus-field.ts"].includes('"/nucleus/field/telemetry-mine"'),
    hubHealth: baseline["artifacts/api-server/src/routes/hubHealth.ts"].includes("uptime_s"),
    localAccountVerification: baseline["artifacts/api-server/src/routes/platform-auth.ts"].includes('"/platform/me"') &&
      baseline["artifacts/api-server/src/routes/platform-auth.ts"].includes("active: platformUsersTable.active"),
  };
  if (Object.values(contracts).some(value => !value)) throw Error("Baseline source capability missing");
  const bytesByFile = new Map(PAYLOAD.map(file => [file, readOwnedInput(sourceRoot, file)]));
  if ([...bytesByFile.values()].some(bytes => bytes.toString("utf8").includes("/platform/hub-governor")))
    throw Error("Local-project UI requires the --local-projects backend/schema review; frontend-only export refused");
  const root = fs.realpathSync(sourceRoot);
  const stagedApp = patchApp(baseline[APP]);
  // Resolve all local imports transitively from new files, against either the
  // payload or a known baseline blob; do not borrow unreviewed workspace files.
  const baselineTreePath = path.join(baselineDir, "git-tree.json");
  const tree = JSON.parse(fs.readFileSync(baselineTreePath, "utf8"));
  if (tree.baseline !== BASELINE || !Array.isArray(tree.files)) throw Error("Baseline tree missing");
  const known = new Map(tree.files.map(row => [row.path, row.sha]));
  const externalImports = new Set();
  for (const [file, bytes] of bytesByFile) {
    for (const match of bytes.toString("utf8").matchAll(/from\s+["']([^"']+)["']/g)) {
      const spec = match[1];
      if (!spec.startsWith("@/") && !spec.startsWith(".")) { externalImports.add(spec); continue; }
      const resolved = spec.startsWith("@/") ? FRONT + spec.slice(2) :
        path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));
      const candidate = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]
        .map(suffix => resolved + suffix).find(p => bytesByFile.has(p) || known.has(p));
      if (!candidate) throw Error(`Unresolved baseline dependency: ${file} -> ${spec}`);
      if (!bytesByFile.has(candidate) && candidate !== FRONT + "lib/authContext.tsx" &&
          candidate !== FRONT + "lib/api.ts")
        throw Error(`Unreviewed external local dependency: ${candidate}`);
    }
  }
  fs.mkdirSync(output, { mode: 0o700 }); // exclusive output, never overwrite a review
  const save = (relative, content) => {
    const target = path.join(output, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
    fs.writeFileSync(target, content, { flag: "wx", mode: 0o600 });
  };
  for (const [file, bytes] of bytesByFile) {
    if (known.has(file)) throw Error(`Payload would overwrite an existing baseline file: ${file}`);
    save("payload/" + file, bytes);
  }
  save("review/App.baseline.tsx", baseline[APP]);
  save("review/App.candidate.tsx", stagedApp);
  const diff = spawnSync("git", ["diff", "--no-index", "--no-ext-diff",
    path.join(output, "review/App.baseline.tsx"), path.join(output, "review/App.candidate.tsx")],
    { encoding: "utf8", maxBuffer: 1024 * 1024 });
  if (diff.status !== 1) throw Error("Expected a two-insertion App diff");
  const patch = diff.stdout.split("\n").map(line =>
    line.startsWith("diff --git ") ? `diff --git a/${APP} b/${APP}` :
    line.startsWith("--- ") ? `--- a/${APP}` :
    line.startsWith("+++ ") ? `+++ b/${APP}` : line).join("\n");
  save("patches/App.patch", patch);
  const manifest = {
    schema: "gp.mac-hub.governance-source-review.v1",
    repository: "cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform",
    baseline: BASELINE, status: "SOURCE_REVIEW_CANDIDATE",
    productionReady: false, signature: "NOT_PROVIDED",
    nativeAcceptance: "NOT_VERIFIED", applyCommandProvided: false,
    scope: "additive-read-only-frontend-and-route",
    preserved: ["startup", "API port", "UI port", "backend", "auth provider", "packages",
      "database", "models", "keys", "journals", "power supervision"],
    sourceCapabilities: contracts,
    capabilityDisclaimer: "Source capabilities are not native JSON-contract, owner-custody or enforcement acceptance.",
    expectedStartupSha256: "5ec9cd0c0d43b4bd18c725c3ff6e41860f44cd2421abb91ed42c59436d30019b",
    observedPorts: { api: 18080, ui: 5173, basis: "operator-reported; reverify before cutover" },
    appBeforeBlob: BASE_BLOBS[APP], appCandidateSha256: sha256(Buffer.from(stagedApp)),
    patchSha256: sha256(Buffer.from(patch)),
    files: [...bytesByFile].map(([file, bytes]) => ({ path: file, sha256: sha256(bytes),
      bytes: bytes.length, expectedBefore: "ABSENT" })),
    externalImports: [...externalImports].sort(),
    limitations: ["Does not connect every product or activate enforcement",
      "Local accounts never issue Clerk-project or Governor reads; cross-source binding is NOT PROVIDED",
      "Optional runtime/host evidence absent in the baseline remains unavailable",
      "Legacy API security/enforcement is not upgraded by this source review",
      "No dependency install, database migration, service restart, Mac mutation or GitHub write"],
  };
  save("manifest.json", JSON.stringify(manifest, null, 2) + "\n");
  save("README.md", `# Mac Hub governance source review

PREPARATION ONLY. No installation or apply command is provided.

Baseline: ${BASELINE}. The App patch adds only one import and one route.
The payload contains ${PAYLOAD.length} new source, test and fixture files.
The page-local legacy session bridge verifies the existing platform token through
the Hub's existing GET /api/platform/me; it neither changes login nor stores credentials.
Platform requests omit browser cookies. Expired or changed sessions stop reads.
No identity or authority is inferred from cached claims or email.

Local accounts do NOT read Clerk-owned projects or Governor exports. A visible
identity-binding gap remains; Nucleus and local runtime reads are independent.
An existing verified Clerk session can retain its own project evidence path.
This is not all-app integration or enforcement activation.

Schema errors, HTML responses, missing identities and absent evidence remain
unavailable. Hash-chain consistency is not a signature or proof of host effects.
No shared auth provider, backend, package, startup, port, database, model,
key, journal or power supervision configuration is replaced.
Source capability checks are not native acceptance or a signed customer release.

Before a separately approved cutover: inspect the Mac source and dirty state;
verify new-file paths are absent and the App preimage matches; retain a private
backup; stage and build off the live serving directory; validate installed JSON
contracts and the existing local account; approve exact UI publication and recovery.
Do not pull/reset Git, reinstall services, prune dependencies or modify receipts.
If any preimage differs, STOP and review the local change instead of overwriting it.
`);
  const archive = output + ".tar.gz";
  if (fs.existsSync(archive)) throw Error("Archive already exists");
  execFileSync("tar", ["-czf", archive, "-C", path.dirname(output), path.basename(output)],
    { timeout: 30000, stdio: "pipe" });
  fs.chmodSync(archive, 0o600);
  fs.writeFileSync(archive + ".sha256", `${sha256(fs.readFileSync(archive))}  ${path.basename(archive)}\n`,
    { flag: "wx", mode: 0o600 });
  return { output, archive, files: PAYLOAD.length, scope: manifest.scope, sourceRoot: root };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.length === 7 && args[0] === "--local-projects" &&
        args[1] === "--baseline-dir" && args[3] === "--local-baseline-dir" && args[5] === "--output") {
      console.log(JSON.stringify(prepare({ mode: "local-projects", baselineDir: args[2],
        localBaselineDir: args[4], output: args[6] }), null, 2));
    } else {
    if (args.length !== 4 || args[0] !== "--baseline-dir" || args[2] !== "--output")
      throw Error("Usage: [--local-projects] --baseline-dir <snapshots> [--local-baseline-dir <extended-snapshots>] --output <new-private-review-directory>");
    console.log(JSON.stringify(prepare({ baselineDir: args[1], output: args[3] }), null, 2));
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}