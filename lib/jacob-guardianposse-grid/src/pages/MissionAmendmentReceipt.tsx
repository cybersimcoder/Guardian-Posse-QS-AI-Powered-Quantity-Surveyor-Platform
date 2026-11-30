/**
 * /mission-amendment-receipt
 * Mission Amendment Receipt (MAR) — GP-#301 · PCM-CLXXXVIII
 *
 * Mid-flight re-route — the drone is redirected to a new target
 * after the Mission Coverage Plan (MCP) was filed pre-departure.
 * The MAR proves the re-route was authorized before the new coverage
 * gaps were encountered, not invented to explain them post-hoc.
 */
import { Link } from "wouter";
import { Navigation, ShieldCheck, Clock, FileText, Radio, ArrowRight, AlertTriangle } from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";
import { VerticalSectorHero } from "@/components/VerticalSectorHero";

const THE_PROBLEM = [
  {
    issue: "The MCP is a pre-departure commitment",
    detail: "The Mission Coverage Plan (GP-#297) is signed and filed before the drone departs. It covers the planned route and declares the expected coverage gaps. It is a legal record of what the operator knew before launch. But ISR is not static — operators re-route drones mid-mission constantly in response to developing intelligence, weather, or tasking changes.",
  },
  {
    issue: "A re-route creates an uncovered gap — without a MAR",
    detail: "If the drone is re-routed to a waypoint not in the original MCP, the new route may pass through coverage gaps that weren't in the original coverage plan. Without a MAR, those gaps look like anomalies at reconvergence — the ORR/DMR finds gaps that the MCP didn't predict. Defense counsel's argument: 'the gaps were unplanned — something happened during those gaps that you're covering up.'",
  },
  {
    issue: "The MAR is the pre-authorization record for the amendment",
    detail: "The mission commander issues the MAR on the ground control station before (or simultaneously with) issuing the re-route instruction. The MAR is transmitted to the drone via active relay, or queued for transmission on next relay contact. The key property: the MAR is signed before the drone enters the new coverage gap — proving the re-route was commanded, not invented after the fact.",
  },
];

const MAR_CONSTRUCTION = [
  { step: "Amendment trigger", detail: "The mission commander on the ground control station receives new tasking or decides to re-route. Before issuing the re-route instruction to the drone, they initiate a MAR on the ground control station's evidence workflow." },
  { step: "MAR content", detail: "The MAR includes: original MCP receipt hash (binding it to the specific mission plan being amended), amendment timestamp (signed by the commander's hardware key — this timestamp is the pre-authorization record), new waypoints or route delta, reason code (authorized re-route / weather / intelligence tasking / equipment issue), and estimated coverage impact (the MCP system runs a quick OCA computation on the new route — the MAR includes the revised gap manifest)." },
  { step: "MAR transmission", detail: "The MAR is transmitted to the drone via whatever relay is currently active (ORC satellite, maritime relay, direct link). If the drone is in OSS (dark), the MAR is queued at the collection node for transmission on next relay contact. The drone's relay agent acknowledges the MAR receipt when connectivity is restored." },
  { step: "Dark period MAR", detail: "If the re-route is urgent and the drone is dark, the collection node stores the commander's signed MAR with a 'pending relay' status. When the drone reconverges, the MAR timestamp (signed at amendment time) proves the re-route was commanded before the drone was dark — even if the drone didn't receive it until after. The signed timestamp is the binding proof." },
  { step: "Reconvergence binding", detail: "At ORR/DMR reconvergence, the collection node binds: the original MCP, all MARs (in order of their signed timestamps), and the actual mission track. The gap manifest at reconvergence is compared against the MCP + MARs combined. Expected gaps (predicted by MCP or MAR) are cleared. Unexpected gaps are flagged. The review authority sees: planned gaps, amendment-planned gaps, and anomalies — three categories instead of a binary 'covered / uncovered'." },
];

const SCENARIOS = [
  { title: "Intelligence re-tasking mid-mission", context: "A new HVT is identified. The drone is re-routed from its surveillance box to a new location 150km away. The new route crosses a 23-minute OSS gap not in the original MCP.", without_mar: "Gap found at reconvergence. The 23-minute dark period over a new target is highly suspicious. No record that the re-route was authorized before the gap was encountered.", with_mar: "MAR issued 4 minutes before the re-route instruction. MAR includes the computed 23-minute gap in the amended coverage plan. At reconvergence, the gap matches the MAR prediction exactly. Pre-authorization proven." },
  { title: "Weather diversion — alternate route", context: "Thunderstorm system blocks the planned route. Drone diverted 80km east. New route has no gaps — constellation coverage is actually better on the diversion route.", without_mar: "No gap issue. But the mission record shows the drone deviated significantly from the MCP route without any documented authorization. The diversion looks suspicious even though the coverage improved.", with_mar: "MAR issued with reason code WEATHER-DIVERSION. The deviation is documented and authorized. Even with better coverage, the legal record is clean — the commander ordered the diversion." },
  { title: "Equipment issue — sensor degradation", context: "The drone's primary sensor degrades mid-mission. The operator re-routes to a shorter return path to preserve remaining sensor capacity. Return route is outside the MCP coverage plan.", without_mar: "Equipment issue log exists but is not bound to the chain. The chain shows an unplanned deviation and early return — suspicious without context.", with_mar: "MAR issued with reason code EQUIPMENT-DEGRADATION, referencing the sensor log hash. The early return is documented as a commanded response to a logged equipment event. The sensor log hash prevents post-hoc sensor log modification." },
  { title: "Urgent re-tasking — drone is dark (OSS)", context: "Drone is in a 45-minute OSS gap when urgent re-tasking arrives. The commander must issue the MAR for the new route even though the drone can't receive it until the OSS gap ends.", without_mar: "The drone re-routes on relay contact. The new route was in the commander's log but not cryptographically signed. The re-route looks like it happened without authorization documentation.", with_mar: "Commander signs the MAR immediately (queued at collection node). The MAR timestamp is 43 minutes before the drone received it. Pre-authorization is proven by the signed timestamp — the command pre-dated the drone's action." },
];

const COVERAGE_CATEGORIES = [
  { cat: "MCP-planned gap",         color: "text-emerald-400", border: "border-emerald-500/40 bg-emerald-500/5", desc: "Predicted in the original Mission Coverage Plan. Expected and documented before launch. No anomaly." },
  { cat: "MAR-planned gap",         color: "text-sky-400",     border: "border-sky-500/40 bg-sky-500/5",         desc: "Predicted in a Mission Amendment Receipt. Pre-authorized gap resulting from a documented re-route. No anomaly." },
  { cat: "Pre-existing OSS gap",    color: "text-amber-400",   border: "border-amber-500/40 bg-amber-500/5",     desc: "OSS gap covered by the drone's local chain (GP-#283). Chain integrity maintained during the gap. Documented but not relay-confirmed." },
  { cat: "Anomalous gap",           color: "text-red-400",     border: "border-red-500/40 bg-red-500/5",         desc: "Gap found at reconvergence that was not in MCP, not in any MAR, and not explained by OSS. Flagged for human review. This is the category that triggers investigation — the other three do not." },
];

export default function MissionAmendmentReceipt() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <VerticalSectorHero
        title="Mission Amendment Receipt"
        accentWord="Amendment"
        subtitle="Every in-flight mission change authorized and sealed before the re-route executes — no retroactive mission records"
        sector="Mission Ops Records"
        gp="GP-#301"
        pcm="PCM-CLXXXVIII"
        accent="amber"
        tags={["DoD JAG", "SOCOM", "BVLOS", "FAA AC 21-50", "ROE Authorization"]}
      />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10 pcm-panel-bg">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            MISSION AMENDMENT RECEIPT · GUARDIAN POSSE × NUCLEUS PCM
          </span>
          <div className="flex items-center gap-4">
            <Link href="/mission-coverage-plan" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">MCP →</Link>
            <Link href="/orbital-reconvergence" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">ORR →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: DoD ISR Operations / JTAC / Mission Commanders / Legal Review · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Mission Amendment Receipt</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            Mid-Flight Re-Route as a Legal Record — Pre-Authorization Before the New Gap Is Encountered
          </p>
          <div className="flex flex-wrap gap-6 text-[13px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-MAR-001</span>
            <span>GP-#301 MAR · PCM-CLXXXVIII</span>
            <span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">PREPARING FOR FILING</span>
            <span className="text-muted-foreground">BUILDS ON: MCP (GP-#297) · ORR (GP-#292)</span>
          </div>
          <div className="border border-primary/30 bg-primary/5 rounded p-4 mt-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-2">The timing that matters</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
              The MAR's legal value is entirely in its timestamp. If the mission commander signs the MAR before the drone enters the new coverage gap, the pre-authorization is proven. If the MAR is signed after — even one second after the gap began — it is post-hoc documentation, not pre-authorization. The MAR construction enforces this: the signed timestamp from the commander's hardware key is the binding evidence. The drone's ORR records exactly when the gap began. The review authority compares the two timestamps. The math speaks for itself.
            </p>
          </div>
        </div>

        {/* The problem */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — Why the MCP Alone Is Insufficient</div>
          <div className="space-y-2">
            {THE_PROBLEM.map(p => (
              <div key={p.issue} className="border border-border/60 rounded p-4">
                <div className="text-[13px] font-mono font-bold text-foreground mb-2">{p.issue}</div>
                <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{p.detail}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Construction */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§2 — MAR Construction (GP-#301 · PCM-CLXXXVIII)</div>
          <div className="space-y-2">
            {MAR_CONSTRUCTION.map((s, i) => (
              <div key={s.step} className="border border-border/60 rounded p-4 flex gap-4 items-start">
                <div className="w-6 h-6 rounded-full bg-primary/15 flex items-center justify-center text-[8px] font-mono font-bold text-primary shrink-0 mt-0.5">{i+1}</div>
                <div>
                  <div className="text-[13px] font-mono font-bold text-foreground mb-1">{s.step}</div>
                  <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{s.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Gap categories */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§3 — Gap Classification at Reconvergence</div>
          <p className="text-[13px] font-mono text-muted-foreground mb-4 leading-relaxed">With MCP + MAR, the reconvergence review has four gap categories instead of a binary covered/uncovered. Only the fourth triggers investigation.</p>
          <div className="space-y-1.5">
            {COVERAGE_CATEGORIES.map(c => (
              <div key={c.cat} className={`border rounded p-4 ${c.border}`}>
                <div className={`text-[13px] font-mono font-bold mb-1.5 ${c.color}`}>{c.cat}</div>
                <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{c.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Scenarios */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§4 — Amendment Scenarios</div>
          <div className="space-y-2">
            {SCENARIOS.map(s => (
              <div key={s.title} className="border border-border/60 rounded overflow-hidden">
                <div className="px-4 py-3 border-b border-border/60 bg-background">
                  <div className="text-[13px] font-mono font-bold text-foreground">{s.title}</div>
                  <p className="text-[8px] font-mono text-muted-foreground mt-0.5">{s.context}</p>
                </div>
                <div className="grid grid-cols-2 divide-x divide-border/40">
                  <div className="p-3">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1">Without MAR</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{s.without_mar}</p>
                  </div>
                  <div className="p-3">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1">With MAR</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{s.with_mar}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">The re-route isn't suspicious if it was commanded before the gap.</div>
          <p className="text-[13px] font-mono text-muted-foreground mb-5 leading-relaxed">
            The MAR workflow is integrated into the ground control station's mission management interface. Re-route initiation triggers an automatic MAR prompt — the commander signs and the MAR is transmitted in the same workflow as the re-route instruction. The overhead is under 10 seconds. The legal protection is permanent.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@guardianposse.com" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Mission Amendment Integration Brief
            </a>
            <Link href="/mission-coverage-plan" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">MCP (foundation) →</Link>
            <Link href="/orbital-reconvergence" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">ORR (reconvergence) →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[13px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-MAR-001 Rev A · 2026</div>
          <div>GP-#301 (MAR): preparing stage — not yet filed. "10 seconds overhead" is an estimate for the signing workflow; actual integration latency depends on GCS implementation. The MAR pre-authorization timing claim depends on the commander's hardware key timestamp accuracy — GPS-synchronized time is recommended.</div>
        </div>
      </div>
    </div>
  );
}
