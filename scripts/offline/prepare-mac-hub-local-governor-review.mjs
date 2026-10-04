/** Workspace-only extension of the existing source-review preparer. Never applies a patch or SQL. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync, execFileSync } from "node:child_process";

export const LOCAL_PAYLOAD = [
  "artifacts/guardian-qs/src/lib/local-governor-client.ts",
  "artifacts/guardian-qs/src/lib/local-governor-client.test.ts",
  "artifacts/guardian-qs/src/components/HubGovernanceTelemetry.localFlow.test.tsx",
  "artifacts/api-server/src/lib/local-governor.ts",
  "artifacts/api-server/src/lib/local-governor-path.ts",
  "artifacts/api-server/src/lib/local-governor-path.test.ts",
  "artifacts/api-server/src/routes/local-governor.ts",
  "artifacts/api-server/src/routes/local-governor.postgres.test.ts",
  "artifacts/api-server/scripts/test-local-governor-postgres.sh",
  "lib/db/src/schema/local-governor.ts",
  "scripts/offline/sql/local-governor.sql",
];
export const LOCAL_BASE_BLOBS = {
  "artifacts/guardian-qs/src/lib/api.ts": "198c0a5078bd72a05d4ecfeabdcfe5eb3b5fa728",
  "artifacts/api-server/src/app.ts": "3f7edc797bb619fc7641b54f9a5e3a069c598bbb",
  "artifacts/api-server/src/routes/index.ts": "32684453377534d9705b3cb1f0560b394423eaa0",
  "lib/db/src/schema/index.ts": "259e8d5f5ab0d20a445109a85bc4422407f5fe05",
  "lib/db/src/schema/platform-users.ts": "ea0335985ca818f7575db904baba61bb985ec540",
  "artifacts/api-server/src/middleware/security.ts": "a84b46a7b70122233144185e514e17e9943e1db5",
  "artifacts/api-server/package.json": "3de91cca493df9bff6e5ef5315686732d0e965a3",
  "lib/db/package.json": "3947d57a54f5803e5bc503863ec2ce589b9a55cd",
};
const sha = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const blob = bytes => crypto.createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
function read(root, relative) {
  const file = path.join(root, relative), stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() ||
      !fs.realpathSync(file).startsWith(fs.realpathSync(root) + path.sep))
    throw Error(`Unsafe source input: ${relative}`);
  return fs.readFileSync(file);
}
function once(text, before, after) {
  if (text.split(before).length !== 2) throw Error("Integration anchor missing or ambiguous");
  return text.replace(before, after);
}
export function patchLocalGateway(text) {
  if (text.includes("isLocalGovernorAuthPath") || text.includes("hub-governor"))
    throw Error("Local Governor gateway integration already exists");
  const guard = 'if (PLATFORM_AUTH_RE.test(req.originalUrl.split("?")[0])) {';
  if (text.split(guard).length !== 3) throw Error("Expected exactly two Clerk guards");
  return 'import { isLocalGovernorAuthPath } from "./lib/local-governor-path.js";\n' +
    text.split(guard).join('if (PLATFORM_AUTH_RE.test(req.originalUrl.split("?")[0]) || isLocalGovernorAuthPath(req.originalUrl)) {');
}
export function patchLocalRouter(text) {
  if (text.includes("localGovernorRouter") || text.includes("./local-governor"))
    throw Error("Local Governor router integration already exists");
  const result = once(once(text, 'import platformAuthRouter from "./platform-auth";',
    'import platformAuthRouter from "./platform-auth";\nimport localGovernorRouter from "./local-governor.js";'),
  "router.use(platformAuthRouter);", "router.use(platformAuthRouter);\nrouter.use(localGovernorRouter);");
  if (result.indexOf("router.use(localGovernorRouter)") > result.indexOf("router.use(protectedRouter)"))
    throw Error("Local route would be behind the protected wall");
  return result;
}
export function patchLocalSchema(text) {
  if (text.includes('"./local-governor"')) throw Error("Local schema export already exists");
  return text.trimEnd() + '\nexport * from "./local-governor";\n';
}
export function prepareLocalReview({
  baselineDir, localBaselineDir, output, sourceRoot,
  baselinePin, baselineBlobs, frontendPayload, patchApp,
}) {
  if (!localBaselineDir) throw Error("Extended pinned baseline snapshots required");
  if (fs.existsSync(output) || fs.existsSync(output + ".tar.gz") || fs.existsSync(output + ".tar.gz.sha256"))
    throw Error("Review output already exists; refusing overwrite");
  const baseline = new Map();
  for (const [file, expected] of Object.entries({ ...baselineBlobs, ...LOCAL_BASE_BLOBS })) {
    const root = Object.hasOwn(LOCAL_BASE_BLOBS, file) ? localBaselineDir : baselineDir;
    const bytes = read(root, file);
    if (blob(bytes) !== expected) throw Error(`Baseline mismatch: ${file}`);
    baseline.set(file, bytes);
  }
  const observation = JSON.parse(read(localBaselineDir, "repository-observation.json"));
  if (observation.baseline !== baselinePin || observation.private !== true ||
      observation.fullName !== "cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform" ||
      observation.cloneUrl !== "https://github.com/" + observation.fullName + ".git")
    throw Error("Private repository baseline provenance mismatch");
  const tree = JSON.parse(read(localBaselineDir, "git-tree.json"));
  if (tree.baseline !== baselinePin || !Array.isArray(tree.files)) throw Error("Baseline tree mismatch");
  const known = new Map(tree.files.map(r => [r.path, r.sha]));
  for (const [file, bytes] of baseline) {
    // Original cached contracts may not be in the filtered extended tree.
    if (known.has(file) && known.get(file) !== blob(bytes)) throw Error("Baseline tree/blob mismatch");
    known.set(file, blob(bytes));
  }
  const payload = new Map([...frontendPayload, ...LOCAL_PAYLOAD].map(file => [file, read(sourceRoot, file)]));
  for (const file of payload.keys()) if (known.has(file)) throw Error(`Expected new-file path is occupied: ${file}`);
  const contracts = {
    platformBearerVerification: baseline.get("artifacts/api-server/src/middleware/security.ts").toString().includes("payload.userId"),
    stableAccountUuid: /id:\s*uuid\("id"\)/.test(baseline.get("lib/db/src/schema/platform-users.ts").toString()),
    activeAccountField: baseline.get("lib/db/src/schema/platform-users.ts").toString().includes('active: boolean("active")'),
    legacyTokenGetter: baseline.get("artifacts/guardian-qs/src/lib/authContext.tsx").toString().includes("getApiToken"),
  };
  if (Object.values(contracts).some(v => !v)) throw Error("Local-account source contract missing");
  const packages = [
    JSON.parse(baseline.get("artifacts/guardian-qs/package.json")),
    JSON.parse(baseline.get("artifacts/api-server/package.json")),
    JSON.parse(baseline.get("lib/db/package.json")),
  ];
  const externals = new Set(), front = "artifacts/guardian-qs/src/";
  for (const [file, bytes] of payload) {
    for (const match of bytes.toString().matchAll(/(?:from\s+|import\s*\(\s*)["']([^"']+)["']/g)) {
      const spec = match[1];
      if (!spec.startsWith("@/") && !spec.startsWith(".")) {
        externals.add(spec);
        const name = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0];
        if (!spec.startsWith("node:") && !packages.some(p => p.dependencies?.[name] || p.devDependencies?.[name]))
          throw Error(`Dependency not declared in reviewed baseline: ${spec}`);
        continue;
      }
      const stem = spec.startsWith("@/") ? front + spec.slice(2) :
        path.posix.normalize(path.posix.join(path.posix.dirname(file), spec.replace(/\.js$/, "")));
      const resolved = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"].map(s => stem + s)
        .find(p => payload.has(p) || known.has(p));
      if (!resolved) throw Error(`Unresolved reviewed dependency: ${file} -> ${spec}`);
      const allowed = [front + "lib/authContext.tsx", front + "lib/api.ts",
        "artifacts/api-server/src/middleware/security.ts", "lib/db/src/schema/platform-users.ts"];
      if (!payload.has(resolved) && !allowed.includes(resolved))
        throw Error(`Unreviewed dependency: ${resolved}`);
    }
  }
  const changes = [
    ["artifacts/guardian-qs/src/App.tsx", "App", patchApp],
    ["artifacts/api-server/src/app.ts", "API-app", patchLocalGateway],
    ["artifacts/api-server/src/routes/index.ts", "API-router", patchLocalRouter],
    ["lib/db/src/schema/index.ts", "DB-schema-index", patchLocalSchema],
  ].map(([file, label, transform]) => ({ file, label, candidate: Buffer.from(transform(baseline.get(file).toString())) }));
  const sql = payload.get("scripts/offline/sql/local-governor.sql").toString();
  if (/\b(?:DROP|ALTER|DELETE|TRUNCATE|UPDATE|INSERT)\b/i.test(sql))
    throw Error("Schema review must be strictly additive CREATE statements");
  // All semantic/input gates above run before output creation.
  fs.mkdirSync(output, { mode: 0o700 });
  const files = [];
  const save = (relative, bytes) => {
    const file = path.join(output, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(file, bytes, { flag: "wx", mode: 0o600 });
    files.push({ path: relative, sha256: sha(Buffer.from(bytes)), bytes: Buffer.byteLength(bytes) });
  };
  for (const [file, bytes] of payload) save("payload/" + file, bytes);
  const patches = [];
  for (const change of changes) {
    const before = `review/${change.label}.baseline`, after = `review/${change.label}.candidate`;
    save(before, baseline.get(change.file)); save(after, change.candidate);
    const diff = spawnSync("git", ["diff", "--no-index", "--no-ext-diff",
      path.join(output, before), path.join(output, after)], { encoding: "utf8", maxBuffer: 1024 * 1024 });
    if (diff.status !== 1) throw Error("Expected a nonempty bounded source diff");
    const patch = diff.stdout.split("\n").map(line =>
      line.startsWith("diff --git ") ? `diff --git a/${change.file} b/${change.file}` :
      line.startsWith("--- ") ? `--- a/${change.file}` :
      line.startsWith("+++ ") ? `+++ b/${change.file}` : line).join("\n");
    const patchPath = `patches/${change.label}.patch`; save(patchPath, patch);
    patches.push({ target: change.file, baselineBlob: blob(baseline.get(change.file)),
      beforeSha256: sha(baseline.get(change.file)), candidateSha256: sha(change.candidate), patchPath });
  }
  save("review/repository-observation.json", JSON.stringify(observation, null, 2) + "\n");
  save("verify-sources.cjs", read(sourceRoot, "scripts/offline/verify-mac-hub-local-governor-review.cjs"));
  save("README.md", read(sourceRoot, "scripts/offline/mac-hub-local-governor-review-notes.md"));
  const manifest = {
    schema: "gp.mac-hub.local-governor-source-review.v1", baseline: baselinePin,
    repository: observation.fullName, cloneUrl: observation.cloneUrl,
    repositoryObservation: "GET-only; retained timestamp in review/repository-observation.json",
    status: "SOURCE_REVIEW_CANDIDATE", productionReady: false, signature: "NOT_PROVIDED",
    scope: "local-project-registration-ui-backend-and-additive-schema",
    nativeAcceptance: "NOT_VERIFIED", nativeBuild: "NOT_RUN", installation: "NOT_RUN",
    applyCommandProvided: false, githubWrites: false, missionActive: false,
    schemaAppliedToMac: false, schemaExecutionIncluded: false,
    preserved: ["shared auth provider", "packages", "startup", "GQS_PORT export", "API 18080/UI 5173",
      "models", "keys", "existing journals", "existing projects", "power supervision"],
    sourceContracts: contracts, externalImports: [...externals].sort(), patches,
    payload: [...payload.keys()].map(file => ({ path: file, expectedBefore: "ABSENT" })),
    baselineDependencies: [...baseline].map(([file, bytes]) => ({ path: file, blob: blob(bytes), sha256: sha(bytes) })),
    validation: { recordedIn: "validation.json", fullApiTypecheck: "TIMED_OUT",
      scope: "source slices and focused tests only; not native SDK/dependency or hardware acceptance" },
    limitations: ["Registration receipts only; no Governor execution or journal import",
      "No email-based project transfer or admin cross-owner override",
      "Unkeyed hash consistency is not signing or enforcement evidence",
      "Existing target tables require separate catalog/constraint review; IF NOT EXISTS is not schema validation",
      "Clerk/QS project identity and historical receipts remain separate",
      "No whole-checkout replacement, dependency install, migration execution, restart or GitHub push",
      "Equipment-first acceptance and recovery require separate exact-target approval"],
    files,
  };
  fs.writeFileSync(path.join(output, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  // Archive publication is separate: source verification and validation receipt must complete first.
  return { output, files: payload.size, patches: patches.length, scope: manifest.scope, archive: "NOT_YET_SEALED" };
}

export function sealLocalReview(output) {
  const archive = output + ".tar.gz";
  if (fs.existsSync(archive) || fs.existsSync(archive + ".sha256")) throw Error("Archive already exists");
  execFileSync(process.execPath, [path.join(output, "verify-sources.cjs")], { timeout: 30000, stdio: "pipe" });
  const report = JSON.parse(fs.readFileSync(path.join(output, "validation.json"), "utf8"));
  if (report.status !== "SOURCE_CHECKS_PASSED" || report.nativeAcceptance !== "NOT_VERIFIED")
    throw Error("Source validation receipt missing or misleading");
  execFileSync("tar", ["-czf", archive, "-C", path.dirname(output), path.basename(output)], { timeout: 30000, stdio: "pipe" });
  fs.chmodSync(archive, 0o600);
  fs.writeFileSync(archive + ".sha256", `${sha(fs.readFileSync(archive))}  ${path.basename(archive)}\n`, { flag: "wx", mode: 0o600 });
  return { archive, sha256: sha(fs.readFileSync(archive)), signature: "NOT_PROVIDED", productionReady: false };
}

/** Adds only derived review records before the immutable archive is sealed. */
export function recordLocalValidation(output, report, { sourceRoot, localBaselineDir }) {
  if (fs.existsSync(output + ".tar.gz")) throw Error("Sealed review is immutable");
  const manifestPath = path.join(output, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  if (report.status !== "SOURCE_CHECKS_PASSED" || report.nativeAcceptance !== "NOT_VERIFIED" ||
      report.productionReady !== false || report.signature !== "NOT_PROVIDED")
    throw Error("Validation must preserve source-only boundaries");
  for (const [file, expected] of Object.entries(LOCAL_BASE_BLOBS)) {
    const bytes = read(localBaselineDir, file);
    if (blob(bytes) !== expected) throw Error("Pinned validation dependency changed");
    if (!manifest.baselineDependencies.some(r => r.path === file))
      manifest.baselineDependencies.push({ path: file, blob: expected, sha256: sha(bytes) });
  }
  const additions = new Map([["validation.json", Buffer.from(JSON.stringify(report, null, 2) + "\n")]]);
  for (const name of ["prepare-mac-hub-governance-review.mjs", "prepare-mac-hub-local-governor-review.mjs",
    "test-prepare-mac-hub-governance-review.mjs", "test-mac-hub-local-governor-review.mjs",
    "verify-mac-hub-local-governor-review.cjs", "mac-hub-local-governor-review-notes.md"])
    additions.set("review/source-tools/" + name, read(sourceRoot, "scripts/offline/" + name));
  for (const [relative, bytes] of additions) {
    const file = path.join(output, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(file, bytes, { flag: "wx", mode: 0o600 });
    manifest.files.push({ path: relative, sha256: sha(bytes), bytes: bytes.length });
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", { mode: 0o600 });
}