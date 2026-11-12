import { createPublicKey, verify } from "node:crypto";
import { RunOfficeGovernanceDemoResponse } from "@workspace/api-zod";
import { canonicalOfficeDemo, OFFICE_DEMO_DOMAIN, officeDemoHash } from "./officeGovernanceDemo.js";

export function verifiedOfficeExport(text: string) {
  const packet = RunOfficeGovernanceDemoResponse.parse(JSON.parse(text));
  if (packet.schema !== "gp.office-demo.run.v1" || packet.mode !== "sandbox-qualification" ||
      !/^[a-f0-9-]{36}$/.test(packet.runId) || packet.receipts.length !== 3) throw Error("invalid_demo_packet");
  const der = Buffer.from(packet.publicKeySpkiBase64, "base64");
  if (officeDemoHash(der) !== packet.keyFingerprint) throw Error("invalid_demo_key");
  const key = createPublicKey({ key: der, format: "der", type: "spki" });
  if (key.asymmetricKeyType !== "ed25519") throw Error("invalid_demo_algorithm");
  let predecessor = "0".repeat(64);
  for (const [index, receipt] of packet.receipts.entries()) {
    const p = JSON.parse(receipt.payloadJson);
    if (canonicalOfficeDemo(p) !== receipt.payloadJson ||
        !verify(null, Buffer.from(OFFICE_DEMO_DOMAIN + receipt.payloadJson), key, Buffer.from(receipt.signatureBase64, "base64")) ||
        officeDemoHash(receipt.payloadJson) !== receipt.receiptHash ||
        receipt.predecessorHash !== predecessor || p.predecessorHash !== predecessor ||
        p.runId !== packet.runId || p.runCreatedAt !== packet.createdAt ||
        p.sequence !== index + 1 || p.mode !== "sandbox-qualification" ||
        p.schema !== "gp.office-demo.receipt.v1" ||
        receipt.caseId !== ["allowed", "denied", "expired"][index] ||
        ["caseId", "decision", "reason", "resourceId", "bytesRead", "gateOpenCalls"].some(k => p[k] !== receipt[k as keyof typeof receipt]))
      throw Error("invalid_demo_receipt");
    predecessor = receipt.receiptHash;
  }
  // Validity under the embedded demo key is NOT enrollment or issuer trust.
  return packet;
}
