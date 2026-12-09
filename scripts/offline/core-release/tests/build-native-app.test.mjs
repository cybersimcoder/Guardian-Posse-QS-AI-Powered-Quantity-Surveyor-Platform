import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { buildNativeApp, inspectResources, main } from "../build-native-app.mjs";
import { inspectPackageLink } from "../reviewed-package-links.mjs";
import { inspectPackageInputs, preparePackages } from "../prepare-packages.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const SOURCE = "scripts/offline/core-release/native-app/GuardianPosseHub.swift";
const OWNER = "scripts/offline/mac-owner-access.mjs";
const PROTOCOL = "artifacts/api-server/src/lib/macOwnerProtocol.cjs";
const mac = { platform: "darwin", arch: "arm64", uid: 501 };
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const git = (root, ...args) => execFileSync("git", ["-C", root, ...args], { stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
const identity = {
  name: git(repo, "log", "-1", "--format=%cn"),
  email: git(repo, "log", "-1", "--format=%ce"),
};
function executable() {
  const bytes = Buffer.alloc(32);
  bytes.writeUInt32LE(0xfeedfacf, 0); bytes.writeUInt32LE(0x0100000c, 4);
  bytes.writeUInt32LE(2, 12);
  return bytes;
}
function fixture(t) {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "gp-native-app-fixture-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, "source"), input = path.join(root, "resources");
  const put = (base, name, value, mode = 0o644) => {
    const full = path.join(base, name);
    fs.mkdirSync(path.dirname(full), { recursive: true, mode: 0o755 });
    fs.writeFileSync(full, value, { mode }); fs.chmodSync(full, mode);
  };
  for (const name of [SOURCE, OWNER, PROTOCOL])
    put(source, name, fs.readFileSync(path.join(repo, name)));
  put(source, "artifacts/toy/package.json", JSON.stringify({ name: "synthetic-native-fixture", scripts: { build: "not run" } }));
  put(source, "artifacts/toy/vite.config.ts", "// Synthetic product discovery fixture, not a real frontend.\n");
  git(source, "init", "-q");
  git(source, "add", ".");
  git(source, "-c", `user.name=${identity.name}`, "-c", `user.email=${identity.email}`, "commit", "-qm", "Synthetic native-source fixture");
  for (const name of [OWNER, PROTOCOL]) put(input, `hub/${name}`, fs.readFileSync(path.join(source, name)));
  for (const name of ["hub/artifacts/api-server/dist/index.mjs", "hub/lib/nucleus-sdk/dist/index.js", "hub/artifacts/toy/dist/public/index.html"])
    put(input, name, "Synthetic compiled fixture, not runtime evidence.\n");
  put(input, "runtime/bin/node", executable(), 0o755);
  const review = path.join(root, "review.json");
  const declared = {
    schema: "gp.native-hub-resource-review.v1", sourceCommit: git(source, "rev-parse", "HEAD"),
    version: "1.0.0", macOSRequirements: ["Synthetic requirements declaration, NOT real dependency closure"],
    files: inspectResources(input, source).files,
  };
  const options = { source, input, review, expectedSource: declared.sourceCommit, mode: "plan" };
  const save = () => {
    const bytes = JSON.stringify(declared) + "\n";
    fs.writeFileSync(review, bytes, { mode: 0o600 }); options.reviewSha256 = hash(bytes);
  };
  save();
  return { root, source, input, declared, options, save, put };
}

test("plan verifies a clean pinned source and exact external resource review without native tools or writes", t => {
  const f = fixture(t), before = fs.readdirSync(f.root);
  const result = buildNativeApp(f.options, () => assert.fail("plan executed native command"));
  assert.equal(result.sourceCommit, f.options.expectedSource);
  assert.equal(result.status, "NATIVE_APP_PLAN_ONLY_NOT_BUILT");
  assert.equal(result.launcherSourceSha256, hash(fs.readFileSync(path.join(f.source, SOURCE))));
  assert.equal(result.releaseReady, false); assert.equal(result.appExecuted, false);
  assert.equal(result.developerIdSigningPerformed, false);
  assert.deepEqual(fs.readdirSync(f.root), before);
});

test("unknown review hash and source commit are refused", t => {
  const f = fixture(t);
  assert.throws(() => buildNativeApp({ ...f.options, reviewSha256: "0".repeat(64) }), /HASH_MISMATCH/);
  assert.throws(() => buildNativeApp({ ...f.options, expectedSource: "0".repeat(40) }), /source pin differs/);
});

test("dirty pinned source cannot compile a substituted native launcher", t => {
  const f = fixture(t);
  fs.appendFileSync(path.join(f.source, SOURCE), "\n// tampered\n");
  assert.throws(() => buildNativeApp(f.options), /source bytes differ from pinned Git/);
});

test("resources cannot replace the maintained owner helper even with a new review hash", t => {
  const f = fixture(t);
  f.put(f.input, `hub/${OWNER}`, "throw Error('synthetic altered helper')\n");
  f.declared.files = inspectResources(f.input, f.source).files; f.save();
  assert.throws(() => buildNativeApp(f.options), /OWNER_HELPER_SOURCE_MISMATCH/);
});

test("extra or changed resources require exact renewed review", t => {
  const f = fixture(t);
  f.put(f.input, "hub/extra.txt", "not reviewed");
  assert.throws(() => buildNativeApp(f.options), /EXACT_RESOURCE_REVIEW_MISMATCH/);
});

test("private operational paths are refused before resource review", t => {
  const f = fixture(t);
  f.put(f.input, "hub/.env.offline", "SYNTHETIC_NOT_A_REAL_SECRET=fixture");
  assert.throws(() => inspectResources(f.input, f.source), /PRIVATE_RESOURCE/);
});

test("installed identity state and nested app payloads cannot be distributed as resources", t => {
  const f = fixture(t);
  f.put(f.input, "hub/.nucleus/identity.json", '{"syntheticFixture":true}');
  assert.throws(() => inspectResources(f.input, f.source), /PRIVATE_RESOURCE/);
  fs.rmSync(path.join(f.input, "hub/.nucleus"), { recursive: true });
  f.put(f.input, "hub/Extra.app/Contents/data", "synthetic extra application");
  assert.throws(() => inspectResources(f.input, f.source), /PRIVATE_RESOURCE/);
});

test("resource requirements and exact review schema cannot be omitted or extended", t => {
  const f = fixture(t);
  f.declared.macOSRequirements = []; f.save();
  assert.throws(() => buildNativeApp(f.options), /INVALID_RESOURCE_REVIEW/);
  f.declared.macOSRequirements = ["synthetic declaration"];
  f.declared.releaseReady = true; f.save();
  assert.throws(() => buildNativeApp(f.options), /INVALID_RESOURCE_REVIEW/);
});

test("linked files and linked input parent are refused", t => {
  const f = fixture(t);
  fs.symlinkSync(f.input, path.join(f.root, "alias"));
  assert.throws(() => inspectResources(path.join(f.root, "alias"), f.source), /CANONICAL_DIRECTORY/);
  fs.symlinkSync(path.join(f.input, "runtime/bin/node"), path.join(f.input, "hub/linked"));
  assert.throws(() => inspectResources(f.input, f.source), /LINK_REFUSED/);
});

test("group writable files and case/Unicode collisions are refused", t => {
  const f = fixture(t);
  fs.chmodSync(path.join(f.input, "runtime/bin/node"), 0o775);
  assert.throws(() => inspectResources(f.input, f.source), /UNSAFE_INPUT_FILE/);
  fs.chmodSync(path.join(f.input, "runtime/bin/node"), 0o755);
  f.put(f.input, "hub/Readme", "one"); f.put(f.input, "hub/README", "two");
  assert.throws(() => inspectResources(f.input, f.source), /COLLISION/);
});

test("required entry and ARM64 Node cannot be replaced by a shell or x64 fixture", t => {
  const f = fixture(t);
  f.put(f.input, "runtime/bin/node", "#!/bin/sh\nexit 0\n", 0o755);
  assert.throws(() => inspectResources(f.input, f.source), /ARM64_MAC_NODE_REQUIRED/);
  const bytes = executable(); bytes.writeUInt32LE(0x01000007, 4);
  f.put(f.input, "runtime/bin/node", bytes, 0o755);
  assert.throws(() => inspectResources(f.input, f.source), /ARM64_MAC_NODE_REQUIRED/);
  fs.unlinkSync(path.join(f.input, "hub/artifacts/toy/dist/public/index.html"));
  assert.throws(() => inspectResources(f.input, f.source), /EMPTY_RESOURCE_DIRECTORY|RESOURCE_MISSING/);
});

test("build refuses Linux, x64 and root before creating output", t => {
  const f = fixture(t), output = path.join(f.root, "new");
  for (const host of [{ ...mac, platform: "linux" }, { ...mac, arch: "x64" }, { ...mac, uid: 0 }])
    assert.throws(() => buildNativeApp({ ...f.options, mode: "build", output },
      () => assert.fail("wrong host spawned"), host), /ARM64_MAC_NON_ROOT/);
  assert.equal(fs.existsSync(output), false);
});

function compilerFixture(calls, mutate = () => {}) {
  return (command, args) => {
    calls.push([command, args]);
    if (command === "/usr/bin/xcrun") {
      const output = args[args.indexOf("-o") + 1];
      fs.writeFileSync(output, executable(), { mode: 0o755 });
      mutate();
    }
    return Buffer.from("");
  };
}
test("mock Mac compiler builds exactly one core app with pinned source and reviewed resource bytes", t => {
  const f = fixture(t), output = path.join(f.root, "new"), calls = [];
  const before = inspectResources(f.input, f.source).files;
  const result = buildNativeApp({ ...f.options, mode: "build", output }, compilerFixture(calls), mac);
  assert.equal(result.status, "NATIVE_APP_BUILT_DEVELOPER_ID_UNSIGNED_NOT_EXECUTED");
  assert.equal(result.releaseReady, false); assert.equal(result.servicesChanged, false);
  assert.equal(result.installed, false); assert.equal(result.published, false);
  const app = path.join(output, "mac/GuardianPosseHub.app/Contents");
  assert.deepEqual(inspectResources(path.join(app, "Resources"), f.source).files, before);
  assert.deepEqual(inspectResources(f.input, f.source).files, before);
  assert.deepEqual(fs.readdirSync(path.join(app, "MacOS")), ["GuardianPosseHub"]);
  const plist = fs.readFileSync(path.join(app, "Info.plist"), "utf8");
  assert.match(plist, /com.guardianposse.hub/);
  assert.ok(plist.includes("<key>GPFirstInstallFrontendProducts</key><array><string>toy</string></array>"));
  assert.ok(plist.includes("<key>GPFirstInstallResourceLayout</key><string>flat</string>"));
  assert.equal(calls.length, 2);
  assert.equal(calls[0][0], "/usr/bin/xcrun");
  assert.ok(calls[0][1].includes("arm64-apple-macosx12.0"));
  assert.ok(calls[0][1].includes("-module-cache-path"));
  assert.equal(calls[1][0], "/usr/bin/plutil");
  assert.doesNotMatch(JSON.stringify(calls), /notarytool|codesign|productsign|launchctl|installer|publish/);
});

test("existing/overlapping outputs are never overwritten or executed", t => {
  const f = fixture(t), output = path.join(f.root, "existing");
  fs.mkdirSync(output); fs.writeFileSync(path.join(output, "keep"), "preserve");
  const run = () => assert.fail("refused output spawned compiler");
  assert.throws(() => buildNativeApp({ ...f.options, mode: "build", output }, run, mac), /EEXIST/);
  assert.equal(fs.readFileSync(path.join(output, "keep"), "utf8"), "preserve");
  for (const destination of [path.join(f.input, "nested"), path.join(f.source, "nested"), f.root])
    assert.throws(() => buildNativeApp({ ...f.options, mode: "build", output: destination }, run, mac), /SEPARATE_NATIVE_OUTPUT/);
});

test("failed native build preserves its stage and refusal receipt", t => {
  const f = fixture(t), output = path.join(f.root, "failed");
  assert.throws(() => buildNativeApp({ ...f.options, mode: "build", output },
    () => { throw Error("synthetic compiler failure"); }, mac), /synthetic compiler failure/);
  const receipt = JSON.parse(fs.readFileSync(path.join(output, "native-app-build-receipt.json")));
  assert.equal(receipt.status, "NATIVE_APP_BUILD_STOPPED_PRESERVE_OUTPUT");
  assert.equal(receipt.releaseReady, false);
  assert.ok(fs.existsSync(path.join(output, "build/GuardianPosseHub.swift")));
});

test("resource drift during compile prevents completed receipt", t => {
  const f = fixture(t), output = path.join(f.root, "drift");
  assert.throws(() => buildNativeApp({ ...f.options, mode: "build", output },
    compilerFixture([], () => f.put(f.input, "hub/new-file", "unreviewed")), mac), /RESOURCE_DRIFT/);
});

test("staged launcher source mutation is detected after the compiler returns", t => {
  const f = fixture(t), output = path.join(f.root, "swift-drift");
  const run = compilerFixture([], () => fs.appendFileSync(path.join(output, "build/GuardianPosseHub.swift"), "// changed"));
  assert.throws(() => buildNativeApp({ ...f.options, mode: "build", output }, run, mac), /STAGED_LAUNCHER_SOURCE_DRIFT/);
});

test("staged frontend checklist drift prevents a completed build receipt", t => {
  const f = fixture(t), output = path.join(f.root, "checklist-drift");
  const run = compilerFixture([], () => fs.appendFileSync(
    path.join(output, "mac/GuardianPosseHub.app/Contents/Info.plist"), "\n"));
  assert.throws(() => buildNativeApp({ ...f.options, mode: "build", output }, run, mac), /STAGED_APP_METADATA_DRIFT/);
});

test("native app boundary remains explicit, owner-authenticated, silent and non-activating in source", () => {
  const swift = fs.readFileSync(path.join(repo, SOURCE), "utf8");
  assert.match(swift, /@objc private func openHub/);
  assert.match(swift, /child == nil/);
  assert.match(swift, /"open", "--api-url"/);
  assert.match(swift, /process\.standardOutput = FileHandle.nullDevice/);
  assert.match(swift, /process\.standardError = FileHandle.nullDevice/);
  assert.match(swift, /applicationShouldTerminate/);
  assert.match(swift, /http/);
  assert.doesNotMatch(swift, /"enroll"|launchctl|install\.sh|start\.sh|NSWorkspace|WKWebView|NODE_OPTIONS/);
});

test("CLI refuses ambiguous/unknown modes without echoing input values", () => {
  assert.throws(() => main(["--plan", "--build"]), /DUPLICATE_MODE/);
  assert.throws(() => main(["--publish", "fixture"]), /INVALID_ARGUMENT/);
  const result = spawnSync(process.execPath, [path.join(repo, "scripts/offline/core-release/build-native-app.mjs"),
    "--review", "SYNTHETIC_SENSITIVE_INPUT"], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.doesNotMatch(result.stderr + result.stdout, /SYNTHETIC_SENSITIVE_INPUT/);
});

function linkedFixture(t) {
  const f = fixture(t);
  f.put(f.input, "hub/lib/nucleus-sdk/package.json", '{"name":"@fixture/sdk"}');
  f.put(f.input, "hub/artifacts/api-server/dist/aiEscapeSimulationWorker.mjs", "DO_NOT_EXECUTE_WORKER");
  f.put(f.input, "runtime/LICENSE", "SYNTHETIC_LICENSE");
  const name = "hub/node_modules/@fixture/sdk";
  fs.mkdirSync(path.dirname(path.join(f.input, name)), { recursive: true });
  fs.symlinkSync("../../lib/nucleus-sdk", path.join(f.input, name));
  const links = [inspectPackageLink(f.input, name, "hub").row];
  f.declared.schema = "gp.native-hub-linked-resource-review.v1";
  f.declared.links = links;
  f.declared.files = inspectResources(f.input, f.source, links).files;
  f.options.candidate = path.join(f.root, "candidate.json");
  f.candidate = {
    schema: "gp.source-only.mapped-bundle-candidate.v1", sourceCommit: f.options.expectedSource,
    mapSha256: "a".repeat(64), files: f.declared.files, links,
    qualification: "EXACT_SOURCE_ONLY_COPY_NOT_NATIVE_RESOURCE_APPROVAL",
    nativeProductionIntegrationEnabled: false, inputApproval: "NOT_GRANTED", releaseReady: false,
  };
  f.saveCandidate = () => {
    const bytes = JSON.stringify(f.candidate) + "\n";
    fs.writeFileSync(f.options.candidate, bytes, { mode: 0o600 });
    f.declared.candidateInventorySha256 = hash(bytes); f.save();
  };
  f.saveCandidate();
  return { ...f, link: path.join(f.input, name) };
}

function isolatedFixture(t) {
  const f = fixture(t);
  const lock = "synthetic pinned lock, not a resolved dependency graph\n";
  f.put(f.source, "pnpm-lock.yaml", lock);
  git(f.source, "add", ".");
  git(f.source, "-c", `user.name=${identity.name}`, "-c", `user.email=${identity.email}`,
    "commit", "-qm", "Synthetic isolated lock");
  f.options.expectedSource = f.declared.sourceCommit = git(f.source, "rev-parse", "HEAD");
  for (const [name, bytes] of [
    ["hub/pnpm-lock.yaml", lock], ["hub/package.json", '{"name":"synthetic-hub"}'],
    ["hub/pnpm-workspace.yaml", "packages: [lib/*]"],
    ["hub/node_modules/.pnpm/lock.yaml", lock],
    ["runtime/LICENSE", "synthetic license"],
    ["hub/artifacts/api-server/dist/aiEscapeSimulationWorker.mjs", "NOT_EXECUTED"],
    ["hub/node_modules/.pnpm/@fixture+dep@1.2.3_peer@2.0.0/node_modules/@fixture/dep/package.json",
      '{"name":"@fixture/dep","version":"1.2.3"}'],
    ["hub/node_modules/.pnpm/@fixture+dep@1.2.3_peer@2.0.0/node_modules/@fixture/dep/index.js",
      'throw Error("PAYLOAD_MUST_NOT_EXECUTE")'],
    ["hub/lib/sdk/package.json", '{"name":"@fixture/sdk"}'],
  ]) f.put(f.input, name, bytes);
  const store = "hub/node_modules/.pnpm/@fixture+dep@1.2.3_peer@2.0.0/node_modules/@fixture/dep";
  const link = "hub/node_modules/@fixture/dep";
  const workspace = "hub/node_modules/@fixture/sdk";
  for (const [name, target] of [[link, store], [workspace, "hub/lib/sdk"]]) {
    fs.mkdirSync(path.dirname(path.join(f.input, name)), { recursive: true });
    fs.symlinkSync(path.posix.relative(path.posix.dirname(name), target), path.join(f.input, name));
  }
  f.declared.schema = "gp.native-hub-isolated-resource-review.v1";
  f.declared.rootLockSha256 = hash(lock);
  f.refresh = () => {
    f.declared.links = [link, workspace].sort().map(name => inspectPackageLink(f.input, name, "hub", true).row);
    f.declared.files = inspectResources(f.input, f.source, f.declared.links, true).files;
    f.save();
  };
  f.refresh();
  return { ...f, link, store };
}

test("isolated review is read-only, source-lock-bound and requires separate native schema", t => {
  const f = isolatedFixture(t), before = fs.readdirSync(f.root);
  const plan = buildNativeApp(f.options, () => assert.fail("plan ran native tool"));
  assert.equal(plan.isolatedLayoutReview, true);
  assert.equal(plan.rootLockSha256, f.declared.rootLockSha256);
  assert.equal(plan.resourceLinkCount, 2);
  assert.equal(plan.releaseReady, false);
  assert.deepEqual(fs.readdirSync(f.root), before);
  assert.throws(() => inspectResources(f.input, f.source), /RESOURCE_LINK_REFUSED/);
  assert.throws(() => inspectResources(f.input, f.source, f.declared.links), /PACKAGE_LINK_ESCAPE_OR_STORE_TARGET/);
  assert.throws(() => buildNativeApp({ ...f.options, candidate: f.options.review }), /SEPARATE_MAPPED_CANDIDATE/);
});

test("isolated app mock preserves full store bytes and links without executing resources", t => {
  const f = isolatedFixture(t), output = path.join(f.root, "isolated-app"), calls = [];
  const result = buildNativeApp({ ...f.options, mode: "build", output }, compilerFixture(calls), mac);
  const resources = path.join(output, "mac/GuardianPosseHub.app/Contents/Resources");
  assert.ok(fs.readFileSync(path.join(resources, "../Info.plist"), "utf8")
    .includes("<key>GPFirstInstallResourceLayout</key><string>isolated</string>"));
  assert.deepEqual(inspectResources(resources, f.source, f.declared.links, true).files, f.declared.files);
  assert.equal(fs.readlinkSync(path.join(resources, f.link)), fs.readlinkSync(path.join(f.input, f.link)));
  assert.notEqual(fs.statSync(path.join(resources, f.store, "index.js")).ino,
    fs.statSync(path.join(f.input, f.store, "index.js")).ino);
  assert.equal(result.appExecuted, false); assert.equal(result.releaseReady, false);
  assert.equal(result.developerIdSigningPerformed, false);
  assert.deepEqual(calls.map(([command]) => command), ["/usr/bin/xcrun", "/usr/bin/plutil"]);
});

test("isolated review cannot relabel prototype output or add authority fields", t => {
  for (const field of ["schema", "releaseReady"]) {
    const f = isolatedFixture(t);
    if (field === "schema") f.declared.schema = "gp.source-only.isolated-native-prototype-review.v1";
    else f.declared.releaseReady = true;
    f.save();
    assert.throws(() => buildNativeApp(f.options), /INVALID_RESOURCE_REVIEW/);
  }
});

test("isolated native review binds both pinned source and delivered root lock", t => {
  const f = isolatedFixture(t);
  f.declared.rootLockSha256 = "a".repeat(64); f.save();
  assert.throws(() => buildNativeApp(f.options), /ISOLATED_SOURCE_LOCK_BINDING/);
  const g = isolatedFixture(t);
  g.put(g.input, "hub/pnpm-lock.yaml", "different lock"); g.refresh();
  assert.throws(() => buildNativeApp(g.options), /ISOLATED_SOURCE_LOCK_BINDING/);
});

test("isolated native review requires worker, license and workspace metadata", t => {
  for (const name of ["runtime/LICENSE", "hub/pnpm-workspace.yaml",
    "hub/node_modules/.pnpm/lock.yaml", "hub/artifacts/api-server/dist/aiEscapeSimulationWorker.mjs"]) {
    const f = isolatedFixture(t);
    fs.unlinkSync(path.join(f.input, name)); f.refresh();
    assert.throws(() => buildNativeApp(f.options), /ISOLATED_RUNTIME_INPUTS/);
  }
});

test("isolated store package version and exact reviewed kind cannot be forged", t => {
  const f = isolatedFixture(t);
  f.put(f.input, `${f.store}/package.json`, '{"name":"@fixture/dep","version":"9.9.9"}');
  assert.throws(() => buildNativeApp(f.options), /STORE_SNAPSHOT_IDENTITY/);
  const g = isolatedFixture(t);
  g.declared.links[0].kind = "WORKSPACE_PACKAGE"; g.save();
  assert.throws(() => buildNativeApp(g.options), /EXACT_REVIEWED_PACKAGE_LINKS/);
});

test("isolated path refuses arbitrary store locations, linked targets, escapes and aliases", t => {
  for (const target of ["../../../outside", "../../lib/sdk", "../dep", "/tmp"]) {
    const f = isolatedFixture(t);
    fs.unlinkSync(path.join(f.input, f.link)); fs.symlinkSync(target, path.join(f.input, f.link));
    assert.throws(() => buildNativeApp(f.options));
  }
  const f = isolatedFixture(t);
  fs.symlinkSync("node_modules/@fixture/dep", path.join(f.input, "hub/arbitrary-alias"));
  assert.throws(() => buildNativeApp(f.options), /ONLY_REVIEWED_HUB_PACKAGE_LINKS/);
});

test("store-internal links cannot target workspace packages", t => {
  const f = isolatedFixture(t), name = `${f.store}/node_modules/@fixture/sdk`;
  fs.mkdirSync(path.dirname(path.join(f.input, name)), { recursive: true });
  fs.symlinkSync(path.posix.relative(path.posix.dirname(name), "hub/lib/sdk"), path.join(f.input, name));
  assert.throws(() => buildNativeApp(f.options), /PACKAGE_LINK_ESCAPE_OR_STORE_TARGET/);
});

test("isolated files cannot be hardlinked and private path refusals remain active", t => {
  const f = isolatedFixture(t);
  fs.linkSync(path.join(f.input, f.store, "index.js"), path.join(f.root, "external-hardlink"));
  assert.throws(() => buildNativeApp(f.options), /ISOLATED_RESOURCE_HARDLINK/);
  const g = isolatedFixture(t);
  g.put(g.input, `${g.store}/identity.pem`, "synthetic forbidden path");
  assert.throws(() => buildNativeApp(g.options), /PRIVATE_RESOURCE/);
});

test("isolated compile-time input, review and output drift preserves stopped stage", t => {
  for (const kind of ["input", "output", "review"]) {
    const f = isolatedFixture(t), output = path.join(f.root, "drift");
    const mutate = () => {
      if (kind === "review") fs.appendFileSync(f.options.review, " ");
      else {
        const root = kind === "input" ? f.input :
          path.join(output, "mac/GuardianPosseHub.app/Contents/Resources");
        fs.appendFileSync(path.join(root, f.store, "index.js"), "changed");
      }
    };
    assert.throws(() => buildNativeApp({ ...f.options, mode: "build", output },
      compilerFixture([], mutate), mac));
    assert.equal(JSON.parse(fs.readFileSync(path.join(output, "native-app-build-receipt.json"))).status,
      "NATIVE_APP_BUILD_STOPPED_PRESERVE_OUTPUT");
  }
});

test("isolated store dependency links preserve package identity without linked ancestors or cycles", t => {
  const f = isolatedFixture(t), peer = "hub/node_modules/.pnpm/peer@2.0.0/node_modules/peer";
  f.put(f.input, `${peer}/package.json`, '{"name":"peer","version":"2.0.0"}');
  const name = `${f.store}/node_modules/peer`, full = path.join(f.input, name);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.symlinkSync(path.posix.relative(path.posix.dirname(name), peer), full);
  f.declared.links.push(inspectPackageLink(f.input, name, "hub", true).row);
  f.declared.links.sort((a, b) => a.path.localeCompare(b.path, "en"));
  f.declared.files = inspectResources(f.input, f.source, f.declared.links, true).files; f.save();
  assert.equal(buildNativeApp(f.options).resourceLinkCount, 3);
  fs.unlinkSync(full); fs.symlinkSync("peer", full);
  assert.throws(() => buildNativeApp(f.options), /PACKAGE_LINK_ESCAPE_OR_STORE_TARGET/);
  fs.unlinkSync(full);
  fs.symlinkSync(path.posix.relative(path.posix.dirname(name), peer), full);
  const target = path.join(f.input, peer);
  fs.renameSync(target, path.join(f.root, "moved-peer"));
  fs.symlinkSync(path.join(f.root, "moved-peer"), target);
  assert.throws(() => buildNativeApp(f.options), /PACKAGE_LINK|UNSAFE_DIRECTORY/);
});

test("isolated app output composes into separately reviewed package staging without payload execution", t => {
  const f = isolatedFixture(t);
  const { products } = createRequire(import.meta.url)("../../mac-isolated-build-source.cjs");
  for (const product of products(repo)) f.put(f.input, `hub/${product.output}/index.html`, "SYNTHETIC_FRONTEND");
  f.refresh();
  const appOutput = path.join(f.root, "app-output"), calls = [];
  buildNativeApp({ ...f.options, mode: "build", output: appOutput }, compilerFixture(calls), mac);
  const input = path.join(f.root, "package-input");
  fs.mkdirSync(input);
  fs.cpSync(path.join(appOutput, "mac"), path.join(input, "mac"), { recursive: true, verbatimSymlinks: true });
  f.put(input, "pi-fleet-agent/pi-fleet-agent.mjs", "SYNTHETIC_NOT_EXECUTED");
  f.put(input, "pi-fleet-agent/install-pi-fleet-agent.sh", "#!/bin/sh\nexit 1\n", 0o755);
  const elf = Buffer.alloc(64);
  Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2, 1]).copy(elf);
  elf.writeUInt16LE(3, 16); elf.writeUInt16LE(183, 18);
  f.put(input, "pi-fleet-agent/runtime/bin/node", elf, 0o755);
  const prefix = "mac/GuardianPosseHub.app/Contents/Resources/";
  const links = f.declared.links.map(row => ({ ...row, path: prefix + row.path }));
  const declared = { schema: "gp.core-package-isolated-input-review.v1",
    sourceCommit: f.options.expectedSource, version: "1.0.0",
    rootLockSha256: f.declared.rootLockSha256,
    runtimeRequirements: { macOS: ["synthetic only"], linuxArm64: ["synthetic only"] },
    files: inspectPackageInputs(input, links, true).files, links };
  const review = path.join(f.root, "package-review.json"), bytes = JSON.stringify(declared);
  fs.writeFileSync(review, bytes, { mode: 0o600 });
  const output = path.join(f.root, "package-output");
  const report = preparePackages({ mode: "stage", input, review, reviewSha256: hash(bytes),
    expectedSource: f.options.expectedSource, output });
  assert.equal(report.releaseReady, false); assert.equal(report.appExecuted, false);
  assert.equal(report.signingPerformed, false);
  assert.deepEqual(inspectPackageInputs(path.join(output, "payload"), links, true).files, declared.files);
  assert.equal(fs.readlinkSync(path.join(output, "payload", prefix + f.link)),
    fs.readlinkSync(path.join(f.input, f.link)));
  assert.throws(() => preparePackages({ mode: "plan", input, review: f.options.review,
    reviewSha256: f.options.reviewSha256, expectedSource: f.options.expectedSource }), /UNEXPECTED_REVIEW_FIELDS/);
});

test("linked plan requires separate resource review and exact candidate without running or writing", t => {
  const f = linkedFixture(t), before = fs.readdirSync(f.root);
  const result = buildNativeApp(f.options, () => assert.fail("native execution during plan"));
  assert.equal(result.resourceLinkCount, 1);
  assert.equal(result.candidateInventorySha256, f.declared.candidateInventorySha256);
  assert.equal(inspectResources(f.input, f.source, f.declared.links).bytes,
    f.declared.files.reduce((sum, file) => sum + file.size, 0));
  assert.equal(result.releaseReady, false);
  assert.deepEqual(fs.readdirSync(f.root), before);
  assert.throws(() => inspectResources(f.input, f.source), /RESOURCE_LINK_REFUSED/);
  assert.throws(() => buildNativeApp({ ...f.options, candidate: undefined }), /SEPARATE_MAPPED_CANDIDATE/);
  assert.throws(() => buildNativeApp({ ...f.options, review: f.options.candidate,
    reviewSha256: f.declared.candidateInventorySha256 }), /INVALID_RESOURCE_REVIEW/);
});

test("candidate bytes, source, inventory and non-approval state cannot substitute for native review", t => {
  for (const change of [
    c => { c.sourceCommit = "b".repeat(40); },
    c => { c.nativeProductionIntegrationEnabled = true; },
    c => { c.inputApproval = "APPROVED"; },
    c => { c.releaseReady = true; },
    c => { c.files = c.files.slice(1); },
    c => { c.links = []; },
    c => { c.mapSha256 = "not-a-pin"; },
    c => { c.extraAuthority = "unreviewed"; },
  ]) {
    const f = linkedFixture(t);
    change(f.candidate); f.saveCandidate();
    assert.throws(() => buildNativeApp(f.options), /MAPPED_CANDIDATE_SOURCE_OR_INVENTORY/);
  }
  const f = linkedFixture(t);
  fs.appendFileSync(f.options.candidate, " ");
  assert.throws(() => buildNativeApp(f.options), /MAPPED_CANDIDATE_HASH/);
});

test("linked resources require worker and runtime license even with a renewed synthetic candidate", t => {
  for (const name of ["hub/artifacts/api-server/dist/aiEscapeSimulationWorker.mjs", "runtime/LICENSE"]) {
    const f = linkedFixture(t);
    fs.unlinkSync(path.join(f.input, name));
    f.declared.files = inspectResources(f.input, f.source, f.declared.links).files;
    f.candidate.files = f.declared.files; f.saveCandidate();
    assert.throws(() => buildNativeApp(f.options), /MAPPED_WORKER_AND_RUNTIME_LICENSE/);
  }
});

test("external or store targets, cycles and non-package links never gain admission", t => {
  for (const target of ["/tmp", "../../../outside", "../sdk", "../../node_modules/@fixture/sdk"]) {
    const f = linkedFixture(t);
    fs.unlinkSync(f.link); fs.symlinkSync(target, f.link);
    assert.throws(() => buildNativeApp(f.options), /PACKAGE_LINK|UNSAFE_DIRECTORY/);
  }
  const f = linkedFixture(t);
  fs.symlinkSync("lib/nucleus-sdk", path.join(f.input, "hub/source-alias"));
  assert.throws(() => buildNativeApp(f.options), /ONLY_REVIEWED_HUB_PACKAGE_LINKS/);
});

test("link identity, text, target hash and exact reviewed set are all enforced", t => {
  for (const field of ["packageName", "targetManifestSha256", "sha256", "target"]) {
    const f = linkedFixture(t);
    f.declared.links = f.declared.links.map(row => ({ ...row, [field]: "synthetic-wrong-value" }));
    f.save();
    assert.throws(() => buildNativeApp(f.options), /EXACT_REVIEWED_PACKAGE_LINKS/);
  }
  const f = linkedFixture(t);
  f.put(f.input, "hub/lib/nucleus-sdk/package.json", '{"name":"@fixture/not-sdk"}');
  assert.throws(() => buildNativeApp(f.options), /PACKAGE_LINK_IDENTITY/);
});

test("linked targets cannot use linked ancestors or hardlinked package manifests", t => {
  const f = linkedFixture(t), library = path.join(f.input, "hub/lib");
  fs.renameSync(library, path.join(f.root, "moved-library"));
  fs.symlinkSync(path.join(f.root, "moved-library"), library);
  assert.throws(() => buildNativeApp(f.options), /RESOURCE_LINK_REFUSED|ONLY_REVIEWED_HUB_PACKAGE_LINKS|UNSAFE_DIRECTORY/);
  const g = linkedFixture(t);
  fs.linkSync(path.join(g.input, "hub/lib/nucleus-sdk/package.json"), path.join(g.root, "manifest-hardlink"));
  assert.throws(() => buildNativeApp(g.options), /PACKAGE_LINK_IDENTITY/);
});

test("mock native build preserves reviewed package geometry and never upgrades readiness", t => {
  const f = linkedFixture(t), output = path.join(f.root, "linked-app"), calls = [];
  const result = buildNativeApp({ ...f.options, mode: "build", output }, compilerFixture(calls), mac);
  const resources = path.join(output, "mac/GuardianPosseHub.app/Contents/Resources");
  assert.ok(fs.readFileSync(path.join(resources, "../Info.plist"), "utf8")
    .includes("<key>GPFirstInstallResourceLayout</key><string>linked</string>"));
  assert.equal(fs.readlinkSync(path.join(resources, "hub/node_modules/@fixture/sdk")), "../../lib/nucleus-sdk");
  assert.deepEqual(inspectResources(resources, f.source, f.declared.links).files, f.declared.files);
  assert.equal(result.resourceLinkCount, 1); assert.equal(result.releaseReady, false);
  assert.equal(result.appExecuted, false); assert.equal(result.developerIdSigningPerformed, false);
  assert.equal(calls.length, 2);
});

test("compiler-time candidate, review and copied-link drift retain stopped output", t => {
  for (const kind of ["candidate", "review", "link"]) {
    const f = linkedFixture(t), output = path.join(f.root, "failed-" + kind);
    const mutate = () => {
      if (kind !== "link") fs.appendFileSync(kind === "candidate" ? f.options.candidate : f.options.review, " ");
      else {
        const link = path.join(output, "mac/GuardianPosseHub.app/Contents/Resources/hub/node_modules/@fixture/sdk");
        fs.unlinkSync(link); fs.symlinkSync("../../missing", link);
      }
    };
    assert.throws(() => buildNativeApp({ ...f.options, mode: "build", output },
      compilerFixture([], mutate), mac));
    const receipt = JSON.parse(fs.readFileSync(path.join(output, "native-app-build-receipt.json")));
    assert.equal(receipt.status, "NATIVE_APP_BUILD_STOPPED_PRESERVE_OUTPUT");
    assert.equal(receipt.releaseReady, false);
  }
});
