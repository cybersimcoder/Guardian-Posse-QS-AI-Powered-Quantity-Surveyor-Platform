import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { EventEmitter } from "node:events";
import { preflight } from "./jacob-desktop-preflight.mjs";
const require = createRequire(import.meta.url);
const { sameOrigin, trustedFileEvent } = require("./macos-app/desktop-origin.cjs");
const { prepareRuntimeHome } = require("./macos-app/runtime-home.cjs");
const { validateNativeAgent, openNativeAgent, windowsVerifierPath } = require("./macos-app/native-agent.cjs");
const { fixture } = require("./core-release/tests/fixtures/unified-jacob.cjs");

function sandbox(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jacob-desktop-unit-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
test("audit reads secret presence, never values, and distinguishes inaccessible resources", () => {
  const env = {};
  Object.defineProperty(env, "SESSION_SECRET", { get() { throw Error("MUST NOT READ"); } });
  const result = preflight({ root: "/synthetic", home: "/synthetic-user", env,
    platform: "linux", arch: "x64", probe() { throw Object.assign(Error(), { code: "EACCES" }); },
    disk() { throw Error("not available"); } });
  assert.equal(result.configuration.SESSION_SECRET, "PRESENT");
  assert.equal(result.configuration.DATABASE_URL, "MISSING");
  assert.equal(result.resources["desktop/jacob-native-agent/payload.json"], "INACCESSIBLE");
  assert.equal(result.disk.status, "INACCESSIBLE");
  assert.equal(result.releaseReady, false);
  assert.equal(result.signing, "NOT_PERFORMED");
  assert.doesNotMatch(JSON.stringify(result), /synthetic-user|MUST NOT READ/);
});
test("origin guard rejects prefix hosts, wrong ports, credentials and executable protocols", () => {
  for (const u of ["http://localhost:51730/", "http://localhost:5173.evil.test/", "file:///tmp/a",
    "javascript:alert(1)", "http://user@localhost:5173/", "https://localhost:5173/"])
    assert.equal(sameOrigin(u, "http://localhost:5173"), false, u);
  assert.equal(sameOrigin("http://localhost:5173/jacob", "http://localhost:5173/"), true);
});
test("only the exact settings frame gets setup IPC", () => {
  const frame = { url: "file:///tmp/model-switcher.html" }, contents = { mainFrame: frame };
  const win = { webContents: contents, isDestroyed: () => false };
  assert.equal(trustedFileEvent({ sender: contents, senderFrame: frame }, win, "/tmp/model-switcher.html"), true);
  assert.equal(trustedFileEvent({ sender: contents, senderFrame: { ...frame } }, win, "/tmp/model-switcher.html"), false);
  assert.equal(trustedFileEvent({ sender: contents, senderFrame: frame }, win, "/tmp/setup.html"), false);
});
test("standalone copy preserves signed resources and retained configuration on reopen", async t => {
  const dir = sandbox(t), bundledRoot = path.join(dir, "bundle"), userData = path.join(dir, "user");
  fs.mkdirSync(bundledRoot); fs.writeFileSync(path.join(bundledRoot, "code.js"), "original");
  const options = { bundledRoot, userData, identity: "a".repeat(64), confirm: async () => true };
  const root = await prepareRuntimeHome(options);
  fs.writeFileSync(path.join(root, ".env.offline"), "PRIVATE_SYNTHETIC_VALUE");
  assert.equal(await prepareRuntimeHome({ ...options, confirm() { throw Error("must not prompt"); } }), root);
  assert.equal(fs.readFileSync(path.join(root, ".env.offline"), "utf8"), "PRIVATE_SYNTHETIC_VALUE");
  assert.equal(fs.existsSync(path.join(bundledRoot, ".env.offline")), false);
  await assert.rejects(prepareRuntimeHome({ ...options, identity: "b".repeat(64) }), /migration/);
  assert.equal(fs.readFileSync(path.join(root, ".env.offline"), "utf8"), "PRIVATE_SYNTHETIC_VALUE");
});
test("cancelled or unbound standalone setup does not create runtime folders", async t => {
  const dir = sandbox(t), userData = path.join(dir, "not-created");
  await assert.rejects(prepareRuntimeHome({ bundledRoot: dir, userData, identity: "a".repeat(64), confirm: async () => false }));
  await assert.rejects(prepareRuntimeHome({ bundledRoot: dir, userData, confirm: async () => true }));
  assert.equal(fs.existsSync(userData), false);
});
test("partial runtime without a completion marker is never reused", async t => {
  const dir = sandbox(t), bundledRoot = path.join(dir, "bundle"), userData = path.join(dir, "user");
  fs.mkdirSync(bundledRoot); fs.writeFileSync(path.join(bundledRoot, "code"), "candidate");
  const partial = path.join(userData, "jacob-runtime/1.1.0");
  fs.mkdirSync(partial, { recursive: true }); fs.writeFileSync(path.join(partial, "retained"), "keep");
  await assert.rejects(prepareRuntimeHome({ bundledRoot, userData, identity: "a".repeat(64),
    confirm: async () => { throw Error("must not prompt for a partial runtime"); } }), { code: "ENOENT" });
  assert.equal(fs.readFileSync(path.join(partial, "retained"), "utf8"), "keep");
  assert.equal(fs.existsSync(path.join(partial, "desktop-runtime-origin.json")), false);
  assert.deepEqual(fs.readdirSync(path.dirname(partial)), ["1.1.0"]);
});
test("native inventory survives relocation but refuses extra or changed executable bytes", async t => {
  const dir = sandbox(t), root = path.join(dir, "runtime");
  fixture(root);
  await validateNativeAgent(root, "darwin", "arm64");
  const moved = path.join(dir, "relocated");
  fs.renameSync(root, moved);
  await validateNativeAgent(moved, "darwin", "arm64");
  fs.writeFileSync(path.join(moved, "desktop/jacob-native-agent/app/extra.exe"), "extra");
  await assert.rejects(validateNativeAgent(moved, "darwin", "arm64"), /inventory changed/);
});
test("native launch verifies the exact packaged path and never imports its privileged IPC", async t => {
  const root = path.join(sandbox(t), "runtime"); fixture(root);
  const calls = [];
  await openNativeAgent({ root, packaged: true, platform: "darwin", architecture: "arm64",
    execute: async (bin, args, options) => { calls.push([bin, args]); assert.equal(Object.hasOwn(options.env, "ADMIN_KEY"), false); } });
  assert.equal(calls[0][0], "/usr/bin/codesign");
  assert.deepEqual(calls[1][1].slice(0, 2), ["-n", "-a"]);
  await assert.rejects(openNativeAgent({ root, packaged: false }), /prepared desktop/);
  await assert.rejects(validateNativeAgent(root, "darwin", "x64"), /Unsupported/);
});
test("Windows helper starts once without a GUI-killing timeout or inherited cloud keys", async t => {
  const root = path.join(sandbox(t), "runtime"); fixture(root);
  const base = path.join(root, "desktop/jacob-native-agent"), payload = path.join(base, "app");
  fs.rmSync(payload, { recursive: true }); fs.mkdirSync(path.join(payload, "resources"), { recursive: true });
  const items = [["Guardian Posse LSOA.exe", "SYNTHETIC_NOT_A_PE"], ["resources/app.asar", "SYNTHETIC"]];
  const crypto = require("node:crypto");
  const files = items.map(([name, data]) => {
    fs.writeFileSync(path.join(payload, name), data);
    return { path: name, type: "file", size: Buffer.byteLength(data), sha256: crypto.createHash("sha256").update(data).digest("hex") };
  });
  fs.writeFileSync(path.join(base, "payload.json"), JSON.stringify({ schema: "gp.jacob.native-agent.v1",
    platform: "win32", architecture: "x64", entry: items[0][0], bundleId: "com.guardianposse.lsoa",
    version: "0.1.0", publisherName: "SYNTHETIC", files }));
  let starts = 0, checks = 0;
  const resourcesPath = path.join(root, "packaged-resources");
  const verifier = path.join(resourcesPath, "jacob-desktop/verify-windows-signatures.ps1");
  fs.mkdirSync(path.dirname(verifier), { recursive: true });
  fs.copyFileSync(new URL("./macos-app/verify-windows-signatures.ps1", import.meta.url), verifier);
  await openNativeAgent({ root, packaged: true, resourcesPath, platform: "win32", architecture: "x64",
    execute: async (command, args) => {
      checks++; assert.ok(args.includes("-ExpectedPublisher"));
      assert.equal(args[args.indexOf("-File") + 1], verifier);
      assert.ok(fs.statSync(verifier).isFile());
    },
    start: (entry, args, options) => {
      starts++; assert.equal(Object.hasOwn(options.env, "ADMIN_KEY"), false);
      assert.equal(options.detached, true); assert.equal(Object.hasOwn(options, "timeout"), false);
      const child = new EventEmitter(); child.unref = () => {}; process.nextTick(() => child.emit("spawn")); return child;
    } });
  assert.equal(starts, 1); assert.equal(checks, 1);
});
function nativeBuilderLibraries() {
  const builder = createRequire(require.resolve("electron-builder/package.json", {
    paths: [path.resolve("desktop/lsoa-agent")],
  }));
  return createRequire(builder.resolve("app-builder-lib/package.json"));
}
test("actual builder extra-resource copying preserves approved executables without disabling outer signing", async t => {
  const dir = sandbox(t), runtime = path.join(dir, "runtime"), output = path.join(dir, "output");
  const names = ["desktop/jacob-native-agent/app/Guardian Posse LSOA.exe", "vendor/postgres.exe", "Guardian Posse.exe"];
  for (const name of names) {
    const file = path.join(runtime, name);
    fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, "SYNTHETIC_UNCHANGED");
  }
  const { execFileSync } = require("node:child_process");
  const script = `
import sys,json
from pathlib import Path
sys.path.insert(0,sys.argv[1])
from build_windows_jacob import configuration
from desktop_payload import inventory
r,o=Path(sys.argv[2]),Path(sys.argv[3])
print(json.dumps(configuration(r,r,r,o,"SYNTHETIC","https://eus.codesigning.azure.net",
    "account","profile","43.8.1",inventory(r))))
`;
  const config = JSON.parse(execFileSync("python3", ["-B", "-c", script,
    path.resolve("scripts/offline/core-release"), runtime, output], { encoding: "utf8" }));
  const libraries = nativeBuilderLibraries();
  assert.equal(libraries("app-builder-lib/package.json").version, "26.15.3");
  // Bootstrap the public entry point as the real CLI does; loading an internal
  // packager first triggers the library's platform-class import cycle.
  libraries("app-builder-lib");
  const { WinPackager } = libraries("app-builder-lib/out/winPackager.js");
  const { FileCopier, DO_NOT_USE_HARD_LINKS } = libraries("builder-util/out/fs.js");
  const appOutDir = path.join(output, "win-unpacked");
  for (const protectedRuntime of [false, true]) {
    const signed = [], context = {
      platformSpecificBuildOptions: protectedRuntime ? config.win : {},
      shouldSignFile: WinPackager.prototype.shouldSignFile,
      signIf: async file => { signed.push(file); fs.appendFileSync(file, "_SIGNATURE_CHANGED"); },
    };
    const transformer = WinPackager.prototype.createTransformerForExtraFiles.call(context, { appOutDir });
    for (const name of names) {
      const source = path.join(runtime, name);
      const destination = protectedRuntime ? path.join(appOutDir, "resources/app", name) :
        path.join(dir, "old-behavior", name);
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      await new FileCopier(DO_NOT_USE_HARD_LINKS, transformer).copy(source, destination, fs.statSync(source));
      assert.equal(fs.readFileSync(destination, "utf8"),
        protectedRuntime ? "SYNTHETIC_UNCHANGED" : "SYNTHETIC_UNCHANGED_SIGNATURE_CHANGED");
      assert.equal(fs.readFileSync(source, "utf8"), "SYNTHETIC_UNCHANGED");
      if (protectedRuntime) assert.equal(context.shouldSignFile(destination, true), false);
    }
    assert.equal(signed.length, protectedRuntime ? 0 : names.length);
    assert.equal(context.shouldSignFile(path.join(appOutDir, "Guardian Posse.exe"), true), true);
    assert.equal(context.shouldSignFile(path.join(output, "Jacob-1.1.0-win-x64.exe"), true), true);
    assert.equal(context.shouldSignFile(path.join(dir, "__uninstaller.exe"), true), true);
  }
  assert.equal(config.forceCodeSigning, true);
  assert.equal(config.extraResources[1].to, "jacob-desktop/verify-windows-signatures.ps1");
});
test("packaged verifier is readable outside ASAR and cannot drift from its archived original", async t => {
  const dir = sandbox(t), resources = path.join(dir, "resources"), shell = path.join(dir, "shell");
  fs.mkdirSync(shell); fs.mkdirSync(resources);
  const original = fs.readFileSync(new URL("./macos-app/verify-windows-signatures.ps1", import.meta.url));
  fs.writeFileSync(path.join(shell, "verify-windows-signatures.ps1"), original);
  fs.copyFileSync(new URL("./macos-app/native-agent.cjs", import.meta.url), path.join(shell, "native-agent.cjs"));
  const asar = await import(nativeBuilderLibraries().resolve("@electron/asar"));
  const archive = path.join(resources, "app.asar");
  await asar.createPackage(shell, archive);
  const file = path.join(resources, "jacob-desktop/verify-windows-signatures.ps1");
  fs.mkdirSync(path.dirname(file)); fs.writeFileSync(file, original);
  assert.equal(windowsVerifierPath(resources), file);
  const { execFileSync } = require("node:child_process");
  // A separate ordinary Node process, like PowerShell, has no Electron ASAR hooks.
  const read = execFileSync(process.execPath, ["-e",
    "process.stdout.write(require('node:fs').readFileSync(process.argv[1]))", file]);
  assert.deepEqual(read, asar.extractFile(archive, "verify-windows-signatures.ps1"));
  fs.appendFileSync(file, "\n# TAMPERED");
  assert.throws(() => windowsVerifierPath(resources), /changed/);
  fs.unlinkSync(file);
  assert.throws(() => windowsVerifierPath(resources));
});
test("release workflow is manual, approval-gated, and does not publish or pass raw inputs to shell", () => {
  const text = fs.readFileSync(new URL("../../.github/workflows/release-jacob-desktop.yml", import.meta.url), "utf8");
  assert.match(text, /workflow_dispatch/);
  assert.match(text, /id-token: write/);
  assert.match(text, /azure\/login@v2/);
  assert.match(text, /environment: jacob-native-signing/);
  assert.doesNotMatch(text, /gh release|--publish always|continue-on-error: true|client-secret:/);
  assert.doesNotMatch(text, /--\S+ "\$\{\{ inputs\./);
});
test("v1.1 cannot fall through the legacy whole-checkout packaging path", async () => {
  const { releaseGateFailures } = await import("./macos-app/release-gate.mjs");
  assert.match(releaseGateFailures({ packageJson: {
    version: "1.1.0", devDependencies: { electron: "43.5.0", "electron-builder": "26.15.3" },
  }, env: {}, platform: "linux", arch: "x64" }).join("\n"), /legacy whole-checkout DMG path is blocked/);
});
test("the native builder's maintained tar dependency supports CJS archive roundtrips", async t => {
  const builderPackage = require.resolve("electron-builder/package.json", {
    paths: [path.resolve("desktop/lsoa-agent")],
  });
  const builder = createRequire(builderPackage);
  const consumer = createRequire(builder.resolve("app-builder-lib/package.json"));
  const tar = consumer("tar");
  const metadata = consumer("tar/package.json");
  assert.equal(metadata.version, "8.0.4");
  const dir = sandbox(t), input = path.join(dir, "input"), output = path.join(dir, "output");
  fs.mkdirSync(input); fs.mkdirSync(output);
  fs.writeFileSync(path.join(input, "sample.txt"), "SYNTHETIC_CODE_PAYLOAD");
  const file = path.join(dir, "code.tgz");
  await tar.c({ cwd: input, file, gzip: true, portable: true }, ["sample.txt"]);
  const names = [];
  await tar.t({ file, onReadEntry: entry => names.push(entry.path) });
  assert.deepEqual(names, ["sample.txt"]);
  await tar.x({ cwd: output, file, strict: true });
  assert.equal(fs.readFileSync(path.join(output, "sample.txt"), "utf8"), "SYNTHETIC_CODE_PAYLOAD");
});
