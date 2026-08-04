# Non-Provisional Utility Application Packet — #74 Cryptographic Policy Change Receipt for Tamper-Evident AI Safety Guardrail Audit Trail

> Source: `inventions/74-pcr-policy-change-receipt.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings drafted — `74-pcr-policy-change-receipt-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
CRYPTOGRAPHIC RECEIPT CHAIN SYSTEM FOR TAMPER-EVIDENT RECORDING OF AI SAFETY POLICY AND GUARDRAIL CONFIGURATION CHANGES

### Cross-Reference to Related Applications
This application relates to co-pending application GP-NP-01 (CRTA chain binding) and
GP-NP-73 (Audit Trail Receipt). Claims the specific policy change receipt construction,
policy configuration hash binding, and silent-rollback detection property described herein.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to configuration management systems for artificial
intelligence safety policies, specifically tamper-evident cryptographic recording of every
change to AI policy and guardrail configurations.

**Problem.** AI governance frameworks including EU AI Act Article 9 and NIST AI RMF GOVERN
1.7 require that organizations maintain and enforce AI risk management policies and document
changes to those policies. Current practice stores policy configurations in version-controlled
files or databases. Two classes of attack are not detected by conventional version control:
(1) silent rollback — a vendor or operator reverts a safety guardrail to a less restrictive
version without producing a visible change record; (2) shadow policy — the certified policy
and the enforced policy diverge, with the enforced policy storing different parameters than
those presented to the certifier. In both cases, a mutable policy store permits the
discrepancy. No prior system provides a tamper-evident, chain-linked record proving that the
policy configuration at runtime exactly matches the configuration that was last certified.

### Brief Summary of the Invention
A Policy Change Receipt (PCR) system binds each AI policy configuration change into a
hash-chained HMAC receipt. Each receipt seals the policy identifier, the policy version,
the change type (add, modify, rollback, delete), a SHA-256 hash of the complete policy
configuration file, the identifier of the person or system making the change, the stated
change reason, the issuance timestamp, and the preceding PCR tag. A silent rollback produces
a PCR with changeType=rollback and a `policyConfigHash` that matches an earlier configuration;
this receipt is distinct and detectable in the chain. A shadow policy is detected because
the enforced configuration's hash will diverge from the hash sealed in the most recent PCR.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a data-flow diagram: policy management system produces change event → PCR
builder computes PCR-n = HMAC(key, policyId ∥ policyVersion ∥ changeType ∥ policyConfigHash
∥ changedBy ∥ changeReason ∥ issuedAt ∥ prevPcrTag) → receipt appended to PCR chain.

**FIG. 2** is a silent-rollback detection diagram: PCR-1 (version 2.0, hash H2) → PCR-2
(version 2.1, hash H3) → PCR-3 (changeType=rollback, version 2.0, hash H2); auditor sees
rollback entry; separately, shadow-policy scenario: runtime config hash ≠ sealed H3 at
PCR-2 → divergence detected.

### Detailed Description of the Invention

**PCR tag construction.** Given key K:

    PCR-n = HMAC(K, policyId ∥ policyVersion ∥ changeType ∥ policyConfigHash
                     ∥ changedBy ∥ changeReason ∥ issuedAt ∥ prevPcrTag)

where `policyId` identifies the AI policy or guardrail component (e.g., "content-filter",
"output-classifier", "rate-limiter"); `policyVersion` is the version string after the
change; `changeType` is one of a defined enumeration {add, modify, rollback, delete};
`policyConfigHash` is the SHA-256 hash of the complete serialized policy configuration
after the change is applied; `changedBy` is the identifier of the operator; `changeReason`
is a hash or summary of the stated justification; `issuedAt` is the timestamp; and
`prevPcrTag` chains to the preceding receipt.

**Silent-rollback detection.** A rollback produces a PCR with changeType=rollback. The
`policyConfigHash` in this receipt matches the hash of the earlier configuration. An auditor
examining the PCR chain can identify rollback events by their changeType value. The
rollback is not silent — it produces a distinct, chain-linked receipt.

**Shadow-policy detection.** At any point, the policy enforcement system can be queried
for its currently active configuration. The SHA-256 hash of this configuration should match
the `policyConfigHash` sealed in the most recent PCR for that policyId. A discrepancy
between the runtime configuration hash and the sealed hash indicates a shadow policy.

**Certified-policy / enforced-policy binding.** A certifying auditor seals the certified
configuration's hash into the PCR chain. At runtime, the enforced configuration is hashed
and compared to the most recent PCR for that policy. Divergence is detectable.

**Best mode.** PCR emitted by the policy management system on every write. PCR chain
externally anchored via AHAC (GP-NP-45). Policy configuration serialization is
deterministic (same inputs → same bytes → same hash).

**Scope limit.** PCR proves that a policy change record was sealed with the stated
configuration hash at the stated time. It does not independently verify that the hash was
computed from the policy actually enforced at runtime — that requires a runtime attestation
step comparing the live configuration hash to the sealed hash.

### Claims

**Claim 1.** A computer-implemented system for tamper-evident recording of AI policy
configuration changes, comprising: a receipt construction module configured to compute a
message authentication code tag over a concatenation comprising a policy identifier, a policy
version, a change type, a hash of the complete policy configuration after the change, a
changer identifier, a change reason, an issuance timestamp, and a preceding receipt tag; and
a chain store configured to persist each receipt such that silent policy rollback produces a
receipt with a rollback change type that is distinct and detectable in the chain.

**Claim 2.** The system of claim 1, wherein the hash of the complete policy configuration
is a cryptographic hash of the serialized policy configuration file or structure, such that
modification of any configuration parameter changes the hash and causes the receipt to seal
a different configuration state.

**Claim 3.** The system of claim 1, wherein a shadow policy is detectable by comparing
the hash of the policy enforcement system's currently active configuration to the hash
sealed in the most recent receipt for that policy identifier, such that a discrepancy
indicates that the enforced configuration differs from the last-sealed configuration.

**Claim 4.** The system of claim 1, wherein the change type field is one of a defined
enumeration comprising at least an addition type, a modification type, a rollback type, and
a deletion type, such that the change type of every configuration change is sealed and
auditable.

**Claim 5.** A method for detecting a silent rollback of an AI safety guardrail
configuration, comprising: for each policy change, computing a message authentication code
tag over a concatenation comprising the policy identifier, a rollback change type value, a
hash of the configuration to which the policy was reverted, and a preceding chain tag; and
persisting the tag as an append-only receipt, such that the rollback is recorded as a
distinct chain entry rather than a silent state change.

### Abstract of the Disclosure
A Policy Change Receipt (PCR) system produces a tamper-evident, hash-chained record of every
AI safety policy and guardrail configuration change. Each change event seals the policy
identifier, version, change type, a hash of the complete configuration, the changer, and a
chain-linking tag. Silent rollbacks produce detectable chain entries of type rollback. Shadow
policies are detected by comparing the runtime configuration hash to the most recent sealed
hash. The system addresses AI governance requirements for verifiable policy audit trails in
which the certified policy and the enforced policy can be independently confirmed to match.

---

## PART B — DRAWINGS
**FIG. 1** (Sheet 1): PCR construction data-flow (policy change → tag → chain store).
**FIG. 2** (Sheet 2): Silent-rollback detection and shadow-policy detection diagrams.
Total: 2 sheets. Suggested publication figure: FIG. 2.

---

## PART C — ADS DATA
- **Title:** CRYPTOGRAPHIC RECEIPT CHAIN SYSTEM FOR TAMPER-EVIDENT RECORDING OF AI SAFETY POLICY AND GUARDRAIL CONFIGURATION CHANGES
- **Docket:** GP-NP-74 · **Inventor:** James Michael Collins · **Entity:** Micro entity
- **Domestic benefit:** Not applicable
- **Drawing sheets:** 2 · **Suggested figure:** FIG. 2

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD *(prosecution support — do not file)*
- **§101:** Practical application — produces a specific data structure solving the shadow-
  policy and silent-rollback detection problems; not abstract.
- **§103:** Version control (Git) exists; configuration hashing exists; HMAC chains exist.
  This application's novel contribution is the specific combination: changeType enumeration
  (including rollback) + policyConfigHash + shadow-policy runtime comparison + CRTA chain
  with the rollback entry as a detectable first-class chain record.
- **KSR:** The rollback-as-distinct-chain-entry + shadow-policy hash comparison combination
  produces a non-obvious technical effect (regulatory-grade policy audit trail) not
  predictable from Git commit logs and HMAC alone.

---

## PART E — IDS REFERENCES
- EU Regulation 2024/1689 (EU AI Act) Art. 9 (risk management), Art. 12 (logging) — NPL
- NIST AI RMF 1.0 GOVERN 1.7 (organizational policies) — NPL
- NIST SP 800-128 (Guide for Security-Focused Configuration Management) — NPL
- GP prior disclosures: GP-NP-01, GP-NP-45, GP-NP-73 — NPL
