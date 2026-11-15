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
