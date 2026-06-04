/**
 * Pure, dependency-free HMAC-SHA256 (RFC 2104) over the zero-dependency SHA-256
 * core in `sha256.ts`.
 *
 * Unlike the receipt `digest` (a NON-keyed SHA-256 — tamper-evidence only, and
 * forgeable by anyone), an HMAC is KEYED: without the shared secret you cannot
 * produce a tag that verifies. This is what makes Codeword Round-Trip
 * Attestation (see `crta.ts`) a real authentication of the codeword↔codebook
 * binding rather than a checksum.
 */
import { sha256bytes, bytesToHex } from "./sha256.js";

const BLOCK_SIZE = 64; // SHA-256 block size in bytes

/** Parse a lowercase/uppercase hex string into bytes (strict: rejects any non-hex char). */
export function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0) {
    throw new Error("hex string must have an even number of characters");
  }
  if (hex.length > 0 && !/^[0-9a-fA-F]+$/.test(hex)) {
    throw new Error("hex string contains non-hex characters");
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

/**
 * HMAC-SHA256 with a hex-encoded key over a UTF-8 message, returning a hex tag.
 *
 *   HMAC(K, m) = H((K' ⊕ opad) ‖ H((K' ⊕ ipad) ‖ m))
 *
 * where K' is the key padded/hashed to the block size.
 */
export function hmacSha256hex(keyHex: string, message: string): string {
  let key = hexToBytes(keyHex);
  if (key.length > BLOCK_SIZE) key = sha256bytes(key);

  const k = new Uint8Array(BLOCK_SIZE); // right-padded with zeros
  k.set(key);

  const ipad = new Uint8Array(BLOCK_SIZE);
  const opad = new Uint8Array(BLOCK_SIZE);
  for (let i = 0; i < BLOCK_SIZE; i++) {
    ipad[i] = k[i] ^ 0x36;
    opad[i] = k[i] ^ 0x5c;
  }

  const msgBytes = new TextEncoder().encode(message);
  const inner = sha256bytes(concat(ipad, msgBytes));
  const mac = sha256bytes(concat(opad, inner));
  return bytesToHex(mac);
}
