import fs from "node:fs";
import path from "node:path";
import { createHash, sign, verify, createPublicKey } from "node:crypto";

export const PROFILE = "gp.pcm.native-checklist.nc2-posix.v1";
export const canonical = v => {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`;
};
export const sha = bytes => createHash("sha256").update(bytes).digest("hex");
export const hash = value => sha(canonical(value));
export function exact(v, keys) {
  if (!v || typeof v !== "object" || Array.isArray(v) ||
      Object.keys(v).sort().join() !== [...keys].sort().join()) throw Error("contract_invalid");
}
export function digest(v) {
  if (typeof v !== "string" || !/^[a-f0-9]{64}$/.test(v)) throw Error("digest_invalid");
  return v;
}
export function jobId(v) {
  if (typeof v !== "string" || !/^[a-f0-9]{32}$/.test(v)) throw Error("job_id_invalid");
  return v;
}
export function privateDirectory(root) {
  if (!path.isAbsolute(root) || fs.realpathSync(root) !== root) throw Error("absolute_unlinked_root_required");
  const s = fs.lstatSync(root);
  if (!s.isDirectory() || s.uid !== process.getuid() || (s.mode & 0o077)) throw Error("private_directory_required");
}
export function readPrivate(file, max = 1_048_576) {
  if (!path.isAbsolute(file) || fs.realpathSync(file) !== file) throw Error("unlinked_file_required");
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const s = fs.fstatSync(fd);
    if (!s.isFile() || s.uid !== process.getuid() || (s.mode & 0o077) || s.size > max)
      throw Error("private_file_required");
    return fs.readFileSync(fd);
  } finally { fs.closeSync(fd); }
}
export function seal(body, key) {
  if (key.type !== "private" || key.asymmetricKeyType !== "ed25519") throw Error("ed25519_private_key_required");
  return { body, signature: sign(null, Buffer.from(hash(body), "hex"), key).toString("base64") };
}
export function authenticate(envelope, key) {
  exact(envelope, ["body", "signature"]);
  if (key.type !== "public" || key.asymmetricKeyType !== "ed25519" ||
      typeof envelope.signature !== "string" || !/^[A-Za-z0-9+/]{86}==$/.test(envelope.signature) ||
      !verify(null, Buffer.from(hash(envelope.body), "hex"), key, Buffer.from(envelope.signature, "base64")))
    throw Error("signature_not_verified");
  return envelope.body;
}
export const publicKey = key => createPublicKey(key);
export function decodeNative(hex, expected) {
  if (!Number.isInteger(expected) || expected < 1 || expected > 4096 ||
      typeof hex !== "string" || !/^(?:[0-9a-f]{2}){8,4700}$/.test(hex)) throw Error("artifact_invalid");
  const b = Buffer.from(hex, "hex");
  if (b.subarray(0, 4).toString("hex") !== "4e433200" || b.readUInt32LE(4) !== expected)
    throw Error("nc2_header_invalid");
  const out = Buffer.alloc(expected);
  let i = 8, n = 0;
  while (n < expected) {
    if (i >= b.length) throw Error("nc2_truncated");
    const flags = b[i++];
    for (let bit = 0; bit < 8 && n < expected; bit++) {
      if (!(flags & (1 << bit))) {
        if (i >= b.length) throw Error("nc2_truncated");
        out[n++] = b[i++];
      } else {
        if (i + 3 > b.length) throw Error("nc2_truncated");
        const offset = b.readUInt16LE(i) + 1, len = b[i + 2] + 3;
        i += 3;
        if (offset > n || offset > 32768 || n + len > expected) throw Error("nc2_reference_invalid");
        for (let k = 0; k < len; k++) { out[n] = out[n - offset]; n++; }
      }
    }
  }
  if (i !== b.length) throw Error("nc2_trailing_bytes");
  return out;
}
