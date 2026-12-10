import { verifyCodebookEvidence, type CodebookBundle, type CodebookTrust } from "@guardian-posse/nucleus-sdk/codebook-path";

/** Actual Full-codec receiver evidence, separate from synthetic CRTA and NC2 v1. */
export function verifyCodebookPath(bundle: CodebookBundle, trust: CodebookTrust, now = Date.now()) {
  const result = verifyCodebookEvidence(bundle, trust, now);
  return {
    ...result,
    verifier: "VeriGate-Codebook-Path-v2",
    checks: [
      { checkId: "codebook.artifact-and-authority", passed: result.codebookVerified,
        detail: "Pinned artifact signature, exact entries/provenance digest and current workload authority." },
      { checkId: "codebook.receiver-restoration", passed: result.dataRestoredExactly,
        detail: "Signed receiver evidence of Full v2 decode, restored SHA-256 and byte count; not raw-data re-verification here." },
      { checkId: "codebook.receiver-receipt", passed: result.receiverReceiptVerified,
        detail: "Independent receiver signature and source terminal bound to the exact transfer." },
    ],
  };
}
