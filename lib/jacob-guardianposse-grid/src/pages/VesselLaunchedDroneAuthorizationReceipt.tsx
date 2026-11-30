/**
 * Vessel-Launched Drone Authorization Receipt (VLDAR) — GP-#331 · PCM-CCXVIII
 *
 * The vessel's commanding officer is the C2 authority for the launched drone.
 * Covers: launch authorization chain, ROE inheritance on comms loss,
 * autonomous action accountability during comms-denied periods, and
 * the ICAO/COLREGS/SOLAS regulatory intersection at the air-sea interface.
 */

import { IPNotice } from "@/components/IPNotice";
import {
  Anchor, Radio, ShieldAlert, Clock, CheckCircle2, AlertTriangle,
  ExternalLink, ChevronRight, GitMerge, Zap, Activity, Lock,
  ArrowDownUp, Navigation, AlertOctagon,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// VLDAR event types — the five lifecycle events
// ─────────────────────────────────────────────────────────────────────────────

const EVENT_TYPES = [
  {
    type: "LAUNCH_AUTH",
    color: "text-emerald-400 border-emerald-500/30",
    seq: "01",
    desc: "The vessel's commanding officer authorizes the drone to launch. Bound: vessel MMSI + vessel position at launch + CO identity + drone tail number + ROE hash + ICAO/FAA authorization reference + authorized maritime operating zone. This event must exist in the spine before the drone's first reported position.",
    novel: "Vessel MMSI is the launching authority — not a ground station, not a fleet commander, but the specific vessel whose radar, comm, and crew are the C2 infrastructure. The MMSI binding is the novel claim: the maritime identity of the vessel is the root of the drone's authorization chain.",
    regulatory: ["ICAO Annex 2 §3.4", "SOLAS V/19-3", "DoD Directive 3000.09"],
  },
  {
    type: "ROE_INHERIT",
    color: "text-amber-400 border-amber-500/30",
    seq: "02",
    desc: "The vessel issues an updated Rules of Engagement to the drone during the mission. Bound: current ROE hash + prior ROE hash (chain continuity) + vessel CO identity + update reason + effective timestamp. Multiple ROE_INHERIT events may exist — each updates the drone's authorized behavior.",
    novel: "ROE updates in flight are a standard military drone operation. The novel claim is that each ROE update is a cryptographic receipt in the spine — the drone's current authorized behavior at any point in the mission is provable from the event log, not reconstructed from ground station software.",
    regulatory: ["DoD Directive 3000.09 §4.c", "CJCSI 3121.01B", "SECNAV Instruction 3900.39D"],
  },
  {
    type: "COMMS_LOSS",
    color: "text-red-400 border-red-500/30",
    seq: "03",
    desc: "The vessel detects loss of C2 link with the drone. Bound: last confirmed drone position + last confirmed telemetry timestamp + comms_loss_roe_hash (the ROE that governs autonomous behavior during comms loss) + max_comms_loss_duration (after which drone must RTB or execute lost-link procedure). This event is committed to the vessel's spine at the moment of detection.",
    novel: "The comms_loss_roe_hash is the novel claim: the autonomous ROE that governs the drone during the comms-denied period is cryptographically fixed at the moment comms were lost. The drone cannot be said to have 'exceeded its authority' during comms loss if its actions are consistent with the comms_loss_roe_hash — and inconsistency is detectable from the drone's own spine record on recovery.",
    regulatory: ["FAA 14 CFR §107.20", "DoD Instruction 5000.74 §5.3", "COLREGS Rule 8(e)"],
  },
  {
    type: "COMMS_RESTORE",
    color: "text-cyan-400 border-cyan-500/30",
    seq: "04",
    desc: "The vessel re-establishes C2 link with the drone. Bound: restoration timestamp + drone's post-comms-loss telemetry head (proving the drone's actions during comms loss are available for review) + new ROE hash effective on restoration. The drone transitions from comms_loss_roe back to commanded mode only after COMMS_RESTORE.",
    novel: "The transition from autonomous mode back to commanded mode is gated by the COMMS_RESTORE receipt — the vessel cannot command the drone before the restoration event is committed, and the drone's autonomous period is fully documented by the post-comms-loss telemetry head.",
    regulatory: ["DoD Directive 3000.09 §4.d", "UCMJ §92 (autonomous systems context)"],
  },
  {
    type: "RECOVERY_AUTH",
    color: "text-violet-400 border-violet-500/30",
    seq: "05",
    desc: "The vessel authorizes drone recovery (landing on deck, water landing, or RTB to alternate site). Bound: recovery method + recovery position hash + vessel position at recovery + final mission summary hash. This event closes the VLDAR chain for the mission.",
    novel: "Recovery authorization is distinct from landing — the vessel must explicitly authorize recovery, and the recovery event binds the vessel's position at the moment the drone re-joins the vessel's operational domain. This closes the mission chain: LAUNCH_AUTH → [ROE_INHERIT...] → [COMMS_LOSS → COMMS_RESTORE] → RECOVERY_AUTH.",
    regulatory: ["ICAO Annex 2 §3.5", "SOLAS V/18", "NavAirSysCmd NAVAIRINST 3710.7"],
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Regulatory intersection — why this is novel
// ─────────────────────────────────────────────────────────────────────────────

const REGULATORY_DOMAINS = [
  {
    domain: "ICAO Annex 2 (Aviation)",
    authority: "National aviation authority (FAA, CAA, etc.)",
    covers: "Drone certification, airspace authorization, operator licensing, C2 link requirements",
    gap: "ICAO does not address the case where the C2 authority is a vessel — it assumes ground-based operators. The 'remote pilot in command' under ICAO is a person, not a vessel.",
    color: "text-amber-400",
  },
  {
    domain: "COLREGS / SOLAS (Maritime)",
    authority: "IMO, flag state, port state control",
    covers: "Vessel operations, collision avoidance, safety of life at sea, vessel equipment",
    gap: "COLREGS/SOLAS cover vessel operations but not the vehicles launched from vessels. A drone launched from a vessel is not a vessel — IMO has no jurisdiction over its flight operations.",
    color: "text-teal-400",
  },
  {
    domain: "DoD Directive 3000.09 (Autonomous Systems)",
    authority: "Secretary of Defense",
    covers: "Human judgment requirements for autonomous weapons, accountability for autonomous actions",
    gap: "DoDD 3000.09 requires appropriate human judgment — but what is 'human judgment' when the drone is autonomous during comms loss from a vessel? The vessel CO is the human authority, but they cannot exercise judgment in real time during comms loss.",
    color: "text-violet-400",
  },
];

const PROOF_CLAIMS = [
  {
    id: "VLDAR.1",
    label: "Temporal Authorization Ordering",
    text: "The LAUNCH_AUTH event's LES spine_seq must precede the drone's first reported telemetry event. A drone action before the LAUNCH_AUTH spine_seq is structural proof of unauthorized operation — provable from the spine without any additional investigation.",
  },
  {
    id: "VLDAR.2",
    label: "Vessel MMSI as C2 Root",
    text: "The vessel MMSI is bound in the LAUNCH_AUTH HMAC — the maritime identity of the vessel is the cryptographic root of the drone's entire authorization chain. No entity other than the vessel identified by that MMSI is recognized as the C2 authority for the drone's mission.",
  },
  {
    id: "VLDAR.3",
    label: "Comms-Loss ROE Immutability",
    text: "The comms_loss_roe_hash in the COMMS_LOSS event is the fixed autonomous authority for the drone during comms loss. No retroactive reinterpretation of the autonomous ROE is possible — the hash is committed at the moment comms were lost. Drone actions inconsistent with comms_loss_roe_hash are detectable from the drone's post-recovery telemetry.",
  },
  {
    id: "VLDAR.4",
    label: "Autonomous Action Accountability",
    text: "The drone's telemetry chain (DroneSwarm CRTA) continues during comms loss. On recovery, the drone's telemetry head covers the comms-denied period. The vessel's COMMS_RESTORE event binds this telemetry head — the autonomous period is fully documented, not a gap. 'The drone acted autonomously and we can't know what it did' is not a valid defense.",
  },
  {
    id: "VLDAR.5",
    label: "Cross-Jurisdiction Binding",
    text: "The LAUNCH_AUTH receipt binds both the ICAO/FAA airspace authorization reference (for aviation jurisdiction) and the vessel MMSI with maritime zone designation (for maritime jurisdiction). A single receipt satisfies both regulatory frameworks — no separate records needed for the aviation regulator and the maritime authority.",
  },
];

export default function VesselLaunchedDroneAuthorizationReceipt() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-14">

        {/* ── Masthead ──────────────────────────────────────────────────────── */}
        <div className="border border-border rounded-xl bg-muted/5 p-6 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-1 font-mono text-[13px] text-muted-foreground/60 uppercase tracking-widest">
            {[
              ["Doc#",    "GP-VLDAR-001"],
              ["Rev",     "1.0"],
              ["Issued",  "2026-07-15"],
              ["GP #",    "331"],
              ["PCM",     "CCXVIII"],
              ["Bridges", "WPR · BvlosChain · SpiderClaw RoE-BR · VRC/SCR · ASEFR"],
            ].map(([k, v]) => (
              <div key={k}><span className="text-muted-foreground/40">{k}: </span><span className="text-foreground/70">{v}</span></div>
            ))}
          </div>
          <div className="border-t border-border pt-4 space-y-2">
            <div className="flex items-center gap-3">
              <Anchor className="w-5 h-5 text-primary shrink-0" />
              <h1 className="text-xl font-bold tracking-tight">Vessel-Launched Drone Authorization Receipt (VLDAR)</h1>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
              The vessel's commanding officer is the C2 authority for the launched drone.
              Covers the full mission lifecycle: launch authorization (vessel MMSI as C2 root),
              ROE updates, comms-loss autonomous ROE inheritance, restoration gating, and recovery
              authorization. Resolves the ICAO / COLREGS / SOLAS regulatory intersection.
              GP-#331 · PCM-CCXVIII.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {["ICAO Annex 2", "SOLAS V/19-3", "COLREGS Rule 8(e)", "DoDD 3000.09", "CJCSI 3121.01B"].map(r => (
                <span key={r} className="text-[13px] font-mono border border-primary/20 bg-primary/5 text-primary/80 px-2 py-0.5 rounded">{r}</span>
              ))}
            </div>
          </div>
        </div>

        {/* ── Bridge gap callout ────────────────────────────────────────────── */}
        <div className="border-l-2 border-red-500/40 bg-red-500/5 rounded-r-xl px-5 py-4 space-y-3">
          <p className="text-[13px] font-mono uppercase tracking-widest text-red-400">
            Bridge Gap — ICAO Meets COLREGS at the Point of Launch
          </p>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            When a vessel launches a drone, two distinct regulatory frameworks simultaneously apply:
            ICAO aviation rules (drone certification, airspace authorization, C2 link requirements)
            and COLREGS/SOLAS maritime rules (vessel operations, safety of life at sea). Neither
            framework has a cryptographic receipt for the command authority handoff — the moment
            the drone becomes an independent airborne vehicle under the vessel's C2 authority.
            The BVLOS chain covers FAA-authorized operations from a ground station; the Maritime
            Mesh Relay covers the drone using a vessel as a relay node. Neither covers the vessel
            as the C2 authority itself. When comms are lost and the drone acts autonomously, no
            existing system proves what autonomous ROE governed those actions or who is accountable.
          </p>
        </div>

        {/* ── §1: The regulatory intersection ──────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§1</span>
            <h2 className="text-base font-bold">The Three-Way Regulatory Intersection</h2>
          </div>
          <div className="space-y-3">
            {REGULATORY_DOMAINS.map(({ domain, authority, covers, gap, color }) => (
              <div key={domain} className="border border-border rounded-xl p-4 space-y-2 bg-muted/5">
                <div className="flex items-start gap-3">
                  <AlertTriangle className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${color}`} />
                  <div className="space-y-1.5">
                    <p className={`text-[13px] font-mono font-bold ${color}`}>{domain}</p>
                    <p className="text-[13px] font-mono text-muted-foreground/50">Authority: {authority}</p>
                    <p className="text-[13px] text-muted-foreground/70 leading-relaxed"><span className="text-muted-foreground/40">Covers: </span>{covers}</p>
                    <div className="bg-red-500/5 border border-red-500/15 rounded px-2.5 py-1.5">
                      <p className="text-[13px] text-muted-foreground/70 leading-relaxed"><span className="text-red-400 font-mono text-[8px]">Gap: </span>{gap}</p>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="bg-primary/5 border border-primary/20 rounded-xl px-5 py-3">
            <p className="text-[13px] font-mono font-bold text-primary mb-1">VLDAR resolution</p>
            <p className="text-[13px] text-muted-foreground/70 leading-relaxed">
              VLDAR's LAUNCH_AUTH receipt binds both frameworks in a single HMAC: the ICAO/FAA
              airspace authorization reference satisfies aviation regulators; the vessel MMSI +
              maritime zone designation satisfies maritime regulators. Neither authority gets a
              separate system — both get the same cryptographic receipt, each readable under
              their own regulatory framework.
            </p>
          </div>
        </section>

        {/* ── §2: The five VLDAR event types ────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§2</span>
            <h2 className="text-base font-bold">Five VLDAR Mission Lifecycle Events</h2>
          </div>
          <div className="space-y-3">
            {EVENT_TYPES.map((e) => (
              <div key={e.type} className={`border rounded-xl overflow-hidden border-l-4 ${e.color}`}>
                <div className={`px-4 py-2.5 border-b border-border/30 flex items-center gap-3 ${e.color}`}>
                  <span className="text-[8px] font-mono opacity-40">#{e.seq}</span>
                  <span className="text-[13px] font-mono font-bold">{e.type}</span>
                </div>
                <div className="px-4 py-3 bg-muted/3 space-y-2">
                  <p className="text-[13px] text-muted-foreground leading-relaxed">{e.desc}</p>
                  <div className="bg-black/15 rounded px-2.5 py-2">
                    <p className="text-[8px] font-mono uppercase tracking-widest opacity-40 mb-1">Novel claim</p>
                    <p className="text-[13px] font-mono text-muted-foreground/70 leading-relaxed">{e.novel}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {e.regulatory.map(r => (
                      <span key={r} className="text-[8px] font-mono border border-border bg-muted/10 text-muted-foreground/50 px-1.5 py-0.5 rounded">{r}</span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── §3: Proof claims ──────────────────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§3</span>
            <h2 className="text-base font-bold">Proof Claims</h2>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {PROOF_CLAIMS.map((c) => (
              <div key={c.id} className="border border-border rounded-xl p-4 space-y-2 bg-muted/5">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-mono text-primary/70">{c.id}</span>
                  <span className="text-xs font-bold">{c.label}</span>
                </div>
                <p className="text-[13px] text-muted-foreground leading-relaxed">{c.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── §4: Schema ────────────────────────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§4</span>
            <h2 className="text-base font-bold">VLDAR Event Schema</h2>
          </div>
          <IPNotice context="VLDAR vessel-launched drone authorization chain — vessel MMSI as C2 root, comms-loss ROE inheritance, cross-jurisdiction binding" />
          <div className="overflow-x-auto">
            <table className="w-full font-mono text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-border">
                  {["Field", "Event types", "Description"].map(h => (
                    <th key={h} className="text-left py-2 pr-4 text-[13px] uppercase tracking-widest text-muted-foreground/50 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  ["vldar_event_type",       "all",                               "LAUNCH_AUTH / ROE_INHERIT / COMMS_LOSS / COMMS_RESTORE / RECOVERY_AUTH"],
                  ["mission_id",             "all",                               "Unique identifier for this drone mission instance"],
                  ["vessel_mmsi",            "LAUNCH_AUTH",                       "Vessel MMSI — the maritime C2 authority root"],
                  ["vessel_position_hash",   "LAUNCH_AUTH, RECOVERY_AUTH",        "SHA-256(vessel_lat ∥ vessel_lon ∥ ts) — vessel position at event"],
                  ["vessel_co_id",           "LAUNCH_AUTH, ROE_INHERIT",          "Commanding officer identity — the human authority"],
                  ["drone_tail_number",      "LAUNCH_AUTH",                       "Drone identifier — unique per airframe"],
                  ["roe_hash",               "LAUNCH_AUTH, ROE_INHERIT",          "SHA-256 of active Rules of Engagement document"],
                  ["prior_roe_hash",         "ROE_INHERIT",                       "Prior ROE hash — chain continuity for ROE updates"],
                  ["icao_auth_ref",          "LAUNCH_AUTH",                       "ICAO/FAA airspace authorization reference number"],
                  ["maritime_zone_id",       "LAUNCH_AUTH",                       "Maritime zone where drone is authorized to operate"],
                  ["comms_loss_roe_hash",    "LAUNCH_AUTH, COMMS_LOSS",           "SHA-256 of autonomous ROE active during comms-denied period"],
                  ["max_comms_loss_duration","LAUNCH_AUTH",                       "Max authorized autonomous operation before lost-link RTB (seconds)"],
                  ["last_confirmed_drone_pos","COMMS_LOSS",                       "Last confirmed drone position before comms loss"],
                  ["post_comms_loss_telem_head","COMMS_RESTORE",                  "Drone telemetry chain head covering comms-denied period"],
                  ["recovery_method",        "RECOVERY_AUTH",                     "DECK_LANDING / WATER_LANDING / RTB_ALTERNATE / BINGO"],
                  ["spine_head",             "all",                               "Vessel's LES spine head after this event — chain continuity"],
                ].map(([field, events, desc]) => (
                  <tr key={field} className="border-b border-border/40">
                    <td className="py-2 pr-4 text-primary/80 whitespace-nowrap font-bold">{field}</td>
                    <td className="py-2 pr-4 text-amber-400/60 text-[8px]">{events}</td>
                    <td className="py-2 text-muted-foreground/60 leading-snug">{desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ── CTA ───────────────────────────────────────────────────────────── */}
        <div className="border border-primary/20 bg-primary/5 rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
              <p className="text-sm font-bold">DoD / Navy / Coast Guard Procurement</p>
            </div>
            <p className="text-[13px] text-muted-foreground leading-relaxed max-w-xl">
              VLDAR addresses a genuine regulatory gap in Navy and Coast Guard vessel-launched
              drone operations under DoDD 3000.09. Available for briefing to NAVSEA, PMA-262
              (Ship-to-Shore Connector), and USCG Aviation under NDA. Drone-Maritime Chain
              package: ASEFR (GP-#330) + VLDAR (GP-#331) + MEZDR (GP-#332).
            </p>
          </div>
          <a
            href="mailto:kojie@guardianposse.com?subject=VLDAR%20GP-331%20Naval%20Inquiry&body=Requesting%20briefing%20on%20VLDAR%20(GP-%23331%20%C2%B7%20PCM-CCXVIII)%20vessel-launched%20drone%20authorization%20chain."
            className="shrink-0 inline-flex items-center gap-2 rounded-lg bg-primary text-primary-foreground px-4 py-2 text-xs font-mono font-bold hover:bg-primary/90 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            kojie@guardianposse.com
          </a>
        </div>

        <p className="text-[13px] font-mono text-muted-foreground/40 leading-relaxed border-t border-border/50 pt-6">
          GP-#331 (VLDAR) is a patent application of Guardian Posse, LLC under 35 U.S.C. §111 and §119(e).
          Drone-Maritime Chain: ASEFR (GP-#330), VLDAR (GP-#331), MEZDR (GP-#332).
          Guardian Posse, LLC — <a href="mailto:kojie@guardianposse.com" className="underline hover:text-primary transition-colors">kojie@guardianposse.com</a>
        </p>
      </div>
    </div>
  );
}
