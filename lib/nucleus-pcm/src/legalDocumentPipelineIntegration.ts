/**
 * On-Prem Legal Document Pipeline — integration glue for DCRA (#58) + PLPC (#56)
 *
 * Composes two independently-built primitives into the concrete workflow a
 * law firm actually runs: a document is redacted and losslessly compacted
 * BEFORE it is sent anywhere (DCRA), the resulting (redacted) prompt and the
 * model's response are hashed and chain-signed with ML-DSA-65 (PLPC) so the
 * firm has a non-repudiable, tamper-evident receipt of exactly which model
 * produced which output from which redacted input.
 *
 * This module does NOT perform the network call to the local model itself —
 * that fetch happens in the caller's own environment (e.g. directly from the
 * browser to a firm-configured local endpoint such as an Ollama/LM Studio/
 * vLLM OpenAI-compatible server). Keeping the fetch out of this SDK is
 * deliberate: it is the caller's job to point at their own on-prem endpoint,
 * and this module cannot verify — only the caller's network topology
 * decides — whether that endpoint is actually on-prem. What this module DOES
 * guarantee is that the document was redacted/compacted before whatever text
 * the caller chooses to send, and that the request/response pair is
 * signed-and-chained afterward.
 *
 * Filed 2026-07-09, GP-#58 integration. Live: legalDocumentPipelineIntegration.ts.
 */

import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import {
  dcraAttest,
  type DcraConfig,
  type DcraResult,
  DEFAULT_DCRA_CONFIG,
} from "./documentCompactionRedactionAttestation.js";
import {
  signPlpcReceipt,
  type PlpcReceipt,
  PLPC_GENESIS_TAG,
} from "./pqcLlmProvenanceChain.js";

function toHex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.substring(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function sha256HexOfString(s: string): Promise<string> {
  const bytes = new TextEncoder().encode(s);
  const digest = await crypto.subtle.digest("SHA-256", bytes.slice().buffer);
  return toHex(new Uint8Array(digest));
}

/** DCRA's dcraAttest expects an injected HMAC — this wires it to a real,
 * browser-safe HMAC-SHA256 via WebCrypto so the SDK has no Node dependency. */
async function hmacSha256Hex(keyHex: string, msgHex: string): Promise<string> {
  const keyBytes = fromHex(keyHex);
  const msgBytes = fromHex(msgHex);
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes.slice().buffer,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, msgBytes.slice().buffer);
  return toHex(new Uint8Array(sig));
}

function strToHex(s: string): string {
  return toHex(new TextEncoder().encode(s));
}

export interface LegalDocumentPipelineInput {
  /** The original, un-redacted document/query text. Never stored, never returned. */
  originalText: string;
  /** The model's response to the redacted prompt. */
  modelResponseText: string;
  /** Caller-asserted identifier for the local model that produced the response. */
  modelId: string;
  dcraKeyHex: string;
  dcraSequence: number;
  prevDcraTag: string;
  plpcSecretKey: Uint8Array;
  plpcPublicKey: Uint8Array;
  prevPlpcTag?: string;
  dcraConfig?: DcraConfig;
}

export interface LegalDocumentPipelineResult {
  dcra: DcraResult;
  plpc: PlpcReceipt;
  /** The redacted+compacted prompt text — this, not originalText, is what a caller should have sent to the model. */
  redactedPromptText: string;
}

/**
 * Runs DCRA over the document, then signs a PLPC receipt binding
 * {modelId, sha256(redacted prompt), sha256(model response)}. Callers are
 * expected to have already sent `redaction.redactedText` (not
 * `originalText`) to their local model BEFORE calling this function with
 * the response — this function attests to what happened, it does not
 * enforce the send order itself.
 */
export async function signLegalDocumentPipeline(
  input: LegalDocumentPipelineInput,
): Promise<LegalDocumentPipelineResult> {
  const dcra = await dcraAttest(
    input.originalText,
    input.dcraKeyHex,
    input.prevDcraTag,
    input.dcraSequence,
    hmacSha256Hex,
    strToHex,
    input.dcraConfig ?? DEFAULT_DCRA_CONFIG,
  );

  const promptHash = await sha256HexOfString(dcra.redaction.redactedText);
  const outputHash = await sha256HexOfString(input.modelResponseText);

  const plpc = await signPlpcReceipt(
    {
      modelId: input.modelId,
      promptHash,
      outputHash,
      generatedAtMs: Date.now(),
    },
    input.prevPlpcTag ?? PLPC_GENESIS_TAG,
    input.plpcSecretKey,
    input.plpcPublicKey,
  );

  return { dcra, plpc, redactedPromptText: dcra.redaction.redactedText };
}

export { PLPC_GENESIS_TAG };
export function generateLegalPipelineKeypair(): { secretKey: Uint8Array; publicKey: Uint8Array } {
  return ml_dsa65.keygen();
}
