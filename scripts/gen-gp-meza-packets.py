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
    ("01", "control-execution-graph", "Regulation-Aware Control Execution Graph",
     "Control-to-Evidence", "CMMC and NIST control evidence must be scoped to a system boundary and a versioned control interpretation.",
     "a Control Intent Graph that compiles a selected control interpretation into ordered predicates, evidence dependencies, and unresolved-state edges before an execution run is allowed.",
     "The compiler keeps control meaning, executable predicates, and evidence dependencies linked by stable node identifiers; an unresolved dependency produces a non-satisfying state rather than silently passing.",
     "Control Intent Graph; Predicate Compiler; Evidence Dependency Set; Boundary Context; Execution Receipt",
     ["receive a control interpretation and boundary context", "normalize the interpretation into typed graph nodes", "compile predicates and evidence dependencies", "evaluate prerequisites and unresolved edges", "emit a signed execution receipt and evidence request"]),
    ("02", "evidence-freshness-gate", "Evidence Freshness and Competence Gate",
     "Control-to-Evidence", "Assessors need evidence that is timely, attributable, and collected in a competent context rather than merely present in a repository.",
     "an Evidence Fitness Vector and a fail-closed Evidence Competence Gate that evaluates provenance, collection authority, time window, scope, integrity predecessor, and collector context together.",
     "The gate separates evidence existence from evidence usability and records the failing dimension, preventing a stale or context-incompatible artifact from silently satisfying a control.",
     "Evidence Fitness Vector; Competence Gate; Collection Context; Validity Window; Predecessor Digest",
     ["receive an evidence reference and requested control scope", "construct the fitness vector from collection metadata", "compare each dimension with the control window", "apply the fail-closed gate", "issue a reason-coded evidence-use receipt"]),
    ("03", "dual-view-reconciliation", "Dual-View Compliance Reconciliation Engine",
     "Control-to-Evidence", "Local and external observers can disagree about whether a control condition exists, especially across delayed or partitioned links.",
     "a Dual-View Reconciliation Record that compares inside-node observations with outside-service observations using aligned observation windows, source confidence, and a bounded divergence state.",
     "The resolver preserves both observations, computes a disagreement class, and routes the class to a verification action instead of discarding one view or choosing the newer timestamp blindly.",
     "Inside Observation; Outside Observation; Alignment Window; Divergence Class; Verification Route",
     ["collect inside and outside observations", "align observations to a declared window", "classify agreement, delay, absence, or contradiction", "select a bounded verification route", "seal the reconciliation record"]),
    ("04", "auditor-proof-composer", "Auditor-Scoped Proof Package Composer",
     "Control-to-Evidence", "An audit export must disclose enough evidence to verify a requested scope without exposing unrelated customer or operational data.",
     "a Proof Package Composer that creates a least-disclosure manifest binding requested controls, permitted evidence slices, redactions, hashes, and verifier instructions.",
     "The composer prevents an export from being treated as complete unless every requested scope item is mapped to an included, redacted, or explicitly unresolved package entry.",
     "Audit Scope; Evidence Slice; Redaction Rule; Package Manifest; Verification Instruction",
     ["receive an authorized audit scope", "resolve permitted evidence slices", "apply deterministic redaction rules", "bind hashes and unresolved entries into a manifest", "write a verifier-oriented package"]),
    ("05", "ai-action-compiler", "Policy-Bounded AI Action Compiler",
     "AI Governor", "An AI proposal may be syntactically valid while exceeding the agent's authority, resource budget, or permitted tool scope.",
     "an AI Action Compiler that transforms a proposal into an Authority Graph with policy predicates, capability edges, resource ceilings, and an explicit deny path.",
     "The action cannot reach an executor until every authority edge and resource predicate is resolved; a policy change invalidates the compiled action rather than modifying it in place.",
     "Action Proposal; Authority Graph; Capability Edge; Resource Ceiling; Deny Receipt",
     ["receive a proposed action and agent identity", "compile required authority and capability edges", "evaluate policy predicates and resource ceilings", "deny or authorize without partial execution", "emit an action-bound governance receipt"]),
    ("06", "oversight-intervention-receipt", "Human-Oversight Intervention Receipt",
     "AI Governor", "Human approval, hold, override, and escalation decisions can become detached from the model context and executed action.",
     "an Intervention Receipt that binds a human decision to the proposal digest, model/configuration context, policy version, action state, and post-action verification.",
     "The receipt preserves the exact point of intervention and distinguishes approval, hold, override, and escalation, including an explicit state when execution was prevented.",
     "Proposal Digest; Model Context; Human Decision; Policy Version; Post-Action Check",
     ["capture the proposed action context", "place the action in an interruptible state", "record an authorized human decision", "resume, cancel, or escalate the action", "bind post-action verification to the decision"]),
    ("07", "agent-separation-gate", "Multi-Agent Separation-of-Duty Gate",
     "AI Governor", "A cooperating group of agents can accidentally allow one identity to propose, approve, execute, and attest the same action.",
     "a Separation-of-Duty Gate that evaluates role incompatibility across an action graph and blocks a chain when the same principal occupies forbidden authority positions.",
     "The gate reasons over the whole action chain, including delegated identities and handoffs, rather than checking only the current request's token.",
     "Action Graph; Role Assignment; Incompatibility Set; Delegation Edge; SoD Decision",
     ["construct the action role graph", "expand delegated identities", "evaluate incompatible role combinations", "allow a separated chain or deny it", "record the role-level decision"]),
    ("08", "offline-replay-capsule", "Offline AI Decision Reproducibility Capsule",
     "AI Governor", "A disconnected or local AI decision may be impossible to review later if its model, context, tools, and resource limits were not captured together.",
     "a Reproducibility Capsule that stores model/config identity, approved context digest, tool-result digests, resource limits, and a replay verdict for a local decision.",
     "The capsule distinguishes exact replay, bounded replay, and non-reproducible outcomes and records the reason without claiming that model output is deterministic when it is not.",
     "Model Identity; Context Digest; Tool Digest; Resource Budget; Replay Verdict",
     ["capture the local decision envelope", "digest approved context and tool results", "record model/configuration and budget", "attempt a bounded replay", "issue a replay verdict and capsule digest"]),
    ("09", "rtos-task-provenance", "GP_RTOS Task Provenance Scheduler",
     "Real-Time Sovereignty", "Real-time task execution needs provenance without allowing evidence work to disrupt the timing contract.",
     "a Task Provenance Scheduler that binds task identity, priority, declared capability, resource budget, and predecessor state at the scheduler boundary.",
     "Only scheduler-observed transitions receive provenance; deferred evidence work is queued separately and cannot retroactively claim execution-time facts.",
     "Task Descriptor; Capability Budget; Scheduler Boundary; Predecessor State; Timing Receipt",
     ["admit a task descriptor", "validate capability and resource budget", "schedule the task under a declared priority", "capture boundary transitions", "emit timing-aware provenance"]),
    ("10", "pcmrtos-state-gate", "PCM^RTOS Authorized State Transition Gate",
     "Real-Time Sovereignty", "Persistent state changes in a real-time system need authorization tied to the task and predecessor state, not only a writable address.",
     "a State Transition Gate that permits a persistent-state write only when task authority, state predecessor, write class, and policy epoch jointly match.",
     "The gate rejects stale or replayed transitions and records the exact predecessor and policy epoch that authorized a permitted state change.",
     "State Record; Task Authority; Write Class; Policy Epoch; Transition Receipt",
     ["read the current state predecessor", "validate task authority and write class", "compare the policy epoch", "commit or reject the transition", "seal the transition receipt"]),
    ("11", "deadline-evidence-pipeline", "Deadline-Aware Governance Evidence Pipeline",
     "Real-Time Sovereignty", "Governance evidence must be collected without making a hard real-time control path miss its deadline.",
     "a Deadline-Aware Evidence Pipeline that partitions control-critical operations from deferred evidence work and records skipped, delayed, and completed evidence operations.",
     "The pipeline's scheduler reserves a timing budget for control work and creates an honest omission record when evidence collection cannot run within the declared window.",
     "Control-Critical Queue; Evidence Queue; Deadline Budget; Deferral Record; Completion Receipt",
     ["declare control and evidence work classes", "reserve the control deadline budget", "execute or defer evidence work", "record the reason and timing of deferral", "reconcile completion without rewriting history"]),
    ("12", "fault-containment-receipt", "Cross-Layer Fault Containment Receipt",
     "Real-Time Sovereignty", "A fault can be detected at one layer while isolation and recovery occur at another, leaving no coherent proof of containment.",
     "a Fault Containment Receipt that chains detection, affected task/node, isolation action, recovery condition, and independently observed release state.",
     "The receipt cannot close while any required containment predecessor is missing, and it preserves a pending state across restart or communication loss.",
     "Fault Signal; Affected Scope; Isolation Action; Recovery Condition; Release Observation",
     ["capture a fault signal", "resolve the affected task or node scope", "apply an isolation action", "evaluate the recovery condition", "record independent release observation"]),
    ("13", "nucleus-context-selector", "Nucleus Context-Bounded Compression Selector",
     "Nucleus Sovereignty", "A constrained link may need different GP-owned compression behavior depending on latency, bandwidth, evidence priority, and decoding risk.",
     "a Context-Bounded Compression Selector that chooses among GP-owned Nucleus modes using a declared transport context and emits the reason for the selection.",
     "The selector makes the context and selected mode part of the message envelope so the decoder can reject an incompatible mode instead of guessing.",
     "Transport Context; Mode Table; Evidence Priority; Decoder Guard; Selection Receipt",
     ["declare the transport context", "score permitted Nucleus modes", "select a mode under constraints", "bind the mode to the message envelope", "verify decoder compatibility"]),
    ("14", "priority-evidence-transport", "Compression-Aware Evidence Priority Transport",
     "Nucleus Sovereignty", "A bandwidth-constrained link can deliver low-value data while delaying the evidence fields needed to make a decision.",
     "a Priority Transport Scheduler that orders evidence fields under a declared compression budget and reports loss or degradation per field.",
     "The scheduler preserves field identity and priority through encoding and emits a degradation explanation when the transport budget is exhausted.",
     "Evidence Field; Priority Class; Compression Budget; Transport Window; Degradation Record",
     ["classify evidence fields", "allocate the compression budget", "schedule fields into a transport window", "encode and transmit the selected set", "record omitted or degraded fields"]),
    ("15", "nucleus-recovery-protocol", "Nucleus Codebook Integrity Recovery Protocol",
     "Nucleus Sovereignty", "A local compression context can diverge from the decoder context after interruption, update, or partial recovery.",
     "a GP-owned Codebook Recovery Protocol that detects context divergence, selects an approved recovery path, and binds recovery evidence to the affected message window.",
     "The receiver rejects ambiguous context and chooses between resynchronization, replay from a checkpoint, and explicit loss reporting.",
     "Codebook Context; Divergence Signal; Recovery Path; Checkpoint; Window Receipt",
     ["compare sender and receiver context identifiers", "classify divergence", "select an approved recovery path", "resynchronize or replay from a checkpoint", "report recovered and lost windows"]),
    ("16", "compression-consensus-gate", "Multi-Node Compression Consensus Gate",
     "Nucleus Sovereignty", "High-consequence evidence should not be accepted when cooperating nodes disagree about the compression/decompression context.",
     "a Compression Consensus Gate that requires a bounded quorum of GP-controlled nodes to agree on the permitted context before acceptance.",
     "The gate records quorum membership, disagreement, timeout, and acceptance state without treating a missing node as silent approval.",
     "Context Proposal; Node Attestation; Quorum Rule; Timeout State; Acceptance Receipt",
     ["publish a context proposal", "collect bounded node attestations", "evaluate quorum and timeout", "accept or reject the context", "bind the result to the payload window"]),
    ("17", "operator-posture-mesh", "Operator-Controlled Device Safety Posture Mesh",
     "Sovereign Watchback", "Local posture signals can help protect an operator, but collection must be visible, approved, scoped, and revocable.",
     "a Posture Mesh that gathers only approved local signals, displays their sources, derives a bounded posture recommendation, and carries a revocable consent state.",
     "The recommendation is invalidated when consent, source approval, or signal freshness expires; the system does not infer permission from mere device connectivity.",
     "Consent State; Signal Source; Freshness Window; Posture Vector; Revocation Event",
     ["register approved signal sources", "collect signals under consent", "evaluate freshness and scope", "derive a bounded posture recommendation", "revoke and invalidate affected recommendations"]),
    ("18", "agent-authority-handoff", "Local Agent Authority and Handoff Chain",
     "Sovereign Watchback", "A local agent action can become unaccountable when delegated authority, tool execution, and handoff are recorded in separate systems.",
     "an Authority Handoff Chain linking delegated authority, requested tool action, approval, execution result, secure handoff, and rollback state.",
     "Every handoff carries a scoped authority remainder and a predecessor digest, preventing a receiving agent from inheriting broader authority than was delegated.",
     "Enrollment Ticket; Authority Scope; Tool Action; Handoff Digest; Rollback State",
     ["validate a single-use enrollment or handoff ticket", "bind the requested action to authority scope", "execute or reject the tool action", "transfer only the remaining scope", "record rollback or completion"]),
    ("19", "telemetry-divergence-resolver", "Inside/Outside Telemetry Divergence Resolver",
     "Sovereign Watchback", "Local, Pi, and cloud observations can disagree because of delay, partition, filtering, or compromise.",
     "a Divergence Resolver that preserves each observation, classifies the disagreement, and generates a ranked verification plan instead of silently selecting a source.",
     "The plan is constrained by source trust, time uncertainty, impact, and available verification actions; it is not a truth claim based on one feed.",
     "Observation Set; Trust Context; Divergence Class; Impact Score; Verification Plan",
     ["collect observations with source context", "align timestamps and scope", "classify the divergence", "rank bounded verification actions", "close or escalate with a preserved record"]),
    ("20", "incident-closure-proof", "Incident-to-Remediation Closure Proof",
     "Sovereign Watchback", "Incident workflows often record detection and remediation separately, making closure difficult to verify.",
     "a Closure Proof that binds incident identity, containment, corrective action, validation evidence, remaining risk, and authorized closeout into one lifecycle record.",
     "The closeout gate requires a validation predecessor and preserves residual risk when remediation is incomplete; closure cannot be created by changing a status field alone.",
     "Incident Record; Containment Record; Corrective Action; Validation Evidence; Residual Risk",
     ["open and classify the incident", "bind containment evidence", "record corrective action", "validate the resulting state", "close or retain residual risk with an authorization receipt"]),
    ("21", "graph-network-provenance", "Graph-Native Network Path Provenance",
     "Network Knowledge Fabric", "Network visibility is often a list of devices or routes without a durable explanation of how a packet, service, or evidence item traversed the boundary.",
     "a Network Path Provenance Graph that represents nodes, interfaces, policy edges, observation windows, and route transitions as a linked path object.",
     "The graph preserves the observed path and the reason for each path transition, allowing a verifier to distinguish a declared route from an observed route without collapsing either view.",
     "Path Graph; Interface Node; Policy Edge; Observation Window; Route Receipt",
     ["collect scoped topology observations", "normalize interfaces and policy edges", "construct the candidate path graph", "compare declared and observed transitions", "seal a path provenance receipt"]),
    ("22", "egress-route-selector", "Context-Bounded Egress Route Selector",
     "Network Knowledge Fabric", "An egress decision may satisfy connectivity while exceeding a data-class, geography, trust, or resource boundary.",
     "a Context-Bounded Egress Selector that compiles destination, data class, trust context, route cost, and authorization constraints before selecting a route.",
     "The selector records rejected alternatives and cannot treat an unavailable route as an implicit authorization to use a broader route.",
     "Egress Request; Destination Context; Route Candidate; Constraint Set; Selection Receipt",
     ["receive an egress request and data context", "enumerate permitted route candidates", "evaluate route constraints", "select or explicitly deny a route", "record selected and rejected candidates"]),
    ("23", "network-twin-reconciliation", "Inside/Outside Network Twin Reconciliation",
     "Network Knowledge Fabric", "Inside sensors, edge relays, and outside services can report different network states because of delay, partition, filtering, or observation scope.",
     "a Network Twin Reconciliation record that preserves local, edge, and external observations and classifies their disagreement against an aligned topology window.",
     "The resolver emits a bounded verification action for each disagreement class instead of choosing one observer as the universal truth source.",
     "Local Twin; Edge Twin; External Twin; Alignment Window; Divergence Route",
     ["collect scoped network-twin observations", "align topology and time windows", "classify agreement or divergence", "select a verification route", "seal the reconciliation record"]),
    ("24", "network-trust-handoff", "Network Trust-Budget Handoff Chain",
     "Network Knowledge Fabric", "A network relay may need to delegate a narrow trust decision without transferring the authority to make unrelated route or data decisions.",
     "a Trust-Budget Handoff Chain that transfers a bounded network authority remainder with scope, expiry, predecessor digest, and revocation state.",
     "Each receiving relay can exercise only the remaining trust budget and must return a handoff receipt before the chain can close.",
     "Trust Budget; Relay Identity; Scope Remainder; Expiry State; Handoff Receipt",
     ["validate the originating trust budget", "bind a relay to a scoped remainder", "apply the network decision", "revoke or return unused authority", "seal the handoff chain"]),
    ("25", "video-temporal-priority-encoder", "GP Video Codec Temporal Priority Encoder",
     "Sovereign Video Codec", "A video stream may contain frames with very different evidentiary or operational value, but a constrained encoder often treats every frame window alike.",
     "a Temporal Priority Encoder that assigns frame-window priority from declared scene, evidence, and transport context before selecting a GP-owned encoding treatment.",
     "The encoder preserves priority metadata through the frame window and reports which lower-priority content was delayed or degraded; it makes no unsupported performance claim.",
     "Frame Window; Temporal Priority; Encoding Context; Bit Budget; Priority Receipt",
     ["partition the input into frame windows", "assign declared temporal priorities", "allocate the encoding budget", "encode and annotate the window", "record delivered and degraded priority"]),
    ("26", "frame-window-integrity", "Frame-Window Integrity Codec",
     "Sovereign Video Codec", "A video hash or stream-level checksum may not identify which temporal window was altered, dropped, or replayed.",
     "a Frame-Window Integrity Codec that binds frame order, selected coding context, predecessor digest, and frame-window digest into an append-oriented media chain.",
     "The decoder can identify the affected window and distinguish loss, reordering, alteration, and context mismatch without claiming that an intact digest proves scene truth.",
     "Frame Window; Coding Context; Predecessor Digest; Window Digest; Integrity Verdict",
     ["segment the media stream into windows", "bind each window to coding context", "compute predecessor and window relationships", "decode and verify the chain", "issue a reason-coded integrity verdict"]),
    ("27", "low-latency-keyframe-recovery", "Latency-Bounded Keyframe Recovery Protocol",
     "Sovereign Video Codec", "A stream interruption can cause a decoder to wait for an unbounded recovery path or accept frames from an incompatible context.",
     "a Keyframe Recovery Protocol that selects a recovery source and bounded replay window using declared latency, dependency, and integrity constraints.",
     "The protocol reports the exact recovery gap and prevents a recovered stream from being treated as continuous when intermediate frames were not available.",
     "Recovery Budget; Keyframe Candidate; Dependency Window; Replay Gap; Recovery Receipt",
     ["detect a frame dependency interruption", "enumerate permitted keyframe candidates", "select a bounded recovery window", "replay or explicitly mark the gap", "seal the recovery receipt"]),
    ("28", "codec-evidence-decoder", "Codec-Aware Edge Evidence Decoder",
     "Sovereign Video Codec", "An edge decoder may need to preserve evidence fields while operating under limited compute, memory, bandwidth, or timing.",
     "a Codec-Aware Evidence Decoder that uses a declared evidence priority map to select decode work and reports unperformed or degraded frame operations.",
     "The decoder separates a resource-limited decode result from a complete decode result and carries the distinction into the evidence receipt.",
     "Decode Context; Evidence Map; Resource Ceiling; Frame Work Queue; Decode Receipt",
     ["receive an encoded evidence window", "load the declared decode context", "schedule frame work under resource ceilings", "decode or defer selected work", "record complete and degraded results"]),
    ("29", "outcome-knowledge-compiler", "Outcome Knowledge Graph Compiler",
     "Graph-to-Outcome Intelligence", "A collection of controls, observations, and actions does not automatically explain how a technical state produces an operational outcome.",
     "an Outcome Knowledge Graph Compiler that transforms scoped concepts, constraints, evidence, and actions into typed causal and dependency edges.",
     "The compiler marks unsupported outcome edges as unresolved and preserves the path from an input concept through a technical mechanism to a declared outcome.",
     "Concept Node; Constraint Edge; Mechanism Node; Outcome Node; Graph Compile Receipt",
     ["receive scoped concepts and desired outcomes", "normalize concepts and relation types", "compile causal and dependency edges", "mark unsupported paths unresolved", "emit a graph compile receipt"]),
    ("30", "causal-outcome-ledger", "Evidence-to-Outcome Causal Path Ledger",
     "Graph-to-Outcome Intelligence", "Evidence is frequently presented as a flat list, making it difficult to inspect which observations support which technical and operational conclusions.",
     "a Causal Path Ledger that stores evidence-to-mechanism-to-outcome paths with source scope, confidence context, and unresolved breaks.",
     "The ledger can show a conclusion with its supporting path and can refuse to promote a conclusion when a required intermediate mechanism is missing.",
     "Evidence Node; Mechanism Edge; Outcome Path; Confidence Context; Path Ledger",
     ["ingest scoped evidence nodes", "connect evidence to mechanism edges", "construct candidate outcome paths", "identify missing or conflicting edges", "record the path state"]),
    ("31", "graph-conflict-resolver", "Cross-Domain Concept Conflict Resolver",
     "Graph-to-Outcome Intelligence", "The same term, asset, event, or control can carry incompatible meanings across security, operations, compliance, and media systems.",
     "a Concept Conflict Resolver that compares graph namespaces, source authority, time scope, and relation type before merging or preserving competing concepts.",
     "The resolver avoids destructive deduplication and records why two concepts were merged, kept separate, or routed for human review.",
     "Graph Namespace; Concept Identity; Source Authority; Conflict Class; Merge Decision",
     ["receive concepts from bounded namespaces", "compare identity and relation context", "classify compatible and conflicting meanings", "merge, preserve, or escalate the concepts", "seal the merge decision"]),
    ("32", "graph-remediation-planner", "Graph-Guided Remediation Planner",
     "Graph-to-Outcome Intelligence", "A remediation plan can address a symptom while leaving the graph path that caused the outcome unchanged.",
     "a Remediation Planner that ranks actions by their effect on unresolved graph edges, authority scope, resource cost, and validation reach.",
     "The planner distinguishes an action that changes a graph edge from an action that merely records a comment and requires a validation predecessor before closeout.",
     "Unresolved Edge; Remediation Action; Authority Scope; Validation Reach; Plan Receipt",
     ["identify unresolved outcome paths", "generate permitted remediation actions", "rank actions by graph and resource effect", "execute or defer a selected action", "bind validation to the changed path"]),
    ("33", "video-stream-admission", "Networked Video Stream Admission Gate",
     "Networked Video Edge", "Starting a media stream consumes network and edge resources before the system knows whether the stream can satisfy its declared priority and integrity requirements.",
     "a Stream Admission Gate that evaluates network path, codec context, frame priority, resource budget, and evidence handling before admitting a stream.",
     "The gate records the reason for admission, downgrade, or denial and prevents an admitted stream from silently changing its declared context.",
     "Stream Request; Network Path; Codec Context; Resource Budget; Admission Receipt",
     ["receive a stream request", "resolve network and codec context", "evaluate resource and priority constraints", "admit, downgrade, or deny the stream", "seal the admission decision"]),
    ("34", "media-clock-reconciliation", "Multi-Node Media Clock Reconciliation",
     "Networked Video Edge", "Video frames, network packets, and evidence events may use different clocks, making order and latency conclusions unreliable.",
     "a Media Clock Reconciliation record that aligns node clock observations, frame timestamps, transport windows, and evidence events with an explicit uncertainty state.",
     "The system preserves clock uncertainty instead of inventing precision and uses the aligned window to qualify frame order and event correlation.",
     "Clock Sample; Frame Timestamp; Transport Window; Uncertainty Bound; Alignment Receipt",
     ["collect clock and frame timestamp samples", "estimate alignment and uncertainty", "correlate transport and evidence windows", "qualify or reject temporal relationships", "seal the alignment receipt"]),
    ("35", "edge-video-fault-relay", "Edge Video Fault Containment Relay",
     "Networked Video Edge", "A media fault can propagate through relays before the operator knows which stream, node, or decoder is affected.",
     "a Fault Containment Relay that isolates a bounded stream scope, preserves a last-valid frame-window context, and routes recovery without releasing unrelated streams.",
     "The relay separates containment from recovery and produces a closure state only after an independent observation confirms that the affected path is isolated.",
     "Fault Signal; Stream Scope; Containment Boundary; Last-Valid Window; Release Observation",
     ["detect a media or network fault", "resolve the affected stream scope", "isolate the bounded relay path", "route recovery from a valid context", "record independent release observation"]),
    ("36", "secure-transcode-context", "Secure Video Transcode Context Gate",
     "Networked Video Edge", "Transcoding can change frame structure and metadata, so a downstream consumer may not know which security, priority, or evidence context survived.",
     "a Transcode Context Gate that permits a format transformation only when input context, output context, metadata mapping, and evidence policy are jointly resolved.",
     "The gate produces an explicit metadata-loss or context-change state instead of presenting the output as equivalent to the input.",
     "Input Context; Transcode Profile; Metadata Map; Output Context; Transformation Receipt",
     ["receive an encoded input context", "select an authorized transcode profile", "map preserved and changed metadata", "permit or reject the transformation", "seal the output-context receipt"]),
    ("37", "video-evidence-graph-index", "Graph-Indexed Video Evidence Archive",
     "Cross-Domain Media Evidence", "A video archive organized only by file and timestamp cannot answer which event, control, network path, or outcome a frame window supports.",
     "a Graph-Indexed Video Archive that links frame windows to typed events, observations, controls, network paths, and outcome nodes without rewriting the original media.",
     "The index preserves the source window and its graph relationships separately, enabling a verifier to inspect the evidence path without treating an annotation as an alteration of the media.",
     "Media Object; Frame Window; Event Node; Evidence Edge; Archive Receipt",
     ["register the original media object", "identify frame windows and event references", "attach typed graph edges", "preserve source and index separately", "issue an archive verification receipt"]),
    ("38", "incident-replay-capsule", "Incident Replay Synchronization Capsule",
     "Cross-Domain Media Evidence", "Incident review may combine video, network, agent, and control records that were captured at different times and contexts.",
     "a Replay Synchronization Capsule that binds selected media windows, clock alignment, network observations, agent receipts, and replay gaps into a bounded review sequence.",
     "The capsule distinguishes observed material from reconstructed ordering and makes missing or uncertain segments visible to the reviewer.",
     "Replay Window; Clock Alignment; Network Observation; Agent Receipt; Replay Gap",
     ["select an incident replay scope", "align media and non-media observations", "construct the bounded replay sequence", "mark missing or uncertain segments", "seal the replay capsule"]),
    ("39", "federated-media-consensus", "Federated Media Evidence Consensus",
     "Cross-Domain Media Evidence", "Multiple authorized nodes may hold partial media windows and disagree about whether a frame or event is complete.",
     "a Media Evidence Consensus protocol that compares bounded frame-window attestations, source scope, integrity state, and missing-window reports before accepting a composite evidence view.",
     "The protocol can accept a qualified composite, preserve disagreement, or reject a composite without treating an absent node as approval.",
     "Window Attestation; Source Scope; Missing Report; Consensus Rule; Composite Verdict",
     ["publish bounded window attestations", "collect source and missing-window context", "evaluate the consensus rule", "accept a qualified composite or preserve disagreement", "seal the composite verdict"]),
    ("40", "outcome-broadcast-receipt", "Outcome-Bound Sovereign Broadcast Receipt",
     "Cross-Domain Media Evidence", "A broadcast may be delivered successfully while the receiver cannot prove which outcome, policy, or evidence context the media represented.",
     "an Outcome-Bound Broadcast Receipt that binds the broadcast context, selected media windows, network route, recipient acknowledgement, and declared outcome path.",
     "The receipt separates delivery acknowledgement from outcome verification and preserves a pending or unresolved state when the recipient cannot validate the declared path.",
     "Broadcast Context; Media Window; Network Route; Recipient Ack; Outcome Receipt",
     ["declare the broadcast and outcome context", "select and bind media windows", "deliver over an authorized network route", "collect recipient acknowledgement and validation", "seal delivery and outcome states"]),
]


def slug_num(item):
    return f"{item[0]}-{item[1]}"


def packet_markdown(item) -> str:
    num, slug, title, chain, signal, mechanism, effect, components, steps = item
    docket = f"GP-MEZA-{num}"
    figure_desc = [
        f"FIG. 1 illustrates the {components.split(';')[0]} and its relationship to the remaining {chain} components.",
        f"FIG. 2 illustrates the ordered {title} method steps and the fail-closed or bounded decision point.",
        f"FIG. 3 illustrates the receipt chain binding the input context, technical decision, and resulting verification state.",
    ]
    claim_system = f"The system of {title} comprising an intake boundary, a {components.split(';')[0]}, a decision component configured to {mechanism.lower()}, and a receipt store configured to preserve the decision with its predecessor context."
    claim_method = f"A computer-implemented method for {title}, comprising: receiving an input context; {steps[1]}; {steps[2]}; and {steps[-1]}."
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
failure state in a machine-readable record.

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

1. **{components.split(';')[0].strip()}:** receives the scoped request, source context, or
   predecessor record and rejects an input that is outside the declared boundary.
2. **Decision context:** contains the policy/version, authority, timing, resource, or
   transport context applicable to this candidate.
3. **{components.split(';')[1].strip()}:** applies the candidate-specific mechanism to the
   decision context.
4. **{components.split(';')[2].strip()}:** carries the constraint or verification condition
   that must be resolved before the operation can be accepted.
5. **Receipt record:** stores the input digest, candidate identifier, decision state,
   failure reason when applicable, and a digest of the predecessor receipt. The record is
   append-oriented and does not change a past result by overwriting a status field.

Additional implementation components include a clock or declared time window where timing
matters, an authorization provider where authority matters, and a durable store for
receipts. The implementation may run on a local host, an edge node, a protected service, or
an authorized combination of those environments. These deployment choices do not replace
the disclosed decision and receipt relationships.

#### Operation

An embodiment performs the following ordered operations:

{chr(10).join(f"{i + 1}. **{step.capitalize()}.**" for i, step in enumerate(steps))}

The decision component must preserve an explicit unresolved, denied, deferred, degraded, or
expired state when the required condition cannot be established. It must not convert an
unknown condition into an approval merely because another record is newer, more complete,
or available from a different source.

#### Candidate-specific technical center

The inventive center for this candidate is {mechanism} The relationship among the
components is constrained by the following technical effect: {effect}

The mechanism may use cryptographic digests, signatures, secure transport, authenticated
storage, or other implementation techniques as supporting elements. Those techniques are
not asserted here as the inventive center by themselves. The candidate is the applied
combination of the named context, decision boundary, failure behavior, and receipt
relationship.

#### Worked embodiment

In one embodiment, an operator or authorized service submits a scoped request with a
context identifier and a predecessor digest. The intake component checks the scope and
passes the request to the decision component. The decision component applies the declared
{chain.lower()} constraint and produces either an accepted state or a reason-coded
non-accepted state. The receipt store records the input, decision, relevant context, and
next verification action. A later reviewer can verify the relationship without requiring
the system to rewrite the earlier decision.

This embodiment is illustrative. Alternatives may distribute the components across local
and remote nodes, use different durable stores, or represent the receipt in a different
serialization format, provided the same technical relationships and failure behavior are
preserved.

#### Scope limits and honest posture

This disclosure does not claim that the mechanism automatically makes a system compliant,
certified, secure, deterministic, or patentable. It does not claim ownership of third-party
technology. Nucleus references, when applicable, refer only to GP-owned compression
implementations and do not incorporate third-party codec or patent material. Any
performance value, test result, deployment status, or customer outcome must be added only
when supported by a dated record.

## Illustrative claim concepts for counsel review

These are optional provisional drafting aids, not a final claim set:

1. {claim_system}
2. {claim_method}
3. The system of claim concept 1, wherein the decision component preserves an explicit
   non-accepted state with a reason code and predecessor digest.
4. The method of claim concept 2, further comprising invalidating the decision when the
   declared context, authority, timing window, or predecessor state is no longer valid.
5. The system of claim concept 1, wherein a later receipt references the earlier receipt
   without modifying the earlier receipt.
6. The method of claim concept 2, wherein a verifier receives an export containing the
   decision state, relevant context, and instructions for independently checking the chain.

## Abstract of the Disclosure

An apparatus, system, and computer-implemented method preserve a scoped technical context
while applying a candidate-specific decision boundary and producing a reviewable receipt.
The system receives an input and predecessor context, evaluates declared authority, policy,
timing, resource, transport, or verification conditions, and emits an accepted, denied,
deferred, degraded, expired, or unresolved state when the conditions are not established.
The receipt binds the input, decision, relevant context, and subsequent verification state
without rewriting an earlier result. The mechanism may operate across local, edge, and
authorized service components. The disclosure concerns a technical implementation and does
not itself assert regulatory compliance, certification, performance, or patentability.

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
        {{ id: "in", x: 16, y: 28, w: 22, h: 18, shape: "roundrect", text: {js_quote(short_components[0])}, size: 9 }},
        {{ id: "ctx", x: 50, y: 28, w: 24, h: 20, shape: "rect", text: {js_quote(short_components[1])}, size: 9, bold: true }},
        {{ id: "gate", x: 84, y: 28, w: 20, h: 20, shape: "diamond", text: {js_quote(short_components[2])}, size: 9 }},
        {{ id: "rec", x: 50, y: 70, w: 26, h: 18, shape: "cylinder", text: "RECEIPT\\nRECORD", size: 9 }},
        {{ id: "out", x: 84, y: 70, w: 20, h: 18, shape: "roundrect", text: "VERIFY\\nSTATE", size: 9 }}
      ],
      edges: [
        {{ from: "in", to: "ctx", arrow: "end" }},
        {{ from: "ctx", to: "gate", arrow: "end" }},
        {{ from: "gate", to: "rec", arrow: "end", points: [[84, 60], [50, 60]] }},
        {{ from: "rec", to: "out", arrow: "end" }}
      ]
    }},
    {{
      n: 2,
      caption: {js_quote(f"Ordered decision flow for the {title} candidate.")},
      nodes: [
        {{ id: "s1", x: 50, y: 12, w: 58, h: 12, shape: "roundrect", text: "1  INTAKE\\nSCOPED CONTEXT", size: 9 }},
        {{ id: "s2", x: 50, y: 34, w: 58, h: 12, shape: "roundrect", text: {js_quote(f"2  {steps[1].upper()}")}, size: 9 }},
        {{ id: "s3", x: 50, y: 56, w: 58, h: 12, shape: "roundrect", text: {js_quote(f"3  {steps[2].upper()}")}, size: 9 }},
        {{ id: "s4", x: 50, y: 78, w: 58, h: 12, shape: "roundrect", text: "4  ACCEPT OR\\nEXPLICIT NON-ACCEPTANCE", size: 9, bold: true }}
      ],
      edges: [
        {{ from: "s1", to: "s2", arrow: "end" }},
        {{ from: "s2", to: "s3", arrow: "end" }},
        {{ from: "s3", to: "s4", arrow: "end" }}
      ]
    }},
    {{
      n: 3,
      caption: {js_quote(f"Receipt relationship for the {title} candidate.")},
      nodes: [
        {{ id: "p", x: 14, y: 34, w: 22, h: 18, shape: "roundrect", text: "PREDECESSOR\\nCONTEXT", size: 9 }},
        {{ id: "d", x: 40, y: 34, w: 22, h: 18, shape: "rect", text: "DECISION\\nBOUNDARY", size: 9, bold: true }},
        {{ id: "r", x: 66, y: 34, w: 22, h: 18, shape: "cylinder", text: "CURRENT\\nRECEIPT", size: 9 }},
        {{ id: "v", x: 50, y: 72, w: 34, h: 18, shape: "roundrect", text: "VERIFICATION\\nOR NEXT ACTION", size: 9 }}
      ],
      edges: [
        {{ from: "p", to: "d", arrow: "end", label: "context" }},
        {{ from: "d", to: "r", arrow: "end", label: "decision" }},
        {{ from: "r", to: "v", arrow: "end", points: [[66, 64], [50, 64]] }},
        {{ from: "v", to: "d", arrow: "none", dash: true, points: [[32, 72], [32, 58], [40, 58]] }}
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
    for level, size, color in [(1, 15, "0B3954"), (2, 12, "087E8B"), (3, 10.5, "0B3954")]:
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
        h = re.match(r"^(#{1,3})\s+(.*)$", stripped)
        if h:
            p = doc.add_paragraph(style=f"Heading {len(h.group(1))}")
            p.add_run(re.sub(r"[*_`]", "", h.group(2)))
            i += 1
            continue
        if stripped.startswith(">"):
            parts = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                parts.append(re.sub(r"[*_`]", "", lines[i].strip()[1:].strip()))
                i += 1
            p = doc.add_paragraph(style="Memo Quote")
            p.add_run(" ".join(parts))
            continue
        if stripped.startswith("|"):
            rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                row = [re.sub(r"[*_`]", "", x.strip()) for x in lines[i].strip().strip("|").split("|")]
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
            p.add_run(re.sub(r"[*_`]", "", (bullet or ordered).group(1)))
            i += 1
            while i < len(lines) and lines[i].strip() and not re.match(r"^(#{1,3})\s+|^[-*]\s+|^\d+\.\s+|^\||^>$|^---$", lines[i].strip()):
                p.add_run(" " + re.sub(r"[*_`]", "", lines[i].strip()))
                i += 1
            continue
        p = doc.add_paragraph()
        p.add_run(re.sub(r"[*_`]", "", stripped))
        i += 1
    doc.save(output)


def main():
    APP_DIR.mkdir(parents=True, exist_ok=True)
    SPEC_DIR.mkdir(parents=True, exist_ok=True)
    manifest = []
    for item in PACKETS:
        num, slug, title, *_ = item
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
        manifest.append({"docket": f"GP-MEZA-{num}", "title": title, "slug": base})
    manifest_path = ROOT / "patent-filing/portfolio/GP-MEZA-PORTFOLIO-MANIFEST.md"
    manifest_path.write_text(
        "# GP-MEZA provisional draft portfolio manifest\n\n"
        "> All entries are internal drafts, not filed applications. Each candidate has an internal "
        "review packet (`.md` and `.docx`), a filing-oriented provisional specification (`-provisional-specification.docx`), "
        "and a separate three-sheet black-and-white drawing PDF. Counsel must verify inventorship, ownership, "
        "entity status, disclosure history, prior art, and filing data.\n\n"
        + "\n".join(f"- **{x['docket']}** — {x['title']} — `{x['slug']}`" for x in manifest)
        + "\n",
        encoding="utf-8",
    )
    print(f"Generated {len(manifest)} Markdown packets, DOCX packets, and drawing specs.")


if __name__ == "__main__":
    main()