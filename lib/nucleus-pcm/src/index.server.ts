/**
 * Server-only barrel for @workspace/nucleus-pcm.
 *
 * Re-exports everything in the browser-safe barrel (./index.ts) PLUS
 * PCM-XXXIX (Local Cryptographic Safety Suite, GP-#59), which uses
 * node:crypto's Ed25519/AES-GCM APIs directly and must never be bundled into
 * a browser client. Import from "@workspace/nucleus-pcm/server" in
 * api-server/Node-only code paths only.
 */
export * from "./index.js";

export {
  deriveLocalKey,
  encryptLocal,
  decryptLocal,
  hashLocal,
  generateLocalSigningKeypair,
  signLocal,
  verifyLocal,
  sealLocal,
  openLocal,
} from "./localCryptographicSafetySuite.js";
export type {
  LocalKeyMaterial,
  LocalEncryptedPayload,
  LocalSigningKeypair,
  LocalSafetyEnvelope,
} from "./localCryptographicSafetySuite.js";
