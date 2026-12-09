import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { mapFrozenRuntime, main } from "../map-frozen-runtime.mjs";
import { reviewFrozenWorkspace, assembleReviewedMacWorkspace } from "../frozen-workspace-assembly.mjs";
import { hash, inventory, LIMIT } from "../production-dependency-inputs.mjs";
import { stageMappedBundle, STAGING_CONSENT } from "../stage-mapped-bundle.mjs";
import { inspectResources } from "../build-native-app.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const git = (root, ...args) => execFileSync("git", ["-C", root, ...args],
  { stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
const identity = { name: git(repo, "log", "-1", "--format=%cn"), email: git(repo, "log", "-1", "--format=%ce") };
const OWNER = "scripts/offline/mac-owner-access.mjs";
const PROTOCOL = "artifacts/api-server/src/lib/macOwnerProtocol.cjs";
function fixture(t) {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "gp-runtime-map-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, "source"), workspace = path.join(root, "workspace"), runtime = path.join(root, "runtime");
  function put(base, name, value, mode = 0o644) {
    const file = path.join(base, name);
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.writeFileSync(file, typeof value === "object" && !Buffer.isBuffer(value) ? JSON.stringify(value) : value);
    fs.chmodSync(file, mode);
    return file;
  }
  const metadata = {
    "package.json": { private: true, packageManager: "pnpm@10.26.1", engines: { node: "22.x" } },
    "pnpm-lock.yaml": "lockfileVersion: '9.0'\n",
    "pnpm-workspace.yaml": "packages:\n  - artifacts/*\n  - lib/*\n",
    "artifacts/api-server/package.json": { name: "@fixture/api", dependencies: { vendor: "1.0.0" } },
    "lib/nucleus-sdk/package.json": { name: "@fixture/runtime", version: "1.0.0", main: "dist/index.js" },
    "artifacts/toy/package.json": { name: "@fixture/toy", scripts: { build: "touch MUST_NOT_EXIST" } },
    [OWNER]: "throw Error('owner must not execute');",
    [PROTOCOL]: "throw Error('protocol must not execute');",
  };
  for (const [name, value] of Object.entries(metadata)) {
    put(source, name, value); put(workspace, name, value);
  }
  put(source, "artifacts/toy/vite.config.ts", "throw Error('config must not execute');");
  git(source, "init", "-q");
  const commit = () => {
    git(source, "add", ".");
    git(source, "-c", `user.name=${identity.name}`, "-c", `user.email=${identity.email}`,
      "commit", "-qm", "Synthetic frozen runtime fixture");
    return git(source, "rev-parse", "HEAD");
  };
  for (const name of ["artifacts/api-server/dist/index.mjs", "artifacts/api-server/dist/aiEscapeSimulationWorker.mjs",
    "artifacts/api-server/dist/chunk.mjs", "lib/nucleus-sdk/dist/index.js",
    "artifacts/toy/dist/public/index.html", "artifacts/toy/dist/public/assets/app.js"])
    put(workspace, name, "throw Error('synthetic payload must not execute');");
  put(workspace, "node_modules/.pnpm/lock.yaml", metadata["pnpm-lock.yaml"]);
  put(workspace, "node_modules/.modules.yaml", `storeDir: ${workspace}/private-store\n`);
  put(workspace, "node_modules/vendor/package.json", { name: "vendor", version: "1.0.0" });
  put(workspace, "node_modules/vendor/data.txt", "REQUIRED_ASSET");
  put(workspace, "README.md", "Unselected source-only documentation");
  fs.mkdirSync(path.join(workspace, "node_modules/@fixture"), { recursive: true, mode: 0o700 });
  const link = path.join(workspace, "node_modules/@fixture/runtime");
  fs.symlinkSync(path.relative(path.dirname(link), path.join(workspace, "lib/nucleus-sdk")), link);
  const node = Buffer.alloc(32);
  node.writeUInt32LE(0xfeedfacf, 0); node.writeUInt32LE(0x0100000c, 4); node.writeUInt32LE(2, 12);
  put(runtime, "bin/node", node, 0o755); put(runtime, "LICENSE", "SYNTHETIC_RUNTIME_LICENSE");
  const options = { mode: "plan", source, expectedSource: commit(), workspaceRoot: workspace, runtimeRoot: runtime };
  let reviewed, runtimeReview, selection;
  function seal() {
    reviewed = reviewFrozenWorkspace({
      inputRoot: workspace, expectedRootLockSha256: hash(fs.readFileSync(path.join(source, "pnpm-lock.yaml"))),
    });
    runtimeReview = { schema: "gp.source-only.runtime-input-inventory.v1", files: inventory(runtime).files };
    selection = { schema: "gp.source-only.frozen-runtime-selection.v1", sourceCommit: options.expectedSource,
      workspaceFiles: reviewed.files.map(row => row.path).filter(name => name !== "README.md"),
      workspaceLinks: reviewed.links.map(row => row.path), runtimeFiles: runtimeReview.files.map(row => row.path) };
    save();
  }
  function save() {
    for (const [key, value] of [["workspaceReview", reviewed], ["runtimeReview", runtimeReview], ["selection", selection]]) {
      const file = put(root, key + ".json", value);
      options[key + "File"] = file; options[key + "Sha256"] = hash(fs.readFileSync(file));
    }
  }
  seal();
  return { root, source, workspace, runtime, options, put, link, commit, seal, save,
    get selection() { return selection; }, get reviewed() { return reviewed; } };
}

test("read-only mapping is deterministic and preserves exact layout, hashes, links and omissions", t => {
  const f = fixture(t), before = fs.readdirSync(f.root), index = fs.readFileSync(path.join(f.source, ".git/index"));
  const report = mapFrozenRuntime(f.options);
  assert.deepEqual(report, mapFrozenRuntime(f.options));
  assert.deepEqual(fs.readdirSync(f.root), before);
  assert.deepEqual(fs.readFileSync(path.join(f.source, ".git/index")), index);
  assert.equal(git(f.source, "status", "--porcelain"), "");
  assert.equal(report.schema, "gp.source-only.frozen-runtime-map.v1");
  assert.equal(report.files.find(row => row.path === "hub/node_modules/vendor/data.txt").sha256, hash(Buffer.from("REQUIRED_ASSET")));
  assert.equal(report.links[0].path, "hub/node_modules/@fixture/runtime");
  assert.equal(report.links[0].target, fs.readlinkSync(f.link));
  assert.equal(report.excludedInstallerMetadata.length, 1);
  assert.equal(report.unselectedWorkspaceFileCount, 1);
  assert.ok(!report.files.some(row => row.path.includes(".modules.yaml")));
  assert.equal(fs.existsSync(path.join(f.source, "MUST_NOT_EXIST")), false);
  assert.ok(!JSON.stringify(report).includes(f.root));
  for (const key of ["filesCopied", "payloadExecuted", "packageManagerExecuted", "signingPerformed", "servicesChanged",
    "installed", "published", "releaseReady", "sourceBuildBindingVerified", "selectedDependencyGraphVerified",
    "frozenInstallExecutionVerified", "nativeProductionIntegrationEnabled"]) assert.equal(report[key], false);
  assert.equal(report.inputApproval, "NOT_GRANTED");
  assert.match(report.nodeHeaderCheck, /HEADER_ONLY_NOT_PROVENANCE_OR_ABI/);
  assert.ok(report.blockers.includes("LINK_AWARE_NATIVE_RESOURCE_CONSUMER_NOT_QUALIFIED"));
});
test("every required API, worker, SDK, frontend, owner and runtime entry must be explicitly selected", t => {
  for (const name of ["artifacts/api-server/dist/index.mjs", "artifacts/api-server/dist/aiEscapeSimulationWorker.mjs",
    "lib/nucleus-sdk/dist/index.js", "artifacts/toy/dist/public/index.html", OWNER, PROTOCOL]) {
    const f = fixture(t);
    f.selection.workspaceFiles = f.selection.workspaceFiles.filter(row => row !== name); f.save();
    assert.throws(() => mapFrozenRuntime(f.options), /REQUIRED_WORKSPACE_RESOURCE_MISSING/);
  }
  for (const name of ["bin/node", "LICENSE"]) {
    const f = fixture(t); f.selection.runtimeFiles = f.selection.runtimeFiles.filter(row => row !== name); f.save();
    assert.throws(() => mapFrozenRuntime(f.options), /REQUIRED_RUNTIME_RESOURCE_MISSING/);
  }
});
test("split chunks, frontend assets and dependency data cannot be silently omitted", t => {
  for (const name of ["artifacts/api-server/dist/chunk.mjs", "artifacts/toy/dist/public/assets/app.js",
    "node_modules/vendor/data.txt"]) {
    const f = fixture(t); f.selection.workspaceFiles = f.selection.workspaceFiles.filter(row => row !== name); f.save();
    assert.throws(() => mapFrozenRuntime(f.options), /INCOMPLETE_COMPILED_OR_DEPENDENCY_TREE/);
  }
});
test("newly discovered frontends are mandatory, not a fixed historical count", t => {
  const f = fixture(t);
  f.put(f.source, "artifacts/extra/package.json", { name: "@fixture/extra", scripts: { build: "DO_NOT_RUN" } });
  f.put(f.source, "artifacts/extra/vite.config.ts", "synthetic");
  f.options.expectedSource = f.commit(); f.seal();
  assert.throws(() => mapFrozenRuntime(f.options), /REQUIRED_WORKSPACE_RESOURCE_MISSING/);
  f.put(f.workspace, "artifacts/extra/dist/public/index.html", "synthetic frontend"); f.seal();
  assert.ok(mapFrozenRuntime(f.options).completeCompiledTrees.includes("hub/artifacts/extra/dist/public"));
});
test("missing workspace links and unselected target manifests refuse", t => {
  const f = fixture(t); f.selection.workspaceLinks = []; f.save();
  assert.throws(() => mapFrozenRuntime(f.options), /REQUIRED_WORKSPACE_LINK_MISSING/);
  const other = fixture(t);
  other.put(other.workspace, "lib/other/package.json", { name: "@fixture/other" });
  const link = path.join(other.workspace, "node_modules/@fixture/other");
  fs.symlinkSync("../../lib/other", link); other.seal();
  other.selection.workspaceFiles = other.selection.workspaceFiles.filter(name => name !== "lib/other/package.json"); other.save();
  assert.throws(() => mapFrozenRuntime(other.options), /MAPPED_WORKSPACE_LINK_TARGET_MISSING/);
});
test("unreviewed additions and changed bytes in workspace or runtime refuse", t => {
  for (const where of ["workspace", "runtime"]) {
    const f = fixture(t); f.put(f[where], "unreviewed.txt", "NEW");
    assert.throws(() => mapFrozenRuntime(f.options), /REVIEW_MISMATCH/);
  }
  const f = fixture(t); f.put(f.workspace, "node_modules/vendor/data.txt", "CHANGED");
  assert.throws(() => mapFrozenRuntime(f.options), /WORKSPACE_REVIEW_MISMATCH/);
});
test("selection cannot name unknown inputs, duplicate paths or traversal paths", t => {
  for (const name of ["not-in-inventory", "../outside", "/absolute", "lib\\escape", "node_modules/vendor/data.txt"]) {
    const f = fixture(t); f.selection.workspaceFiles.push(name); f.save();
    assert.throws(() => mapFrozenRuntime(f.options), /UNREVIEWED_SELECTED_INPUT|UNSAFE_RELATIVE_PATH|DUPLICATE_SELECTED_PATH/);
  }
});
test("review pins, source pin, selection source and unknown approval fields cannot be substituted", t => {
  for (const key of ["workspaceReviewSha256", "runtimeReviewSha256", "selectionSha256", "expectedSource"]) {
    const f = fixture(t);
    assert.throws(() => mapFrozenRuntime({ ...f.options, [key]: "0".repeat(key === "expectedSource" ? 40 : 64) }));
  }
  const f = fixture(t); f.selection.sourceCommit = "0".repeat(40); f.save();
  assert.throws(() => mapFrozenRuntime(f.options), /EXACT_SOURCE_SELECTION_REQUIRED/);
  const other = fixture(t); other.selection.executionAuthorized = true; other.save();
  assert.throws(() => mapFrozenRuntime(other.options), /EXACT_SOURCE_SELECTION_REQUIRED/);
  assert.throws(() => mapFrozenRuntime({ ...other.options, output: path.join(other.root, "out") }), /READ_ONLY_MAP_OPTIONS/);
});
test("a freshly reviewed different source file still cannot replace pinned metadata or helpers", t => {
  for (const name of [OWNER, PROTOCOL, "artifacts/api-server/package.json", "package.json"]) {
    const f = fixture(t); f.put(f.workspace, name, "CHANGED"); f.seal();
    assert.throws(() => mapFrozenRuntime(f.options), /MAPPED_SOURCE_BYTES_DIFFER/);
  }
});
test("privacy refusals apply even to unselected source files; unsafe links are never followed", t => {
  for (const [name, content] of [[".env.production", "SYNTHETIC_NEVER_A_CREDENTIAL"],
    ["node_modules/vendor/fixture.js", ["-----BEGIN ", "PRIVATE KEY-----"].join("")]]) {
    const f = fixture(t); f.put(f.workspace, name, content);
    assert.throws(() => mapFrozenRuntime(f.options), /PRIVATE_/);
  }
  for (const target of ["/outside", "../../missing", "../../node_modules/vendor"]) {
    const f = fixture(t); fs.unlinkSync(f.link); fs.symlinkSync(target, f.link);
    assert.throws(() => mapFrozenRuntime(f.options));
  }
  const f = fixture(t);
  fs.symlinkSync("../../../outside", path.join(f.workspace, "artifacts/toy/source-alias"));
  assert.throws(() => mapFrozenRuntime(f.options), /ONLY_WORKSPACE_PACKAGE_DIRECTORY_LINKS/);
});
test("reviewed state or key filenames cannot become delivered resources", t => {
  for (const name of ["logs/history.txt", "data/state.db", "data/private.pem"]) {
    const f = fixture(t); f.put(f.workspace, name, "SYNTHETIC_NOT_A_SECRET"); f.seal();
    assert.throws(() => mapFrozenRuntime(f.options), /PRIVATE_DELIVERY_PATH_REFUSED/);
  }
});
test("wrong Node architecture, executable mode and runtime links refuse without execution", t => {
  const f = fixture(t); f.put(f.runtime, "bin/node", Buffer.alloc(32), 0o755); f.seal();
  assert.throws(() => mapFrozenRuntime(f.options), /ARM64_NODE_HEADER_REQUIRED/);
  const other = fixture(t); fs.chmodSync(path.join(other.runtime, "bin/node"), 0o644); other.seal();
  assert.throws(() => mapFrozenRuntime(other.options), /ARM64_NODE_HEADER_REQUIRED/);
  const linked = fixture(t); fs.symlinkSync("LICENSE", path.join(linked.runtime, "alias"));
  assert.throws(() => mapFrozenRuntime(linked.options), /TREE_LINK_REFUSED/);
});
test("post-scan input and review drift refuse instead of returning a stale map", t => {
  for (const which of ["runtime", "selection"]) {
    const f = fixture(t), original = fs.readdirSync;
    let scans = 0;
    const mocked = t.mock.method(fs, "readdirSync", function (name, ...args) {
      if (name === f.runtime && ++scans === 2) {
        if (which === "runtime") f.put(f.runtime, "LICENSE", "CHANGED");
        else fs.appendFileSync(f.options.selectionFile, "\n");
      }
      return original.call(this, name, ...args);
    });
    assert.throws(() => mapFrozenRuntime(f.options), /MAPPING_INPUT_DRIFT|INPUT_HASH_MISMATCH/);
    mocked.mock.restore();
  }
});
test("mapping budgets fail closed", t => {
  const f = fixture(t), before = LIMIT.entries;
  try { LIMIT.entries = 1; assert.throws(() => mapFrozenRuntime(f.options), /TREE_ENTRY_LIMIT|BOUNDED_EXACT_SELECTION/); }
  finally { LIMIT.entries = before; }
});
test("CLI accepts read-only inputs only; mapping never enables the native assembler", t => {
  const f = fixture(t);
  const flags = { source: "--source", expectedSource: "--expected-source", workspaceRoot: "--workspace",
    workspaceReviewFile: "--workspace-review", workspaceReviewSha256: "--workspace-review-sha256",
    runtimeRoot: "--runtime", runtimeReviewFile: "--runtime-review", runtimeReviewSha256: "--runtime-review-sha256",
    selectionFile: "--selection", selectionSha256: "--selection-sha256" };
  const args = ["--plan", ...Object.entries(flags).flatMap(([key, flag]) => [flag, f.options[key]])];
  assert.equal(main(args).releaseReady, false);
  for (const bad of [["--assemble"], ["--plan", "--plan"], [...args, "--output", path.join(f.root, "out")],
    [...args, "--approve"], [...args, "--fetch"]]) assert.throws(() => main(bad));
  const child = spawnSync(process.execPath, [path.join(repo, "scripts/offline/core-release/map-frozen-runtime.mjs"),
    "--plan", "--output", path.join(f.root, "out")], { encoding: "utf8" });
  assert.equal(child.status, 1);
  assert.match(child.stderr, /^RUNTIME_MAPPING_REFUSED:/);
  assert.ok(!child.stderr.includes(f.root));
  assert.equal(fs.existsSync(path.join(f.root, "out")), false);
  assert.throws(() => assembleReviewedMacWorkspace({ map: mapFrozenRuntime(f.options) }), /INTEGRATION_NOT_REVIEWED/);
});

function stagingFixture(t) {
  const f = fixture(t), mapped = mapFrozenRuntime(f.options);
  const mapFile = f.put(f.root, "mapped.json", mapped);
  const { mode, ...inputs } = f.options;
  return { ...f, mapped, staging: { ...inputs, mapFile, mapSha256: hash(fs.readFileSync(mapFile)),
    output: path.join(f.root, "candidate"), executionConsent: STAGING_CONSENT } };
}

test("mapped staging delivers exact files, modes and package links without executing payloads", t => {
  const f = stagingFixture(t), result = stageMappedBundle(f.staging);
  assert.equal(result.status, "MAPPED_BUNDLE_STAGED_VERIFIED_NOT_QUALIFIED");
  assert.equal(result.copiedFileCount, f.mapped.files.length);
  assert.equal(result.copiedLinkCount, f.mapped.links.length);
  assert.equal(result.originalInputReverification, "PASS");
  assert.equal(result.deliveredInventoryVerification, "PASS");
  for (const item of f.mapped.files) {
    const full = path.join(f.staging.output, "resources", item.path);
    assert.equal(hash(fs.readFileSync(full)), item.sha256);
    assert.equal(fs.statSync(full).mode & 0o777, item.mode);
  }
  for (const link of f.mapped.links)
    assert.equal(fs.readlinkSync(path.join(f.staging.output, "resources", link.path)), link.target);
  const bytes = fs.readFileSync(path.join(f.staging.output, "candidate-inventory.json"));
  assert.equal(hash(bytes), result.candidateInventorySha256);
  assert.equal(JSON.parse(bytes).schema, "gp.source-only.mapped-bundle-candidate.v1");
  assert.equal(fs.statSync(f.staging.output).mode & 0o777, 0o700);
  assert.equal(fs.statSync(path.join(f.staging.output, "staging-receipt.json")).mode & 0o777, 0o600);
  assert.equal(fs.existsSync(path.join(f.staging.output, "resources/hub/README.md")), false);
  assert.equal(fs.existsSync(path.join(f.staging.output, "resources/hub/node_modules/.modules.yaml")), false);
  assert.equal(fs.existsSync(path.join(f.source, "MUST_NOT_EXIST")), false);
  assert.ok(!JSON.stringify(result).includes(f.root));
  assert.deepEqual(result.blockers, f.mapped.blockers);
  for (const key of ["sourceBuildBindingVerified", "frozenInstallExecutionVerified", "selectedDependencyGraphVerified",
    "nativeProductionIntegrationEnabled", "payloadExecuted", "packageManagerExecuted", "buildPerformed",
    "signingPerformed", "servicesChanged", "installed", "published", "releaseReady"])
    assert.equal(result[key], false);
  assert.equal(result.inputApproval, "NOT_GRANTED");
  assert.throws(() => inspectResources(path.join(f.staging.output, "resources"), f.source), /RESOURCE_LINK_REFUSED/);
  assert.throws(() => assembleReviewedMacWorkspace(result), /INTEGRATION_NOT_REVIEWED/);
});
test("staging requires independent exact consent and rejects approval or execution options", t => {
  for (const patch of [{ executionConsent: undefined }, { executionConsent: "APPROVED" },
    { releaseReady: true }, { execute: true }, { mode: "assemble" }]) {
    const f = stagingFixture(t);
    assert.throws(() => stageMappedBundle({ ...f.staging, ...patch }), /CONSENT_REQUIRED/);
    assert.equal(fs.existsSync(f.staging.output), false);
  }
});
test("a repinned map cannot forge paths, omissions, content, link targets or approval", t => {
  for (const edit of [
    m => { m.files[0].path = "../outside"; },
    m => { m.files.pop(); },
    m => { m.files[0].sha256 = "0".repeat(64); },
    m => { m.files[0].input = "../outside"; },
    m => { m.links[0].target = "/outside"; },
    m => { m.links[0].targetManifestSha256 = "0".repeat(64); },
    m => { m.releaseReady = true; },
  ]) {
    const f = stagingFixture(t); edit(f.mapped);
    f.put(f.root, "mapped.json", f.mapped); f.staging.mapSha256 = hash(fs.readFileSync(f.staging.mapFile));
    assert.throws(() => stageMappedBundle(f.staging), /PINNED_MAP_DIFFERS/);
    assert.equal(fs.existsSync(f.staging.output), false);
  }
});
test("changed or missing externally pinned map refuses before creating a candidate", t => {
  for (const change of ["hash", "missing", "link"]) {
    const f = stagingFixture(t);
    if (change === "hash") fs.appendFileSync(f.staging.mapFile, "\n");
    else {
      fs.unlinkSync(f.staging.mapFile);
      if (change === "link") fs.symlinkSync(f.options.selectionFile, f.staging.mapFile);
    }
    assert.throws(() => stageMappedBundle(f.staging));
    assert.equal(fs.existsSync(f.staging.output), false);
  }
});
test("changed input bytes or link geometry cannot reuse an older map", t => {
  for (const change of ["workspace", "runtime", "link"]) {
    const f = stagingFixture(t);
    if (change === "workspace") f.put(f.workspace, "node_modules/vendor/data.txt", "CHANGED");
    if (change === "runtime") f.put(f.runtime, "LICENSE", "CHANGED");
    if (change === "link") { fs.unlinkSync(f.link); fs.symlinkSync("/outside", f.link); }
    assert.throws(() => stageMappedBundle(f.staging));
    assert.equal(fs.existsSync(f.staging.output), false);
  }
});
test("occupied files, directories and symbolic outputs are preserved without resume", t => {
  for (const kind of ["file", "directory", "link"]) {
    const f = stagingFixture(t);
    if (kind === "file") f.put(f.root, "candidate", "PRESERVE");
    if (kind === "directory") f.put(f.staging.output, "sentinel", "PRESERVE");
    if (kind === "link") fs.symlinkSync(f.workspace, f.staging.output);
    assert.throws(() => stageMappedBundle(f.staging), /OUTPUT_OCCUPIED/);
    if (kind === "link") assert.equal(fs.readlinkSync(f.staging.output), f.workspace);
    else assert.equal(fs.readFileSync(kind === "file" ? f.staging.output :
      path.join(f.staging.output, "sentinel"), "utf8"), "PRESERVE");
  }
});
test("overlapping roots, review destinations and linked parents refuse", t => {
  for (const location of ["source", "workspace", "runtime", "review", "parent"]) {
    const f = stagingFixture(t);
    if (location === "review") f.staging.output = f.staging.mapFile;
    else if (location === "parent") {
      fs.symlinkSync(f.root, path.join(f.root, "linked-parent"));
      f.staging.output = path.join(f.root, "linked-parent/candidate");
    } else f.staging.output = path.join(f[location], "candidate");
    assert.throws(() => stageMappedBundle(f.staging), /SEPARATE_MAPPED_OUTPUT|UNSAFE_DIRECTORY/);
    assert.equal(fs.existsSync(path.join(f.workspace, "candidate")), false);
  }
});
test("input, review, map and source drift stop with retained failure receipts", t => {
  for (const change of ["workspace", "runtime", "selection", "map", "source"]) {
    const f = stagingFixture(t);
    assert.throws(() => stageMappedBundle(f.staging, { beforeReverify: () => {
      if (change === "workspace") f.put(f.workspace, "node_modules/vendor/data.txt", "CHANGED");
      if (change === "runtime") f.put(f.runtime, "LICENSE", "CHANGED");
      if (change === "selection") fs.appendFileSync(f.options.selectionFile, "\n");
      if (change === "map") fs.appendFileSync(f.staging.mapFile, "\n");
      if (change === "source") f.put(f.source, OWNER, "CHANGED");
    } }));
    const receipt = JSON.parse(fs.readFileSync(path.join(f.staging.output, "staging-receipt.json")));
    assert.equal(receipt.status, "MAPPED_STAGING_STOPPED_PRESERVE_OUTPUT");
    assert.equal(receipt.deliveredInventoryVerification, "NOT_COMPLETED");
    assert.equal(receipt.releaseReady, false);
    assert.equal(fs.existsSync(path.join(f.staging.output, "candidate-inventory.json")), false);
  }
});
test("changed delivered bytes, modes, links, manifests and missing or extra entries refuse", t => {
  for (const change of ["bytes", "mode", "link", "manifest", "missing", "extra", "empty", "linked-directory", "hardlink"]) {
    const f = stagingFixture(t);
    assert.throws(() => stageMappedBundle(f.staging, { beforeReverify: () => {
      const resources = path.join(f.staging.output, "resources"), hub = path.join(resources, "hub");
      const file = path.join(hub, "node_modules/vendor/data.txt");
      if (change === "bytes") fs.writeFileSync(file, "CHANGED");
      if (change === "mode") fs.chmodSync(file, 0o600);
      if (change === "link") {
        const link = path.join(resources, f.mapped.links[0].path);
        fs.unlinkSync(link); fs.symlinkSync("/outside", link);
      }
      if (change === "manifest") f.put(hub, "lib/nucleus-sdk/package.json", { name: "wrong" });
      if (change === "missing") fs.unlinkSync(file);
      if (change === "extra") f.put(hub, "extra.txt", "UNMAPPED");
      if (change === "empty") fs.mkdirSync(path.join(resources, "empty"));
      if (change === "linked-directory") {
        const dir = path.join(hub, "node_modules/vendor");
        fs.renameSync(dir, path.join(f.root, "moved-vendor")); fs.symlinkSync(path.join(f.root, "moved-vendor"), dir);
      }
      if (change === "hardlink") {
        fs.unlinkSync(file); fs.linkSync(path.join(f.workspace, "node_modules/vendor/data.txt"), file);
      }
    } }));
    const receipt = JSON.parse(fs.readFileSync(path.join(f.staging.output, "staging-receipt.json")));
    assert.equal(receipt.status, "MAPPED_STAGING_STOPPED_PRESERVE_OUTPUT");
    assert.equal(receipt.deliveredInventoryVerification, "NOT_COMPLETED");
  }
});
test("receipt hardlink replacement cannot overwrite an original input", t => {
  const f = stagingFixture(t), original = path.join(f.workspace, "node_modules/vendor/data.txt");
  const before = fs.readFileSync(original);
  assert.throws(() => stageMappedBundle(f.staging, { beforeReverify: () => {
    const receipt = path.join(f.staging.output, "staging-receipt.json");
    fs.unlinkSync(receipt); fs.linkSync(original, receipt);
  } }), /RECEIPT_WRITE_FAILED_PRESERVE_OUTPUT/);
  assert.deepEqual(fs.readFileSync(original), before);
});
test("an occupied candidate inventory is never overwritten", t => {
  const f = stagingFixture(t);
  assert.throws(() => stageMappedBundle(f.staging, { beforeReverify: () =>
    f.put(f.staging.output, "candidate-inventory.json", "PRESERVE") }), /UNEXPECTED_MAPPED_STAGING_RECORD/);
  assert.equal(fs.readFileSync(path.join(f.staging.output, "candidate-inventory.json"), "utf8"), "PRESERVE");
});
test("direct staging CLI never stages, executes or enables native packaging", t => {
  const f = stagingFixture(t);
  const child = spawnSync(process.execPath, [path.join(repo, "scripts/offline/core-release/stage-mapped-bundle.mjs"),
    "--assemble", "--output", f.staging.output], { encoding: "utf8" });
  assert.equal(child.status, 1);
  assert.equal(child.stderr.trim(), "SOURCE_ONLY_MAPPED_STAGING_NO_NATIVE_CLI");
  assert.equal(fs.existsSync(f.staging.output), false);
});

test("copy failure preserves a stopped candidate and accurate completed-file count", t => {
  const f = stagingFixture(t), original = fs.writeFileSync;
  let copies = 0;
  t.mock.method(fs, "writeFileSync", function (file, ...args) {
    if (String(file).startsWith(path.join(f.staging.output, "resources") + path.sep) && ++copies === 3)
      throw Object.assign(Error("SYNTHETIC_COPY_FAILURE"), { code: "EIO" });
    return original.call(this, file, ...args);
  });
  assert.throws(() => stageMappedBundle(f.staging), /SYNTHETIC_COPY_FAILURE/);
  const receipt = JSON.parse(fs.readFileSync(path.join(f.staging.output, "staging-receipt.json")));
  assert.equal(receipt.status, "MAPPED_STAGING_STOPPED_PRESERVE_OUTPUT");
  assert.equal(receipt.copiedFileCount, 2);
  assert.equal(receipt.releaseReady, false);
  assert.equal(fs.existsSync(path.join(f.staging.output, "candidate-inventory.json")), false);
});
test("receipt short writes and flush failures never return verified success", t => {
  for (const operation of ["writeSync", "fsyncSync"]) {
    const f = stagingFixture(t), original = fs[operation];
    let first = true;
    const mock = t.mock.method(fs, operation, function (...args) {
      if (first) {
        first = false;
        if (operation === "writeSync") return 0;
        throw Error("SYNTHETIC_FLUSH_FAILURE");
      }
      return original.apply(this, args);
    });
    assert.throws(() => stageMappedBundle(f.staging), /SHORT_WRITE|SYNTHETIC_FLUSH_FAILURE/);
    mock.mock.restore();
    const receipt = JSON.parse(fs.readFileSync(path.join(f.staging.output, "staging-receipt.json")));
    assert.equal(receipt.status, "MAPPED_STAGING_STOPPED_PRESERVE_OUTPUT");
    assert.equal(receipt.deliveredInventoryVerification, "NOT_COMPLETED");
  }
});
test("candidate record write failure cannot produce a verified staging receipt", t => {
  const f = stagingFixture(t), original = fs.writeFileSync;
  t.mock.method(fs, "writeFileSync", function (file, ...args) {
    if (file === path.join(f.staging.output, "candidate-inventory.json")) throw Error("SYNTHETIC_RECORD_FAILURE");
    return original.call(this, file, ...args);
  });
  assert.throws(() => stageMappedBundle(f.staging), /SYNTHETIC_RECORD_FAILURE/);
  const receipt = JSON.parse(fs.readFileSync(path.join(f.staging.output, "staging-receipt.json")));
  assert.equal(receipt.status, "MAPPED_STAGING_STOPPED_PRESERVE_OUTPUT");
  assert.equal(receipt.deliveredInventoryVerification, "NOT_COMPLETED");
});
test("two fresh candidates from identical pins have identical inventory bytes and receipts", t => {
  const f = stagingFixture(t), first = stageMappedBundle(f.staging);
  const secondOutput = path.join(f.root, "second-candidate");
  const second = stageMappedBundle({ ...f.staging, output: secondOutput });
  assert.deepEqual(second, first);
  assert.deepEqual(fs.readFileSync(path.join(secondOutput, "candidate-inventory.json")),
    fs.readFileSync(path.join(f.staging.output, "candidate-inventory.json")));
});
test("unmapped staging sidecars and replaced private output roots never qualify", t => {
  const f = stagingFixture(t);
  assert.throws(() => stageMappedBundle(f.staging, { beforeReverify: () =>
    f.put(f.staging.output, "extra.txt", "UNMAPPED") }), /UNEXPECTED_MAPPED_STAGING_RECORD/);
  const other = stagingFixture(t);
  assert.throws(() => stageMappedBundle(other.staging, { beforeReverify: () =>
    fs.chmodSync(other.staging.output, 0o755) }), /RECEIPT_WRITE_FAILED_PRESERVE_OUTPUT/);
});
test("a corrupted candidate record cannot produce a verified staging receipt", t => {
  const f = stagingFixture(t), original = fs.writeFileSync;
  t.mock.method(fs, "writeFileSync", function (file, bytes, ...args) {
    return original.call(this, file, file === path.join(f.staging.output, "candidate-inventory.json") ?
      Buffer.from("CORRUPTED") : bytes, ...args);
  });
  assert.throws(() => stageMappedBundle(f.staging), /MAPPED_CANDIDATE_RECORD_CHANGED/);
  const receipt = JSON.parse(fs.readFileSync(path.join(f.staging.output, "staging-receipt.json")));
  assert.equal(receipt.status, "MAPPED_STAGING_STOPPED_PRESERVE_OUTPUT");
});
