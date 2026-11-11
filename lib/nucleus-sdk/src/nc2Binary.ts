import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// Binary form of the existing NC2-LZ77-v2 token format. No GCQ/Full-book claim.
export const NC2_PROFILE = "nc2-lz77-v2-binary";
export const nc2RuntimeDigest = () => createHash("sha256").update(readFileSync(new URL(import.meta.url))).digest("hex");
export function encodeNC2(src: Buffer): { strategy: "packed" | "raw-passthrough"; bytes: Buffer } {
  const head = new Int32Array(65536).fill(-1), chain = new Int32Array(src.length).fill(-1);
  const out: number[] = [];
  const hash = (i: number) => (((src[i] * 2654435761) ^ (src[i+1] * 2246822519) ^ (src[i+2] * 3266489917)) >>> 0) & 65535;
  let i = 0;
  while (i < src.length) {
    let length = 0, offset = 0;
    if (i + 2 < src.length) {
      const h = hash(i); let pos = head[h], hops = 0;
      while (pos >= 0 && i-pos <= 32768 && hops++ < 32) {
        let n = 0;
        while (n < Math.min(255, src.length-i) && src[pos+n] === src[i+n]) n++;
        if (n > length) { length = n; offset = i-pos; }
        pos = chain[pos];
      }
      chain[i] = head[h]; head[h] = i;
    }
    if (length >= 3) {
      out.push(254, offset >> 8, offset & 255, length);
      for (let k=1; k<length && i+k+2<src.length; k++) {
        const h = hash(i+k); chain[i+k] = head[h]; head[h] = i+k;
      }
      i += length;
    } else {
      if (src[i] === 254) out.push(254, 0, 0); else out.push(src[i]);
      i++;
    }
  }
  return out.length >= src.length ? { strategy:"raw-passthrough", bytes:Buffer.from(src) }
    : { strategy:"packed", bytes:Buffer.from(out) };
}

export function decodeNC2(src: Buffer, strategy: string, expectedBytes: number): Buffer {
  if (!Number.isSafeInteger(expectedBytes) || expectedBytes < 1 || expectedBytes > 8388608) throw Error("OUTPUT_BOUND");
  if (strategy === "raw-passthrough") {
    if (src.length !== expectedBytes) throw Error("RAW_LENGTH");
    return Buffer.from(src);
  }
  if (strategy !== "packed") throw Error("STRATEGY");
  const out = Buffer.alloc(expectedBytes); let i=0, n=0;
  while (i < src.length) {
    if (n >= expectedBytes) throw Error("OUTPUT_BOUND");
    if (src[i] !== 254) { out[n++] = src[i++]; continue; }
    if (i+2 >= src.length) throw Error("TRUNCATED_TOKEN");
    const offset = (src[i+1] << 8) | src[i+2]; i += 3;
    if (offset === 0) { out[n++] = 254; continue; }
    if (i >= src.length || offset > n || offset > 32768) throw Error("INVALID_REFERENCE");
    const length = src[i++];
    if (length < 3 || n+length > expectedBytes) throw Error("OUTPUT_BOUND");
    for (let k=0; k<length; k++) { out[n] = out[n-offset]; n++; }
  }
  if (n !== expectedBytes) throw Error("RESTORED_LENGTH");
  return out;
}
