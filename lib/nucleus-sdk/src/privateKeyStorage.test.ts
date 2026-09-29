import assert from "node:assert/strict";
import * as crypto from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { createPrivateKeyStorage, NUCLEUS_KEY_SERVICE, type ProcessRunner } from "./privateKeyStorage.js";

const pem = crypto.generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString();

describe("native private-key storage", () => {
  it("uses security with argument arrays and never puts a key in its command", () => {
    const calls: Array<{ command: string; args: readonly string[]; input?: string }> = [];
    const run: ProcessRunner = (command, args, input) => { calls.push({ command, args, input }); return { status: 0, stdout: pem }; };
    const store = createPrivateKeyStorage({ credentialId: "credential-1", platform: "darwin", run });
    store.save(pem); assert.equal(store.load(), pem);
    assert.equal(store.service, NUCLEUS_KEY_SERVICE);
    assert.deepEqual(calls[0].args.slice(0, 5), ["add-generic-password", "-U", "-s", NUCLEUS_KEY_SERVICE, "-a"]);
    assert.ok(calls.every(({ command }) => command === "/usr/bin/security"));
  });

  it("loads macOS hex-encoded PEM without changing the existing Keychain item", () => {
    const calls: string[][] = [];
    const run: ProcessRunner = (_command, args) => {
      calls.push([...args]);
      return { status: 0, stdout: Buffer.from(pem, "utf8").toString("hex").toUpperCase() + "\n" };
    };
    const store = createPrivateKeyStorage({ credentialId: "existing-credential", platform: "darwin", run });
    assert.equal(store.load(), pem);
    assert.deepEqual(calls.map(args => args[0]), ["find-generic-password"]);
    const prefixed: ProcessRunner = () => ({ status: 0, stdout: `0x${Buffer.from(pem).toString("hex")}\n` });
    assert.equal(createPrivateKeyStorage({ credentialId: "existing-credential", platform: "darwin", run: prefixed }).load(), pem);
  });

  it("fails closed on truncated or unrelated Keychain hex", () => {
    for (const returned of [Buffer.from(pem).toString("hex").slice(0, -4), "0xabc", "0xzz", ""]) {
      const run: ProcessRunner = () => ({ status: 0, stdout: returned });
      const store = createPrivateKeyStorage({ credentialId: "existing-credential", platform: "darwin", run });
      assert.throws(() => store.load(), /Invalid Ed25519 private key/);
    }
  });

  it("uses Secret Service when available and requires an explicit file fallback", () => {
    const calls: string[][] = [];
    const run: ProcessRunner = (_command, args) => { calls.push([...args]); return { status: args[0] === "--version" ? 0 : 0, stdout: pem }; };
    const store = createPrivateKeyStorage({ credentialId: "id", platform: "linux", run });
    assert.equal(store.kind, "secret-service"); store.load();
    assert.deepEqual(calls[1], ["lookup", "service", NUCLEUS_KEY_SERVICE, "account", "id"]);
    assert.throws(() => createPrivateKeyStorage({ credentialId: "id", platform: "linux", run: () => ({ status: 1 }) }), /allowFileFallback/);
  });

  it("uses a TPM2-bound systemd credential when Secret Service is unavailable", () => {
    const calls: Array<{ command: string; args: readonly string[]; input?: string }> = [];
    const run: ProcessRunner = (command, args, input) => {
      calls.push({ command, args, input });
      if (command === "secret-tool") return { status: 1 };
      if (args[0] === "has-tpm2") return { status: 0, stdout: "yes\n" };
      if (args[0] === "decrypt") return { status: 0, stdout: pem };
      if (args[0] === "encrypt") writeFileSync(path, "tpm2-sealed-test-blob");
      return { status: 0 };
    };
    const dir = mkdtempSync(join(tmpdir(), "nucleus-tpm-store-"));
    const path = join(dir, "credential.cred");
    try {
      const store = createPrivateKeyStorage({ credentialId: "id", platform: "linux", fallbackPath: path, run });
      assert.equal(store.kind, "tpm2");
      store.save(pem);
      assert.equal(calls[2].command, "systemd-creds");
      assert.deepEqual(calls[2].args.slice(0, 3), ["encrypt", "--with-key=tpm2", "--name"]);
      assert.doesNotMatch(calls[2].args.join(" "), /BEGIN PRIVATE KEY/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  it("bridges Windows DPAPI through PowerShell arguments and hardens its blob ACL", () => {
    const calls: Array<{ command: string; args: readonly string[]; input?: string }> = [];
    const run: ProcessRunner = (command, args, input) => {
      calls.push({ command, args, input });
      return { status: 0, stdout: command === "powershell.exe" ? "" : undefined };
    };
    const store = createPrivateKeyStorage({ credentialId: "id", storage: "dpapi", fallbackPath: "C:\\keys\\nucleus.blob", platform: "win32", run });
    store.save(pem);
    assert.equal(calls[0].command, "powershell.exe");
    assert.deepEqual(calls[0].args.slice(0, 4), ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command"]);
    assert.doesNotMatch(calls[0].args.join(" "), /BEGIN PRIVATE KEY/);
    assert.match(calls[0].input ?? "", /"data"/);
    assert.deepEqual(calls[1].args, ["C:\\keys\\nucleus.blob", "/inheritance:r", "/grant:r", "*S-1-3-4:F"]);
  });

  it("uses a hardened file only when explicitly selected and validates loaded keys", () => {
    const dir = mkdtempSync(join(tmpdir(), "nucleus-key-store-")); const path = join(dir, "key");
    try {
      const store = createPrivateKeyStorage({ credentialId: "id", storage: "file", fallbackPath: path, platform: "linux" });
      store.save(pem); assert.equal(store.load(), pem);
      assert.throws(() => store.save("not a private key"), /Invalid Ed25519/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});