# Invention Disclosure #55 — PCM Compliance Evidence Binding (PCEB, PCM-XXXII): Structurally Rejecting a Compliance-Evidence Claim Whose Attached-Evidence State Contradicts Its Declared Relevance

> Source-of-truth disclosure. Filing packet in `applications/55-pceb-pcm-compliance-evidence-binding.md`.
> Honesty rules: claim the specific claim-classification and receipt-gating rule, not compliance
> mapping or hash chaining in the abstract, and not compliance with SOC 2 / CMMC / NIST itself.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-08; reduction to practice: live in
  `lib/neurpac-pcm/src/pcmComplianceEvidenceBinding.ts`
- Status: preparing (not yet filed)

## Field
Compliance evidence management for a codebase producing cryptographically-verifiable artifacts
(CRTA chains, audit chains, Merkle roots) alongside a hand-authored control-relevance catalog.

## The problem — a control-to-evidence mapping with no structural honesty check
This portfolio's compliance control catalog (`complianceMap.ts`) labels each (standard, control)
pair with a relevance tag: "governs" (the standard sets a requirement), "evidenced" (a live
artifact in this codebase demonstrates the control), or "gated" (a human process, not code,
satisfies it). That labeling is pure hand-typed prose in an array literal — nothing prevents an
"evidenced" row from being asserted with no actual artifact behind it (an overclaim), and nothing
prevents a "governs" or "gated" row from later growing an attached evidence hash without anyone
re-classifying it (an honesty drift the type system cannot catch, because there is no structural
check on the pairing). Separately, every PCM/VeriGate primitive in this portfolio already produces
a real, independently-verifiable artifact — a CRTA tag, an audit chain head, a GOP Merkle root, a
transcoding receipt — but nothing connects "this artifact exists" to "this artifact is the
evidence behind compliance control X." The evidence-producing code and the compliance-control
catalog are unpaired.

## The construction
### Claim classification
A compliance evidence claim names a standard, a control identifier, a relevance tag, and an
optional evidence-artifact hash (the sha256/HMAC output of a real PCM/VeriGate artifact). The
claim is classified against the two-dimensional space of {relevance} x {hash present, hash
absent}:

    classify(relevance, hasHash) =
      missing-evidence        if relevance = evidenced AND hasHash = false
      unauthorized-evidence   if relevance != evidenced AND hasHash = true
      valid                   otherwise

### Gated, hash-chained receipt emission
A claim classifier's output gates receipt emission: a claim classified valid is bound into an
HMAC-SHA256 hash chain (each new receipt's material includes the previous receipt's chain tag,
CRTA-style) and a signed receipt is returned; a claim classified missing-evidence or
unauthorized-evidence is rejected before any tag is computed, and the chain head is left
unchanged. A re-verification function independently recomputes the full chain from a stored
receipt log and confirms both the tag linkage and that every bound claim still classifies as
valid.

### Formal properties (proved, Isabelle/HOL, no sorrys)
**PCEB.1 (classification soundness):** the classifier returns missing-evidence if and only if the
relevance is evidenced and no hash is present; returns unauthorized-evidence if and only if the
relevance is not evidenced and a hash is present; and returns valid in every other case — the
three outcomes exhaustively and exclusively partition every (relevance, hash-presence) pair.

**PCEB.2 (binding soundness):** a receipt is emitted if and only if the claim classifies as
valid — no claim classified missing-evidence or unauthorized-evidence can ever produce a signed
receipt or advance the chain.

## Embodiments
- **Live-artifact binding.** The evidence-artifact hash attached to an "evidenced" claim is the
  same chain-head hash a producing PCM/VeriGate primitive already returns (e.g. a CRTA chain head,
  an AHAC checkpoint MAC, a GBC Merkle root), so a claim's evidence is traceable to a specific,
  independently re-derivable artifact rather than an assertion.
- **Drift detection over time.** Re-running the classifier against a compliance catalog after an
  edit surfaces any row whose relevance tag and evidence-attachment state have drifted out of sync
  since the claim was first bound.
- **Audit-log chaining.** A sequence of claims bound over time forms an append-only, tamper-evident
  (tamper-resistant if HMAC-keyed) ledger of exactly which control claims were made, when, and
  against which artifact.

## What is claimed
(1) A classification of a compliance evidence claim, comprising a relevance value and the presence
or absence of an attached evidence-artifact hash, into a valid class, a missing-evidence class, or
an unauthorized-evidence class, based on whether the relevance value equals a designated
"evidenced" value and whether an evidence-artifact hash is present. (2) A gating rule that emits a
hash-chained receipt for a claim classified valid, and rejects, without computing any tag, a claim
classified missing-evidence or unauthorized-evidence. (3) A re-verification function that
recomputes a chain of such receipts and confirms every bound claim still classifies as valid.
(4) PCEB.1/2 formal properties (proved). Not claimed: hash chaining or CRTA-style tagging in the
abstract, or compliance with any named standard — only this specific claim-classification-and-gate
composition between an evidence-producing artifact and a relevance-tagged control catalog entry.

## Honesty / scope note
PCEB.1/2 proved in `formal/LeapB/PcmComplianceEvidenceBinding_Properties.thy` (Isabelle/HOL, no
sorrys). Isabelle absent from the deployment image; source-audited via `proofs:check` (see
`formal-proofs-honesty-gate` convention), pending kernel confirmation. Live in
`lib/neurpac-pcm/src/pcmComplianceEvidenceBinding.ts`. PCEB does not certify compliance with SOC 2,
CMMC, or any other standard, and does not itself verify that an evidence-artifact hash genuinely
corresponds to the artifact a caller claims produced it — that correspondence remains the caller's
responsibility. PCEB is a structural honesty gate on the CLAIM, not an auditor; every relevance
value it consumes is still the same hand-authored classification already in `complianceMap.ts` —
PCEB only prevents that classification from silently drifting out of sync with whether real
evidence is attached. Unkeyed use is tamper-evident only, not tamper-proof, like every other
unkeyed CRTA-style tag in this codebase. Browser-safe (no node:crypto).
