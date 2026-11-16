import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { buildNativeApp, inspectResources, main } from "../build-native-app.mjs";
import { inspectPackageLink } from "../reviewed-package-links.mjs";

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
  assert.match(fs.readFileSync(path.join(app, "Info.plist"), "utf8"), /com.guardianposse.hub/);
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
