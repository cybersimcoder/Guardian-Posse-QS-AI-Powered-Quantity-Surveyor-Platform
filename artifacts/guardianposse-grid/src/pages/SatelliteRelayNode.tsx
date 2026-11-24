/**
 * /satellite-relay-node
 * Satellite Relay Node — GP-#287 (ORC) · GP-#288 (LGP) · PCM-CLXXIV/CLXXV
 *
 * Extending the VeriGate chain through an orbital relay.
 * The Line-of-Sight window is the OSS gap for space.
 * TLE-anchored gap proof is the invention that makes it court-admissible.
 */
import { Link } from "wouter";
import { PageMeta } from '@/components/PageMeta';
import { Radio, Satellite, ShieldCheck, Globe, Clock, ArrowRight, AlertTriangle } from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";
import { VerticalSectorHero } from "@/components/VerticalSectorHero";

const INVENTIONS = [
  {
    id: "GP-#287",
    pcm: "PCM-CLXXIV",
    abbr: "ORC",
    name: "Orbital Relay CRTA",
    subtitle: "The satellite issues its own relay receipt — binding what it received, when, and from where",
    color: "text-cyan-400",
    border: "border-cyan-500/40",
    bg: "bg-cyan-500/6",
    icon: <Satellite className="w-6 h-6" />,
    construction: [
      "At LOS acquisition (drone enters satellite footprint), the satellite relay node issues an ORC-open receipt binding: the drone's WSV SRR chain head, the satellite's orbital position (TLE epoch + Keplerian elements at the moment), the LOS window start timestamp (GPS-derived), and the relay session nonce.",
      "During the LOS window, the satellite relays the drone's video stream to the ground collection node. The Nucleus-compressed stream hash is bound continuously into a satellite-side CRTA chain — identical structure to the ground relay in standard WSV.",
      "At LOS loss, the satellite issues an ORC-close receipt binding: last relayed frame hash, LOS window end timestamp, total frames relayed count, and a hash of the satellite's own relay log for the session.",
      "The ORC-open and ORC-close receipts form a relay session bracket. Any gap in the relayed video — dropped frames, injected frames, or time manipulation — is detectable against the relayed frame count and the SRR chain the satellite received.",
    ],
    prior_art_delta: "Existing SATCOM relay protocols (AEHF, WGS, Starlink) are transparent pipes — they make no cryptographic assertion about what they carried or when. ORC is the first construction in which the relay node itself issues a signed receipt binding its orbital position, LOS window, and relay content hash. The satellite becomes a witness, not just a pipe.",
    use: "Trans-oceanic ISR handoff where no ground relay is available. Arctic surveillance gaps. Denied-area drone operations. Any mission where the drone's OSS gap (GP-#283) coincides with a satellite LOS window — ORC bridges the two, proving the gap was covered by an anchored orbital relay.",
  },
  {
    id: "GP-#288",
    pcm: "PCM-CLXXV",
    abbr: "LGP",
    name: "LOS Gap Proof",
    subtitle: "Proving the satellite gap is physically consistent with published orbital mechanics — the TLE anchor",
    color: "text-violet-400",
    border: "border-violet-500/40",
    bg: "bg-violet-500/6",
    icon: <Globe className="w-6 h-6" />,
    construction: [
      "Between satellite LOS windows, the drone is on its OSS offline chain (GP-#283). The gap duration is determined by the satellite's orbital period and the drone's position — both governed by published physics.",
      "At reconvergence (next LOS window), the LGP computes the expected gap duration from the satellite's published Two-Line Element (TLE) set — publicly available via Space-Track.org or equivalent — and the drone's GPS position at OSS-open and OSS-close.",
      "The LGP receipt binds: the expected gap duration (from TLE + GPS calculation), the actual gap duration (from OSS timestamps), and the delta. A delta within the GPS timing uncertainty (±30 meters / ±100ns) is CONSISTENT. An anomalous delta — the gap is shorter than orbital mechanics permit, or longer than the next LOS window allows — flags potential time manipulation.",
      "The LGP is issued by the ground collection node at reconvergence. It does not require the satellite to be online — it uses only public TLE data and the timestamps in the ORC and OSS receipts.",
    ],
    prior_art_delta: "GPS time anchoring exists. TLE orbit prediction exists. No prior system cross-validates a cryptographic gap receipt against published orbital mechanics to detect time manipulation in a relay chain. LGP is the first construction that uses publicly verifiable orbital physics as an independent timing authority — the satellite's orbital position is not something an adversary can forge.",
    use: "Legal admissibility of satellite-relayed drone footage. LOAC review of missions where the chain passed through an orbital relay. Insurance and investigation proceedings where the gap duration is contested. Any system where the integrity of the relay window must be verifiable by a third party without access to classified infrastructure.",
  },
];

const ORBIT_TYPES = [
  { orbit: "LEO (400–2000km)", period: "~90–128 min", los_window: "8–12 min per pass", gap: "~78–116 min between passes", note: "Starlink, Iridium class. Short LOS windows; drone OSS carries the inter-pass gap. Multiple passes per mission for low-latitude operations." },
  { orbit: "MEO (2000–35786km)", period: "2–24 hours", los_window: "20–45 min per pass", gap: "Varies widely by constellation", note: "GPS constellation class. Longer windows but fewer passes. Better for slower-moving ground operations." },
  { orbit: "GEO (35786km)", period: "24 hours (geostationary)", los_window: "Continuous for ±70° latitude", gap: "None within coverage; polar blind spots", note: "AEHF/WGS class. No LOS gap for mid-latitude missions. ORC simplifies to a single session receipt. Polar coverage requires MEO/LEO supplement." },
  { orbit: "HEO (Molniya)", period: "12 hours", los_window: "8+ hours over polar regions", gap: "~4 hours", note: "Ideal for Arctic/polar ISR. Long dwell over high-latitude target area. LGP gap calculation uses Molniya TLE parameters." },
];

const COST_DRIVERS = [
  { driver: "AEHF satellite time reservation", current: "Persistent MILSATCOM reservation to maintain continuous ISR relay. AEHF bandwidth is allocated in advance — unused capacity is wasted.", wsv_fix: "ORC enables burst relay during LOS windows. OSS carries the inter-pass gaps. Satellite time is consumed only during actual relay events — not reserved continuously." },
  { driver: "Retasking delays for trans-oceanic ISR", current: "When a drone exits one satellite footprint and enters another, there is a coordination handoff between ground stations managing each satellite. Manual coordination introduces delay and chain-of-custody risk.", wsv_fix: "ORC receipts are satellite-issued, not ground-station-issued. Each satellite in the relay chain issues its own receipt. The ground collection node assembles the ORC chain at reconvergence — no real-time coordination required." },
  { driver: "Arctic / polar coverage with no ground relay", current: "No ground relay infrastructure above ~70° latitude. Drone ISR in Arctic regions has no relay path. Footage is stored onboard and physically retrieved.", wsv_fix: "Molniya/HEO constellation provides ORC relay during 8+ hour dwell windows. OSS carries the 4-hour inter-pass gap. Continuous cryptographic chain of custody without physical retrieval." },
];

export default function SatelliteRelayNode() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageMeta
        title="Satellite Relay Node — Orbital VeriGate Chain | Guardian Posse™"
        description="Guardian Posse Satellite Relay Node: TLE-anchored gap proof, orbital reconvergence receipt, observed-dark attestation, and VeriGate chain-of-custody through LEO/GEO relay hops. GP-#287–#288, PCM-CLXXIV/CLXXV."
        path="/satellite-relay-node"
      />
      <AIGovAmbient />

      <VerticalSectorHero
        title="Satellite Relay Node"
        accentWord="Relay"
        subtitle="The orbital chain of custody — VeriGate receipts from the drone, through the satellite, to the ground collection node"
        sector="Space & Satellite"
        gp="GP-#287 · GP-#288"
        pcm="PCM-CLXXIV · PCM-CLXXV"
        accent="cyan"
        tags={["DoD MILSATCOM", "NRO", "USSF", "Trans-Oceanic ISR", "TLE-Anchored Gap Proof"]}
      />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10 pcm-panel-bg">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            SATELLITE RELAY NODE · GUARDIAN POSSE × NUCLEUS PCM
          </span>
          <div className="flex items-center gap-4">
            <Link href="/wsv-continuity" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">WSV →</Link>
            <Link href="/vr-frame-anchor" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">VFA →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: DoD MILSATCOM / NRO / USSF / Trans-Oceanic ISR · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Satellite Relay Node</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            The Orbital Chain of Custody — VeriGate Receipts From the Drone, Through the Satellite, to the Ground Collection Node
          </p>
          <div className="flex flex-wrap gap-6 text-[13px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-SRN-001</span>
            <span>GP-#287 ORC · PCM-CLXXIV</span>
            <span>GP-#288 LGP · PCM-CLXXV</span>
            <span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">PREPARING FOR FILING</span>
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mt-3 leading-relaxed">
            The WSV Continuity Protocol (GP-#282/283/284) extends the VeriGate chain through ground relay handoffs and air-gap gaps. The drone's Offline Swarm Segment (OSS) covers the inter-pass gaps between satellite LOS windows. What the WSV chain does not include is a receipt from the satellite relay itself — the satellite is currently a transparent pipe. The Orbital Relay CRTA (ORC, GP-#287) makes the satellite a witness. The LOS Gap Proof (LGP, GP-#288) uses publicly available orbital mechanics (TLE data) to verify the gap duration is physically plausible — the satellite's orbital position is the one thing an adversary cannot forge.
          </p>
        </div>

        {/* The LOS window problem */}
        <div className="mb-12">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — The LOS Window Problem</div>
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="border border-red-500/50 bg-red-500/5 rounded p-4">
              <div className="text-[8px] font-mono uppercase tracking-widest text-red-400 mb-2">Without orbital receipts</div>
              <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
                The drone's OSS chain covers the inter-pass gap. But the satellite relay window itself is unwitnessed — the satellite received frames and forwarded them, but issued no receipt. A sophisticated adversary with satellite access could inject frames during the relay window without detection.
              </p>
            </div>
            <div className="border border-emerald-500/50 bg-emerald-500/5 rounded p-4">
              <div className="text-[8px] font-mono uppercase tracking-widest text-emerald-400 mb-2">With ORC + LGP</div>
              <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
                ORC makes the satellite a witness — it issues a signed relay receipt binding what it received and when. LGP cross-validates the gap duration against public TLE data — the orbital physics are the timing authority no adversary can manipulate.
              </p>
            </div>
          </div>

          {/* Orbit type table */}
          <div className="border border-border/60 rounded overflow-hidden">
            <div className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground px-4 py-2 border-b border-border/60 bg-primary/5">Orbit class characteristics — LOS windows and gap durations</div>
            {ORBIT_TYPES.map(o => (
              <div key={o.orbit} className="grid grid-cols-5 px-4 py-3 border-b border-border/40 last:border-0 items-start gap-2">
                <div className="text-[13px] font-mono font-bold text-foreground">{o.orbit}</div>
                <div className="text-[8px] font-mono text-muted-foreground">{o.period}</div>
                <div className="text-[8px] font-mono text-primary">{o.los_window}</div>
                <div className="text-[8px] font-mono text-amber-400/80">{o.gap}</div>
                <div className="text-[8px] font-mono text-muted-foreground leading-snug">{o.note}</div>
              </div>
            ))}
          </div>
        </div>

        {/* PCM Innovation Squares */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-5">
            <div className="h-px flex-1 bg-gradient-to-r from-transparent to-border/30" />
            <span className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground">GP Inventions</span>
            <div className="h-px flex-1 bg-gradient-to-l from-transparent to-border/30" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                <div className="pt-2 border-t border-white/8">
                  <p className="text-[13px] text-muted-foreground leading-relaxed line-clamp-3">{inv.prior_art_delta}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Two inventions */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§2 — The Two Inventions</div>
          <div className="space-y-3">
            {INVENTIONS.map(inv => (
              <div key={inv.id} className={`border rounded overflow-hidden ${inv.border}`}>
                <div className={`px-5 py-4 border-b border-white/10 ${inv.bg}`}>
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className={`text-[13px] font-mono font-bold ${inv.color}`}>{inv.id}</span>
                    <span className="text-[13px] font-mono text-muted-foreground">{inv.pcm}</span>
                    <span className="text-[7px] font-mono uppercase tracking-widest border border-amber-500/40 text-amber-400 px-1.5 py-0.5 rounded">preparing</span>
                  </div>
                  <div className="text-[13px] font-mono font-bold text-foreground">{inv.abbr} — {inv.name}</div>
                  <div className="text-[13px] font-mono text-muted-foreground mt-0.5">{inv.subtitle}</div>
                </div>
                <div className="px-5 py-4 space-y-4">
                  <div>
                    <div className="text-[8px] font-mono uppercase tracking-widest text-emerald-400 mb-2">Construction</div>
                    <div className="space-y-2">
                      {inv.construction.map((s, i) => (
                        <div key={i} className="flex gap-3 items-start">
                          <span className="text-[8px] font-mono font-bold text-primary/60 w-4 shrink-0 mt-0.5">{i+1}.</span>
                          <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{s}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="border-l-2 border-primary/30 pl-3">
                    <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-1">Prior art delta</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{inv.prior_art_delta}</p>
                  </div>
                  <div>
                    <div className="text-[8px] font-mono uppercase tracking-widest text-sky-400 mb-1">Use cases</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{inv.use}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Cost drivers */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§3 — Government Cost Drivers Addressed</div>
          <div className="space-y-2">
            {COST_DRIVERS.map(c => (
              <div key={c.driver} className="border border-border/60 rounded overflow-hidden">
                <div className="px-4 py-2 border-b border-border/60 bg-background">
                  <span className="text-[13px] font-mono font-bold text-foreground">{c.driver}</span>
                </div>
                <div className="grid grid-cols-2 divide-x divide-border/40">
                  <div className="p-4">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1">Current</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{c.current}</p>
                  </div>
                  <div className="p-4">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1">ORC + LGP answer</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{c.wsv_fix}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* How ORC fits the full chain */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">§4 — Position in the Full Chain</div>
          <div className="flex flex-wrap items-center gap-1">
            {[
              { l: "Drone (CRTA-E)", c: "text-emerald-400" },
              { l: "→" }, { l: "OSS gap", c: "text-emerald-400" },
              { l: "→" }, { l: "ORC relay window ← NEW", c: "text-primary font-bold" },
              { l: "→" }, { l: "LGP gap proof ← NEW", c: "text-primary font-bold" },
              { l: "→" }, { l: "SRR merge", c: "text-emerald-400" },
              { l: "→" }, { l: "VFA render", c: "text-amber-400" },
              { l: "→" }, { l: "OTR decision", c: "text-amber-400" },
              { l: "→" }, { l: "PEP admission", c: "text-sky-400" },
            ].map((n, i) => <span key={i} className={`text-[13px] font-mono ${n.c ?? "text-muted-foreground"}`}>{n.l}</span>)}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">The satellite has always been a pipe. Now it's a witness.</div>
          <p className="text-[13px] font-mono text-muted-foreground mb-5 leading-relaxed">
            ORC deploys as a software agent on the satellite's onboard compute. For commercial constellations (Starlink, Iridium NEXT), the relay agent integrates at the ground segment's routing layer — the satellite hardware does not require modification. For MILSATCOM programs, ORC can be provisioned as a hosted payload software capability.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@guardianposse.com" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Constellation Integration Scope
            </a>
            <Link href="/wsv-continuity" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">WSV Foundation →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[13px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-SRN-001 Rev A · 2026</div>
          <div>GP-#287 (ORC), GP-#288 (LGP): preparing stage — not yet filed. TLE data references Space-Track.org (18 SDS public catalog). AEHF/WGS are programs of record of the United States Space Force — no affiliation implied. Nucleus SDK integration is pending handoff (awaiting AB SDK).</div>
        </div>
      </div>
    </div>
  );
}
