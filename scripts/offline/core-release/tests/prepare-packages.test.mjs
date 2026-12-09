import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { inspectPackageInputs, preparePackages, main } from "../prepare-packages.mjs";
import { inspectPackageLink } from "../reviewed-package-links.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const { products } = createRequire(import.meta.url)("../../mac-isolated-build-source.cjs");
const app = "mac/GuardianPosseHub.app";
const hub = `${app}/Contents/Resources/hub`;
const digest = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const pin = "a".repeat(40);
const nativeMac = { platform: "darwin", arch: "arm64", uid: 501 };

function fixture(t) {
  const parent = fs.realpathSync(os.tmpdir());
  const root = fs.mkdtempSync(path.join(parent, "gp-core-packaging-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const input = path.join(root, "input");
  function put(name, bytes = "synthetic fixture; not a real application", mode = 0o644) {
    const full = path.join(input, name);
    fs.mkdirSync(path.dirname(full), { recursive: true, mode: 0o755 });
    fs.writeFileSync(full, bytes, { mode });
    fs.chmodSync(full, mode);
  }
  const macho = Buffer.alloc(32);
  macho.writeUInt32LE(0xfeedfacf, 0); macho.writeUInt32LE(0x0100000c, 4);
  macho.writeUInt32LE(2, 12);
  put(`${app}/Contents/MacOS/GuardianPosseHub`, macho, 0o755);
  put(`${app}/Contents/Resources/runtime/bin/node`, macho, 0o755);
  put(`${app}/Contents/Info.plist`, "<plist>synthetic fixture metadata</plist>");
  put(`${hub}/artifacts/api-server/dist/index.mjs`);
  put(`${hub}/lib/nucleus-sdk/dist/index.js`);
  put(`${hub}/lib/nucleus-sdk/dist/bin/nucleus-field.js`);
  for (const product of products(repo)) put(`${hub}/${product.output}/index.html`);
  put("pi-fleet-agent/pi-fleet-agent.mjs");
  put("pi-fleet-agent/install-pi-fleet-agent.sh", "#!/bin/bash\nexit 0\n", 0o755);
  const elf = Buffer.alloc(64);
  Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2, 1]).copy(elf);
  elf.writeUInt16LE(3, 16); elf.writeUInt16LE(183, 18);
  put("pi-fleet-agent/runtime/bin/node", elf, 0o755);
  const review = path.join(root, "review.json");
  const declared = {
    schema: "gp.core-package-input-review.v1", sourceCommit: pin, version: "1.0.0",
    runtimeRequirements: { macOS: ["synthetic OS dependency declaration"],
      linuxArm64: ["synthetic libc declaration; not runtime tested"] },
    files: inspectPackageInputs(input).files,
  };
  const options = { mode: "plan", input, review, expectedSource: pin };
  function save() {
    const bytes = JSON.stringify(declared, null, 2) + "\n";
    fs.writeFileSync(review, bytes, { mode: 0o600 });
    options.reviewSha256 = digest(bytes);
  }
  save();
  return { root, input, put, declared, save, options };
}

function linkedFixture(t) {
  const f = fixture(t);
  f.put(`${hub}/lib/nucleus-sdk/package.json`, '{"name":"@fixture/sdk"}');
  const name = `${hub}/node_modules/@fixture/sdk`;
  fs.mkdirSync(path.dirname(path.join(f.input, name)), { recursive: true });
  fs.symlinkSync("../../lib/nucleus-sdk", path.join(f.input, name));
  f.declared.schema = "gp.core-package-linked-input-review.v1";
  f.declared.links = [inspectPackageLink(f.input, name, hub).row];
  f.declared.files = inspectPackageInputs(f.input, f.declared.links).files;
  f.save();
  return { ...f, name };
}

function isolatedFixture(t) {
  const f = fixture(t), store = `${hub}/node_modules/.pnpm/toy@1.2.3/node_modules/toy`;
  for (const [name, bytes] of [
    [`${store}/package.json`, '{"name":"toy","version":"1.2.3"}'],
    [`${store}/index.js`, 'throw Error("DO_NOT_EXECUTE_PAYLOAD")'],
    [`${hub}/pnpm-lock.yaml`, "synthetic root lock"],
    [`${hub}/pnpm-workspace.yaml`, "packages: [lib/*]"],
    [`${hub}/package.json`, '{"name":"synthetic-hub"}'],
    [`${hub}/node_modules/.pnpm/lock.yaml`, "synthetic installed lock"],
    [`${hub}/artifacts/api-server/dist/aiEscapeSimulationWorker.mjs`, "SYNTHETIC_WORKER"],
    [`${app}/Contents/Resources/runtime/LICENSE`, "SYNTHETIC_LICENSE"],
  ]) f.put(name, bytes);
  const name = `${hub}/node_modules/toy`;
  fs.symlinkSync(".pnpm/toy@1.2.3/node_modules/toy", path.join(f.input, name));
  f.declared.schema = "gp.core-package-isolated-input-review.v1";
  f.declared.rootLockSha256 = digest("synthetic root lock");
  f.refresh = () => {
    f.declared.links = [inspectPackageLink(f.input, name, hub, true).row];
    f.declared.files = inspectPackageInputs(f.input, f.declared.links, true).files;
    f.save();
  };
  f.refresh();
  return { ...f, name, store };
}

test("isolated core package plan needs distinct external review and exact lock", t => {
  const f = isolatedFixture(t), before = fs.readdirSync(f.root);
  const result = preparePackages(f.options, () => assert.fail("plan invoked tools"));
  assert.equal(result.isolatedLayoutReview, true);
  assert.equal(result.releaseReady, false);
  assert.deepEqual(fs.readdirSync(f.root), before);
  assert.throws(() => inspectPackageInputs(f.input), /LINKED_INPUT_REFUSED/);
  assert.throws(() => inspectPackageInputs(f.input, f.declared.links), /PACKAGE_LINK_ESCAPE_OR_STORE_TARGET/);
  f.declared.rootLockSha256 = "0".repeat(64); f.save();
  assert.throws(() => preparePackages(f.options), /ISOLATED_PACKAGE_LOCK_BINDING/);
});

test("isolated package mock preserves exact virtual-store geometry and existing signature gate", t => {
  const f = isolatedFixture(t), output = path.join(f.root, "isolated-package"), calls = [];
  const result = preparePackages({ ...f.options, mode: "package", output }, (command, args) => {
    calls.push(command);
    if (command.endsWith("/tar")) return execFileSync(command, args);
    if (command.endsWith("/plutil")) return {
      CFBundleExecutable: "GuardianPosseHub", CFBundleIdentifier: "com.guardianposse.hub",
      CFBundlePackageType: "APPL", CFBundleShortVersionString: "1.0.0",
    }[args[1]];
    if (command.endsWith("/codesign")) return "";
    if (command.endsWith("/pkgbuild")) { fs.writeFileSync(args.at(-1), "SYNTHETIC_NOT_INSTALLABLE"); return ""; }
    assert.fail("unexpected command");
  }, nativeMac);
  assert.ok(calls.indexOf("/usr/bin/codesign") < calls.indexOf("/usr/bin/pkgbuild"));
  assert.equal(fs.readlinkSync(path.join(output, "payload", f.name)), ".pnpm/toy@1.2.3/node_modules/toy");
  assert.deepEqual(inspectPackageInputs(path.join(output, "payload"), f.declared.links, true).files,
    f.declared.files);
  assert.equal(result.signingPerformed, false); assert.equal(result.appExecuted, false);
  assert.equal(result.releaseReady, false);
});

test("isolated staging refuses changed manifest, extra files and hardlinks", t => {
  const f = isolatedFixture(t);
  f.put(`${f.store}/package.json`, '{"name":"toy","version":"2.0.0"}');
  assert.throws(() => preparePackages(f.options), /STORE_SNAPSHOT_IDENTITY/);
  const g = isolatedFixture(t);
  g.put(`${g.store}/extra`, "unreviewed");
  assert.throws(() => preparePackages(g.options), /EXACT_REVIEWED_FILE_SET/);
  const h = isolatedFixture(t);
  fs.linkSync(path.join(h.input, h.store, "index.js"), path.join(h.root, "hardlink"));
  assert.throws(() => preparePackages(h.options), /ISOLATED_PACKAGE_HARDLINK/);
});

test("isolated packaging drift or signature refusal cannot yield completed package", t => {
  for (const kind of ["signature", "link", "review"]) {
    const f = isolatedFixture(t), output = path.join(f.root, "failed");
    assert.throws(() => preparePackages({ ...f.options, mode: "package", output }, (command, args) => {
      if (command.endsWith("/tar")) {
        execFileSync(command, args);
        if (kind === "link") {
          const link = path.join(output, "payload", f.name);
          fs.unlinkSync(link); fs.symlinkSync("missing", link);
        }
        if (kind === "review") fs.appendFileSync(f.options.review, " ");
        return "";
      }
      if (command.endsWith("/plutil")) return {
        CFBundleExecutable: "GuardianPosseHub", CFBundleIdentifier: "com.guardianposse.hub",
        CFBundlePackageType: "APPL", CFBundleShortVersionString: "1.0.0",
      }[args[1]];
      if (command.endsWith("/codesign") && kind === "signature") throw Error("SYNTHETIC_SIGNATURE_REFUSAL");
      if (command.endsWith("/pkgbuild")) fs.writeFileSync(args.at(-1), "SYNTHETIC_NOT_RELEASE_MEDIA");
      return "";
    }, nativeMac));
    assert.equal(JSON.parse(fs.readFileSync(path.join(output, "preparation-receipt.json"))).status,
      "PACKAGING_STOPPED_PRESERVE_OUTPUT");
  }
});

test("core linked packaging needs its own external exact-input review; legacy inspection refuses", t => {
  const f = linkedFixture(t), before = fs.readdirSync(f.root);
  assert.equal(preparePackages(f.options).resourceLinkCount, 1);
  assert.equal(preparePackages(f.options).bytes, f.declared.files.reduce((sum, file) => sum + file.size, 0));
  assert.deepEqual(fs.readdirSync(f.root), before);
  assert.throws(() => inspectPackageInputs(f.input), /LINKED_INPUT_REFUSED/);
  f.declared.links[0].targetManifestSha256 = "0".repeat(64); f.save();
  assert.throws(() => preparePackages(f.options), /EXACT_REVIEWED_PACKAGE_LINKS/);
});

test("linked app package staging preserves links without executing the app", t => {
  const f = linkedFixture(t), output = path.join(f.root, "linked-stage");
  const calls = [];
  const result = preparePackages({ ...f.options, mode: "stage", output }, (command, args) => {
    calls.push(command);
    assert.equal(command, "/usr/bin/tar");
    fs.writeFileSync(args[1], "SYNTHETIC_ARCHIVE_NOT_NATIVE_MEDIA");
  });
  assert.equal(fs.readlinkSync(path.join(output, "payload", f.name)), "../../lib/nucleus-sdk");
  assert.equal(result.resourceLinkCount, 1);
  assert.equal(result.releaseReady, false); assert.equal(result.signingPerformed, false);
  assert.deepEqual(calls, ["/usr/bin/tar"]);
});

test("package links never extend to Pi, runtime Node or arbitrary aliases", t => {
  for (const name of ["pi-fleet-agent/package-link", `${app}/Contents/Resources/runtime/alias`, `${hub}/alias`]) {
    const f = linkedFixture(t);
    fs.symlinkSync("does-not-matter", path.join(f.input, name));
    assert.throws(() => preparePackages(f.options), /ONLY_REVIEWED_HUB_PACKAGE_LINKS/);
  }
});

test("linked package-stage mutation and review drift cannot produce a completed receipt", t => {
  for (const kind of ["link", "review"]) {
    const f = linkedFixture(t), output = path.join(f.root, "drift-" + kind);
    assert.throws(() => preparePackages({ ...f.options, mode: "stage", output }, (_, args) => {
      fs.writeFileSync(args[1], "SYNTHETIC_ARCHIVE");
      if (kind === "review") fs.appendFileSync(f.options.review, " ");
      else {
        const link = path.join(output, "payload", f.name);
        fs.unlinkSync(link); fs.symlinkSync("../../missing", link);
      }
    }));
    const receipt = JSON.parse(fs.readFileSync(path.join(output, "preparation-receipt.json")));
    assert.equal(receipt.status, "PACKAGING_STOPPED_PRESERVE_OUTPUT");
    assert.equal(receipt.releaseReady, false);
  }
});

test("read-only plan binds external review hash and complete inventory without executing payloads", t => {
  const f = fixture(t);
  const before = fs.readdirSync(f.root);
  const result = preparePackages(f.options, () => assert.fail("plan spawned a process"));
  assert.equal(result.status, "REVIEWED_INPUT_BYTES_MATCH_NOT_ACCEPTED");
  assert.equal(result.sourceCommit, pin);
  assert.equal(result.releaseReady, false);
  assert.equal(result.signingPerformed, false);
  assert.match(result.dependencyClosure, /NOT_RUNTIME_TESTED/);
  assert.deepEqual(fs.readdirSync(f.root), before);
  assert.deepEqual(inspectPackageInputs(f.input).files, f.declared.files);
});

test("review JSON field order is immaterial but sorted file identities are mandatory", t => {
  const f = fixture(t);
  f.declared.files = f.declared.files.map(row =>
    ({ mode: row.mode, sha256: row.sha256, size: row.size, path: row.path }));
  f.save();
  assert.equal(preparePackages(f.options).releaseReady, false);
  f.declared.files.reverse(); f.save();
  assert.throws(() => preparePackages(f.options), /FILE_SET_MISMATCH/);
});

for (const [name, change, error] of [
  ["wrong external review pin", f => { f.options.reviewSha256 = "0".repeat(64); }, /REVIEW_HASH_MISMATCH/],
  ["different source identity", f => { f.options.expectedSource = "b".repeat(40); }, /SOURCE_VERSION/],
  ["unknown review fields", f => { f.declared.approved = true; f.save(); }, /UNEXPECTED_REVIEW/],
  ["undeclared additional file", f => f.put("pi-fleet-agent/extra.txt"), /FILE_SET_MISMATCH/],
  ["changed reviewed bytes", f => f.put("pi-fleet-agent/pi-fleet-agent.mjs", "tampered"), /FILE_SET_MISMATCH/],
  ["missing runtime entry", f => fs.unlinkSync(path.join(f.input, `${hub}/lib/nucleus-sdk/dist/index.js`)), /RUNTIME_ENTRY_MISSING/],
  ["private-key payload", f => f.put("pi-fleet-agent/identity.pem"), /PRIVATE_OR_OPERATIONAL/],
  ["live environment", f => f.put(`${app}/Contents/Resources/.env.offline`), /PRIVATE_OR_OPERATIONAL/],
  ["second app", f => f.put("mac/Other.app/Contents/x"), /EXACTLY_ONE_CORE_APP/],
  ["extra bundle executable", f => f.put(`${app}/Contents/MacOS/Other`), /EXACTLY_ONE_APP_EXECUTABLE/],
  ["group-writable source file", f => fs.chmodSync(path.join(f.input, "pi-fleet-agent/pi-fleet-agent.mjs"), 0o664), /UNSAFE_OR_OVERSIZED/],
  ["case collision", f => f.put("pi-fleet-agent/PI-FLEET-AGENT.MJS"), /CASE_OR_UNICODE/],
  ["traversal in declared inventory", f => { f.declared.files[0].path = "../escape"; f.save(); }, /INVALID_REVIEW_FILE/],
  ["missing dependency declaration", f => { f.declared.runtimeRequirements.linuxArm64 = []; f.save(); }, /RUNTIME_REQUIREMENTS/],
]) {
  test(`refuses ${name}`, t => {
    const f = fixture(t); change(f);
    assert.throws(() => preparePackages(f.options), error);
  });
}

test("refuses input links, including linked parent directories and review files", t => {
  const f = fixture(t);
  const node = path.join(f.input, "pi-fleet-agent/runtime/bin/node");
  fs.renameSync(node, path.join(f.root, "outside-node"));
  fs.symlinkSync(path.join(f.root, "outside-node"), node);
  assert.throws(() => preparePackages(f.options), /LINKED_INPUT/);
  fs.unlinkSync(node); fs.renameSync(path.join(f.root, "outside-node"), node);
  const alias = path.join(f.root, "alias");
  fs.symlinkSync(f.input, alias);
  assert.throws(() => preparePackages({ ...f.options, input: alias }), /REAL_CANONICAL/);
  const linkedReview = path.join(f.root, "linked-review");
  fs.symlinkSync(f.options.review, linkedReview);
  assert.throws(() => preparePackages({ ...f.options, review: linkedReview }));
});

test("refuses x64/fat/script launchers and non-ARM64 Pi runtimes", t => {
  const f = fixture(t);
  const launcher = path.join(f.input, app, "Contents/MacOS/GuardianPosseHub");
  const original = fs.readFileSync(launcher);
  for (const bytes of [Buffer.from("#!/bin/sh\n"), Buffer.alloc(32)]) {
    fs.writeFileSync(launcher, bytes);
    assert.throws(() => inspectPackageInputs(f.input), /THIN_ARM64/);
  }
  fs.writeFileSync(launcher, original);
  const pi = path.join(f.input, "pi-fleet-agent/runtime/bin/node");
  const elf = fs.readFileSync(pi); elf.writeUInt16LE(62, 18); fs.writeFileSync(pi, elf);
  assert.throws(() => inspectPackageInputs(f.input), /AARCH64/);
});

test("staging creates an exact Pi archive, retains inputs, and never builds or signs a Mac package", t => {
  const f = fixture(t), output = path.join(f.root, "stage");
  const result = preparePackages({ ...f.options, mode: "stage", output });
  assert.equal(result.status, "CORE_INPUTS_STAGED_PI_ARCHIVED_MAC_PACKAGE_NOT_BUILT");
  assert.equal(result.artifacts[0].file, "pi-fleet-agent-linux-arm64.tar.gz");
  assert.deepEqual(inspectPackageInputs(f.input).files, f.declared.files);
  assert.deepEqual(inspectPackageInputs(path.join(output, "payload")).files, f.declared.files);
  assert.equal(fs.existsSync(path.join(output, "mac-hub-arm64.pkg")), false);
  const listing = execFileSync("/usr/bin/tar", ["-tzf", path.join(output, result.artifacts[0].file)], { encoding: "utf8" });
  assert.match(listing, /pi-fleet-agent\/runtime\/bin\/node/);
  assert.doesNotMatch(listing, /GuardianPosseHub|preparation-receipt|review.json/);
  const extracted = path.join(f.root, "extracted");
  fs.mkdirSync(extracted);
  execFileSync("/usr/bin/tar", ["-xzf", path.join(output, result.artifacts[0].file), "-C", extracted]);
  for (const file of f.declared.files.filter(row => row.path.startsWith("pi-fleet-agent/"))) {
    assert.equal(digest(fs.readFileSync(path.join(extracted, file.path))), file.sha256);
    assert.equal(fs.statSync(path.join(extracted, file.path)).mode & 0o777, file.mode);
  }
  assert.equal(JSON.parse(fs.readFileSync(path.join(output, "preparation-receipt.json"))).releaseReady, false);
  assert.throws(() => preparePackages({ ...f.options, mode: "stage", output }), /EEXIST/);
});

test("refuses overlapping output before any mutation", t => {
  const f = fixture(t);
  for (const output of [path.join(f.input, "new"), f.root])
    assert.throws(() => preparePackages({ ...f.options, mode: "stage", output }), /OUTPUT_MUST_BE_SEPARATE/);
  assert.deepEqual(inspectPackageInputs(f.input).files, f.declared.files);
});

test("actual unsupported host cannot invoke pkgbuild or create output", t => {
  const f = fixture(t), output = path.join(f.root, "native");
  assert.throws(() => preparePackages({ ...f.options, mode: "package", output },
    () => assert.fail("wrong-host process"), { platform: "linux", arch: "x64", uid: 1000 }), /NATIVE_ARM64/);
  assert.equal(fs.existsSync(output), false);
});

test("mocked Mac package command has no signing, postinstall, service or overwrite flags", t => {
  const f = fixture(t), output = path.join(f.root, "native"), calls = [];
  const run = (file, args) => {
    calls.push([file, args]);
    if (file === "/usr/bin/tar") return execFileSync(file, args);
    if (file === "/usr/bin/plutil") return {
      CFBundleExecutable: "GuardianPosseHub", CFBundleIdentifier: "com.guardianposse.hub",
      CFBundlePackageType: "APPL",
      CFBundleShortVersionString: "1.0.0",
    }[args[1]];
    if (file === "/usr/bin/codesign") return "";
    if (file === "/usr/bin/pkgbuild") { fs.writeFileSync(args.at(-1), "UNSIGNED SYNTHETIC PACKAGE"); return ""; }
    assert.fail("unexpected native command");
  };
  const result = preparePackages({ ...f.options, mode: "package", output }, run, nativeMac);
  assert.equal(result.status, "UNSIGNED_CORE_PACKAGES_CREATED_NOT_RELEASE_READY");
  assert.equal(result.signingPerformed, false); assert.equal(result.releaseReady, false);
  assert.equal(result.artifacts.length, 2);
  assert.equal(calls.filter(([file]) => file.endsWith("/pkgbuild")).length, 1);
  const args = calls.find(([file]) => file.endsWith("/pkgbuild"))[1];
  assert.equal(args.includes("--scripts"), false); assert.equal(args.includes("--sign"), false);
  assert.equal(args[args.indexOf("--install-location") + 1], "/Applications");
  assert.deepEqual(inspectPackageInputs(f.input).files, f.declared.files);
});

test("native metadata refusal retains failed stage with honest receipt", t => {
  const f = fixture(t), output = path.join(f.root, "failed");
  assert.throws(() => preparePackages({ ...f.options, mode: "package", output }, (file, args) => {
    if (file.endsWith("/tar")) return execFileSync(file, args);
    if (file.endsWith("/plutil")) return "WrongApp";
    assert.fail("must not reach signing or pkgbuild");
  }, nativeMac), /APP_BUNDLE_METADATA/);
  const receipt = JSON.parse(fs.readFileSync(path.join(output, "preparation-receipt.json")));
  assert.equal(receipt.status, "PACKAGING_STOPPED_PRESERVE_OUTPUT");
  assert.equal(receipt.releaseReady, false);
  assert.ok(fs.existsSync(path.join(output, "payload")));
  assert.deepEqual(inspectPackageInputs(f.input).files, f.declared.files);
});

test("input mutation during archiving prevents completed packaging receipt", t => {
  const f = fixture(t), output = path.join(f.root, "changed");
  assert.throws(() => preparePackages({ ...f.options, mode: "stage", output }, (file, args) => {
    execFileSync(file, args); f.put("pi-fleet-agent/pi-fleet-agent.mjs", "changed concurrently");
  }), /CHANGED_DURING_PACKAGING/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(output, "preparation-receipt.json"))).status,
    "PACKAGING_STOPPED_PRESERVE_OUTPUT");
});

test("CLI rejects ambiguous modes and does not echo review contents on errors", t => {
  assert.throws(() => main(["--plan", "--stage"]), /DUPLICATE_MODE/);
  assert.throws(() => main(["toString", "value"]), /INVALID_ARGUMENT/);
  const script = fileURLToPath(new URL("../prepare-packages.mjs", import.meta.url));
  const result = spawnSync(process.execPath, [script, "--unknown", "DO_NOT_PRINT"], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.doesNotMatch(result.stdout + result.stderr, /DO_NOT_PRINT/);
});
