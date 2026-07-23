/**
 * /ai-governance-continuity
 * AI Governance Continuity Receipt (AGCR) — GP-#313 · PCM-CC
 *
 * Governance changes during an active mission.
 * A model's governance policy is updated, suspended, or revoked
 * at 14:32 while the IVAS headset is still displaying that model's
 * overlays at 14:33. No current chain propagates that change.
 *
 * AGCR is the governance continuity receipt — a CRTA chain of
 * governance state events that drives the VAGI indicator in real time.
 */
import { useState } from "react";
import { Link } from "wouter";
import {
  RefreshCw, ShieldCheck, AlertTriangle, Lock,
  ChevronDown, ChevronUp, Clock, Zap, Shield
} from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";

/* ─── The five governance change events ─────────────────────────────────────── */
const GOVERNANCE_EVENTS = [
  {
    event: "POLICY_UPDATE",
    color: "sky",
    trigger: "The governing authority publishes an updated governance policy for an AI model — new requirements, updated bias assessment findings, or revised operating envelope.",
    gap: "The updated policy exists in the governance document system. The AI model currently running inference in the field has no mechanism to receive the policy update during an active mission. The AIGR receipts issued after the policy update still reference the old policy hash — they are technically valid under the old policy, but not under the new one.",
    agcr: "An AGCR is issued with event: POLICY_UPDATE, carrying: prior_policy_hash, new_policy_hash, update_timestamp, update_authority_credential, and the effective_time (when the new policy takes effect). AIGR agents receive the AGCR and begin referencing the new policy hash in subsequent receipts. The transition point is on record.",
    legal: "Post-mission review can determine: at each inference event, which policy version was in effect? Inference events before the effective_time reference the old policy. Inference events after reference the new policy. The governance timeline is continuous and unambiguous.",
  },
  {
    event: "MODEL_SUSPENDED",
    color: "orange",
    trigger: "A specific AI model version is suspended — anomalous behavior detected in field deployment, a security finding, a bias assessment that revealed a critical issue post-deployment, or a legal hold.",
    gap: "Model suspension is a governance action taken at the certification authority level. The suspension is recorded in the governance document system. The AI model currently running on a deployed IVAS headset has no mechanism to receive a mid-mission suspension. It continues running and issuing AIGR receipts that claim NOMINAL governance status — because it has no knowledge of the suspension.",
    agcr: "An AGCR is issued with event: MODEL_SUSPENDED, carrying: model_id (weight hash), suspension_reason_code, suspension_authority_credential, suspension_timestamp, and recommended_operator_action (NOTIFY / ADVISORY / MANDATORY_HALT). AIGR agents that receive the AGCR immediately begin flagging inference receipts as GOVERNANCE_SUSPENDED for the affected model. The VAGI indicator changes to GOVERNANCE SUSPENDED.",
    legal: "The suspension issuance timestamp is on record. Inference events after that timestamp that do not carry GOVERNANCE_SUSPENDED indicate an AGCR propagation failure — a separate governance finding. Inference events that do carry GOVERNANCE_SUSPENDED prove the system received the suspension and continued operating with the operator visibly informed.",
  },
  {
    event: "POLICY_REVOKED",
    color: "red",
    trigger: "The governing authority revokes the governance policy that authorized a class of AI models — a policy-level governance failure, not just a model-level issue. All models authorized under the revoked policy are simultaneously without valid governance authorization.",
    gap: "Policy revocation is rare but exists — a policy found to be constitutionally invalid, an authorization that exceeded the authority's scope, or an emergency revocation triggered by an oversight finding. No current mechanism propagates a policy revocation to running AI systems in the field.",
    agcr: "An AGCR is issued with event: POLICY_REVOKED, carrying: revoked_policy_hash, affected_model_ids[] (all models authorized under this policy), revocation_authority_credential, revocation_timestamp, and legal_basis_reference. All affected AIGR agents receive the AGCR and immediately flag all subsequent receipts as POLICY_REVOKED. VAGI: GOVERNANCE SUSPENDED for all affected overlays.",
    legal: "The revocation timestamp is the governance boundary. Inference events before: governed under the since-revoked policy — their legal status depends on the revocation's retroactive effect, if any. Inference events after: POLICY_REVOKED flag on record. The AGCR makes this boundary unambiguous.",
  },
  {
    event: "EMERGENCY_AUTH_EXTENSION",
    color: "amber",
    trigger: "Mission extends beyond the AMAR time_window, or operational situation requires expansion of AI authorization scope. An officer in the AMAR escalation_path issues an Emergency Authorization Extension.",
    gap: "Currently, when a mission extends past its planned time window, AI systems continue operating with an expired authorization — the TIME_EXPIRED flag is generated, but no mechanism exists to quickly issue a new, mission-specific authorization in the field. The alternative — halting AI assistance until a full AMAR can be issued — may not be operationally feasible.",
    agcr: "An AGCR is issued with event: EMERGENCY_AUTH_EXTENSION, carrying: original_amar_hash, extending_officer_credential (must be in the AMAR escalation_path), extended_scope, extension_duration, extension_timestamp, and operational_justification_hash. AIGR agents receive the EAE AGCR and resume NOMINAL governance for the extended scope. The extension is time-bounded and cannot expand beyond the escalation_path authority level.",
    legal: "The EAE is a signed governance receipt by a named officer (credential hash) who had standing authority to issue it (verified against the AMAR escalation_path). The extended scope and duration are on record. Any inference event within the extended scope and duration carries NOMINAL governance status under the EAE.",
  },
  {
    event: "GOVERNANCE_RESTORATION",
    color: "emerald",
    trigger: "A previously suspended or revoked model or policy has its governance status restored — suspension lifted, revocation reversed, or new policy issued that covers the gap.",
    gap: "Governance restoration is currently documented in the same governance document system as the original suspension. AI systems in the field have no mechanism to receive the restoration during an active mission — they continue operating in GOVERNANCE_SUSPENDED state even after the suspension has been lifted.",
    agcr: "An AGCR is issued with event: GOVERNANCE_RESTORATION, carrying: prior_agcr_hash (the suspension or revocation AGCR being resolved), restoration_authority_credential, restoration_timestamp, and restoration_scope. AIGR agents receive the AGCR and resume NOMINAL governance status. The VAGI indicator returns to GOVERNED·NOMINAL. The suspension period is precisely bounded: from the suspension AGCR timestamp to the restoration AGCR timestamp.",
    legal: "The suspension window is on record with nanosecond precision. The review board can determine exactly how long the model was suspended, which inference events occurred during the suspension, and when governance was restored.",
  },
];

/* ─── AGCR construction ─────────────────────────────────────────────────────── */
const AGCR_CONSTRUCTION = [
  "Each AGCR is a signed receipt that forms a linked chain — every AGCR carries the hash of the prior AGCR for the same governance scope. This creates a CRTA chain of governance state changes: the current AGCR always points back to the prior state. The chain is the governance timeline.",
  "AGCR is issued by the governance authority (policy owner, certification authority, or authorized escalation-path officer) using their PKI credential. The AGCR contains: event type, affected scope (model_id or policy_hash), prior_agcr_hash, event_timestamp, authority_credential, and event-specific payload (new policy hash, suspension reason, extension scope). All fields are signed.",
  "AIGR agents subscribe to the AGCR broadcast channel for their authorized models and policies. When an AGCR is received, the agent verifies the signature and the authority credential against the AMAR escalation_path. If valid, the agent updates its local governance state and begins referencing the new AGCR hash in subsequent AIGR receipts.",
  "The AGCR propagation latency is a declared parameter — the time from AGCR issuance to receipt by all AIGR agents is bounded. During the propagation window, AIGR receipts may still carry the prior governance state. The propagation window is bound in the AGCR (max_propagation_ms). Any AIGR receipt issued more than max_propagation_ms after the AGCR issuance that still carries the prior state is a governance finding.",
  "The VAAC terminal receipt binds the AGCR chain head at mission completion — the full governance state timeline is included in the governance attestation package. The review board receives a complete chain: AMAR (mission start authorization) → AGCR chain (all governance events during the mission) → AIGR chain (per-inference events, each referencing the AGCR state at inference time) → OTR chain (all operator decisions) → VAAC package.",
  "For the VAGI indicator: the operator's headset display is driven by the AGCR chain state at the AIGR agent. When an AGCR is received, the VAGI updates within one display refresh cycle. The ROCR overlay for each AI element carries the governance state at the time the overlay was rendered — the rendered governance state is anchored, not just the current state.",
];

/* ─── Multi-model propagation ────────────────────────────────────────────────── */
const PROPAGATION_CASES = [
  {
    scenario: "Model 2 in a chain is suspended — model 1 and 3 continue",
    problem: "In a multi-model chain (EO detector → thermal cross-validator → acoustic correlator → threat synthesizer), if the thermal cross-validator (model 2) is suspended, models 1, 3, and 4 continue running. The threat synthesizer's input is now partially ungoverned — it received thermal cross-validation data from a suspended model. The synthesizer's governance status should reflect this.",
    agcr: "AIGR agents propagate the AGCR suspension downstream: when model 2's AIGR agent marks its receipts GOVERNANCE_SUSPENDED, model 3's AIGR agent detects that its upstream input (the model 2 AIGR receipt) carries GOVERNANCE_SUSPENDED. Model 3's AIGR receipt is then marked UPSTREAM_SUSPENDED — it is still operating, but its input provenance is from a suspended model. The synthesizer (model 4) is marked UPSTREAM_SUSPENDED through the chain. VAGI reflects the worst upstream governance state.",
  },
  {
    scenario: "Geographic bounds updated mid-mission — POLICY_UPDATE with new geographic fence",
    problem: "The original AMAR geographic bounds covered a 20km radius. Mid-mission, intelligence indicates the target has moved outside the bounds. A scope expansion is needed. The AMAR escalation_path officer issues an Emergency Authorization Extension with expanded bounds. The EAE must reach all AIGR agents before the next inference cycle.",
    agcr: "EAE AGCR is issued and broadcast. AIGR agents verify and update. Inference events after the EAE AGCR timestamp (within max_propagation_ms) carry NOMINAL governance for the expanded bounds. The expanded bounds are in the EAE AGCR — the review board can see exactly when the expansion was authorized and which inference events operated under the expanded authority.",
  },
  {
    scenario: "Coalition partner's model governance changes — impact on US AIGR chain",
    problem: "A partner nation's AI system is operating alongside US AI systems in a shared battlespace. The partner nation suspends one of its models. The partner nation's suspension AGCR is in their governance chain — it is not automatically visible in the US AIGR chain.",
    agcr: "When the US AMAR lists coalition_parties[], the AIGR agent monitors AGCRs from partner nation governance channels for models in the joint operation scope. A partner nation MODEL_SUSPENDED AGCR is received and propagated: US AIGR receipts that used the partner nation model's output as input are marked COALITION_UPSTREAM_SUSPENDED. The US governance chain reflects the partner nation's governance event.",
  },
];

/* ─── Forensic reconstruction ───────────────────────────────────────────────── */
const FORENSIC_QUESTIONS = [
  { q: "At what exact time did the model's governance status change?", a: "AGCR event_timestamp to nanosecond precision. The timestamp is signed by the issuing authority — it is not a log entry that can be edited." },
  { q: "Were any inference events made between the suspension issuance and the AIGR agent receiving it?", a: "AGCR max_propagation_ms bound. Inference events in the (suspension_timestamp, suspension_timestamp + max_propagation_ms) window are identified — they may have occurred before the AIGR agent received the AGCR. This is a declared uncertainty, not a gap." },
  { q: "Who issued the Emergency Authorization Extension, and did they have the authority to do so?", a: "EAE AGCR carries extending_officer_credential. The AMAR carries escalation_path[]. Any verifier can check whether the extending officer's credential is in the escalation_path at the authority_level required for the extension scope." },
  { q: "Did the VAGI indicator correctly show the suspension to the operator?", a: "ROCR overlay receipts carry the governance state at render time. The AIGR receipt for each overlay references the AGCR chain head at inference time. The VAGI state at each render frame is on record." },
  { q: "Was the governance restored before the decision was made?", a: "Compare: AGCR GOVERNANCE_RESTORATION timestamp vs. OTR decision timestamp. If GOVERNANCE_RESTORATION timestamp precedes the OTR timestamp, governance was restored before the decision. If not, the decision was made during or before restoration." },
];

function EventBadge({ event, color }: { event: string; color: string }) {
  const colorMap: Record<string, string> = {
    sky: "text-sky-400 border-sky-500/40",
    orange: "text-orange-400 border-orange-500/40",
    red: "text-red-400 border-red-500/40",
    amber: "text-amber-400 border-amber-500/40",
    emerald: "text-emerald-400 border-emerald-500/40",
  };
  return <span className={`text-[8px] font-mono uppercase tracking-widest border rounded px-1.5 py-0.5 shrink-0 ${colorMap[color] ?? ""}`}>{event}</span>;
}

export default function AiGovernanceContinuity() {
  const [openEvent, setOpenEvent] = useState<number | null>(0);
  const [openProp, setOpenProp] = useState<number | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            AI GOVERNANCE CONTINUITY · GUARDIAN POSSE × ATOMBEAM
          </span>
          <div className="flex items-center gap-4">
            <Link href="/ai-mission-auth"            className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">AMAR →</Link>
            <Link href="/ai-inference-governance"    className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">AIGR →</Link>
            <Link href="/vr-ai-accountability"       className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">VAAC →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: USD(R&E) / JAIC / DoD General Counsel / NATO AI Governance · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">AI Governance Continuity Receipt</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            Governance Changes During Active Missions — Policy Updates, Model Suspensions, Revocations, and Emergency Extensions Have No Chain to Propagate Them to Running AI Systems in the Field
          </p>
          <div className="flex flex-wrap gap-4 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-AGCR-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">GP-#313 AGCR · PCM-CC — PREPARING FOR FILING</span>
            <span className="text-sky-400 font-bold">BUILDS ON: AMAR (GP-#312) · AIGR (GP-#310) · VAAC (GP-#311)</span>
          </div>
          <div className="mt-4 border border-primary/30 bg-primary/5 rounded p-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-2">The dynamic governance gap</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              Current AI governance frameworks treat governance as a deployment-time state. A model is certified, policy is issued, the model is deployed. What happens at 14:32 when the certification authority suspends a model currently running in an IVAS headset at 14:33? The suspension exists in the governance document system. The headset has no knowledge of it. The AIGR receipts issued after 14:32 carry NOMINAL governance status — incorrectly. <span className="text-foreground font-bold">The AI Governance Continuity Receipt (AGCR) is the real-time governance state propagation mechanism that makes dynamic governance possible.</span> It applies the CRTA chain model to governance state changes: each change event is a signed receipt, chained to the prior state, propagated to all running AIGR agents.
            </p>
          </div>
        </div>

        {/* The five governance change events */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — The Five Governance Change Events — What Can Change Mid-Mission</div>
          <div className="space-y-1.5">
            {GOVERNANCE_EVENTS.map((e, i) => (
              <div key={e.event} className="border border-border/60 rounded overflow-hidden">
                <button
                  onClick={() => setOpenEvent(openEvent === i ? null : i)}
                  className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-primary/5 transition-colors"
                >
                  <EventBadge event={e.event} color={e.color} />
                  <span className="text-[10px] font-mono text-muted-foreground flex-1 text-left truncate">{e.trigger.substring(0, 70)}…</span>
                  {openEvent === i ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                </button>
                {openEvent === i && (
                  <div className="px-4 pb-4 pt-1 border-t border-border/40 space-y-3">
                    <div className="border-l-2 border-sky-500/40 pl-3">
                      <div className="text-[7px] font-mono uppercase tracking-widest text-sky-400 mb-1">Trigger</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{e.trigger}</p>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1">Gap today</div>
                        <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{e.gap}</p>
                      </div>
                      <div>
                        <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1">AGCR answer</div>
                        <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{e.agcr}</p>
                      </div>
                      <div>
                        <div className="text-[7px] font-mono uppercase tracking-widest text-amber-400 mb-1">Legal record</div>
                        <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{e.legal}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* AGCR chain construction */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">§2 — AGCR Chain Construction (GP-#313 · PCM-CC)</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            AGCR applies the CRTA chain model to governance state — not to sensor data or AI inference, but to the governance events themselves. The result is a tamper-evident governance timeline that is verifiable and auditable.
          </p>
          <div className="space-y-2">
            {AGCR_CONSTRUCTION.map((s, i) => (
              <div key={i} className="flex items-start gap-3 border border-border/40 rounded p-3">
                <span className="text-[9px] font-mono font-bold text-primary/60 w-4 shrink-0 mt-0.5">{i + 1}.</span>
                <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{s}</p>
              </div>
            ))}
          </div>
        </div>

        {/* The propagation window */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Clock className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">§3 — The Propagation Window — Declared Uncertainty, Not a Gap</div>
            <span className="text-[7px] font-mono uppercase tracking-widest border border-amber-500/40 text-amber-400 px-1.5 py-0.5 rounded shrink-0">key design decision</span>
          </div>
          <div className="border border-amber-500/40 bg-amber-500/5 rounded p-5">
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed mb-4">
              Between the moment an AGCR is issued (governance changes at 14:32:00.000) and the moment all AIGR agents have received and processed it (14:32:00.350 for a 350ms propagation window), some inference events may be issued under the prior governance state. This is not a failure — it is a physical reality of distributed systems. The key design decision in AGCR is to make this window a declared, bounded, signed parameter rather than an undocumented gap.
            </p>
            <div className="grid grid-cols-3 gap-4">
              {[
                { label: "max_propagation_ms", value: "Declared in the AGCR. AIGR agents in a local network: ≤50ms. AIGR agents over SATCOM: ≤2000ms. The max bound is infrastructure-dependent and declared per deployment." },
                { label: "Inference events in the window", value: "AIGR receipts issued in (event_time, event_time + max_propagation_ms) are identified in post-mission review. These events occurred after the governance change but before the agent received it — they carry the prior state by physical constraint, not by governance failure." },
                { label: "Governance finding threshold", value: "An AIGR receipt carrying the prior governance state more than max_propagation_ms after the AGCR event_time is a genuine finding — the agent did not receive the AGCR in time, which is a propagation failure, not a latency window." },
              ].map(r => (
                <div key={r.label}>
                  <div className="text-[8px] font-mono uppercase tracking-widest text-amber-400 mb-1">{r.label}</div>
                  <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{r.value}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Multi-model propagation */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§4 — Multi-Model Governance Propagation</div>
          <div className="space-y-1.5">
            {PROPAGATION_CASES.map((c, i) => (
              <div key={c.scenario} className="border border-border/60 rounded overflow-hidden">
                <button
                  onClick={() => setOpenProp(openProp === i ? null : i)}
                  className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-primary/5 transition-colors"
                >
                  <div className="text-[11px] font-mono font-bold text-foreground">{c.scenario}</div>
                  {openProp === i ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                </button>
                {openProp === i && (
                  <div className="px-4 pb-4 pt-1 grid grid-cols-2 gap-4 border-t border-border/40">
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1.5">Problem</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{c.problem}</p>
                    </div>
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1.5">AGCR answer</div>
                      <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{c.agcr}</p>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Forensic reconstruction */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§5 — Forensic Governance Timeline Reconstruction</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-4 leading-relaxed">
            The AGCR chain, combined with the AIGR chain and VAAC package, enables complete forensic reconstruction of the governance timeline for any mission. Five questions review boards typically ask — each now has a tamper-evident answer:
          </p>
          <div className="space-y-2">
            {FORENSIC_QUESTIONS.map((fq, i) => (
              <div key={i} className="border border-border/60 rounded p-4">
                <div className="text-[10px] font-mono font-bold text-foreground mb-2">Q: {fq.q}</div>
                <div className="text-[9px] font-mono text-muted-foreground leading-relaxed"><span className="text-primary/60 font-bold">A: </span>{fq.a}</div>
              </div>
            ))}
          </div>
        </div>

        {/* The complete governance stack */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§6 — The Complete AI Governance Stack — Five Receipts, One Accountable Chain</div>
          <div className="border border-primary/20 bg-primary/5 rounded p-5">
            <div className="space-y-2">
              {[
                { abbr: "AMAR", gp: "GP-#312", desc: "Per-sortie authorization: who authorized what model for what target class within what geographic bounds until when" },
                { abbr: "AIGR", gp: "GP-#310", desc: "Per-inference governance: which model, which input, which output, which governance policy, what anomaly status — linked to media chain" },
                { abbr: "AGCR", gp: "GP-#313", desc: "Governance continuity: every governance change event during the mission, chained and propagated to all AIGR agents with bounded latency" },
                { abbr: "VAAC", gp: "GP-#311", desc: "VR extension: the governance chain reaches the headset — VAGI indicator, CLA cognitive load attestation, OTR decision binding" },
                { abbr: "VAAC terminal", gp: "GP-#311", desc: "Mission-end governance package: AMAR + AGCR chain + AIGR chain + OTR chain sealed as a single tamper-evident governance attestation package" },
              ].map((r, i, arr) => (
                <div key={r.abbr} className="flex items-start gap-3">
                  <div className="flex flex-col items-center w-8 shrink-0">
                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-[10px] font-mono font-bold text-primary">{i + 1}</div>
                    {i < arr.length - 1 && <div className="w-px h-4 bg-primary/20 my-0.5" />}
                  </div>
                  <div className="flex-1 border border-border/40 rounded p-3">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[10px] font-mono font-bold text-primary">{r.abbr}</span>
                      <span className="text-[8px] font-mono text-muted-foreground/60">{r.gp}</span>
                    </div>
                    <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{r.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">Governance that can't propagate mid-mission isn't governance. It's a pre-departure checklist.</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            AGCR requires a governance broadcast channel — the mechanism by which governance authorities can push AGCR receipts to deployed AIGR agents. For connected operations, this is a standard secure messaging channel. For low-connectivity or SATCOM-dependent missions, the propagation window is declared in the AGCR and the latency constraint is mission-planning data. AGCR does not require continuous connectivity — it requires that governance changes are propagated as quickly as the communications link allows, and that the propagation latency is declared and bounded.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Governance Continuity Integration Scope
            </a>
            <Link href="/ai-mission-auth"          className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">AMAR →</Link>
            <Link href="/ai-inference-governance"  className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">AIGR →</Link>
            <Link href="/vr-ai-accountability"     className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">VAAC →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[9px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-AGCR-001 Rev A · 2026</div>
          <div>GP-#313 (AGCR): preparing stage — not yet filed. "PCM-CC" = PCM Roman numeral 200 (C = 100, CC = 200) — first invention at the bicentennial PCM milestone. The propagation window design decision (declared bounded latency vs. hard synchronous requirement) is the key engineering tradeoff in AGCR — synchronous propagation requirement would block inference in low-connectivity environments; declared-and-bounded latency allows inference to continue with documented uncertainty.</div>
          <div>AGCR does not guarantee that governance changes propagate instantly — no distributed system can. It guarantees that the propagation latency is declared, bounded, and signed by the governance authority at issuance. The gap between instantaneous governance and declarative-bounded governance is the honest scope of this invention.</div>
        </div>
      </div>
    </div>
  );
}
