/**
 * /ring-topology-agent-receipt
 * Ring Topology Agent Receipt (RTAR) — GP-#319 · PCM-CCVI
 *
 * An intelligent agent positioned in-path on an Ethernet ring, ERPS/G.8032
 * ring, or industrial HSR/PRP ring that is experiencing packet collisions
 * or storm conditions has a unique problem: it must detect the event, collect
 * L2 evidence before it ages out, decide whether to act autonomously or
 * escalate for human approval, and document every step in a tamper-evident
 * chain — all while the ring is still under stress.
 *
 * RTAR defines the agent's authority model (four tiers from autonomous to
 * escalation-required), the evidence receipt that seals detection and action,
 * and the human decision loop protocol that governs when a human must approve
 * before the agent acts on a live network segment.
 */
import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, Network, Shield, AlertTriangle, Activity, Users, Clock } from "lucide-react";
import { IPNotice } from "@/components/IPNotice";
import { AIGovAmbient } from "@/components/AIGovAmbient";

/* ─── Ring collision taxonomy ────────────────────────────────────────────────── */
const COLLISION_TYPES = [
  {
    type: "Broadcast Storm",
    protocols: "802.1D (STP-disabled rings) · Legacy Ethernet · ERPS misconfiguration",
    mechanism: "A broadcast frame enters the ring and circulates indefinitely because no port is blocking. Each switch in the ring re-broadcasts the frame on all ports. Traffic load doubles with every traversal until the ring is saturated. On a 1 Gbps ring with 10 nodes, a single 1500-byte broadcast at wire speed saturates all nodes in under 100ms.",
    indicators: "All interface counters spike simultaneously. CPU utilization on all ring nodes approaches 100%. Broadcast packet counters increment at wire speed. No new unicast sessions establish during the storm.",
    agentWindow: "The agent has approximately 50–200ms before the broadcast storm saturates the control-plane of all ring nodes, including the agent itself. Detection must trigger an autonomous response — no time for human consultation at this tier.",
    tier: "AUTONOMOUS",
    tierColor: "text-emerald-400",
  },
  {
    type: "Unicast Flood from STP Topology Change",
    protocols: "802.1D / 802.1w RSTP · 802.1s MSTP · Per-VLAN STP",
    mechanism: "A Spanning Tree topology change notification (TCN) causes all switches to flush their MAC address tables. With empty MAC tables, all unicast frames are flooded to all ports — effectively turning the network into a shared hub. On a ring topology, the flood traffic traverses every segment. On a large ring, a continuous TCN source (bridge priority flapping) causes sustained flooding.",
    indicators: "MAC move events in syslog. MAC table entry count drops to near zero simultaneously on all switches. Unicast traffic rate approaches broadcast rate. CPU utilization spikes on all nodes as spanning tree recalculates.",
    agentWindow: "The agent must identify the TCN source within seconds, before the sustained flooding exhausts switch CPU resources. Unlike a broadcast storm, the agent has more time (~5–30 seconds) before complete collapse — supervised autonomous tier is feasible if the TCN source is identified with high confidence.",
    tier: "SUPERVISED AUTONOMOUS",
    tierColor: "text-sky-400",
  },
  {
    type: "ERPS / G.8032 Ring Protection Link Failure",
    protocols: "ITU-T G.8032 (Ethernet Ring Protection Switching) · IEC 62439-2 MRP (Media Redundancy Protocol)",
    mechanism: "G.8032 rings maintain exactly one blocked port (the Ring Protection Link, RPL) to prevent loops. The RPL Owner switch is responsible for maintaining the block. If the RPL Owner loses its configuration, reboots with a blank running-config, or experiences a software fault, the RPL is unblocked while the ring remains physically intact — creating a loop. G.8032 protection switching normally operates in <50ms, but an RPL Owner failure is a management-plane event, not a link failure event, and the normal G.8032 protection mechanism does not address it.",
    indicators: "R-APS (Ring Automatic Protection Switching) PDUs from two different RPL Owners. Ring protocol state machine enters PENDING or IDLE unexpectedly. Traffic patterns on the RPL segment suddenly appear when they should be blocked.",
    agentWindow: "An ERPS RPL failure is a slow-developing event — initial symptoms may be subtle (intermittent traffic on what should be a blocked segment). The agent has seconds to minutes before full loop formation. Human-in-the-loop tier is appropriate if the agent can confirm the RPL Owner identity but the remediation involves taking a production segment out of service.",
    tier: "HUMAN-IN-THE-LOOP",
    tierColor: "text-amber-400",
  },
  {
    type: "HSR / PRP Duplicate Discard Failure (IEC 62439-3)",
    protocols: "IEC 62439-3 HSR (High-availability Seamless Redundancy) · IEC 62439-3 PRP (Parallel Redundancy Protocol) · IEC 61850 substation automation",
    mechanism: "In HSR rings, every frame is transmitted in both directions simultaneously and the destination discards the duplicate. The Duplicate Discard Unit (DDU) at the destination DANH (Doubly Attached Node implementing HSR) tracks frame sequence numbers and drops duplicates. If the DDU fails (software fault, memory exhaustion, sequence number wrap), both copies of every frame are forwarded — doubling all traffic on the ring indefinitely. In power substation automation networks running GOOSE and SV over HSR, this doubles protective relay traffic and can trigger false protection operations.",
    indicators: "Duplicate packet counter on DANH nodes increments to zero (DDU not discarding). Traffic rate doubles without corresponding application traffic increase. IEC 61850 GOOSE subscriber receives duplicate GOOSE messages. Sequence numbers in received HSR frames stop incrementing (DDU table full).",
    agentWindow: "HSR DDU failure in a power substation automation network is critical-infrastructure-level — false GOOSE messages can trigger circuit breaker operations. This is an escalation-required event: the agent documents and alerts but cannot autonomously take action on a live protection ring without the grid operator's explicit authorization.",
    tier: "ESCALATION REQUIRED",
    tierColor: "text-red-400",
  },
  {
    type: "Congestion Collapse from Asymmetric Load",
    protocols: "IEEE 802.17 RPR (Resilient Packet Ring) · Metro Ethernet rings · WAN ring topologies",
    mechanism: "In ring topologies without per-flow load balancing, all traffic to destinations in one direction of the ring traverses the same ring segment. A single large flow (backup, video, bulk transfer) can consume the entire bandwidth of one ring segment while the opposite direction segment sits idle. Downstream nodes on the congested segment experience severe packet loss and increased latency even though aggregate ring capacity is available.",
    indicators: "One-directional ring segment consistently at or near 100% utilization. Opposite segment below 20% utilization. Packet loss and retransmission on nodes behind the congested segment. Fair queuing alerts from RPR MAC layer.",
    agentWindow: "Congestion collapse is a performance degradation event rather than a failure event — there is no risk of data corruption from waiting for human input. Supervised autonomous tier: the agent proposes traffic rerouting or rate limiting, executes after a short delay (allowing human cancellation), documents the action.",
    tier: "SUPERVISED AUTONOMOUS",
    tierColor: "text-sky-400",
  },
  {
    type: "Token Loss / Token Duplication (Legacy IEEE 802.5)",
    protocols: "IEEE 802.5 Token Ring · FDDI (ANSI X3T9.5) — legacy, but present in OT/ICS environments",
    mechanism: "Token Ring relies on a single token to control access. The Active Monitor (AM) detects lost tokens (no valid frame or token for 2.6ms) and issues a new token. If the AM fails, stations enter Claim Token contention — multiple stations simultaneously transmit Claim Token frames, causing collisions in the classic sense. In FDDI, a similar process (Claim Frame process) can result in multiple stations holding the token simultaneously if the ring latency exceeds the timer threshold.",
    indicators: "Claim Token frames observed in ring capture. Multiple stations report 'Active Monitor Present' status. Ring error monitor reports token errors. All stations in 'Claiming' or 'Transmitting' state simultaneously.",
    agentWindow: "Legacy Token Ring in OT environments (nuclear I&C, substation protection relays from the 1990s) may not tolerate ring interruption. The agent documents the token error events but escalation is required before any ring reset action — the responsible engineer must assess whether the ring can tolerate the brief interruption that a controlled Active Monitor replacement requires.",
    tier: "ESCALATION REQUIRED",
    tierColor: "text-red-400",
  },
];

/* ─── Four-tier human decision authority model ───────────────────────────────── */
const DECISION_TIERS = [
  {
    tier: "Tier 1 — Autonomous",
    condition: "Broadcast storm, link-layer loop, or rate limit violation where delay will cause complete ring saturation within the agent's detection-to-action window. The agent acts immediately.",
    actions: ["Activate loop guard on the identified source port", "Enable storm control with traffic suppression", "Block the offending port with a err-disable action", "Issue a log entry with the suppression event and a counter of dropped packets"],
    humanRole: "No human approval required before action. Human is notified of the action taken via RTAR receipt pushed to SIEM/NOC. Human can review and override (reopen the port) after the fact — the RTAR records that override event too.",
    documentation: "RTAR is issued automatically at action time. Fields: event_type, storm_origin (with confidence score), action_taken, action_timestamp, traffic_rate_before, traffic_rate_after. The RTAR is the contemporaneous record — no IR report supplements needed.",
    authority: "Pre-authorized by network operations policy. No per-event human approval. RTAR is the accountability record that the action was within policy scope.",
  },
  {
    tier: "Tier 2 — Supervised Autonomous",
    condition: "The agent has identified the problem and a safe remediation, but the action affects production traffic for a defined period (e.g., rerouting traffic on a metro ring, resetting a STP instance). The risk of waiting for explicit human approval is manageable — ring is degraded but not collapsed.",
    actions: ["Propose the action in the RTAR with a T-second countdown (default: 30 seconds)", "Push the RTAR to the NOC dashboard with a 'Cancel/Approve' button highlighted", "Execute the action automatically when the countdown expires unless cancelled", "Record whether the action was executed-by-timeout or executed-by-approval or cancelled"],
    humanRole: "Human has T seconds to cancel or explicitly approve. Silence is interpreted as implicit approval — the agent acts. Active cancellation stops the action. The 30-second window is configurable per action type and network class (OT networks may use 5 minutes; enterprise LANs may use 15 seconds).",
    documentation: "RTAR records: proposed_action, countdown_window_seconds, human_response (APPROVED | CANCELLED | TIMEOUT_AUTO_EXECUTE), human_approver_credential (if explicit), action_outcome, traffic_impact_assessment.",
    authority: "Defined in the network operations Run Book as actions within the agent's supervised authority scope. RTAR proves the human had the opportunity to intervene and either approved or chose not to cancel.",
  },
  {
    tier: "Tier 3 — Human-in-the-Loop",
    condition: "The proposed action will take a production ring segment out of service, requires coordination with other network operators, or affects an OT/ICS ring where unplanned disruption has safety implications. The agent will not act until explicit human approval is received.",
    actions: ["Generate a detailed RTAR with full evidence package (L2TER snapshots, traffic analysis, proposed action, expected impact)", "Push to NOC/SOC with explicit APPROVAL REQUIRED — NO ACTION TAKEN YET status", "Wait for human approval (no countdown to auto-execute)", "If no response within escalation window, escalate to next tier without taking action"],
    humanRole: "Human must provide explicit approval before the agent acts. The approval is logged in the RTAR: approver identity, timestamp, and any conditions attached to the approval (e.g., 'approved for a maximum 30-second outage window'). The agent executes within the approved scope — any action outside that scope generates a new RTAR event requiring re-approval.",
    documentation: "RTAR records: full evidence package hash (L2TER refs), proposed_action_scope, human_approver_credential (required, not optional), approval_timestamp, approval_conditions[], action_taken, action_within_approved_scope (boolean), rollback_capability.",
    authority: "The authorizing human's credential (network engineer, OT operator, or facility RSO for nuclear rings) is on record in the RTAR. This is the accountability record: if the action causes an unintended outage, the RTAR proves the human approved and within what scope.",
  },
  {
    tier: "Tier 4 — Escalation Required",
    condition: "The proposed action exceeds the agent's authorization scope under the network's governing regulatory framework (NERC CIP for power grid rings, IEC 61850 protection for substation rings, 10 CFR 73.54 for nuclear I&C rings, TSA SD 02D for pipeline SCADA rings). No autonomous action is possible regardless of ring condition.",
    actions: ["Generate a full RTAR with documented evidence and analysis", "Identify the specific regulatory authority whose approval is required", "Escalate to the designated authorized person (grid operator, facility RSO, ICS-CERT contact)", "Enter monitoring mode — continue documenting ring condition without taking action", "If ring condition becomes immediately safety-critical, activate pre-authorized safe-state (ring isolation) and document the emergency authorization basis"],
    humanRole: "The designated authorized person under the applicable regulatory framework must be notified and must approve. The RTAR documents the escalation path: who was notified, when, and whether they responded within the regulatory timeframe. For nuclear facilities: the RSO. For NERC CIP: the Control Center Operator. For ICS-CERT: the ISSO.",
    documentation: "RTAR records: regulatory_authority_required, escalation_path (ordered list of contacts with timestamps), notification_timestamps[], response_received (boolean), authorized_person_credential, regulatory_basis_for_escalation, safe_state_action (if taken), emergency_authorization_record.",
    authority: "The regulatory authority's approval (or documented non-response within the required window) is on record. RTAR is the evidence package for any subsequent regulatory inquiry into why action was or was not taken on the ring during the incident.",
  },
];

/* ─── RTAR receipt fields ─────────────────────────────────────────────────────── */
const RTAR_FIELDS = [
  { field: "rtar_id",                    category: "Identifier",    note: "Unique per ring event — one RTAR per detected collision/storm event per ring instance" },
  { field: "ring_topology_id",           category: "Reference",     note: "Ring identifier: ERPS group ID, STP instance ID, HSR network identifier, or Token Ring address — ties the RTAR to a specific ring" },
  { field: "agent_node_id",              category: "Reference",     note: "Identity of the in-path agent node: hostname, management IP, platform, software version, authorization scope hash" },
  { field: "event_type",                 category: "Classification", note: "BROADCAST_STORM / UNICAST_FLOOD / STP_LOOP / ERPS_FAILURE / HSR_DUPLICATION_FAILURE / CONGESTION_COLLAPSE / TOKEN_FAILURE" },
  { field: "detection_timestamp",        category: "Reference",     note: "NTP-aligned UTC timestamp when the agent first detected the event — sub-second precision required (ring events develop in <100ms)" },
  { field: "storm_origin",               category: "Evidence",      note: "The node/port where the event originated: MAC address, switch port, ring segment. Includes agent_confidence_score (0.0–1.0) — the agent's certainty about the origin identification" },
  { field: "affected_segments[]",        category: "Evidence",      note: "Which ring segments are affected: node identifiers, VLAN/STP instance, ring direction (clockwise/counter), bandwidth utilization at detection" },
  { field: "traffic_metrics",            category: "Evidence",      note: "packets_per_sec_at_detection, broadcast_ratio, error_rate, cpu_utilization_at_detection — the quantitative evidence of the storm" },
  { field: "decision_tier",             category: "Governance",    note: "AUTONOMOUS / SUPERVISED_AUTONOMOUS / HUMAN_LOOP / ESCALATION_REQUIRED — the agent's authority tier for this event type on this ring" },
  { field: "proposed_action",           category: "Governance",    note: "The action the agent proposes to take: action_type, affected_ports[], expected_impact_duration_seconds, reversibility (REVERSIBLE | IRREVERSIBLE | REQUIRES_MANUAL_RESTORE)" },
  { field: "countdown_window_seconds",  category: "Governance",    note: "For Tier 2: the supervised window before auto-execution. For Tier 3: null (explicit approval required). For Tier 1: 0 (immediate). For Tier 4: null (no action)." },
  { field: "human_response",            category: "Governance",    note: "APPROVED | CANCELLED | TIMEOUT_AUTO_EXECUTE | AWAITING | ESCALATED — the human response to the proposed action" },
  { field: "human_approver_credential", category: "Authorization", note: "Identity of the approving human: network engineer ID, OT operator credential, RSO NRC Worker ID, or Control Center Operator ID — required for Tier 3/4, optional for Tier 2" },
  { field: "action_taken",             category: "Evidence",      note: "The action actually executed: may differ from proposed_action if human modified the scope. Includes action_timestamp and outcome (SUCCESS | PARTIAL | FAILED | ROLLED_BACK)" },
  { field: "rollback_record",          category: "Evidence",      note: "If action was rolled back: rollback_timestamp, rollback_reason, rollback_approver_credential, post-rollback ring state" },
  { field: "l2ter_refs[]",             category: "Reference",     note: "References to L2TER receipts collected from ring nodes during the event — the L2 evidence package the RTAR is built on" },
  { field: "aigr_refs[]",              category: "Reference",     note: "References to AIGR receipts for AI-assisted detection inference — governs the AI model that identified the event type and storm origin" },
  { field: "regulatory_scope_flags[]", category: "Compliance",    note: "NERC_CIP_CIP-007 / IEC_61850 / NRC_10_CFR_73_54 / TSA_SD_02D / ICS_CERT_ADVISORY — regulatory frameworks governing this ring segment" },
  { field: "rtar_signature",           category: "Integrity",     note: "Signed by agent_node_id — the agent's identity and authorization scope are on record in the chain at event time" },
];

/* ─── Decision loop timing analysis ──────────────────────────────────────────── */
const TIMING = [
  { phase: "Detection",         t: "T+0ms",     note: "Agent detects anomalous traffic pattern. First packet counters spike. Decision tree evaluates event_type." },
  { phase: "Classification",    t: "T+50ms",    note: "AI classifier identifies event_type and storm_origin with confidence score. L2 evidence collection begins (MAC table, ARP, STP state)." },
  { phase: "Tier assignment",   t: "T+100ms",   note: "Agent determines decision_tier based on event_type, ring classification, and regulatory scope. RTAR draft created." },
  { phase: "T1 Action",         t: "T+100ms",   note: "If Tier 1: action executes immediately. RTAR is finalized and pushed to NOC. Ring storm suppression begins." },
  { phase: "T2 Countdown",      t: "T+100ms–30s", note: "If Tier 2: NOC dashboard notification with countdown. Human can cancel within window. Auto-executes at T+30s unless cancelled." },
  { phase: "T3 Await approval", t: "T+100ms → ∞", note: "If Tier 3: RTAR pushed to NOC with APPROVAL REQUIRED status. Agent monitors ring condition. No action until explicit approval." },
  { phase: "T4 Escalation",     t: "T+100ms → regulatory window", note: "If Tier 4: regulatory authority notification. Agent enters monitoring mode. Documents ring condition every 30s. Emergency safe-state if safety-critical threshold reached." },
  { phase: "L2TER seal",        t: "T+0–300s",  note: "L2 evidence collection completes. MAC table (most volatile — T+0 to T+300s before aging), ARP cache, STP state, SPAN config all captured and sealed." },
  { phase: "VeriGate anchor",   t: "T+action",  note: "RTAR chain_root submitted as VeriGate frame anchor at the moment the action decision is finalized (executed, approved, or escalated). The anchor is the external verification point." },
];

function CollisionCard({ c, open, toggle }: { c: typeof COLLISION_TYPES[0]; open: boolean; toggle: () => void }) {
  return (
    <div className="border border-border/60 rounded overflow-hidden">
      <button onClick={toggle} className="w-full text-left px-4 py-3 flex items-start justify-between gap-4 hover:bg-primary/5 transition-colors">
        <div className="flex-1">
          <div className="flex items-center gap-3 mb-0.5">
            <div className="text-[11px] font-mono font-bold text-foreground">{c.type}</div>
            <span className={`text-[7px] font-mono uppercase tracking-widest font-bold border px-1.5 py-0.5 rounded ${
              c.tier === 'AUTONOMOUS' ? 'border-emerald-500/40 text-emerald-400' :
              c.tier === 'SUPERVISED AUTONOMOUS' ? 'border-sky-500/40 text-sky-400' :
              c.tier === 'HUMAN-IN-THE-LOOP' ? 'border-amber-500/40 text-amber-400' :
              'border-red-500/40 text-red-400'
            }`}>{c.tier}</span>
          </div>
          <div className="text-[8px] font-mono text-muted-foreground/60">{c.protocols}</div>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0 mt-1" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0 mt-1" />}
      </button>
      {open && (
        <div className="px-4 pb-4 pt-1 border-t border-border/40 space-y-3">
          <div>
            <div className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground mb-1">Mechanism</div>
            <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{c.mechanism}</p>
          </div>
          <div>
            <div className="text-[7px] font-mono uppercase tracking-widest text-sky-400/80 mb-1">Indicators the agent observes</div>
            <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{c.indicators}</p>
          </div>
          <div className={`border-l-2 pl-3 ${
            c.tier === 'AUTONOMOUS' ? 'border-emerald-500/40' :
            c.tier === 'SUPERVISED AUTONOMOUS' ? 'border-sky-500/40' :
            c.tier === 'HUMAN-IN-THE-LOOP' ? 'border-amber-500/40' :
            'border-red-500/40'
          }`}>
            <div className={`text-[7px] font-mono uppercase tracking-widest mb-1 ${c.tierColor}`}>Agent decision window → {c.tier}</div>
            <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{c.agentWindow}</p>
          </div>
        </div>
      )}
    </div>
  );
}

function TierCard({ t, open, toggle }: { t: typeof DECISION_TIERS[0]; open: boolean; toggle: () => void }) {
  const colors: Record<string, string> = {
    "Tier 1 — Autonomous": "border-emerald-500/40 text-emerald-400",
    "Tier 2 — Supervised Autonomous": "border-sky-500/40 text-sky-400",
    "Tier 3 — Human-in-the-Loop": "border-amber-500/40 text-amber-400",
    "Tier 4 — Escalation Required": "border-red-500/40 text-red-400",
  };
  const cls = colors[t.tier] ?? "border-border/40 text-muted-foreground";
  return (
    <div className={`border rounded overflow-hidden ${cls.split(' ')[0]}`}>
      <button onClick={toggle} className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-primary/5 transition-colors">
        <div className={`text-[11px] font-mono font-bold ${cls.split(' ')[1]}`}>{t.tier}</div>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
      </button>
      {open && (
        <div className="px-4 pb-4 pt-1 border-t border-border/40 space-y-3">
          <div>
            <div className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground mb-1">Trigger condition</div>
            <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{t.condition}</p>
          </div>
          <div>
            <div className="text-[7px] font-mono uppercase tracking-widest text-sky-400/80 mb-1">Agent actions</div>
            <ul className="space-y-0.5">
              {t.actions.map((a, i) => (
                <li key={i} className="flex items-start gap-2 text-[9px] font-mono text-muted-foreground">
                  <span className="text-primary mt-0.5 shrink-0">→</span>{a}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div className="text-[7px] font-mono uppercase tracking-widest text-amber-400/80 mb-1">Human role</div>
            <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{t.humanRole}</p>
          </div>
          <div className="border-l-2 border-primary/40 pl-3">
            <div className="text-[7px] font-mono uppercase tracking-widest text-primary mb-1">Documentation</div>
            <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{t.documentation}</p>
          </div>
          <div>
            <div className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground mb-1">Authority basis</div>
            <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{t.authority}</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function RingTopologyAgentReceipt() {
  const [openCollision, setOpenCollision] = useState<number | null>(0);
  const [openTier, setOpenTier] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            Ring Topology Agent Receipt · Guardian Posse × VeriGate
          </span>
          <div className="flex items-center gap-4">
            <Link href="/layer2-topology-forensics" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">L2TER →</Link>
            <Link href="/ai-inference-governance"   className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">AIGR →</Link>
            <Link href="/infrastructure-ai-governance" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">IAGR →</Link>
            <Link href="/verigate"                  className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">VeriGate →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: NOC / SOC / OT Network Engineers / Grid Operators / ICS-CERT / NRC / NERC CIP / IEC 61850 Protection Engineers · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Ring Topology Agent Receipt</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            The Intelligent Agent Sees the Collision. RTAR Governs Whether It Acts Autonomously or Waits for You — and Seals the Evidence Either Way, Before the Ring Forgets What Happened
          </p>
          <div className="flex flex-wrap gap-4 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-RTAR-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">GP-#319 RTAR · PCM-CCVI — PREPARING FOR FILING</span>
            <span className="text-sky-400 font-bold">BRIDGES: L2TER (GP-#318) · AIGR (GP-#310) · IAGR (GP-#315) · FAM-IR (GP-#230–233)</span>
          </div>
          <div className="mt-4 border border-primary/30 bg-primary/5 rounded p-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-2">The problem this invention solves</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              An intelligent agent in-path on a ring topology experiencing packet collisions must solve three problems simultaneously: <span className="text-foreground font-bold">(1) identify</span> the collision type and source before the ring saturates the agent's own control-plane; <span className="text-foreground font-bold">(2) decide</span> whether to act autonomously, request supervised approval, wait for explicit human authorization, or escalate to a regulatory authority — depending on the ring's regulatory classification and the action's risk profile; and <span className="text-foreground font-bold">(3) document</span> everything in a tamper-evident receipt that survives the ring recovery and serves as the authoritative record for post-incident review, regulatory disclosure, and potential litigation. RTAR is the receipt structure and human decision loop protocol that governs all three.
            </p>
          </div>
        </div>

        {/* Collision taxonomy */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <AlertTriangle className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">§1 — Six Ring Collision and Storm Types — Mechanism, Indicators, and Decision Tier</div>
          </div>
          <p className="text-[10px] font-mono text-muted-foreground mb-4 leading-relaxed">Each collision type has a different development timeline and a different appropriate human decision tier. A broadcast storm requires autonomous action in under 100ms. An HSR duplication failure in a power protection ring requires regulatory escalation. The agent's classifier determines the event type; RTAR's tier assignment determines whether and how a human is involved.</p>
          <div className="space-y-1.5">
            {COLLISION_TYPES.map((c, i) => (
              <CollisionCard key={c.type} c={c} open={openCollision === i} toggle={() => setOpenCollision(openCollision === i ? null : i)} />
            ))}
          </div>
        </div>

        {/* Four-tier human decision authority model */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Users className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">§2 — Four-Tier Human Decision Authority Model</div>
          </div>
          <p className="text-[10px] font-mono text-muted-foreground mb-4 leading-relaxed">The tier is assigned based on two dimensions: (1) the event's development timeline relative to the human response window, and (2) the ring's regulatory classification. An enterprise LAN ring running a broadcast storm is Tier 1 regardless of the timeline. An IEC 61850 protection ring in a nuclear substation is Tier 4 regardless of the event urgency. Both dimensions must be satisfied for tier assignment.</p>
          <div className="space-y-1.5">
            {DECISION_TIERS.map((t, i) => (
              <TierCard key={t.tier} t={t} open={openTier === i} toggle={() => setOpenTier(openTier === i ? null : i)} />
            ))}
          </div>
        </div>

        {/* RTAR receipt structure */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">§3 — RTAR Receipt Structure (GP-#319 · PCM-CCVI)</div>
          <IPNotice context="RTAR receipt field architecture and human decision loop protocol" />
          <p className="text-[10px] font-mono text-muted-foreground mb-4 leading-relaxed">The RTAR is issued per ring event. The same RTAR receipt covers the detection, the human decision loop, the action taken, and any rollback — all fields are written as the event progresses rather than reconstructed after the fact. The receipt is finalized (signed) when the event is resolved: storm suppressed, human approved, escalation acknowledged, or safe-state achieved.</p>
          <div className="border border-border/60 rounded overflow-hidden">
            <div className="grid grid-cols-12 text-[8px] font-mono uppercase tracking-widest text-muted-foreground px-4 py-2 border-b border-border/40 bg-muted/5">
              <span className="col-span-4">Field</span><span className="col-span-2">Category</span><span className="col-span-6">Capability</span>
            </div>
            {RTAR_FIELDS.map((f, i) => (
              <div key={f.field} className={`grid grid-cols-12 px-4 py-2.5 text-[9px] font-mono items-start gap-2 ${i % 2 === 0 ? "" : "bg-muted/5"}`}>
                <span className="col-span-4 text-primary font-bold break-all">{f.field}</span>
                <span className="col-span-2 text-muted-foreground/70">{f.category}</span>
                <span className="col-span-6 text-muted-foreground leading-relaxed">{f.note}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Decision loop timing */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Clock className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">§4 — Decision Loop Timing — From First Packet Anomaly to Sealed Receipt</div>
          </div>
          <div className="space-y-1">
            {TIMING.map((t, i) => (
              <div key={t.phase} className="flex items-start gap-3">
                <div className="flex flex-col items-center w-24 shrink-0">
                  <div className="text-[8px] font-mono text-primary font-bold whitespace-nowrap">{t.t}</div>
                  {i < TIMING.length - 1 && <div className="w-px h-3 bg-border/30 my-0.5" />}
                </div>
                <div className="border border-border/40 rounded p-2.5 flex-1 mb-0.5">
                  <div className="text-[9px] font-mono font-bold text-foreground mb-0.5">{t.phase}</div>
                  <p className="text-[8px] font-mono text-muted-foreground leading-relaxed">{t.note}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Chain of custody */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Shield className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">§5 — Cross-Platform Chain — RTAR to Regulatory Disclosure</div>
          </div>
          <div className="space-y-1.5">
            {[
              { layer: "L2TER (GP-#318) — Layer 2 evidence collection", role: "MAC table, ARP cache, STP state, ERPS/HSR ring state, SPAN sessions — all collected and sealed within the event's first 300 seconds. The RTAR references L2TER receipts as the ground-truth evidence package the agent's decision was based on.", highlight: false },
              { layer: "AIGR (GP-#310) — AI detection governance", role: "The classifier that identified the event type and storm origin is an AI inference event — it needs an AIGR receipt. Who authorized this AI to classify ring topology events as BROADCAST_STORM vs ERPS_FAILURE? What is its authorized topology scope? AIGR answers those questions for the classifier.", highlight: false },
              { layer: "RTAR (GP-#319 · PCM-CCVI) — human decision loop receipt", role: "The RTAR is the synthesis layer: it binds the L2TER evidence, the AIGR classification receipt, the decision tier assignment, the human decision (or timeout, or escalation), the action taken, and the post-action ring state into one tamper-evident receipt. It is the complete record of detect → decide → act.", highlight: true },
              { layer: "IAGR (GP-#315) — for OT/ICS ring segments", role: "Industrial rings (NERC CIP, IEC 61850, PROFINET, HSR) fall under IAGR's multi-regulatory framework. The RTAR's regulatory_scope_flags[] reference the applicable IAGR frameworks. An RTAR on a nuclear substation HSR ring references both RTAR (for the agent receipt) and IAGR (for the infrastructure AI governance layer).", highlight: false },
              { layer: "FAM-IR (GP-#230–233) — incident response chain", role: "The RTAR is submitted as an EVD-CR (Evidence Chain Receipt) artifact in the FAM-IR incident response chain. The ring collision event becomes a documented incident with a sealed evidence package — the IR report references the RTAR receipt hash, not a narrative description of what the agent did.", highlight: false },
              { layer: "Regulatory disclosure", role: "CISA CIRCIA, NERC CIP-008 (cybersecurity incident reporting), ICS-CERT coordination, and NRC 10 CFR 73.77 (security event notifications) all require documented evidence of what happened and what was done. The RTAR chain provides the complete record: what the agent detected, what tier it assigned, who approved the action (or why no action was taken), and what the outcome was.", highlight: false },
            ].map((c, i, arr) => (
              <div key={c.layer} className={`flex items-start gap-3 border rounded p-3 ${c.highlight ? 'border-primary/40 bg-primary/5' : 'border-border/40'}`}>
                <div className="flex flex-col items-center w-6 shrink-0 mt-1">
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-mono font-bold ${c.highlight ? 'bg-primary/20 text-primary' : 'bg-muted/30 text-muted-foreground'}`}>{i + 1}</div>
                  {i < arr.length - 1 && <div className="w-px h-3 bg-border/40 my-0.5" />}
                </div>
                <div>
                  <div className={`text-[10px] font-mono font-bold mb-1 ${c.highlight ? 'text-primary' : 'text-foreground'}`}>{c.layer}</div>
                  <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{c.role}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">The agent sees the collision. RTAR decides whether to fix it — or wait for you — and proves which one happened.</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            RTAR deploys as a software module on any in-path network device that has CLI access to the ring nodes (via SSH/Netconf/RESTCONF) and can submit VeriGate anchor requests. The tier assignment and regulatory scope are configured at deployment time per ring classification. The human decision loop integrates with existing NOC dashboards via webhook/API — no new UI required. Integration scope: ring monitoring agent + RTAR issuance module + NOC dashboard integration + VeriGate anchor submission.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request RTAR Integration Scope
            </a>
            <Link href="/layer2-topology-forensics"   className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">L2TER →</Link>
            <Link href="/ai-inference-governance"     className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">AIGR →</Link>
            <Link href="/infrastructure-ai-governance" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">IAGR →</Link>
            <Link href="/verigate"                     className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">VeriGate →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[9px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-RTAR-001 Rev A · 2026</div>
          <div>GP-#319 (RTAR): preparing stage — not yet filed. IEEE 802.1D/w/s, IEEE 802.17, ITU-T G.8032, IEC 62439-3 (HSR/PRP), IEC 61850, IEEE 802.5 cited as the networking standards context within which ring topology events occur — RTAR does not claim any IP in these protocol specifications. The four-tier human decision authority model, RTAR receipt structure, and the protocol for AI-assisted event classification with regulatory-tier human escalation are the subjects of the GP-#319 patent claim. PCM-CCVI = PCM Roman numeral 206. L2TER (GP-#318) and AIGR (GP-#310) are separate Guardian Posse inventions referenced here as the foundation layers.</div>
        </div>
      </div>
    </div>
  );
}
