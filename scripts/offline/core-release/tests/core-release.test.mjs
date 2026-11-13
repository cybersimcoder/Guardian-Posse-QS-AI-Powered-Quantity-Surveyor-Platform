import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { publicKeyFingerprint, verifyRelease } from "../core-release.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const signer = path.resolve(here, "../sign-manifest.mjs");
const verifier = path.resolve(here, "../verify-release.mjs");

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "core-release-test-"));
  const media = path.join(root, "media");
  fs.mkdirSync(media);
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const privatePath = path.join(root, "private.pem");
  const publicPath = path.join(root, "public.pem");
  fs.writeFileSync(privatePath, privateKey.export({ type: "pkcs8", format: "pem" }));
  fs.writeFileSync(publicPath, publicKey.export({ type: "spki", format: "pem" }));
  const mac = path.join(root, "MacHub.pkg");
  const pi = path.join(root, "PiKit.tar.gz");
  fs.writeFileSync(mac, Buffer.from("ephemeral mac payload fixture"));
  fs.writeFileSync(pi, Buffer.from("ephemeral pi payload fixture"));
  const signed = spawnSync(process.execPath, [
    signer, "--release-dir", media, "--mac-hub", mac, "--pi-kit", pi, "--private-key", privatePath,
  ], { encoding: "utf8" });
  assert.equal(signed.status, 0, signed.stderr);
  return { root, media, privatePath, publicPath, fingerprint: publicKeyFingerprint(fs.readFileSync(publicPath)) };
}

test("build-time signer and verifier accept exact ephemeral signed payload fixtures", () => {
  const f = fixture();
  try {
    const verify = spawnSync(process.execPath, [
      verifier, "--release-dir", f.media, "--public-key", f.publicPath, "--fingerprint", f.fingerprint,
    ], { encoding: "utf8" });
    assert.equal(verify.status, 1, "NOT_RELEASE_READY must block automated release");
    assert.match(verify.stderr, /RELEASE BLOCKED/);
    const result = JSON.parse(verify.stdout);
    assert.equal(result.integrity, "verified");
    assert.equal(result.status, "NOT_RELEASE_READY");
    assert.equal(result.macOSAppleChecks, "not-performed");
    assert.equal(result.physicalPiAcceptance, "not-provided");
    assert.deepEqual(result.payloads.map(item => item.architecture), ["darwin/arm64", "linux/arm64"]);
    assert.deepEqual(result.payloads[1].roles, ["sovereign", "pentest"]);
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test("fails closed on payload tampering, extras, symlinks, and wrong external key", () => {
  const cases = [
    f => fs.appendFileSync(path.join(f.media, "mac-hub-arm64.pkg"), "tamper"),
    f => fs.writeFileSync(path.join(f.media, "unlisted.bin"), "extra"),
    f => fs.symlinkSync(path.join(f.root, "public.pem"), path.join(f.media, "unexpected-link")),
    f => {
      const other = crypto.generateKeyPairSync("ed25519").publicKey;
      fs.writeFileSync(f.otherKeyPath, other.export({ type: "spki", format: "pem" }));
    },
  ];
  for (let index = 0; index < cases.length; index++) {
    const f = fixture();
    try {
      f.otherKeyPath = path.join(f.root, "other-public.pem");
      cases[index](f);
      const keyPath = index === 3 ? f.otherKeyPath : f.publicPath;
      const fingerprint = index === 3
        ? publicKeyFingerprint(fs.readFileSync(keyPath))
        : f.fingerprint;
      assert.throws(() => verifyRelease(f.media, keyPath, fingerprint, { platform: "linux" }));
    } finally {
      fs.rmSync(f.root, { recursive: true, force: true });
    }
  }
});

test("rejects a signed manifest that declares wrong roles or architecture", () => {
  const f = fixture();
  try {
    const manifestPath = path.join(f.media, "manifest.json");
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    manifest.payloads[1].architecture = "linux/x64";
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    assert.throws(() => verifyRelease(f.media, f.publicPath, f.fingerprint, { platform: "linux" }), /wrong file, role, architecture/);
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test("payload verification streams package bytes instead of reading whole files into memory", () => {
  const f = fixture();
  const read = fs.readFileSync;
  try {
    fs.readFileSync = function (file, ...args) {
      if (/\.(pkg|tar\.gz)$/.test(String(file))) throw Error("whole-payload read forbidden");
      return read.call(this, file, ...args);
    };
    assert.equal(verifyRelease(f.media, f.publicPath, f.fingerprint, { platform: "linux" }).integrity,
      "verified");
  } finally {
    fs.readFileSync = read;
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test("oversized manifests and malformed signature lengths are refused before parsing", () => {
  for (const [name, bytes] of [["manifest.json", Buffer.alloc(65537)], ["manifest.sig", Buffer.alloc(65)]]) {
    const f = fixture();
    try {
      fs.writeFileSync(path.join(f.media, name), bytes);
      assert.throws(() => verifyRelease(f.media, f.publicPath, f.fingerprint, { platform: "linux" }),
        /size outside verification bounds/);
    } finally {
      fs.rmSync(f.root, { recursive: true, force: true });
    }
  }
});

test("skipping Apple checks never reports Apple or release acceptance", () => {
  const f = fixture();
  try {
    const result = verifyRelease(f.media, f.publicPath, f.fingerprint,
      { platform: "darwin", skipAppleChecks: true });
    assert.equal(result.macOSAppleChecks, "not-performed");
    assert.equal(result.status, "NOT_RELEASE_READY");
    assert.throws(() => verifyRelease(f.media, f.publicPath, f.fingerprint, { platform: "darwin" }),
      /require macOS|external approved Apple signing policy/);
  } finally {
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});