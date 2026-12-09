/** Independent re-decode/check, not independent signing authority. No providers. */
import { decodeNC2 } from "@guardian-posse/nucleus-sdk/nc2";
import {
  approvalSchema, bytesHash, hash, jobSchema, receiptSchema,
  type RoundTripJob, type VerifiedApproval,
} from "./pcmRoundTripContract.js";

export function verifyRoundTrip(
  expectedJob: RoundTripJob, expectedApproval: VerifiedApproval,
  expectedAdmissionDigest: string, value: unknown,
) {
  const job = jobSchema.parse(expectedJob), approval = approvalSchema.parse(expectedApproval);
  const receipt = receiptSchema.parse(value);
  if (approval.jobDigest !== hash(job) || receipt.jobId !== job.id ||
      receipt.jobDigest !== hash(job) || receipt.approvalDigest !== hash(approval) ||
      receipt.admissionDigest !== expectedAdmissionDigest) throw Error("receipt_binding_mismatch");
  const encoded = Buffer.from(receipt.encodedBase64, "base64");
  if (encoded.toString("base64") !== receipt.encodedBase64 ||
      encoded.length !== receipt.encodedBytes || bytesHash(encoded) !== receipt.encodedDigest)
    throw Error("encoded_artifact_mismatch");
  const restored = decodeNC2(encoded, receipt.strategy, job.inputBytes);
  if (bytesHash(restored) !== job.inputDigest || receipt.restoredDigest !== job.inputDigest)
    throw Error("restored_input_mismatch");
  return { status: "HOST_COMPONENT_VERIFIED" as const, receiptDigest: hash(receipt),
    independentReceiptAuthentication: false, productionReady: false };
}
