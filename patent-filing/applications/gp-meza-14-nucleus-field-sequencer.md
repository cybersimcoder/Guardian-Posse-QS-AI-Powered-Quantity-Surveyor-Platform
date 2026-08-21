# Non-Provisional Utility Application Draft — GP-MEZA-14
# Nucleus Codec Sovereignty Chain — Patent 2 of 4

**Internal docket:** GP-MEZA-14
**Chain:** Nucleus Codec Sovereignty (GP-MEZA-13 through GP-MEZA-16)
**Status:** In preparation — not filed — counsel review required before any filing or public disclosure
**Inventor:** James Collins
**Applicant / proposed assignee:** Guardian Posse, LLC
**Entity posture:** Small entity — counsel must verify before filing

> This document is a full non-provisional quality specification drafted for attorney review
> prior to filing. It is not a legal opinion, patentability determination, freedom-to-operate
> analysis, or filing receipt. Do not use "Patent Pending"
> for this docket until a corresponding application is actually filed.
>
> **IP boundary.** All Nucleus references are limited to GP-owned compression implementations.
> No AtomBeam, NeurPac, or third-party codec technology is incorporated. "Compression,"
> "field scheduling," and "transport window" refer to GP's internally developed Nucleus codec
> and its governed evidence transport layer.
>
> **Chain relationship.** This application (GP-MEZA-14) receives the Nucleus Codec Mode
> Selection Receipt (NCMSR-CR) produced by GP-MEZA-13 as a required context input. It
> produces a Nucleus Compression Field Sequence Receipt (NCFSR-CR) and one Nucleus
> Compression Loss Receipt (NCLR-CR) per field that could not be accommodated within the
> transport window. NCFSR-CR and the set of NCLR-CRs are required verification inputs for
> the Multi-Node Nucleus Compression Acceptance Gate (GP-MEZA-16). Confirm cross-reference
> scope with counsel before filing.

---

## Filing checklist

- [ ] Counsel reviewed title, inventorship, ownership, and public-disclosure history
- [ ] PART A specification finalized and converted to USPTO-acceptable DOCX
- [ ] PART B drawing PDF reviewed against specification figure-by-figure
- [ ] PART C Application Data Sheet completed with verified inventor and applicant data
- [ ] Entity status verified and documented
- [ ] Inventor declaration signed with title matching PART A exactly
- [ ] Prior-art search completed and IDS prepared
- [ ] Cross-reference overlap with GP-MEZA-13 (NCMSR-CR dependency) and GP-MEZA-16 (NCFSR-CR + NCLR-CR inputs) reviewed by counsel
- [ ] Filing fees calculated and payment method confirmed
- [ ] Actual filing receipt saved and patent.ts status updated

---

## PART A — SPECIFICATION

### Title of the Invention

EVIDENCE-PRIORITY FIELD SEQUENCER FOR NUCLEUS-COMPRESSED TRANSPORT WITH PER-FIELD SEQUENCE RECEIPT AND LOSS DISCLOSURE FOR GOVERNED EVIDENCE PIPELINES

### Cross-Reference to Related Applications

This application may cross-reference the concurrently or previously filed applications directed
to the Nucleus Compression Mode Selection Gate (GP-MEZA-13), the Nucleus Codebook Divergence
Detection and Bounded Recovery Gate (GP-MEZA-15), the Multi-Node Nucleus Compression Acceptance
Gate (GP-MEZA-16), the Nucleus Codec Attestation suite (GP-NP-58 / FAM-NCA), and the
Compression-Aware Evidence Priority Transport (prior MEZA candidate). The NCMSR-CR from
GP-MEZA-13 is a required context input to the intake boundary of this application. The
NCFSR-CR and per-field NCLR-CRs produced by this application are required verification
inputs for GP-MEZA-16. Confirm cross-reference scope and double-patenting risk with counsel.

### Statement Regarding Federally Sponsored Research or Development

Not applicable based on information available at drafting. Counsel should confirm before filing.

### Background

**Field.** The present disclosure relates to evidence data transport over constrained
communication links, and more particularly to a field sequencer that schedules evidence
fields into an ordered sequence of Nucleus compression windows according to a declared
priority manifest, issues a per-session Nucleus Compression Field Sequence Receipt (NCFSR-CR)
attesting the scheduled order and compression window assignments, and issues a per-field
Nucleus Compression Loss Receipt (NCLR-CR) for each field that cannot be accommodated within
the transport window rather than silently discarding or degrading the field.

**The problem.** An evidence pipeline that compresses a structured evidence payload using
Nucleus and transmits it over a constrained communication link — a bandwidth-limited local
area network segment, an offline-capable USB or serial transport, or a sovereign Pi relay
with a declared throughput ceiling — faces the following specific technical failure modes
when field scheduling is ungoverned:

*Failure mode 1 — silent field loss.* When a Nucleus compression window fills before all
evidence fields have been accommodated, a naive implementation silently drops lower-priority
fields from the compressed payload. The receiving system cannot distinguish between a payload
that was always intended to contain only the fields present and a payload that was truncated
due to a transport window overflow. An auditor examining the received payload cannot determine
whether missing fields were intentionally excluded, lost in transit, or dropped by an
ungoverned scheduler.

*Failure mode 2 — priority inversion.* Without a formal priority manifest, a field encoder
may order evidence fields by the sequence in which they were generated, by their raw size, or
by an implementation-internal heuristic that has no correspondence to the declared operational
significance of each field. A HIGH_CONSEQUENCE compliance attestation field may be silently
deferred behind a STANDARD telemetry field because the telemetry field happened to be ready
for encoding first.

*Failure mode 3 — no verifiable sequence record.* A downstream system — a receiving relay,
a multi-node acceptance gate, or a human auditor — that receives a Nucleus-compressed
evidence payload has no mechanism to verify the sequence in which fields were scheduled
without re-running the full encoding process from the original field data. Without a
cryptographically sealed receipt that attests the schedule, the sequence is an assertion
of the encoder implementation rather than a verifiable record.

*Failure mode 4 — loss disclosure gap at the acceptance boundary.* The Multi-Node Nucleus
Compression Acceptance Gate (GP-MEZA-16) must verify that a compressed evidence payload
is complete before authorizing acceptance. Without a per-field loss receipt for every field
that was excluded from the transport window, the acceptance gate cannot distinguish between
a payload that was declared complete by the sender and a payload that silently dropped fields.
A missing NCLR-CR for an excluded field leaves the acceptance gate without the information
needed to decide whether the exclusion was authorized.

*Failure mode 5 — manifest drift.* If the priority manifest used by the field sequencer at
encoding time differs from the manifest that a downstream system expects — because the
manifest was updated between encoding and receipt, or because two different manifest versions
are in use in different parts of the pipeline — the sequence order in the received payload
may not correspond to the declared priority order, but neither the encoder nor the decoder
has a receipt that would reveal the manifest version used.

### Brief Summary of the Invention

The disclosed system provides a Nucleus Evidence-Priority Field Sequencer that receives a
structured evidence payload and a Priority Manifest — a signed, versioned list of field
identifiers and their assigned priority classes — together with the Nucleus Codec Mode
Selection Receipt (NCMSR-CR) from the current session's mode selection gate, and schedules
each field into an ordered sequence of Nucleus compression window slots.

The sequencer evaluates each field against the declared Priority Manifest in descending
priority order and assigns each field to the earliest compression window slot whose remaining
capacity can accommodate the field's encoded size under the selected Nucleus mode. When a
field cannot be accommodated in any remaining window slot within the declared transport budget,
the sequencer issues a Nucleus Compression Loss Receipt (NCLR-CR) for that field, recording
the field identifier, its assigned priority class, its encoded size, the reason for exclusion
(WINDOW_FULL, BUDGET_EXCEEDED, or PRIORITY_CEILING_EXCEEDED), and a cryptographic reference
to the Priority Manifest version in force.

At the conclusion of scheduling, the sequencer issues a Nucleus Compression Field Sequence
Receipt (NCFSR-CR) attesting: the Priority Manifest version, the ordered list of
(field identifier, window slot, encoded size, priority class) tuples for all accommodated
fields, the set of NCLR-CR identifiers for all excluded fields, the NCMSR-CR identifier and
session identifier inherited from the mode selection gate, and a cryptographic seal. The
NCFSR-CR and the set of NCLR-CRs are made available to the Multi-Node Nucleus Compression
Acceptance Gate (GP-MEZA-16) as required verification inputs.

### Brief Description of the Several Views of the Drawing

FIG. 1 is a block diagram of the Evidence-Priority Field Sequencer, showing the Priority
Manifest Intake, the NCMSR-CR Context Verifier, the Field Queue, the Window Slot Allocator,
the NCLR-CR Issuer (per-field), the NCFSR-CR Assembler, and the output interfaces to the
Nucleus encoder and to GP-MEZA-16.

FIG. 2 is a flowchart of the sequencer operation, showing the ordered steps from Priority
Manifest and evidence payload intake through context verification, priority-ordered field
scheduling, per-field window allocation, NCLR-CR issuance for excluded fields, NCFSR-CR
assembly, and output. Decision branches are labeled for WINDOW_FULL, BUDGET_EXCEEDED,
PRIORITY_CEILING_EXCEEDED, MANIFEST_VERSION_MISMATCH, and CONTEXT_INVALID.

FIG. 3 is a data-flow diagram showing the typed handoff from GP-MEZA-13 (providing NCMSR-CR)
through GP-MEZA-14 (producing NCFSR-CR + NCLR-CR set) to GP-MEZA-16 (consuming NCFSR-CR
and NCLR-CR set as required acceptance gate inputs), illustrating the chain-wide evidence
transport governance architecture.

### Detailed Description of the Invention

#### 3.1 System components and data structures

**3.1.1 Priority Manifest (PM).** The PM is a signed, versioned document listing, for each
evidence field in the current pipeline: (a) a field identifier — a stable, pipeline-scoped
string; (b) a priority class from the ordered set {HIGH_CONSEQUENCE, STANDARD, OPERATIONAL}
(HIGH_CONSEQUENCE fields must be scheduled before STANDARD fields, which must be scheduled
before OPERATIONAL fields, within the same window budget); (c) a maximum encoded size in
bytes — the worst-case encoded size of the field under the selected Nucleus mode; and (d) an
exclusion policy — either MUST_INCLUDE (the payload may not be transmitted without this field;
if the field cannot be accommodated, the session fails rather than proceeds without it) or
MAY_EXCLUDE (the field may be excluded and an NCLR-CR issued for it).

The PM carries a manifest version identifier — a monotonically advancing integer — and is
signed by an operator-controlled key. The sequencer verifies the PM signature before use and
records the manifest version in every NCFSR-CR it produces.

**3.1.2 NCMSR-CR Context Verifier.** The sequencer's intake boundary requires a valid NCMSR-CR
from the current session's mode selection gate (GP-MEZA-13). The Context Verifier checks that
the NCMSR-CR authenticator is valid, that the session identifier in the NCMSR-CR matches the
session identifier in the current Field Sequencer invocation, and that the NCMSR-CR disposition
is SELECTED or FALLBACK_SELECTED. A missing, invalid, or session-mismatched NCMSR-CR causes
the sequencer to terminate with CONTEXT_INVALID before scheduling any field.

**3.1.3 Field Queue.** The Field Queue receives the structured evidence payload and sorts the
fields into descending priority order: all HIGH_CONSEQUENCE fields first (in the order they
appear in the Priority Manifest), then all STANDARD fields, then all OPERATIONAL fields.
Within a priority class, fields with MUST_INCLUDE exclusion policies are placed before fields
with MAY_EXCLUDE exclusion policies. The Field Queue does not alter field content.

**3.1.4 Window Slot Allocator (WSA).** The WSA maintains a model of the available compression
window budget, expressed as the number of bytes available in the current transport session
under the selected Nucleus mode. For each field dequeued from the Field Queue in priority
order, the WSA determines whether the field's maximum encoded size can be accommodated within
the remaining window budget. If yes, the WSA allocates a window slot, decrements the
remaining budget, and assigns the field to the next ordered slot. If no, the WSA evaluates
the field's exclusion policy: a MUST_INCLUDE field that cannot be accommodated causes the
sequencer to terminate with BUDGET_EXCEEDED before issuing any NCFSR-CR; a MAY_EXCLUDE field
that cannot be accommodated is passed to the NCLR-CR Issuer.

**3.1.5 NCLR-CR Issuer.** For each MAY_EXCLUDE field that the WSA cannot accommodate, the
NCLR-CR Issuer constructs a Nucleus Compression Loss Receipt (NCLR-CR) with the following
fields: (a) receipt identifier — 128-bit random value; (b) session identifier; (c) field
identifier; (d) assigned priority class from the Priority Manifest; (e) maximum encoded
size of the excluded field; (f) exclusion reason: WINDOW_FULL (no slots remain), 
BUDGET_EXCEEDED (a single remaining slot cannot accommodate the field), or
PRIORITY_CEILING_EXCEEDED (the field's priority class is below the operator-configured
inclusion threshold for the current session's evidence priority class); (g) Priority Manifest
version; (h) NCMSR-CR identifier; and (i) a cryptographic seal — HMAC-SHA-256 over fields
(a) through (h). Each NCLR-CR is issued immediately when the exclusion decision is made and
is not deferred until NCFSR-CR assembly.

**3.1.6 NCFSR-CR Assembler.** After all fields have been either allocated to window slots or
excluded with an NCLR-CR, the NCFSR-CR Assembler constructs the Nucleus Compression Field
Sequence Receipt with: (a) receipt identifier; (b) session identifier; (c) Priority Manifest
version and manifest signature digest; (d) NCMSR-CR identifier; (e) an ordered list of
(field identifier, window slot index, encoded size, priority class) tuples for all
accommodated fields; (f) the set of NCLR-CR identifiers, in exclusion order, for all excluded
fields; (g) the final window slot count and remaining budget; (h) the issuance timestamp; and
(i) a cryptographic seal — HMAC-SHA-256 over fields (a) through (h). The NCFSR-CR is made
available to the Nucleus encoder to embed in a declared trailer position in the compressed
output, and is separately forwarded to GP-MEZA-16 as a required acceptance gate input.

#### 3.2 Sequencer operation — ordered steps

1. **Receive and validate the Priority Manifest.** The sequencer verifies the PM signature and
   records the manifest version. A PM with an invalid signature or an unrecognized version
   identifier causes termination with MANIFEST_VERSION_MISMATCH.

2. **Invoke the NCMSR-CR Context Verifier.** The sequencer confirms a valid, session-matched
   NCMSR-CR from the current mode selection gate. Failure causes termination with CONTEXT_INVALID.

3. **Receive the structured evidence payload.** The sequencer reads the set of fields to be
   compressed. Each field must carry a field identifier that appears in the Priority Manifest.
   A field with an unrecognized identifier is treated as OPERATIONAL priority with MAY_EXCLUDE
   policy unless the PM specifies otherwise.

4. **Populate and sort the Field Queue.** Fields are sorted into descending priority order as
   described in §3.1.3.

5. **Execute window slot allocation.** For each field in the Field Queue, the WSA allocates a
   window slot or triggers NCLR-CR issuance, as described in §3.1.4 and §3.1.5. A
   MUST_INCLUDE field that cannot be accommodated causes immediate termination with
   BUDGET_EXCEEDED; no NCFSR-CR is issued.

6. **Issue NCLR-CRs for excluded fields.** For each excluded MAY_EXCLUDE field, the NCLR-CR
   Issuer constructs and seals an NCLR-CR as described in §3.1.5.

7. **Assemble and seal the NCFSR-CR.** The NCFSR-CR Assembler constructs the receipt as
   described in §3.1.6.

8. **Forward outputs.** The sequencer returns the ordered window slot assignment to the Nucleus
   encoder, the NCFSR-CR for embedding in the compressed output trailer, and the set of NCLR-CR
   identifiers and digests to GP-MEZA-16 as required acceptance gate inputs.

#### 3.3 Decoder and acceptance gate interaction

A Nucleus decoder that receives a compressed payload governed by this sequencer reads the
NCFSR-CR from the declared trailer position and verifies its authenticator. The decoder may
use the ordered field list in the NCFSR-CR to confirm that each expected field is present
at the declared window slot and to identify any fields whose identifiers appear in the
NCLR-CR set. A decoder that finds a field absent from the payload but absent from the
NCLR-CR set must treat the payload as corrupted rather than as a governed loss.

The Multi-Node Nucleus Compression Acceptance Gate (GP-MEZA-16) requires, as its intake
condition, a valid NCFSR-CR from the current session and the complete set of NCLR-CRs
corresponding to all excluded fields. The acceptance gate verifies that every field in the
Priority Manifest is accounted for — either in the NCFSR-CR's ordered field list or in
the NCLR-CR set — before proceeding to node-level verification.

#### 3.4 Worked embodiment — CMMC evidence export under link constraint

A sovereign field node preparing a CMMC Level 2 evidence export has 23 evidence fields grouped
by priority: 6 HIGH_CONSEQUENCE fields (access control policy, encryption key evidence,
incident log, audit trail, configuration baseline, and control execution receipts) with
MUST_INCLUDE policy; 11 STANDARD fields (telemetry snapshots, assessment notes, and
training records) with MAY_EXCLUDE policy; and 6 OPERATIONAL fields (system health
counters and scheduler logs) with MAY_EXCLUDE policy.

The transport window supports 180 kB at HUFFMAN_MODE (per the NCMSR-CR from GP-MEZA-13).
The Field Queue places the 6 HIGH_CONSEQUENCE MUST_INCLUDE fields first. Their aggregate
encoded size is 72 kB, accommodated in slots 1–6. The 11 STANDARD fields total 130 kB
encoded; slots 7–15 accommodate 108 kB of them (9 fields); the remaining 2 STANDARD fields
(22 kB total) receive NCLR-CRs with exclusion reason WINDOW_FULL. All 6 OPERATIONAL fields
receive NCLR-CRs with exclusion reason PRIORITY_CEILING_EXCEEDED (the current session's
evidence priority class is HIGH_CONSEQUENCE, and OPERATIONAL fields are below the
operator-configured inclusion threshold).

The NCFSR-CR is assembled with 15 ordered-field tuples and 8 NCLR-CR identifiers. The
acceptance gate (GP-MEZA-16) receives the NCFSR-CR and all 8 NCLR-CRs and confirms that
all 23 Priority Manifest entries are accounted for.

#### 3.5 Scope limits and honest posture

This disclosure covers evidence field scheduling governance for Nucleus-compressed transport.
It does not govern mode selection (GP-MEZA-13), codebook integrity (GP-MEZA-15), or
multi-node acceptance (GP-MEZA-16). No AtomBeam or NeurPac technology is incorporated.
HMAC-SHA-256 and sorting algorithms are supporting elements, not claimed as novel.
The NCLR-CR mechanism makes loss visible; it does not itself guarantee delivery or recovery.

---

### Claims

**Claim 1.** A computer-implemented system for evidence-priority field sequencing in a
Nucleus-compressed transport session, comprising:
a Priority Manifest intake configured to receive a signed, versioned Priority Manifest
assigning to each evidence field a field identifier, a priority class from an ordered
priority enumeration, a maximum encoded size, and an exclusion policy of either MUST_INCLUDE
or MAY_EXCLUDE;
a Nucleus Codec Mode Selection Receipt context verifier configured to verify that a valid
Nucleus Codec Mode Selection Receipt (NCMSR-CR) exists for the current session, that its
cryptographic authenticator is valid, and that its session identifier matches the current
field sequencer invocation, and to terminate the sequencer with a CONTEXT_INVALID state
when any of those conditions is not satisfied;
a Field Queue configured to receive a structured evidence payload and to sort fields into
a descending priority sequence according to the Priority Manifest, placing MUST_INCLUDE
fields before MAY_EXCLUDE fields within each priority class;
a Window Slot Allocator configured to traverse the Field Queue in priority order, to allocate
each field to a window slot when the field's maximum encoded size is within the remaining
transport window budget, and to identify each field that cannot be accommodated;
a Nucleus Compression Loss Receipt issuer configured, for each MAY_EXCLUDE field that the
Window Slot Allocator cannot accommodate, to construct a Nucleus Compression Loss Receipt
(NCLR-CR) binding the field identifier, priority class, maximum encoded size, exclusion
reason, Priority Manifest version, and NCMSR-CR identifier, sealed with a cryptographic
authenticator; and
a Nucleus Compression Field Sequence Receipt assembler configured, after all fields have
been allocated or excluded, to construct a Nucleus Compression Field Sequence Receipt
(NCFSR-CR) binding the Priority Manifest version and signature digest, the NCMSR-CR
identifier, the ordered list of accommodated field tuples, the set of NCLR-CR identifiers,
and the issuance timestamp, sealed with a cryptographic authenticator;
wherein the sequencer terminates with a BUDGET_EXCEEDED state, without issuing an NCFSR-CR,
when a MUST_INCLUDE field cannot be accommodated within the remaining transport window budget.

**Claim 2.** A computer-implemented method for evidence-priority field sequencing in a
Nucleus-compressed transport session, comprising:
receiving a signed, versioned Priority Manifest and verifying its signature;
verifying that a valid, session-matched Nucleus Codec Mode Selection Receipt (NCMSR-CR)
exists for the current session;
receiving a structured evidence payload and sorting fields into descending priority order
according to the Priority Manifest;
traversing the sorted Field Queue to allocate each field to a window slot within the declared
transport window budget, in priority order;
for each MAY_EXCLUDE field that cannot be accommodated, issuing a Nucleus Compression Loss
Receipt (NCLR-CR) binding the field identifier, priority class, encoded size, exclusion
reason, Priority Manifest version, and NCMSR-CR identifier, sealed with a cryptographic
authenticator;
terminating with a BUDGET_EXCEEDED state when a MUST_INCLUDE field cannot be accommodated;
and
assembling a Nucleus Compression Field Sequence Receipt (NCFSR-CR) binding the Priority
Manifest version, NCMSR-CR identifier, ordered accommodated-field tuples, and NCLR-CR
identifier set, sealed with a cryptographic authenticator;
wherein the NCFSR-CR and the set of NCLR-CRs are forwarded as required verification inputs
to a downstream Multi-Node Nucleus Compression Acceptance Gate.

**Claim 3.** The system of claim 1, wherein the exclusion reason in the NCLR-CR is selected
from WINDOW_FULL, BUDGET_EXCEEDED, and PRIORITY_CEILING_EXCEEDED, and wherein
PRIORITY_CEILING_EXCEEDED is assigned when the field's priority class is below an
operator-configured inclusion threshold for the current session's evidence priority class.

**Claim 4.** The system of claim 1, wherein the NCFSR-CR is additionally embedded at a
declared trailer position in the Nucleus-compressed output, and wherein a Nucleus decoder
is configured to read and verify the NCFSR-CR from the trailer position before delivering
any decompressed field to the application layer.

**Claim 5.** The system of claim 4, wherein the decoder additionally verifies that each field
identifier in the Priority Manifest is accounted for either in the NCFSR-CR's ordered
field list or in the set of NCLR-CR identifiers referenced by the NCFSR-CR, and treats
the payload as corrupted rather than as a governed loss when a field is absent from both.

**Claim 6.** The system of claim 1, wherein the Window Slot Allocator records, for each
allocation decision, the remaining transport window budget before and after allocation,
enabling a post-session verifier to reconstruct the allocation sequence from the NCFSR-CR
without re-running the encoding process.

**Claim 7.** The system of claim 1, wherein the Priority Manifest version identifier in
each NCLR-CR and in the NCFSR-CR enables a verifier to confirm that all receipts in a
session were produced under the same Priority Manifest version, and to flag any session
where NCLR-CRs and the NCFSR-CR carry different manifest versions as a manifest-drift event.

**Claim 8.** The system of claim 1, wherein, when the session's NCMSR-CR bears a
FALLBACK_SELECTED disposition, the Window Slot Allocator adjusts the transport window
budget downward by the fallback delta recorded in the NCMSR-CR before beginning allocation,
ensuring that the field schedule reflects the reduced capacity of the fallback mode rather
than the capacity of the primary mode.

**Claim 9.** The system of claim 1, wherein the NCLR-CR issuer additionally computes and
records an estimated future window budget impact for each excluded field, enabling the
caller to assess whether the excluded fields could be accommodated if a subsequent session
with a larger transport window budget were requested.

**Claim 10.** The system of claim 1, wherein the Multi-Node Nucleus Compression Acceptance
Gate (GP-MEZA-16) is configured to verify, as an intake precondition, that the number of
NCLR-CR identifiers in the NCFSR-CR matches the number of NCLR-CRs presented for
verification, and to refuse acceptance when the counts do not match.

**Claim 11.** The system of claim 1, wherein the Priority Manifest signature is verified
against an operator-provisioned public key, and wherein the sequencer treats a Manifest
whose signature cannot be verified as equivalent to a missing Manifest and terminates with
MANIFEST_VERSION_MISMATCH.

**Claim 12.** The method of claim 2, further comprising, when no NCLR-CRs are issued because
all fields are accommodated within the transport window, recording an explicit COMPLETE
disposition field in the NCFSR-CR, enabling a downstream verifier to distinguish a session
where no fields were excluded from a session where NCLR-CRs exist but were not retrieved.

**Claim 13.** The method of claim 2, further comprising forwarding the NCFSR-CR digest to
the caller as a session-sequence reference, usable by a subsequent field sequencer invocation
as a predecessor context digest to establish session continuity across multiple Nucleus
transport windows.

**Claim 14.** The method of claim 2, wherein the NCLR-CR cryptographic authenticator is
computed as an HMAC-SHA-256 over the NCLR-CR fields using the same session-derived key
used for the NCFSR-CR authenticator, enabling a verifier holding the session key to verify
both receipt types without requiring separate keying material.

**Claim 15.** A non-transitory computer-readable medium storing instructions that, when
executed by a processor, cause the processor to perform the method of claim 2.

**Claim 16.** The system of claim 1, wherein the sequencer maintains, for each version of the
Priority Manifest, a separate field accounting ledger, and wherein the NCFSR-CR identifies the
specific manifest version under which each accommodated field was sequenced, enabling a downstream
auditor to verify that field sequencing occurred under the operator-current manifest version and to
detect retroactive manifest substitution.

**Claim 17.** The system of claim 1, wherein the sequencer enforces a MANIFEST_EXPIRY disposition
if the timestamp in the Priority Manifest's validity window has elapsed before sequencing
completes, preventing evidence transport under an administratively expired field priority policy.

**Claim 18.** The method of claim 2, further comprising, before issuing the NCFSR-CR, verifying
that the set of NCLR-CR identifiers recorded in the NCFSR-CR is complete — meaning that every
field in the Priority Manifest that was not assigned a window slot has a corresponding NCLR-CR
in the set — and terminating with a MANIFEST_ACCOUNTING_ERROR disposition if any manifest field
is unaccounted for, thereby ensuring that no evidence field can be silently dropped without a
sealed loss disclosure.

---

### Abstract of the Disclosure

A computer-implemented Evidence-Priority Field Sequencer receives a signed, versioned Priority
Manifest and a structured evidence payload, verifies a Nucleus Codec Mode Selection Receipt
(NCMSR-CR) from the current session's mode selection gate (GP-MEZA-13), and schedules
evidence fields into ordered Nucleus compression window slots in descending priority order
according to the Priority Manifest. For each MAY_EXCLUDE field that cannot be accommodated
within the declared transport window budget, the sequencer issues a Nucleus Compression Loss
Receipt (NCLR-CR) binding the field identifier, priority class, encoded size, exclusion
reason, Priority Manifest version, and NCMSR-CR identifier, sealed with a cryptographic
authenticator. When a MUST_INCLUDE field cannot be accommodated, the sequencer terminates
with BUDGET_EXCEEDED rather than proceeding without the required field. At the conclusion of
scheduling, the sequencer assembles a Nucleus Compression Field Sequence Receipt (NCFSR-CR)
binding the Priority Manifest version, NCMSR-CR identifier, ordered accommodated-field
tuples, and NCLR-CR identifier set, sealed with a cryptographic authenticator. The NCFSR-CR
and the set of NCLR-CRs are forwarded as required verification inputs to the Multi-Node
Nucleus Compression Acceptance Gate (GP-MEZA-16), ensuring that every field in the Priority
Manifest is accounted for — either accommodated or explicitly disclosed as excluded — before
acceptance is authorized. The disclosure concerns a specific governance mechanism for
Nucleus-compressed evidence transport and does not assert regulatory compliance, certification,
third-party codec ownership, or patentability.

---

## PART B — Drawings

**Total drawing sheets:** 3
**Suggested publication figure:** FIG. 1

FIG. 1 — Block diagram of the Evidence-Priority Field Sequencer, with labeled components:
Priority Manifest Intake, NCMSR-CR Context Verifier, Field Queue, Window Slot Allocator,
NCLR-CR Issuer, NCFSR-CR Assembler, and output interfaces to the Nucleus encoder and to
GP-MEZA-16. Disposition terminal branches labeled CONTEXT_INVALID, MANIFEST_VERSION_MISMATCH,
BUDGET_EXCEEDED (MUST_INCLUDE failure), and COMPLETE.

FIG. 2 — Flowchart of sequencer operation showing the eight ordered steps, with decision
diamonds for NCMSR-CR validity, MUST_INCLUDE field accommodation, and MAY_EXCLUDE field
accommodation, and terminal branches for each disposition state.

FIG. 3 — Data-flow diagram of the Nucleus Codec Sovereignty chain showing the typed handoffs:
GP-MEZA-13 → NCMSR-CR → GP-MEZA-14 → (NCFSR-CR + NCLR-CR set) → GP-MEZA-16, with GP-MEZA-15
providing NCDR-CR as a predecessor condition for new GP-MEZA-13 sessions.

---

## PART C — Application Data Sheet data

- **Title:** EVIDENCE-PRIORITY FIELD SEQUENCER FOR NUCLEUS-COMPRESSED TRANSPORT WITH PER-FIELD SEQUENCE RECEIPT AND LOSS DISCLOSURE FOR GOVERNED EVIDENCE PIPELINES
- **Inventor:** James Collins; mailing address: TODO — counsel to verify
- **Applicant / proposed assignee:** Guardian Posse, LLC; address: TODO — counsel to verify
- **Attorney docket:** GP-MEZA-14
- **Chain docket:** GP-MEZA-13 through GP-MEZA-16 (Nucleus Codec Sovereignty)
- **Domestic benefit claim:** None at this stage; counsel to assess
- **Entity status:** Small entity — counsel must verify
- **Public disclosures known:** None as of drafting; counsel to review
- **Drawing sheets:** 3
- **Suggested publication figure:** FIG. 1

---

## PART D — Non-obviousness and eligibility record

**§101 eligibility.** Counsel should evaluate the concrete implementation: the Priority Manifest
as a signed, versioned data structure with per-field priority and exclusion policy; the Window
Slot Allocator's priority-ordered traversal against a bounded transport window; the NCLR-CR
as a per-field sealed record with a specific exclusion reason enumeration; and the NCFSR-CR
as an ordered-field attestation. The mechanism should not be characterized as merely "sorting
data" or "logging dropped packets," which would present eligibility risk.

**§103 Graham analysis.** Prior art areas: priority-based packet scheduling (DiffServ, RFC 2474);
application-layer data serialization with optional fields (Protocol Buffers, CBOR); lossless
and lossy compression with priority encoding (JPEG 2000 quality layers); evidence log
integrity (RFC 3161 timestamping). Distinguishing hypothesis: no known system combines
(a) a signed, versioned priority manifest, (b) per-field window-slot allocation in strict
priority order for a constrained compression window, (c) per-field sealed loss receipts with
typed exclusion reasons, and (d) a session-level field sequence receipt that accounts for
every manifest entry and is verified by a downstream multi-node acceptance gate. Counsel must
test against a thorough search.

**Disclosure boundary.** No AtomBeam or NeurPac technology incorporated. HMAC-SHA-256 is a
supporting element. Priority sorting algorithms are commodity; the inventive combination is
the governed scheduling-with-loss-disclosure in the Nucleus compression context.

---

## PART E — IDS / prior-art search starter record

Regulatory and standard sources:
- NIST SP 800-171 Rev. 3: https://csrc.nist.gov/pubs/sp/800/171/r3/final
- IETF RFC 2474 (DiffServ): https://www.rfc-editor.org/rfc/rfc2474
- IETF RFC 3161 (timestamp protocol): https://www.rfc-editor.org/rfc/rfc3161

Technical art areas to search:
- Priority-based scheduling in constrained-bandwidth networks (MPLS TE, RSVP)
- Application-layer serialization with optional / required field semantics (Protocol Buffers optional vs. required)
- JPEG 2000 quality layer / progressive encoding for priority-based partial transmission
- Audit log completeness attestation (hash-chained log integrity)
- Prior GP applications GP-NP-56, GP-NP-57, GP-NP-58 for scope delineation
- USPTO CPC H03M 7/00, H04L 47/00 (quality of service / scheduling)

Inventor-identified art: TODO — inventor to provide before IDS preparation.

---

## PART F — Prosecution support notes and claim term definitions

This section provides supplemental guidance for prosecuting counsel. It is not a legal opinion,
does not expand or limit the scope of the claims, and does not constitute a statement to the USPTO.

**"Priority Manifest"** — as used in the claims, refers to the signed, versioned data structure
defined in §3.2, listing each evidence field with its priority class (MUST_INCLUDE or
MAY_EXCLUDE), its encoded size estimate, and its field identifier. The Priority Manifest is
operator-provisioned and read-only at sequencing time. An unsigned or unversioned field list
does not meet this limitation.

**"Window Slot Allocator"** — as used in the claims, refers to the component that assigns
specific positions in the Nucleus compression window to accommodated evidence fields in strict
descending priority order, as defined in §3.4. "Strict descending priority order" requires
that no MAY_EXCLUDE field receives a window slot before all MUST_INCLUDE fields have been
either accommodated or determined to cause BUDGET_EXCEEDED. The Allocator is not a general
scheduling engine; it operates on the Nucleus compression window's bounded slot space.

**"Nucleus Compression Loss Receipt" (NCLR-CR)** — as used in the claims, refers to the per-field
sealed record defined in §3.5, issued for each MAY_EXCLUDE field that cannot be accommodated
within the transport window budget. The NCLR-CR binds the field identifier, priority class,
encoded size, exclusion reason enumeration value, Priority Manifest version, and NCMSR-CR
identifier. Each NCLR-CR is independently verifiable. Absence of an NCLR-CR for an excluded
field is a protocol violation, not a permitted omission.

**"Nucleus Compression Field Sequence Receipt" (NCFSR-CR)** — as used in the claims, refers to
the session-level sealed record defined in §3.6, assembling the complete accounting: ordered
accommodated-field tuples and the full NCLR-CR identifier set. The NCFSR-CR is the typed output
consumed by GP-MEZA-16 as a required intake receipt.

**Claim dependency summary.** Claims 3–12 depend from claim 1 (system). Claims 13–14 depend
from claim 2 (method). Claim 15 claims the CRM embodiment of claim 2. Independent claims 1
and 2 are substantively parallel and intended to provide dual-track system/method coverage.
Counsel should confirm that no unintended scope narrowing passes between the two tracks.

**Known §101 prosecution risk.** The Priority Manifest is a signed, versioned data structure with
specific fields — not merely "sorting" or "filtering" data. The per-field NCLR-CR is a concrete
sealed record with a specific exclusion-reason enumeration; it is not an abstract log entry.
Counsel should prepare a step-2B argument centered on the concrete evidence-transport governance
mechanism and the typed handoff to the downstream acceptance gate (GP-MEZA-16), which constitutes
a specific, practical improvement to governed evidence pipeline integrity.

**§103 distinguishing analysis.** The closest prior art is likely priority-based packet-drop
mechanisms in network QoS (DiffServ, RSVP). The distinguishing elements are: (a) a signed,
versioned Priority Manifest rather than a DSCP field or queue priority, (b) per-field sealed
loss receipts with typed exclusion reasons rather than counter increments or log lines, and
(c) the NCFSR-CR as a session-level field accounting receipt consumed by a specific downstream
chain gate. No known QoS standard issues a per-dropped-item sealed governance record.

**Additional prior-art references for IDS expansion:**
- Zstandard framing (RFC 8878): selective field inclusion in compression frames
- CBOR (RFC 7049): optional versus required field semantics in structured binary encoding
- RFC 7230/7540 (HTTP/1.1, HTTP/2): mandatory vs. optional header field policies
- CCSDS Space Data Link Protocol: priority-based frame field ordering in constrained-bandwidth links
- ISO/IEC 13818 (MPEG-2 Systems): program-specific information table versioning and mandatory
  presence enforcement — potential prior art on "MUST_INCLUDE" field-level semantics in transport

*(Claims 16–18 appear in the Claims section above.)*
