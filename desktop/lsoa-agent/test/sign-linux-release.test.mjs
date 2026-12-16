import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const scriptPath = path.resolve(here, "../scripts/sign-linux-release.sh");

function createTempReleaseDir({ includeX64 = true, includeArm64 = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lsoa-sign-linux-test-"));
  if (includeX64) {
    fs.writeFileSync(
      path.join(dir, "GuardianPosse-LSOA-0.1.0-linux-x64.tar.gz"),
      "synthetic-linux-x64-tarball\n",
    );
  }
  if (includeArm64) {
    fs.writeFileSync(
      path.join(dir, "GuardianPosse-LSOA-0.1.0-linux-arm64.tar.gz"),
      "synthetic-linux-arm64-tarball\n",
    );
  }
  return dir;
}

function createMockGpg(dir, expectedKeyId, expectedPassphrase) {
  const binPath = path.join(dir, "mock-gpg.sh");
  const logPath = path.join(dir, "mock-gpg.log");
  const script = `#!/usr/bin/env bash
set -euo pipefail
printf '%s\\n' "$*" >> "${logPath}"

hash_file() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  else
    echo "FAIL: neither sha256sum nor shasum is available" >&2
    exit 1
  fi
}

# Ensure passphrase is never passed directly on the command line.
for arg in "$@"; do
  if [[ "$arg" == "--passphrase" || "$arg" == "${expectedPassphrase}" ]]; then
    echo "FAIL: passphrase leaked in argv" >&2
    exit 99
  fi
done

case "$*" in
  *"--import"*)
    cat >/dev/null
    exit 0
    ;;
  *"--list-secret-keys"*)
    for arg in "$@"; do
      if [[ "$arg" == "${expectedKeyId}" ]]; then
        exit 0
      fi
    done
    exit 2
    ;;
  *"--detach-sign"*)
    out=""
    passfile=""
    target=""
    while [[ $# -gt 0 ]]; do
      case "$1" in
        --output) out="$2"; shift 2 ;;
        --passphrase-file) passfile="$2"; shift 2 ;;
        --local-user|--pinentry-mode) shift 2 ;;
        --*) shift ;;
        *) target="$1"; shift ;;
      esac
    done
    test -f "$passfile"
    test "$(cat "$passfile")" = "${expectedPassphrase}"
    digest="$(hash_file "$target")"
    printf -- '-----BEGIN PGP SIGNATURE-----\\nkey=%s\\ndigest=%s\\n-----END PGP SIGNATURE-----\\n' "${expectedKeyId}" "$digest" > "$out"
    exit 0
    ;;
  *"--verify"*)
    sig=""
    target=""
    for arg in "$@"; do
      case "$arg" in
        --*) ;;
        *)
          if [[ -z "$sig" ]]; then sig="$arg"; else target="$arg"; fi
          ;;
      esac
    done
    digest="$(hash_file "$target")"
    grep -Fq "digest=$digest" "$sig"
    exit 0
    ;;
  *)
    echo "Unexpected gpg invocation: $*" >&2
    exit 1
    ;;
esac
`;
  fs.writeFileSync(binPath, script, { mode: 0o755 });
  return { binPath, logPath };
}

function runSignScript(envOverrides) {
  return execFileSync("bash", [scriptPath], {
    encoding: "utf8",
    env: {
      PATH: process.env.PATH,
      TMPDIR: os.tmpdir(),
      ...envOverrides,
    },
  });
}

test("fails closed when either Linux architecture tarball is missing", () => {
  const dir = createTempReleaseDir({ includeX64: true, includeArm64: false });
  try {
    assert.throws(
      () => runSignScript({ RELEASE_DIR: dir, ALLOW_UNSIGNED: "true" }),
      /expected exactly one Linux arm64 tarball/,
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("fails closed on unsigned releases unless manual QA ALLOW_UNSIGNED=true on non-tag ref", () => {
  const dir = createTempReleaseDir();
  try {
    assert.throws(
      () => runSignScript({ RELEASE_DIR: dir }),
      /Refusing unsigned Linux release without complete GPG signing secrets/,
    );
    assert.throws(
      () =>
        runSignScript({
          RELEASE_DIR: dir,
          ALLOW_UNSIGNED: "true",
          GITHUB_REF: "refs/tags/lsoa-v0.1.0",
        }),
      /Refusing unsigned Linux release without complete GPG signing secrets/,
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("fails closed when GPG_PRIVATE_KEY_BASE64 is set without passphrase or key ID", () => {
  const dir = createTempReleaseDir();
  try {
    assert.throws(
      () =>
        runSignScript({
          RELEASE_DIR: dir,
          GPG_PRIVATE_KEY_BASE64: Buffer.from("fake-key").toString("base64"),
        }),
      /GPG_PASSPHRASE or GPG_KEY_ID is missing/,
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("allows manual QA unsigned checksum generation without creating .asc signatures", () => {
  const dir = createTempReleaseDir();
  try {
    const output = runSignScript({
      RELEASE_DIR: dir,
      ALLOW_UNSIGNED: "true",
      GITHUB_REF: "refs/heads/main",
    });
    assert.match(output, /LINUX_SIGNING_STATUS=unsigned/);
    const sumsPath = path.join(dir, "LINUX-SHA256SUMS.txt");
    assert.ok(fs.existsSync(sumsPath));
    const sums = fs.readFileSync(sumsPath, "utf8");
    assert.match(sums, /GuardianPosse-LSOA-0\.1\.0-linux-arm64\.tar\.gz/);
    assert.match(sums, /GuardianPosse-LSOA-0\.1\.0-linux-x64\.tar\.gz/);
    assert.equal(fs.existsSync(`${sumsPath}.asc`), false);
    assert.equal(
      fs.existsSync(path.join(dir, "GuardianPosse-LSOA-0.1.0-linux-x64.tar.gz.asc")),
      false,
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("signs both Linux tarballs and LINUX-SHA256SUMS.txt and verifies every detached signature", () => {
  const dir = createTempReleaseDir();
  const keyId = "ABCDEF0123456789";
  const passphrase = "test-only-passphrase-value";
  const { binPath, logPath } = createMockGpg(dir, keyId, passphrase);
  try {
    const output = runSignScript({
      RELEASE_DIR: dir,
      GITHUB_REF: "refs/tags/lsoa-v0.1.0",
      GPG_BIN: binPath,
      GPG_PRIVATE_KEY_BASE64: Buffer.from("synthetic-armored-key").toString("base64"),
      GPG_PASSPHRASE: passphrase,
      GPG_KEY_ID: keyId,
    });
    assert.match(output, /LINUX_SIGNING_STATUS=signed/);
    for (const file of [
      "LINUX-SHA256SUMS.txt",
      "LINUX-SHA256SUMS.txt.asc",
      "GuardianPosse-LSOA-0.1.0-linux-x64.tar.gz.asc",
      "GuardianPosse-LSOA-0.1.0-linux-arm64.tar.gz.asc",
    ]) {
      assert.ok(fs.existsSync(path.join(dir, file)), `missing expected output ${file}`);
    }
    const log = fs.readFileSync(logPath, "utf8");
    assert.match(log, /--import/);
    assert.match(log, /--list-secret-keys/);
    assert.match(log, /--passphrase-file/);
    assert.match(log, /--detach-sign/);
    assert.match(log, /--verify/);
    assert.doesNotMatch(log, new RegExp(passphrase));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("resolves default RELEASE_DIR relative to script location regardless of cwd", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "lsoa-sign-linux-default-"));
  try {
    const scriptsDir = path.join(root, "scripts");
    const releaseDir = path.join(root, "release");
    const nestedCwd = path.join(root, "nested");
    fs.mkdirSync(scriptsDir, { recursive: true });
    fs.mkdirSync(releaseDir, { recursive: true });
    fs.mkdirSync(nestedCwd, { recursive: true });
    const copiedScript = path.join(scriptsDir, "sign-linux-release.sh");
    fs.copyFileSync(scriptPath, copiedScript);
    fs.chmodSync(copiedScript, 0o755);
    fs.writeFileSync(
      path.join(releaseDir, "GuardianPosse-LSOA-0.1.0-linux-x64.tar.gz"),
      "default-dir-x64\n",
    );
    fs.writeFileSync(
      path.join(releaseDir, "GuardianPosse-LSOA-0.1.0-linux-arm64.tar.gz"),
      "default-dir-arm64\n",
    );
    for (const cwd of [root, nestedCwd]) {
      const output = execFileSync("bash", [copiedScript], {
        cwd,
        encoding: "utf8",
        env: {
          PATH: process.env.PATH,
          TMPDIR: os.tmpdir(),
          ALLOW_UNSIGNED: "true",
          GITHUB_REF: "refs/heads/main",
        },
      });
      assert.match(output, /LINUX_SIGNING_STATUS=unsigned/);
      assert.ok(fs.existsSync(path.join(releaseDir, "LINUX-SHA256SUMS.txt")));
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
