# GP-MEZA-01 through GP-MEZA-20: Connection Map

**Purpose:** Preserve the engineering thread across the first twenty candidates and surface the
technical decision boundaries that separate them.  
**Status:** Internal planning map — not a patentability determination and not a filing record.
Counsel must independently evaluate patentability, enablement, inventorship, ownership, prior
art, and filing readiness before any candidate advances to a provisional application.

> **GP-only boundary:** The terms Gov^rnd, AI Governor, GP_RTOS, GP_PCM^4, and PCM^RTOS are
> used in this document only within the supported first-twenty roles assigned in the
> GP-MEZA manifest. Do not extend these terms beyond those roles without a separate
> counsel-reviewed disclosure. No AtomBeam or NeurPac technology, terminology, code, patent
> rights, or ownership claims appear anywhere in this map.

> **No unsupported metrics or status:** This document does not assert measured latency,
> throughput, compression ratios, deployment states, customer outcomes, or certifications.
> No statement here constitutes a compliance or certification claim.

> **Agent alignment defined:** Throughout this document, "alignment" between agents means
> agreement on role, authority scope, context, timing, and receipt state — nothing more.
> It does not mean inherent agent safety, correctness, or certification of any agent's
> behavior.

---

## The core bridge

`scoped authority/context → constrained transformation → explicit accepted/unresolved/degraded/denied state → append-oriented receipt → independently reviewable next action`

Each candidate occupies the technical boundary at which the system makes a decision or
preserves a fact. The objective is not to claim "better compliance," "smarter AI," or
"faster real-time execution." The objective is to define a concrete mechanism that preserves
context and exposes the exact unresolved, degraded, denied, or verified state at each
boundary.

<!-- BEGIN GENERATED FIRST-TWENTY ARCHITECTURE LEDGER -->
## Canonical first-twenty architecture ledger

This ledger is generated from the packet source of truth. The successor column defines the
portfolio's canonical typed handoff sequence; operational branches elsewhere in this map
remain optional uses of a receipt and do not replace this sequence. Each candidate remains
independently reviewable and does not import the successor's inventive center.

| Candidate | Scoped input | Technical decision boundary | Explicit states | Receipt payload | Canonical successor |
|---|---|---|---|---|---|
| **GP-MEZA-01** | a versioned control interpretation, declared system boundary, and optional predecessor digest | execution admission at the point where typed predicates and evidence dependencies are resolved | SATISFIED, OUT_OF_BOUNDARY, VERSION_MISMATCH, MISSING_PREDICATE, or UNRESOLVED_EVIDENCE | the control version, boundary digest, compiled node identifiers, unresolved edges, decision state, and predecessor digest | **GP-MEZA-02** |
| **GP-MEZA-02** | an evidence reference, requested control scope, collection metadata, collection-authority record, and predecessor digest | evidence-use admission at the point where every fitness-vector dimension is evaluated against the requested control window | USABLE, STALE, UNAUTHORIZED_COLLECTOR, SCOPE_MISMATCH, PREDECESSOR_MISMATCH, or CONTEXT_INCOMPETENT | the evidence digest, fitness-vector dimensions, applicable validity window, failed dimension, use decision, and predecessor digest | **GP-MEZA-03** |
| **GP-MEZA-03** | inside-node and outside-service observations with source identity, scope, confidence context, timestamps, and a declared alignment window | reconciliation at the point where aligned observations are classified without allowing either observer to become the default truth source | AGREEMENT, DELAY, ABSENCE, CONTRADICTION, WINDOW_MISMATCH, or VERIFICATION_REQUIRED | both source observations, alignment-window data, confidence context, divergence class, selected verification route, and predecessor digest | **GP-MEZA-04** |
| **GP-MEZA-04** | an authorized audit scope, control-to-evidence receipts, reconciliation records, disclosure rules, and evidence-slice references | package release at the point where every requested scope item is mapped to an included, redacted, or explicitly unresolved manifest entry | RELEASABLE, SCOPE_UNAUTHORIZED, EVIDENCE_OMITTED, REDACTION_UNRESOLVED, HASH_MISMATCH, or VERIFIER_INCOMPLETE | the requested scope, included evidence-slice digests, redaction rules and reasons, unresolved entries, package hash, and independent verification instructions | **GP-MEZA-05** |
| **GP-MEZA-05** | a proposed AI action, agent identity, role assignment, policy epoch, permitted tool scope, resource ceiling, and predecessor evidence context | action compilation before any executor receives the action, with every authority, capability, policy, and resource edge resolved | AUTHORIZED, OUT_OF_SCOPE, AUTHORITY_MISSING, CAPABILITY_DENIED, BUDGET_EXCEEDED, or POLICY_EPOCH_STALE | the proposal digest, agent and role identifiers, authority graph, policy epoch, capability edges, resource decision, and authorization or denial state | **GP-MEZA-06** |
| **GP-MEZA-06** | a compiled action receipt, proposal digest, model and configuration context, policy version, human authority record, and interruptible action state | human intervention at the exact action state where an authorized person can approve, hold, override, cancel, or escalate | APPROVED, HELD, OVERRIDDEN, CANCELLED, ESCALATED, EXECUTION_PREVENTED, or POST_ACTION_UNVERIFIED | the proposal and compiled-action digests, model/configuration context, human authority, intervention type and time, resulting action state, and post-action check | **GP-MEZA-07** |
| **GP-MEZA-07** | an action graph containing proposal, authorization, intervention, execution, and attestation roles together with principal and delegation identities | whole-chain role admission after delegated identities are expanded and forbidden role combinations are evaluated | SEPARATED, ROLE_CONFLICT, DELEGATION_LOOP, IDENTITY_COLLISION, UNRESOLVED_ROLE, or POLICY_EPOCH_STALE | the action-graph digest, expanded principal set, role assignments, incompatibility rule, detected conflict path, and allow or deny decision | **GP-MEZA-08** |
| **GP-MEZA-08** | a completed or bounded local AI decision envelope containing model/configuration identity, approved context, tool results, role receipts, and resource limits | offline replay classification after the approved context and available dependencies are compared with the captured decision envelope | EXACT_REPLAY, BOUNDED_REPLAY, NON_REPRODUCIBLE, MISSING_TOOL_RESULT, MODEL_CONTEXT_UNAVAILABLE, or RESOURCE_LIMIT_CHANGED | the model/configuration identifier, approved-context digest, tool-result digests, role-receipt digests, resource envelope, replay differences, and replay verdict | **GP-MEZA-09** |
| **GP-MEZA-09** | a GP_RTOS task descriptor containing task identity, declared capability, priority, resource budget, timing contract, and predecessor execution state | scheduler admission and transition observation without placing evidence work on the hard real-time control path | ADMITTED, DEFERRED, CAPABILITY_REJECTED, BUDGET_REJECTED, PREDECESSOR_MISMATCH, or DEADLINE_UNRESOLVED | the task identity, capability and budget decision, declared priority, scheduler-observed transition, timing context, and predecessor state | **GP-MEZA-10** |
| **GP-MEZA-10** | a PCM^RTOS state-transition request containing task authority, current state predecessor, permitted write class, policy epoch, and proposed state | persistent-state commit at the deterministic conjunction of task authority, predecessor state, write class, and policy epoch | COMMITTED, STALE_PREDECESSOR, AUTHORITY_DENIED, WRITE_CLASS_DENIED, POLICY_EPOCH_MISMATCH, or TRANSITION_REPLAYED | the prior and proposed state digests, task authority, write class, policy epoch, gate result, and committed-state identifier when accepted | **GP-MEZA-11** |
| **GP-MEZA-11** | declared control-critical and evidence work items with deadline, priority, budget, predecessor receipt, and completion requirements | work partition and evidence deferral at the point where control timing would otherwise be consumed | COMPLETED, DEFERRED, SKIPPED, DEADLINE_EXPIRED, BUDGET_EXHAUSTED, or RECONCILIATION_PENDING | the work classification, deadline and budget context, execution or deferral time, omission reason, completion result, and predecessor digest | **GP-MEZA-12** |
| **GP-MEZA-12** | a fault signal, affected task or node scope, scheduler and state receipts, isolation authority, recovery condition, and release-observer context | containment closure only after required predecessors exist and an independent observation satisfies the declared release condition | CONTAINED, CONTAINMENT_PENDING, SCOPE_UNRESOLVED, RECOVERY_UNVERIFIED, RELEASE_DENIED, or COMMUNICATION_LOSS | the fault and affected-scope digests, isolation action, recovery condition, independent release observation, pending reasons, and predecessor receipts | **GP-MEZA-13** |
| **GP-MEZA-13** | a GP-owned Nucleus transport context containing permitted modes, bandwidth and latency constraints, evidence priority, decoding risk, and predecessor fault state | compression-mode selection before encoding, with the selected mode and selection reason bound to the message envelope | SELECTED, NO_PERMITTED_MODE, DECODER_INCOMPATIBLE, CONTEXT_EXPIRED, BUDGET_UNRESOLVED, or TRANSPORT_DENIED | the transport-context digest, evaluated Nucleus modes, selected or denied mode, constraint results, decoder guard, and predecessor digest | **GP-MEZA-14** |
| **GP-MEZA-14** | typed evidence fields, a declared priority policy, the selected Nucleus mode, a compression budget, transport window, and predecessor selection receipt | field scheduling within a constrained transport window while preserving each field's identity and disposition | DELIVERED, DEGRADED, OMITTED, DEFERRED, BUDGET_EXHAUSTED, or PRIORITY_UNRESOLVED | the field identifiers and priority classes, compression and transport budgets, delivered set, degraded or omitted dispositions, and predecessor selection digest | **GP-MEZA-15** |
| **GP-MEZA-15** | sender and receiver Nucleus codebook-context identifiers, affected message window, divergence signal, approved checkpoints, and predecessor transport receipt | recovery-path selection after context divergence is detected and before any ambiguous window is accepted | RESYNCHRONIZED, CHECKPOINT_REPLAY, WINDOW_LOST, AMBIGUOUS_CONTEXT, RECOVERY_FAILED, or CHECKPOINT_UNAVAILABLE | the compared context identifiers, divergence class, selected recovery path, checkpoint digest, recovered and lost windows, and predecessor receipt | **GP-MEZA-16** |
| **GP-MEZA-16** | a proposed Nucleus compression/decompression context, bounded GP-controlled node set, node attestations, quorum rule, timeout, and affected payload window | high-consequence payload acceptance only after the declared bounded quorum rule is satisfied | ACCEPTED, DISAGREEMENT, QUORUM_UNMET, TIMEOUT, NODE_UNRESOLVED, or CONTEXT_REJECTED | the context proposal, node and quorum identities, attestation digests, missing or disagreeing nodes, timeout state, acceptance verdict, and payload-window digest | **GP-MEZA-17** |
| **GP-MEZA-17** | operator-approved local signal-source registrations, visible consent scope, freshness windows, current signal observations, and predecessor transport context | posture recommendation at the point where consent, source approval, freshness, and collection scope are jointly valid | RECOMMENDATION_VALID, CONSENT_REVOKED, SOURCE_UNAPPROVED, SIGNAL_STALE, SCOPE_DENIED, or POSTURE_UNRESOLVED | the consent and source-registration digests, collected signal identifiers, freshness results, bounded posture vector, recommendation state, and revocation links | **GP-MEZA-18** |
| **GP-MEZA-18** | a single-use enrollment or handoff ticket, local agent identity, scoped delegated authority, requested tool action, approval requirements, and predecessor posture receipt | tool-action execution and onward handoff at the point where the current authority remainder is validated and consumed | EXECUTED, TOOL_DENIED, AUTHORITY_EXHAUSTED, HANDOFF_PENDING, HANDOFF_REJECTED, ROLLBACK_REQUIRED, or COMPLETED | the enrollment or handoff ticket digest, agent identity, original and consumed scope, tool request and result, remaining authority, successor identity, and rollback state | **GP-MEZA-19** |
| **GP-MEZA-19** | local, Pi, and authorized service observations with source identity, trust context, timestamp uncertainty, scope, impact context, and predecessor action receipts | verification-plan selection after observations are aligned and their disagreement is classified without silently selecting one feed | AGREEMENT, DELAY, ABSENCE, CONTRADICTION, SOURCE_UNTRUSTED, WINDOW_MISMATCH, or VERIFICATION_PENDING | the preserved observations, source and trust context, alignment result, divergence class, impact basis, ranked verification actions, and escalation state | **GP-MEZA-20** |
| **GP-MEZA-20** | an incident record, containment receipts, corrective-action record, validation evidence, remaining-risk record, closeout authority, and predecessor verification plan | incident closeout only after a required validation predecessor exists and residual risk is explicitly accepted or remains open | CLOSED, REMEDIATION_INCOMPLETE, VALIDATION_MISSING, RESIDUAL_RISK_OPEN, CLOSEOUT_UNAUTHORIZED, or REOPEN_REQUIRED | the incident identity, containment and corrective-action digests, validation method and result, remaining risk, closeout authority, closure state, and predecessor chain | **GP-MEZA-21** |
<!-- END GENERATED FIRST-TWENTY ARCHITECTURE LEDGER -->

---

## Chain 1 — Control-to-Evidence (GP-MEZA-01 through GP-MEZA-04)

**Chain theme:** Compile a regulation-driven control intent into executable form, evaluate
whether evidence is fit for that intent, reconcile inside and outside views of compliance,
and export only what an authorized auditor may see.

### Technical decision boundaries

| Candidate | Unique technical decision boundary |
|---|---|
| **GP-MEZA-01** | Whether a control interpretation, given a declared system boundary and policy version, produces a satisfying or non-satisfying predicate and evidence dependency set — without a silent pass. |
| **GP-MEZA-02** | Whether an evidence artifact, given its provenance, collection authority, time window, scope, and integrity predecessor, is usable for a specific control scope — not merely present. |
| **GP-MEZA-03** | Whether two bounded observations of the same compliance condition, collected by different observers and aligned to a declared window, produce agreement, delay, absence, or contradiction — not a forced truth. |
| **GP-MEZA-04** | Whether a least-disclosure audit export is complete relative to a requested scope — not merely non-empty — with every item mapped to included, redacted, or explicitly unresolved. |

### Candidate flows and operational branches

**GP-MEZA-01 — Regulation-Aware Control Execution Graph**

- **Input:** Control interpretation + boundary context + policy version
- **Constrained transformation:** Normalize into typed graph nodes; compile predicates and
  evidence dependencies; evaluate prerequisites and unresolved edges using a Control Intent
  Graph and Predicate Compiler
- **State exposed:** Satisfying / non-satisfying / unresolved
- **Receipt:** Signed execution receipt with evidence request
- **Next handoff:** Unresolved edges or evidence requests flow to GP-MEZA-02 for fitness
  evaluation; a satisfying receipt may flow to GP-MEZA-04 for audit export

**GP-MEZA-02 — Evidence Freshness and Competence Gate**

- **Input:** Evidence reference + requested control scope
- **Constrained transformation:** Construct Evidence Fitness Vector (provenance, collection
  authority, time window, scope, integrity predecessor, collector context); apply
  fail-closed Evidence Competence Gate
- **State exposed:** Usable / failing / reason-coded
- **Receipt:** Reason-coded evidence-use receipt
- **Next handoff:** Usable evidence proceeds toward GP-MEZA-01 execution or GP-MEZA-04
  export; failing evidence routes to GP-MEZA-03 for divergence classification

**GP-MEZA-03 — Dual-View Compliance Reconciliation Engine**

- **Input:** Inside observation + outside observation + alignment window
- **Constrained transformation:** Align observations to a declared window; classify
  agreement, delay, absence, or contradiction; route to a bounded verification action
  via a Dual-View Reconciliation Record
- **State exposed:** Agreed / delayed / absent / contradicted
- **Receipt:** Sealed reconciliation record with verification route
- **Next handoff:** Verification route drives a targeted re-collection or escalation;
  resolved agreement flows back toward GP-MEZA-01 or GP-MEZA-04

**GP-MEZA-04 — Auditor-Scoped Proof Package Composer**

- **Input:** Authorized audit scope + permitted evidence slices
- **Constrained transformation:** Resolve permitted evidence slices; apply deterministic
  redaction rules; bind hashes and unresolved entries into a Proof Package Manifest with
  verification instructions
- **State exposed:** Complete / incomplete / explicitly-unresolved per scope item
- **Receipt:** Verifier-oriented package with manifest
- **Next handoff:** Package delivered to authorized auditor; unresolved entries trigger
  re-collection through GP-MEZA-02 or GP-MEZA-03

### Cross-chain bridges from Chain 1

| Bridge | Direction | Technical connection |
|---|---|---|
| C1 → C2 (AI Governor) | GP-MEZA-04 ↔ GP-MEZA-05 | An audit scope that includes AI action records requires GP-MEZA-05's governance receipt as an evidence input to GP-MEZA-04. |
| C1 → C3 (Real-Time Sovereignty) | GP-MEZA-01 ↔ GP-MEZA-09 | A control check that depends on task-level provenance receives its scheduler evidence from GP-MEZA-09's timing receipt. |
| C1 → C5 (Sovereign Watchback) | GP-MEZA-03 ↔ GP-MEZA-19 | The inside/outside observation alignment pattern in GP-MEZA-03 mirrors the telemetry divergence pattern in GP-MEZA-19; both emit a verification route rather than a forced truth. |

---

## Chain 2 — AI Governor (GP-MEZA-05 through GP-MEZA-08)

**Chain theme:** Compile an agent action request through an authority graph, bind human
intervention decisions to the model context, enforce separation of duty across cooperating
agents, and preserve a reproducible capsule for offline review.

> **Term scope:** Gov^rnd and AI Governor appear in this chain only in the roles defined
> in the GP-MEZA manifest and the GP-MEZA-00 boundary memo. "Alignment" in this chain
> means that agents agree on role, authority, context, timing, and receipt state — not that
> any agent is inherently safe, correct, or certified.

### Technical decision boundaries

| Candidate | Unique technical decision boundary |
|---|---|
| **GP-MEZA-05** | Whether a proposed action, given agent identity and policy state, satisfies every authority edge and resource ceiling in a compiled Authority Graph — with no partial execution path. |
| **GP-MEZA-06** | Whether a human decision (hold, approval, override, escalation) is bound to the exact proposal digest, model/configuration context, policy version, and post-action verification state — not merely logged. |
| **GP-MEZA-07** | Whether any principal in a cooperating action chain occupies incompatible roles (propose + approve + execute + attest) when the full delegation graph, including handoffs, is evaluated — not only the current token. |
| **GP-MEZA-08** | Whether a local AI decision can be exactly replayed, bounded-replayed, or must be classified non-reproducible — with the reason recorded and without claiming determinism that does not exist. |

### Input → receipt → next-handoff flow

**GP-MEZA-05 — Policy-Bounded AI Action Compiler**

- **Input:** Proposed action + agent identity (AI Governor identity within supported roles)
- **Constrained transformation:** Compile Authority Graph with policy predicates, capability
  edges, resource ceilings, and explicit deny path
- **State exposed:** Authorized / denied / resource-ceiling-exceeded
- **Receipt:** Action-bound governance receipt
- **Operational branches:** The compiled authorization or denial receipt proceeds to
  GP-MEZA-06 as the exact intervention context. A policy that does not require intervention
  may record that condition explicitly; it does not silently skip the receipt relationship.

**GP-MEZA-06 — Human-Oversight Intervention Receipt**

- **Input:** Proposed action context + model/configuration context + authorized human decision
- **Constrained transformation:** Place action in interruptible state; record hold, approval,
  override, or escalation with proposal digest, policy version, and post-action verification
- **State exposed:** Approved / held / overridden / escalated / execution-prevented
- **Receipt:** Intervention receipt bound to proposal digest
- **Operational branches:** The intervention receipt proceeds to GP-MEZA-07 for whole-chain
  role evaluation. A held, cancelled, or escalated state remains non-executable; a changed
  action returns to GP-MEZA-05 as a new compilation rather than mutating the prior receipt.

**GP-MEZA-07 — Multi-Agent Separation-of-Duty Gate**

- **Input:** Action graph + role assignments + delegation edges
- **Constrained transformation:** Expand delegated identities; evaluate incompatible role
  combinations across the whole action chain; allow or deny
- **State exposed:** Separated / conflict-detected / denied
- **Receipt:** Role-level SoD decision record
- **Operational branches:** A separated or conflict receipt proceeds to GP-MEZA-08 so the
  final local decision envelope includes the role state. A conflict may additionally route
  to GP-MEZA-06 for human review or to GP-MEZA-05 as a new, narrower proposal.

**GP-MEZA-08 — Offline AI Decision Reproducibility Capsule**

- **Input:** Local decision envelope (model/config identity, approved context digest,
  tool-result digests, resource limits)
- **Constrained transformation:** Digest context and tools; record budget; attempt bounded
  replay; classify result
- **State exposed:** Exactly-reproducible / bounded-reproducible / non-reproducible
- **Receipt:** Replay verdict and capsule digest
- **Operational branches:** The capsule provides bounded execution context to GP-MEZA-09
  without claiming scheduler-observed facts. A non-reproducible verdict may additionally
  trigger GP-MEZA-06 human review, and the capsule digest may enter GP-MEZA-04 audit export.

### Cross-chain bridges from Chain 2

| Bridge | Direction | Technical connection |
|---|---|---|
| C2 → C1 (Control-to-Evidence) | GP-MEZA-05 ↔ GP-MEZA-01 | The Authority Graph in GP-MEZA-05 depends on control predicates compiled by GP-MEZA-01; a policy change in GP-MEZA-01 invalidates the compiled action. |
| C2 → C3 (Real-Time Sovereignty) | GP-MEZA-05 ↔ GP-MEZA-09 | A GP_RTOS task authorized by GP-MEZA-05 carries its authority receipt as a predecessor state into GP-MEZA-09's provenance chain. |
| C2 → C5 (Sovereign Watchback) | GP-MEZA-07 ↔ GP-MEZA-18 | The delegation-expansion logic in GP-MEZA-07 is the multi-agent generalization of the single-agent authority handoff in GP-MEZA-18; both prevent authority broadening at each step. |

---

## Chain 3 — Real-Time Sovereignty (GP-MEZA-09 through GP-MEZA-12)

**Chain theme:** Emit scheduler-bound provenance for GP_RTOS tasks, authorize persistent
state changes through PCM^RTOS gates, separate evidence collection from hard-deadline control
paths, and produce a chained fault containment record.

> **Term scope:** GP_RTOS is centered on the Task Provenance Scheduler role
> (GP-MEZA-09). PCM^RTOS and GP_PCM^4 are centered on the Authorized State Transition
> Gate (GP-MEZA-10) and may identify the supported timing-aware evidence and fault context
> in GP-MEZA-11 and GP-MEZA-12. These terms are not used outside the supported
> first-twenty real-time roles.

### Technical decision boundaries

| Candidate | Unique technical decision boundary |
|---|---|
| **GP-MEZA-09** | Whether a GP_RTOS task transition, observed at the scheduler boundary, satisfies task identity, priority, declared capability, resource budget, and predecessor state — before provenance is emitted. |
| **GP-MEZA-10** | Whether a persistent-state write, given task authority, state predecessor, write class, and policy epoch, jointly satisfies the PCM^RTOS deterministic gate — rejecting stale or replayed transitions. |
| **GP-MEZA-11** | Whether governance evidence collection ran, was deferred, or was skipped within a declared deadline budget — with an honest omission record rather than a retroactive claim. |
| **GP-MEZA-12** | Whether a detected fault's containment chain — detection, isolation, recovery condition, and independent release observation — is complete before the receipt can close. |

### Input → receipt → next-handoff flow

**GP-MEZA-09 — GP_RTOS Task Provenance Scheduler**

- **Input:** Task descriptor + capability budget + predecessor state
- **Constrained transformation:** Validate capability and resource budget; schedule under
  declared priority; capture boundary transitions; queue deferred evidence work separately
- **State exposed:** Scheduled / capability-rejected / provenance-emitted
- **Receipt:** Timing-aware provenance receipt
- **Next handoff:** Provenance receipt available to GP-MEZA-10 as predecessor state; deferred
  evidence work queued to GP-MEZA-11

**GP-MEZA-10 — PCM^RTOS Authorized State Transition Gate**

- **Input:** State record + task authority + write class + policy epoch
- **Constrained transformation:** Read current state predecessor; validate task authority and
  write class; compare policy epoch; commit or reject
- **State exposed:** Committed / rejected / stale-transition
- **Receipt:** Sealed transition receipt with predecessor and policy epoch
- **Next handoff:** Committed state receipt serves as predecessor for the next GP-MEZA-10
  cycle; rejected transition routes to GP-MEZA-12 fault handling

**GP-MEZA-11 — Deadline-Aware Governance Evidence Pipeline**

- **Input:** Control-critical work + evidence work + deadline budget
- **Constrained transformation:** Partition work classes; reserve control deadline budget;
  execute or defer evidence work; record deferral reason and timing
- **State exposed:** Completed / deferred / skipped
- **Receipt:** Completion and omission receipt
- **Next handoff:** Completed evidence flows to GP-MEZA-01 or GP-MEZA-04; deferral record
  is independently reviewable without rewriting history

**GP-MEZA-12 — Cross-Layer Fault Containment Receipt**

- **Input:** Fault signal + affected task/node scope + isolation action + recovery condition
- **Constrained transformation:** Capture fault; resolve scope; apply isolation; evaluate
  recovery condition; await independent release observation
- **State exposed:** Detected / isolated / recovering / released / pending
- **Receipt:** Chained containment receipt; cannot close without required predecessors
- **Next handoff:** Release observation closes the receipt; pending state persists across
  restart or communication loss; closed receipt available to GP-MEZA-04 audit export

### Cross-chain bridges from Chain 3

| Bridge | Direction | Technical connection |
|---|---|---|
| C3 → C1 (Control-to-Evidence) | GP-MEZA-11 ↔ GP-MEZA-01 | Evidence deferred by GP-MEZA-11 is re-evaluated by GP-MEZA-02 for fitness before GP-MEZA-01 accepts it; the omission record is part of the evidence context. |
| C3 → C4 (Nucleus Sovereignty) | GP-MEZA-09 ↔ GP-MEZA-13 | A GP_RTOS task that must emit evidence over a constrained link passes its timing and priority context to GP-MEZA-13's compression selector. |
| C3 → C2 (AI Governor) | GP-MEZA-12 ↔ GP-MEZA-06 | A containment event that involves an AI-authorized action produces a fault signal that triggers GP-MEZA-06 human intervention review. |

---

## Chain 4 — Nucleus Sovereignty (GP-MEZA-13 through GP-MEZA-16)

**Chain theme:** Select a GP-owned compression mode from declared transport context, schedule
evidence fields by priority through the compressed link, recover from codebook divergence,
and gate high-consequence payloads on multi-node compression consensus.

### Technical decision boundaries

| Candidate | Unique technical decision boundary |
|---|---|
| **GP-MEZA-13** | Whether a GP-owned Nucleus compression mode, given declared transport context, is compatible with the decoder's expected context — making the selection part of the message envelope rather than a silent choice. |
| **GP-MEZA-14** | Whether a prioritized evidence field was delivered, degraded, or omitted within a declared compression budget — with the distinction carried into the transport receipt. |
| **GP-MEZA-15** | Whether a detected Nucleus codebook divergence should be resolved by resynchronization, checkpoint replay, or explicit loss reporting — with the chosen path bound to the affected message window. |
| **GP-MEZA-16** | Whether a bounded quorum of GP-controlled nodes agrees on the permitted compression/decompression context before a high-consequence payload is accepted — without treating a non-responding node as silent approval. |

### Input → receipt → next-handoff flow

**GP-MEZA-13 — Nucleus Context-Bounded Compression Selector**

- **Input:** Transport context (bandwidth, latency, evidence priority, decoding risk)
- **Constrained transformation:** Score permitted GP-owned Nucleus modes; select under
  constraints; bind mode to message envelope; verify decoder compatibility
- **State exposed:** Mode-selected / decoder-incompatible / constraint-rejected
- **Receipt:** Selection receipt with mode and context bound to envelope
- **Next handoff:** Selected mode and context flow into GP-MEZA-14 transport scheduling;
  decoder-incompatibility triggers renegotiation or explicit denial

**GP-MEZA-14 — Compression-Aware Evidence Priority Transport**

- **Input:** Evidence fields + priority classes + compression budget + transport window
- **Constrained transformation:** Classify fields; allocate budget; schedule into transport
  window; encode; record omitted or degraded fields
- **State exposed:** Delivered / degraded / omitted per field
- **Receipt:** Degradation record with field identity and priority preserved
- **Next handoff:** Delivered fields proceed to the receiver's evidence store; degradation
  record flows to GP-MEZA-02 fitness evaluation; omitted fields trigger re-scheduling

**GP-MEZA-15 — Nucleus Codebook Integrity Recovery Protocol**

- **Input:** Sender and receiver context identifiers + affected message window
- **Constrained transformation:** Compare context identifiers; classify divergence; select
  approved recovery path (resynchronization, checkpoint replay, or loss reporting)
- **State exposed:** Synchronized / replayed / loss-declared
- **Receipt:** Window receipt with recovered and lost segments identified
- **Next handoff:** Synchronized or replayed context resumes GP-MEZA-13/14 flow;
  loss-declared windows route to GP-MEZA-14 for degradation recording

**GP-MEZA-16 — Multi-Node Compression Consensus Gate**

- **Input:** Context proposal + bounded node attestations + quorum rule + timeout
- **Constrained transformation:** Collect attestations within timeout; evaluate quorum;
  record disagreement, absent, and agreeing nodes; accept or reject
- **State exposed:** Accepted / rejected / quorum-not-met / timeout
- **Receipt:** Acceptance receipt bound to payload window
- **Next handoff:** Accepted context allows payload processing; rejected context routes to
  GP-MEZA-15 for recovery or explicit denial

### Cross-chain bridges from Chain 4

| Bridge | Direction | Technical connection |
|---|---|---|
| C4 → C1 (Control-to-Evidence) | GP-MEZA-14 ↔ GP-MEZA-02 | Evidence degraded or omitted during transport is evaluated by GP-MEZA-02; the degradation record from GP-MEZA-14 is part of the fitness vector. |
| C4 → C3 (Real-Time Sovereignty) | GP-MEZA-13 ↔ GP-MEZA-09 | The compression selection receives timing and priority context from GP-MEZA-09's scheduler boundary; a missed deadline changes the permitted mode set. |
| C4 → C5 (Sovereign Watchback) | GP-MEZA-16 ↔ GP-MEZA-17 | The multi-node consensus pattern in GP-MEZA-16 (quorum, absent-node discipline, revocable acceptance) parallels the posture mesh consent pattern in GP-MEZA-17. |

---

## Chain 5 — Sovereign Watchback (GP-MEZA-17 through GP-MEZA-20)

**Chain theme:** Collect only operator-consented local posture signals, link a local agent's
delegated authority through its tool actions to a secure handoff, resolve inside/outside
telemetry disagreements with a ranked verification plan, and close an incident lifecycle with
a verifiable closure proof.

### Technical decision boundaries

| Candidate | Unique technical decision boundary |
|---|---|
| **GP-MEZA-17** | Whether an operator-consented posture signal, given its source approval, freshness window, and revocation state, still supports a bounded posture recommendation — invalidated when any prerequisite expires. |
| **GP-MEZA-18** | Whether a local agent's delegated authority, after executing a tool action, transfers only the remaining scoped authority remainder to the next agent — preventing inheritance of authority beyond what was originally delegated. |
| **GP-MEZA-19** | Whether disagreement between local, Pi, and cloud observations is the result of delay, partition, filtering, or compromise — producing a ranked verification plan rather than a silent source selection. |
| **GP-MEZA-20** | Whether an incident's containment, corrective action, validation evidence, and residual risk collectively satisfy an authorized closeout gate — with closure requiring a validation predecessor, not a status-field change. |

### Input → receipt → next-handoff flow

**GP-MEZA-17 — Operator-Controlled Device Safety Posture Mesh**

- **Input:** Approved signal sources + consent state + freshness window
- **Constrained transformation:** Register approved sources; collect signals under consent;
  evaluate freshness and scope; derive bounded posture recommendation; revoke when any
  prerequisite expires
- **State exposed:** Recommended / invalidated / revoked
- **Receipt:** Posture recommendation with consent and source state
- **Next handoff:** Valid recommendation flows to GP-MEZA-18 as authority context; revocation
  event triggers GP-MEZA-20 incident record or GP-MEZA-19 divergence check

**GP-MEZA-18 — Local Agent Authority and Handoff Chain**

- **Input:** Enrollment/handoff ticket + authority scope + requested tool action
- **Constrained transformation:** Validate single-use ticket; bind action to authority scope;
  execute or reject; transfer only remaining scope; record rollback or completion
- **State exposed:** Executed / rejected / rolled-back / authority-transferred
- **Receipt:** Handoff digest with scoped authority remainder
- **Next handoff:** Remaining scope passes to next agent with a predecessor digest; rollback
  state routes to GP-MEZA-20 incident lifecycle; authority receipt available to GP-MEZA-07
  SoD evaluation

**GP-MEZA-19 — Inside/Outside Telemetry Divergence Resolver**

- **Input:** Observation set (local, Pi, cloud) + source trust context + time window
- **Constrained transformation:** Collect with source context; align timestamps and scope;
  classify divergence; rank bounded verification actions by trust, uncertainty, and impact
- **State exposed:** Agreed / delayed / filtered / possibly-compromised
- **Receipt:** Ranked verification plan (not a truth claim)
- **Next handoff:** Verification actions are independently executable; escalated divergence
  routes to GP-MEZA-06 human review; resolved agreement closes to GP-MEZA-20 or GP-MEZA-03

**GP-MEZA-20 — Incident-to-Remediation Closure Proof**

- **Input:** Incident record + containment record + corrective action + validation evidence +
  residual risk
- **Constrained transformation:** Open and classify incident; bind containment; record
  corrective action; validate resulting state; close or retain residual risk with
  authorization receipt
- **State exposed:** Open / contained / corrected / validated / closed-with-residual /
  closed
- **Receipt:** Lifecycle closure proof with authorization receipt
- **Next handoff:** Closed proof is independently reviewable; residual risk record flows to
  GP-MEZA-01 control evaluation or GP-MEZA-17 posture update; closure proof available to
  GP-MEZA-04 audit export

### Cross-chain bridges from Chain 5

| Bridge | Direction | Technical connection |
|---|---|---|
| C5 → C1 (Control-to-Evidence) | GP-MEZA-20 ↔ GP-MEZA-04 | The closure proof from GP-MEZA-20 is an evidence input to GP-MEZA-04's audit export; residual risk is an explicitly unresolved entry in the manifest. |
| C5 → C2 (AI Governor) | GP-MEZA-18 ↔ GP-MEZA-07 | The single-agent authority handoff in GP-MEZA-18 is evaluated for multi-agent SoD compliance by GP-MEZA-07 when more than one agent participates in the chain. |
| C5 → C3 (Real-Time Sovereignty) | GP-MEZA-19 ↔ GP-MEZA-03 | The inside/outside observation disagreement pattern in GP-MEZA-19 is the telemetry-level instance of the compliance reconciliation pattern in GP-MEZA-03; both emit a verification route. |

---

## Summary: shared technical spine

All five chains implement the same spine:

`scoped authority/context → constrained transformation → explicit accepted/unresolved/degraded/denied state → append-oriented receipt → independently reviewable next action`

| Spine element | Chain 1 instance | Chain 2 instance | Chain 3 instance | Chain 4 instance | Chain 5 instance |
|---|---|---|---|---|---|
| Scoped authority/context | Control interpretation + boundary | Agent identity + policy version | Task descriptor + policy epoch | Transport context + Nucleus mode | Consent state + delegation ticket |
| Constrained transformation | Predicate compilation; fitness gate; reconciliation; redaction | Authority graph compilation; intervention binding; SoD expansion; replay | Scheduler admission; state gate; deadline partition; fault isolation | Mode selection; field scheduling; codebook recovery; quorum gate | Posture derivation; authority transfer; divergence classification; lifecycle gate |
| Explicit state | Satisfying / non-satisfying / unresolved | Authorized / denied / SoD-conflict / non-reproducible | Scheduled / committed / deferred / isolated | Selected / degraded / synchronized / accepted | Recommended / executed / verified / closed |
| Append-oriented receipt | Execution receipt; evidence-use receipt; reconciliation record; package manifest | Governance receipt; intervention receipt; SoD decision; capsule digest | Provenance receipt; transition receipt; omission record; containment receipt | Selection receipt; degradation record; window receipt; acceptance receipt | Posture recommendation; handoff digest; verification plan; closure proof |
| Independently reviewable next action | Re-collection; verification route; audit package delivery | Authority recompilation; human review; separation enforcement; capsule audit | Evidence re-queue; state retry; deferral reconciliation; release observation | Mode renegotiation; field rescheduling; context resync; payload retry | Posture revocation; rollback; escalation; residual-risk retention |

---

## Evidence and claim discipline

- This document claims no measured latency, throughput, compression ratios, deployment
  states, customer outcomes, or certifications. Add a metric only with a dated, reproducible
  evidence record reviewed by counsel.
- Each candidate has a separate inventive center. Do not merge candidates merely to reduce
  filing cost; merge only where the actual disclosure supports one coherent inventive
  combination.
- No candidate uses AtomBeam or NeurPac technology, terminology, code, patent rights, or
  ownership claims. The GP-only boundary applies throughout.
- No new candidate numbers are created in this document. All docket IDs appear in the
  GP-MEZA manifest.
- Do not label any candidate "Patent Pending" unless a corresponding application has
  actually been filed and a receipt exists.
