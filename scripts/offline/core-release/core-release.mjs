import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";

export const MANIFEST_NAME = "manifest.json";
export const SIGNATURE_NAME = "manifest.sig";
export const SCHEMA = "guardian-posse.core-offline-release.v1";

const expectedPayloads = [
  {
    id: "mac-hub",
    file: "mac-hub-arm64.pkg",
    role: "mac-hub",
    architecture: "darwin/arm64",
    platform: "macos",
  },
  {
    id: "pi-fleet-agent",
    file: "pi-fleet-agent-linux-arm64.tar.gz",
    role: "fleet-agent",
    architecture: "linux/arm64",
    roles: ["sovereign", "pentest"],
    platform: "linux",
  },
];

function fail(message) {
  throw new Error(message);
}

function run(program, args, options = {}) {
  const result = spawnSync(program, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    ...options,
  });
  if (result.error) fail(`${program} could not run: ${result.error.message}`);
  if (result.status !== 0) {
    fail(`${program} failed (${result.status}): ${(result.stderr || result.stdout || "").trim()}`);
  }
  return result.stdout || "";
}

function sha256(bytes) {
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

export function publicKeyFingerprint(publicKey) {
  const key = crypto.createPublicKey(publicKey);
  if (key.asymmetricKeyType !== "ed25519") fail("trusted public key must be Ed25519");
  return `SHA256:${sha256(key.export({ type: "spki", format: "der" }))}`;
}

function assertRegularFile(file, label) {
  let info;
  try {
    info = fs.lstatSync(file);
  } catch {
    fail(`${label} is missing: ${file}`);
  }
  if (info.isSymbolicLink() || !info.isFile()) fail(`${label} must be a regular, non-symlink file`);
  return info;
}

function safePayloadPath(value) {
  return typeof value === "string" &&
    value.length > 0 &&
    !path.isAbsolute(value) &&
    !value.includes("\\") &&
    value.split("/").every(part => part && part !== "." && part !== "..");
}

function stableJson(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

export function createManifest(directory, macFile, piFile) {
  const inputs = [
    { ...expectedPayloads[0], source: macFile },
    { ...expectedPayloads[1], source: piFile },
  ];
  const payloads = inputs.map(({ source, ...item }) => {
    assertRegularFile(source, `${item.id} payload`);
    const bytes = fs.readFileSync(source);
    return { ...item, sha256: sha256(bytes), size: bytes.length };
  });
  return {
    schema: SCHEMA,
    release: "first-core-offline-release",
    product: "Guardian Posse Core Offline Release",
    payloads,
  };
}

export function signRelease(directory, macFile, piFile, privateKeyPath) {
  const dirInfo = fs.lstatSync(directory);
  if (!dirInfo.isDirectory() || dirInfo.isSymbolicLink()) fail("release directory must be a real directory");
  if (fs.readdirSync(directory).length !== 0) fail("release directory must be empty before signing");
  const privateKey = crypto.createPrivateKey(fs.readFileSync(privateKeyPath));
  if (privateKey.asymmetricKeyType !== "ed25519") fail("signing key must be Ed25519");

  const manifest = createManifest(directory, macFile, piFile);
  const bytes = Buffer.from(stableJson(manifest), "utf8");
  const signature = crypto.sign(null, bytes, privateKey);

  for (const [file, source] of [
    [expectedPayloads[0].file, macFile],
    [expectedPayloads[1].file, piFile],
  ]) {
    const destination = path.join(directory, file);
    if (path.resolve(destination) !== path.resolve(source)) {
      if (fs.existsSync(destination)) fail(`refusing to overwrite payload: ${file}`);
      fs.copyFileSync(source, destination, fs.constants.COPYFILE_EXCL);
    }
  }
  for (const name of [MANIFEST_NAME, SIGNATURE_NAME]) {
    if (fs.existsSync(path.join(directory, name))) fail(`refusing to overwrite ${name}`);
  }
  fs.writeFileSync(path.join(directory, MANIFEST_NAME), bytes, { flag: "wx", mode: 0o644 });
  fs.writeFileSync(path.join(directory, SIGNATURE_NAME), signature, { flag: "wx", mode: 0o644 });
  return manifest;
}

function exactKeys(object, keys, label) {
  if (!object || typeof object !== "object" || Array.isArray(object) ||
      Object.keys(object).sort().join("\0") !== [...keys].sort().join("\0")) {
    fail(`${label} has unexpected or missing fields`);
  }
}

function validateManifest(manifest) {
  exactKeys(manifest, ["schema", "release", "product", "payloads"], "manifest");
  if (manifest.schema !== SCHEMA ||
      manifest.release !== "first-core-offline-release" ||
      manifest.product !== "Guardian Posse Core Offline Release") {
    fail("manifest identifies the wrong release");
  }
  if (!Array.isArray(manifest.payloads) || manifest.payloads.length !== expectedPayloads.length) {
    fail("manifest must contain exactly the required Mac Hub and Pi fleet-agent payloads");
  }
  for (let i = 0; i < expectedPayloads.length; i++) {
    const expected = expectedPayloads[i];
    const actual = manifest.payloads[i];
    const keys = expected.roles
      ? ["id", "file", "role", "architecture", "roles", "platform", "sha256", "size"]
      : ["id", "file", "role", "architecture", "platform", "sha256", "size"];
    exactKeys(actual, keys, `${expected.id} payload`);
    if (actual.id !== expected.id || actual.file !== expected.file ||
        actual.role !== expected.role || actual.architecture !== expected.architecture ||
        actual.platform !== expected.platform ||
        (expected.roles && JSON.stringify(actual.roles) !== JSON.stringify(expected.roles))) {
      fail(`${expected.id} payload has the wrong file, role, architecture, platform, or role set`);
    }
    if (!safePayloadPath(actual.file)) fail(`${expected.id} payload path is unsafe`);
    if (!/^[0-9a-f]{64}$/.test(actual.sha256) ||
        !Number.isSafeInteger(actual.size) || actual.size <= 0) {
      fail(`${expected.id} payload digest or size is invalid`);
    }
  }
}

function verifyPayloadBytes(directory, manifest) {
  const expectedNames = new Set([MANIFEST_NAME, SIGNATURE_NAME, ...manifest.payloads.map(p => p.file)]);
  const actualNames = fs.readdirSync(directory);
  for (const name of actualNames) {
    if (!expectedNames.has(name)) fail(`unexpected release-media entry: ${name}`);
  }
  for (const name of expectedNames) {
    if (!actualNames.includes(name)) fail(`required release-media entry is missing: ${name}`);
    assertRegularFile(path.join(directory, name), `release-media entry ${name}`);
  }
  for (const payload of manifest.payloads) {
    const bytes = fs.readFileSync(path.join(directory, payload.file));
    if (bytes.length !== payload.size || sha256(bytes) !== payload.sha256) {
      fail(`${payload.id} payload digest or size does not match the signed manifest`);
    }
  }
}

function verifyMacOSPayload(file) {
  if (process.platform !== "darwin") fail("Apple signature/notarization/Gatekeeper checks require macOS");
  run("pkgutil", ["--check-signature", file]);
  run("xcrun", ["stapler", "validate", file]);
  run("spctl", ["--assess", "--type", "install", "--verbose", file]);

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "gp-core-release-pkg-"));
  try {
    const expanded = path.join(temp, "expanded");
    run("pkgutil", ["--expand-full", file, expanded]);
    const apps = [];
    const walk = current => {
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const child = path.join(current, entry.name);
        if (entry.isDirectory() && entry.name.endsWith(".app")) apps.push(child);
        else if (entry.isDirectory() && !entry.isSymbolicLink()) walk(child);
      }
    };
    walk(expanded);
    if (apps.length !== 1) fail(`Mac Hub package must contain exactly one .app; found ${apps.length}`);
    const app = apps[0];
    run("codesign", ["--verify", "--deep", "--strict", "--verbose=2", app]);
    run("spctl", ["--assess", "--type", "execute", "--verbose", app]);
    const binaries = path.join(app, "Contents", "MacOS");
    const executable = fs.readdirSync(binaries, { withFileTypes: true })
      .filter(entry => entry.isFile())
      .map(entry => path.join(binaries, entry.name))[0];
    if (!executable) fail("signed Mac Hub app has no executable");
    const architectures = run("lipo", ["-archs", executable]).trim().split(/\s+/);
    if (architectures.length !== 1 || architectures[0] !== "arm64") {
      fail(`Mac Hub executable must be arm64-only; found ${architectures.join(", ")}`);
    }
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

export function verifyRelease(directory, publicKeyPath, expectedFingerprint, options = {}) {
  const dirInfo = fs.lstatSync(directory);
  if (!dirInfo.isDirectory() || dirInfo.isSymbolicLink()) fail("release directory must be a real directory");
  const keyBytes = fs.readFileSync(publicKeyPath);
  const fingerprint = publicKeyFingerprint(keyBytes);
  if (expectedFingerprint !== fingerprint) fail(`external trusted-key fingerprint mismatch (actual ${fingerprint})`);

  const manifestFile = path.join(directory, MANIFEST_NAME);
  const signatureFile = path.join(directory, SIGNATURE_NAME);
  assertRegularFile(manifestFile, "manifest");
  assertRegularFile(signatureFile, "detached signature");
  const manifestBytes = fs.readFileSync(manifestFile);
  let manifest;
  try {
    manifest = JSON.parse(manifestBytes.toString("utf8"));
  } catch {
    fail("manifest is not valid JSON");
  }
  validateManifest(manifest);
  if (stableJson(manifest) !== manifestBytes.toString("utf8")) {
    fail("manifest is not in the required canonical serialization");
  }
  const trustedKey = crypto.createPublicKey(keyBytes);
  if (trustedKey.asymmetricKeyType !== "ed25519" ||
      !crypto.verify(null, manifestBytes, trustedKey, fs.readFileSync(signatureFile))) {
    fail("detached Ed25519 manifest signature is invalid");
  }
  verifyPayloadBytes(directory, manifest);

  const onMac = options.platform ?? process.platform;
  if (onMac === "darwin" && options.skipAppleChecks !== true) {
    verifyMacOSPayload(path.join(directory, expectedPayloads[0].file));
  }
  const macChecks = onMac === "darwin" && options.skipAppleChecks !== true
    ? "passed"
    : "not-performed";
  return {
    integrity: "verified",
    status: "NOT_RELEASE_READY",
    macOSAppleChecks: macChecks,
    physicalPiAcceptance: "not-provided",
    reason: macChecks === "not-performed"
      ? "Full release readiness requires macOS Apple validation and physical Pi acceptance."
      : "Full release readiness requires separately recorded physical Pi acceptance.",
    keyFingerprint: fingerprint,
    payloads: manifest.payloads.map(({ id, file, role, architecture, roles, sha256: digest, size }) => ({
      id, file, role, architecture, ...(roles ? { roles } : {}), sha256: digest, size,
    })),
  };
}