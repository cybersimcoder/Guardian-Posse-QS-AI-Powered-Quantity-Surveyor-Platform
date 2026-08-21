# Non-Provisional Utility Application Draft — GP-MEZA-13
# Nucleus Codec Sovereignty Chain — Patent 1 of 4

**Internal docket:** GP-MEZA-13
**Chain:** Nucleus Codec Sovereignty (GP-MEZA-13 through GP-MEZA-16)
**Status:** In preparation — not filed — counsel review required before any filing or public disclosure
**Inventor:** James Collins
**Applicant / proposed assignee:** Guardian Posse, LLC
**Entity posture:** Small entity — counsel must verify before filing

> This document is a full non-provisional quality specification drafted for attorney review
> prior to filing. It is not a legal opinion, patentability determination, freedom-to-operate
> analysis, or filing receipt. Do not use "Patent Pending"
> for this docket until a corresponding application is actually filed and an acknowledgement
> receipt is in hand.
>
> **IP boundary.** All Nucleus references in this disclosure are limited to GP-owned compression
> implementations. No AtomBeam, NeurPac, or third-party codec technology, code, terminology,
> patent rights, or ownership claims are incorporated. The terms "compression" and "codeword"
> refer to GP's internally developed Nucleus codec, not to any third-party compaction or codec
> system. Claimed mechanisms are the specific applied combinations described herein, not
> commodity cryptographic primitives used as supporting elements.
>
> **Cross-references.** This application relates to co-pending applications directed to the
> sovereign codebook sifting chain (GP-NP-56 / FAM-CBS), the codeword encryption session
> suite (GP-NP-57 / FAM-CWE), and the Nucleus Codec Attestation suite (GP-NP-58 / FAM-NCA).
> Within the Nucleus Codec Sovereignty chain, this application (GP-MEZA-13) produces the
> Nucleus Codec Mode Selection Receipt (NCMSR-CR) that serves as a required context input
> to GP-MEZA-14 (field sequencer) and as a predecessor verification condition in GP-MEZA-15
> (codebook recovery gate). Confirm cross-reference scope and overlap with counsel before filing.

---

## Filing checklist

- [ ] Counsel reviewed title, inventorship, ownership, and public-disclosure history
- [ ] PART A specification finalized and converted to USPTO-acceptable DOCX
- [ ] PART B drawing PDF reviewed against specification figure-by-figure
- [ ] PART C Application Data Sheet (PTO/AIA/14) completed with verified inventor and applicant data
- [ ] Entity status verified and documented
- [ ] Inventor declaration (PTO/AIA/01) signed with title matching PART A exactly
- [ ] Prior-art search completed and IDS (PTO/SB/08) prepared
- [ ] Cross-reference overlap with GP-NP-56, GP-NP-57, GP-NP-58, and GP-MEZA-14 reviewed by counsel
- [ ] Filing fees calculated and payment method confirmed
- [ ] Actual filing receipt saved and patent.ts status updated

---

## PART A — SPECIFICATION

### Title of the Invention

NUCLEUS COMPRESSION MODE SELECTION GATE WITH CONSTRAINT-BOUND MODE SELECTION RECEIPT AND DECODER-VERIFIABLE MODE DECLARATION FOR GOVERNED CODEC SESSIONS

### Cross-Reference to Related Applications

This application may cross-reference the concurrently or previously filed applications directed
to the sovereign codebook sifting chain (Attorney Docket GP-NP-56), the codeword encryption
session suite (GP-NP-57), the Nucleus Codec Attestation suite (GP-NP-58), the Evidence-Priority
Field Sequencer for Nucleus-compressed transport (GP-MEZA-14), the Nucleus Codebook Divergence
Detection and Bounded Recovery Gate (GP-MEZA-15), and the Multi-Node Nucleus Compression
Acceptance Gate (GP-MEZA-16). The NCMSR-CR produced by this application is a required context
input for the field sequencer in GP-MEZA-14 and a predecessor verification condition in
GP-MEZA-15. Confirm cross-reference scope and any double-patenting implications with counsel
before filing.

### Statement Regarding Federally Sponsored Research or Development

Not applicable based on information available at drafting. Counsel should confirm whether any
government contract, grant, or cooperative agreement affects this statement or ownership before
filing.

### Background

**Field.** The present disclosure relates to data compression codec sessions, and more
particularly to a constraint-evaluation gate that selects among permitted GP Nucleus compression
modes before any encoding operation begins, binds the selected mode and its selection rationale
to the compression envelope as a cryptographically sealed Mode Selection Receipt (NCMSR-CR),
and embeds the receipt in the stream header so that a decoder can independently verify the
declared mode before accepting the stream.

**The problem.** GP's Nucleus codec is designed to operate across diverse deployment contexts —
local sovereign nodes, constrained edge pipelines, high-throughput server sessions, and
offline-capable field devices — each of which imposes different bandwidth ceilings, latency
budgets, decoding-risk tolerances, and evidence priority requirements. The following specific
technical failure modes arise when mode selection is ungoverned:

*Failure mode 1 — unbound mode selection.* A compression encoder that selects its operating
mode without evaluating declared operational constraints can silently choose a mode that
violates the caller's bandwidth ceiling, latency budget, or decoding-risk tolerance. Because
the selection happens inside the encoder without producing an external record, the calling
system has no mechanism to verify that the mode in use matches the mode that was authorized
for the declared operational context.

*Failure mode 2 — no decoder-verifiable mode declaration.* A decoder that receives a stream
whose mode was selected without a governance receipt has no mechanism to confirm that the
stream was compressed with the mode the upstream selector intended. An encoder implementation
that skips the governance step, substitutes a different mode, or applies a mode from a prior
session is indistinguishable from a governed encoder when examined at the stream level alone.

*Failure mode 3 — context drift between sessions.* When a Nucleus codec session follows a
previous session, the operational constraints may have changed: a bandwidth ceiling may have
tightened, an evidence priority class may have changed from operational to high-consequence,
or a codebook state may have changed due to a recovery event recorded in a prior NCDR-CR.
Without a predecessor digest requirement in the mode selection gate, the gate cannot confirm
that it evaluated the current constraints rather than constraints from a cached or stale context.

*Failure mode 4 — silent fallback to an incompatible mode.* A resource-constrained deployment
may lack the working memory or processing budget to execute the preferred mode. An encoder
that falls back to a lower-capability mode without issuing a distinct receipt indistinguishable
from a full-capability selection creates an audit gap: a downstream system that expects the
preferred mode but accepts the fallback without any notification cannot separately account for
sessions where the expected mode was achieved and sessions where a fallback was used.

*Failure mode 5 — mode selection that precedes codebook verification.* A mode selection
performed before verifying that the codebook state is current and undiverted can produce a
mode receipt that is technically valid at the time of issuance but based on a codebook state
that was subsequently found to be diverged. A prior recovery event recorded in NCDR-CR must
be a condition precedent for a new mode selection receipt.

### Brief Summary of the Invention

The disclosed system provides a Nucleus Compression Mode Selection Gate that receives a
Compression Session Request bearing declared operational constraints — bandwidth ceiling,
latency budget, evidence priority class, decoding-risk budget, and an optional predecessor
context digest — and evaluates those constraints against the set of permitted GP Nucleus
compression modes before any encoding byte is written.

The gate resolves the constraint set to exactly one mode from the permitted set or, where
the constraint set permits a bandwidth-degraded fallback, to a declared fallback mode
accompanied by a distinct FALLBACK_SELECTED disposition state that the caller and decoder can
distinguish from a primary selection. If no permitted mode satisfies the constraint set, the
gate emits a MODE_UNAVAILABLE disposition and refuses to authorize encoding. If the
predecessor context digest is present and does not match the current context state, the gate
emits PREDECESSOR_INVALID and refuses to authorize encoding.

When a valid selection is reached, the gate issues a Nucleus Codec Mode Selection Receipt
(NCMSR-CR) that binds: the selected mode identifier, the evaluated constraint set, the
disposition state (SELECTED or FALLBACK_SELECTED), the session identifier, the predecessor
context digest, and the issuance timestamp. The NCMSR-CR is cryptographically sealed and
embedded in the Nucleus stream header so that a decoder may verify the mode declaration
before accepting the first compressed symbol. The NCMSR-CR also serves as a required
context input for the Evidence-Priority Field Sequencer in GP-MEZA-14, ensuring that
field scheduling decisions are made with awareness of the mode under which evidence fields
will be compressed.

### Brief Description of the Several Views of the Drawing

FIG. 1 is a block diagram of the Nucleus Compression Mode Selection Gate, showing the
Compression Session Request intake, the Constraint Evaluator, the Permitted Mode Registry,
the Predecessor Context Verifier, the Mode Resolution Engine, the NCMSR-CR Issuer, and the
stream-header embedding interface.

FIG. 2 is a flowchart of the gate operation, showing the ordered steps from session request
intake through constraint evaluation, predecessor verification, mode resolution, disposition
assignment, NCMSR-CR issuance, and stream-header embedding, with explicit branches for
SELECTED, FALLBACK_SELECTED, MODE_UNAVAILABLE, PREDECESSOR_INVALID, and CONTEXT_MISMATCH.

FIG. 3 is a sequence diagram showing the typed handoff from the gate to the Evidence-Priority
Field Sequencer (GP-MEZA-14), illustrating how NCMSR-CR is carried as a context input into
the field sequencer's intake boundary, and how a PREDECESSOR_INVALID state at MEZA-13 blocks
the field sequencer from initiating a new session.

### Detailed Description of the Invention

#### 3.1 System components and data structures

The gate comprises the following logical components, which may be implemented on a local host,
an edge node, an embedded sovereign device, or an authorized combination of those environments.
Deployment context does not alter the structural requirement that each component relation
described below is preserved.

**3.1.1 Compression Session Request (CSR).** The CSR is the authoritative input object. It
carries: (a) a session identifier (SID) — a locally unique, monotonically advancing token
that prevents replay within the session namespace; (b) a declared bandwidth ceiling in
bits per second or equivalent token budget; (c) a declared latency budget in milliseconds;
(d) an evidence priority class selected from the ordered set {OPERATIONAL, STANDARD,
HIGH_CONSEQUENCE}; (e) a decoding-risk budget — an integer from 0 (zero tolerance for
unrecoverable decode failure) to 100 (full tolerance); and (f) an optional predecessor
context digest, which is the NCMSR-CR digest of the immediately preceding session if one
exists, or the NCDR-CR digest if the immediately preceding event was a codebook recovery.

**3.1.2 Permitted Mode Registry (PMR).** The PMR is a read-only, operator-provisioned record
that lists the Nucleus compression modes permitted in the current deployment, each with:
its mode identifier (e.g., LUT_MODE, NIBBLE_PACK_MODE, HUFFMAN_MODE, LZ77_MODE,
BYPASS_MODE); its bandwidth consumption profile at the declared input rate; its expected
encoding and decoding latency profile; its evidence-priority-class compatibility floor
(the lowest evidence priority class for which the mode is approved); its decoding-risk
ceiling (the maximum decoding-risk budget value for which the mode may be selected); and
a flag indicating whether the mode may be used as a fallback when the preferred mode cannot
satisfy the constraint set.

**3.1.3 Predecessor Context Verifier (PCV).** The PCV receives the optional predecessor digest
from the CSR and compares it against the stored digest of the most recently completed
Nucleus session or recovery event in the current session namespace. If the CSR carries a
predecessor digest that does not match the stored digest, the PCV emits PREDECESSOR_INVALID
and the gate halts without authorizing a mode. If the CSR carries no predecessor digest and
a prior session or recovery event is recorded in the namespace, the gate treats the absence
as acceptable (the caller has elected not to assert continuity) unless the PMR is configured
to require predecessor linkage for the declared evidence priority class.

**3.1.4 Constraint Evaluator (CE).** The CE traverses the PMR in priority order — from the
mode with the highest capability profile to the mode with the lowest — and for each mode
evaluates: (a) whether the mode's bandwidth consumption profile is within the declared
bandwidth ceiling; (b) whether the mode's latency profile is within the declared latency
budget; (c) whether the mode's evidence-priority-class compatibility floor is at or below
the declared evidence priority class; and (d) whether the mode's decoding-risk ceiling
is at or above the declared decoding-risk budget. The first mode whose constraints are all
satisfied is the Candidate Primary Mode. If no mode satisfies all four constraints, the CE
proceeds to fallback evaluation.

**3.1.5 Mode Resolution Engine (MRE).** The MRE receives the CE output and assigns a
disposition. If a Candidate Primary Mode exists, the MRE assigns disposition SELECTED and
records the mode identifier. If no primary candidate exists and at least one PMR entry is
marked as a fallback-eligible mode and satisfies the constraint set except for the bandwidth
or latency constraint by less than a declared fallback tolerance percentage, the MRE assigns
disposition FALLBACK_SELECTED and records the fallback mode identifier along with the
constraint delta that caused the fallback. If no fallback candidate exists, the MRE assigns
disposition MODE_UNAVAILABLE. The MRE does not create a mode that is not in the PMR, does
not widen a constraint to manufacture a candidate, and does not treat BYPASS_MODE as an
implicit fallback unless it appears in the PMR with fallback eligibility.

**3.1.6 NCMSR-CR Issuer.** On SELECTED or FALLBACK_SELECTED disposition, the issuer
constructs the Nucleus Codec Mode Selection Receipt (NCMSR-CR) with the following fields:
(a) receipt identifier — a cryptographically random 128-bit value; (b) session identifier
(SID) from the CSR; (c) selected mode identifier; (d) disposition state (SELECTED or
FALLBACK_SELECTED); (e) evaluated constraint set — bandwidth ceiling, latency budget,
evidence priority class, decoding-risk budget; (f) fallback delta fields, present only when
disposition is FALLBACK_SELECTED; (g) predecessor context digest, present only when the CSR
carried one; (h) issuance timestamp (UTC); and (i) a cryptographic seal — an HMAC-SHA-256
over fields (a) through (h) using a session-derived key. The issuer does not produce an
NCMSR-CR when the disposition is MODE_UNAVAILABLE, PREDECESSOR_INVALID, or CONTEXT_MISMATCH.

**3.1.7 Stream-Header Embedding Interface (SHEI).** The SHEI receives the NCMSR-CR from the
issuer and embeds its binary-serialized form at a declared offset in the Nucleus stream
header before the first compressed data frame. The embedding position and serialization
format are part of the GP Nucleus stream specification. A decoder that encounters a Nucleus
stream without a valid NCMSR-CR at the expected offset must treat the stream as
ungoverned and may refuse to decode.

#### 3.2 Gate operation — ordered steps

A complete gate operation performs the following steps in order. No step may be omitted or
reordered.

1. **Receive and validate the Compression Session Request.** The gate verifies that the CSR
   carries a session identifier, a bandwidth ceiling, a latency budget, an evidence priority
   class from the permitted enumeration, and a decoding-risk budget within [0, 100]. A CSR
   missing any required field is rejected with CONTEXT_MISMATCH before any further evaluation.

2. **Invoke the Predecessor Context Verifier.** If the CSR carries a predecessor digest, the
   PCV compares it against the stored prior-session digest. A mismatch terminates the gate
   with PREDECESSOR_INVALID and no NCMSR-CR is issued.

3. **Load the Permitted Mode Registry.** The gate reads the current PMR. If the PMR is empty
   or cannot be read, the gate terminates with MODE_UNAVAILABLE.

4. **Invoke the Constraint Evaluator.** The CE traverses the PMR and identifies the Candidate
   Primary Mode, if any.

5. **Invoke the Mode Resolution Engine.** The MRE assigns one of the five disposition states:
   SELECTED, FALLBACK_SELECTED, MODE_UNAVAILABLE, PREDECESSOR_INVALID, or CONTEXT_MISMATCH.

6. **Issue the NCMSR-CR on SELECTED or FALLBACK_SELECTED.** The NCMSR-CR Issuer constructs
   and seals the receipt as described in §3.1.6.

7. **Embed the NCMSR-CR in the stream header.** The SHEI writes the receipt to the declared
   header offset. The encoder may not write any compressed data frame before this step
   completes successfully.

8. **Return the disposition and NCMSR-CR digest to the caller.** The caller receives the
   disposition state and, when applicable, the NCMSR-CR receipt identifier and its HMAC-SHA-256
   digest. The caller may use the digest as the predecessor context digest in a subsequent CSR.

#### 3.3 Decoder verification

A Nucleus decoder that encounters a stream governed by this gate reads the NCMSR-CR from the
declared stream-header offset and performs the following checks before accepting the first
compressed symbol: (a) the HMAC-SHA-256 seal over the NCMSR-CR fields is valid under the
session-derived key embedded in the encrypted stream key envelope; (b) the selected mode
identifier in the NCMSR-CR matches the mode identifier in the stream format marker; and
(c) if the decoder's policy requires that only SELECTED (not FALLBACK_SELECTED) sessions are
accepted for the declared evidence priority class, the disposition field is SELECTED.

A decoder that fails any of these checks must not decode any payload from the stream and
must record the failure as an ungoverned-stream event.

#### 3.4 Worked embodiment — high-consequence evidence session on a bandwidth-constrained node

A sovereign field node receives a Compression Session Request for a HIGH_CONSEQUENCE
evidence payload. The declared constraints are: bandwidth ceiling 512 kbps; latency budget
50 ms; evidence priority class HIGH_CONSEQUENCE; decoding-risk budget 5 (very low tolerance
for unrecoverable decode failure). The predecessor digest is the NCMSR-CR digest from the
previous session, which was a STANDARD evidence session 4 minutes earlier.

The PCV matches the predecessor digest successfully. The CE evaluates the PMR: LZ77_MODE
exceeds the latency budget at 512 kbps; HUFFMAN_MODE satisfies bandwidth and latency but has
a decoding-risk ceiling of 10 and an evidence-priority compatibility floor of HIGH_CONSEQUENCE,
so it passes all four constraints and is the Candidate Primary Mode.

The MRE assigns disposition SELECTED. The NCMSR-CR Issuer constructs the receipt, seals it
with an HMAC-SHA-256, and the SHEI embeds it at byte offset 16 of the stream header.
The encoder begins writing the first compressed data frame only after embedding completes.

At the receiving decoder, the NCMSR-CR is read, the HMAC seal is verified, the mode
identifier HUFFMAN_MODE matches the stream format marker, and the disposition is SELECTED.
The decoder proceeds. The NCMSR-CR digest is forwarded to the Evidence-Priority Field
Sequencer (GP-MEZA-14) as the required mode context input.

#### 3.5 Scope limits and honest posture

This disclosure does not claim that the mechanism makes a system compliant, certified, secure,
or deterministic. It does not claim ownership of SHA-256, HMAC, or any other commodity
cryptographic primitive; those are supporting elements. Nucleus references are limited to
GP-owned compression implementations. No AtomBeam or NeurPac technology, code, or patent
rights are incorporated. The NCMSR-CR mechanism covers mode selection governance; it does
not govern evidence field scheduling (GP-MEZA-14), codebook integrity recovery (GP-MEZA-15),
or multi-node acceptance (GP-MEZA-16), which are separate inventive centers.

---

### Claims

**Claim 1.** A computer-implemented system for governing compression mode selection in a
Nucleus codec session, comprising:
a Compression Session Request intake configured to receive a session identifier, a declared
bandwidth ceiling, a declared latency budget, a declared evidence priority class, a declared
decoding-risk budget, and an optional predecessor context digest;
a Permitted Mode Registry storing, for each permitted Nucleus compression mode, a bandwidth
consumption profile, a latency profile, an evidence-priority-class compatibility floor, a
decoding-risk ceiling, and a fallback-eligibility flag;
a Predecessor Context Verifier configured to compare the optional predecessor context digest,
when present, against the digest of the most recently completed Nucleus session or recovery
event in the session namespace, and to emit a PREDECESSOR_INVALID disposition when the
digests do not match;
a Constraint Evaluator configured to traverse the Permitted Mode Registry in priority order
and to identify a Candidate Primary Mode as the highest-capability mode whose bandwidth
consumption profile, latency profile, evidence-priority-class compatibility floor, and
decoding-risk ceiling all satisfy the declared constraint set;
a Mode Resolution Engine configured to assign a disposition state of SELECTED when a Candidate
Primary Mode exists, FALLBACK_SELECTED when no primary candidate exists but a fallback-eligible
mode satisfies the constraint set within a declared fallback tolerance, and MODE_UNAVAILABLE
when no candidate exists;
a Nucleus Codec Mode Selection Receipt issuer configured, on a SELECTED or FALLBACK_SELECTED
disposition, to construct a Nucleus Codec Mode Selection Receipt (NCMSR-CR) binding the
selected mode identifier, the evaluated constraint set, the disposition state, the session
identifier, the optional predecessor context digest, and the issuance timestamp, sealed with
a cryptographic authenticator; and
a stream-header embedding interface configured to embed the NCMSR-CR at a declared offset
in the Nucleus stream header before any compressed data frame is written;
wherein the encoder is prohibited from writing any compressed data frame until the NCMSR-CR
is successfully embedded in the stream header.

**Claim 2.** A computer-implemented method for governing compression mode selection in a
Nucleus codec session, comprising:
receiving a Compression Session Request bearing a session identifier, a declared bandwidth
ceiling, a declared latency budget, a declared evidence priority class, a declared
decoding-risk budget, and an optional predecessor context digest;
when the optional predecessor context digest is present, comparing it against the digest of
the most recently completed Nucleus session or recovery event in the session namespace, and
terminating with a PREDECESSOR_INVALID disposition when the digests do not match;
traversing a Permitted Mode Registry in capability-priority order to identify a Candidate
Primary Mode as the highest-capability mode satisfying all declared constraints;
assigning a disposition state of SELECTED, FALLBACK_SELECTED, or MODE_UNAVAILABLE based on
whether a primary candidate, a fallback candidate, or no candidate was identified;
on SELECTED or FALLBACK_SELECTED, constructing a Nucleus Codec Mode Selection Receipt
(NCMSR-CR) binding the selected mode identifier, the constraint set, the disposition state,
the session identifier, the optional predecessor context digest, and the issuance timestamp,
and sealing the receipt with a cryptographic authenticator;
embedding the NCMSR-CR at a declared offset in the Nucleus stream header; and
returning the disposition state and, when applicable, the NCMSR-CR identifier and its digest
to the caller, for use as the predecessor context digest in a subsequent Compression Session
Request.

**Claim 3.** The system of claim 1, wherein the Predecessor Context Verifier additionally
accepts, as a valid predecessor digest, the digest of a Nucleus Codebook Divergence Recovery
Receipt (NCDR-CR) issued by the gate defined in GP-MEZA-15, allowing a mode selection to
follow a codebook recovery event without requiring a completed prior encoding session.

**Claim 4.** The system of claim 1, wherein the Mode Resolution Engine records, in the
NCMSR-CR fallback delta fields when disposition is FALLBACK_SELECTED, the specific constraint
dimension that caused the fallback (bandwidth, latency, or both) and the magnitude of the
constraint deviation.

**Claim 5.** The system of claim 1, wherein the Permitted Mode Registry is operator-provisioned
and read-only at session time, and wherein the gate refuses to evaluate a mode that is not
present in the Registry at the time the Compression Session Request is received, regardless
of whether that mode was valid in a prior session.

**Claim 6.** The system of claim 1, wherein the stream-header embedding interface confirms
successful embedding by computing and returning a digest of the embedded NCMSR-CR bytes, and
wherein the encoder aborts and issues a CONTEXT_MISMATCH disposition if the post-embedding
digest does not match the NCMSR-CR issuer's pre-embedding digest.

**Claim 7.** The system of claim 1, wherein a Nucleus decoder is configured to read the
NCMSR-CR from the declared stream-header offset, to verify the cryptographic authenticator
using a session-derived key, to confirm that the selected mode identifier in the NCMSR-CR
matches the stream format marker, and to refuse to decode any payload when any of those
checks fails.

**Claim 8.** The system of claim 7, wherein the decoder additionally enforces a policy that
refuses to accept a stream bearing a FALLBACK_SELECTED disposition when the declared evidence
priority class in the NCMSR-CR is HIGH_CONSEQUENCE, regardless of whether the fallback mode
technically satisfies the decoding-risk constraint.

**Claim 9.** The system of claim 1, wherein the NCMSR-CR digest returned to the caller is
usable as the required mode context input for an Evidence-Priority Field Sequencer, such
that the field sequencer's intake boundary refuses to initiate field scheduling without a
valid NCMSR-CR digest from the current session.

**Claim 10.** The system of claim 1, wherein the Constraint Evaluator evaluates an additional
constraint dimension — an offline-capable flag in the Permitted Mode Registry — and excludes
any mode that is not marked offline-capable when the Compression Session Request includes a
declaration that the session is operating on a sovereign offline node.

**Claim 11.** The system of claim 1, wherein the MODE_UNAVAILABLE disposition additionally
identifies the specific constraint dimension that caused every mode in the Permitted Mode
Registry to fail evaluation, enabling the caller to adjust a constraint and retry without
re-evaluating dimensions that were not the binding constraint.

**Claim 12.** The system of claim 1, wherein the NCMSR-CR is additionally transmitted to a
sovereign audit log in an append-only store before the stream-header embedding step, and
wherein the stream-header embedding step is contingent on a successful append-only write
acknowledgement.

**Claim 13.** The method of claim 2, further comprising, on a MODE_UNAVAILABLE disposition,
returning to the caller a constraint failure report identifying the specific PMR mode that
came closest to satisfying the full constraint set and the single constraint dimension that
caused its elimination.

**Claim 14.** The method of claim 2, wherein constructing the NCMSR-CR further comprises
including a version identifier of the Permitted Mode Registry that was in force at the time
of evaluation, so that a later verifier can confirm which PMR version governed the session.

**Claim 15.** The method of claim 2, wherein embedding the NCMSR-CR further comprises
writing a structured sentinel byte sequence immediately before and after the NCMSR-CR
bytes in the stream header, enabling a decoder to locate the receipt without relying solely
on a fixed byte offset when the stream is received in a non-random-access transport.

**Claim 16.** A non-transitory computer-readable medium storing instructions that, when
executed by a processor, cause the processor to perform the method of claim 2.

**Claim 17.** The system of claim 1, wherein the NCMSR-CR additionally includes a
maximum-session-duration field specifying the latest permissible timestamp at which a Nucleus
decoder may accept a frame sealed under this session's receipt, and wherein a decoder that
receives a frame with a stream timestamp beyond the maximum-session-duration value rejects
that frame with a STALE_SESSION disposition without requiring re-negotiation of the mode
selection gate.

**Claim 18.** The system of claim 1, wherein the Constraint Evaluator records, for each mode
traversed and rejected during constraint evaluation, the specific constraint dimension that
caused the rejection, and provides this per-mode traversal record to the caller alongside
the final disposition, enabling the caller to determine the minimum constraint relaxation
required to obtain a SELECTED disposition without re-evaluating all registry modes from scratch.

---

### Abstract of the Disclosure

A computer-implemented Nucleus Compression Mode Selection Gate receives a Compression Session
Request bearing a session identifier, a declared bandwidth ceiling, a declared latency budget,
a declared evidence priority class, a declared decoding-risk budget, and an optional
predecessor context digest. The gate evaluates the declared constraint set against a
Permitted Mode Registry and resolves a disposition state of SELECTED, FALLBACK_SELECTED,
MODE_UNAVAILABLE, PREDECESSOR_INVALID, or CONTEXT_MISMATCH. On SELECTED or FALLBACK_SELECTED,
the gate issues a Nucleus Codec Mode Selection Receipt (NCMSR-CR) that binds the selected
mode identifier, the evaluated constraint set, the disposition state, the session identifier,
the optional predecessor context digest, and the issuance timestamp, sealed with a cryptographic
authenticator, and embeds the NCMSR-CR in the Nucleus stream header before any compressed
data frame is written. A decoder that encounters the stream verifies the NCMSR-CR authenticator
and mode identifier before accepting the first compressed symbol, and may enforce additional
policy constraints on FALLBACK_SELECTED sessions for high-consequence evidence payloads. The
NCMSR-CR digest is returned to the caller as a predecessor context input for subsequent
sessions and as a required mode context input for the Evidence-Priority Field Sequencer
(GP-MEZA-14). The disclosure concerns a specific technical governance mechanism and does not
itself assert regulatory compliance, certification, measured performance, third-party codec
ownership, or patentability.

---

## PART B — Drawings

**Total drawing sheets:** 3
**Suggested publication figure:** FIG. 1

FIG. 1 — System architecture block diagram showing the Compression Session Request intake,
Predecessor Context Verifier, Permitted Mode Registry, Constraint Evaluator, Mode Resolution
Engine, NCMSR-CR Issuer, and Stream-Header Embedding Interface, with disposition branches
labeled SELECTED, FALLBACK_SELECTED, MODE_UNAVAILABLE, PREDECESSOR_INVALID, and CONTEXT_MISMATCH.

FIG. 2 — Method flowchart showing the eight ordered steps from CSR receipt through NCMSR-CR
embedding and caller notification, with decision diamonds for predecessor verification,
constraint evaluation, and fallback resolution. Each terminal branch is labeled with its
disposition state.

FIG. 3 — Sequence diagram showing the typed handoff from this gate (GP-MEZA-13) to the
Evidence-Priority Field Sequencer (GP-MEZA-14), depicting the NCMSR-CR digest as the
required mode context input and showing how a PREDECESSOR_INVALID or MODE_UNAVAILABLE
disposition at this gate prevents field sequencer initiation.

The drawings contain black-and-white conceptual line art. Figure text uses component names
as defined in §3.1. The drawings do not assert that the system has been built, tested,
certified, or deployed in any specific environment.

---

## PART C — Application Data Sheet data

- **Title:** NUCLEUS COMPRESSION MODE SELECTION GATE WITH CONSTRAINT-BOUND MODE SELECTION RECEIPT AND DECODER-VERIFIABLE MODE DECLARATION FOR GOVERNED CODEC SESSIONS
- **Inventor:** James Collins; mailing address: TODO — counsel to verify and complete
- **Applicant / proposed assignee:** Guardian Posse, LLC; address: TODO — counsel to verify
- **Attorney docket:** GP-MEZA-13
- **Chain docket:** GP-MEZA-13 through GP-MEZA-16 (Nucleus Codec Sovereignty)
- **Domestic benefit claim:** None at this drafting stage; counsel to assess GP-NP-56/57/58 as potential basis
- **Entity status:** Small entity — counsel must verify
- **Public disclosures known:** None as of drafting; counsel must review before filing
- **Drawing sheets:** 3
- **Suggested publication figure:** FIG. 1

---

## PART D — Non-obviousness and eligibility record

**§101 eligibility analysis.** Counsel should evaluate the concrete implementation: the
Compression Session Request as a structured data object with declared constraint fields; the
Permitted Mode Registry as a read-only, operator-provisioned record with specific capability
profiles; the Predecessor Context Verifier as a stateful comparator tied to a session
namespace; the Constraint Evaluator's ordered traversal producing a specific candidate or
fallback; and the NCMSR-CR as a cryptographically sealed, stream-embedded receipt with
named fields. The mechanism should not be characterized as merely "selecting a compression
mode" or "logging a choice," which would present eligibility risk under 35 U.S.C. § 101.

**§103 Graham analysis.** Prior art search terms should include: compression mode negotiation,
codec capability discovery, compression profile selection, stream header attestation, codec
session governance, and receiver-verifiable codec parameter declaration. Known art involves
codec capability negotiation (e.g., SDP-based codecs negotiation in RTP/RTCP), stream
headers declaring codec parameters (e.g., MP4 box structures), and content-adaptive bitrate
selection. The distinguishing hypothesis is that no known system binds mode selection to
a formally declared operational constraint set (bandwidth + latency + evidence priority +
decoding-risk), requires predecessor digest linkage across sessions, issues a cryptographically
sealed receipt embedded in the stream header at the point of selection, and provides that
receipt as a typed context input to a downstream field scheduler. Counsel must test this
hypothesis against a thorough prior-art search.

**Disclosure boundary.** No AtomBeam, NeurPac, or third-party codec technology is incorporated.
SHA-256 and HMAC are commodity supporting elements, not claimed as novel.

---

## PART E — IDS / prior-art search starter record

This starter record is not an IDS and must be expanded and verified by counsel and a qualified
patent search professional before filing.

Regulatory and standard sources:
- NIST SP 800-171 Rev. 3 — CUI protection in nonfederal systems: https://csrc.nist.gov/pubs/sp/800/171/r3/final
- NIST Cybersecurity Framework 2.0: https://www.nist.gov/cyberframework
- CISA Zero Trust guidance: https://www.cisa.gov/zero-trust-maturity-model

Technical art areas to search (not exhaustive):
- RFC 3264 (SDP offer/answer model for codec negotiation)
- ISO/IEC 14496 (MPEG-4 stream header and box structure conventions)
- IETF RFC 8866 and successors (SDP capability negotiation)
- Content-adaptive streaming standards (MPEG-DASH, HLS) for mode/bitrate selection art
- Prior GP patent applications GP-NP-56, GP-NP-57, GP-NP-58 for scope delineation
- USPTO classification CPC H03M 7/00 (coding, decoding) and subclasses
- USPTO classification CPC H04N 19/00 (image/video coding) for any video codec mode selection art

Inventor-identified potential distinguishing art: TODO — inventor to provide any known
publications, products, or internal GP disclosures that may bear on this candidate before
IDS preparation.

---

## PART F — Prosecution support notes and claim term definitions

This section provides supplemental guidance intended for use by prosecuting counsel. It is not
a legal opinion, does not expand or limit the scope of the claims, and does not constitute a
statement made to the USPTO.

**"Compression Session Request" (CSR)** — as used in the claims, refers to the structured
intake record defined in §3.1, bearing a session identifier, the five declared constraint
fields (bandwidth ceiling, latency budget, evidence priority class, decoding-risk budget,
and optional predecessor context digest), and any implementation-defined metadata. The CSR
is not a network packet; it is a governance record that initiates a governed codec session.

**"Permitted Mode Registry" (PMR)** — as used in the claims, refers to the read-only,
operator-provisioned record defined in §3.3. "Read-only at session time" is a governance
constraint on the evaluation engine, not a database access-mode declaration. Changes to the
PMR after a session has been initiated do not affect that session's disposition.

**"Predecessor context digest"** — as used in the claims, refers to the cryptographic hash
of the most recently completed session state record or recovery event record in the session
namespace, as defined in §3.2. It is a strict sequential integrity anchor, not a general
session history or a replay-prevention token.

**"Cryptographic authenticator"** — as used in the claims, refers to an HMAC-SHA-256 tag
computed over the NCMSR-CR field set using a session-derived key, as defined in §3.5. It
provides integrity and authenticity assurance bounded to the session.

**Claim dependency summary.** Claims 3–12 and 17–18 depend from claim 1 (system). Claims
13–15 depend from claim 2 (method). Claim 16 claims the CRM embodiment of claim 2. The
independent method claim (2) is substantively parallel to the system claim (1), providing
dual-track coverage. Counsel should confirm that no unintended scope limitation passes
between the two tracks during prosecution.

**Known §101 prosecution risk.** The NCMSR-CR is a concrete data structure embedded in a
bitstream header — not an abstract idea. The constraint evaluation is a specific ordered
traversal of a specific data structure with specific output states. Counsel should prepare
a step-2B argument asserting that the concrete bitstream integration and the stream-header
enforcement boundary constitute a practical application that improves codec session governance.

*(Claims 17–18 appear in the Claims section above.)*
