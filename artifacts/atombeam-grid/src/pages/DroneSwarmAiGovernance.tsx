/**
 * /drone-swarm-ai-governance
 * Drone Swarm AI Governance Receipt (DSAGR) — GP-#314 · PCM-CCI
 *
 * The Drone Swarm Chain (/drone-swarm) seals PCM-compressed telemetry
 * and N-of-M consensus data. The BVLOS Chain (/bvlos-chain) seals
 * DAA events and C2 link quality. Neither governs the AI models
 * that coordinate the swarm, assign targets, and make deconfliction
 * decisions. DSAGR closes that gap.
 */
import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, Radio, Shield, Layers, AlertTriangle } from "lucide-react";
import { IPNotice } from "@/components/IPNotice";
import { AIGovAmbient } from "@/components/AIGovAmbient";

/* ─── The three swarm-scale governance gaps ─────────────────────────────────── */
const SWARM_GAPS = [
  {
    gap: "Per-platform authorization inside a per-swarm AMAR",
    detail: "A single-platform AMAR covers one aircraft, one AI model stack, one inference chain. A swarm AMAR covers 80 drones — but each drone makes independent AI inference decisions. If drone #47's EO detection model is suspended via AGCR at 14:32, drones 1–46 and 48–80 should continue under NOMINAL governance. Drone #47's subsequent receipts should carry GOVERNANCE_SUSPENDED. With a per-swarm AMAR alone, there is no mechanism to apply a platform-specific model suspension selectively within the swarm while the mission continues.",
    dsagr: "DSAGR extends AMAR to the per-platform level within a swarm. The DSAGR carries per_platform_aigr_refs[] — each drone's AIGR chain head, linked into the swarm receipt. When an AGCR MODEL_SUSPENDED event reaches the swarm, the DSAGR records which platforms updated their governance state and when. The swarm's overall governance status is the worst governance state across all active platforms. VAGI on IVAS-equipped drones reflects their individual governance state, not the swarm aggregate.",
  },
  {
    gap: "The swarm coordinator AI — the model that decides for the whole swarm",
    detail: "A 80-drone swarm uses AI for swarm-level decisions: which platform engages which target, how to maintain formation under jamming, when to recall a platform, how to redistribute target assignments after a platform failure. This swarm coordinator AI is a separate model from the per-drone sensor models. Its governance failures are not platform-failures — they are swarm-failures. A swarm coordinator model that misassigns targets or fails to deconflict two converging drones affects every platform simultaneously. Its AIGR chain is therefore the most critical governance chain in the swarm — but it is also the chain most likely to be overlooked when the governance framework focuses on per-platform models.",
    dsagr: "DSAGR carries coordinator_model_id: the weight hash, AIGR chain reference, and AMAR authorization entry for the swarm coordinator AI specifically. The AMAR for swarm missions must explicitly authorize the coordinator model — it is not covered by per-drone model authorizations. AGCR MODEL_SUSPENDED for the coordinator model is a swarm-halt event: when the coordinator model is suspended, the entire swarm must revert to pre-programmed deconfliction rules until a GOVERNANCE_RESTORATION AGCR is received.",
  },
  {
    gap: "AGCR propagation to 80+ nodes over a mesh network",
    detail: "When a MODEL_SUSPENDED AGCR is issued, it must reach all 80 drones within max_propagation_ms. A single-platform mission uses SATCOM to one aircraft — the propagation window is bounded by that link's latency. A dispersed 80-drone swarm operating in a degraded communications environment (ECM, terrain masking, SATCOM congestion) has a propagation challenge that is qualitatively different. A drone that has not received the AGCR at T+350ms is not in the same governance state as a drone that received it at T+50ms. In bandwidth-constrained environments, sequential SATCOM delivery to 80 nodes may take seconds, not milliseconds. During that window, drones are operating in different governance states simultaneously.",
    dsagr: "DSAGR carries swarm_propagation_topology: the propagation path the AGCR took through the swarm (direct SATCOM to each drone, or SATCOM to the swarm head drone → mesh relay to others). The max_propagation_ms in the AGCR is set per deployment context — a tight formation with direct SATCOM to all 80 drones has a different bound than a dispersed swarm using mesh relay. PROPAGATION_IN_PROGRESS is a declared per-platform state during the window. The DSAGR records the per-platform AGCR receipt timestamp — the governance timeline for each drone is reconstructable individually.",
  },
];

/* ─── DSAGR receipt fields ─────────────────────────────────────────────────── */
const DSAGR_FIELDS = [
  { field: "dsagr_id",                type: "UUID",         note: "Unique per swarm mission instance" },
  { field: "amar_hash",               type: "hash",         note: "Reference to the mission AMAR that authorized this swarm" },
  { field: "swarm_id",                type: "string",       note: "Persistent swarm identifier — links to the Drone Swarm Chain (PCM-compressed telemetry)" },
  { field: "platform_count",          type: "uint16",       note: "Number of platforms authorized under this swarm AMAR at mission start" },
  { field: "coordinator_model_id",    type: "hash+AIGR",    note: "Weight hash of the swarm coordinator AI + reference to its AIGR chain head" },
  { field: "per_platform_aigr_refs[]",type: "array",        note: "Each active platform's AIGR chain head at DSAGR issuance — links swarm receipt to per-drone governance chains" },
  { field: "deconfliction_events[]",  type: "array",        note: "Each AI-coordinated deconfliction event: platform pair, action taken, coordinator confidence, timestamp" },
  { field: "platform_dropout_record[]", type: "array",      note: "Platforms that left the swarm (failure, comms loss, scope deviation): departure timestamp + governance state at departure" },
  { field: "swarm_propagation_topology", type: "enum",      note: "DIRECT_SATCOM / MESH_RELAY / HYBRID — the AGCR propagation path used for this swarm deployment" },
  { field: "worst_platform_state",    type: "enum",         note: "NOMINAL / GOVERNANCE_WARNING / GOVERNANCE_SUSPENDED — the worst governance state across all active platforms at DSAGR issuance" },
  { field: "coordinator_state",       type: "enum",         note: "Coordinator model governance state specifically — NOMINAL / GOVERNANCE_SUSPENDED; if SUSPENDED, swarm_halt is declared" },
  { field: "dsagr_signature",         type: "P-256/Ed25519", note: "Signed by the same credential as the AMAR (or a delegated swarm controller credential in the AMAR escalation_path)" },
];

/* ─── AMAR swarm extensions ─────────────────────────────────────────────────── */
const AMAR_EXTENSIONS = [
  { field: "authorized_platform_count",    note: "Maximum platforms authorized for this swarm mission. A swarm that exceeds this count after mission start (e.g., additional platforms launched mid-mission) generates an AMAR_COUNT_EXCEEDED flag." },
  { field: "per_platform_confidence_floor", note: "May differ from a single-platform floor. A swarm of 80 EO sensors produces more total detections than one sensor — the per-platform floor can be set lower when N-of-M consensus (from the Drone Swarm Chain) provides the aggregate confidence guarantee." },
  { field: "coordinator_model_id",          note: "The swarm coordinator AI must be explicitly listed in the AMAR authorized_models[] — it is not covered by per-drone model authorizations. The coordinator's authorization scope (target assignment, deconfliction, formation management) is declared separately from per-drone sensor model scopes." },
  { field: "swarm_deconfliction_policy",    note: "The authorized deconfliction rules: AVOID / LOITER / RTB priority ordering when the coordinator model is unavailable. This is the fallback behavior that activates if coordinator_state = GOVERNANCE_SUSPENDED." },
  { field: "individual_scope_enforcement",  note: "Boolean: whether OUT_OF_SCOPE is enforced per-drone (default: true) or per-swarm (false). Per-drone enforcement means a single drone's out-of-scope inference flags only that drone. Per-swarm enforcement flags the entire swarm when any drone produces an out-of-scope inference." },
  { field: "mesh_relay_authorized",         note: "Boolean: whether AGCR propagation via drone-to-drone mesh relay is authorized for this mission. Mesh relay is faster in poor-SATCOM environments but introduces a multi-hop propagation path that must be declared." },
];

/* ─── Swarm-to-ISR chain connection ─────────────────────────────────────────── */
const CHAIN_LAYERS = [
  { layer: "Drone Swarm Chain (/drone-swarm)", role: "Seals PCM-compressed telemetry from each platform. N-of-M consensus for autonomous engagement decisions under DoD 3000.09. GPC-CR cross-domain root. This is the data integrity layer — it proves what sensor data was collected and what consensus was reached. It does not govern the AI models that generated the targeting recommendations that the N-of-M consensus acted upon." },
  { layer: "BVLOS Chain (/bvlos-chain)", role: "Seals Detect-and-Avoid (DAA) events and C2 link quality for FAA BVLOS waiver evidence. Proves the deconfliction events occurred and what the C2 link state was. It does not govern the AI model that made the DAA recommendation — only that the event occurred." },
  { layer: "AIGR — per-drone (GP-#310)", role: "Per-inference governance for each drone's sensor AI models: EO detection, thermal cross-validation, acoustic correlation. Each inference event gets a governance receipt. The AIGR chain proves: which model, which policy, what anomaly status, within AMAR scope." },
  { layer: "AMAR — swarm extension (GP-#312 + DSAGR extensions)", role: "Per-sortie authorization extended to swarm scale. Covers: all 80 platforms, the coordinator model, geographic bounds (swarm's operating area), target classes, confidence floors, and the fallback deconfliction policy for coordinator-suspended states." },
  { layer: "AGCR — swarm propagation (GP-#313)", role: "Mid-mission governance events propagated to all 80 drones. Swarm propagation topology declared in the AGCR. Per-platform receipt timestamps reconstructable. Swarm halt declared when coordinator model is suspended." },
  { layer: "DSAGR — swarm layer (GP-#314 · PCM-CCI)", role: "The swarm-level governance receipt that binds all the above into a single chain. The post-mission governance package for a swarm mission: DSAGR + per-drone AIGR chains + coordinator AIGR chain + AGCR chain + AMAR. Any review board question about a swarm mission's AI governance is answerable from this chain." },
];

function GapCard({ g, i, open, toggle }: { g: typeof SWARM_GAPS[0]; i: number; open: boolean; toggle: () => void }) {
  return (
    <div className="border border-border/60 rounded overflow-hidden">
      <button onClick={toggle} className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-primary/5 transition-colors">
        <div className="text-[11px] font-mono font-bold text-foreground">{g.gap}</div>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
      </button>
      {open && (
        <div className="px-4 pb-4 pt-1 border-t border-border/40 grid grid-cols-2 gap-4">
          <div>
            <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1">Gap today</div>
            <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{g.detail}</p>
          </div>
          <div>
            <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1">DSAGR answer</div>
            <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{g.dsagr}</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function DroneSwarmAiGovernance() {
  const [openGap, setOpenGap] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            DRONE SWARM AI GOVERNANCE · GUARDIAN POSSE × ATOMBEAM
          </span>
          <div className="flex items-center gap-4">
            <Link href="/drone-swarm"           className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Swarm Chain →</Link>
            <Link href="/bvlos-chain"            className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">BVLOS Chain →</Link>
            <Link href="/ai-mission-auth"        className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">AMAR →</Link>
            <Link href="/ai-governance-continuity" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">AGCR →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: SOCOM / USAF RCO / DARPA / DoD 3000.09 Compliance / FAA UAS Division · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Drone Swarm AI Governance Receipt</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            The Drone Swarm Chain Seals Telemetry. The BVLOS Chain Seals Deconfliction Events. Neither Governs the AI Models That Coordinated the Swarm — DSAGR Closes the Swarm-Scale AI Governance Gap
          </p>
          <div className="flex flex-wrap gap-4 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-DSAGR-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">GP-#314 DSAGR · PCM-CCI — PREPARING FOR FILING</span>
            <span className="text-sky-400 font-bold">BRIDGES: Drone Swarm Chain · BVLOS Chain → AIGR (GP-#310) · AMAR (GP-#312) · AGCR (GP-#313)</span>
          </div>
          <div className="mt-4 border border-primary/30 bg-primary/5 rounded p-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-2">The bridge this page closes</div>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
              The Drone Swarm Chain proves <em>what happened</em>: telemetry was collected, N-of-M consensus was reached, GPC-CR cross-domain root seals the chain. The BVLOS Chain proves <em>deconfliction occurred</em>: DAA events are sealed, C2 link quality is recorded. What neither chain addresses: <span className="text-foreground font-bold">who authorized the AI models that generated the targeting recommendations the N-of-M consensus acted upon, what happens when one of those models is suspended mid-mission, and how does that suspension reach 80 drones dispersed across a contested communications environment.</span> DSAGR is the AI governance layer for drone swarm operations.
            </p>
          </div>
        </div>

        {/* Three swarm-scale governance gaps */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — Three Governance Gaps That Only Exist at Swarm Scale</div>
          <div className="space-y-1.5">
            {SWARM_GAPS.map((g, i) => (
              <GapCard key={g.gap} g={g} i={i} open={openGap === i} toggle={() => setOpenGap(openGap === i ? null : i)} />
            ))}
          </div>
        </div>

        {/* DSAGR receipt structure */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">§2 — DSAGR Receipt Structure (GP-#314 · PCM-CCI)</div>
          <IPNotice context="DSAGR receipt field architecture" />
          <p className="text-[10px] font-mono text-muted-foreground mb-4 leading-relaxed">The DSAGR is issued once per swarm mission, alongside the AMAR. It is updated incrementally as platforms drop out or governance states change. The terminal DSAGR (issued at mission end) is the complete swarm governance receipt — it binds all per-platform AIGR chains into one reviewable package.</p>
          <div className="border border-border/60 rounded overflow-hidden">
            <div className="grid grid-cols-12 text-[8px] font-mono uppercase tracking-widest text-muted-foreground px-4 py-2 border-b border-border/40 bg-muted/5">
              <span className="col-span-4">Field</span>
              <span className="col-span-2">Type</span>
              <span className="col-span-6">Purpose</span>
            </div>
            {DSAGR_FIELDS.map((f, i) => (
              <div key={f.field} className={`grid grid-cols-12 px-4 py-2.5 text-[9px] font-mono items-start gap-2 ${i % 2 === 0 ? "" : "bg-muted/5"}`}>
                <span className="col-span-4 text-primary font-bold break-all">{f.field}</span>
                <span className="col-span-2 text-muted-foreground/70">{f.type}</span>
                <span className="col-span-6 text-muted-foreground leading-relaxed">{f.note}</span>
              </div>
            ))}
          </div>
        </div>

        {/* AMAR swarm extensions */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Shield className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">§3 — AMAR Swarm Extensions — Six New Fields for Swarm Authorization</div>
            <span className="text-[7px] font-mono uppercase tracking-widest border border-amber-500/40 text-amber-400 px-1.5 py-0.5 rounded shrink-0">extends GP-#312</span>
          </div>
          <p className="text-[10px] font-mono text-muted-foreground mb-4 leading-relaxed">The standard AMAR (GP-#312) covers single-platform missions. Swarm operations require six additional fields — these are declared in the AMAR at issuance and referenced in the DSAGR.</p>
          <div className="space-y-2">
            {AMAR_EXTENSIONS.map((e, i) => (
              <div key={e.field} className="border border-border/40 rounded p-3 flex gap-3">
                <span className="text-[10px] font-mono font-bold text-primary shrink-0 w-52">{e.field}</span>
                <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{e.note}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Chain connection map */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Layers className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">§4 — The Complete Swarm Governance Chain — Six Layers, One Accountable Package</div>
          </div>
          <div className="space-y-1.5">
            {CHAIN_LAYERS.map((c, i, arr) => (
              <div key={c.layer} className="flex items-start gap-3 border border-border/40 rounded p-3">
                <div className="flex flex-col items-center w-6 shrink-0 mt-1">
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-mono font-bold ${i === arr.length - 1 ? 'bg-primary/20 text-primary' : 'bg-muted/30 text-muted-foreground'}`}>{i + 1}</div>
                  {i < arr.length - 1 && <div className="w-px h-3 bg-border/40 my-0.5" />}
                </div>
                <div>
                  <div className={`text-[10px] font-mono font-bold mb-1 ${i === arr.length - 1 ? 'text-primary' : 'text-foreground'}`}>{c.layer}</div>
                  <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{c.role}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* The DoD 3000.09 connection */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§5 — DoD Directive 3000.09 — What DSAGR Adds to the Accountability Chain</div>
          <div className="border border-sky-500/40 bg-sky-500/5 rounded p-5">
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed mb-4">
              DoD Directive 3000.09 requires "appropriate levels of human judgment over the use of force" for autonomous and semi-autonomous weapon systems. The Drone Swarm Chain already implements N-of-M consensus as the accountability mechanism for autonomous engagement decisions — N platforms must independently classify a target before the system can act, and that consensus is sealed in the chain.
            </p>
            <p className="text-[10px] font-mono text-muted-foreground leading-relaxed mb-3">
              DSAGR adds the AI governance dimension to this accountability:
            </p>
            <div className="space-y-2">
              {[
                "The AI models that generated the per-platform classifications that fed the N-of-M consensus were authorized under a specific AMAR, for specific target classes, within specific geographic bounds, by a specific officer.",
                "If the coordinator AI assigned a target to a platform whose EO model was out-of-scope for that target class, the DSAGR records the governance violation — even if the N-of-M consensus still reached its threshold.",
                "If a platform's model was suspended (GOVERNANCE_SUSPENDED) and that platform's classification contributed to the N-of-M consensus, the DSAGR records the compromised governance state of the contributing platform.",
                "The human authority that issued the AMAR is on record. The officer whose credential signed the AMAR authorized the AI governance scope within which N-of-M consensus was permitted to operate.",
              ].map((p, i) => (
                <div key={i} className="flex gap-2">
                  <span className="text-sky-400 font-mono text-[9px] shrink-0 mt-0.5">→</span>
                  <p className="text-[9px] font-mono text-muted-foreground leading-relaxed">{p}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">The swarm chain proves what happened. DSAGR proves it was authorized to happen.</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5 leading-relaxed">
            DSAGR does not require changes to the Drone Swarm Chain or BVLOS Chain implementations. It is an additional governance receipt layer that sits above both chains — issued by the mission authority, loaded into the AIGR agents at mission start, and sealed at mission end as the governance package that accompanies the Drone Swarm Chain's telemetry receipt.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Swarm AI Governance Integration Scope
            </a>
            <Link href="/drone-swarm"             className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Drone Swarm Chain →</Link>
            <Link href="/bvlos-chain"              className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">BVLOS Chain →</Link>
            <Link href="/ai-mission-auth"          className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">AMAR →</Link>
            <Link href="/ai-governance-continuity" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">AGCR →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[9px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-DSAGR-001 Rev A · 2026</div>
          <div>GP-#314 (DSAGR): preparing stage — not yet filed. "N-of-M consensus" in the Drone Swarm Chain is an existing design cited as the accountability mechanism for DoD 3000.09 compliance — DSAGR does not modify or replace that mechanism, it adds the AI governance layer above it. The swarm coordinator AI governance claim is specific to the coordinator's role in target assignment and deconfliction — not to per-drone sensor AI, which is covered by per-platform AIGR.</div>
          <div>PCM-CCI = PCM Roman numeral 201 (CC = 200, CCI = 201). "Swarm halt" when coordinator model is suspended is a declared recommendation in the AMAR (swarm_deconfliction_policy field) — the actual halt decision is made by the mission authority. DSAGR records the governance state that triggered the recommendation, not an automated system action.</div>
        </div>
      </div>
    </div>
  );
}
