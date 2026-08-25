#!/usr/bin/env python3
"""Generate the GP-MEZA provisional-draft packets and drawing specifications.

The output is intentionally a counsel-review draft set. It does not submit to the
USPTO, invent filing receipts, or determine inventorship/patentability.
"""

from __future__ import annotations

import html
import re
import subprocess
from pathlib import Path

from docx import Document
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
APP_DIR = ROOT / "patent-filing/applications"
SPEC_DIR = ROOT / "patent-filing/drawings/specs"

INVENTOR = "James Collins"
APPLICANT = "Guardian Posse"
ENTITY = "Micro entity — user supplied as verified; counsel/USPTO verification required"
DISCLOSURE = "None known as of the user-supplied disclosure history; counsel review required"


# Each entry is an inventive center, not a claim to a result mandated by regulation.
PACKETS = [
    ("01", "control-execution-graph", "CONTROL INTENT GRAPH COMPILATION SYSTEM WITH VERSIONED CONTROL INTERPRETATION, EVIDENCE DEPENDENCY RESOLUTION, AND UNRESOLVED-STATE EXECUTION GATING",
     "Control-to-Evidence", "CMMC and NIST control evidence must be scoped to a system boundary and a versioned control interpretation.",
     "a Control Intent Graph that compiles a selected control interpretation into ordered predicates, evidence dependencies, and unresolved-state edges before an execution run is allowed.",
     "The compiler keeps control meaning, executable predicates, and evidence dependencies linked by stable node identifiers; an unresolved dependency produces a non-satisfying state rather than silently passing.",
     "Control Intent Graph; Predicate Compiler; Evidence Dependency Set; Boundary Context; Execution Receipt",
     ["receive a control interpretation and boundary context", "normalize the interpretation into typed graph nodes", "compile predicates and evidence dependencies", "evaluate prerequisites and unresolved edges", "emit a signed execution receipt and evidence request"]),
    ("02", "evidence-freshness-gate", "EVIDENCE FITNESS VECTOR EVALUATION SYSTEM WITH PROVENANCE, COLLECTION-AUTHORITY, VALIDITY-WINDOW, AND PREDECESSOR-INTEGRITY GATING FOR FAIL-CLOSED CONTROL EVIDENCE ADMISSION",
     "Control-to-Evidence", "Assessors need evidence that is timely, attributable, and collected in a competent context rather than merely present in a repository.",
     "an Evidence Fitness Vector and a fail-closed Evidence Competence Gate that evaluates provenance, collection authority, time window, scope, integrity predecessor, and collector context together.",
     "The gate separates evidence existence from evidence usability and records the failing dimension, preventing a stale or context-incompatible artifact from silently satisfying a control.",
     "Evidence Fitness Vector; Competence Gate; Collection Context; Validity Window; Predecessor Digest",
     ["receive an evidence reference and requested control scope", "construct the fitness vector from collection metadata", "compare each dimension with the control window", "apply the fail-closed gate", "issue a reason-coded evidence-use receipt"]),
    ("03", "dual-view-reconciliation", "VERIGATE DUAL-VIEW COMPLIANCE ATTESTATION SYSTEM WITH INSIDE-OUTSIDE OBSERVATION ALIGNMENT, BOUNDED DIVERGENCE CLASSIFICATION, AND REASON-CODED VERIFICATION ROUTING",
     "Control-to-Evidence", "Local and external observers can disagree about whether a control condition exists, especially across delayed or partitioned links.",
     "a Dual-View Reconciliation Record that compares inside-node observations with outside-service observations using aligned observation windows, source confidence, and a bounded divergence state.",
     "The resolver preserves both observations, computes a disagreement class, and routes the class to a verification action instead of discarding one view or choosing the newer timestamp blindly.",
     "Inside Observation; Outside Observation; Alignment Window; Divergence Class; Verification Route",
     ["collect inside and outside observations", "align observations to a declared window", "classify agreement, delay, absence, or contradiction", "select a bounded verification route", "seal the reconciliation record"]),
    ("04", "auditor-proof-composer", "LEAST-DISCLOSURE AUDITOR PROOF PACKAGE COMPOSITION SYSTEM WITH CONTROL-SCOPED EVIDENCE SLICING, DETERMINISTIC REDACTION, HASH MANIFESTING, AND VERIFIER INSTRUCTION BINDING",
     "Control-to-Evidence", "An audit export must disclose enough evidence to verify a requested scope without exposing unrelated customer or operational data.",
     "a Proof Package Composer that creates a least-disclosure manifest binding requested controls, permitted evidence slices, redactions, hashes, and verifier instructions.",
     "The composer prevents an export from being treated as complete unless every requested scope item is mapped to an included, redacted, or explicitly unresolved package entry.",
     "Audit Scope; Evidence Slice; Redaction Rule; Package Manifest; Verification Instruction",
     ["receive an authorized audit scope", "resolve permitted evidence slices", "apply deterministic redaction rules", "bind hashes and unresolved entries into a manifest", "write a verifier-oriented package"]),
    ("05", "ai-action-compiler", "GOVERNANCE-CONSTRAINED AI ACTION COMPILATION SYSTEM WITH AUTHORITY-GRAPH RESOLUTION, CAPABILITY-EDGE VALIDATION, RESOURCE-CEILING ENFORCEMENT, AND EXPLICIT DENIAL RECEIPTS",
     "AI Governor", "An AI proposal may be syntactically valid while exceeding the agent's authority, resource budget, or permitted tool scope.",
     "an AI Action Compiler that transforms a proposal into an Authority Graph with policy predicates, capability edges, resource ceilings, and an explicit deny path.",
     "The action cannot reach an executor until every authority edge and resource predicate is resolved; a policy change invalidates the compiled action rather than modifying it in place.",
     "Action Proposal; Authority Graph; Capability Edge; Resource Ceiling; Deny Receipt",
     ["receive a proposed action and agent identity", "compile required authority and capability edges", "evaluate policy predicates and resource ceilings", "deny or authorize without partial execution", "emit an action-bound governance receipt"]),
    ("06", "oversight-intervention-receipt", "HUMAN-OVERSIGHT AI INTERVENTION ATTESTATION SYSTEM WITH PROPOSAL-DIGEST, MODEL-CONTEXT, POLICY-VERSION, DECISION-STATE, AND POST-ACTION VERIFICATION RECEIPT BINDING",
     "AI Governor", "Human approval, hold, override, and escalation decisions can become detached from the model context and executed action.",
     "an Intervention Receipt that binds a human decision to the proposal digest, model/configuration context, policy version, action state, and post-action verification.",
     "The receipt preserves the exact point of intervention and distinguishes approval, hold, override, and escalation, including an explicit state when execution was prevented.",
     "Proposal Digest; Model Context; Human Decision; Policy Version; Post-Action Check",
     ["capture the proposed action context", "place the action in an interruptible state", "record an authorized human decision", "resume, cancel, or escalate the action", "bind post-action verification to the decision"]),
    ("07", "agent-separation-gate", "MULTI-AGENT SEPARATION-OF-DUTY ENFORCEMENT SYSTEM WITH DELEGATED ROLE-GRAPH EXPANSION, AUTHORITY-POSITION INCOMPATIBILITY EVALUATION, AND FAIL-CLOSED ACTION-CHAIN ADMISSION",
     "AI Governor", "A cooperating group of agents can accidentally allow one identity to propose, approve, execute, and attest the same action.",
     "a Separation-of-Duty Gate that evaluates role incompatibility across an action graph and blocks a chain when the same principal occupies forbidden authority positions.",
     "The gate reasons over the whole action chain, including delegated identities and handoffs, rather than checking only the current request's token.",
     "Action Graph; Role Assignment; Incompatibility Set; Delegation Edge; SoD Decision",
     ["construct the action role graph", "expand delegated identities", "evaluate incompatible role combinations", "allow a separated chain or deny it", "record the role-level decision"]),
    ("08", "offline-replay-capsule", "OFFLINE AI DECISION REPRODUCIBILITY CAPSULE SYSTEM WITH MODEL-IDENTITY, CONTEXT-DIGEST, TOOL-RESULT, RESOURCE-BUDGET, AND REPLAY-VERDICT BINDING",
     "AI Governor", "A disconnected or local AI decision may be impossible to review later if its model, context, tools, and resource limits were not captured together.",
     "a Reproducibility Capsule that stores model/config identity, approved context digest, tool-result digests, resource limits, and a replay verdict for a local decision.",
     "The capsule distinguishes exact replay, bounded replay, and non-reproducible outcomes and records the reason without claiming that model output is deterministic when it is not.",
     "Model Identity; Context Digest; Tool Digest; Resource Budget; Replay Verdict",
     ["capture the local decision envelope", "digest approved context and tool results", "record model/configuration and budget", "attempt a bounded replay", "issue a replay verdict and capsule digest"]),
    ("09", "rtos-task-provenance", "PCM^RTOS TASK-PROVENANCE SCHEDULING SYSTEM WITH CAPABILITY-BUDGET, PRIORITY, PREDECESSOR-STATE, AND TIMING-RECEIPT VALIDATION AT A REAL-TIME SCHEDULER BOUNDARY",
     "Real-Time Sovereignty", "Real-time task execution needs provenance without allowing evidence work to disrupt the timing contract.",
     "a Task Provenance Scheduler that binds task identity, priority, declared capability, resource budget, and predecessor state at the scheduler boundary.",
     "Only scheduler-observed transitions receive provenance; deferred evidence work is queued separately and cannot retroactively claim execution-time facts.",
     "Task Descriptor; Capability Budget; Scheduler Boundary; Predecessor State; Timing Receipt",
     ["admit a task descriptor", "validate capability and resource budget", "schedule the task under a declared priority", "capture boundary transitions", "emit timing-aware provenance"]),
    ("10", "pcmrtos-state-gate", "PCM^RTOS POLICY-EPOCH STATE TRANSITION AUTHORIZATION SYSTEM WITH TASK-AUTHORITY, WRITE-CLASS, PREDECESSOR-STATE, AND PERSISTENT-STATE RECEIPT CONJUNCTION",
     "Real-Time Sovereignty", "Persistent state changes in a real-time system need authorization tied to the task and predecessor state, not only a writable address.",
     "a State Transition Gate that permits a persistent-state write only when task authority, state predecessor, write class, and policy epoch jointly match.",
     "The gate rejects stale or replayed transitions and records the exact predecessor and policy epoch that authorized a permitted state change.",
     "State Record; Task Authority; Write Class; Policy Epoch; Transition Receipt",
     ["read the current state predecessor", "validate task authority and write class", "compare the policy epoch", "commit or reject the transition", "seal the transition receipt"]),
    ("11", "deadline-evidence-pipeline", "DEADLINE-PARTITIONED GOVERNANCE EVIDENCE PIPELINE WITH CONTROL-CRITICAL AND DEFERRED WORK QUEUES, BUDGETED DEFERRAL RECORDS, AND COMPLETION-STATE RECEIPTS",
     "Real-Time Sovereignty", "Governance evidence must be collected without making a hard real-time control path miss its deadline.",
     "a Deadline-Aware Evidence Pipeline that partitions control-critical operations from deferred evidence work and records skipped, delayed, and completed evidence operations.",
     "The pipeline's scheduler reserves a timing budget for control work and creates an honest omission record when evidence collection cannot run within the declared window.",
     "Control-Critical Queue; Evidence Queue; Deadline Budget; Deferral Record; Completion Receipt",
     ["declare control and evidence work classes", "reserve the control deadline budget", "execute or defer evidence work", "record the reason and timing of deferral", "reconcile completion without rewriting history"]),
    ("12", "fault-containment-receipt", "CROSS-LAYER REAL-TIME FAULT CONTAINMENT RECEIPT SYSTEM WITH DETECTION-SCOPE CHAINING, ISOLATION-ACTION RECORDING, RECOVERY-CONDITION VALIDATION, AND INDEPENDENT RELEASE OBSERVATION",
     "Real-Time Sovereignty", "A fault can be detected at one layer while isolation and recovery occur at another, leaving no coherent proof of containment.",
     "a Fault Containment Receipt that chains detection, affected task/node, isolation action, recovery condition, and independently observed release state.",
     "The receipt cannot close while any required containment predecessor is missing, and it preserves a pending state across restart or communication loss.",
     "Fault Signal; Affected Scope; Isolation Action; Recovery Condition; Release Observation",
     ["capture a fault signal", "resolve the affected task or node scope", "apply an isolation action", "evaluate the recovery condition", "record independent release observation"]),
    ("13", "nucleus-context-selector", "NUCLEUS COMPRESSION MODE SELECTION SYSTEM WITH CONSTRAINT-BOUND TRANSPORT CONTEXT, MODE-SELECTION RECEIPT, AND DECODER-VERIFIABLE MODE DECLARATION FOR GOVERNED CODEC SESSIONS",
     "Nucleus Sovereignty", "A constrained link may need different GP-owned compression behavior depending on latency, bandwidth, evidence priority, and decoding risk.",
     "a Context-Bounded Compression Selector that chooses among GP-owned Nucleus modes using a declared transport context and emits the reason for the selection.",
     "The selector makes the context and selected mode part of the message envelope so the decoder can reject an incompatible mode instead of guessing.",
     "Transport Context; Mode Table; Evidence Priority; Decoder Guard; Selection Receipt",
     ["declare the transport context", "score permitted Nucleus modes", "select a mode under constraints", "bind the mode to the message envelope", "verify decoder compatibility"]),
    ("14", "priority-evidence-transport", "COMPRESSION-AWARE GOVERNANCE EVIDENCE FIELD SCHEDULING SYSTEM WITH PRIORITY-ORDERED TRANSPORT, PER-FIELD SEQUENCE RECEIPTS, AND EXPLICIT LOSS-DISCLOSURE STATES",
     "Nucleus Sovereignty", "A bandwidth-constrained link can deliver low-value data while delaying the evidence fields needed to make a decision.",
     "a Priority Transport Scheduler that orders evidence fields under a declared compression budget and reports loss or degradation per field.",
     "The scheduler preserves field identity and priority through encoding and emits a degradation explanation when the transport budget is exhausted.",
     "Evidence Field; Priority Class; Compression Budget; Transport Window; Degradation Record",
     ["classify evidence fields", "allocate the compression budget", "schedule fields into a transport window", "encode and transmit the selected set", "record omitted or degraded fields"]),
    ("15", "nucleus-recovery-protocol", "NUCLEUS CODEBOOK DIVERGENCE RECOVERY SYSTEM WITH CONTEXT-INTEGRITY DETECTION, QUALIFIED PREDECESSOR RECEIPTS, AND AMBIGUOUS-WINDOW ACCEPTANCE PREVENTION",
     "Nucleus Sovereignty", "A local compression context can diverge from the decoder context after interruption, update, or partial recovery.",
     "a GP-owned Codebook Recovery Protocol that detects context divergence, selects an approved recovery path, and binds recovery evidence to the affected message window.",
     "The receiver rejects ambiguous context and chooses between resynchronization, replay from a checkpoint, and explicit loss reporting.",
     "Codebook Context; Divergence Signal; Recovery Path; Checkpoint; Window Receipt",
     ["compare sender and receiver context identifiers", "classify divergence", "select an approved recovery path", "resynchronize or replay from a checkpoint", "report recovered and lost windows"]),
    ("16", "compression-consensus-gate", "MULTI-NODE NUCLEUS COMPRESSION ACCEPTANCE SYSTEM WITH BOUNDED QUORUM VERIFICATION, PER-NODE CONTEXT RECEIPTS, MISSING-RESPONSE HANDLING, AND HIGH-CONSEQUENCE PAYLOAD GATING",
     "Nucleus Sovereignty", "High-consequence evidence should not be accepted when cooperating nodes disagree about the compression/decompression context.",
     "a Compression Consensus Gate that requires a bounded quorum of GP-controlled nodes to agree on the permitted context before acceptance.",
     "The gate records quorum membership, disagreement, timeout, and acceptance state without treating a missing node as silent approval.",
     "Context Proposal; Node Attestation; Quorum Rule; Timeout State; Acceptance Receipt",
     ["publish a context proposal", "collect bounded node attestations", "evaluate quorum and timeout", "accept or reject the context", "bind the result to the payload window"]),
    ("17", "operator-posture-mesh", "OPERATOR-CONSENTED DEVICE SAFETY POSTURE COLLECTION SYSTEM WITH SOURCE APPROVAL, FRESHNESS VALIDATION, COLLECTION-SCOPE CONTROL, AND POSTURE-RELEASE RECEIPT MESHING",
     "Sovereign Watchback", "Local posture signals can help protect an operator, but collection must be visible, approved, scoped, and revocable.",
     "a Posture Mesh that gathers only approved local signals, displays their sources, derives a bounded posture recommendation, and carries a revocable consent state.",
     "The recommendation is invalidated when consent, source approval, or signal freshness expires; the system does not infer permission from mere device connectivity.",
     "Consent State; Signal Source; Freshness Window; Posture Vector; Revocation Event",
     ["register approved signal sources", "collect signals under consent", "evaluate freshness and scope", "derive a bounded posture recommendation", "revoke and invalidate affected recommendations"]),
    ("18", "agent-authority-handoff", "LOCAL AGENT AUTHORITY TRANSFER SYSTEM WITH SCOPED AUTHORITY-REMAINDER VALIDATION, EXPIRY AND REVOCATION STATE, PREDECESSOR-DIGEST BINDING, AND HANDOFF RECEIPT RETURN",
     "Sovereign Watchback", "A local agent action can become unaccountable when delegated authority, tool execution, and handoff are recorded in separate systems.",
     "an Authority Handoff Chain linking delegated authority, requested tool action, approval, execution result, secure handoff, and rollback state.",
     "Every handoff carries a scoped authority remainder and a predecessor digest, preventing a receiving agent from inheriting broader authority than was delegated.",
     "Enrollment Ticket; Authority Scope; Tool Action; Handoff Digest; Rollback State",
     ["validate a single-use enrollment or handoff ticket", "bind the requested action to authority scope", "execute or reject the tool action", "transfer only the remaining scope", "record rollback or completion"]),
    ("19", "telemetry-divergence-resolver", "VERIGATE TELEMETRY DIVERGENCE RECONCILIATION SYSTEM WITH INSIDE-OUTSIDE OBSERVATION WINDOWS, SOURCE-CONTEXT PRESERVATION, BOUNDED DISAGREEMENT CLASSIFICATION, AND ATTESTED VERIFICATION PLAN SELECTION",
     "Sovereign Watchback", "Local, Pi, and cloud observations can disagree because of delay, partition, filtering, or compromise.",
     "a Divergence Resolver that preserves each observation, classifies the disagreement, and generates a ranked verification plan instead of silently selecting a source.",
     "The plan is constrained by source trust, time uncertainty, impact, and available verification actions; it is not a truth claim based on one feed.",
     "Observation Set; Trust Context; Divergence Class; Impact Score; Verification Plan",
     ["collect observations with source context", "align timestamps and scope", "classify the divergence", "rank bounded verification actions", "close or escalate with a preserved record"]),
    ("20", "incident-closure-proof", "CRTA-BOUND INCIDENT-TO-REMEDIATION CLOSURE SYSTEM WITH RANKED VERIFICATION PREDECESSORS, CORRECTIVE-ACTION STATE VALIDATION, RESIDUAL-RISK ACCEPTANCE, AND TAMPER-EVIDENT CLOSEOUT RECEIPTS",
     "Sovereign Watchback", "Incident workflows often record detection and remediation separately, making closure difficult to verify.",
     "a Closure Proof that binds incident identity, containment, corrective action, validation evidence, remaining risk, and authorized closeout into one lifecycle record.",
     "The closeout gate requires a validation predecessor and preserves residual risk when remediation is incomplete; closure cannot be created by changing a status field alone.",
     "Incident Record; Containment Record; Corrective Action; Validation Evidence; Residual Risk",
     ["open and classify the incident", "bind containment evidence", "record corrective action", "validate the resulting state", "close or retain residual risk with an authorization receipt"]),
    ("21", "graph-network-provenance", "GRAPH-INDEXED NETWORK PATH PROVENANCE SYSTEM WITH INTERFACE NODES, POLICY EDGES, OBSERVATION WINDOWS, ROUTE-TRANSITION REASONS, AND DECLARED-VERSUS-OBSERVED PATH RECEIPTS",
     "Network Knowledge Fabric", "Network visibility is often a list of devices or routes without a durable explanation of how a packet, service, or evidence item traversed the boundary.",
     "a Network Path Provenance Graph that represents nodes, interfaces, policy edges, observation windows, and route transitions as a linked path object.",
     "The graph preserves the observed path and the reason for each path transition, allowing a verifier to distinguish a declared route from an observed route without collapsing either view.",
     "Path Graph; Interface Node; Policy Edge; Observation Window; Route Receipt",
     ["collect scoped topology observations", "normalize interfaces and policy edges", "construct the candidate path graph", "compare declared and observed transitions", "seal a path provenance receipt"]),
    ("22", "egress-route-selector", "DATA-CLASS AND TRUST-CONTEXT BOUNDED SECURE EGRESS ROUTE SELECTION SYSTEM WITH DESTINATION AUTHORIZATION, ROUTE-COST CONSTRAINTS, REJECTED-ALTERNATIVE RECORDING, AND DENIAL RECEIPTS",
     "Network Knowledge Fabric", "An egress decision may satisfy connectivity while exceeding a data-class, geography, trust, or resource boundary.",
     "a Context-Bounded Egress Selector that compiles destination, data class, trust context, route cost, and authorization constraints before selecting a route.",
     "The selector records rejected alternatives and cannot treat an unavailable route as an implicit authorization to use a broader route.",
     "Egress Request; Destination Context; Route Candidate; Constraint Set; Selection Receipt",
     ["receive an egress request and data context", "enumerate permitted route candidates", "evaluate route constraints", "select or explicitly deny a route", "record selected and rejected candidates"]),
    ("23", "network-twin-reconciliation", "VERIGATE NETWORK-TWIN RECONCILIATION SYSTEM WITH LOCAL, EDGE, AND EXTERNAL OBSERVATION ALIGNMENT, TOPOLOGY-WINDOW COMPARISON, AND BOUNDED DIVERGENCE VERIFICATION ROUTING",
     "Network Knowledge Fabric", "Inside sensors, edge relays, and outside services can report different network states because of delay, partition, filtering, or observation scope.",
     "a Network Twin Reconciliation record that preserves local, edge, and external observations and classifies their disagreement against an aligned topology window.",
     "The resolver emits a bounded verification action for each disagreement class instead of choosing one observer as the universal truth source.",
     "Local Twin; Edge Twin; External Twin; Alignment Window; Divergence Route",
     ["collect scoped network-twin observations", "align topology and time windows", "classify agreement or divergence", "select a verification route", "seal the reconciliation record"]),
    ("24", "network-trust-handoff", "SCOPED TRUST-BUDGET SECURE COMMUNICATIONS HANDOFF SYSTEM WITH RELAY-BOUND AUTHORITY REMAINDER, EXPIRY, REVOCATION, UNUSED-AUTHORITY RETURN, AND CHAINED HANDOFF RECEIPTS",
     "Network Knowledge Fabric", "A network relay may need to delegate a narrow trust decision without transferring the authority to make unrelated route or data decisions.",
     "a Trust-Budget Handoff Chain that transfers a bounded network authority remainder with scope, expiry, predecessor digest, and revocation state.",
     "Each receiving relay can exercise only the remaining trust budget and must return a handoff receipt before the chain can close.",
     "Trust Budget; Relay Identity; Scope Remainder; Expiry State; Handoff Receipt",
     ["validate the originating trust budget", "bind a relay to a scoped remainder", "apply the network decision", "revoke or return unused authority", "seal the handoff chain"]),
    ("25", "video-temporal-priority-encoder", "CONTEXT-AWARE VIDEO TEMPORAL PRIORITY ENCODING SYSTEM WITH SCENE, EVIDENCE, AND TRANSPORT CLASSIFICATION, FRAME-WINDOW BIT-BUDGET ALLOCATION, AND PRIORITY-DISPOSITION RECEIPTS",
     "Sovereign Video Codec", "A video stream may contain frames with very different evidentiary or operational value, but a constrained encoder often treats every frame window alike.",
     "a Temporal Priority Encoder that assigns frame-window priority from declared scene, evidence, and transport context before selecting a GP-owned encoding treatment.",
     "The encoder preserves priority metadata through the frame window and reports which lower-priority content was delayed or degraded; it makes no unsupported performance claim.",
     "Frame Window; Temporal Priority; Encoding Context; Bit Budget; Priority Receipt",
     ["partition the input into frame windows", "assign declared temporal priorities", "allocate the encoding budget", "encode and annotate the window", "record delivered and degraded priority"]),
    ("26", "frame-window-integrity", "FRAME-WINDOW CRTA INTEGRITY CHAIN SYSTEM WITH CODING-CONTEXT BINDING, PREDECESSOR-DIGEST LINKAGE, WINDOW-LEVEL ALTERATION AND REPLAY DETECTION, AND REASON-CODED VERDICTS",
     "Sovereign Video Codec", "A video hash or stream-level checksum may not identify which temporal window was altered, dropped, or replayed.",
     "a Frame-Window Integrity Codec that binds frame order, selected coding context, predecessor digest, and frame-window digest into an append-oriented media chain.",
     "The decoder can identify the affected window and distinguish loss, reordering, alteration, and context mismatch without claiming that an intact digest proves scene truth.",
     "Frame Window; Coding Context; Predecessor Digest; Window Digest; Integrity Verdict",
     ["segment the media stream into windows", "bind each window to coding context", "compute predecessor and window relationships", "decode and verify the chain", "issue a reason-coded integrity verdict"]),
    ("27", "low-latency-keyframe-recovery", "LATENCY-BOUNDED VIDEO KEYFRAME RECOVERY SYSTEM WITH DEPENDENCY-WINDOW SELECTION, INTEGRITY-CONSTRAINED RECOVERY SOURCES, EXPLICIT REPLAY-GAP MARKING, AND RECOVERY RECEIPTS",
     "Sovereign Video Codec", "A stream interruption can cause a decoder to wait for an unbounded recovery path or accept frames from an incompatible context.",
     "a Keyframe Recovery Protocol that selects a recovery source and bounded replay window using declared latency, dependency, and integrity constraints.",
     "The protocol reports the exact recovery gap and prevents a recovered stream from being treated as continuous when intermediate frames were not available.",
     "Recovery Budget; Keyframe Candidate; Dependency Window; Replay Gap; Recovery Receipt",
     ["detect a frame dependency interruption", "enumerate permitted keyframe candidates", "select a bounded recovery window", "replay or explicitly mark the gap", "seal the recovery receipt"]),
    ("28", "codec-evidence-decoder", "RESOURCE-CONSTRAINED EDGE EVIDENCE DECODING SYSTEM WITH DECLARED PRIORITY MAPS, FRAME-WORK QUEUE SCHEDULING, DEFERRED-DECODE DISCLOSURE, AND COMPLETE-VERSUS-DEGRADED RECEIPT STATES",
     "Sovereign Video Codec", "An edge decoder may need to preserve evidence fields while operating under limited compute, memory, bandwidth, or timing.",
     "a Codec-Aware Evidence Decoder that uses a declared evidence priority map to select decode work and reports unperformed or degraded frame operations.",
     "The decoder separates a resource-limited decode result from a complete decode result and carries the distinction into the evidence receipt.",
     "Decode Context; Evidence Map; Resource Ceiling; Frame Work Queue; Decode Receipt",
     ["receive an encoded evidence window", "load the declared decode context", "schedule frame work under resource ceilings", "decode or defer selected work", "record complete and degraded results"]),
    ("29", "outcome-knowledge-compiler", "OUTCOME KNOWLEDGE GRAPH COMPILATION SYSTEM WITH SCOPED CONCEPT NORMALIZATION, CONSTRAINT AND MECHANISM EDGES, CAUSAL PATH VALIDATION, AND UNRESOLVED-OUTCOME RECEIPTS",
     "Graph-to-Outcome Intelligence", "A collection of controls, observations, and actions does not automatically explain how a technical state produces an operational outcome.",
     "an Outcome Knowledge Graph Compiler that transforms scoped concepts, constraints, evidence, and actions into typed causal and dependency edges.",
     "The compiler marks unsupported outcome edges as unresolved and preserves the path from an input concept through a technical mechanism to a declared outcome.",
     "Concept Node; Constraint Edge; Mechanism Node; Outcome Node; Graph Compile Receipt",
     ["receive scoped concepts and desired outcomes", "normalize concepts and relation types", "compile causal and dependency edges", "mark unsupported paths unresolved", "emit a graph compile receipt"]),
    ("30", "causal-outcome-ledger", "CRTA-SEALED EVIDENCE-TO-OUTCOME CAUSAL PATH LEDGER SYSTEM WITH MECHANISM-EDGE TRACEABILITY, SOURCE-SCOPE AND CONFIDENCE CONTEXT, UNRESOLVED-BREAK RECORDING, AND PATH RECEIPTS",
     "Graph-to-Outcome Intelligence", "Evidence is frequently presented as a flat list, making it difficult to inspect which observations support which technical and operational conclusions.",
     "a Causal Path Ledger that stores evidence-to-mechanism-to-outcome paths with source scope, confidence context, and unresolved breaks.",
     "The ledger can show a conclusion with its supporting path and can refuse to promote a conclusion when a required intermediate mechanism is missing.",
     "Evidence Node; Mechanism Edge; Outcome Path; Confidence Context; Path Ledger",
     ["ingest scoped evidence nodes", "connect evidence to mechanism edges", "construct candidate outcome paths", "identify missing or conflicting edges", "record the path state"]),
    ("31", "graph-conflict-resolver", "CROSS-DOMAIN CONCEPT CONFLICT ADJUDICATION SYSTEM WITH GRAPH-NAMESPACE NORMALIZATION, SOURCE-AUTHORITY AND TIME-SCOPE COMPARISON, CONFLICT CLASSIFICATION, AND MERGE-OR-PRESERVE DECISIONS",
     "Graph-to-Outcome Intelligence", "The same term, asset, event, or control can carry incompatible meanings across security, operations, compliance, and media systems.",
     "a Concept Conflict Resolver that compares graph namespaces, source authority, time scope, and relation type before merging or preserving competing concepts.",
     "The resolver avoids destructive deduplication and records why two concepts were merged, kept separate, or routed for human review.",
     "Graph Namespace; Concept Identity; Source Authority; Conflict Class; Merge Decision",
     ["receive concepts from bounded namespaces", "compare identity and relation context", "classify compatible and conflicting meanings", "merge, preserve, or escalate the concepts", "seal the merge decision"]),
    ("32", "graph-remediation-planner", "GRAPH-GUIDED GOVERNANCE REMEDIATION PLANNING SYSTEM WITH UNRESOLVED-EDGE IMPACT RANKING, AUTHORITY-SCOPE VALIDATION, RESOURCE-COST EVALUATION, AND VALIDATION-REACH PLAN RECEIPTS",
     "Graph-to-Outcome Intelligence", "A remediation plan can address a symptom while leaving the graph path that caused the outcome unchanged.",
     "a Remediation Planner that ranks actions by their effect on unresolved graph edges, authority scope, resource cost, and validation reach.",
     "The planner distinguishes an action that changes a graph edge from an action that merely records a comment and requires a validation predecessor before closeout.",
     "Unresolved Edge; Remediation Action; Authority Scope; Validation Reach; Plan Receipt",
     ["identify unresolved outcome paths", "generate permitted remediation actions", "rank actions by graph and resource effect", "execute or defer a selected action", "bind validation to the changed path"]),
    ("33", "video-stream-admission", "NETWORKED VIDEO STREAM ADMISSION AND SECURE-TRANSPORT GOVERNANCE SYSTEM WITH NETWORK-PATH, CODEC-CONTEXT, FRAME-PRIORITY, RESOURCE-BUDGET, AND EVIDENCE-HANDLING GATES",
     "Networked Video Edge", "Starting a media stream consumes network and edge resources before the system knows whether the stream can satisfy its declared priority and integrity requirements.",
     "a Stream Admission Gate that evaluates network path, codec context, frame priority, resource budget, and evidence handling before admitting a stream.",
     "The gate records the reason for admission, downgrade, or denial and prevents an admitted stream from silently changing its declared context.",
     "Stream Request; Network Path; Codec Context; Resource Budget; Admission Receipt",
     ["receive a stream request", "resolve network and codec context", "evaluate resource and priority constraints", "admit, downgrade, or deny the stream", "seal the admission decision"]),
    ("34", "media-clock-reconciliation", "MULTI-NODE MEDIA CLOCK AND EVIDENCE-EVENT RECONCILIATION SYSTEM WITH FRAME-TIMESTAMP ALIGNMENT, TRANSPORT-WINDOW CORRELATION, UNCERTAINTY-BOUND RECORDING, AND ALIGNMENT RECEIPTS",
     "Networked Video Edge", "Video frames, network packets, and evidence events may use different clocks, making order and latency conclusions unreliable.",
     "a Media Clock Reconciliation record that aligns node clock observations, frame timestamps, transport windows, and evidence events with an explicit uncertainty state.",
     "The system preserves clock uncertainty instead of inventing precision and uses the aligned window to qualify frame order and event correlation.",
     "Clock Sample; Frame Timestamp; Transport Window; Uncertainty Bound; Alignment Receipt",
     ["collect clock and frame timestamp samples", "estimate alignment and uncertainty", "correlate transport and evidence windows", "qualify or reject temporal relationships", "seal the alignment receipt"]),
    ("35", "edge-video-fault-relay", "EDGE VIDEO FAULT CONTAINMENT AND LAST-VALID-WINDOW RELAY SYSTEM WITH BOUNDED STREAM ISOLATION, RECOVERY-PATH ROUTING, UNRELATED-STREAM PROTECTION, AND RELEASE OBSERVATION",
     "Networked Video Edge", "A media fault can propagate through relays before the operator knows which stream, node, or decoder is affected.",
     "a Fault Containment Relay that isolates a bounded stream scope, preserves a last-valid frame-window context, and routes recovery without releasing unrelated streams.",
     "The relay separates containment from recovery and produces a closure state only after an independent observation confirms that the affected path is isolated.",
     "Fault Signal; Stream Scope; Containment Boundary; Last-Valid Window; Release Observation",
     ["detect a media or network fault", "resolve the affected stream scope", "isolate the bounded relay path", "route recovery from a valid context", "record independent release observation"]),
    ("36", "secure-transcode-context", "SECURE VIDEO TRANSCODE CONTEXT AUTHORIZATION SYSTEM WITH INPUT-OUTPUT PROFILE RESOLUTION, METADATA-MAPPING VALIDATION, EVIDENCE-POLICY ENFORCEMENT, AND TRANSFORMATION RECEIPTS",
     "Networked Video Edge", "Transcoding can change frame structure and metadata, so a downstream consumer may not know which security, priority, or evidence context survived.",
     "a Transcode Context Gate that permits a format transformation only when input context, output context, metadata mapping, and evidence policy are jointly resolved.",
     "The gate produces an explicit metadata-loss or context-change state instead of presenting the output as equivalent to the input.",
     "Input Context; Transcode Profile; Metadata Map; Output Context; Transformation Receipt",
     ["receive an encoded input context", "select an authorized transcode profile", "map preserved and changed metadata", "permit or reject the transformation", "seal the output-context receipt"]),
    ("37", "video-evidence-graph-index", "GRAPH-INDEXED VIDEO EVIDENCE ARCHIVE SYSTEM WITH FRAME-WINDOW, EVENT, OBSERVATION, CONTROL, NETWORK-PATH, AND OUTCOME EDGE BINDING WITHOUT SOURCE-MEDIA REWRITING",
     "Cross-Domain Media Evidence", "A video archive organized only by file and timestamp cannot answer which event, control, network path, or outcome a frame window supports.",
     "a Graph-Indexed Video Archive that links frame windows to typed events, observations, controls, network paths, and outcome nodes without rewriting the original media.",
     "The index preserves the source window and its graph relationships separately, enabling a verifier to inspect the evidence path without treating an annotation as an alteration of the media.",
     "Media Object; Frame Window; Event Node; Evidence Edge; Archive Receipt",
     ["register the original media object", "identify frame windows and event references", "attach typed graph edges", "preserve source and index separately", "issue an archive verification receipt"]),
    ("38", "incident-replay-capsule", "CRTA-BOUND INCIDENT REPLAY SYNCHRONIZATION CAPSULE SYSTEM WITH MEDIA-WINDOW AND CLOCK ALIGNMENT, NETWORK AND AGENT RECEIPT CORRELATION, AND EXPLICIT REPLAY-GAP DISCLOSURE",
     "Cross-Domain Media Evidence", "Incident review may combine video, network, agent, and control records that were captured at different times and contexts.",
     "a Replay Synchronization Capsule that binds selected media windows, clock alignment, network observations, agent receipts, and replay gaps into a bounded review sequence.",
     "The capsule distinguishes observed material from reconstructed ordering and makes missing or uncertain segments visible to the reviewer.",
     "Replay Window; Clock Alignment; Network Observation; Agent Receipt; Replay Gap",
     ["select an incident replay scope", "align media and non-media observations", "construct the bounded replay sequence", "mark missing or uncertain segments", "seal the replay capsule"]),
    ("39", "federated-media-consensus", "FEDERATED MEDIA EVIDENCE CONSENSUS SYSTEM WITH BOUNDED FRAME-WINDOW ATTESTATIONS, SOURCE-SCOPE AND INTEGRITY COMPARISON, MISSING-WINDOW HANDLING, AND QUALIFIED COMPOSITE VERDICTS",
     "Cross-Domain Media Evidence", "Multiple authorized nodes may hold partial media windows and disagree about whether a frame or event is complete.",
     "a Media Evidence Consensus protocol that compares bounded frame-window attestations, source scope, integrity state, and missing-window reports before accepting a composite evidence view.",
     "The protocol can accept a qualified composite, preserve disagreement, or reject a composite without treating an absent node as approval.",
     "Window Attestation; Source Scope; Missing Report; Consensus Rule; Composite Verdict",
     ["publish bounded window attestations", "collect source and missing-window context", "evaluate the consensus rule", "accept a qualified composite or preserve disagreement", "seal the composite verdict"]),
    ("40", "outcome-broadcast-receipt", "OUTCOME-BOUND SECURE MEDIA BROADCAST DELIVERY AND VERIFICATION RECEIPT SYSTEM WITH CONTEXTUAL WINDOW SELECTION, NETWORK-ROUTE BINDING, RECIPIENT ACKNOWLEDGEMENT, AND UNRESOLVED OUTCOME STATES",
     "Cross-Domain Media Evidence", "A broadcast may be delivered successfully while the receiver cannot prove which outcome, policy, or evidence context the media represented.",
     "an Outcome-Bound Broadcast Receipt that binds the broadcast context, selected media windows, network route, recipient acknowledgement, and declared outcome path.",
     "The receipt separates delivery acknowledgement from outcome verification and preserves a pending or unresolved state when the recipient cannot validate the declared path.",
     "Broadcast Context; Media Window; Network Route; Recipient Ack; Outcome Receipt",
     ["declare the broadcast and outcome context", "select and bind media windows", "deliver over an authorized network route", "collect recipient acknowledgement and validation", "seal delivery and outcome states"]),
]


# Candidate-specific architecture for the first twenty. These records keep each
# invention centered on one technical decision boundary while making typed
# predecessor/successor handoffs explicit. The handoffs describe portfolio
# relationships only; they do not assert priority, claim merger, or patentability.
FIRST_TWENTY_ARCHITECTURE = {
    "01": {
        "input": "a versioned control interpretation, declared system boundary, and optional predecessor digest",
        "boundary": "execution admission at the point where typed predicates and evidence dependencies are resolved",
        "states": "SATISFIED, OUT_OF_BOUNDARY, VERSION_MISMATCH, MISSING_PREDICATE, or UNRESOLVED_EVIDENCE",
        "receipt": "the control version, boundary digest, compiled node identifiers, unresolved edges, decision state, and predecessor digest",
        "handoff": "The execution receipt and unresolved evidence requests form typed inputs to GP-MEZA-02; GP-MEZA-01 does not decide whether a returned artifact is fresh or competent.",
        "target": "GP-MEZA-02",
        "embodiment": "An access-control interpretation identifies a protected system boundary, a policy version, executable predicates, and required evidence dependencies. The compiler assigns stable identifiers to those nodes. If a required collector result is absent, the run remains UNRESOLVED_EVIDENCE and the receipt identifies the missing edge; it is not converted into a passing control result.",
        "alternatives": "A graph may be represented as adjacency records, typed tuples, or another machine-readable form, provided unresolved dependencies remain explicit and the control version and boundary stay bound to the decision.",
        "scope": "This candidate does not determine evidence freshness, reconcile observers, or compose an auditor export; those are separate decision boundaries in GP-MEZA-02 through GP-MEZA-04.",
    },
    "02": {
        "input": "an evidence reference, requested control scope, collection metadata, collection-authority record, and predecessor digest",
        "boundary": "evidence-use admission at the point where every fitness-vector dimension is evaluated against the requested control window",
        "states": "USABLE, STALE, UNAUTHORIZED_COLLECTOR, SCOPE_MISMATCH, PREDECESSOR_MISMATCH, or CONTEXT_INCOMPETENT",
        "receipt": "the evidence digest, fitness-vector dimensions, applicable validity window, failed dimension, use decision, and predecessor digest",
        "handoff": "The reason-coded evidence-use receipt can become an observation input to GP-MEZA-03; GP-MEZA-02 does not resolve disagreement between independently competent observers.",
        "target": "GP-MEZA-03",
        "embodiment": "A referenced artifact is within its nominal date window, but its collector authorization expired before collection. The gate constructs the fitness vector, preserves the otherwise passing dimensions, emits UNAUTHORIZED_COLLECTOR for the failed authority dimension, and prevents the artifact from silently satisfying the requested control.",
        "alternatives": "Fitness dimensions may be represented as typed fields, a bit set with reason records, or a constrained graph, provided a failed dimension remains attributable and cannot be masked by a passing aggregate score.",
        "scope": "This candidate separates evidence existence from evidence usability. It does not compile the underlying control, select a truth source, or determine the contents of a least-disclosure export.",
    },
    "03": {
        "input": "inside-node and outside-service observations with source identity, scope, confidence context, timestamps, and a declared alignment window",
        "boundary": "reconciliation at the point where aligned observations are classified without allowing either observer to become the default truth source",
        "states": "AGREEMENT, DELAY, ABSENCE, CONTRADICTION, WINDOW_MISMATCH, or VERIFICATION_REQUIRED",
        "receipt": "both source observations, alignment-window data, confidence context, divergence class, selected verification route, and predecessor digest",
        "handoff": "The sealed reconciliation record supplies a bounded disagreement or agreement state to GP-MEZA-04; GP-MEZA-03 does not decide what an auditor is authorized to receive.",
        "target": "GP-MEZA-04",
        "embodiment": "An inside observer reports that a configuration state is present while an outside observer reports it absent during an overlapping observation window. The resolver retains both observations, classifies whether the difference is delay, absence, or contradiction, and emits a specific verification route instead of choosing the newer timestamp as truth.",
        "alternatives": "The observers may be local, edge, or authorized service components, and alignment may use bounded windows or uncertainty intervals, provided the original views and the basis for the divergence class remain reviewable.",
        "scope": "This candidate resolves a dual-view compliance observation. It does not perform the broader sovereign telemetry ranking of GP-MEZA-19 or the network-twin reconciliation of GP-MEZA-23.",
    },
    "04": {
        "input": "an authorized audit scope, control-to-evidence receipts, reconciliation records, disclosure rules, and evidence-slice references",
        "boundary": "package release at the point where every requested scope item is mapped to an included, redacted, or explicitly unresolved manifest entry",
        "states": "RELEASABLE, SCOPE_UNAUTHORIZED, EVIDENCE_OMITTED, REDACTION_UNRESOLVED, HASH_MISMATCH, or VERIFIER_INCOMPLETE",
        "receipt": "the requested scope, included evidence-slice digests, redaction rules and reasons, unresolved entries, package hash, and independent verification instructions",
        "handoff": "An authorized proof-package manifest may provide evidence context to GP-MEZA-05, but it transfers no agent authority and does not authorize an AI action.",
        "target": "GP-MEZA-05",
        "embodiment": "An auditor requests evidence for a defined control subset. The composer resolves permitted slices, replaces a restricted field with a reason-coded redaction entry, binds each included slice and unresolved item into the manifest, and withholds release if a requested item has no included, redacted, or unresolved disposition.",
        "alternatives": "Evidence may be copied, referenced, or selectively disclosed, provided the manifest preserves the requested scope, disposition of every item, integrity relationships, and verifier instructions.",
        "scope": "This candidate concerns least-disclosure package completeness and verification. It does not determine whether the source control executed or whether an AI actor may consume the package.",
    },
    "05": {
        "input": "a proposed AI action, agent identity, role assignment, policy epoch, permitted tool scope, resource ceiling, and predecessor evidence context",
        "boundary": "action compilation before any executor receives the action, with every authority, capability, policy, and resource edge resolved",
        "states": "AUTHORIZED, OUT_OF_SCOPE, AUTHORITY_MISSING, CAPABILITY_DENIED, BUDGET_EXCEEDED, or POLICY_EPOCH_STALE",
        "receipt": "the proposal digest, agent and role identifiers, authority graph, policy epoch, capability edges, resource decision, and authorization or denial state",
        "handoff": "The compiled action and its governance receipt become the intervention context for GP-MEZA-06; authorization by GP-MEZA-05 is not a substitute for human intervention when policy requires it.",
        "target": "GP-MEZA-06",
        "embodiment": "An agent proposes changing a protected setting with a named tool. The compiler expands the agent role, allowed capability, resource ceiling, and current policy epoch into an authority graph. A missing capability edge yields CAPABILITY_DENIED before execution, while an authorized graph is sealed without granting authority beyond the compiled action.",
        "alternatives": "Authority may be represented by typed graph edges, capability records, or an equivalent constrained structure, provided policy changes invalidate rather than silently mutate a previously compiled action.",
        "scope": "Within the Gov^rnd and AI Governor portfolio context, this candidate governs proposal-to-authority compilation. It does not claim that an authorized agent is inherently safe, correct, aligned, compliant, or certified.",
    },
    "06": {
        "input": "a compiled action receipt, proposal digest, model and configuration context, policy version, human authority record, and interruptible action state",
        "boundary": "human intervention at the exact action state where an authorized person can approve, hold, override, cancel, or escalate",
        "states": "APPROVED, HELD, OVERRIDDEN, CANCELLED, ESCALATED, EXECUTION_PREVENTED, or POST_ACTION_UNVERIFIED",
        "receipt": "the proposal and compiled-action digests, model/configuration context, human authority, intervention type and time, resulting action state, and post-action check",
        "handoff": "The intervention receipt supplies an independent role event to GP-MEZA-07; GP-MEZA-06 does not decide whether the same principal improperly occupies another role in the action chain.",
        "target": "GP-MEZA-07",
        "embodiment": "A compiled action reaches an interruptible pre-execution state. An authorized reviewer places a hold, and the system binds that intervention to the exact proposal, model/configuration context, and policy version. If execution was prevented, the receipt preserves that fact; if later resumed, a new receipt links the authorized decision and post-action verification.",
        "alternatives": "Intervention can occur before execution, at a bounded checkpoint, or during an escalation path, provided the system identifies the exact action state and does not infer approval from silence.",
        "scope": "This candidate records a human intervention boundary. It does not compile agent authority, enforce separation of duty across the full graph, or prove that the underlying model decision was correct.",
    },
    "07": {
        "input": "an action graph containing proposal, authorization, intervention, execution, and attestation roles together with principal and delegation identities",
        "boundary": "whole-chain role admission after delegated identities are expanded and forbidden role combinations are evaluated",
        "states": "SEPARATED, ROLE_CONFLICT, DELEGATION_LOOP, IDENTITY_COLLISION, UNRESOLVED_ROLE, or POLICY_EPOCH_STALE",
        "receipt": "the action-graph digest, expanded principal set, role assignments, incompatibility rule, detected conflict path, and allow or deny decision",
        "handoff": "A separated action-chain receipt defines the authorized role context captured by GP-MEZA-08 for replay; GP-MEZA-07 does not decide whether a later model execution is reproducible.",
        "target": "GP-MEZA-08",
        "embodiment": "A proposing agent delegates execution through another identifier, while both identifiers resolve to the same principal that also holds the attestation role. The gate expands the delegation edge, detects the forbidden role combination across the whole chain, emits ROLE_CONFLICT, and blocks the action without relying only on the current request token.",
        "alternatives": "Role incompatibilities may be expressed as sets, graph constraints, or policy predicates, provided delegated or aliased identities are resolved before admission and an unresolved identity cannot be treated as separated.",
        "scope": "Agent alignment here means agreement on role, authority, context, timing, and receipt state. This candidate enforces role separation; it does not claim inherent agent safety, correctness, intent alignment, or certification.",
    },
    "08": {
        "input": "a completed or bounded local AI decision envelope containing model/configuration identity, approved context, tool results, role receipts, and resource limits",
        "boundary": "offline replay classification after the approved context and available dependencies are compared with the captured decision envelope",
        "states": "EXACT_REPLAY, BOUNDED_REPLAY, NON_REPRODUCIBLE, MISSING_TOOL_RESULT, MODEL_CONTEXT_UNAVAILABLE, or RESOURCE_LIMIT_CHANGED",
        "receipt": "the model/configuration identifier, approved-context digest, tool-result digests, role-receipt digests, resource envelope, replay differences, and replay verdict",
        "handoff": "The replay capsule can supply a bounded execution envelope to GP-MEZA-09; it does not retroactively claim scheduler-observed real-time facts.",
        "target": "GP-MEZA-09",
        "embodiment": "A local decision is captured with model/configuration identity, approved context digest, tool-result digests, and resource limits. During review, one tool result is unavailable. The replay is classified as BOUNDED_REPLAY or NON_REPRODUCIBLE with the missing dependency identified; the system does not describe a non-identical model output as deterministic reproduction.",
        "alternatives": "A replay may execute on the original node or an authorized offline verifier and may compare exact or bounded output properties, provided unavailable context and changed resources remain explicit.",
        "scope": "This candidate concerns reviewability of a captured local AI decision. It does not establish model truth, general AI alignment, real-time scheduler provenance, or regulatory certification.",
    },
    "09": {
        "input": "a GP_RTOS task descriptor containing task identity, declared capability, priority, resource budget, timing contract, and predecessor execution state",
        "boundary": "scheduler admission and transition observation without placing evidence work on the hard real-time control path",
        "states": "ADMITTED, DEFERRED, CAPABILITY_REJECTED, BUDGET_REJECTED, PREDECESSOR_MISMATCH, or DEADLINE_UNRESOLVED",
        "receipt": "the task identity, capability and budget decision, declared priority, scheduler-observed transition, timing context, and predecessor state",
        "handoff": "A scheduler-observed transition receipt supplies task and predecessor authority to GP-MEZA-10; it does not itself authorize a persistent-state write.",
        "target": "GP-MEZA-10",
        "embodiment": "A GP_RTOS task descriptor reaches the scheduler with a declared capability, priority, resource budget, and predecessor state. The scheduler rejects a capability mismatch before admission or records the admitted transition. Evidence serialization is queued separately, so a later record cannot claim an execution-time transition that the scheduler did not observe.",
        "alternatives": "The scheduler may run on an embedded node, simulator, or authorized edge system, provided provenance is bound at the scheduler boundary and deferred evidence work remains distinguishable.",
        "scope": "This candidate covers GP_RTOS task provenance. It does not authorize persistent state, schedule deferred governance evidence, or close a cross-layer fault.",
    },
    "10": {
        "input": "a PCM^RTOS state-transition request containing task authority, current state predecessor, permitted write class, policy epoch, and proposed state",
        "boundary": "persistent-state commit at the deterministic conjunction of task authority, predecessor state, write class, and policy epoch",
        "states": "COMMITTED, STALE_PREDECESSOR, AUTHORITY_DENIED, WRITE_CLASS_DENIED, POLICY_EPOCH_MISMATCH, or TRANSITION_REPLAYED",
        "receipt": "the prior and proposed state digests, task authority, write class, policy epoch, gate result, and committed-state identifier when accepted",
        "handoff": "The transition receipt supplies the accepted or rejected persistent-state fact to GP-MEZA-11; it does not place evidence collection on the real-time write path.",
        "target": "GP-MEZA-11",
        "embodiment": "A task requests a persistent-state write under a declared write class. Before commit, the gate compares the task authority, current predecessor digest, and policy epoch. If the policy changed after the request was formed, the gate emits POLICY_EPOCH_MISMATCH and preserves the unmodified current state.",
        "alternatives": "The authorized state may be stored locally or through a bounded persistence service, provided the predecessor and policy epoch are checked atomically with the transition decision.",
        "scope": "This candidate is the authorized state-transition boundary within the GP_PCM^4 / PCM^RTOS context. It does not claim the broader runtime, evidence pipeline, or fault-containment chain as one invention.",
    },
    "11": {
        "input": "declared control-critical and evidence work items with deadline, priority, budget, predecessor receipt, and completion requirements",
        "boundary": "work partition and evidence deferral at the point where control timing would otherwise be consumed",
        "states": "COMPLETED, DEFERRED, SKIPPED, DEADLINE_EXPIRED, BUDGET_EXHAUSTED, or RECONCILIATION_PENDING",
        "receipt": "the work classification, deadline and budget context, execution or deferral time, omission reason, completion result, and predecessor digest",
        "handoff": "A deferral or completion receipt becomes timing and evidence context for GP-MEZA-12; it does not independently prove that a detected fault is contained.",
        "target": "GP-MEZA-12",
        "embodiment": "A control-critical operation and an evidence-serialization operation become ready within the same declared timing window. The pipeline reserves the control budget and defers evidence work that cannot fit. The deferral receipt identifies the skipped or delayed work and later links its completion without rewriting the original deadline decision.",
        "alternatives": "Evidence work may be queued on the same node, transferred to an authorized helper, or omitted with a reason, provided control timing and evidence completeness are not represented as the same state.",
        "scope": "This candidate covers timing-aware evidence partitioning for GP_RTOS and GP_PCM^4 / PCM^RTOS contexts; it makes no unsupported worst-case execution-time or determinism claim.",
    },
    "12": {
        "input": "a fault signal, affected task or node scope, scheduler and state receipts, isolation authority, recovery condition, and release-observer context",
        "boundary": "containment closure only after required predecessors exist and an independent observation satisfies the declared release condition",
        "states": "CONTAINED, CONTAINMENT_PENDING, SCOPE_UNRESOLVED, RECOVERY_UNVERIFIED, RELEASE_DENIED, or COMMUNICATION_LOSS",
        "receipt": "the fault and affected-scope digests, isolation action, recovery condition, independent release observation, pending reasons, and predecessor receipts",
        "handoff": "A contained or pending fault receipt may constrain transport selection in GP-MEZA-13; it transfers technical context, not authority to choose a compression mode.",
        "target": "GP-MEZA-13",
        "embodiment": "A task-level fault is detected while node-level isolation is required. The system binds the task and node scope, records the isolation action, and keeps the receipt CONTAINMENT_PENDING through a restart or communication loss. Closure occurs only when the required recovery condition and independent release observation are present.",
        "alternatives": "Detection, isolation, recovery, and release observation may occur on different authorized layers, provided every handoff is chained and the absence of a predecessor cannot be treated as successful containment.",
        "scope": "This candidate closes the Real-Time Sovereignty chain across GP_RTOS and GP_PCM^4 / PCM^RTOS layers. It does not perform incident remediation closeout under GP-MEZA-20.",
    },
    "13": {
        "input": "a GP-owned Nucleus transport context containing permitted modes, bandwidth and latency constraints, evidence priority, decoding risk, and predecessor fault state",
        "boundary": "compression-mode selection before encoding, with the selected mode and selection reason bound to the message envelope",
        "states": "SELECTED, NO_PERMITTED_MODE, DECODER_INCOMPATIBLE, CONTEXT_EXPIRED, BUDGET_UNRESOLVED, or TRANSPORT_DENIED",
        "receipt": "the transport-context digest, evaluated Nucleus modes, selected or denied mode, constraint results, decoder guard, and predecessor digest",
        "handoff": "The selected mode and transport envelope constrain the evidence-field scheduling in GP-MEZA-14; GP-MEZA-13 does not decide which fields receive priority.",
        "target": "GP-MEZA-14",
        "embodiment": "A constrained link declares bandwidth, latency, evidence priority, and decoder compatibility conditions. The selector evaluates only permitted GP-owned Nucleus modes, binds the selected mode and reason into the message envelope, and emits NO_PERMITTED_MODE rather than asking the decoder to guess when no compatible mode exists.",
        "alternatives": "Selection may use a deterministic table, constrained score, or ordered rule set, provided the permitted-mode set and decoder compatibility remain explicit.",
        "scope": "This candidate is limited to GP-owned Nucleus compression. It excludes AtomBeam and NeurPac technology, terminology, code, patent rights, and ownership claims and makes no unsupported compression metric claim.",
    },
    "14": {
        "input": "typed evidence fields, a declared priority policy, the selected Nucleus mode, a compression budget, transport window, and predecessor selection receipt",
        "boundary": "field scheduling within a constrained transport window while preserving each field's identity and disposition",
        "states": "DELIVERED, DEGRADED, OMITTED, DEFERRED, BUDGET_EXHAUSTED, or PRIORITY_UNRESOLVED",
        "receipt": "the field identifiers and priority classes, compression and transport budgets, delivered set, degraded or omitted dispositions, and predecessor selection digest",
        "handoff": "The transport receipt identifies delivered, degraded, and omitted message windows for GP-MEZA-15; it does not determine whether sender and receiver codebook contexts agree.",
        "target": "GP-MEZA-15",
        "embodiment": "An evidence payload contains fields with different declared priorities under a bounded transport window. The scheduler allocates the available compression budget, preserves field identity through encoding, and records lower-priority fields as DEGRADED or OMITTED when the budget is exhausted instead of presenting the payload as complete.",
        "alternatives": "Priority can be attached to fields, groups, or typed evidence slices, provided the receiver can determine which content was delivered, degraded, deferred, or omitted.",
        "scope": "This candidate concerns priority-aware transport using GP-owned Nucleus context. It does not claim a new third-party codec, a codebook recovery method, or multi-node acceptance.",
    },
    "15": {
        "input": "sender and receiver Nucleus codebook-context identifiers, affected message window, divergence signal, approved checkpoints, and predecessor transport receipt",
        "boundary": "recovery-path selection after context divergence is detected and before any ambiguous window is accepted",
        "states": "RESYNCHRONIZED, CHECKPOINT_REPLAY, WINDOW_LOST, AMBIGUOUS_CONTEXT, RECOVERY_FAILED, or CHECKPOINT_UNAVAILABLE",
        "receipt": "the compared context identifiers, divergence class, selected recovery path, checkpoint digest, recovered and lost windows, and predecessor receipt",
        "handoff": "The recovery receipt supplies a qualified context and loss report to GP-MEZA-16; GP-MEZA-15 does not decide whether multiple nodes form an acceptance quorum.",
        "target": "GP-MEZA-16",
        "embodiment": "A receiver detects that its codebook-context identifier differs from the sender's identifier for an affected window. The protocol rejects the ambiguous context, selects resynchronization or replay from an approved checkpoint when available, and explicitly records WINDOW_LOST when the gap cannot be recovered.",
        "alternatives": "Recovery may use context resynchronization, bounded checkpoint replay, or explicit loss reporting, provided the affected message window and selected path remain bound together.",
        "scope": "This candidate covers integrity recovery for GP-owned Nucleus contexts only. It excludes AtomBeam and NeurPac material and does not claim that a recovered window proves source truth.",
    },
    "16": {
        "input": "a proposed Nucleus compression/decompression context, bounded GP-controlled node set, node attestations, quorum rule, timeout, and affected payload window",
        "boundary": "high-consequence payload acceptance only after the declared bounded quorum rule is satisfied",
        "states": "ACCEPTED, DISAGREEMENT, QUORUM_UNMET, TIMEOUT, NODE_UNRESOLVED, or CONTEXT_REJECTED",
        "receipt": "the context proposal, node and quorum identities, attestation digests, missing or disagreeing nodes, timeout state, acceptance verdict, and payload-window digest",
        "handoff": "An accepted or unresolved compression-context receipt can qualify the local signal transport used by GP-MEZA-17; it does not create operator consent to collect posture data.",
        "target": "GP-MEZA-17",
        "embodiment": "A bounded set of GP-controlled nodes receives a proposed compression context for a high-consequence payload. The gate evaluates the declared quorum and timeout. A missing node remains NODE_UNRESOLVED and a disagreement remains DISAGREEMENT; neither is converted into silent approval.",
        "alternatives": "The quorum may require all declared nodes or another bounded rule, provided membership, timeout, disagreement, and missing-node treatment are fixed before evaluation.",
        "scope": "This candidate concerns multi-node acceptance of a GP-owned Nucleus context. It does not claim distributed consensus generally and excludes AtomBeam and NeurPac technology or rights.",
    },
    "17": {
        "input": "operator-approved local signal-source registrations, visible consent scope, freshness windows, current signal observations, and predecessor transport context",
        "boundary": "posture recommendation at the point where consent, source approval, freshness, and collection scope are jointly valid",
        "states": "RECOMMENDATION_VALID, CONSENT_REVOKED, SOURCE_UNAPPROVED, SIGNAL_STALE, SCOPE_DENIED, or POSTURE_UNRESOLVED",
        "receipt": "the consent and source-registration digests, collected signal identifiers, freshness results, bounded posture vector, recommendation state, and revocation links",
        "handoff": "A valid or invalidated posture recommendation can constrain the local authority granted in GP-MEZA-18; device connectivity alone transfers no agent authority.",
        "target": "GP-MEZA-18",
        "embodiment": "An operator visibly enrolls approved local posture sources and grants a revocable scope. The mesh evaluates source approval and freshness before deriving a recommendation. When the operator revokes consent or a source expires, affected recommendations become invalid without inferring permission from continued device connectivity.",
        "alternatives": "Approved signals may describe device, process, or network posture, provided enrollment is visible, collection is scoped, source identity is reviewable, and revocation propagates to dependent recommendations.",
        "scope": "This candidate implements operator-controlled watchback, not covert surveillance. It does not authorize an agent action, choose between conflicting truth sources, or close an incident.",
    },
    "18": {
        "input": "a single-use enrollment or handoff ticket, local agent identity, scoped delegated authority, requested tool action, approval requirements, and predecessor posture receipt",
        "boundary": "tool-action execution and onward handoff at the point where the current authority remainder is validated and consumed",
        "states": "EXECUTED, TOOL_DENIED, AUTHORITY_EXHAUSTED, HANDOFF_PENDING, HANDOFF_REJECTED, ROLLBACK_REQUIRED, or COMPLETED",
        "receipt": "the enrollment or handoff ticket digest, agent identity, original and consumed scope, tool request and result, remaining authority, successor identity, and rollback state",
        "handoff": "Execution and rollback observations become contextualized telemetry inputs to GP-MEZA-19; a receiving agent may inherit only the recorded authority remainder.",
        "target": "GP-MEZA-19",
        "embodiment": "An enrolled local agent receives a single-use ticket authorizing one bounded tool action. The system binds the request to the available authority, records the consumed scope and result, and either transfers only the remaining scope to a named successor or emits ROLLBACK_REQUIRED. The predecessor ticket cannot be reused to broaden authority.",
        "alternatives": "A handoff may occur between local agents, an authorized edge node, or a protected service, provided the remainder, expiry, successor identity, and rollback state remain explicit.",
        "scope": "This candidate applies the role-authority-context-timing-receipt alignment discipline to a local handoff. It does not claim that an enrolled agent is inherently safe or aligned.",
    },
    "19": {
        "input": "local, Pi, and authorized service observations with source identity, trust context, timestamp uncertainty, scope, impact context, and predecessor action receipts",
        "boundary": "verification-plan selection after observations are aligned and their disagreement is classified without silently selecting one feed",
        "states": "AGREEMENT, DELAY, ABSENCE, CONTRADICTION, SOURCE_UNTRUSTED, WINDOW_MISMATCH, or VERIFICATION_PENDING",
        "receipt": "the preserved observations, source and trust context, alignment result, divergence class, impact basis, ranked verification actions, and escalation state",
        "handoff": "The ranked verification or escalation plan becomes incident context for GP-MEZA-20; GP-MEZA-19 does not authorize remediation closeout.",
        "target": "GP-MEZA-20",
        "embodiment": "A local source, Pi observer, and authorized service report incompatible states. The resolver aligns their scopes and uncertain timestamps, classifies delay, absence, contradiction, or source concern, and ranks available verification actions by declared trust, time uncertainty, and impact. No source is promoted to truth merely because it is newer.",
        "alternatives": "The ranking may use ordered rules or a bounded score whose factors remain reviewable, provided the original observations and unsupported conclusions are preserved.",
        "scope": "This candidate addresses watchback telemetry and a ranked verification plan. It remains distinct from the dual-view control reconciliation of GP-MEZA-03 and network-twin reconciliation of GP-MEZA-23.",
    },
    "20": {
        "input": "an incident record, containment receipts, corrective-action record, validation evidence, remaining-risk record, closeout authority, and predecessor verification plan",
        "boundary": "incident closeout only after a required validation predecessor exists and residual risk is explicitly accepted or remains open",
        "states": "CLOSED, REMEDIATION_INCOMPLETE, VALIDATION_MISSING, RESIDUAL_RISK_OPEN, CLOSEOUT_UNAUTHORIZED, or REOPEN_REQUIRED",
        "receipt": "the incident identity, containment and corrective-action digests, validation method and result, remaining risk, closeout authority, closure state, and predecessor chain",
        "handoff": "An authorized closure or open-risk receipt can be indexed to the observed network path beginning with GP-MEZA-21; GP-MEZA-20 does not determine that path.",
        "target": "GP-MEZA-21",
        "embodiment": "An incident has containment and corrective-action records, but the required validation evidence is absent. The closeout gate emits VALIDATION_MISSING and preserves remaining risk. After an authorized validation result is added, a new closeout receipt may link the predecessor chain; closure is never created by overwriting a status field.",
        "alternatives": "Validation may be automated, independently observed, or human-authorized as appropriate to the incident, provided its method, result, authority, and residual-risk disposition are bound to closeout.",
        "scope": "This candidate proves the incident-to-remediation lifecycle relationship. It does not duplicate the immediate cross-layer containment boundary of GP-MEZA-12 or claim that closure establishes regulatory compliance.",
    },
}


def architecture_for(item):
    num, _slug, _title, _chain, _signal, _mechanism, effect, _components, _steps = item
    return FIRST_TWENTY_ARCHITECTURE.get(
        num,
        {
            "input": "a scoped input record, declared decision context, and optional predecessor digest",
            "boundary": effect.rstrip(".").lower(),
            "states": "ACCEPTED, DENIED, DEFERRED, DEGRADED, EXPIRED, or UNRESOLVED",
            "receipt": "the input digest, applicable context, decision state, reason code, and predecessor digest",
            "handoff": "An authorized downstream component may consume the receipt as typed context without inheriting authority beyond the recorded scope.",
            "target": "NEXT AUTHORIZED ACTION",
            "embodiment": "An authorized component receives the scoped input and predecessor context, applies the candidate-specific decision boundary, and emits either an accepted state or a reason-coded non-accepted state. A later reviewer verifies the relationship without changing the earlier receipt.",
            "alternatives": "Components may be distributed across local, edge, and authorized service nodes or use different durable serializations, provided the same decision boundary and failure behavior are preserved.",
            "scope": "The candidate remains limited to its named technical decision boundary and does not absorb the distinct inventive centers of adjacent portfolio candidates.",
        },
    )


def slug_num(item):
    return f"{item[0]}-{item[1]}"


def with_indefinite_article(value: str) -> str:
    article = "an" if value[:1].lower() in "aeiou" else "a"
    return f"{article} {value}"


GERUND_FORMS = {
    "accept": "accepting",
    "admit": "admitting",
    "align": "aligning",
    "allocate": "allocating",
    "allow": "allowing",
    "apply": "applying",
    "assign": "assigning",
    "attach": "attaching",
    "attempt": "attempting",
    "bind": "binding",
    "capture": "capturing",
    "classify": "classifying",
    "close": "closing",
    "collect": "collecting",
    "commit": "committing",
    "compare": "comparing",
    "compile": "compiling",
    "compute": "computing",
    "connect": "connecting",
    "construct": "constructing",
    "correlate": "correlating",
    "declare": "declaring",
    "decode": "decoding",
    "deliver": "delivering",
    "deny": "denying",
    "derive": "deriving",
    "detect": "detecting",
    "digest": "digesting",
    "emit": "emitting",
    "encode": "encoding",
    "enumerate": "enumerating",
    "estimate": "estimating",
    "evaluate": "evaluating",
    "execute": "executing",
    "expand": "expanding",
    "generate": "generating",
    "identify": "identifying",
    "ingest": "ingesting",
    "isolate": "isolating",
    "issue": "issuing",
    "load": "loading",
    "map": "mapping",
    "mark": "marking",
    "merge": "merging",
    "normalize": "normalizing",
    "open": "opening",
    "partition": "partitioning",
    "permit": "permitting",
    "place": "placing",
    "preserve": "preserving",
    "publish": "publishing",
    "qualify": "qualifying",
    "rank": "ranking",
    "read": "reading",
    "receive": "receiving",
    "reconcile": "reconciling",
    "record": "recording",
    "register": "registering",
    "replay": "replaying",
    "report": "reporting",
    "reserve": "reserving",
    "resolve": "resolving",
    "resume": "resuming",
    "resynchronize": "resynchronizing",
    "revoke": "revoking",
    "route": "routing",
    "schedule": "scheduling",
    "score": "scoring",
    "seal": "sealing",
    "segment": "segmenting",
    "select": "selecting",
    "transfer": "transferring",
    "validate": "validating",
    "verify": "verifying",
    "write": "writing",
}

REVIEWED_METHOD_CLAUSES = {
    "deny or authorize without partial execution": "denying or authorizing without partial execution",
    "resume, cancel, or escalate the action": "resuming, canceling, or escalating the action",
    "allow a separated chain or deny it": "allowing a separated chain or denying it",
    "commit or reject the transition": "committing or rejecting the transition",
    "execute or defer evidence work": "executing or deferring evidence work",
    "encode and transmit the selected set": "encoding and transmitting the selected set",
    "resynchronize or replay from a checkpoint": "resynchronizing or replaying from a checkpoint",
    "accept or reject the context": "accepting or rejecting the context",
    "revoke and invalidate affected recommendations": "revoking and invalidating affected recommendations",
    "execute or reject the tool action": "executing or rejecting the tool action",
    "close or escalate with a preserved record": "closing or escalating with a preserved record",
    "open and classify the incident": "opening and classifying the incident",
    "close or retain residual risk with an authorization receipt": "closing or retaining residual risk with an authorization receipt",
    "select or explicitly deny a route": "selecting or explicitly denying a route",
    "revoke or return unused authority": "revoking or returning unused authority",
    "encode and annotate the window": "encoding and annotating the window",
    "decode and verify the chain": "decoding and verifying the chain",
    "replay or explicitly mark the gap": "replaying or explicitly marking the gap",
    "decode or defer selected work": "decoding or deferring selected work",
    "merge, preserve, or escalate the concepts": "merging, preserving, or escalating the concepts",
    "execute or defer a selected action": "executing or deferring a selected action",
    "admit, downgrade, or deny the stream": "admitting, downgrading, or denying the stream",
    "qualify or reject temporal relationships": "qualifying or rejecting temporal relationships",
    "permit or reject the transformation": "permitting or rejecting the transformation",
    "accept a qualified composite or preserve disagreement": "accepting a qualified composite or preserving disagreement",
    "select and bind media windows": "selecting and binding media windows",
}


def gerund_step(step: str) -> str:
    reviewed_clause = REVIEWED_METHOD_CLAUSES.get(step)
    if reviewed_clause is not None:
        return reviewed_clause
    match = re.match(r"^([A-Za-z]+)(,?)(.*)$", step)
    if not match:
        raise ValueError(f"Cannot convert method step to a gerund clause: {step!r}")
    verb, punctuation, remainder = match.groups()
    gerund = GERUND_FORMS.get(verb.lower())
    if gerund is None:
        raise ValueError(f"No reviewed gerund form for method-step verb: {verb!r}")
    return f"{gerund}{punctuation}{remainder}"


def packet_markdown(item) -> str:
    num, slug, title, chain, signal, mechanism, effect, components, steps = item
    docket = f"GP-MEZA-{num}"
    architecture = architecture_for(item)
    component_names = [part.strip() for part in components.split(";")]
    figure_desc = [
        f"FIG. 1 illustrates the {component_names[0]} and its relationship to the candidate-specific {chain} decision components.",
        f"FIG. 2 illustrates the ordered {title} method steps and the explicit accepted or reason-coded non-accepted state.",
        f"FIG. 3 illustrates the typed receipt handoff from predecessor context through this candidate to {architecture['target']}.",
    ]
    claim_system = (
        f"A system for {title}, comprising: an intake boundary configured to receive "
        f"{architecture['input']}; {with_indefinite_article(component_names[0])}; "
        f"{with_indefinite_article(component_names[1])}; "
        f"{with_indefinite_article(component_names[2])}; and an append-oriented receipt "
        f"store; wherein the system applies {architecture['boundary']} and preserves the "
        f"result with its predecessor context."
    )
    claim_method = (
        f"A computer-implemented method for {title}, comprising: "
        + "; ".join(gerund_step(step) for step in steps)
        + "."
    )
    return f"""# U.S. PROVISIONAL APPLICATION DRAFT — {title}

**Internal docket:** {docket}  
**Candidate series:** GP-MEZA-{num}  
**Chain:** {chain}  
**Status:** In preparation — not filed — counsel review required  
**Inventor:** {INVENTOR}  
**Applicant / proposed assignee:** {APPLICANT}  
**Entity posture:** {ENTITY}

> This is a technical invention disclosure and provisional-quality draft for review by a
> registered patent practitioner. It is not a legal opinion, patentability determination,
> filing receipt, or representation that an application has been filed. Do not use “Patent
> Pending” for this docket until a corresponding application is actually filed.

---

## Filing checklist

- [ ] Counsel reviewed title, inventorship, ownership, and public-disclosure history.
- [ ] PART A specification finalized for a provisional application.
- [ ] PART B drawing PDF reviewed against the specification.
- [ ] Applicant/entity data verified in the USPTO filing system.
- [ ] Micro-entity basis verified and supporting certification prepared if applicable.
- [ ] Inventor declaration and any assignment documents completed as counsel directs.
- [ ] Prior-art search and information-disclosure review completed.
- [ ] Actual filing receipt saved and docket status updated.

## PART A — Specification

### Title of the Invention

{title}

### Cross-Reference to Related Applications

Not applicable at this drafting stage. No domestic benefit or priority claim is asserted
because no prior GP-MEZA provisional filing information was supplied.

### Statement Regarding Federally Sponsored Research or Development

Not applicable based on the information supplied for this draft. Counsel should confirm
whether any government funding, customer contract, or sponsored research agreement affects
this statement or ownership.

### Field of the Invention

The invention relates to {chain.lower()}, including computer-implemented systems that
preserve technical context, constrain a decision, and produce a reviewable integrity record.

### Background and Technical Problem

{signal} A conventional repository, status flag, or isolated event log may show that a
record exists without preserving the context needed to determine whether the record is
usable for the requested operation. The resulting failure can be a silent pass, an
unbounded action, an untraceable handoff, an invalid real-time transition, or a misleading
closure state.

The technical problem addressed by this disclosure is how to perform the requested
operation while preserving the relevant predecessor context, decision boundary, and
failure state in a machine-readable record. For this candidate, the technical boundary is
{architecture['boundary']}. The candidate therefore stops at that boundary rather than
absorbing the distinct decisions performed by adjacent GP-MEZA candidates.

### Brief Summary of the Invention

The disclosed system provides {mechanism.lower()} The system separates input context,
technical decision, and resulting verification state while retaining links between them.
{effect} The system does not assert regulatory certification; it supplies a technical
mechanism that can produce evidence for a separately evaluated system boundary.

### Brief Description of the Several Views of the Drawing

{chr(10).join(f"- {line}" for line in figure_desc)}

### Detailed Description of the Invention

#### System components and data

The system includes the following logical components:

1. **Intake boundary:** receives {architecture['input']} and rejects an input that is outside
   the declared scope.
2. **{component_names[0]}:** preserves the primary candidate input or source state without
   collapsing it into the later decision.
3. **{component_names[1]}:** applies the candidate-specific transformation or comparison at
   the declared decision boundary.
4. **{component_names[2]}:** carries the constraint or verification condition that must be
   resolved before the operation can be accepted.
5. **{component_names[3]}:** preserves the candidate-specific context, guard, or explicit
   intermediate state used by the decision.
6. **{component_names[4]}:** records {architecture['receipt']}. The record is append-oriented
   and does not change a past result by overwriting a status field.

Additional implementation components include a clock or declared time window where timing
matters, an authorization provider where authority matters, and a durable store for
receipts. The implementation may run on a local host, an edge node, a protected service, or
an authorized combination of those environments. These deployment choices do not replace
the disclosed decision and receipt relationships.

#### Operation

An embodiment performs the following ordered operations:

{chr(10).join(f"{i + 1}. **{step.capitalize()}.**" for i, step in enumerate(steps))}

The decision component emits one of the candidate-specific states: {architecture['states']}.
It must not convert an unknown, missing, expired, conflicting, or otherwise non-accepted
condition into an approval merely because another record is newer, more complete, or
available from a different source.

#### Candidate-specific technical center

The inventive center for this candidate is {mechanism} The relationship among the
components is constrained by the following technical effect: {effect}

The mechanism may use cryptographic digests, signatures, secure transport, authenticated
storage, or other implementation techniques as supporting elements. Those techniques are
not asserted here as the inventive center by themselves. The candidate is the applied
combination of the named context, decision boundary, failure behavior, and receipt
relationship.

#### Portfolio relationship without claim merger

{architecture['handoff']}

The typed handoff preserves a technical relationship among candidates, but it does not make
the adjacent candidate a required element of this candidate, merge their inventive centers,
assert a domestic-benefit or priority claim, or determine how counsel should claim either
candidate.

#### Worked embodiment

{architecture['embodiment']}

This embodiment is illustrative. {architecture['alternatives']}

#### Scope limits and honest posture

This disclosure does not claim that the mechanism automatically makes a system compliant,
certified, secure, deterministic, or patentable. It does not claim ownership of third-party
technology. Nucleus references, when applicable, refer only to GP-owned compression
implementations and do not incorporate third-party codec or patent material. Any
performance value, test result, deployment status, or customer outcome must be added only
when supported by a dated record.

{architecture['scope']}

## Illustrative claim concepts for counsel review

These are optional provisional drafting aids, not a final claim set:

1. {claim_system}
2. {claim_method}
3. The system of claim concept 1, wherein the decision component emits one of
   {architecture['states']} and records the applicable reason and predecessor digest.
4. The method of claim concept 2, further comprising invalidating the decision when the
   declared context, authority, timing window, or predecessor state is no longer valid.
5. The system of claim concept 1, wherein a later receipt references the earlier receipt
   without modifying the earlier receipt.
6. The method of claim concept 2, further comprising providing an authorized verifier with
   the decision state, relevant context, and instructions for independently checking the
   receipt chain.

## Abstract of the Disclosure

A computer-implemented {title} receives {architecture['input']}. The system provides
{mechanism.lower()} {effect} The decision state is selected from {architecture['states']},
and the receipt records {architecture['receipt']}. The receipt is append-oriented and may
provide typed context to an authorized next action without rewriting an earlier result or
transferring authority beyond the recorded scope. The disclosure concerns a technical
implementation and does not itself assert regulatory compliance, certification, measured
performance, deployment, agent correctness, or patentability.

---

## PART B — Drawings

**Total drawing sheets:** 3  
**Suggested publication figure:** FIG. 1

The accompanying PDF contains black-and-white conceptual line drawings. Figure text uses
the component names and ordered steps in this specification. The drawings do not assert
that the system has been built, tested, certified, or deployed.

---

## PART C — Application Data Sheet data

- **Title:** {title}
- **Inventor:** {INVENTOR}; residence and mailing address: TODO for counsel
- **Applicant:** {APPLICANT}; legal entity suffix and address: TODO for counsel
- **Attorney docket:** `{docket}`
- **Domestic benefit:** None supplied; counsel to confirm before filing
- **Entity posture:** {ENTITY}
- **Public disclosures:** {DISCLOSURE}
- **Drawing sheets:** 3
- **Suggested publication figure:** FIG. 1

---

## PART D — Non-obviousness and eligibility record (not part of the filing specification)

- **§101 eligibility:** Counsel should evaluate the concrete implementation, including the
  input boundary, candidate-specific decision operation, failure state, and receipt
  relationship. The draft should not be reduced to a business rule, audit result, or
  abstract organizational practice.
- **§103 Graham analysis:** Scope and content of relevant art, differences, level of ordinary
  skill, and any secondary considerations remain to be researched. No secondary
  consideration is established by this draft.
- **Why non-obvious:** The working hypothesis is that the combination preserves the
  decision context and explicit non-acceptance state at the same technical boundary where
  the operation is constrained, rather than adding a detached log after the fact. Counsel
  must test this hypothesis against the search record.
- **Disclosure boundary:** No AtomBeam or NeurPac technology, code, terminology, or patent
  rights are included. GP-owned product names are used only to identify implementation
  context, not to establish patent ownership.

---

## PART E — IDS / prior-art search starter record

This starter record is not an IDS and must be expanded by counsel:

- 32 CFR Part 170, current eCFR text: https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-G/part-170
- NIST SP 800-171 Rev. 3: https://csrc.nist.gov/pubs/sp/800/171/r3/final
- NIST Cybersecurity Framework 2.0: https://www.nist.gov/cyberframework
- NIST AI RMF 1.0 where relevant: https://www.nist.gov/itl/ai-risk-management-framework
- NIST SSDF where relevant: https://csrc.nist.gov/Projects/ssdf
- USPTO provisional guidance: https://www.uspto.gov/patents/basics/apply/provisional-application
- Candidate-specific prior art, patent publications, products, standards, and GP internal
  disclosures: TODO for counsel search and inventor review
"""


def filing_specification_markdown(item) -> str:
    """Return the technical specification without the internal packet sections."""
    num, slug, title, _chain, _signal, _mechanism, _effect, _components, _steps = item
    full_packet = packet_markdown(item)
    part_a_start = full_packet.index("## PART A — Specification")
    part_b_start = full_packet.index("\n---\n\n## PART B — Drawings")
    technical_specification = full_packet[part_a_start:part_b_start].replace(
        "## PART A — Specification", "## Specification"
    )
    return f"""# Provisional Application Specification Draft

## {title}

**Internal docket:** GP-MEZA-{num}
**Inventor:** {INVENTOR}
**Applicant / proposed assignee:** {APPLICANT}
**Status:** Draft for registered patent-practitioner review — not filed

> This filing-oriented manuscript contains the technical specification for this candidate.
> Before submission, counsel must verify inventorship, ownership, entity status, addresses,
> application data-sheet entries, disclosure history, funding statements, and the final
> application title. A separate three-sheet drawing PDF accompanies this manuscript.

---

{technical_specification}

---

## Drawing submission note

Three accompanying black-and-white line-art drawing sheets are supplied in the matching
`gp-meza-{slug_num(item)}-drawings.pdf` file. The drawing labels, component names, and sequence
correspond to the technical specification above. Counsel should confirm final drawing and
application formatting before submission.
"""


def js_quote(value: str) -> str:
    return "'" + value.replace("\\", "\\\\").replace("'", "\\'").replace("\n", "\\n") + "'"


def drawing_spec(item) -> str:
    num, slug, title, chain, _signal, _mechanism, _effect, components, steps = item
    short_components = [part.strip() for part in components.split(";")]
    architecture = architecture_for(item)
    target_label = (
        f"NEXT\\n{architecture['target']}"
        if architecture["target"].startswith("GP-MEZA-")
        else "NEXT AUTHORIZED\\nACTION"
    )
    return f"""// Generated from the GP-MEZA candidate source of truth.
export default {{
  slug: {js_quote(f"gp-meza-{num}-{slug}")},
  title: {js_quote(title.upper())},
  inventor: "Inventor: {INVENTOR}",
  docket: "GP-MEZA-{num}",
  figures: [
    {{
      n: 1,
      caption: {js_quote(f"Architecture of the {title} candidate.")},
      nodes: [
        {{ id: "in", x: 14, y: 28, w: 20, h: 18, shape: "roundrect", text: {js_quote(short_components[0])}, size: 9 }},
        {{ id: "ctx", x: 42, y: 28, w: 22, h: 20, shape: "rect", text: {js_quote(short_components[1])}, size: 9, bold: true }},
        {{ id: "gate", x: 72, y: 28, w: 20, h: 20, shape: "diamond", text: {js_quote(short_components[2])}, size: 9 }},
        {{ id: "state", x: 42, y: 70, w: 22, h: 18, shape: "roundrect", text: {js_quote(short_components[3])}, size: 9 }},
        {{ id: "rec", x: 72, y: 70, w: 24, h: 18, shape: "cylinder", text: {js_quote(short_components[4])}, size: 9 }}
      ],
      edges: [
        {{ from: "in", to: "ctx", arrow: "end" }},
        {{ from: "ctx", to: "gate", arrow: "end" }},
        {{ from: "gate", to: "state", arrow: "end", points: [[72, 60], [42, 60]] }},
        {{ from: "state", to: "rec", arrow: "end" }}
      ]
    }},
    {{
      n: 2,
      caption: {js_quote(f"Ordered decision flow for the {title} candidate.")},
      nodes: [
        {{ id: "s1", x: 50, y: 8, w: 62, h: 10, shape: "roundrect", text: {js_quote(f"1  {steps[0].upper()}")}, size: 9 }},
        {{ id: "s2", x: 50, y: 24, w: 62, h: 10, shape: "roundrect", text: {js_quote(f"2  {steps[1].upper()}")}, size: 9 }},
        {{ id: "s3", x: 50, y: 40, w: 62, h: 10, shape: "roundrect", text: {js_quote(f"3  {steps[2].upper()}")}, size: 9 }},
        {{ id: "s4", x: 50, y: 56, w: 62, h: 10, shape: "roundrect", text: {js_quote(f"4  {steps[3].upper()}")}, size: 9 }},
        {{ id: "s5", x: 50, y: 72, w: 62, h: 10, shape: "roundrect", text: {js_quote(f"5  {steps[4].upper()}")}, size: 9 }},
        {{ id: "s6", x: 50, y: 88, w: 62, h: 10, shape: "roundrect", text: "ACCEPTED OR REASON-CODED\\nNON-ACCEPTED STATE", size: 9, bold: true }}
      ],
      edges: [
        {{ from: "s1", to: "s2", arrow: "end" }},
        {{ from: "s2", to: "s3", arrow: "end" }},
        {{ from: "s3", to: "s4", arrow: "end" }},
        {{ from: "s4", to: "s5", arrow: "end" }},
        {{ from: "s5", to: "s6", arrow: "end" }}
      ]
    }},
    {{
      n: 3,
      caption: {js_quote(f"Receipt relationship for the {title} candidate.")},
      nodes: [
        {{ id: "p", x: 12, y: 34, w: 20, h: 18, shape: "roundrect", text: "PREDECESSOR\\nCONTEXT", size: 9 }},
        {{ id: "d", x: 36, y: 34, w: 20, h: 18, shape: "rect", text: "CANDIDATE\\nDECISION", size: 9, bold: true }},
        {{ id: "r", x: 60, y: 34, w: 20, h: 18, shape: "cylinder", text: "APPEND-ORIENTED\\nRECEIPT", size: 9 }},
        {{ id: "v", x: 84, y: 34, w: 20, h: 18, shape: "roundrect", text: {js_quote(target_label)}, size: 9 }}
      ],
      edges: [
        {{ from: "p", to: "d", arrow: "end", label: "context" }},
        {{ from: "d", to: "r", arrow: "end", label: "decision" }},
        {{ from: "r", to: "v", arrow: "end", label: "typed handoff" }}
      ]
    }}
  ]
}};
"""


def set_cell_shading(cell, fill: str):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), fill)
    tc_pr.append(shd)


def strip_inline_markdown(value: str) -> str:
    """Remove the packet's simple emphasis markers without deleting identifier underscores."""
    return value.replace("**", "").replace("*", "").replace("`", "")


def render_docx(markdown: str, output: Path):
    doc = Document()
    section = doc.sections[0]
    section.top_margin = Inches(0.72)
    section.bottom_margin = Inches(0.68)
    section.left_margin = Inches(0.72)
    section.right_margin = Inches(0.72)
    normal = doc.styles["Normal"]
    normal.font.name = "Arial"
    normal.font.size = Pt(9.7)
    normal.paragraph_format.space_after = Pt(5)
    for level, size, color in [(1, 15, "0B3954"), (2, 12, "087E8B"), (3, 10.5, "0B3954"), (4, 9.8, "334E68")]:
        style = doc.styles[f"Heading {level}"]
        style.font.name = "Arial"
        style.font.size = Pt(size)
        style.font.bold = True
        style.font.color.rgb = RGBColor.from_string(color)
    if "Memo Quote" not in doc.styles:
        quote = doc.styles.add_style("Memo Quote", WD_STYLE_TYPE.PARAGRAPH)
        quote.font.name = "Arial"
        quote.font.size = Pt(9.3)
        quote.font.italic = True
        quote.font.color.rgb = RGBColor.from_string("334E68")
        quote.paragraph_format.left_indent = Inches(0.25)
        quote.paragraph_format.right_indent = Inches(0.25)
    header = section.header.paragraphs[0]
    header.alignment = WD_ALIGN_PARAGRAPH.CENTER
    header.add_run("GP-MEZA  |  PROVISIONAL DRAFT — NOT FILED").font.size = Pt(8)
    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    footer.add_run("Guardian Posse · Internal counsel-review draft").font.size = Pt(8)

    lines = markdown.splitlines()
    i = 0
    while i < len(lines):
        stripped = lines[i].strip()
        if not stripped:
            i += 1
            continue
        if stripped == "---":
            p = doc.add_paragraph()
            p.paragraph_format.space_after = Pt(3)
            i += 1
            continue
        h = re.match(r"^(#{1,4})\s+(.*)$", stripped)
        if h:
            p = doc.add_paragraph(style=f"Heading {len(h.group(1))}")
            p.add_run(strip_inline_markdown(h.group(2)))
            i += 1
            continue
        if stripped.startswith(">"):
            parts = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                parts.append(strip_inline_markdown(lines[i].strip()[1:].strip()))
                i += 1
            p = doc.add_paragraph(style="Memo Quote")
            p.add_run(" ".join(parts))
            continue
        if stripped.startswith("|"):
            rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                row = [strip_inline_markdown(x.strip()) for x in lines[i].strip().strip("|").split("|")]
                if not all(re.fullmatch(r"[-:\s]+", x) for x in row):
                    rows.append(row)
                i += 1
            table = doc.add_table(rows=len(rows), cols=len(rows[0]))
            table.style = "Table Grid"
            for ri, row in enumerate(rows):
                for ci, value in enumerate(row):
                    cell = table.cell(ri, ci)
                    cell.text = value
                    for run in cell.paragraphs[0].runs:
                        run.font.name = "Arial"
                        run.font.size = Pt(7.3)
                    if ri == 0:
                        set_cell_shading(cell, "0B3954")
                        for run in cell.paragraphs[0].runs:
                            run.bold = True
                            run.font.color.rgb = RGBColor(255, 255, 255)
            continue
        bullet = re.match(r"^[-*]\s+(.*)$", stripped)
        ordered = re.match(r"^\d+\.\s+(.*)$", stripped)
        if bullet or ordered:
            kind = "List Bullet" if bullet else "List Number"
            p = doc.add_paragraph(style=kind)
            p.add_run(strip_inline_markdown((bullet or ordered).group(1)))
            i += 1
            while i < len(lines) and lines[i].strip() and not re.match(r"^(#{1,4})\s+|^[-*]\s+|^\d+\.\s+|^\||^>$|^---$", lines[i].strip()):
                p.add_run(" " + strip_inline_markdown(lines[i].strip()))
                i += 1
            continue
        p = doc.add_paragraph()
        p.add_run(strip_inline_markdown(stripped))
        i += 1
    doc.save(output)


def portfolio_manifest_markdown(manifest) -> str:
    chain_rows = []
    seen_chains = set()
    for entry in manifest:
        if entry["chain"] in seen_chains:
            continue
        seen_chains.add(entry["chain"])
        members = [x for x in manifest if x["chain"] == entry["chain"]]
        chain_rows.append(
            f"| {members[0]['docket']}–{members[-1]['docket'].removeprefix('GP-MEZA-')} "
            f"| {entry['chain']} | {'; '.join(x['boundary'] for x in members)} |"
        )

    entries = "\n".join(
        f"- **{x['docket']}** — {x['title']} — `{x['slug']}`" for x in manifest
    )
    return f"""# GP-MEZA provisional draft portfolio manifest

> All {len(manifest)} entries are internal drafts, not filed applications. Each candidate
> has an internal review packet (`.md` and `.docx`), a filing-oriented provisional
> specification (`-provisional-specification.md` and `.docx`), and a separate three-sheet
> black-and-white drawing PDF. Counsel must verify inventorship, ownership, entity status,
> disclosure history, prior art, enablement, claim scope, and filing data.

## Portfolio operating rule

The fixed forty-candidate architecture uses one shared technical spine:

`scoped authority and context → constrained technical transformation → explicit accepted or reason-coded non-accepted state → append-oriented receipt → independently reviewable next action`

Each candidate owns one technical decision boundary. A typed predecessor or successor
receipt explains how candidates may work together, but it does not merge claim scope,
establish priority, or make an adjacent candidate a required element.

## Ten four-candidate chains

| Candidates | Chain | Distinct decision boundaries |
|---|---|---|
{chr(10).join(chain_rows)}

## Candidate register

{entries}

## Architecture records

- `GP-MEZA-01-20-CONNECTION-MAP.md` — first-twenty chain and handoff map.
- `GP-MEZA-21-40-CONNECTION-MAP.md` — second-twenty chain and handoff map.
- `GP-MEZA-01-40-CONNECTION-MAP.md` — single forty-candidate architecture map.
- `GP-MEZA-00_REGULATORY_IP_BOUNDARY_MEMO.md` — GP-only scope, naming, and strict-honesty boundary.

## Status and ownership discipline

- Do not use “Patent Pending,” an application number, or a filing date until a matching
  filing receipt exists.
- Do not treat a technical mechanism, packet title, chain relationship, or internal source
  record as a patentability, inventorship, ownership, or freedom-to-operate conclusion.
- No candidate incorporates AtomBeam or NeurPac technology, terminology, code, patent
  rights, or ownership claims. Nucleus references are limited to GP-owned compression.
- Add performance, deployment, certification, agent-correctness, compliance, or customer
  outcome statements only when a dated, reproducible record supports the exact statement.
"""


CANONICAL_LEDGER_START = "<!-- BEGIN GENERATED FIRST-TWENTY ARCHITECTURE LEDGER -->"
CANONICAL_LEDGER_END = "<!-- END GENERATED FIRST-TWENTY ARCHITECTURE LEDGER -->"


def first_twenty_architecture_ledger_markdown() -> str:
    rows = []
    for item in PACKETS[:20]:
        architecture = architecture_for(item)
        rows.append(
            f"| **GP-MEZA-{item[0]}** | {architecture['input']} | "
            f"{architecture['boundary']} | {architecture['states']} | "
            f"{architecture['receipt']} | **{architecture['target']}** |"
        )
    return f"""## Canonical first-twenty architecture ledger

This ledger is generated from the packet source of truth. The successor column defines the
portfolio's canonical typed handoff sequence; operational branches elsewhere in this map
remain optional uses of a receipt and do not replace this sequence. Each candidate remains
independently reviewable and does not import the successor's inventive center.

| Candidate | Scoped input | Technical decision boundary | Explicit states | Receipt payload | Canonical successor |
|---|---|---|---|---|---|
{chr(10).join(rows)}"""


def update_generated_ledger(path: Path) -> None:
    text = path.read_text(encoding="utf-8")
    if text.count(CANONICAL_LEDGER_START) != 1 or text.count(CANONICAL_LEDGER_END) != 1:
        raise ValueError(f"{path} must contain exactly one generated architecture-ledger marker pair")
    start = text.index(CANONICAL_LEDGER_START)
    end = text.index(CANONICAL_LEDGER_END, start) + len(CANONICAL_LEDGER_END)
    replacement = (
        CANONICAL_LEDGER_START
        + "\n"
        + first_twenty_architecture_ledger_markdown()
        + "\n"
        + CANONICAL_LEDGER_END
    )
    path.write_text(text[:start] + replacement + text[end:], encoding="utf-8")


def main():
    APP_DIR.mkdir(parents=True, exist_ok=True)
    SPEC_DIR.mkdir(parents=True, exist_ok=True)
    manifest = []
    for item in PACKETS:
        num, slug, title, chain, *_ = item
        base = f"gp-meza-{num}-{slug}"
        md_path = APP_DIR / f"{base}.md"
        docx_path = APP_DIR / f"{base}.docx"
        filing_md_path = APP_DIR / f"{base}-provisional-specification.md"
        filing_docx_path = APP_DIR / f"{base}-provisional-specification.docx"
        spec_path = SPEC_DIR / f"{base}.mjs"
        md = packet_markdown(item)
        md_path.write_text(md, encoding="utf-8")
        render_docx(md, docx_path)
        filing_md = filing_specification_markdown(item)
        filing_md_path.write_text(filing_md, encoding="utf-8")
        render_docx(filing_md, filing_docx_path)
        spec_path.write_text(drawing_spec(item), encoding="utf-8")
        manifest.append({
            "docket": f"GP-MEZA-{num}",
            "title": title,
            "slug": base,
            "chain": chain,
            "boundary": architecture_for(item)["boundary"],
        })
    manifest_path = ROOT / "patent-filing/portfolio/GP-MEZA-PORTFOLIO-MANIFEST.md"
    manifest_path.write_text(portfolio_manifest_markdown(manifest), encoding="utf-8")
    for map_name in (
        "GP-MEZA-01-20-CONNECTION-MAP.md",
        "GP-MEZA-01-40-CONNECTION-MAP.md",
    ):
        update_generated_ledger(ROOT / "patent-filing/portfolio" / map_name)
    print(f"Generated {len(manifest)} Markdown packets, DOCX packets, and drawing specs.")


if __name__ == "__main__":
    main()