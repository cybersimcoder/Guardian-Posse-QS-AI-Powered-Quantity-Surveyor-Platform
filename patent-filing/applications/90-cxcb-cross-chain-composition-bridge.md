# Non-Provisional Utility Application Packet — #90 Cross-Chain Composition Bridge Receipt for Multi-Domain Governance Chain Consistency

> Source: `inventions/90-cxcb-cross-chain-composition-bridge.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings drafted — `90-cxcb-cross-chain-composition-bridge-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
CRYPTOGRAPHIC RECEIPT SYSTEM FOR TAMPER-EVIDENT CROSS-CHAIN COMPOSITION BRIDGING INDEPENDENT AI GOVERNANCE EVIDENCE CHAINS

### Cross-Reference to Related Applications
This application relates to co-pending applications GP-NP-01 (CRTA chain binding),
GP-NP-28 (Attestation Composition Algebra — Trust Monoid), and GP-NP-87 (Formal Compliance
Predicate Receipt). Claims the specific two-chain bridge receipt construction and
consistency-at-time proof described herein.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to multi-domain AI governance evidence systems,
specifically a cryptographic receipt that seals two independent CRTA chain heads together
with a composition rule, proving that two governance chains were in a consistent state at
a common point in time.

**Problem.** Large AI deployments involve multiple independent governance evidence chains:
an AI model inference chain, an audit trail chain, a policy change chain, and an
accountability assignment chain may all operate independently in different subsystems.
An auditor reviewing compliance needs to establish that these chains were consistent —
specifically, that the state of chain A at time T was compatible with the state of chain B
at the same time. With independent chains, there is no cryptographic proof of this
consistency. An attacker can produce chain A's audit trail from one time period and chain
B's audit trail from a different time period and present them together as a contemporaneous
compliance package. No prior system provides a receipt that seals two independent chain
heads at a single point in time with a declared composition rule.

### Brief Summary of the Invention
A Cross-Chain Composition Bridge (CXCB) system produces a receipt that seals the head
tags of two independent CRTA chains with a declared composition rule into a single tamper-
evident receipt. The receipt proves that both chains were at the stated heads at the time
of receipt issuance. An auditor can verify consistency by checking that the head tag sealed
in the CXCB receipt matches the head tag of the corresponding chain at the claimed time.

### Brief Description of the Several Views of the Drawing

**FIG. 1** is a construction diagram: CRTA chain A (head tag HA) and CRTA chain B (head tag
HB) → CXCB builder receives chainAId, chainAHead=HA, chainBId, chainBHead=HB,
compositionRule → computes bridgeHash = SHA-256(HA ∥ HB) and CXCB-n tag → receipt persisted.

**FIG. 2** is a temporal consistency proof diagram: auditor retrieves CXCB-k (issuedAt T);
reads chain A head at T = HA; reads chain B head at T = HB; verifies CXCB-k.chainAHead=HA
and CXCB-k.chainBHead=HB; consistency proved without examining chain contents.

### Detailed Description of the Invention

**CXCB tag construction.** Given HMAC key K:

    bridgeHash = SHA-256(chainAHead ∥ chainBHead)
    CXCB-n = HMAC(K, chainAId ∥ chainAHead ∥ chainBId ∥ chainBHead
                      ∥ compositionRule ∥ issuedAt ∥ prevCxcbTag)

where `chainAId` and `chainBId` identify the two chains; `chainAHead` and `chainBHead` are
the current HMAC chain head tags at issuance time; `compositionRule` is a string identifying
the declared relationship between the chains (e.g., "concurrent-consistent",
"inference-audit-pair", "policy-inference-pair"); `issuedAt` is the bridge timestamp; and
`prevCxcbTag` chains CXCB receipts.

**CXCB.1 — Chain head binding.** Changing either `chainAHead` or `chainBHead` changes the
CXCB tag, preventing an attacker from substituting chain heads from different time periods
in a forged bridge receipt.

**CXCB.2 — Bridge hash.** `bridgeHash = SHA-256(chainAHead ∥ chainBHead)` provides a
compact commitment that can be verified by any party with knowledge of both chain heads,
without the HMAC key.

**CXCB.3 — Composition rule binding.** The `compositionRule` field seals the declared
governance relationship. Different relationships between the same two chains produce
different CXCB tags, preventing rule substitution.

**Temporal consistency proof.** An auditor establishing that chain A and chain B were
consistent at time T: (1) retrieves the CXCB receipt with `issuedAt` ≤ T; (2) reads the
head of chain A at time T; (3) verifies that the sealed `chainAHead` matches the chain A
head at that time; (4) repeats for chain B. Consistency at T is proved without examining
the contents of either chain.

**Best mode.** CXCB receipt produced by a bridge coordinator that monitors both chains and
issues bridge receipts on a configurable schedule (e.g., every 100 chain events on either
chain). Bridge coordinator is distinct from both chain producers.

**Scope limit.** CXCB proves the two chains were at the stated heads at the stated time.
It does not independently verify the semantic consistency of the chains' contents.

### Claims

**Claim 1.** A computer-implemented system for tamper-evident bridging of two independent
AI governance evidence chains, comprising: a bridge receipt construction module configured
to compute a message authentication code tag over a concatenation comprising a first chain
identifier, a current head tag of the first chain, a second chain identifier, a current
head tag of the second chain, a composition rule, an issuance timestamp, and a preceding
bridge receipt tag; and a bridge hash module configured to compute a cryptographic hash
of the first chain head and the second chain head, enabling verification without the
message authentication code key.

**Claim 2.** The system of claim 1, wherein an attempt to substitute chain heads from
different time periods in a forged bridge receipt is detectable because the substituted
chain heads produce a different message authentication code tag than the stored tag.

**Claim 3.** The system of claim 1, wherein a temporal consistency proof is performed by
retrieving the bridge receipt at a given time, reading the actual head of each chain at
that time, and verifying that the sealed chain heads match the actual heads.

**Claim 4.** The system of claim 1, wherein the composition rule field identifies the
declared governance relationship between the two chains, such that different relationships
produce different bridge receipt tags.

**Claim 5.** A method for proving temporal consistency of two independent AI governance
evidence chains, comprising: reading the current head tag of each chain; computing a
message authentication code over both head tags, their chain identifiers, a composition
rule, a timestamp, and a preceding chain tag; and persisting the tag as an append-only
bridge receipt, such that an auditor can verify consistency by comparing the sealed head
tags to the actual chain heads at the receipt issuance time.

### Abstract of the Disclosure
A Cross-Chain Composition Bridge (CXCB) system seals the head tags of two independent
CRTA governance chains together with a composition rule into a single tamper-evident HMAC
receipt. The receipt proves temporal consistency: both chains were at the stated heads at
the stated time. An auditor verifies consistency by reading the sealed heads and comparing
them to the actual chain heads at receipt issuance time — without examining chain contents.
Substituting chain heads from different time periods requires forging the HMAC tag. The
system addresses the temporal consistency gap that arises when multiple independent
governance chains must be presented together as a contemporaneous compliance package.

---

## PART B — DRAWINGS
**FIG. 1** (Sheet 1): CXCB construction — two chain heads → bridge receipt.
**FIG. 2** (Sheet 2): Temporal consistency proof diagram (auditor workflow).
Total: 2 sheets. Suggested publication figure: FIG. 1.

---

## PART C — ADS DATA
- **Title:** CRYPTOGRAPHIC RECEIPT SYSTEM FOR TAMPER-EVIDENT CROSS-CHAIN COMPOSITION BRIDGING INDEPENDENT AI GOVERNANCE EVIDENCE CHAINS
- **Docket:** GP-NP-90 · **Inventor:** James Michael Collins · **Entity:** Micro entity
- **Domestic benefit:** Not applicable
- **Drawing sheets:** 2 · **Suggested figure:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD *(prosecution support — do not file)*
- **§101:** Practical application — produces a specific bridge receipt solving the temporal
  consistency problem for multi-domain governance chains; not abstract.
- **§103:** Cross-chain bridges exist in blockchain (atomic swaps). AI governance chains
  exist (GP-NP-01 et al.). The specific combination of two CRTA governance chain heads +
  compositionRule + HMAC chain binding + temporal consistency proof without chain content
  access is novel and not predictable from blockchain atomic swap literature.
- **KSR:** The bridge hash (SHA-256 of both heads) providing key-free verification +
  compositionRule binding + CXCB chain producing an auditable series of consistency
  proofs is a non-obvious combination not predictable from existing cross-chain literature.

---

## PART E — IDS REFERENCES
- GP prior disclosures: GP-NP-01, GP-NP-28, GP-NP-45, GP-NP-87 — NPL
- Herlihy, M. (1991, "Nonblocking Atomic Swaps") — NPL (distinguished: no governance chain, no composition rule field)
- NIST AI RMF 1.0 GOVERN 5.2 (organizational accountability) — NPL
- EU Regulation 2024/1689 Art. 17 (record keeping) — NPL
