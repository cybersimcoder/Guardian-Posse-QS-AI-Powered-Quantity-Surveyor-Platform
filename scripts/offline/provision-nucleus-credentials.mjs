#!/usr/bin/env node
// Provision separate, non-rotating Nucleus encoder/decoder identities.
// On macOS the SDK stores the private PEM in the login Keychain; only
// public enrollment material and owner-only state are written to disk.
import { createHash, createPrivateKey, createPublicKey } from "node:crypto";
import { execFileSync } from "node:child_process";
import { chmodSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const root = resolve(process.env.NUCLEUS_CREDENTIALS_DIR || join(repo, ".nucleus/credentials"));
const backend = process.platform === "darwin" ? "keychain" : "file";
mkdirSync(root, { recursive: true, mode: 0o700 });
if ((statSync(root).mode & 0o077) !== 0) {
  throw new Error(`Refusing shared Nucleus credential directory: ${root} (expected mode 0700)`);
}

function paths(role) {
  const dir = join(root, role);
  return {
    dir,
    key: join(dir, "private-key.blob"),
    state: join(dir, "credential-state.json"),
    enrollment: join(dir, "enrollment-request.json"),
    queueKey: join(dir, "offline-queue.key"),
    publicKey: join(dir, "public-key.pem"),
  };
}

function validate(role, p) {
  for (const file of [p.state, p.enrollment, p.queueKey, p.publicKey, ...(backend === "file" ? [p.key] : [])]) {
    if (!existsSync(file) || (statSync(file).mode & 0o077) !== 0) {
      throw new Error(`Missing or insecure ${role} credential file: ${file}; refusing automatic rotation`);
    }
  }
  const state = JSON.parse(readFileSync(p.state, "utf8"));
  const request = JSON.parse(readFileSync(p.enrollment, "utf8"));
  const publicKey = readFileSync(p.publicKey, "utf8");
  const fingerprint = createHash("sha256")
    .update(createPublicKey(publicKey).export({ type: "spki", format: "der" }))
    .digest("hex");
  if (request.mode !== role || state.nodeId !== request.nodeId
    || state.credentialId !== request.credentialId || !state.credentialId
    || request.fingerprint !== fingerprint || request.publicKeyPem !== publicKey) {
    throw new Error(`Invalid ${role} credential binding; refusing automatic rotation`);
  }
  // A matching enrollment request is not enough: the private key in native
  // storage must still be readable and derive the same public key. Never
  // recreate an existing identity after a failed lookup or a damaged bundle.
  try {
    let privatePem = backend === "keychain"
      ? execFileSync("/usr/bin/security", [
          "find-generic-password", "-s", "com.guardian-posse.nucleus-sdk",
          "-a", state.credentialId, "-w",
        ], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
      : readFileSync(p.key, "utf8");
    if (backend === "keychain" && !privatePem.includes(["-----BEGIN ", "PRIVATE KEY-----"].join(""))) {
      const hex = privatePem.trim().replace(/^0x/i, "");
      if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) throw new Error("Invalid Keychain encoding");
      privatePem = Buffer.from(hex, "hex").toString("utf8");
    }
    const recovered = createPublicKey(createPrivateKey(privatePem)).export({ type: "spki", format: "der" });
    if (!recovered.equals(createPublicKey(publicKey).export({ type: "spki", format: "der" }))) {
      throw new Error("Stored key does not match enrollment request");
    }
  } catch {
    throw new Error(`Unreadable or mismatched ${role} native credential; refusing automatic rotation`);
  }
  console.log(`${role}: credential ${state.credentialId} · public fingerprint ${fingerprint} · not automatically enrolled`);
}

for (const role of ["encoder", "decoder"]) {
  const p = paths(role);
  mkdirSync(p.dir, { recursive: true, mode: 0o700 });
  if ((statSync(p.dir).mode & 0o077) !== 0) throw new Error(`Refusing shared credential directory: ${p.dir}`);
  const lock = join(p.dir, ".provision.lock");
  const fd = openSync(lock, "wx", 0o600);
  try {
    const existing = [p.key, p.state, p.enrollment, p.queueKey, p.publicKey].some(existsSync);
    if (!existing) {
      // The SDK owns the key format, queue key, state file, and Keychain entry.
      execFileSync("pnpm", ["--filter", "@guardian-posse/nucleus-sdk", "run", "dev", "init-credential"], {
        cwd: repo,
        stdio: "inherit",
        env: {
          ...process.env,
          NUCLEUS_API_URL: "",
          NUCLEUS_MODE: role,
          NUCLEUS_NODE_ID: `hub-${role}`,
          NUCLEUS_NODE_LABEL: `Guardian Hub ${role}`,
          NUCLEUS_CREDENTIAL_BACKEND: backend,
          NUCLEUS_ALLOW_FILE_KEY_FALLBACK: "false",
          NUCLEUS_ED25519_PRIVATE_KEY_FILE: p.key,
          NUCLEUS_CREDENTIAL_STATE_FILE: p.state,
          NUCLEUS_ENROLLMENT_REQUEST_FILE: p.enrollment,
          NUCLEUS_OFFLINE_QUEUE_KEY_FILE: p.queueKey,
        },
      });
      const request = JSON.parse(readFileSync(p.enrollment, "utf8"));
      writeFileSync(p.publicKey, request.publicKeyPem, { flag: "wx", mode: 0o600 });
      console.log(`${role}: new identity created; enrollment still requires operator approval`);
    }
    validate(role, p);
  } finally {
    closeSync(fd);
    unlinkSync(lock);
  }
}

const notes = join(root, "README.md");
if (!existsSync(notes)) {
  writeFileSync(notes, [
    "# Guardian Hub Nucleus identities",
    "",
    "Encoder and decoder have distinct Ed25519 identities. `public-key.pem` is the",
    "public PEM; `enrollment-request.json` includes its fingerprint and credential ID.",
    "An authorized Hub operator must review and enroll each request separately.",
    "Creation is NOT enrollment or proof that heartbeats have been accepted.",
    "",
    process.platform === "darwin"
      ? "Private PKCS#8 PEM keys are stored in this user's macOS Keychain, NOT in `.env.offline` or this folder. The `private-key.blob` path is only a fallback placeholder and must not be populated."
      : "On non-macOS hosts, owner-only `private-key.blob` contains the private PEM; never share or commit it.",
    "State and queue keys are owner-only and must be backed up with the corresponding",
    "private keys. Never delete a partial bundle or regenerate a key to fix an",
    "enrollment failure: that would break identity and sequence continuity.",
    "Re-running provisioning verifies existing files and never rotates them.",
    "",
  ].join("\n"), { flag: "wx", mode: 0o600 });
}
console.log(`Nucleus enrollment notes: ${notes}`);