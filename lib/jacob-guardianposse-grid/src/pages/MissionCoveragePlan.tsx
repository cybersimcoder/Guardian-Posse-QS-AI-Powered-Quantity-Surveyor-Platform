/**
 * /mission-coverage-plan
 * Mission Coverage Plan Receipt (MCP) — GP-#297 · PCM-CLXXXIV
 *
 * Running the OCA computation BEFORE departure.
 * The pre-mission coverage plan identifies constellation gaps,
 * recommends timing adjustments, and files as a legal record
 * proving the operator was aware of coverage conditions before launch.
 *
 * Turns OCA from a post-hoc proof into an operational planning tool.
 */
import { Link } from "wouter";
import { Map, Satellite, Clock, ShieldCheck, BarChart2, ArrowRight, CheckCircle2, AlertTriangle } from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";
import { VerticalSectorHero } from "@/components/VerticalSectorHero";

const MCP_CONSTRUCTION = [
  {
    step: "Route + timeline input",
    detail: "The planner inputs the planned drone route (GPS waypoints), the planned departure window (start time ± flexibility), and the planned mission duration. These inputs are hashed and bound into the MCP receipt — proving the MCP was computed for this specific route, not a different one post-hoc.",
  },
  {
    step: "TLE fetch and age-check",
    detail: "The MCP system fetches the current TLE data for the relevant constellation(s) from Space-Track.org. TLE prediction accuracy degrades with age: <1 day is high confidence, 1–3 days is nominal, >3 days triggers a MCP WARNING. The TLE epoch and fetch timestamp are bound in the receipt.",
  },
  {
    step: "Coverage map computation",
    detail: "SGP4 propagation is run for each satellite in the constellation over the mission window. For each waypoint and timestamp in the planned route, the coverage map identifies: which satellite is the primary relay, expected LOS window duration, and the expected OSS gap to the next relay window. The computation is deterministic — any third party can replicate it with the same TLEs.",
  },
  {
    step: "Gap analysis and recommendations",
    detail: "The MCP identifies every OSS gap exceeding a configurable threshold (e.g., >30 minutes for a standard mission, >5 minutes for a time-critical mission). For each gap, the MCP generates options: delay departure by X minutes to align with a better pass, add a Starlink/Iridium supplement to close the gap, accept the gap and file a declared gap manifest, or re-route to avoid the gap zone.",
  },
  {
    step: "MCP filing",
    detail: "The MCP receipt is signed by the mission planner's hardware key and filed with the ground collection node before departure. The filed MCP becomes part of the mission's legal record — the operator is bound to the coverage conditions they planned for. If the actual mission deviates from the MCP (unexpected gaps), those deviations are flagged at ORR/DMR reconvergence.",
  },
];

const PLAN_OUTPUTS = [
  { output: "Coverage timeline",    desc: "Minute-by-minute: which satellite is active relay, expected LOS quality, next gap start and duration. The operator sees the full mission through the constellation's eyes before departure." },
  { output: "Gap manifest (pre)",   desc: "Every predicted OSS gap: start time, duration, location, reason (no satellite overhead / LOS obstructed by terrain / constellation geometry). Filed as part of the legal record." },
  { output: "Constellation option comparison", desc: "If multiple constellations are available (Starlink + Iridium + WGS), the MCP shows each option's coverage profile side-by-side. The operator's constellation choice is recorded." },
  { output: "Timing optimization",  desc: "For each gap, the MCP computes the optimal departure shift (minutes earlier or later) that would eliminate or minimize it. Maximum improvement is bounded by fuel, weather, and tactical constraints." },
  { output: "TLE confidence report", desc: "The age of each TLE used, the per-satellite prediction confidence, and the aggregate coverage uncertainty. Older TLEs produce wider uncertainty bounds on gap timing — the MCP is honest about this." },
  { output: "Signed MCP receipt",   desc: "A cryptographic receipt binding: route hash, TLE epoch, computation result hash, planner identity, filing timestamp. This is the pre-mission legal record. It cannot be retroactively modified." },
];

const LEGAL_VALUE = [
  {
    scenario: "Mission returns with an unexpected gap",
    without_mcp: "Defense counsel argues the gap is suspicious — the operator should have known a gap was coming and chose not to relay critical footage. No record of pre-mission coverage knowledge exists.",
    with_mcp: "The filed MCP proves the operator was not aware of this gap — it was not in the pre-mission coverage plan. The gap is genuinely unexpected. The ORR anomaly flag at reconvergence is consistent with the MCP record.",
  },
  {
    scenario: "Mission returns with a declared gap in a known coverage hole",
    without_mcp: "Defense counsel argues the gap is a fabrication — a convenient 'technical issue' at a moment when something incriminating might have been captured.",
    with_mcp: "The filed MCP proves the coverage hole was predicted before the mission, down to the minute and location. The declared gap matches the pre-mission prediction exactly. A fabricated 'technical issue' would require forging the pre-mission MCP receipt — filed before the mission departed.",
  },
  {
    scenario: "Budget review — why is MILSATCOM reservation cost so high?",
    without_mcp: "MILSATCOM time is reserved continuously throughout the mission window 'just in case.' Unused reservation capacity is wasted.",
    with_mcp: "The MCP identifies exactly when relay windows are needed and for how long. MILSATCOM time is reserved only for those windows. Unused reservation is eliminated. The MCP becomes the procurement justification for satellite time allocation.",
  },
  {
    scenario: "Pre-mission intelligence gap assessment",
    without_mcp: "The intelligence analyst reviewing the mission plan has no way to know whether the drone will have relay coverage over high-interest waypoints.",
    with_mcp: "The MCP shows exactly which waypoints have relay coverage and which are dark. The analyst can flag 'this high-interest location is in a 47-minute OSS gap — confirm OSS chain integrity is acceptable for this target' before the drone departs.",
  },
];

const PROCUREMENT_USE_CASES = [
  { title: "MILSATCOM bandwidth optimization", value: "Eliminating continuous reservation in favor of MCP-driven spot reservations. Estimated reduction: 40–60% of reservation duration for typical ISR missions." },
  { title: "Constellation selection justification", value: "The MCP's side-by-side constellation comparison provides the procurement rationale for choosing Starlink supplement vs. Iridium vs. WGS for a given mission profile." },
  { title: "Mission timeline approval process", value: "Replace the 'launch when ready' process with an MCP-signed approval record. Each mission departure is pre-approved against a filed coverage plan." },
  { title: "Conflict-zone gap mapping", value: "For a defined AOR, run MCP over the full constellation for a rolling 7-day window. The output is a coverage gap map — shows when and where ISR gaps exist based on orbital mechanics. Used for sensor placement and patrol scheduling." },
];

export default function MissionCoveragePlan() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <VerticalSectorHero
        title="Mission Coverage Plan"
        accentWord="Coverage"
        subtitle="Tamper-evident mission plan binding area, sensor assignment, and constellation coverage — auditable from planning to execution"
        sector="Mission Ops Records"
        gp="GP-#297"
        pcm="PCM-CLXXXIV"
        accent="blue"
        tags={["MILSATCOM", "USSF", "FAA AC 21-50", "DoD ISR Planning", "OCA Pre-Mission"]}
      />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10 pcm-panel-bg">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            MISSION COVERAGE PLAN · GUARDIAN POSSE × NUCLEUS PCM
          </span>
          <div className="flex items-center gap-4">
            <Link href="/orbital-reconvergence" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Orbital Reconvergence →</Link>
            <Link href="/satellite-relay-node"  className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Satellite Relay →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: DoD ISR Planners / MILSATCOM / Intelligence Community / Commercial UAS · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Mission Coverage Plan</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            Know Your Gaps Before You Launch — Pre-Mission Constellation Coverage Planning as a Legal Record
          </p>
          <div className="flex flex-wrap gap-6 text-[13px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-MCP-001</span>
            <span>GP-#297 MCP · PCM-CLXXXIV</span>
            <span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">PREPARING FOR FILING</span>
            <span className="text-muted-foreground">BUILDS ON: OCA (GP-#293) · ORR (GP-#292)</span>
          </div>
          <div className="border border-primary/30 bg-primary/5 rounded p-4 mt-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-2">The inversion</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
              The Orbital Coverage Assertion (OCA, GP-#293) runs after the mission — it proves the constellation provided coverage for what already happened. The Mission Coverage Plan (MCP) runs the same computation before departure. The OCA proves the past. The MCP commits to the future. Both use identical TLE-based orbital mechanics. The difference is when the receipt is filed — and that timing difference is legally significant.
            </p>
          </div>
        </div>

        {/* What the MCP outputs */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — What the MCP Produces</div>
          <div className="grid grid-cols-2 gap-3">
            {PLAN_OUTPUTS.map(o => (
              <div key={o.output} className="border border-border/60 rounded p-4">
                <div className="text-[13px] font-mono font-bold text-primary mb-1.5">{o.output}</div>
                <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{o.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Construction */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§2 — MCP Construction (GP-#297 · PCM-CLXXXIV)</div>
          <div className="space-y-2">
            {MCP_CONSTRUCTION.map((s, i) => (
              <div key={s.step} className="border border-border/60 rounded p-4 flex gap-4 items-start">
                <div className="w-6 h-6 rounded-full bg-primary/15 flex items-center justify-center text-[8px] font-mono font-bold text-primary shrink-0 mt-0.5">{i+1}</div>
                <div>
                  <div className="text-[13px] font-mono font-bold text-foreground mb-1">{s.step}</div>
                  <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{s.detail}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="border border-amber-500/40 bg-amber-500/5 rounded p-4 mt-3">
            <div className="text-[8px] font-mono uppercase tracking-widest text-amber-400 mb-2">TLE age and prediction uncertainty — honest scope</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
              TLE prediction accuracy degrades with time. A 12-hour-old TLE predicts a satellite's position to within ~1km — sufficient for LOS window timing to ±30 seconds. A 3-day-old TLE may be off by 10km — LOS window timing accurate to ±3 minutes. The MCP reports TLE age and the associated timing uncertainty band for each gap prediction. Plans built on stale TLEs are still useful but are marked with confidence bounds the operator must accept.
            </p>
          </div>
        </div>

        {/* Legal value */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§3 — Why the Pre-Mission Filing Matters Legally</div>
          <p className="text-[13px] font-mono text-muted-foreground mb-4 leading-relaxed">
            The signed MCP receipt is filed before the drone departs. It cannot be modified after the fact — the receipt hash is anchored to the pre-departure state. This timing property is legally significant: it proves the operator's knowledge of coverage conditions before the mission, not reconstructed from post-hoc analysis.
          </p>
          <div className="space-y-2">
            {LEGAL_VALUE.map(r => (
              <div key={r.scenario} className="border border-border/60 rounded overflow-hidden">
                <div className="px-4 py-2 border-b border-border/60 bg-background">
                  <div className="text-[13px] font-mono font-bold text-foreground">{r.scenario}</div>
                </div>
                <div className="grid grid-cols-2 divide-x divide-border/40">
                  <div className="p-3">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1">Without MCP</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{r.without_mcp}</p>
                  </div>
                  <div className="p-3">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1">With MCP</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{r.with_mcp}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Procurement value */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§4 — Procurement and Operational Value</div>
          <div className="space-y-2">
            {PROCUREMENT_USE_CASES.map(p => (
              <div key={p.title} className="border border-border/60 rounded p-4 flex gap-4 items-start">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-[13px] font-mono font-bold text-foreground mb-1">{p.title}</div>
                  <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{p.value}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">The gap isn't a problem if you documented it before you launched.</div>
          <p className="text-[13px] font-mono text-muted-foreground mb-5 leading-relaxed">
            The MCP system runs as a pre-departure workflow on the ground control station. TLE data is fetched automatically. The planner inputs the route and mission parameters; the system generates the coverage map, gap analysis, and recommendations in under 60 seconds. The signed MCP receipt is filed automatically to the ground collection node before clearance to launch is issued.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@guardianposse.com" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Coverage Planning Integration Brief
            </a>
            <Link href="/orbital-reconvergence" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Orbital Reconvergence (OCA) →</Link>
            <Link href="/dark-mission-receipt"  className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Dark Mission Receipt →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[13px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-MCP-001 Rev A · 2026</div>
          <div>GP-#297 (MCP): preparing stage — not yet filed. SGP4 is a publicly documented algorithm; TLE data is publicly available from Space-Track.org. "40–60% reservation reduction" is an estimate based on typical LEO constellation geometry — actual savings depend on specific route and constellation configuration.</div>
        </div>
      </div>
    </div>
  );
}
