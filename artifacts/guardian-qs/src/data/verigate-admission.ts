/** Preparation criteria only; no execution, signing, ledger mutation or acceptance. */
import type { NativeBridgeJob } from "@/hooks/use-native-bridge-results";

export const VERIGATE_ADMISSION_STAGES = [
  { id: "source", title: "Exact source and delivery", gate: "required",
    evidence: "Reviewed source revision, exact delivered-byte hashes, independent publisher signature and target release acceptance. Source checks alone are insufficient." },
  { id: "identity", title: "Current scoped identity", gate: "required",
    evidence: "Current owner/project/workspace/node binding, independently pinned node trust and bounded policy. No local/Clerk email joins." },
  { id: "execution", title: "Retained execution chain", gate: "required",
    evidence: "Valid accepted/terminal pair, exact ticket/input/binary/config bindings, signed completed result and verified process termination. Missing terminal evidence is a gap." },
  { id: "freshness", title: "Current policy and freshness review", gate: "required",
    evidence: "Current authority and revocation check; independently reviewed clock/freshness basis. A recent API fetch does not make an old receipt a new execution." },
  { id: "receiver", title: "Receiver-bound acknowledgement", gate: "required",
    evidence: "Authenticated receiver retains exact receipt ID/digest and stable acknowledgement, bound to the intended owner/project and receiver. Sender relayed flags are not acceptance." },
  { id: "ledger", title: "PCM and VeriGate admission", gate: "required",
    evidence: "Separately reviewed admission adapter/policy, durable ordered receiver record, replay rejection, continuity and independent disposition. Displaying a panel inserts nothing." },
  { id: "mapping", title: "Compliance-intelligence mapping", gate: "required",
    evidence: "Canonical requirement identifier, versioned mapping basis, evidence provenance and explicit human review. Cryptographic validity never implies compliance." },
] as const;

export type NativeAdmissionStatus = "candidate_for_review" | "pending_revalidation" |
  "not_completed" | "signature_gap" | "termination_gap" | "receipt_binding_gap";
export function classifyNativeReceiptForAdmission(job: NativeBridgeJob, stale: boolean): {
  status: NativeAdmissionStatus; accepted: false; productionReady: false;
} {
  const status: NativeAdmissionStatus = stale ? "pending_revalidation" :
    job.phase !== "completed" ? "not_completed" :
      job.signatureVerified !== true ? "signature_gap" :
        job.processTerminationVerified !== true ? "termination_gap" :
          !/^[a-f0-9]{64}$/.test(job.receiptHash ?? "") ||
          !/^[a-f0-9]{64}$/.test(job.ticketHash ?? "") ||
          !/^[a-f0-9]{64}$/.test(job.inputSha256 ?? "") ||
          !/^[a-f0-9]{64}$/.test(job.encodedSha256 ?? "") ||
          job.action !== "nc2.roundtrip" ||
          !Number.isInteger(job.inputBytes) || (job.inputBytes ?? 0) < 1 || (job.inputBytes ?? 0) > 65536 ||
          !Number.isInteger(job.encodedBytes) || (job.encodedBytes ?? 0) < 8 ||
          (job.encodedBytes ?? 0) > 8 + (job.inputBytes ?? 0) + Math.floor((job.inputBytes ?? 0) / 8) + 2 ||
          !Number.isFinite(Date.parse(job.timestamp)) ? "receipt_binding_gap" : "candidate_for_review";
  return { status, accepted: false, productionReady: false };
}
