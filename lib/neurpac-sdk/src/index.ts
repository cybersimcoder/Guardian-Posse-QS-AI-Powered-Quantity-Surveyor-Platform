/**
 * @guardian-posse/neurpac-sdk
 *
 * VPS field SDK — encoder / decoder nodes with Nucleus heartbeat.
 *
 * Quick start:
 *   import { createSession, encodeBuffer, decodePayload } from "@guardian-posse/neurpac-sdk";
 *
 *   const session = createSession();
 *   const result  = encodeBuffer(session, Buffer.from("sensor telemetry data"));
 *   // result.payload → forward to decoder VPS
 *   // result.crtaChainHead → send to Nucleus
 */

export {
  createSession,
  encodeBuffer,
  decodePayload,
  encodeBlock,
  randomKeyHex,
  hmacHex,
  sha256hex,
  CODEBOOK_SIZE,
  BLOCK_BYTES,
  CODEBOOK_ID,
  type CodecSession,
  type CodecBlock,
  type CodebookEntry,
  type EncodeResult,
  type DecodeResult,
  type EncodedPayload,
} from "./codec.js";

export {
  NucleusClient,
  type NucleusClientConfig,
  type HeartbeatPayload,
  type ReceiptPayload,
} from "./nucleusClient.js";

export {
  createFieldServer,
  type FieldServerConfig,
} from "./server.js";
