# Non-Provisional Utility Application Packet — #91 Predicate Composition Bridge Receipt for Cross-Framework AI Compliance Aggregation

> Source: `inventions/91-pcbr-predicate-composition-bridge.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings drafted — `91-pcbr-predicate-composition-bridge-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
CRYPTOGRAPHIC RECEIPT SYSTEM FOR COMPOSING REGULATORY COMPLIANCE PREDICATE VERDICTS ACROSS MULTIPLE AI GOVERNANCE FRAMEWORKS INTO A SINGLE CROSS-FRAMEWORK RECEIPT

### Cross-Reference to Related Applications
This application relates to co-pending applications GP-NP-87 (Formal Compliance Predicate
Receipt — FCPR) and GP-NP-28 (Attestation Composition Algebra — Trust Monoid). Claims the
specific cross-framework verdict composition, composite score, and framework manifest hash
binding described herein.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to multi-framework AI compliance aggregation
systems, specifically a receipt that composes multiple independently-evaluated compliance
predicate verdicts from different regulatory frameworks into a single cross-framework
assessment receipt.

**Problem.** AI systems deployed in regulated industries must satisfy multiple overlapping
regulatory frameworks simultaneously: EU AI Act, NIST AI RMF, ISO 42001, CISA AI Security
Guidelines, and sector-specific regulations. Each framework has its own compliance
predicates, evidence requirements, and audit formats. Current practice evaluates each
framework independently, producing separate compliance reports. An auditor assessing multi-
framework compliance must read and correlate multiple reports. No prior system provides a
cryptographic receipt that seals the verdicts of N independently-evaluated framework
predicates into a single composite receipt with a tamper-evident framework manifest and
composite score.

### Brief Summary of the Invention
A Predicate Composition Bridge Receipt (PCBR) system receives the results of independently-
evaluated compliance predicate receipts (FCPR receipts from GP-NP-87) for N regulatory
frameworks, computes a framework manifest hash over the set of framework identifiers, computes
a verdict summary hash over the individual SAT/UNSAT verdicts, derives a composite score and
composite verdict (PASS if all SAT; FAIL if any UNSAT), and seals all of these into a single
HMAC receipt chained to the preceding PCBR receipt. The composite receipt provides a single
tamper-evident cross-framework compliance assessment.

### Brief Description of the Several Views of the Drawing

**FIG. 1** is a composition diagram: N FCPR verdicts from frameworks F₁…Fₙ → PCBR builder
receives {frameworkIds, verdictSummary, compositeScore} → computes frameworksHash and
verdictSummaryHash → PCBR-n = HMAC(K, fields) → composite verdict PASS/FAIL.

**FIG. 2** is an audit path diagram: auditor receives PCBR-k (compositeVerdict=PASS) →
reads sealed frameworksHash → verifies against frameworkIds → reads sealed verdictSummaryHash
→ verifies each individual FCPR verdict → confirms cross-framework compliance.

### Detailed Description of the Invention

**PCBR tag construction.** Given HMAC key K:

    frameworksHash   = SHA-256(sort(frameworkIds).join(","))
    verdictSummaryHash = SHA-256(JSON.stringify(verdictSummary))
    compositeVerdict = PASS iff all verdictSummary[fᵢ] = "SAT"
                       FAIL iff any verdictSummary[fᵢ] = "UNSAT"
    PCBR-n = HMAC(K, frameworksHash ∥ verdictSummaryHash
                      ∥ compositeScore ∥ compositeVerdict ∥ issuedAt ∥ prevPcbrTag)

where `frameworkIds` is the set of regulatory framework identifiers (sorted for
determinism); `verdictSummary` is a mapping from each framework identifier to its
independently-evaluated FCPR verdict ("SAT" or "UNSAT"); `compositeScore` is a 0–100
aggregate compliance posture score; and `compositeVerdict` is derived from the verdicts.

**PCBR.1 — Framework manifest binding.** `frameworksHash = SHA-256(sort(frameworkIds))`.
Substituting a different set of frameworks (e.g., removing a non-compliant framework from
the assessment) changes `frameworksHash`, changing the PCBR tag.

**PCBR.2 — Verdict binding.** `verdictSummaryHash = SHA-256(verdictSummary)`. Changing any
individual framework verdict from UNSAT to SAT changes the hash, changing the PCBR tag.

**PCBR.3 — UNSAT escalation non-silencing.** A PCBR receipt with `compositeVerdict=FAIL`
is chained — not silenced. Subsequent PCBR receipts chain to it. Deletion of a FAIL receipt
causes subsequent PCBR tags to diverge.

**PCBR.4 — Composite score binding.** The `compositeScore` field is sealed into the receipt.
Modifying the score after receipt issuance changes the PCBR tag.

**Framework predicate independence.** Each framework's FCPR verdict is evaluated
independently by a separate predicate (per GP-NP-87). The PCBR receipt is a second-level
composition that aggregates independent verdicts without re-evaluating the underlying
compliance evidence.

**Best mode.** PCBR produced after each complete round of multi-framework FCPR evaluation.
Framework identifiers sorted deterministically to produce stable `frameworksHash`. PCBR
chain anchored externally via AHAC (GP-NP-45).

**Scope limit.** PCBR composes verdicts from independently-evaluated FCPR receipts. The
correctness of those verdicts is the responsibility of the FCPR predicate evaluation (per
GP-NP-87). PCBR proves that the verdicts were composed in a tamper-evident way.

### Claims

**Claim 1.** A computer-implemented system for composing AI compliance predicate verdicts
across multiple regulatory frameworks, comprising: a framework manifest hash module
configured to compute a cryptographic hash of a sorted set of regulatory framework
identifiers; a verdict summary hash module configured to compute a cryptographic hash of a
mapping of framework identifiers to individual compliance verdicts; a composite verdict
module configured to derive a composite passing verdict when all individual verdicts are
satisfying and a composite failing verdict when any individual verdict is unsatisfying; and
a receipt construction module configured to compute a message authentication code tag over
a concatenation comprising the framework manifest hash, the verdict summary hash, a
composite score, the composite verdict, an issuance timestamp, and a preceding chain tag.

**Claim 2.** The system of claim 1, wherein removal of a non-compliant framework from the
assessment is detectable because the framework manifest hash changes when the set of
framework identifiers changes.

**Claim 3.** The system of claim 1, wherein a change to any individual framework verdict
from unsatisfying to satisfying is detectable because the verdict summary hash changes.

**Claim 4.** The system of claim 1, wherein a composite failing verdict is chained as a
distinct receipt entry, such that deletion of the failing verdict receipt causes subsequent
chain tags to diverge.

**Claim 5.** A method for producing a tamper-evident cross-framework AI compliance
assessment, comprising: receiving a set of regulatory framework identifiers and their
independently-evaluated compliance verdicts; computing a cryptographic hash of the sorted
framework identifiers; computing a cryptographic hash of the verdict mapping; deriving a
composite verdict; computing a composite score; computing a message authentication code
over those fields with a timestamp and preceding chain tag; and persisting the tag as an
append-only receipt.

### Abstract of the Disclosure
A Predicate Composition Bridge Receipt (PCBR) system aggregates independently-evaluated
compliance predicate verdicts from multiple regulatory frameworks (EU AI Act, NIST AI RMF,
ISO 42001, and others) into a single cross-framework compliance receipt. A framework manifest
hash seals the set of frameworks assessed — removing a non-compliant framework is detectable.
A verdict summary hash seals each individual verdict — changing any verdict is detectable.
A composite verdict (PASS/FAIL) is sealed and chained — composite FAIL receipts are chained,
not silenced. The system closes the gap between per-framework compliance predicates and a
single auditor-facing cross-framework compliance assertion.

---

## PART B — DRAWINGS
**FIG. 1** (Sheet 1): PCBR composition diagram (N FCPR verdicts → single receipt).
**FIG. 2** (Sheet 2): Audit verification path (PCBR → frameworksHash → verdictSummaryHash).
Total: 2 sheets. Suggested publication figure: FIG. 1.

---

## PART C — ADS DATA
- **Title:** CRYPTOGRAPHIC RECEIPT SYSTEM FOR COMPOSING REGULATORY COMPLIANCE PREDICATE VERDICTS ACROSS MULTIPLE AI GOVERNANCE FRAMEWORKS INTO A SINGLE CROSS-FRAMEWORK RECEIPT
- **Docket:** GP-NP-91 · **Inventor:** James Michael Collins · **Entity:** Micro entity
- **Domestic benefit:** Not applicable
- **Drawing sheets:** 2 · **Suggested figure:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD *(prosecution support — do not file)*
- **§101:** Practical application — produces a specific cross-framework compliance receipt
  solving multi-framework assessment aggregation; not abstract.
- **§103:** Multi-framework compliance assessment exists (GRC tools). HMAC chains exist.
  The specific combination: framework manifest hash (sorted, deterministic) + verdict
  summary hash + composite FAIL chaining (non-silencing) + PCBR as second-level
  composition over FCPR is novel and not in prior GRC literature.
- **KSR:** The combination of FCPR (GP-NP-87) first-level predicates + PCBR second-level
  composition + framework manifest hash binding + FAIL-chaining produces a non-obvious
  auditable cross-framework chain not predictable from GRC aggregation tools and HMAC chains.

---

## PART E — IDS REFERENCES
- EU Regulation 2024/1689 (EU AI Act) Art. 9, 17, 22 — NPL
- NIST AI RMF 1.0 GOVERN functions — NPL
- ISO/IEC 42001:2023 §9.1 — NPL
- CISA AI Security Guidelines (2024) — NPL
- GP prior disclosures: GP-NP-01, GP-NP-28, GP-NP-45, GP-NP-87 — NPL
