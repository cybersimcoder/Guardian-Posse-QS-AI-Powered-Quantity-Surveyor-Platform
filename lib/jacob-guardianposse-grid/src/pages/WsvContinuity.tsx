/**
 * /wsv-continuity
 * Wide-Area Swarm Video (WSV) Continuity Protocol
 * Three new inventions: HCR · OSS · SRR
 * Guardian Posse, LLC · AtomBeam (Nucleus codec)
 *
 * GP-#282 Handoff CRTA (HCR) — PCM-CLXIX
 * GP-#283 Offline Swarm Segment (OSS) — PCM-CLXX
 * GP-#284 Swarm Reconvergence Receipt (SRR) — PCM-CLXXI
 */
import { useState } from "react";
import { Link } from "wouter";
import { Radio, Video, ShieldCheck, GitMerge, Wifi, WifiOff, ArrowRight, ChevronDown, ChevronUp, Lock, Layers } from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";
import { VerticalSectorHero } from "@/components/VerticalSectorHero";

/* ─── Cost problem table ─────────────────────────────────────────────────── */
const COST_DRIVERS = [
  {
    driver: "MILSATCOM bandwidth for continuous ISR relay",
    current: "Persistent satellite uplink required for every drone in coverage — AEHF/WGS bandwidth is scarce, expensive, and contested. Adversarial jamming can break the entire coverage chain.",
    wsv_fix: "HCR + OSS eliminates the continuous-uplink requirement. Drones operate autonomously with local chain continuity during comms gaps. Satellite contact is needed only for reconvergence — not every frame.",
    tag: "BANDWIDTH",
  },
  {
    driver: "Overlapping coverage at relay transitions",
    current: "Without a cryptographic handoff protocol, two drones must simultaneously cover the transition zone — one departing, one arriving — to avoid a chain-of-custody gap. Doubles flight hours at every handoff.",
    wsv_fix: "HCR co-signs the exact frame boundary between departing and arriving drone. Overlap window collapses to the handoff CRTA exchange — seconds, not minutes. One clean transfer, no dual coverage.",
    tag: "FLIGHT HOURS",
  },
  {
    driver: "Land-and-transfer chain of custody",
    current: "DoD and CBP currently land drones to physically transfer video for chain-of-custody reasons. Analyst time, operational downtime, and a hard custody break at every transfer point.",
    wsv_fix: "OSS maintains an unbroken CRTA frame chain on the drone's hardware key during the gap. SRR proves continuity at reconvergence. No physical transfer required for admissibility.",
    tag: "OPS TEMPO",
  },
  {
    driver: "Prosecution losses on drone footage provenance",
    current: "Defense challenges to drone footage provenance succeed when there is no cryptographic chain of custody. Cases are lost, retried, or settled. The footage was good — the paperwork was not.",
    wsv_fix: "SRR + the Precision Evidence Protocol (PEP) makes WSV footage court-admissible on the same framework as body cam VeriGate. Handoff, gap, and reconvergence receipts close every challenge.",
    tag: "LEGAL",
  },
  {
    driver: "Bandwidth cost of uncompressed drone ISR streams",
    current: "Full-motion video from a persistent ISR drone (MQ-9 class) runs ~30 Mbps uncompressed. MILSATCOM relay at that rate is among the largest line items in theater ISR budgets.",
    wsv_fix: "Guardian Posse Nucleus codec (GP-#01) compresses the stream 50–300× with provable lossless fidelity for anchor frames. The GP-#282 Handoff CRTA binds the compressed stream hash — no resolution compromise at the custody boundary.",
    tag: "BANDWIDTH",
  },
];

/* ─── The three inventions ───────────────────────────────────────────────── */
const INVENTIONS = [
  {
    id: "GP-#282",
    pcm: "PCM-CLXIX",
    abbr: "HCR",
    name: "Handoff CRTA",
    subtitle: "Dual-signed relay transition commitment at the drone-to-relay boundary",
    stage: "preparing",
    icon: <GitMerge className="w-5 h-5" />,
    color: "text-violet-400",
    border: "border-violet-500/50",
    bg: "bg-violet-500/5",
    problem: "When Drone A transfers its video relay to Drone B, there is a transition frame — a single point where custody passes. Existing CRTA chains are single-writer: the issuing hardware key never changes. A relay transition is an unwitnessed write boundary. Any frames injected into the gap between the two drones' chains are undetectable.",
    construction: [
      "At the relay transition point, Drone A issues a gap-close receipt binding: last accepted frame hash, chain head at departure, Drone A hardware key signature, Unix epoch millisecond.",
      "Drone B issues a gap-open receipt binding: first accepted frame hash, prior chain head from Drone A's gap-close receipt, Drone B hardware key signature, same epoch millisecond.",
      "Both receipts are HMAC-bound to each other via a shared nonce exchanged over the secure relay channel. Neither receipt is valid without the other — it is a dual-signed atomic transition.",
      "Any frame inserted between Drone A's gap-close and Drone B's gap-open would require possession of both hardware keys simultaneously — cryptographically infeasible.",
    ],
    prior_art_delta: "Existing CRTA chains (VeriGate, GP-#01) assume a single writer with continuous control. HCR is the first construction that proves a chain of custody transition between two distinct hardware-keyed writers without a trust anchor third party.",
    government_use: "Border Patrol east-to-west corridor handoff. SOCOM multi-drone ISR sector transition. Coast Guard maritime zone boundary transfer. Eliminates double-coverage overlap requirement at every handoff.",
  },
  {
    id: "GP-#283",
    pcm: "PCM-CLXX",
    abbr: "OSS",
    name: "Offline Swarm Segment",
    subtitle: "Air-gapped local CRTA chain with bounded gap proof during comms outage",
    stage: "preparing",
    icon: <WifiOff className="w-5 h-5" />,
    color: "text-amber-400",
    border: "border-amber-500/50",
    bg: "bg-amber-500/5",
    problem: "During east-to-west transit, a drone may be out of relay contact for minutes to hours — crossing ocean, wilderness, or contested RF environments. The body cam VeriGate chain assumes continuous connectivity. There is no existing protocol for an air-gapped CRTA chain with a verifiable gap duration and frame continuity proof.",
    construction: [
      "At comms loss, the drone issues a gap-open OSS receipt: last relayed frame hash, drone hardware key signature, GPS-derived timestamp (not clock-only — GPS fixes provide independent time anchoring), internal frame counter at gap open.",
      "During the offline window, the drone continues its local CRTA-E frame chain identically to normal operation — per-frame pHash, SHA-256, GOP Merkle. The chain is signed by the drone's hardware key. No external party can extend this chain.",
      "At comms restoration, the drone issues a gap-close OSS receipt: last offline frame hash, frame counter at gap close, elapsed GPS time, the full offline chain head. The relay verifies: (a) frame counter delta matches the chain length, (b) GPS time delta is physically consistent with the frame rate, (c) the offline chain is cryptographically continuous from gap-open to gap-close.",
      "The OSS gap-close receipt is bound into the HCR gap-open receipt of the next relay node — creating an unbroken cross-node chain even through the offline window.",
    ],
    prior_art_delta: "Store-and-forward protocols exist, but none bind a cryptographic frame continuity proof with a GPS-anchored time consistency check. OSS is the first construction that proves a drone was the sole writer of its offline segment and that the segment duration is physically plausible.",
    government_use: "RQ-4 Global Hawk trans-oceanic ISR missions. CBP drone corridor coverage over RF-contested border regions. SOCOM denied-area ISR. Eliminates the need for continuous satellite contact for legal chain-of-custody.",
  },
  {
    id: "GP-#284",
    pcm: "PCM-CLXXI",
    abbr: "SRR",
    name: "Swarm Reconvergence Receipt",
    subtitle: "N-chain Merkle merge proving full swarm coverage at the collection node",
    stage: "preparing",
    icon: <Layers className="w-5 h-5" />,
    color: "text-cyan-400",
    border: "border-cyan-500/50",
    bg: "bg-cyan-500/5",
    problem: "A 4-drone east-to-west swarm produces 4 segment chains with HCR transition receipts and OSS gap receipts. When the data arrives at the collection node (the 'call home' event), there is no standard construction for proving that the N segment chains together cover the full coverage window without gaps, overlaps, or dropped segments.",
    construction: [
      "The collection node receives all N drone segment chains with their HCR and OSS receipts. It builds a temporal coverage map: for each frame timestamp in the coverage window, exactly one drone chain is the authoritative issuer.",
      "The collection node issues an SRR binding: the set of all N segment chain heads, the coverage window start/end timestamps, a Merkle root over all N chain heads (same structure as GOP Merkle in VeriGate but applied to segment chains), and a coverage completeness assertion — no timestamp in the window is unattributed.",
      "The SRR is signed by the collection node's hardware key. It is the single receipt that a court, analyst, or downstream system needs to verify the entire swarm's coverage — without re-verifying every individual frame chain.",
      "The SRR references the Precision Evidence Protocol (PEP) chain if the footage is destined for legal proceedings — the reconvergence event triggers automatic FRE 901 / Daubert admissibility bundle generation.",
    ],
    prior_art_delta: "Video management systems merge drone feeds, but none produce a cryptographic coverage completeness proof at reconvergence. SRR is the first construction that proves N independent writers together cover a temporal window with no unattributed gaps.",
    government_use: "Joint ISR collection node 'call home' events. CBP evidence submission for prosecution. DoD after-action review with provable full-mission coverage. Enables single-receipt admissibility for multi-drone operations.",
  },
];

/* ─── Foundation layers ─────────────────────────────────────────────────── */
const FOUNDATION = [
  { id: "GP-#01/#02/#28", label: "VeriGate CRTA-E",     note: "Per-frame pHash + SHA-256 + GOP Merkle — the frame commitment engine each drone runs locally. Unchanged — WSV is a new deployment context for an existing mechanism.",  href: "/verigate-law-enforcement" },
  { id: "GP-#01", label: "Guardian Posse Nucleus codec", note: "50–300× bandwidth compression with anchor-frame lossless fidelity. Makes WSV relay bandwidth-feasible over MILSATCOM. The GP-#282 HCR binds the compressed stream hash — not the raw stream.",  href: "/pcm-testbed" },
  { id: "GP-PEP-001",      label: "Precision Evidence Protocol", note: "The seven-challenge legal admissibility framework. SRR triggers automatic PEP bundle generation at the collection node — WSV footage is court-ready from the drone, not the courthouse.",  href: "/precision-evidence-protocol" },
  { id: "GP-GCS-001",      label: "Governance Coherence Score", note: "GCS applies to the swarm the same way it applies to body cams — chain depth proves the system was deployed before the mission, not after. GCS = N_drones × log₂(total_segment_receipts + 1).",  href: "/governance-coherence" },
];

/* ─── Swarm diagram data ─────────────────────────────────────────────────── */
const SWARM_PHASES = [
  { zone: "Eastern origin", drones: 2, status: "online",  label: "Continuous relay", tag: "VeriGate CRTA-E active" },
  { zone: "Mid-continent gap", drones: 1, status: "offline", label: "OSS air-gap chain", tag: "GPS-anchored gap-open / local chain" },
  { zone: "Relay handoff",  drones: 2, status: "handoff", label: "HCR dual-sign",      tag: "Departing + arriving co-sign" },
  { zone: "Western collection", drones: 4, status: "merge",   label: "SRR Merkle merge",  tag: "N-chain → single receipt → PEP" },
];

function InvCard({ inv, open, toggle }: { inv: typeof INVENTIONS[0]; open: boolean; toggle: () => void }) {
  return (
    <div className={`border rounded overflow-hidden ${inv.border}`}>
      <button
        onClick={toggle}
        className={`w-full text-left px-5 py-4 flex items-start justify-between gap-4 ${inv.bg} hover:opacity-90 transition-opacity`}
      >
        <div className="flex items-start gap-3">
          <div className={`mt-0.5 ${inv.color}`}>{inv.icon}</div>
          <div>
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className={`text-[13px] font-mono font-bold ${inv.color}`}>{inv.id}</span>
              <span className="text-[13px] font-mono text-muted-foreground">{inv.pcm}</span>
              <span className="text-[7px] font-mono uppercase tracking-widest border border-amber-500/40 text-amber-400 px-1.5 py-0.5 rounded">preparing</span>
            </div>
            <div className="text-[13px] font-mono font-bold text-foreground">{inv.abbr} — {inv.name}</div>
            <div className="text-[13px] font-mono text-muted-foreground mt-0.5">{inv.subtitle}</div>
          </div>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />}
      </button>

      {open && (
        <div className="px-5 py-4 space-y-5 border-t border-border/40">
          {/* Problem */}
          <div>
            <div className="text-[8px] font-mono uppercase tracking-widest text-red-400 mb-2">The gap this closes</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{inv.problem}</p>
          </div>

          {/* Construction */}
          <div>
            <div className="text-[8px] font-mono uppercase tracking-widest text-emerald-400 mb-2">Construction</div>
            <div className="space-y-2">
              {inv.construction.map((s, i) => (
                <div key={i} className="flex items-start gap-3">
                  <span className="text-[8px] font-mono font-bold text-primary/60 w-4 shrink-0 mt-0.5">{i+1}.</span>
                  <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{s}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Prior art delta */}
          <div className="border-l-2 border-primary/30 pl-3">
            <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-1">Prior art delta (35 USC 102/103)</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{inv.prior_art_delta}</p>
          </div>

          {/* Government use */}
          <div>
            <div className="text-[8px] font-mono uppercase tracking-widest text-sky-400 mb-2">Government use cases</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{inv.government_use}</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function WsvContinuity() {
  const [openInv, setOpenInv] = useState<string | null>("GP-#282");
  const [openCost, setOpenCost] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <VerticalSectorHero
        title="WSV Continuity"
        accentWord="Continuity"
        subtitle="Survivable receipt chain across communications disruption and re-entry — wide-spectrum vehicle governance"
        sector="Defense & ISR"
        gp="GP-#282 · GP-#283 · GP-#284"
        pcm="PCM-CLXIX · PCM-CLXX · PCM-CLXXI"
        accent="blue"
        tags={["DoD Directive 3000.09", "BVLOS", "ISR", "Contested Comms", "Swarm Video"]}
      />

      {/* Nav */}
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10 pcm-panel-bg">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            WSV CONTINUITY PROTOCOL · GUARDIAN POSSE × NUCLEUS PCM
          </span>
          <div className="flex items-center gap-4">
            <Link href="/precision-evidence-protocol" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">PEP →</Link>
            <Link href="/verigate-law-enforcement" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">VeriGate →</Link>
            <Link href="/drone-swarm" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Drone Mission Chain →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: DoD ISR / CBP / SOCOM / Coast Guard / Law Enforcement Aviation · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Wide-Area Swarm Video</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            Continuity Protocol — Cryptographic Chain of Custody Across Drone Relay Handoffs, Air Gaps, and Multi-Node Reconvergence
          </p>
          <div className="flex flex-wrap gap-6 text-[13px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-WSV-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">3 NEW INVENTIONS — PREPARING FOR FILING</span>
            <span className="text-emerald-400 font-bold">FOUNDATION LAYERS — BUILT</span>
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mt-3 leading-relaxed">
            Body-worn camera video has a solved chain-of-custody protocol (VeriGate, GP-#01/02/28). Drone swarm video over long distances does not — because the topology is fundamentally different: multiple writers, intermittent connectivity, relay handoffs, and east-to-west transit gaps. This document discloses three new inventions that extend the VeriGate chain to multi-drone swarm operations and quantifies the government operational cost that the current approach carries unnecessarily.
          </p>
        </div>

        {/* The topology difference */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — Why Body Cam Chain of Custody Doesn't Extend to Drones</div>

          <div className="grid grid-cols-2 gap-3 mb-6">
            <div className="border border-border/60 rounded p-4">
              <div className="text-[8px] font-mono uppercase tracking-widest text-emerald-400 mb-3">Body cam VeriGate — solved</div>
              {[
                "Single writer — the camera never changes hands mid-recording",
                "Continuous connectivity — the camera uploads to a relay at all times",
                "Linear chain — one CRTA head, one key, one sequence",
                "Single reconvergence point — the evidence locker",
              ].map(s => (
                <div key={s} className="flex items-start gap-2 mb-1.5">
                  <ShieldCheck className="w-3 h-3 text-emerald-400 shrink-0 mt-0.5" />
                  <span className="text-[13px] font-mono text-muted-foreground">{s}</span>
                </div>
              ))}
            </div>
            <div className="border border-red-500/50 rounded p-4">
              <div className="text-[8px] font-mono uppercase tracking-widest text-red-400 mb-3">Drone swarm WSV — not solved</div>
              {[
                "Multiple writers — custody transitions between drones mid-mission",
                "Intermittent connectivity — east-to-west transit hits RF gaps",
                "Branching chain — N drones issue N independent segment chains",
                "Distributed reconvergence — 'call home' is an N→1 merge event",
              ].map(s => (
                <div key={s} className="flex items-start gap-2 mb-1.5">
                  <WifiOff className="w-3 h-3 text-red-400 shrink-0 mt-0.5" />
                  <span className="text-[13px] font-mono text-muted-foreground">{s}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Swarm topology diagram */}
          <div className="border border-border/60 rounded p-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground mb-3">East-to-west swarm topology</div>
            <div className="flex items-stretch gap-0 overflow-x-auto">
              {SWARM_PHASES.map((p, i) => (
                <div key={p.zone} className="flex items-stretch flex-1 min-w-0">
                  <div className={`flex-1 border rounded p-3 ${
                    p.status === "offline" ? "border-amber-500/40 bg-amber-500/5" :
                    p.status === "handoff" ? "border-violet-500/40 bg-violet-500/5" :
                    p.status === "merge"   ? "border-cyan-500/40 bg-cyan-500/5" :
                    "border-emerald-500/50 bg-emerald-500/5"
                  }`}>
                    <div className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground mb-1">{p.zone}</div>
                    <div className="text-[13px] font-mono font-bold text-foreground mb-1">{p.label}</div>
                    <div className="text-[8px] font-mono text-muted-foreground">{p.tag}</div>
                    <div className="text-[8px] font-mono text-muted-foreground mt-1">{p.drones} drone{p.drones > 1 ? "s" : ""}</div>
                  </div>
                  {i < SWARM_PHASES.length - 1 && (
                    <div className="flex items-center px-1">
                      <ArrowRight className="w-3 h-3 text-muted-foreground shrink-0" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Cost problem */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-2">§2 — What the Current Approach Costs</div>
          <p className="text-[13px] font-mono text-muted-foreground mb-5 leading-relaxed">
            The absence of a cryptographic swarm handoff protocol forces specific operational workarounds — each carrying real cost. These are structural costs, not one-time expenses. They recur on every mission that crosses a relay boundary.
          </p>
          <div className="space-y-1.5">
            {COST_DRIVERS.map((c, i) => (
              <div key={c.driver} className="border border-border/60 rounded overflow-hidden">
                <button
                  onClick={() => setOpenCost(openCost === i ? null : i)}
                  className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-primary/3 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span className={`text-[7px] font-mono font-bold border rounded px-1.5 py-0.5 shrink-0 ${
                      c.tag === "BANDWIDTH"    ? "border-sky-500/40 text-sky-400" :
                      c.tag === "FLIGHT HOURS" ? "border-amber-500/40 text-amber-400" :
                      c.tag === "OPS TEMPO"    ? "border-violet-500/40 text-violet-400" :
                      "border-emerald-500/40 text-emerald-400"
                    }`}>{c.tag}</span>
                    <span className="text-[13px] font-mono font-bold text-foreground">{c.driver}</span>
                  </div>
                  {openCost === i ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                </button>
                {openCost === i && (
                  <div className="px-4 pb-4 pt-1 grid grid-cols-2 gap-4 border-t border-border/40">
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1.5">Current approach</div>
                      <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{c.current}</p>
                    </div>
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1.5">WSV protocol answer</div>
                      <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{c.wsv_fix}</p>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* PCM Innovation Squares — 3 inventions */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-5">
            <div className="h-px flex-1 bg-gradient-to-r from-transparent to-border/30" />
            <span className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground">GP Inventions — FAM-WSV</span>
            <div className="h-px flex-1 bg-gradient-to-l from-transparent to-border/30" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {INVENTIONS.map(inv => (
              <div key={`sq-${inv.id}`} className={`rounded-2xl border p-5 space-y-3 ${inv.border} ${inv.bg}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className={`inline-flex items-center justify-center w-10 h-10 rounded-xl bg-black/30 ${inv.color}`}>{inv.icon}</div>
                  <div className="text-right">
                    <span className={`text-[13px] font-mono font-bold border rounded px-1.5 py-px ${inv.color} ${inv.border}`}>{inv.id}</span>
                    <div className="text-[13px] font-mono text-muted-foreground/50 mt-0.5">{inv.pcm}</div>
                  </div>
                </div>
                <div>
                  <div className={`text-[13px] font-bold font-mono tracking-widest ${inv.color}`}>{inv.abbr}</div>
                  <div className="text-sm font-semibold text-foreground mt-0.5 leading-snug">{inv.name}</div>
                  <div className="text-[13px] font-mono text-muted-foreground/70 mt-1 leading-relaxed">{inv.subtitle}</div>
                </div>
                <div className={`pt-2 border-t ${inv.border.replace('/50', '/20')}`}>
                  <p className="text-[13px] text-muted-foreground leading-relaxed line-clamp-3">{inv.prior_art_delta}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Three inventions */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-2">§3 — The Three New Inventions</div>
          <p className="text-[13px] font-mono text-muted-foreground mb-5 leading-relaxed">
            Each invention addresses one structural gap. Together they form a complete chain of custody from drone capture through gap transit through reconvergence. All three are required — remove any one and the chain breaks at the corresponding point.
          </p>
          <div className="space-y-2">
            {INVENTIONS.map(inv => (
              <InvCard
                key={inv.id}
                inv={inv}
                open={openInv === inv.id}
                toggle={() => setOpenInv(openInv === inv.id ? null : inv.id)}
              />
            ))}
          </div>
        </div>

        {/* Foundation */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§4 — Foundation Layers (Already Built)</div>
          <div className="space-y-2">
            {FOUNDATION.map(f => (
              <div key={f.id} className="border border-emerald-500/40 rounded p-4 flex items-start gap-4">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className="text-[13px] font-mono font-bold text-foreground">{f.label}</span>
                    <span className="text-[8px] font-mono text-muted-foreground">{f.id}</span>
                    <span className="text-[7px] font-mono uppercase tracking-widest border border-emerald-500/40 text-emerald-400 px-1.5 py-0.5 rounded">built</span>
                  </div>
                  <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{f.note}</p>
                </div>
                <Link href={f.href} className="text-[8px] font-mono text-primary hover:underline shrink-0">view →</Link>
              </div>
            ))}
          </div>
        </div>

        {/* The dependency — why competitors can't replicate */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§5 — Why This Cannot Be Replicated Without the Full Stack</div>
          <div className="border border-border/60 rounded overflow-hidden">
            <div className="grid grid-cols-4 text-[8px] font-mono uppercase tracking-widest text-muted-foreground px-4 py-2 border-b border-border/60 bg-primary/5">
              <span>Remove this layer</span><span className="col-span-2">What breaks</span><span>Replicable standalone?</span>
            </div>
            {[
              { remove: "HCR (GP-#282)",        breaks: "Relay transition is unwitnessed. Any frames injected at the handoff boundary are undetectable. Defense counsel wins on the gap.",                         rep: "No — requires VeriGate CRTA-E + PCM HMAC chain + dual-key hardware binding" },
              { remove: "OSS (GP-#283)",        breaks: "East-to-west transit is an evidence void. Drone footage over RF gaps has no court-admissible chain of custody. Footage is suppressed.",                  rep: "No — requires GPS time anchoring integrated with VeriGate + OSS gap-close receipt format" },
              { remove: "SRR (GP-#284)",        breaks: "N drone chains arrive at the collection node with no single admissibility receipt. Each chain must be individually re-verified — hours of analyst time per mission.", rep: "No — requires N-chain Merkle merge + PEP integration + collection node key infrastructure" },
              { remove: "VeriGate CRTA-E",      breaks: "HCR and OSS have nothing to chain. The per-frame commitment engine is the substrate for all three WSV inventions.",                                         rep: "No — GP-#01/#02/#28 (submitted 2026)" },
              { remove: "Nucleus codec",        breaks: "WSV is bandwidth-infeasible over MILSATCOM. The protocol exists but there is no practical way to relay the stream.",                                         rep: "No — partner SDK exclusive; GP-#01 and Nucleus invention portfolio" },
              { remove: "Precision Evidence Protocol", breaks: "SRR produces a reconvergence receipt but it is not connected to FRE 901 / Daubert admissibility. Footage is court-proven but not court-ready.",  rep: "No — requires GP-PEP-001 integration at collection node" },
            ].map(r => (
              <div key={r.remove} className="grid grid-cols-4 px-4 py-3 border-b border-border/40 last:border-0 items-start">
                <div className="text-[13px] font-mono font-bold text-foreground">{r.remove}</div>
                <div className="col-span-2 text-[13px] font-mono text-red-400/80 pr-3">{r.breaks}</div>
                <div className="text-[13px] font-mono text-muted-foreground">{r.rep}</div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">One protocol. Five structural cost drivers addressed.</div>
          <p className="text-[13px] font-mono text-muted-foreground mb-5 leading-relaxed">
            The three WSV inventions do not require replacing existing drone hardware. They require deploying a receipt-issuing agent on the drone's existing compute payload — the same approach as body cam VeriGate. HCR, OSS, and SRR operate as firmware-level libraries. Deployment scope is assessed per platform. Nucleus SDK integration is awaiting AB SDK handoff.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@guardianposse.com" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Platform Assessment
            </a>
            <Link href="/precision-evidence-protocol" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Precision Evidence Protocol →</Link>
            <Link href="/verigate-law-enforcement" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">VeriGate Law Enforcement →</Link>
            <Link href="/drone-swarm" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Drone Mission Chain →</Link>
          </div>
        </div>

        {/* Attestation */}
        <div className="border-t border-border/40 pt-6 text-[13px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-WSV-001 Rev A · 2026</div>
          <div>GP-#282 (HCR), GP-#283 (OSS), GP-#284 (SRR): preparing stage — not yet filed. Nothing in this document constitutes a granted patent claim. Foundation patents GP-#01/#02/#28 and Nucleus portfolio: submitted stage, not granted.</div>
          <div>Government use case descriptions are structural and operational in nature — no classified information is referenced or implied. Consult program security officers for applicable classification requirements before sharing with cleared programs.</div>
          <div>Cost driver descriptions reflect published open-source literature on MILSATCOM bandwidth pricing, CBP UAS operations, and DoD ISR program structure. No proprietary government data is used or implied.</div>
        </div>
      </div>
    </div>
  );
}
