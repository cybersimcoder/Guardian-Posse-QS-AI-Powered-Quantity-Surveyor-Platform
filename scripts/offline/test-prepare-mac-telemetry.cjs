"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os"), crypto = require("node:crypto");
const { prepare } = require("./prepare-mac-telemetry.cjs");
const renderer = require("./render-mac-telemetry-setup.cjs");
const host = { platform: "darwin", arch: "arm64", node: 22, uid: process.getuid() };
function fixture() {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "gp-mirror-prep-")));
  const runtimeRoot = path.join(home, "runtime"), fingerprints = {};
  fs.mkdirSync(path.join(home, "Library/Application Support"), { recursive: true });
  for (const role of ["encoder", "decoder"]) {
    const target = path.join(runtimeRoot, ".nucleus/credentials", role);
    fs.mkdirSync(target, { recursive: true });
    const { publicKey } = crypto.generateKeyPairSync("ed25519");
    const pem = publicKey.export({ type: "spki", format: "pem" });
    fingerprints[role] = crypto.createHash("sha256").update(publicKey.export({ type: "spki", format: "der" })).digest("hex");
    fs.writeFileSync(path.join(target, "public-key.pem"), pem);
    fs.writeFileSync(path.join(target, "enrollment-request.json"), JSON.stringify({
      version: 1, mode: role, nodeId: `node-${role}`, nodeLabel: `Mac ${role}`,
      credentialId: `credential-${role}`, fingerprint: fingerprints[role], publicKeyPem: pem,
    }));
    fs.writeFileSync(path.join(target, "credential-state.json"), "PRIVATE_DO_NOT_READ");
  }
  return { home, runtimeRoot, fingerprints, host, destination: "https://receiver.invalid",
    base: path.join(home, "Library/Application Support/GuardianPosse/Telemetry") };
}
function using(callback) {
  const f = fixture();
  try { callback(f); } finally { fs.rmSync(f.home, { recursive: true, force: true }); }
}
test("wrong platform, root and old Node refuse before discovery", () => {
  for (const wrong of [{ ...host, platform: "linux" }, { ...host, uid: 0 }, { ...host, node: 20 }])
    assert.throws(() => prepare({ host: wrong, discover: () => assert.fail("discovery") }),
      { code: "NATIVE_MAC_NODE22_NONROOT_REQUIRED" });
});
test("creates only private drafts, public exports and empty non-authoritative RTOS storage", () => using(f => {
  const result = prepare(f);
  assert.equal(result.status, "PREPARED_NOT_ACTIVE");
  for (const value of ["productionReady", "privateKeysRead", "servicesChanged", "networkRequestsMade", "rtosWorkerExecuted", "receiptsCreated"])
    assert.equal(result[value], false);
  for (const role of ["encoder", "decoder"]) {
    const parent = path.join(f.base, "mirrors", role);
    const config = JSON.parse(fs.readFileSync(path.join(parent, "mirror-config.json")));
    assert.equal(config.destination, f.destination);
    assert.equal(config.nodeId, `node-${role}`);
    assert.equal(fs.statSync(parent).mode & 0o777, 0o700);
    assert.equal(fs.statSync(path.join(parent, "mirror-config.json")).mode & 0o777, 0o600);
    assert.ok(!fs.existsSync(config.journalDirectory));
    const publicExport = JSON.parse(fs.readFileSync(path.join(f.base, "setup", `public-${role}-enrollment.json`)));
    assert.equal(publicExport.fingerprint, f.fingerprints[role]);
    assert.equal(fs.readFileSync(path.join(f.runtimeRoot, ".nucleus/credentials", role, "credential-state.json"), "utf8"), "PRIVATE_DO_NOT_READ");
  }
  for (const stage of ["pending", "accepted", "rejected"])
    assert.deepEqual(fs.readdirSync(path.join(f.base, "rtos", stage)), []);
  assert.ok(!JSON.stringify(result).includes("PRIVATE_DO_NOT_READ"));
}));
test("identical preparation reuses files without resetting journal or receipt state", () => using(f => {
  prepare(f);
  assert.ok(prepare(f).files.every(row => row.state === "REUSED_IDENTICAL"));
}));
test("preparation never opens credential state, password/config files or queue keys", () => using(f => {
  const original = fs.openSync;
  fs.openSync = function (name, ...args) {
    if (typeof name === "string" && /^(credential-state\.json|queue\.key|\.env.*|private-key\.pem)$/.test(path.basename(name)))
      assert.fail("private material must not be opened");
    return original.call(this, name, ...args);
  };
  try { assert.equal(prepare(f).status, "PREPARED_NOT_ACTIVE"); }
  finally { fs.openSync = original; }
}));
test("a changed public pin or extra enrollment field refuses before storage writes", () => using(f => {
  assert.throws(() => prepare({ ...f, fingerprints: { ...f.fingerprints, encoder: "0".repeat(64) } }),
    { code: "EXISTING_PUBLIC_IDENTITY_NOT_PINNED" });
  const file = path.join(f.runtimeRoot, ".nucleus/credentials/decoder/enrollment-request.json");
  const data = JSON.parse(fs.readFileSync(file)); data.token = "PRIVATE_REJECT";
  fs.writeFileSync(file, JSON.stringify(data));
  assert.throws(() => prepare(f), { code: "UNSUPPORTED_PUBLIC_REQUEST" });
  assert.ok(!fs.existsSync(f.base));
}));
test("public-key symlinks are not followed", () => using(f => {
  const file = path.join(f.runtimeRoot, ".nucleus/credentials/encoder/public-key.pem");
  fs.unlinkSync(file);
  fs.symlinkSync(path.join(f.runtimeRoot, ".nucleus/credentials/encoder/credential-state.json"), file);
  assert.throws(() => prepare(f), { code: "EXISTING_PUBLIC_IDENTITY_NOT_PINNED" });
  assert.ok(!fs.existsSync(f.base));
}));
test("occupied journal is never adopted or erased", () => using(f => {
  prepare(f);
  const journal = path.join(f.base, "mirrors/encoder/journal");
  fs.mkdirSync(journal, { mode: 0o700 }); fs.writeFileSync(path.join(journal, "retained"), "DO_NOT_RESET");
  assert.throws(() => prepare(f), { code: "JOURNAL_ALREADY_EXISTS_REVIEW_REQUIRED" });
  assert.equal(fs.readFileSync(path.join(journal, "retained"), "utf8"), "DO_NOT_RESET");
}));
test("existing metadata changes and non-private modes refuse without overwrite or chmod", () => using(f => {
  prepare(f);
  const file = path.join(f.base, "mirrors/encoder/mirror-config.json");
  fs.writeFileSync(file, "EXISTING_DIFFERENT");
  assert.throws(() => prepare(f), { code: "EXISTING_METADATA_DIFFERS" });
  fs.chmodSync(file, 0o644);
  assert.throws(() => prepare(f), { code: "UNSAFE_EXISTING_METADATA" });
  assert.equal(fs.statSync(file).mode & 0o777, 0o644);
  assert.equal(fs.readFileSync(file, "utf8"), "EXISTING_DIFFERENT");
}));
test("storage symlinks and non-private directories refuse", () => using(f => {
  const guardian = path.dirname(f.base);
  fs.mkdirSync(guardian);
  fs.symlinkSync(f.runtimeRoot, f.base);
  assert.throws(() => prepare(f), { code: "UNSAFE_OR_NONPRIVATE_DIRECTORY" });
  fs.unlinkSync(f.base); fs.mkdirSync(f.base, { mode: 0o755 });
  assert.throws(() => prepare(f), { code: "UNSAFE_OR_NONPRIVATE_DIRECTORY" });
}));
test("destination requires an HTTPS origin without credentials, path or query", () => using(f => {
  for (const destination of ["http://receiver.invalid", "https://user:pass@receiver.invalid", "https://receiver.invalid/api", "https://receiver.invalid/?token=x"])
    assert.throws(() => prepare({ ...f, destination }), { code: "INVALID_HOSTED_ORIGIN" });
  assert.ok(!fs.existsSync(f.base));
}));
test("Terminal handoff bundles the maintained helpers and no unbound app initializer", () => {
  const { command } = renderer.build();
  new Function(command.slice(command.indexOf("\n") + 1, command.lastIndexOf("GP_PREPARE_MAC_TELEMETRY")));
  assert.ok(command.startsWith("/usr/bin/env -u NODE_OPTIONS -u NODE_PATH node "));
  assert.ok(renderer.instructions().includes("Mac Terminal"));
  assert.ok(renderer.instructions().includes("https://kojieai.com/hub-governance"));
  assert.ok(!renderer.instructions().includes("https://kojieai.com/kojie-hub"));
  assert.ok(renderer.instructions().includes("select **Telemetry**"));
  assert.ok(renderer.instructions().includes("compact telemetry panel, which does not render this form"));
  assert.ok(renderer.render().includes("Copy preparation command"));
  assert.ok(!command.includes("find-generic-password"));
});
