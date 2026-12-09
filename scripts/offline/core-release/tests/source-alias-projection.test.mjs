import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { planSourceAliasProjection, projectSourceAlias, PROJECTION_CONSENT } from "../project-source-alias.mjs";
import { reviewFrozenWorkspace, reviewSourceAliasProjectionInput, assembleFrozenWorkspace,
  assembleReviewedMacWorkspace, ASSEMBLY_CONSENT } from "../frozen-workspace-assembly.mjs";
import { mapFrozenRuntime } from "../map-frozen-runtime.mjs";
import { stageMappedBundle, STAGING_CONSENT } from "../stage-mapped-bundle.mjs";
import { hash, inventory, LIMIT } from "../production-dependency-inputs.mjs";
import { buildNativeApp } from "../build-native-app.mjs";
import { inspectPackageInputs, preparePackages } from "../prepare-packages.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const { products } = createRequire(import.meta.url)("../../mac-isolated-build-source.cjs");
const frontends = [...new Set(["guardian-qs", "kojie-tools",
  ...products(repo).map(product => product.output.split("/")[1])])];
const ALIAS = "artifacts/guardian-qs/public/kojie-tools";
const TARGET = "artifacts/kojie-tools/public/";
const BUILT = "artifacts/guardian-qs/dist/public/kojie-tools/";
const git = (root, ...args) => execFileSync("git", ["-C", root, ...args],
  { stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
const identity = { name: git(repo, "log", "-1", "--format=%cn"), email: git(repo, "log", "-1", "--format=%ce") };
function fixture(t) {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "gp-alias-projection-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, "source"), inputRoot = path.join(root, "input"), records = path.join(root, "records");
  function put(base, name, value, mode = 0o644) {
    const file = path.join(base, name);
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(file, typeof value === "object" && !Buffer.isBuffer(value) ? JSON.stringify(value) : value);
    fs.chmodSync(file, mode); return file;
  }
  const metadata = {
    "package.json": { private: true, packageManager: "pnpm@10.26.1", engines: { node: "22.x" } },
    "pnpm-lock.yaml": "lockfileVersion: '9.0'\n",
    "pnpm-workspace.yaml": "packages:\n - artifacts/*\n - lib/*\n",
    "artifacts/api-server/package.json": { name: "@fixture/api" },
    "lib/nucleus-sdk/package.json": { name: "@fixture/runtime", version: "1.0.0", main: "dist/index.js" },
    "scripts/offline/mac-owner-access.mjs": "throw Error('DO_NOT_EXECUTE_OWNER');",
    "artifacts/api-server/src/lib/macOwnerProtocol.cjs": "throw Error('DO_NOT_EXECUTE_PROTOCOL');",
    [TARGET + "image.png"]: "SYNTHETIC_IMAGE_BYTES",
    [TARGET + "nested/icon.svg"]: "SYNTHETIC_ICON_BYTES",
  };
  metadata["scripts/offline/core-release/native-app/GuardianPosseHub.swift"] =
    fs.readFileSync(path.join(repo, "scripts/offline/core-release/native-app/GuardianPosseHub.swift"), "utf8");
  for (const app of frontends) {
    metadata[`artifacts/${app}/package.json`] = { name: `@fixture/${app}`, scripts: { build: "DO_NOT_RUN" } };
    metadata[`artifacts/${app}/vite.config.ts`] = "throw Error('DO_NOT_IMPORT_CONFIG');";
  }
  for (const [name, value] of Object.entries(metadata)) put(source, name, value);
  fs.mkdirSync(path.dirname(path.join(source, ALIAS)), { recursive: true, mode: 0o700 });
  fs.symlinkSync("../../kojie-tools/public", path.join(source, ALIAS));
  git(source, "init", "-q"); git(source, "add", ".");
  git(source, "-c", `user.name=${identity.name}`, "-c", `user.email=${identity.email}`,
    "commit", "-qm", "Synthetic source alias fixture");
  fs.cpSync(source, inputRoot, { recursive: true, verbatimSymlinks: true,
    filter: file => path.basename(file) !== ".git" });
  for (const name of ["artifacts/api-server/dist/index.mjs", "artifacts/api-server/dist/aiEscapeSimulationWorker.mjs",
    "lib/nucleus-sdk/dist/index.js", ...frontends.map(app => `artifacts/${app}/dist/public/index.html`)])
    put(inputRoot, name, "throw Error('DO_NOT_EXECUTE_PAYLOAD');");
  for (const name of ["image.png", "nested/icon.svg"]) put(inputRoot, BUILT + name, fs.readFileSync(path.join(source, TARGET + name)));
  put(inputRoot, "node_modules/.pnpm/lock.yaml", "INSTALLED_LOCK");
  put(inputRoot, "node_modules/.modules.yaml", `storeDir: ${inputRoot}/private-store`);
  fs.mkdirSync(path.join(inputRoot, "node_modules/@fixture"), { recursive: true, mode: 0o700 });
  fs.symlinkSync("../../lib/nucleus-sdk", path.join(inputRoot, "node_modules/@fixture/runtime"));
  const options = { source, expectedSource: git(source, "rev-parse", "HEAD"), inputRoot,
    buildRecords: records, output: path.join(root, "output"), executionConsent: PROJECTION_CONSENT };
  const review = () => reviewSourceAliasProjectionInput({ inputRoot,
    expectedRootLockSha256: hash(fs.readFileSync(path.join(source, "pnpm-lock.yaml"))) });
  const receipt = { schema: "gp.mac-hub.isolated-build.v1", status: "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED",
    sourceCommit: options.expectedSource, originalSourceReverification: "PASS", installHooks: "DISABLED",
    platform: "darwin", architecture: "arm64", productionReady: false };
  let artifacts;
  function saveRecords() {
    const file = put(records, "build-artifact-inventory.json", artifacts);
    receipt.artifactInventorySha256 = hash(fs.readFileSync(file)); receipt.artifactCount = artifacts.length;
    options.buildReceiptSha256 = hash(fs.readFileSync(put(records, "build-receipt.json", receipt)));
  }
  function seal() {
    const r = review();
    options.inputReviewFile = put(root, "input-review.json", r);
    options.inputReviewSha256 = hash(fs.readFileSync(options.inputReviewFile));
    artifacts = r.files.filter(row => row.path.includes("/dist/")).map(row => ({
      path: row.path, bytes: row.size, sha256: row.sha256,
    }));
    saveRecords();
  }
  const planOptions = () => Object.fromEntries(Object.entries(options).filter(([key]) => !["output", "executionConsent"].includes(key)));
  seal();
  return { root, source, inputRoot, records, options, put, review, receipt, saveRecords, seal, planOptions,
    get artifacts() { return artifacts; } };
}

test("plan binds source, complete asset set and retained records without writing or approving", t => {
  const f = fixture(t), before = fs.readdirSync(f.root), r = planSourceAliasProjection(f.planOptions());
  assert.deepEqual(fs.readdirSync(f.root), before);
  assert.equal(r.matchedPublicAssetCount, 2);
  assert.equal(r.omittedSourceAlias.path, ALIAS);
  for (const key of ["copyAttempted", "copyCompleted", "payloadExecuted", "packageManagerExecuted",
    "signingPerformed", "servicesChanged", "installed", "published", "releaseReady",
    "sourceBuildBindingVerified", "frozenInstallExecutionVerified", "selectedDependencyGraphVerified",
    "nativeProductionIntegrationEnabled"]) assert.equal(r[key], false);
  assert.equal(r.inputApproval, "NOT_GRANTED");
  assert.throws(() => planSourceAliasProjection(f.options), /READ_ONLY_PROJECTION_OPTIONS/);
});
test("fresh projection omits only source alias and installer caches; strict output review passes", t => {
  const f = fixture(t), before = f.review(), r = projectSourceAlias(f.options);
  const workspace = path.join(f.options.output, "workspace");
  assert.equal(r.status, "SOURCE_ALIAS_PROJECTED_STRICT_REVIEW_PASSED_NOT_QUALIFIED");
  assert.equal(r.copyCompleted, true);
  assert.equal(fs.existsSync(path.join(workspace, ALIAS)), false);
  assert.equal(fs.readlinkSync(path.join(f.inputRoot, ALIAS)), "../../kojie-tools/public");
  assert.equal(fs.readlinkSync(path.join(workspace, "node_modules/@fixture/runtime")), "../../lib/nucleus-sdk");
  assert.equal(fs.readFileSync(path.join(workspace, BUILT + "nested/icon.svg"), "utf8"), "SYNTHETIC_ICON_BYTES");
  assert.deepEqual(f.review(), before);
  const reviewBytes = fs.readFileSync(path.join(f.options.output, "workspace-review.json"));
  assert.equal(hash(reviewBytes), r.outputReviewSha256);
  assert.deepEqual(JSON.parse(reviewBytes), reviewFrozenWorkspace({
    inputRoot: workspace, expectedRootLockSha256: before.expectedRootLockSha256 }));
  const raw = fs.readFileSync(path.join(f.options.output, "alias-transformation.json"));
  assert.equal(hash(raw), r.transformationSha256);
  const change = JSON.parse(raw);
  assert.equal(change.matchedPublicAssets.length, 2);
  assert.equal(change.excludedInstallerMetadata.length, 1);
  assert.equal(change.originalInputReverification, "PASS");
  assert.equal(r.releaseReady, false); assert.equal(git(f.source, "status", "--porcelain"), "");
  assert.throws(() => projectSourceAlias(f.options), /OUTPUT_OCCUPIED/);
});
test("ordinary scanner, generic assembler and fixed native entry do not gain an alias bypass", t => {
  const f = fixture(t), normal = { inputRoot: f.inputRoot, expectedRootLockSha256: f.review().expectedRootLockSha256 };
  assert.throws(() => reviewFrozenWorkspace(normal), /ONLY_WORKSPACE_PACKAGE_DIRECTORY_LINKS/);
  assert.throws(() => reviewFrozenWorkspace({ ...normal, sourceAliasProjection: true }), /UNSUPPORTED_WORKSPACE_REVIEW_OPTION/);
  assert.throws(() => assembleFrozenWorkspace({ inputRoot: f.inputRoot, inventoryFile: f.options.inputReviewFile,
    inventorySha256: f.options.inputReviewSha256, output: path.join(f.root, "no"), executionConsent: ASSEMBLY_CONSENT }),
  /WORKSPACE_INPUT_INVENTORY_MISMATCH/);
  assert.throws(() => assembleReviewedMacWorkspace({ projection: true }), /INTEGRATION_NOT_REVIEWED/);
});
test("changed, missing, absolute, directory-replaced and lookalike aliases refuse before output", t => {
  for (const target of ["../../kojie-tools/public/", "/outside", "../../missing", null, "DIRECTORY", "LOOKALIKE"]) {
    const f = fixture(t), link = path.join(f.inputRoot, ALIAS); fs.unlinkSync(link);
    if (target === "DIRECTORY") fs.mkdirSync(link);
    else if (target === "LOOKALIKE") fs.symlinkSync("../../kojie-tools/public", link + "-other");
    else if (target) fs.symlinkSync(target, link);
    assert.throws(() => projectSourceAlias(f.options));
    assert.equal(fs.existsSync(f.options.output), false);
  }
});
test("missing, changed or extra built assets refuse even with newly pinned input/record documents", t => {
  for (const change of ["missing", "changed", "extra"]) {
    const f = fixture(t);
    if (change === "missing") fs.unlinkSync(path.join(f.inputRoot, BUILT + "image.png"));
    if (change === "changed") f.put(f.inputRoot, BUILT + "image.png", "CHANGED");
    if (change === "extra") f.put(f.inputRoot, BUILT + "extra.png", "UNDECLARED");
    f.seal();
    assert.throws(() => projectSourceAlias(f.options), /EXACT_PUBLIC_ASSET_SET|PINNED_PUBLIC_ASSET_BYTES/);
    assert.equal(fs.existsSync(f.options.output), false);
  }
});
test("changed or extra source assets cannot be approved by an input inventory", t => {
  for (const name of ["image.png", "extra.png"]) {
    const f = fixture(t); f.put(f.inputRoot, TARGET + name, "CHANGED"); f.seal();
    assert.throws(() => projectSourceAlias(f.options), /PINNED_PUBLIC_ASSET_BYTES|EXACT_PUBLIC_ASSET_SET/);
  }
});
test("retained declarations require exact source/hash/count/unique safe artifact rows", t => {
  for (const field of ["sourceCommit", "artifactCount", "artifactInventorySha256", "installHooks"]) {
    const f = fixture(t); f.receipt[field] = field === "artifactCount" ? 999 : "WRONG";
    f.options.buildReceiptSha256 = hash(fs.readFileSync(f.put(f.records, "build-receipt.json", f.receipt)));
    assert.throws(() => projectSourceAlias(f.options)); assert.equal(fs.existsSync(f.options.output), false);
  }
  for (const change of ["duplicate", "missing-asset-row", "traversal"]) {
    const f = fixture(t);
    if (change === "duplicate") f.artifacts.push(f.artifacts[0]);
    if (change === "missing-asset-row") f.artifacts.splice(f.artifacts.findIndex(row => row.path.startsWith(BUILT)), 1);
    if (change === "traversal") f.artifacts[0].path = "../outside";
    f.saveRecords(); assert.throws(() => projectSourceAlias(f.options));
  }
});
test("wrong external review/receipt pins and unreviewed added bytes refuse", t => {
  for (const key of ["inputReviewSha256", "buildReceiptSha256"]) {
    const f = fixture(t); assert.throws(() => projectSourceAlias({ ...f.options, [key]: "0".repeat(64) }), /HASH_MISMATCH/);
  }
  const f = fixture(t); f.put(f.inputRoot, "unreviewed.txt", "NEW");
  assert.throws(() => projectSourceAlias(f.options), /PROJECTION_INPUT_REVIEW_MISMATCH/);
});
test("unexpected links and private content retain strict refusals", t => {
  for (const name of ["other-link", TARGET + "asset-link"]) {
    const f = fixture(t); fs.symlinkSync("missing", path.join(f.inputRoot, name));
    assert.throws(() => projectSourceAlias(f.options), /ONLY_WORKSPACE_PACKAGE_DIRECTORY_LINKS/);
  }
  const f = fixture(t); f.put(f.inputRoot, ".env.production", "SYNTHETIC_NEVER_REAL");
  assert.throws(() => projectSourceAlias(f.options), /PRIVATE_TREE_INPUT/);
  const key = fixture(t); key.put(key.inputRoot, "fixture.txt", ["-----BEGIN ", "PRIVATE KEY-----"].join(""));
  assert.throws(() => projectSourceAlias(key.options), /PRIVATE_KEY_CONTENT/);
});
test("separate consent and new non-nested output are mandatory", t => {
  const f = fixture(t);
  assert.throws(() => projectSourceAlias({ ...f.options, executionConsent: undefined }), /CONSENT_REQUIRED/);
  for (const root of [f.inputRoot, f.source, f.records])
    assert.throws(() => projectSourceAlias({ ...f.options, output: path.join(root, "nested") }), /SEPARATE_PROJECTION_OUTPUT/);
  assert.equal(fs.existsSync(f.options.output), false);
});
test("post-copy input, build record and output drift preserve a stopped output, never readiness", t => {
  for (const change of ["input", "records", "output", "alias"]) {
    const f = fixture(t);
    assert.throws(() => projectSourceAlias(f.options, { beforeReverify: () => {
      if (change === "input") f.put(f.inputRoot, BUILT + "image.png", "CHANGED");
      if (change === "records") fs.appendFileSync(path.join(f.records, "build-receipt.json"), "\n");
      if (change === "output") f.put(path.join(f.options.output, "workspace"), BUILT + "image.png", "CHANGED");
      if (change === "alias") {
        fs.unlinkSync(path.join(f.inputRoot, ALIAS)); fs.symlinkSync("/outside", path.join(f.inputRoot, ALIAS));
      }
    } }));
    const receipt = JSON.parse(fs.readFileSync(path.join(f.options.output, "projection-receipt.json")));
    assert.equal(receipt.status, "SOURCE_ALIAS_PROJECTION_STOPPED_PRESERVE_OUTPUT");
    assert.equal(receipt.releaseReady, false);
    assert.equal(receipt.copyAttempted, true);
  }
});
test("receipt replacement cannot overwrite an original input through a hard link", t => {
  const f = fixture(t), original = path.join(f.inputRoot, BUILT + "image.png"), bytes = fs.readFileSync(original);
  assert.throws(() => projectSourceAlias(f.options, { beforeReverify: () => {
    const r = path.join(f.options.output, "projection-receipt.json");
    fs.unlinkSync(r); fs.linkSync(original, r);
  } }), /RECEIPT_WRITE_FAILED/);
  assert.deepEqual(fs.readFileSync(original), bytes);
});
test("occupied transformation records refuse instead of overwriting", t => {
  const f = fixture(t);
  assert.throws(() => projectSourceAlias(f.options, { beforeReverify: () =>
    f.put(f.options.output, "alias-transformation.json", "DO_NOT_OVERWRITE") }), /OUTPUT_OCCUPIED/);
  assert.equal(fs.readFileSync(path.join(f.options.output, "alias-transformation.json"), "utf8"), "DO_NOT_OVERWRITE");
});
test("projection and mapping compose through separately reviewed native resources and mocked core packaging", t => {
  const f = fixture(t), result = projectSourceAlias(f.options), workspace = path.join(f.options.output, "workspace");
  const reviewed = JSON.parse(fs.readFileSync(path.join(f.options.output, "workspace-review.json")));
  const runtime = path.join(f.root, "runtime"), node = Buffer.alloc(32);
  node.writeUInt32LE(0xfeedfacf, 0); node.writeUInt32LE(0x0100000c, 4); node.writeUInt32LE(2, 12);
  f.put(runtime, "bin/node", node, 0o755); f.put(runtime, "LICENSE", "SYNTHETIC_LICENSE");
  const rr = f.put(f.root, "runtime-review.json", { schema: "gp.source-only.runtime-input-inventory.v1", files: inventory(runtime).files });
  const selection = f.put(f.root, "selection.json", { schema: "gp.source-only.frozen-runtime-selection.v1",
    sourceCommit: f.options.expectedSource, workspaceFiles: reviewed.files.map(row => row.path),
    workspaceLinks: reviewed.links.map(row => row.path), runtimeFiles: ["bin/node", "LICENSE"] });
  const mapping = { source: f.source, expectedSource: f.options.expectedSource,
    workspaceRoot: workspace, workspaceReviewFile: path.join(f.options.output, "workspace-review.json"),
    workspaceReviewSha256: result.outputReviewSha256, runtimeRoot: runtime, runtimeReviewFile: rr,
    runtimeReviewSha256: hash(fs.readFileSync(rr)), selectionFile: selection, selectionSha256: hash(fs.readFileSync(selection)) };
  const mapped = mapFrozenRuntime({ mode: "plan", ...mapping });
  const mapFile = f.put(f.root, "mapped.json", mapped);
  const output = path.join(f.root, "candidate");
  const staged = stageMappedBundle({ ...mapping, mapFile, mapSha256: hash(fs.readFileSync(mapFile)),
    output, executionConsent: STAGING_CONSENT });
  assert.equal(staged.status, "MAPPED_BUNDLE_STAGED_VERIFIED_NOT_QUALIFIED");
  assert.equal(staged.releaseReady, false);
  assert.equal(staged.inputApproval, "NOT_GRANTED");
  assert.equal(fs.readFileSync(path.join(output, "resources/hub", BUILT, "image.png"), "utf8"),
    fs.readFileSync(path.join(workspace, BUILT, "image.png"), "utf8"));
  assert.equal(fs.existsSync(path.join(output, "resources/hub", ALIAS)), false);
  assert.ok(mapped.files.some(row => row.path === "hub/" + BUILT + "image.png"));
  assert.ok(!mapped.links.some(row => row.path === "hub/" + ALIAS));
  assert.equal(mapped.releaseReady, false); assert.equal(mapped.inputApproval, "NOT_GRANTED");
  const candidate = path.join(output, "candidate-inventory.json"), candidateBytes = fs.readFileSync(candidate);
  const declared = JSON.parse(candidateBytes);
  const review = f.put(f.root, "native-resource-review.json", {
    schema: "gp.native-hub-linked-resource-review.v1", sourceCommit: f.options.expectedSource,
    candidateInventorySha256: hash(candidateBytes), version: "1.0.0",
    macOSRequirements: ["SYNTHETIC_REVIEW_NOT_TARGET_QUALIFICATION"],
    files: declared.files, links: declared.links,
  });
  const appOutput = path.join(f.root, "native-app");
  const native = buildNativeApp({
    source: f.source, expectedSource: f.options.expectedSource, input: path.join(output, "resources"),
    review, reviewSha256: hash(fs.readFileSync(review)), candidate, mode: "build", output: appOutput,
  }, (command, args) => {
    assert.ok(["/usr/bin/xcrun", "/usr/bin/plutil"].includes(command));
    if (command === "/usr/bin/xcrun") f.put(path.dirname(args.at(-1)), path.basename(args.at(-1)), node, 0o755);
    return Buffer.from("");
  }, { platform: "darwin", arch: "arm64", uid: 501 });
  assert.equal(native.resourceLinkCount, declared.links.length);
  assert.equal(native.appExecuted, false); assert.equal(native.releaseReady, false);
  const packageInput = path.join(f.root, "package-input"), app = "mac/GuardianPosseHub.app";
  fs.cpSync(path.join(appOutput, app), path.join(packageInput, app), { recursive: true, verbatimSymlinks: true });
  const elf = Buffer.alloc(64);
  Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2, 1]).copy(elf);
  elf.writeUInt16LE(3, 16); elf.writeUInt16LE(183, 18);
  f.put(packageInput, "pi-fleet-agent/runtime/bin/node", elf, 0o755);
  f.put(packageInput, "pi-fleet-agent/pi-fleet-agent.mjs", "throw Error('DO_NOT_RUN_PI');");
  f.put(packageInput, "pi-fleet-agent/install-pi-fleet-agent.sh", "DO_NOT_RUN_INSTALLER", 0o755);
  const packageLinks = declared.links.map(row => ({ ...row, path: `${app}/Contents/Resources/${row.path}` }));
  const packageReview = f.put(f.root, "core-input-review.json", {
    schema: "gp.core-package-linked-input-review.v1", sourceCommit: f.options.expectedSource, version: "1.0.0",
    runtimeRequirements: { macOS: ["SYNTHETIC_MAC_REQUIREMENTS"], linuxArm64: ["SYNTHETIC_PI_REQUIREMENTS"] },
    files: inspectPackageInputs(packageInput, packageLinks).files, links: packageLinks,
  });
  const packageOutput = path.join(f.root, "core-package"), calls = [];
  const packaged = preparePackages({
    mode: "package", input: packageInput, review: packageReview,
    reviewSha256: hash(fs.readFileSync(packageReview)), expectedSource: f.options.expectedSource,
    output: packageOutput,
  }, (command, args) => {
    calls.push(command);
    if (command === "/usr/bin/tar") return execFileSync(command, args);
    if (command === "/usr/bin/plutil") return Buffer.from({
      CFBundleExecutable: "GuardianPosseHub", CFBundleIdentifier: "com.guardianposse.hub",
      CFBundlePackageType: "APPL", CFBundleShortVersionString: "1.0.0",
    }[args[1]]);
    if (command === "/usr/bin/codesign") { assert.deepEqual(args.slice(0, 3), ["--verify", "--deep", "--strict"]); return ""; }
    assert.equal(command, "/usr/bin/pkgbuild");
    fs.writeFileSync(args.at(-1), "SYNTHETIC_PKG_NOT_NATIVE_OR_INSTALLABLE");
    return "";
  }, { platform: "darwin", arch: "arm64", uid: 501 });
  for (const link of packageLinks)
    assert.equal(fs.readlinkSync(path.join(packageOutput, "payload", link.path)), link.target);
  assert.equal(packaged.releaseReady, false); assert.equal(packaged.signingPerformed, false);
  assert.ok(calls.indexOf("/usr/bin/codesign") < calls.indexOf("/usr/bin/pkgbuild"));
  assert.deepEqual(fs.readFileSync(candidate), candidateBytes);
  assert.deepEqual(packaged.artifacts.map(item => item.file),
    ["pi-fleet-agent-linux-arm64.tar.gz", "mac-hub-arm64.pkg"]);
});
test("bounded review and direct CLI refuse without producing an output", t => {
  const f = fixture(t), old = LIMIT.entries;
  try { LIMIT.entries = 1; assert.throws(() => planSourceAliasProjection(f.planOptions()), /TREE_ENTRY_LIMIT/); }
  finally { LIMIT.entries = old; }
  const cli = spawnSync(process.execPath, [path.join(repo, "scripts/offline/core-release/project-source-alias.mjs"),
    "--project", "--output", f.options.output], { encoding: "utf8" });
  assert.equal(cli.status, 1); assert.match(cli.stderr, /NO_NATIVE_CLI/);
  assert.equal(fs.existsSync(f.options.output), false);
});
