import * as crypto from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { spawnSync } from "node:child_process";

/** The fixed namespace prevents unrelated applications from finding Nucleus keys. */
export const NUCLEUS_KEY_SERVICE = "com.guardian-posse.nucleus-sdk";

export type PrivateKeyStorageKind = "auto" | "keychain" | "dpapi" | "secret-service" | "tpm2" | "file";
export type ResolvedPrivateKeyStorageKind = Exclude<PrivateKeyStorageKind, "auto">;

export interface ProcessResult {
  status: number | null;
  stdout?: string | Buffer;
  stderr?: string | Buffer;
  error?: Error;
}

/** Injectable so platform command construction can be tested without a host key store. */
export type ProcessRunner = (command: string, args: readonly string[], input?: string) => ProcessResult;

export interface PrivateKeyStorageOptions {
  credentialId: string;
  storage?: PrivateKeyStorageKind;
  /**
   * Required for DPAPI and file storage.  It is never used as an implicit
   * fallback: auto only writes here when allowFileFallback is explicitly true.
   */
  fallbackPath?: string;
  allowFileFallback?: boolean;
  platform?: NodeJS.Platform;
  run?: ProcessRunner;
}

export interface PrivateKeyStorage {
  readonly kind: ResolvedPrivateKeyStorageKind;
  readonly service: string;
  readonly account: string;
  save(privateKeyPem: string): void;
  load(): string;
  remove(): void;
}

function defaultRun(command: string, args: readonly string[], input?: string): ProcessResult {
  const result = spawnSync(command, [...args], { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, error: result.error };
}

function succeeded(result: ProcessResult): boolean {
  return result.status === 0 && !result.error;
}

function commandError(operation: string): never {
  // Do not include command output: a platform tool can echo its stdin.
  throw new Error(`Nucleus private-key storage ${operation} failed`);
}

/** Parses and verifies both the algorithm and private component before use. */
export function validateEd25519PrivateKey(value: string): string {
  let key: crypto.KeyObject;
  try {
    key = crypto.createPrivateKey(value);
  } catch {
    throw new Error("Invalid Ed25519 private key");
  }
  if (key.asymmetricKeyType !== "ed25519") throw new Error("Invalid Ed25519 private key");
  return value;
}

function requirePath(options: PrivateKeyStorageOptions, kind: string): string {
  if (!options.fallbackPath) throw new Error(`Nucleus ${kind} private-key storage requires fallbackPath`);
  return options.fallbackPath;
}

function hardenFile(path: string, platform: NodeJS.Platform, run: ProcessRunner): void {
  if (platform !== "win32") {
    chmodSync(path, 0o600);
    return;
  }
  // Use the SID owned file ACL form.  It avoids localized account names and
  // removes inherited access before granting the current owner full control.
  const acl = run("icacls", [path, "/inheritance:r", "/grant:r", "*S-1-3-4:F"], undefined);
  if (!succeeded(acl)) commandError("ACL hardening");
}

function writeOwnerOnlyFile(path: string, value: string, platform: NodeJS.Platform, run: ProcessRunner): void {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const tmp = `${path}.${process.pid}.${crypto.randomUUID()}.tmp`;
  try {
    writeFileSync(tmp, value, { encoding: "utf8", mode: 0o600, flag: "wx" });
    hardenFile(tmp, platform, run);
    renameSync(tmp, path);
    hardenFile(path, platform, run);
  } finally {
    if (existsSync(tmp)) rmSync(tmp, { force: true });
  }
}

function fileStore(path: string, platform: NodeJS.Platform, run: ProcessRunner, kind: ResolvedPrivateKeyStorageKind = "file"): PrivateKeyStorage {
  return {
    kind, service: NUCLEUS_KEY_SERVICE, account: "",
    save(value) { writeOwnerOnlyFile(path, validateEd25519PrivateKey(value), platform, run); },
    load() {
      if (!existsSync(path)) throw new Error("Nucleus private key is not available");
      if (platform !== "win32" && (statSync(path).mode & 0o077) !== 0) {
        throw new Error("Refusing insecure Nucleus private-key file");
      }
      return validateEd25519PrivateKey(readFileSync(path, "utf8"));
    },
    remove() { if (existsSync(path)) rmSync(path, { force: true }); },
  };
}

function keychainStore(account: string, run: ProcessRunner): PrivateKeyStorage {
  return {
    kind: "keychain", service: NUCLEUS_KEY_SERVICE, account,
    save(value) {
      const result = run("/usr/bin/security", ["add-generic-password", "-U", "-s", NUCLEUS_KEY_SERVICE, "-a", account, "-w", validateEd25519PrivateKey(value)]);
      if (!succeeded(result)) commandError("Keychain write");
    },
    load() {
      const result = run("/usr/bin/security", ["find-generic-password", "-s", NUCLEUS_KEY_SERVICE, "-a", account, "-w"]);
      if (!succeeded(result)) commandError("Keychain read");
      const returned = String(result.stdout ?? "");
      try {
        return validateEd25519PrivateKey(returned);
      } catch {
        // macOS 26 can print a multiline Keychain password as hex, rather
        // than the original PEM. Decode only strict, complete hex; the PEM
        // parser still rejects truncated or unrelated Keychain data.
        const hex = returned.trim().replace(/^0x/i, "");
        if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
          throw new Error("Invalid Ed25519 private key from Keychain");
        }
        return validateEd25519PrivateKey(Buffer.from(hex, "hex").toString("utf8"));
      }
    },
    remove() { const r = run("/usr/bin/security", ["delete-generic-password", "-s", NUCLEUS_KEY_SERVICE, "-a", account]); if (!succeeded(r)) commandError("Keychain delete"); },
  };
}

function secretServiceStore(account: string, run: ProcessRunner): PrivateKeyStorage {
  const attributes = ["service", NUCLEUS_KEY_SERVICE, "account", account] as const;
  return {
    kind: "secret-service", service: NUCLEUS_KEY_SERVICE, account,
    save(value) {
      const r = run("secret-tool", ["store", "--label=Nucleus SDK Ed25519 key", ...attributes], validateEd25519PrivateKey(value));
      if (!succeeded(r)) commandError("Secret Service write");
    },
    load() {
      const r = run("secret-tool", ["lookup", ...attributes]);
      if (!succeeded(r)) commandError("Secret Service read");
      return validateEd25519PrivateKey(String(r.stdout ?? ""));
    },
    remove() { const r = run("secret-tool", ["clear", ...attributes]); if (!succeeded(r)) commandError("Secret Service delete"); },
  };
}

function tpm2Store(path: string, account: string, platform: NodeJS.Platform, run: ProcessRunner): PrivateKeyStorage {
  const args = ["--name", account];
  return {
    kind: "tpm2", service: NUCLEUS_KEY_SERVICE, account,
    save(value) {
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
      const r = run("systemd-creds", ["encrypt", "--with-key=tpm2", ...args, "-", path], validateEd25519PrivateKey(value));
      if (!succeeded(r)) commandError("TPM2 credential write");
      hardenFile(path, platform, run);
    },
    load() {
      if (!existsSync(path)) throw new Error("Nucleus private key is not available");
      const r = run("systemd-creds", ["decrypt", ...args, path, "-"]);
      if (!succeeded(r)) commandError("TPM2 credential read");
      return validateEd25519PrivateKey(String(r.stdout ?? ""));
    },
    remove() { if (existsSync(path)) rmSync(path, { force: true }); },
  };
}

function dpapiStore(path: string, account: string, platform: NodeJS.Platform, run: ProcessRunner): PrivateKeyStorage {
  const protect = "$r=[Console]::In.ReadToEnd()|ConvertFrom-Json;$b=[Convert]::FromBase64String($r.data);$e=[Security.Cryptography.ProtectedData]::Protect($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser);[IO.File]::WriteAllText($r.path,[Convert]::ToBase64String($e))";
  const unprotect = "$r=[Console]::In.ReadToEnd()|ConvertFrom-Json;$e=[Convert]::FromBase64String([IO.File]::ReadAllText($r.path));[Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect($e,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))";
  const args = (script: string) => ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", script];
  return {
    kind: "dpapi", service: NUCLEUS_KEY_SERVICE, account,
    save(value) {
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
      const data = Buffer.from(validateEd25519PrivateKey(value), "utf8").toString("base64");
      const r = run("powershell.exe", args(protect), JSON.stringify({ path, data }));
      if (!succeeded(r)) commandError("DPAPI write");
      hardenFile(path, platform, run);
    },
    load() {
      if (!existsSync(path)) throw new Error("Nucleus private key is not available");
      const r = run("powershell.exe", args(unprotect), JSON.stringify({ path }));
      if (!succeeded(r)) commandError("DPAPI read");
      return validateEd25519PrivateKey(String(r.stdout ?? ""));
    },
    remove() { if (existsSync(path)) rmSync(path, { force: true }); },
  };
}

/** Selects a native store. File storage is available only through explicit configuration. */
export function createPrivateKeyStorage(options: PrivateKeyStorageOptions): PrivateKeyStorage {
  if (!options.credentialId) throw new Error("Nucleus private-key storage requires credentialId");
  const platform = options.platform ?? process.platform;
  const run = options.run ?? defaultRun;
  const requested = options.storage ?? "auto";
  const fallback = () => {
    if (!options.allowFileFallback) throw new Error("No native private-key store is available; configure allowFileFallback and fallbackPath to use a file");
    return fileStore(requirePath(options, "file"), platform, run);
  };
  if (requested === "file") return fileStore(requirePath(options, "file"), platform, run);
  if (requested === "keychain") return keychainStore(options.credentialId, run);
  if (requested === "dpapi") return dpapiStore(requirePath(options, "DPAPI"), options.credentialId, platform, run);
  if (requested === "secret-service") return secretServiceStore(options.credentialId, run);
  if (requested === "tpm2") return tpm2Store(requirePath(options, "TPM2"), options.credentialId, platform, run);
  if (platform === "darwin") return keychainStore(options.credentialId, run);
  if (platform === "win32") return dpapiStore(requirePath(options, "DPAPI"), options.credentialId, platform, run);
  if (platform === "linux") {
    if (succeeded(run("secret-tool", ["--version"]))) return secretServiceStore(options.credentialId, run);
    const tpm = run("systemd-creds", ["has-tpm2"]);
    if (succeeded(tpm) && String(tpm.stdout ?? "").trim().toLowerCase() === "yes") {
      return tpm2Store(requirePath(options, "TPM2"), options.credentialId, platform, run);
    }
    return fallback();
  }
  return fallback();
}