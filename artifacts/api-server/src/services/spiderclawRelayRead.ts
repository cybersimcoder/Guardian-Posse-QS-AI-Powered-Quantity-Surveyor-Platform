import { createHash } from "node:crypto";
import { readGpService } from "./gpRelayReadClient.js";

/** Fixed, non-mutating legacy contract already accepted by the deployed GP
 * receiver. No source bytes, CUI, project data or caller-supplied URL are sent. */
export async function readSpiderClawRelayManifest() {
  const result = await readGpService("manifest");
  if (!result.ok) throw new Error(`Signed relay manifest read failed: ${result.body.error} (HTTP ${result.status}).`);
  return {
    operation: "manifest-read" as const,
    endpoint: "https://gpcybersecurity.com/api/relay/manifest",
    receivedAt: new Date().toISOString(),
    responseDigest: createHash("sha256").update(JSON.stringify(result.body)).digest("hex"),
    digestBasis: "json-stringify-parsed-response-v1" as const,
    authentication: "legacy-request-hmac-and-https" as const,
    receiverCustody: "not-established" as const,
    sourceTransferred: false as const,
  };
}
