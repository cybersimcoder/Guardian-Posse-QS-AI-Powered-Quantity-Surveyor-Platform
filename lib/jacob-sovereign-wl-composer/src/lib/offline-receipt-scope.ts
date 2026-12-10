/** Links are discovery only; evidence and admission remain in the source app. */
export const OFFLINE_RECEIPT_DESTINATIONS = [
  { id: "governance", title: "Governance receipt directory", path: "/governance-chains",
    evidenceBoundary: "Source-backed destinations are not verified chain instances. Select an owned project for live evidence." },
  { id: "hub", title: "Installed Hub receipt readback", path: "/hub-governance",
    evidenceBoundary: "Native receipts require the installed Hub and its local account. Cloud and local ownership are not joined." },
  { id: "pcm", title: "PCM and Nucleus evidence", path: "/pcm4-stack",
    evidenceBoundary: "Compression, signed native results and PCM receiver admission are separate evidence. Availability is not acceptance." },
  { id: "verigate", title: "VeriGate receipt bridge", path: "/verigate-sovereign-bridge",
    evidenceBoundary: "A signature-verified execution result remains a candidate until the intended receiver retains a bound acknowledgement." },
  { id: "admission", title: "VeriGate admission preparation", path: "/verigate-admission",
    evidenceBoundary: "Read-only preparation: NOT_READY until delivery, identity, execution, freshness, receiver, ledger and mapping gates pass." },
] as const;

export const MODEL_HANDOFF_REQUIREMENTS = [
  "No model is supplied by this receipt-navigation update; receipt hashes and signatures use deterministic verification.",
  "Define the exact permitted task, prohibited actions and a versioned held-out task evaluation with pass/fail thresholds before delivery.",
  "Bind the exact base model digest and provenance. For fine-tuning, also bind the approved corpus, executed training run and complete adapter output; context customization is not weight training.",
  "Require independent post-training evaluation of task quality, evidence fabrication, wrong-project leakage, refusal and offline behavior; a pre-training check is insufficient.",
  "Retain signed target/run evidence and a separate human-reviewed evaluation bound to the imported runtime digest, with operator approval and a tested rollback.",
  "Keep an unknown, unevaluated or failing model UNQUALIFIED. Model output never grants authority or substitutes for receiver acceptance.",
] as const;
