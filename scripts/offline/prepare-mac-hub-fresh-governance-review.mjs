/** Rebase a verification-only source review onto an independently retained fresh source pin. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { patchApp, gitBlob } from "./prepare-mac-hub-governance-review.mjs";
import { patchLocalGateway, patchLocalRouter, patchLocalSchema, sealLocalReview } from "./prepare-mac-hub-local-governor-review.mjs";
import { EXCEPTION } from "./reconcile-mac-hub-governance-review.mjs";

const require = createRequire(import.meta.url);
const { verify } = require("./verify-mac-hub-local-governor-review.cjs");
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
export const FRESH_PIN = "6c595022fa0875974e757991d1794e63bccf64c5";
export function patchFreshGateway(text) {
  const anchor = "  return (clerkMiddleware((req) => ({";
  if (text.includes(EXCEPTION) || text.split(anchor).length !== 3)
    throw Error("Fresh gateway anchors changed");
  return patchLocalGateway(text.split(anchor).join(EXCEPTION + anchor));
}
export function prepareFreshReview({ prior, output, baselineDir, observation, validation }) {
  prior = fs.realpathSync(prior);
  output = path.resolve(output);
  if (output === prior || output.startsWith(prior + path.sep) ||
      [output, output + ".tar.gz", output + ".tar.gz.sha256"].some(fs.existsSync))
    throw Error("Separate unoccupied review destination required");
  if (observation.pin !== FRESH_PIN || observation.treeComplete !== true ||
      observation.githubWrites !== false || validation.productionReady !== false ||
      validation.nativeAcceptance !== "NOT_VERIFIED") throw Error("Invalid source-only evidence");
  verify(prior);
  const manifest = JSON.parse(fs.readFileSync(path.join(prior, "manifest.json")));
  const inputs = manifest.baselineDependencies.map(row => {
    const pin = observation.entries.find(entry => entry.path === row.path);
    if (!pin || pin.type !== "blob" || !["100644", "100755"].includes(pin.mode))
      throw Error("Pinned dependency missing");
    const file = path.join(baselineDir, row.path), stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() ||
        !fs.realpathSync(file).startsWith(fs.realpathSync(baselineDir) + path.sep))
      throw Error("Unsafe source input");
    const bytes = fs.readFileSync(file);
    if (gitBlob(bytes) !== pin.blob) throw Error("Fresh source blob mismatch: " + row.path);
    return { ...row, blob: pin.blob, sha256: hash(bytes), bytes };
  });
  if (manifest.payload.some(row => observation.entries.some(entry => entry.path === row.path)))
    throw Error("New payload path occupied in fresh source tree");
  const patches = manifest.patches.map(row => {
    const before = inputs.find(input => input.path === row.target).bytes;
    const transform = row.target.endsWith("/App.tsx") ? patchApp :
      row.target === "artifacts/api-server/src/app.ts" ? patchFreshGateway :
        row.target === "artifacts/api-server/src/routes/index.ts" ? patchLocalRouter : patchLocalSchema;
    return { row, before, after: Buffer.from(transform(before.toString("utf8"))) };
  });
  fs.cpSync(prior, output, { recursive: true, force: false, errorOnExist: true });
  const save = (relative, bytes) => {
    fs.mkdirSync(path.dirname(path.join(output, relative)), { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(output, relative), bytes, { mode: 0o600 });
    const entry = { path: relative, bytes: Buffer.byteLength(bytes), sha256: hash(bytes) };
    const index = manifest.files.findIndex(row => row.path === relative);
    if (index < 0) manifest.files.push(entry); else manifest.files[index] = entry;
  };
  save("review/prior-automatic-validation.json", fs.readFileSync(path.join(prior, "validation.json")));
  save("review/prior-automatic-manifest.json", fs.readFileSync(path.join(prior, "manifest.json")));
  save("review/prior-automatic-README.md", fs.readFileSync(path.join(prior, "README.md")));
  for (const { row, before, after } of patches) {
    const label = path.basename(row.patchPath, ".patch");
    save(`review/${label}.baseline`, before);
    save(`review/${label}.candidate`, after);
    const result = spawnSync("git", ["diff", "--no-index", "--no-ext-diff", "--no-textconv",
      path.join(output, `review/${label}.baseline`), path.join(output, `review/${label}.candidate`)],
    { encoding: "utf8", maxBuffer: 1048576 });
    if (result.status !== 1) throw Error("Expected bounded source diff");
    const patch = result.stdout.split("\n").map(line =>
      line.startsWith("diff --git ") ? `diff --git a/${row.target} b/${row.target}` :
        line.startsWith("--- ") ? `--- a/${row.target}` :
          line.startsWith("+++ ") ? `+++ b/${row.target}` : line).join("\n");
    save(row.patchPath, Buffer.from(patch));
    Object.assign(row, { baselineBlob: gitBlob(before), beforeSha256: hash(before), candidateSha256: hash(after) });
  }
  save("review/fresh-source-observation.json", Buffer.from(JSON.stringify(observation, null, 2) + "\n"));
  save("validation.json", Buffer.from(JSON.stringify(validation, null, 2) + "\n"));
  save("README.md", Buffer.from(`# Fresh Mac checkout — automatic verification source candidate

Pinned source: ${FRESH_PIN}. Source review only, unsigned, not installed.
DO NOT APPLY TO THE RUNNING GuardianPosseHub TREE OR REUSE ITS OLD PATCHES.

Four integrations have been regenerated against the fresh checkout source.
All 37 payload files and the portable Node monitor are retained byte-for-byte
from the prior automatic-verification review. Existing fresh router mounts,
schema exports, dependencies and verified Clerk-subject handling are preserved.
Both metadata-only Mac readiness exceptions are proposed additions at the
fresh gateway's two Clerk fallthroughs; their native behavior is not accepted.

Run only the read-only source check from this extracted review:
  node verify-sources.cjs --target-source "$HOME/GuardianPosseHub-fresh"
This checks 15 source preimages and all 37 new-file destinations. It does not
apply patches, migrate a database, copy state or install/run an application.

The older working installation remains untouched. No startup/probe/lockfile,
Nucleus state, documents, receipts, keys, accounts or Keychain items are copied
or replaced. Their recovery and migration need separate native acceptance.

The previous workspace frontend build/tests and monitor tests are historical
evidence for their source, not a full build of this rebased Mac candidate.
No complete fresh application build, Mac target check, schema acceptance,
signed-in UI, supervision, signing or live hardware acceptance is claimed.
The included Node monitor remains verification-only, without credentials or
configuration. Follow payload/scripts/offline/hub-governance-monitor-notes.md.

All previous reviews and archives remain unchanged.
`));
  manifest.baseline = FRESH_PIN;
  manifest.status = "FRESH_CHECKOUT_AUTOMATIC_VERIFICATION_SOURCE_REVIEW";
  manifest.baselineDependencies = inputs.map(({ bytes, ...row }) => row);
  manifest.repositoryObservation = "GET-only exact commit and complete Git tree; review/fresh-source-observation.json";
  manifest.freshSource = { pin: FRESH_PIN, target: "operator-approved fresh checkout only",
    requiredSourceFiles: 15, freshSourceCheck: "NOT_RUN_ON_MAC", inheritedPayload: 37,
    preservedReadinessExceptions: "two proposed source additions; native behavior not accepted",
    fullRebasedBuild: "NOT_RUN", stateMigration: "NOT_RUN" };
  manifest.automaticGovernance.preserved = [
    "all 37 prior automatic-verification payload files",
    "portable monitor bytes",
    "fresh gateway metadata guards, router mounts, schema exports and identity middleware",
  ];
  manifest.limitations = [
    "No physical fresh source-preimage or new-file-destination acceptance yet",
    "No full application build of this rebased candidate; inherited builds/tests are historical",
    "No state, startup, probe, lockfile, account, key, credential or database migration",
    "Two Mac metadata-readiness exceptions are proposed additions, not native behavior acceptance",
    "No signed-in UI, launchd/reboot, signing, installed-Mac or all-application acceptance",
  ];
  manifest.reconciliation = { priorManifestSha256: hash(fs.readFileSync(path.join(prior, "manifest.json"))),
    priorReview: "All payload bytes retained; four source integrations regenerated for the fresh pin",
    macApiPreimageBlob: inputs.find(row => row.path === "artifacts/api-server/src/app.ts").blob,
    preservedExceptions: 2, preservedChangedPaths: manifest.reconciliation.preservedChangedPaths,
    observation: "review/fresh-source-observation.json" };
  manifest.validation = { status: validation.status, recordedIn: "validation.json",
    priorRecordedIn: "review/prior-automatic-validation.json", scope: "Fresh source-patch checks only; earlier full build is historical" };
  fs.writeFileSync(path.join(output, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", { mode: 0o600 });
  verify(output);
  return sealLocalReview(output);
}