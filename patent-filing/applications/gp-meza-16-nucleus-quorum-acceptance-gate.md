# Non-Provisional Utility Application Draft — GP-MEZA-16
# Nucleus Codec Sovereignty Chain — Patent 4 of 4

**Internal docket:** GP-MEZA-16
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
> **IP boundary.** All Nucleus references are limited to GP-owned compression implementations.
> No AtomBeam, NeurPac, or third-party codec technology, code, or patent rights are incorporated.
>
> **Chain position.** This application (GP-MEZA-16) is the terminal gate in the Nucleus Codec
> Sovereignty chain. It receives as required intake inputs: the Nucleus Codec Mode Selection
> Receipt (NCMSR-CR) from GP-MEZA-13, the Nucleus Compression Field Sequence Receipt
> (NCFSR-CR) from GP-MEZA-14, and the complete set of Nucleus Compression Loss Receipts
> (NCLR-CRs) from GP-MEZA-14. It produces a Nucleus Quorum Acceptance Receipt (NCQA-CR)
> as the chain's terminal governance record for high-consequence Nucleus-compressed payloads.

---

## Filing checklist

- [ ] Counsel reviewed title, inventorship, ownership, and public-disclosure history
- [ ] PART A specification finalized and converted to USPTO-acceptable DOCX
- [ ] PART B drawing PDF reviewed against specification figure-by-figure
- [ ] PART C Application Data Sheet completed with verified inventor and applicant data
- [ ] Entity status verified and documented
- [ ] Inventor declaration signed with title matching PART A exactly
- [ ] Prior-art search completed and IDS prepared
- [ ] Cross-reference overlap with GP-MEZA-13 (NCMSR-CR), GP-MEZA-14 (NCFSR-CR / NCLR-CRs), GP-NP-58 (Nucleus attestation), and GP-MEZA-16's use as terminal acceptance gate reviewed by counsel
- [ ] Filing fees calculated and payment method confirmed
- [ ] Actual filing receipt saved and patent.ts status updated

---

## PART A — SPECIFICATION

### Title of the Invention

MULTI-NODE NUCLEUS COMPRESSION ACCEPTANCE GATE WITH BOUNDED QUORUM VERIFICATION RECEIPT FOR HIGH-CONSEQUENCE GOVERNED PAYLOADS

### Cross-Reference to Related Applications

This application may cross-reference the concurrently or previously filed applications directed
to the Nucleus Compression Mode Selection Gate (GP-MEZA-13), the Evidence-Priority Field
Sequencer (GP-MEZA-14), the Nucleus Codebook Divergence Detection and Bounded Recovery Gate
(GP-MEZA-15), and the Nucleus Codec Attestation suite (GP-NP-58 / FAM-NCA). The NCMSR-CR
from GP-MEZA-13, the NCFSR-CR from GP-MEZA-14, and the set of NCLR-CRs from GP-MEZA-14
are required inputs to the intake boundary of this application. Confirm cross-reference scope
and overlap with counsel before filing.

### Statement Regarding Federally Sponsored Research or Development

Not applicable based on information available at drafting. Counsel to confirm before filing.

### Background

**Field.** The present disclosure relates to multi-node verification of compressed evidence
payloads, and more particularly to a gate that requires a bounded quorum of GP-controlled
verification nodes to each independently verify a Nucleus-compressed high-consequence payload
against a declared receipt set — comprising the mode selection receipt (NCMSR-CR), the field
sequence receipt (NCFSR-CR), and all per-field loss receipts (NCLR-CRs) — and to each issue
a sealed Node Verification Receipt (NCNVR-CR), before a collector assembles the verified
responses into a terminal Nucleus Quorum Acceptance Receipt (NCQA-CR) that authorizes
acceptance of the payload.

**The problem.** A Nucleus-compressed evidence payload whose encoding was governed by
GP-MEZA-13 (mode selection), GP-MEZA-14 (field sequencing), and optionally GP-MEZA-15
(codebook recovery) carries a chain of receipts attesting those governance steps. However,
for high-consequence payloads — CMMC control attestations, sovereign audit records,
compliance evidence packages — a single-node acceptance decision introduces the following
specific technical failure modes that are not addressed by the upstream receipt chain alone:

*Failure mode 1 — single-node acceptance compromise.* A single verification node that
accepts a compressed payload controls the entire acceptance decision. If that node is
compromised, misconfigured, or operates under a different version of the Priority Manifest
than the encoder, it may accept a payload that no other node would accept. Because the
acceptance is recorded as a single node's decision, a post-session auditor cannot determine
whether independent verification occurred.

*Failure mode 2 — implicit acceptance of an absent node.* In a multi-node deployment where
acceptance is expected to involve several nodes, the failure of one node to respond is
sometimes treated as an implicit agreement — the absent node is counted as an approving
vote because it raised no objection. A gate that treats silence as approval allows the
quorum threshold to be satisfied by fewer nodes than declared, without any record that the
quorum was incomplete.

*Failure mode 3 — receipt set incompleteness invisible at acceptance.* The upstream receipt
chain (NCMSR-CR + NCFSR-CR + NCLR-CRs) accounts for the mode selection and field scheduling
decisions, but a single accepting node may not verify that the receipt set is complete — that
every Priority Manifest field is accounted for in either the NCFSR-CR or an NCLR-CR. Without
per-node receipt-completeness verification, a payload that was assembled with an incomplete
receipt set can be accepted without any node having confirmed completeness.

*Failure mode 4 — node-level disagreement discarded.* When multiple nodes independently
verify a payload, their individual results may differ: one node may find the NCMSR-CR
authenticator valid while another, operating with a different session key, may be unable
to verify it. A collector that proceeds to acceptance by counting only approving nodes,
without preserving each node's individual result and reason, discards the disagreement
signal and prevents a post-session auditor from determining that verification was
inconsistent across the quorum.

*Failure mode 5 — quorum rule not declared in advance.* A quorum rule that is determined
after the fact — for example, "we'll accept if 3 out of 5 nodes approved" chosen only after
seeing how many nodes actually responded — is indistinguishable from a quorum rule that was
declared in advance. Without a declared quorum rule bound to the acceptance request before
any node verifies, the claimed quorum cannot be independently verified.

### Brief Summary of the Invention

The disclosed system provides a Multi-Node Nucleus Compression Acceptance Gate that receives
a high-consequence Nucleus-compressed payload together with a Verification Request carrying
a declared Quorum Rule — specifying the minimum number of approving nodes (M) from the
total set of participating nodes (N) required for acceptance — before any node verification
begins.

The gate distributes the payload, the Quorum Rule, and the receipt set (NCMSR-CR, NCFSR-CR,
and all NCLR-CRs) to the N participating verification nodes. Each node independently
performs the following checks: (a) the NCMSR-CR authenticator is valid and the mode
identifier matches the stream format marker; (b) the NCFSR-CR authenticator is valid and
its NCMSR-CR identifier matches the session's NCMSR-CR identifier; (c) the set of NCLR-CR
identifiers in the NCFSR-CR matches the set of NCLR-CRs provided, with no NCLR-CR present
that is not referenced in the NCFSR-CR and no NCFSR-CR reference that lacks a corresponding
NCLR-CR; (d) every Priority Manifest field is accounted for in either the NCFSR-CR's
ordered field list or the NCLR-CR set; and (e) the payload's Nucleus stream-header NCMSR-CR
matches the NCMSR-CR in the receipt set.

Each node issues a sealed Node Verification Receipt (NCNVR-CR) recording its node identifier,
the session identifier, the Quorum Rule, its check results for each of the five verification
dimensions, its overall disposition (NODE_APPROVED or NODE_REJECTED), and its rejection
reasons when applicable. A node that cannot complete all five checks within a declared
timeout issues a TIMEOUT_INCOMPLETE NCNVR-CR.

The collector receives all NCNVR-CRs and evaluates the Quorum Rule. If the count of
NODE_APPROVED NCNVRs is at least M, the gate issues a Nucleus Quorum Acceptance Receipt
(NCQA-CR) recording: the session identifier, the Quorum Rule, the total node count N, the
approving node count, the set of all NCNVR-CR identifiers (including rejected and timed-out
nodes), and a QUORUM_ACCEPTED disposition, sealed. If the approving count is fewer than M,
the gate issues an NCQA-CR with QUORUM_FAILED disposition and preserves all NCNVR-CRs.
The NCQA-CR is the terminal governance record for the payload.

### Brief Description of the Several Views of the Drawing

FIG. 1 is a block diagram of the Multi-Node Nucleus Compression Acceptance Gate, showing
the Verification Request Intake (with Quorum Rule), the Receipt Set Verifier, the Node
Distributor, the set of N Verification Nodes (each with its five-check verification engine
and NCNVR-CR Issuer), the Collector, and the NCQA-CR Assembler.

FIG. 2 is a flowchart of the gate operation, showing the ordered steps from Verification
Request intake through Quorum Rule declaration validation, receipt set completeness
pre-check, node distribution, per-node verification and NCNVR-CR issuance, collector
quorum evaluation, and NCQA-CR issuance, with terminal branches for QUORUM_ACCEPTED,
QUORUM_FAILED, RECEIPT_SET_INCOMPLETE, and INTAKE_REJECTED.

FIG. 3 is a full Nucleus Codec Sovereignty chain diagram showing all four patents and
their receipt handoffs: GP-MEZA-13 producing NCMSR-CR, GP-MEZA-14 producing NCFSR-CR
and NCLR-CRs, GP-MEZA-15 producing NCDR-CR (as a GP-MEZA-13 predecessor condition
after recovery), and GP-MEZA-16 consuming all prior receipts to produce the terminal NCQA-CR.

### Detailed Description of the Invention

#### 3.1 System components and data structures

**3.1.1 Verification Request (VR).** The VR is the authoritative intake object. It carries:
(a) a session identifier matching the session whose payload is to be accepted; (b) a Quorum
Rule specifying N (total participating nodes) and M (minimum approving nodes, where 1 ≤ M ≤ N);
(c) a node timeout in seconds; (d) the Nucleus-compressed payload or a content-addressed
reference to it; (e) the NCMSR-CR for the session; (f) the NCFSR-CR for the session; and
(g) the complete set of NCLR-CRs referenced by the NCFSR-CR. A VR missing any required
field, or whose NCMSR-CR, NCFSR-CR, or any referenced NCLR-CR cannot be authenticated, is
rejected with INTAKE_REJECTED before any node receives a verification task.

**3.1.2 Receipt Set Pre-Checker.** Before distributing the VR to nodes, the gate performs
a structural pre-check: (a) the NCMSR-CR authenticator is syntactically valid (not yet
verified against the session key, which is a per-node responsibility); (b) the NCFSR-CR
references the same session identifier as the NCMSR-CR; (c) the number of NCLR-CRs
provided matches the number of NCLR-CR identifiers in the NCFSR-CR; and (d) no NCLR-CR
references a field identifier absent from the Priority Manifest. A failure in any of these
pre-checks causes RECEIPT_SET_INCOMPLETE termination before any node receives a task.

**3.1.3 Node Distributor.** The Node Distributor transmits the verification task to each
of the N participating verification nodes. Each task package contains: the session identifier,
the Quorum Rule, the node timeout, the payload reference, and the full receipt set. The
Distributor does not reveal the results of other nodes' verifications to any node before
that node has submitted its NCNVR-CR.

**3.1.4 Verification Node (per-node).** Each verification node independently performs
the following five checks:

Check 1 — NCMSR-CR Authenticity and Mode Match: The node verifies the NCMSR-CR
cryptographic authenticator using its copy of the session-derived key. The node confirms
that the selected mode identifier in the NCMSR-CR matches the Nucleus stream format marker
in the payload header.

Check 2 — NCFSR-CR Authenticity and Session Linkage: The node verifies the NCFSR-CR
cryptographic authenticator and confirms that the NCMSR-CR identifier in the NCFSR-CR
matches the NCMSR-CR identifier in the receipt set.

Check 3 — NCLR-CR Set Completeness: The node confirms that the set of NCLR-CR identifiers
referenced in the NCFSR-CR exactly matches the set of NCLR-CRs in the task package — no
extra NCLR-CRs and no missing NCLR-CRs. The node verifies the authenticator of each NCLR-CR.

Check 4 — Priority Manifest Coverage: The node confirms that every field identifier in
the Priority Manifest version referenced by the NCFSR-CR appears in either the NCFSR-CR's
ordered field list or the NCLR-CR set.

Check 5 — Payload Header NCMSR-CR Binding: The node reads the NCMSR-CR embedded in the
Nucleus stream header of the payload and confirms that its receipt identifier and authenticator
match the NCMSR-CR in the receipt set.

Each check produces an independent PASS or FAIL result with a reason code. A node that
cannot complete all five checks within the declared timeout issues an NCNVR-CR with
disposition TIMEOUT_INCOMPLETE and records which checks were completed and which were not.

**3.1.5 NCNVR-CR Issuer (per-node).** After completing all five checks (or upon timeout),
each node issues a Node Verification Receipt (NCNVR-CR) with: (a) receipt identifier;
(b) node identifier — a stable, operator-assigned identifier for the verification node;
(c) session identifier; (d) Quorum Rule; (e) check results for each of the five verification
dimensions, each with a PASS, FAIL, or NOT_COMPLETED result and a reason code; (f) overall
disposition: NODE_APPROVED (all five checks PASS), NODE_REJECTED (at least one check FAIL),
or TIMEOUT_INCOMPLETE; (g) issuance timestamp; and (h) a cryptographic seal — HMAC-SHA-256
over fields (a) through (g) using the node's operator-provisioned node key.

**3.1.6 Collector.** The Collector receives NCNVR-CRs from nodes as they arrive and
evaluates the Quorum Rule after either: (a) all N nodes have submitted an NCNVR-CR; or
(b) it is mathematically impossible for the remaining unsubmitted nodes to bring the
approving count to M (early termination). The Collector counts NCNVR-CRs with NODE_APPROVED
disposition as approving votes. TIMEOUT_INCOMPLETE NCNVR-CRs are counted as non-approving.
NODE_REJECTED NCNVR-CRs are counted as non-approving.

**3.1.7 NCQA-CR Assembler.** After Collector evaluation, the Assembler constructs the
Nucleus Quorum Acceptance Receipt (NCQA-CR) with: (a) receipt identifier; (b) session
identifier; (c) Quorum Rule (N and M); (d) total nodes N; (e) approving node count; (f)
set of all NCNVR-CR identifiers, partitioned into approved, rejected, and timed-out subsets;
(g) overall disposition: QUORUM_ACCEPTED when the approving count ≥ M, QUORUM_FAILED
otherwise; (h) issuance timestamp; and (i) a cryptographic seal — HMAC-SHA-256 over fields
(a) through (h) using the collector's operator-provisioned key. The NCQA-CR is the terminal
governance record for the payload and is stored in the append-only session namespace store.

#### 3.2 Gate operation — ordered steps

1. **Receive and validate the Verification Request.** Confirm all required fields, authenticate
   the receipt set authenticators structurally, and check the Quorum Rule validity (1 ≤ M ≤ N).
   Reject with INTAKE_REJECTED on failure.

2. **Receipt Set Pre-Check.** Perform the structural pre-check described in §3.1.2. Terminate
   with RECEIPT_SET_INCOMPLETE on failure.

3. **Distribute verification tasks.** The Node Distributor transmits the task package to each
   of the N nodes without revealing other nodes' results.

4. **Per-node verification.** Each node independently executes Checks 1 through 5 and issues
   its NCNVR-CR.

5. **Collector evaluation.** The Collector accumulates NCNVR-CRs and evaluates the Quorum Rule
   using the early-termination logic.

6. **NCQA-CR assembly.** The Assembler constructs and seals the NCQA-CR.

7. **Return the NCQA-CR.** The caller receives the NCQA-CR with its disposition, the full set
   of NCNVR-CR identifiers, and the NCQA-CR digest for downstream reference.

#### 3.3 Quorum Rule enforcement invariants

The gate enforces the following invariants that the Quorum Rule cannot override:

*Invariant 1 — No silent acceptance of absence.* A node that does not respond within the
declared timeout is always counted as non-approving. The Quorum Rule may not be configured
to count silence as approval.

*Invariant 2 — No retroactive Quorum Rule adjustment.* The Quorum Rule is declared in the
Verification Request before any node receives a task. The gate refuses a request to change
the Quorum Rule after node distribution has begun.

*Invariant 3 — All NCNVR-CRs preserved regardless of disposition.* The NCQA-CR references
every NCNVR-CR issued, including REJECTED and TIMEOUT_INCOMPLETE receipts. The gate does
not discard minority-view NCNVR-CRs from the record.

*Invariant 4 — QUORUM_FAILED is a terminal state, not a retry trigger.* A QUORUM_FAILED
NCQA-CR is stored in the append-only store. A new acceptance attempt requires a new
Verification Request with a new session identifier, a new receipt set, and a new Quorum Rule.
The gate does not re-use NCNVR-CRs from a QUORUM_FAILED session.

#### 3.4 Worked embodiment — 3-of-5 acceptance for a CMMC evidence export

A sovereign operations center prepares a Nucleus-compressed CMMC Level 2 evidence export.
The Verification Request specifies N=5 (5 participating Pi relay verification nodes) and M=3
(minimum 3 NODE_APPROVED votes). The receipt set contains: NCMSR-CR (HUFFMAN_MODE, SELECTED),
NCFSR-CR (15 ordered field tuples, 8 NCLR-CR identifiers), and 8 NCLR-CRs.

The Receipt Set Pre-Checker confirms: 8 NCLR-CRs provided, 8 referenced in NCFSR-CR, all
23 Priority Manifest fields accounted for (15 in NCFSR-CR + 8 in NCLR-CRs). Distribution
proceeds.

Nodes 1, 2, 3, and 4 complete all five checks within the 30-second timeout. Nodes 1, 2, and
3 issue NODE_APPROVED NCNVR-CRs. Node 4 finds that Check 1 fails because its copy of the
session-derived key was derived from a stale context; it issues a NODE_REJECTED NCNVR-CR
with reason NCMSR_AUTH_FAIL on Check 1. Node 5 does not respond within 30 seconds and the
gate issues a TIMEOUT_INCOMPLETE NCNVR-CR on its behalf with NOT_COMPLETED on all five checks.

Collector: approving count = 3 = M. QUORUM_ACCEPTED. The NCQA-CR assembler records N=5,
approving=3, approved subset={Node1, Node2, Node3}, rejected subset={Node4}, timed-out
subset={Node5}, disposition=QUORUM_ACCEPTED. Node 4's rejection reason NCMSR_AUTH_FAIL and
Node 5's timeout are preserved in the NCQA-CR's NCNVR-CR reference set for auditor review.

#### 3.5 Scope limits and honest posture

This disclosure covers multi-node quorum acceptance governance for Nucleus-compressed
high-consequence payloads. It does not govern mode selection (GP-MEZA-13), field sequencing
(GP-MEZA-14), or codebook recovery (GP-MEZA-15). The NCQA-CR records a quorum decision; it
does not certify that the payload is correct, complete, or compliant with any regulatory
requirement. No AtomBeam or NeurPac technology is incorporated. HMAC-SHA-256 and
majority-vote counting are supporting elements, not claimed as novel.

---

### Claims

**Claim 1.** A computer-implemented system for multi-node quorum acceptance of a
Nucleus-compressed high-consequence payload, comprising:
a Verification Request intake configured to receive a session identifier, a Quorum Rule
specifying a total node count N and a minimum approving node count M where 1 ≤ M ≤ N,
a node timeout, a Nucleus-compressed payload reference, a Nucleus Codec Mode Selection
Receipt (NCMSR-CR), a Nucleus Compression Field Sequence Receipt (NCFSR-CR), and a set
of Nucleus Compression Loss Receipts (NCLR-CRs) equal in count to the number of NCLR-CR
identifiers referenced in the NCFSR-CR;
a Receipt Set Pre-Checker configured to verify, before any node receives a verification
task, that the NCMSR-CR and NCFSR-CR share the same session identifier, that the count
of NCLR-CRs provided matches the count of NCLR-CR identifiers in the NCFSR-CR, and that
every field identifier in the Priority Manifest version referenced by the NCFSR-CR appears
in either the NCFSR-CR's ordered field list or the NCLR-CR set, and to terminate with a
RECEIPT_SET_INCOMPLETE state when any of these pre-checks fails;
a Node Distributor configured to transmit a verification task package to each of the N
participating verification nodes without revealing any other node's verification status;
a plurality of verification nodes, each configured to independently perform five verification
checks comprising: authenticating the NCMSR-CR and confirming that the selected mode
identifier matches the payload's Nucleus stream format marker; authenticating the NCFSR-CR
and confirming its NCMSR-CR identifier matches the session's NCMSR-CR identifier; verifying
that the set of NCLR-CR identifiers in the NCFSR-CR exactly matches the set of NCLR-CRs
in the task package with authenticated individual NCLR-CRs; confirming that every Priority
Manifest field is accounted for in either the NCFSR-CR ordered field list or the NCLR-CR
set; and confirming that the NCMSR-CR embedded in the payload's Nucleus stream header
matches the NCMSR-CR in the receipt set;
a Node Verification Receipt issuer at each verification node, configured to issue a Node
Verification Receipt (NCNVR-CR) recording the node identifier, session identifier, Quorum
Rule, per-check results with reason codes, and an overall disposition of NODE_APPROVED,
NODE_REJECTED, or TIMEOUT_INCOMPLETE, sealed with a per-node cryptographic authenticator;
a Collector configured to receive NCNVR-CRs from the N nodes, to count NCNVR-CRs with
NODE_APPROVED disposition, and to evaluate the Quorum Rule without counting absent or
TIMEOUT_INCOMPLETE nodes as approving; and
a Nucleus Quorum Acceptance Receipt assembler configured to construct a Nucleus Quorum
Acceptance Receipt (NCQA-CR) binding the session identifier, the Quorum Rule, the total
node count, the approving node count, the set of all NCNVR-CR identifiers partitioned into
approved, rejected, and timed-out subsets, and a disposition of QUORUM_ACCEPTED when the
approving count is at least M and QUORUM_FAILED otherwise, sealed with a cryptographic
authenticator;
wherein the gate preserves all NCNVR-CRs, including NODE_REJECTED and TIMEOUT_INCOMPLETE
receipts, in the NCQA-CR record.

**Claim 2.** A computer-implemented method for multi-node quorum acceptance of a
Nucleus-compressed high-consequence payload, comprising:
receiving a Verification Request bearing a Quorum Rule specifying N and M, a Nucleus-
compressed payload, and a receipt set comprising a Nucleus Codec Mode Selection Receipt
(NCMSR-CR), a Nucleus Compression Field Sequence Receipt (NCFSR-CR), and a complete set
of Nucleus Compression Loss Receipts (NCLR-CRs);
performing a Receipt Set Pre-Check verifying that every Priority Manifest field is accounted
for in either the NCFSR-CR ordered field list or the NCLR-CR set and that the NCLR-CR count
matches the NCFSR-CR's NCLR-CR identifier count, and terminating with RECEIPT_SET_INCOMPLETE
on failure;
distributing the verification task to each of the N verification nodes;
at each node, independently performing five verification checks on the payload and receipt set
and issuing a sealed Node Verification Receipt (NCNVR-CR) with a per-check result set and an
overall disposition of NODE_APPROVED, NODE_REJECTED, or TIMEOUT_INCOMPLETE;
collecting NCNVR-CRs from the N nodes and counting NODE_APPROVED dispositions toward the
quorum threshold M, treating absent nodes as non-approving;
assembling a Nucleus Quorum Acceptance Receipt (NCQA-CR) with disposition QUORUM_ACCEPTED
when the approving count is at least M and QUORUM_FAILED otherwise, the NCQA-CR preserving
all NCNVR-CR identifiers regardless of their disposition; and
storing the NCQA-CR in an append-only session namespace store as the terminal governance
record for the payload.

**Claim 3.** The system of claim 1, wherein the Collector applies an early-termination rule
that closes the quorum evaluation before all N nodes have responded when it is mathematically
impossible for the remaining unsubmitted nodes to bring the approving count to M, and records
the early-termination flag in the NCQA-CR.

**Claim 4.** The system of claim 1, wherein the Node Distributor transmits the verification
task packages to the N nodes in a randomized order determined fresh for each Verification
Request, so that no node can infer its position in the quorum evaluation sequence from prior
sessions.

**Claim 5.** The system of claim 1, wherein each verification node's NCNVR-CR additionally
records the wall-clock time taken to complete each of the five checks, enabling a post-session
verifier to identify nodes whose check latency suggests resource pressure or configuration
anomalies without altering the quorum evaluation logic.

**Claim 6.** The system of claim 1, wherein a QUORUM_FAILED disposition causes the gate to
produce a structured failure report identifying the most common NODE_REJECTED reason code
across all rejecting nodes, enabling the caller to determine whether the rejection pattern
suggests a systematic configuration error rather than individual node anomalies.

**Claim 7.** The system of claim 1, wherein the Quorum Rule additionally specifies a
minimum geographic or network-segment diversity requirement — for example, that the M
approving nodes must include at least one node from each of a declared set of network
segments — and wherein the Collector evaluates the diversity requirement separately from
the count threshold, producing a QUORUM_DIVERSITY_FAILED disposition when the count
threshold is met but the diversity requirement is not.

**Claim 8.** The system of claim 1, wherein the NCQA-CR is additionally embedded in the
Nucleus-compressed payload at a declared trailer position after the NCFSR-CR, enabling a
downstream system to extract the terminal acceptance record from the payload without
requiring a separate receipt retrieval step.

**Claim 9.** The system of claim 1, wherein the five verification checks performed by each
node are evaluated in a declared fixed order, and wherein a node that produces a FAIL result
on Check 1 (NCMSR-CR authenticity) is configured to skip Checks 2 through 5 and issue a
NODE_REJECTED NCNVR-CR with NOT_ATTEMPTED results for the skipped checks, preserving the
distinction between a node that failed one check and a node that could not begin verification.

**Claim 10.** The system of claim 1, wherein a TIMEOUT_INCOMPLETE NCNVR-CR is issued by
the gate on behalf of a node that has not responded within the declared node timeout, and
wherein the gate-issued NCNVR-CR is sealed with the gate's collector key rather than the
node's key, enabling a post-session verifier to distinguish a node-issued receipt from a
gate-issued timeout receipt.

**Claim 11.** The system of claim 1, wherein the NCQA-CR additionally includes a version
identifier of the Priority Manifest that was in force for the NCFSR-CR used in this
acceptance gate invocation, enabling a verifier to confirm that the acceptance gate evaluated
the payload against the same Priority Manifest version as the field sequencer.

**Claim 12.** The method of claim 2, further comprising, when the Quorum Rule specifies
M = N (unanimous acceptance), terminating with QUORUM_FAILED immediately upon receipt of
any single NODE_REJECTED or TIMEOUT_INCOMPLETE NCNVR-CR, without waiting for the remaining
nodes to respond.

**Claim 13.** The method of claim 2, wherein the session identifier in the NCQA-CR links
the terminal acceptance record to the NCMSR-CR, NCFSR-CR, NCLR-CR set, and the payload
content-addressed reference in a verifiable chain, enabling an auditor to traverse the
complete Nucleus Codec Sovereignty chain from mode selection through field sequencing to
multi-node acceptance from the NCQA-CR alone.

**Claim 14.** The method of claim 2, wherein the append-only session namespace store
confirms a successful write of the NCQA-CR before returning the NCQA-CR digest to the
caller, and wherein the caller is not permitted to treat the payload as accepted until
the confirmed-write acknowledgement is received.

**Claim 15.** A non-transitory computer-readable medium storing instructions that, when
executed by a processor, cause the processor to perform the method of claim 2.

**Claim 16.** The system of claim 1, wherein the quorum verification gate, upon receiving an
NCNVR-CR from a node that has already submitted a valid NCNVR-CR for the current session, rejects
the duplicate with a DUPLICATE_WITNESS disposition and does not count the duplicate toward
the quorum threshold, ensuring that a single compromised node cannot satisfy the quorum
threshold through repeated submission.

**Claim 17.** The system of claim 1, wherein the NCQA-CR additionally includes a canonical
session fingerprint computed as a combined cryptographic hash over the NCMSR-CR digest, the
NCFSR-CR digest, and the ordered set of NCNVR-CR digests, in that order, enabling a downstream
auditor to verify chain continuity by recomputing the fingerprint from the individual receipt
digests without obtaining the full chain payload.

---

### Abstract of the Disclosure

A computer-implemented Multi-Node Nucleus Compression Acceptance Gate receives a Verification
Request bearing a Quorum Rule specifying a total verification node count N and a minimum
approving count M, together with a Nucleus-compressed high-consequence payload, a Nucleus
Codec Mode Selection Receipt (NCMSR-CR) from GP-MEZA-13, a Nucleus Compression Field
Sequence Receipt (NCFSR-CR) from GP-MEZA-14, and the complete set of Nucleus Compression
Loss Receipts (NCLR-CRs) from GP-MEZA-14. Before distributing verification tasks to the N
nodes, a Receipt Set Pre-Checker verifies that every Priority Manifest field is accounted for
in either the NCFSR-CR's ordered field list or the NCLR-CR set. Each node independently
performs five sealed verification checks on the payload and receipt set and issues a Node
Verification Receipt (NCNVR-CR) with a per-check result set and an overall disposition of
NODE_APPROVED, NODE_REJECTED, or TIMEOUT_INCOMPLETE. A Collector evaluates the Quorum Rule,
treating absent nodes as non-approving. A Nucleus Quorum Acceptance Receipt (NCQA-CR) is
assembled with disposition QUORUM_ACCEPTED when the approving count is at least M and
QUORUM_FAILED otherwise, preserving all NCNVR-CR identifiers — including rejected and
timed-out receipts — as the terminal governance record for the payload. The NCQA-CR is
stored in an append-only session namespace store. The disclosure concerns a specific
multi-node acceptance governance mechanism for Nucleus-compressed evidence payloads and
does not assert regulatory compliance, certification, third-party codec ownership, or
patentability.

---

## PART B — Drawings

**Total drawing sheets:** 3
**Suggested publication figure:** FIG. 1

FIG. 1 — Block diagram of the Multi-Node Nucleus Compression Acceptance Gate: Verification
Request Intake, Receipt Set Pre-Checker, Node Distributor, five Verification Nodes (each
with a five-check engine and NCNVR-CR Issuer), Collector, and NCQA-CR Assembler. Terminal
states labeled: INTAKE_REJECTED, RECEIPT_SET_INCOMPLETE, QUORUM_ACCEPTED, QUORUM_FAILED.

FIG. 2 — Flowchart of gate operation: intake validation, Receipt Set Pre-Check, node
distribution, parallel per-node verification (illustrated as a parallel swim lane), Collector
evaluation with early-termination decision, and NCQA-CR assembly. Per-node disposition
branches: NODE_APPROVED, NODE_REJECTED, TIMEOUT_INCOMPLETE.

FIG. 3 — Complete Nucleus Codec Sovereignty chain diagram: GP-MEZA-13 → NCMSR-CR →
GP-MEZA-14 → (NCFSR-CR + NCLR-CRs) → GP-MEZA-16 (NCQA-CR terminal receipt), with
GP-MEZA-15 → NCDR-CR branching into GP-MEZA-13's predecessor input path, illustrating
the complete four-patent chain architecture.

---

## PART C — Application Data Sheet data

- **Title:** MULTI-NODE NUCLEUS COMPRESSION ACCEPTANCE GATE WITH BOUNDED QUORUM VERIFICATION RECEIPT FOR HIGH-CONSEQUENCE GOVERNED PAYLOADS
- **Inventor:** James Collins; mailing address: TODO — counsel to verify
- **Applicant / proposed assignee:** Guardian Posse, LLC; address: TODO — counsel to verify
- **Attorney docket:** GP-MEZA-16
- **Chain docket:** GP-MEZA-13 through GP-MEZA-16 (Nucleus Codec Sovereignty)
- **Domestic benefit claim:** None at this stage; counsel to assess
- **Entity status:** Small entity — counsel must verify
- **Public disclosures known:** None as of drafting; counsel to review
- **Drawing sheets:** 3
- **Suggested publication figure:** FIG. 1

---

## PART D — Non-obviousness and eligibility record

**§101 eligibility.** Counsel should evaluate: the Quorum Rule as a formally declared
pre-distribution parameter; the five-check verification engine as a specific, ordered
sequence of authenticated receipt checks; the NCNVR-CR as a per-node sealed record with
per-check granularity; the Collector's invariant of treating absence as non-approving;
and the NCQA-CR as a terminal receipt preserving minority-view records. The mechanism
must not be characterized as merely "having multiple nodes agree."

**§103 Graham analysis.** Art areas: Byzantine fault-tolerant consensus (PBFT, Tendermint);
threshold signature schemes; multi-party computation acceptance protocols; distributed
ledger transaction finalization; multi-approver workflow systems (BPEL, workflow engines).
Distinguishing hypothesis: no known system combines (a) a pre-distribution Quorum Rule
declared before any node receives a task, (b) a five-dimensional per-check receipt at each
node tied to a specific receipt-chain (NCMSR-CR + NCFSR-CR + NCLR-CRs), (c) a receipt-set
completeness pre-check that gates distribution, (d) preservation of all minority-view receipts
in the terminal NCQA-CR, and (e) a non-approving treatment of absent nodes that cannot be
overridden by the Quorum Rule. Counsel to verify against a thorough search.

**Disclosure boundary.** No AtomBeam or NeurPac technology incorporated. HMAC-SHA-256,
majority counting, and Byzantine fault tolerance research are supporting elements.

---

## PART E — IDS / prior-art search starter record

Technical art areas to search:
- PBFT (Practical Byzantine Fault Tolerance) — Castro and Liskov 1999
- Tendermint consensus algorithm
- Threshold signature schemes (Shoup 2000, FROST)
- BPEL multi-approver workflow patterns
- RFC 5652 (CMS) — multi-signer SignedData for comparison
- Prior GP applications GP-NP-56, GP-NP-57, GP-NP-58 for scope delineation
- GP-MEZA-13, GP-MEZA-14, GP-MEZA-15 for chain-internal scope delineation
- USPTO CPC H04L 9/08 (key management in secure communications)
- USPTO CPC G06F 21/64 (digital signature verification)

Inventor-identified art: TODO — inventor to provide before IDS preparation.

---

## PART F — Prosecution support notes and claim term definitions

This section provides supplemental guidance intended for use by prosecuting counsel. It is not
a legal opinion, does not expand or limit the scope of the claims, and does not constitute a
statement made to the USPTO.

**"Quorum threshold"** — as used in the claims, refers to the minimum count of distinct,
individually valid node acceptance receipts required before a QUORUM_ACHIEVED disposition
may be issued, as defined in §3.4. The threshold is an operator-provisioned parameter
evaluated against verifiable node-specific receipts; it is not a simple count of acknowledgements.

**"Node Verification Receipt" (NCNVR-CR)** — as used in the claims, refers to the per-node
receipt defined in §3.1.5, sealed by each individual verification node after independently
performing the five-check suite. The NCNVR-CR records the node identifier, the per-check
result set, the overall disposition (NODE_APPROVED, NODE_REJECTED, or TIMEOUT_INCOMPLETE),
and a cryptographic authenticator. An NCNVR-CR is a node-scoped record; it is not the
terminal aggregate receipt for the session.

**"Nucleus Quorum Acceptance Receipt" (NCQA-CR)** — as used in the claims, refers to the
terminal aggregate receipt defined in §3.1.7, assembled by the Collector after evaluating the
Quorum Rule. The NCQA-CR records the session identifier, the Quorum Rule, the total node
count N, the approving node count, the complete set of all NCNVR-CR identifiers (including
rejected and timed-out receipts), and the session disposition (QUORUM_ACCEPTED or
QUORUM_FAILED). The NCQA-CR is the terminal governance record for the entire session;
it is distinct from any per-node NCNVR-CR.

**Chain position §112 support.** The specification's §2 (Chain Position) and §4 (Chain
Integrity) sections provide written description for the requirement that each intake receipt
type (NCMSR-CR, NCFSR-CR, NCDR-CR) must be present and valid before any node is allowed
to issue an NCQA-CR. Counsel should cite these sections in response to any §112 written
description or enablement rejection directed at the chained intake dependency claims.

**Known §103 prosecution risk.** The closest prior art is likely multi-party workflow
approval systems (e.g., RFC 5652 CMS multi-signer, enterprise workflow BPM). The
distinguishing element is the combination of (a) CRTA-receipt-typed intake with chain-position
verification, (b) per-node NCQA-CR issuance as a cryptographically sealed record rather than
a database acknowledgement, and (c) the NCQA-CR as the terminal aggregate chain-seal that
binds the full NCNVR-CR witness set, the Quorum Rule, and the intake receipt triad for the
session. Counsel must confirm no prior art combines these three specific elements.

*(Claims 16–17 appear in the Claims section above.)*
