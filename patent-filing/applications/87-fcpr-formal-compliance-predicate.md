# Non-Provisional Utility Application Packet — #87 Formal Compliance Predicate Receipt for Machine-Checkable AI Regulatory Requirement Evaluation

> Source: `inventions/87-fcpr-formal-compliance-predicate.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings drafted — `87-fcpr-formal-compliance-predicate-drawings.pdf` (3 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
CRYPTOGRAPHIC RECEIPT SYSTEM FOR MACHINE-EVALUABLE COMPLIANCE PREDICATES AGAINST AI GOVERNANCE REGULATORY REQUIREMENTS WITH TAMPER-EVIDENT NON-COMPLIANCE CHAINING

### Cross-Reference to Related Applications
This application relates to co-pending applications GP-NP-01 (CRTA chain binding),
GP-NP-28 (Attestation Composition Algebra), GP-NP-55 (PCM Compliance Evidence Binding),
GP-NP-61 through GP-NP-74 (AI governance receipt family), and GP-NP-45 (Audit Head-Anchor
Checkpoint). Claims the specific predicate evaluation receipt, SAT witness binding, and
UNSAT chaining mechanism described herein.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to regulatory compliance verification systems for
artificial intelligence deployments, specifically a machine-evaluable predicate mechanism
that determines whether a set of compliance evidence receipts satisfies the requirements of
a named regulatory framework and produces a tamper-evident receipt recording the result.

**Problem.** AI governance frameworks including EU AI Act Articles 13 and 22, NIST AI RMF
GOVERN functions, ISO 42001 Section 6.2.2, and CISA AI Security Guidelines impose specific
requirements on AI systems. Compliance officers currently verify these requirements manually
by inspecting documentation, receipts, and system logs. This process is slow, error-prone,
and leaves no tamper-evident record of the compliance determination itself. A further problem
is that non-compliance findings can be suppressed: an auditor who determines that a
requirement is not met has no mechanism that prevents the finding from being silently deleted
before it reaches a regulator. No prior system provides a cryptographic receipt that
machine-evaluates a declarative compliance predicate and chains the result — including
non-compliance findings — in a tamper-evident record.

### Brief Summary of the Invention
A Formal Compliance Predicate Receipt (FCPR) system evaluates a declarative compliance
predicate — a machine-readable specification of which compliance receipt types must be
present and valid for a named regulatory requirement — against the set of receipts in an
active AI governance compliance chain. The evaluation returns a verdict: SAT (all required
types present and valid, with a witness set) or UNSAT (one or more required types absent or
invalid). In either case, an HMAC receipt is produced sealing the predicate identifier, the
predicate hash, the verdict, a hash of the witness (SAT) or the gap list (UNSAT), the
issuance timestamp, and the preceding FCPR chain tag. Critically, an UNSAT finding is
chained — not silenced — making it detectable if subsequently deleted.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a predicate evaluation flow: compliance predicate (predicateId, required
receipt types) → evaluator queries active receipt chain → checks presence and tag validity
of each required type → produces verdict {SAT, UNSAT}.

**FIG. 2** is an FCPR receipt construction diagram: verdict → compute witnessHash (SAT) or
gapListHash (UNSAT) → FCPR-n = HMAC(key, predicateId ∥ predicateHash ∥ z3Verdict ∥
witnessHash ∥ issuedAt ∥ prevFcprTag) → persist receipt.

**FIG. 3** is an UNSAT chaining diagram: FCPR-4 (UNSAT, gapListHash G4) → FCPR-5 (SAT
after remediation) → auditor sees both; deletion of FCPR-4 causes FCPR-5's prevFcprTag
to diverge.

### Detailed Description of the Invention

**Compliance predicate.** A compliance predicate P is a machine-readable declaration of the
form: "For regulatory requirement R, the following receipt types {T1, T2, ..., Tn} must each
be present in the active compliance chain and must verify with a valid tag." A predicate
has a predicateId (unique identifier) and is serialized deterministically; its SHA-256 hash
is `predicateHash`.

**Evaluation.** The evaluator queries the active compliance receipt chain for the presence
of a receipt of each type Ti and verifies its tag by recomputation. A receipt is present
and valid if a receipt of type Ti exists in the chain and its tag recomputes correctly.

    SAT  iff  for all Ti in P: receipt of type Ti is present and valid
    UNSAT iff  exists Ti in P: receipt of type Ti is absent or invalid

**Witness (SAT case).** On a SAT verdict, the evaluator produces a witness set W =
{(Ti, receiptId_i, tag_i)} for all required types. The `witnessHash` = SHA-256(serialize(W))
is sealed in the receipt. An auditor can verify the SAT claim by recomputing the witness
from the active chain and comparing to witnessHash.

**Gap list (UNSAT case).** On an UNSAT verdict, the evaluator produces a gap list L =
{Ti : Ti absent or invalid}. The `witnessHash` field = SHA-256(serialize(L)) in the UNSAT
case. The gap list is stored alongside the receipt.

**FCPR tag construction.** Given key K:

    FCPR-n = HMAC(K, predicateId ∥ predicateHash ∥ z3Verdict ∥ witnessHash
                      ∥ issuedAt ∥ prevFcprTag)

where `z3Verdict` is the string "SAT" or "UNSAT"; other fields as defined above.

**FCPR.1 (predicate binding).** Two predicates P and P' that differ in any required receipt
type produce different predicateHash values and therefore different FCPR tags, preventing
a predicate substitution attack.

**FCPR.2 (witness binding).** A forged SAT verdict over an incomplete witness set would
require forging the witnessHash field value, producing HMAC divergence. A forged UNSAT
verdict with a false gap list would similarly diverge.

**FCPR.3 (UNSAT non-silencing).** An UNSAT receipt, once issued, is a member of the FCPR
chain. Deleting the receipt causes all subsequent FCPR tags to diverge (because prevFcprTag
no longer matches), detectable by an auditor with the external AHAC anchor (GP-NP-45).

**Named regulatory predicates.** The system ships with predefined predicates for common
frameworks, e.g.:

- `EU-AI-ACT-ART22-HRS`: requires {HOR, CLC, AAR} receipt types present and valid.
- `NIST-GOVERN-52-AUR`:   requires {AUR, PCR} receipt types present and valid.
- `ISO42001-9.1-MRR`:     requires {MRR, CAR, DDR} receipt types present and valid.

Operators may define custom predicates for organizational requirements.

**Best mode.** FCPR evaluated on a fixed schedule (e.g., before each certification
submission) and on demand. Results published to a compliance dashboard. UNSAT results
trigger automated remediation workflow.

**Scope limit.** FCPR evaluates presence and tag validity of receipt types. It does not
evaluate the semantic correctness of the receipt content (e.g., whether a human oversight
decision was made by a qualified reviewer). Semantic validation is a prerequisite in the
calling compliance management system.

### Claims

**Claim 1.** A computer-implemented system for evaluating a declarative compliance predicate
against an AI governance compliance receipt chain, comprising: a predicate evaluation module
configured to determine, for each required receipt type specified in the predicate, whether
a receipt of that type is present in an active compliance receipt chain and whether its
message authentication code tag recomputes correctly; a verdict determination module
configured to produce a SAT verdict when all required receipt types are present and valid
and an UNSAT verdict otherwise; and a receipt construction module configured to compute a
message authentication code tag over a concatenation comprising a predicate identifier, a
hash of the predicate, the verdict, a hash of the witness or gap list, an issuance timestamp,
and a preceding receipt tag.

**Claim 2.** The system of claim 1, wherein a SAT verdict is accompanied by a witness set
comprising, for each required receipt type, the receipt identifier and tag of the receipt
satisfying that requirement, and the witness set hash is sealed in the receipt, such that
a forged SAT claim over an incomplete witness changes the witness hash and causes the receipt
tag to diverge.

**Claim 3.** The system of claim 1, wherein an UNSAT verdict is chained into the receipt
sequence by the preceding receipt tag field, such that deletion of the UNSAT receipt causes
subsequent receipt tags to diverge, making the non-compliance finding detectable by chain
recomputation.

**Claim 4.** The system of claim 1, wherein the predicate hash is a cryptographic hash of
the serialized compliance predicate, such that two predicates that differ in any required
receipt type produce different predicate hashes and therefore different receipt tags,
preventing predicate substitution.

**Claim 5.** A method for producing a tamper-evident machine-evaluable compliance
determination for an AI system, comprising: specifying a compliance predicate identifying
required evidence receipt types for a named regulatory requirement; querying an active
compliance receipt chain for the presence and tag validity of each required receipt type;
computing a SAT or UNSAT verdict; computing a hash of the witness set or gap list; computing
a message authentication code over the predicate identifier, predicate hash, verdict, witness
hash, timestamp, and preceding chain tag; and persisting the tag as an append-only receipt.

**Claim 6.** The system of claim 1, wherein the system comprises a library of predefined
compliance predicates corresponding to named regulatory requirements including human oversight
requirements, monitoring requirements, and audit trail requirements, enabling automated
compliance evaluation against multiple regulatory frameworks from a single receipt chain.

### Abstract of the Disclosure
A Formal Compliance Predicate Receipt (FCPR) system machine-evaluates a declarative
compliance predicate — specifying which AI governance receipt types must be present and valid
for a named regulatory requirement — against an active compliance receipt chain, and produces
a tamper-evident HMAC receipt sealing the verdict. A SAT verdict seals a witness set hash
covering all satisfying receipts; an UNSAT verdict seals a gap list hash and is chained into
the receipt sequence, making deletion detectable. The system converts AI regulatory compliance
from a manual documentation review into a machine-checkable, tamper-evident determination.

---

## PART B — DRAWINGS
**FIG. 1** (Sheet 1): Predicate evaluation flow diagram.
**FIG. 2** (Sheet 2): FCPR receipt construction (SAT and UNSAT paths).
**FIG. 3** (Sheet 3): UNSAT chaining and deletion-detection diagram.
Total: 3 sheets. Suggested publication figure: FIG. 1.

---

## PART C — ADS DATA
- **Title:** CRYPTOGRAPHIC RECEIPT SYSTEM FOR MACHINE-EVALUABLE COMPLIANCE PREDICATES AGAINST AI GOVERNANCE REGULATORY REQUIREMENTS WITH TAMPER-EVIDENT NON-COMPLIANCE CHAINING
- **Docket:** GP-NP-87 · **Inventor:** James Michael Collins · **Entity:** Micro entity
- **Domestic benefit:** Not applicable
- **Drawing sheets:** 3 · **Suggested figure:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD *(prosecution support — do not file)*
- **§101:** Practical application — produces a specific compliance determination receipt
  solving the non-compliance suppression and manual-audit problems; not abstract.
- **§103:** Formal methods / SMT solvers exist. HMAC chains exist. Compliance checklists
  exist. This application's specific novelty: the declarative predicate vocabulary for AI
  governance receipt types + UNSAT chaining (non-silencing) + witness hash sealing in a
  CRTA receipt — none of these combinations exists in prior art.
- **KSR:** The combination of declarative predicate + UNSAT chaining + witness binding +
  named regulatory framework predicates produces a non-obvious machine-checkable
  governance capability not predictable from SMT and HMAC individually.

---

## PART E — IDS REFERENCES
- EU Regulation 2024/1689 (EU AI Act) Art. 13, 17, 22 — NPL
- NIST AI RMF 1.0 GOVERN 1.1, 1.7, 5.2 — NPL
- ISO/IEC 42001:2023 §6.2.2 (AI objectives), §9.1 (monitoring) — NPL
- CISA AI Security Guidelines (2024) — NPL
- GP prior disclosures: GP-NP-01, GP-NP-28, GP-NP-45, GP-NP-55, GP-NP-61–74 — NPL
