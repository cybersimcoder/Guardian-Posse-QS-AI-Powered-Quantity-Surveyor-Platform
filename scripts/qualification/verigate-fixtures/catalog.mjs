const rows = [
  ["Strict version/profile validation", "Unsupported or incomplete profile rejects before acceptance", "VERSIONED_INTEGRATION_VALIDATOR_MISSING"],
  ["Approved deterministic codebook", "Independently approved golden artifact reproduces", "APPROVED_GOLDEN_ARTIFACT_MISSING"],
  ["Approval authorization", "Unknown/revoked/cross-corpus approval rejects", "LOCAL_APPROVAL_REGISTRY_MISSING"],
  ["Pinned artifact substitution", "Changed/rehashed unauthorized codebook rejects", "APPROVED_ARTIFACT_BINDING_MISSING"],
  ["Approved lossless round trip", "Exact bytes restore under the pinned approved artifact", "APPROVED_ARTIFACT_PROFILE_MISSING"],
  ["Legacy separation", "Retained-original/centroid-only evidence cannot satisfy new profile", "VERSIONED_INTEGRATION_VALIDATOR_MISSING"],
  ["Full byte accounting", "Real codec/envelope overhead and empty-input N/A are reported", "ATTESTATION_ENVELOPE_MISSING"],
  ["Decoder-consumption witness", "Actual consumed stream/codewords/corrections are bound", "CODEC_CRTA_WITNESS_ADAPTER_MISSING"],
  ["Witness substitution", "Asserted versus actual witness mismatch rejects", "CODEC_CRTA_WITNESS_ADAPTER_MISSING"],
  ["Stream/tag tampering", "Every altered stream/correction/tag variant rejects", "CODEC_CRTA_WITNESS_ADAPTER_MISSING"],
  ["Context and freshness", "Wrong challenge/session/owner/policy/time rejects", "SESSION_TRUST_ADAPTER_MISSING"],
  ["Persistent replay", "Duplicate is idempotent; conflicting replay rejects after reopen", "PERSISTENT_REPLAY_STORE_MISSING"],
  ["Sequence and chain", "Reorder/drop/duplicate/wrong previous tag rejects", "RECEIVER_CHAIN_ADAPTER_MISSING"],
  ["Configured authorities", "Untrusted/revoked/bundle-supplied or reused authorities reject", "LOCAL_TRUST_REGISTRY_MISSING"],
  ["Scope of local signatures", "Fixture authentication never implies independent hardware", "SIGNED_INTEGRATION_ADAPTER_MISSING"],
  ["PCM authorization", "Unauthorized/policy-stale activation rejects", "PCM_APPROVAL_ADAPTER_MISSING"],
  ["PCM epoch transitions", "Session stays pinned; only approved explicit transitions activate", "PCM_TRANSITION_ADAPTER_MISSING"],
  ["Atomic acceptance", "Receipt and replay checkpoint commit atomically; retries are safe", "ATOMIC_ACCEPTANCE_STORE_MISSING"],
  ["Asserted hardware provenance", "Caller-asserted state never becomes measured-hardware evidence", "HARDWARE_PROVENANCE_ADAPTER_MISSING"],
  ["Formal evidence import", "Source/partial/synthetic claims cannot become kernel acceptance", "FORMAL_IMPORT_VALIDATOR_MISSING"],
  ["Ledger/access/navigation", "No promotion, unauthorized disclosure or external fallback", "LEDGER_UI_INTEGRATION_ADAPTER_MISSING"],
];

export function blockedAcceptanceCases() {
  return rows.map(([title, expectedResult, reason], index) => ({
    id: `VG-${String(index + 1).padStart(2, "0")}`,
    title, expectedResult, actualResult: null, status: "BLOCKED", reason,
    evidenceReferences: [], accepted: false,
  }));
}
