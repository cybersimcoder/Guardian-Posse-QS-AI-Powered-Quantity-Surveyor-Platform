#!/usr/bin/env node
// Read-only Mac Keychain diagnostic. Never prints private material, identifiers,
// fingerprints, paths, or the output of /usr/bin/security.
import { execFileSync } from "node:child_process";
import { createHash, createPrivateKey, createPublicKey } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const service = "com.guardian-posse.nucleus-sdk";

function parseStoredKey(value) {
  let pem = value;
  if (!pem.includes(["-----BEGIN ", "PRIVATE KEY-----"].join(""))) {
    const hex = pem.trim().replace(/^0x/i, "");
    if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) throw new Error("invalid encoding");
    pem = Buffer.from(hex, "hex").toString("utf8");
  }
  const key = createPrivateKey(pem);
  if (key.asymmetricKeyType !== "ed25519") throw new Error("wrong key type");
  return createPublicKey(key).export({ type: "spki", format: "der" });
}

export function checkIdentities(root, lookup) {
  return ["encoder", "decoder"].map((role) => {
    try {
      const dir = join(root, role);
      const state = JSON.parse(readFileSync(join(dir, "credential-state.json"), "utf8"));
      const request = JSON.parse(readFileSync(join(dir, "enrollment-request.json"), "utf8"));
      const publicPem = readFileSync(join(dir, "public-key.pem"), "utf8");
      if (request.mode !== role || !state.credentialId || state.credentialId !== request.credentialId
        || state.nodeId !== request.nodeId || request.publicKeyPem !== publicPem) throw new Error("binding mismatch");
      const expected = createPublicKey(publicPem).export({ type: "spki", format: "der" });
      if (createHash("sha256").update(expected).digest("hex") !== request.fingerprint) throw new Error("fingerprint mismatch");
      const actual = parseStoredKey(lookup(state.credentialId));
      if (!actual.equals(expected)) throw new Error("private/public mismatch");
      return { role, result: "MATCH" };
    } catch {
      // Deliberately suppress Keychain and parsing errors; they may carry
      // private values or identifiers from the local host.
      return { role, result: "UNVERIFIED" };
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.platform !== "darwin") {
    console.error("Run this read-only diagnostic on the physical Mac.");
    process.exitCode = 2;
  } else {
    const root = resolve(process.env.NUCLEUS_CREDENTIALS_DIR || join(repo, ".nucleus/credentials"));
    const results = checkIdentities(root, (id) => execFileSync("/usr/bin/security", [
      "find-generic-password", "-s", service, "-a", id, "-w",
    ], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
    for (const { role, result } of results) console.log(`${role}: ${result}`);
    if (results.some(({ result }) => result !== "MATCH")) process.exitCode = 1;
  }
}