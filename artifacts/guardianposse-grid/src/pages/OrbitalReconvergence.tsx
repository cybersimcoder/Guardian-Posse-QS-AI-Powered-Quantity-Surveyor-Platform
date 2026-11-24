/**
 * /orbital-reconvergence
 * Orbital Reconvergence Receipt (ORR) — GP-#292 · PCM-CLXXIX
 * Orbital Coverage Assertion (OCA) — GP-#293 · PCM-CLXXX
 *
 * Trans-oceanic missions cross multiple satellite footprints.
 * Each satellite issues an ORC. The collection node merges N orbital relay chains.
 * OCA proves the constellation provided continuous coverage — using public TLE data.
 */
import { Link } from "wouter";
import { Satellite, Globe, ShieldCheck, Clock, ArrowRight, CheckCircle2, Map } from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";
import { VerticalSectorHero } from "@/components/VerticalSectorHero";

const INVENTIONS = [
  {
    id: "GP-#292",
    pcm: "PCM-CLXXIX",
    abbr: "ORR",
    name: "Orbital Reconvergence Receipt",
    subtitle: "N satellites relay the same drone mission — the collection node merges their ORC chains into one proof",
    color: "text-emerald-400",
    border: "border-emerald-500/40",
    bg: "bg-emerald-500/6",
    icon: <CheckCircle2 className="w-6 h-6" />,
    problem: "A Reaper drone on a 24-hour ISR mission over the Pacific crosses the footprints of multiple LEO satellite passes. Each pass issues an ORC (GP-#287). Between passes, the drone is on OSS (GP-#283). At mission end, the collection node has: N ORC receipts, N-1 OSS gaps, and a continuous drone CRTA-E chain. These need to be merged into a single mission receipt — not a list, a Merkle-merged proof with a single verifiable root.",
    construction: [
      "The ORR is issued by the ground collection node at mission end (or at a designated merge checkpoint for long missions). It receives all N ORC chains from the participating satellites and all M OSS gap receipts from the drone.",
      "The ORR Merkle tree is constructed over the alternating sequence: [ORC-1 close head] → [OSS-1 open/close] → [ORC-2 close head] → [OSS-2 open/close] → … → [ORC-N close head]. The sequence is ordered by timestamp — the tree structure proves the temporal ordering of relay events.",
      "The ORR root binds: all N ORC chain heads, all M OSS gap receipts, the mission start and end timestamps, and the drone's CRTA-E chain head at mission end. A single ORR root hash covers the entire multi-satellite relay history.",
      "For missions crossing multiple satellite operators (e.g., Starlink pass then WGS pass then Iridium pass), each satellite operator's ORC is verified against their published hardware key before inclusion in the ORR tree. The ORR explicitly records which satellites participated — the relay path is auditable.",
    ],
    prior_art_delta: "Existing MILSATCOM handoff protocols (AEHF OTAR, WGS managed access) record relay events in operational logs. No prior construction merges N multi-operator satellite relay receipts into a cryptographic Merkle tree with a single verifiable root and explicit temporal ordering. The ORR is the multi-satellite equivalent of the WSV SRR (GP-#284).",
    use: "Any ISR mission longer than a single satellite pass (~8-12 minutes for LEO). Trans-oceanic drone operations. Classified multi-satellite relay missions where the relay path itself is sensitive and must be provable to cleared reviewers (using RCV, GP-#291) without exposing orbital parameters.",
  },
  {
    id: "GP-#293",
    pcm: "PCM-CLXXX",
    abbr: "OCA",
    name: "Orbital Coverage Assertion",
    subtitle: "Using published TLE data to prove the satellite constellation provided continuous coverage over the entire mission — no unrelayed gap",
    color: "text-sky-400",
    border: "border-sky-500/40",
    bg: "bg-sky-500/6",
    icon: <Map className="w-6 h-6" />,
    problem: "The ORR proves the relay events that occurred. But an adversary could claim: 'there was a gap in the relay window when no satellite was overhead — footage from that period could have been inserted without detection.' The OCA answers this with publicly verifiable orbital mechanics: given the drone's GPS track and the constellation's published TLE data, compute the minimum relay gap anywhere in the mission. If that minimum gap is within the OSS window (GP-#283 proves the drone maintained its local chain during gaps), coverage is continuous and verifiable.",
    construction: [
      "The OCA is computed by the ground collection node alongside the ORR. It takes: the drone's GPS track (from the CRTA-E chain), the participating constellation's published TLE data (fetched from Space-Track.org or equivalent at mission time), and the mission timestamp window.",
      "For each point in the drone's track and each timestamp in the mission window, the OCA computes the expected LOS window from the nearest satellite in the constellation. The computation uses standard orbital mechanics (SGP4 propagator applied to TLEs) — the same algorithm used by Space-Track.org for public orbit prediction.",
      "The OCA asserts: 'At no point during the mission was the drone more than T minutes from either an active ORC relay window or an OSS local chain window.' Where T is the maximum computed gap. If T ≤ the longest OSS window in the ORR, coverage is asserted as continuous.",
      "The OCA receipt binds: the TLE epoch used, the SGP4 computation result (maximum gap T), the drone GPS track hash, and the assertion result (continuous / gap at [timestamp] of [duration]). The TLE data used is public — any third party can replicate the OCA computation independently.",
    ],
    prior_art_delta: "LOS prediction from TLE data is standard practice. No prior construction uses LOS prediction as an input to a cryptographic coverage assertion receipt, cross-validated against actual relay event timestamps. The OCA is the first construction that uses public orbital mechanics as a third-party verifiable coverage proof for an ISR relay chain.",
    use: "Legal admissibility of footage from multi-satellite relayed missions. Defense against 'gap injection' attacks — proving no unrelayed window existed during which foreign frames could have been inserted. Operational coverage planning: pre-mission OCA computation identifies coverage gaps before the drone departs.",
  },
];

const CONSTELLATIONS = [
  { name: "Starlink",      orbit: "LEO ~550km",  coverage: "Near-global above 55°S", pass_duration: "~6-8 min", density: "~4,400 active sats", orc_notes: "Commercial. ORC deploys at Starlink ground segment routing layer. High revisit rate reduces OSS gap requirements." },
  { name: "Iridium NEXT",  orbit: "LEO 780km",   coverage: "True polar (90° coverage)", pass_duration: "~10 min", density: "66 active sats", orc_notes: "Commercial. Only LEO constellation with true polar coverage — critical for Arctic ISR. L-band, high latency but high penetration." },
  { name: "WGS (Wideband Global SATCOM)", orbit: "GEO 35,786km", coverage: "±70° latitude", pass_duration: "Continuous", density: "10 operational sats", orc_notes: "MILSATCOM. ORC provisioned as hosted payload software. Continuous LOS eliminates OSS requirement at mid-latitudes." },
  { name: "AEHF",          orbit: "GEO 35,786km", coverage: "Near-global", pass_duration: "Continuous", density: "5 operational sats", orc_notes: "MILSATCOM / SHF. Highest survivability. ORC provisioned at AFSCN ground terminal. Jam-resistant." },
  { name: "SDA Tranche 1", orbit: "LEO 1000km",  coverage: "55°N–55°S", pass_duration: "~12-14 min", density: "In deployment", orc_notes: "DoD/Space Force. Purpose-built for TAC/ISR connectivity. ORC aligns with SDA's JADC2 data standards." },
];

const MISSION_PROFILES = [
  { mission: "Trans-Pacific Reaper mission (30+ hours)", path: "Guam → Western Pacific → Korea", sats: "WGS + Iridium (polar backup)", oss_gaps: "~12 per 30hr mission (WGS continuous, Iridium fills polar gaps)", orr: "ORR merges WGS chain + Iridium supplements. OCA computes zero unrelayed gaps — WGS is geostationary." },
  { mission: "Arctic patrol — no ground relay available", path: "Alaska → Arctic Ocean → Svalbard", sats: "Iridium NEXT (polar coverage)", oss_gaps: "None — Iridium provides continuous polar coverage", orr: "ORR covers single constellation. OCA uses Iridium TLE to verify continuous polar coverage." },
  { mission: "BVLOS commercial flight — Trans-Atlantic UAV", path: "Newfoundland → Azores → Portugal", sats: "Starlink (commercial, ORC at ground segment)", oss_gaps: "~3 per 8hr crossing (Starlink density reduces gaps significantly)", orr: "ORR merges N Starlink pass chains. OCA uses published Starlink TLE from Space-Track.org." },
];

export default function OrbitalReconvergence() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <VerticalSectorHero
        title="Orbital Reconvergence"
        accentWord="Reconvergence"
        subtitle="Cryptographic chain continuity after orbital comm blackout — N-satellite merge with TLE-anchored gap proof"
        sector="Space & Satellite"
        gp="GP-#292 · GP-#293"
        pcm="PCM-CLXXIX · PCM-CLXXX"
        accent="violet"
        tags={["USSF", "MILSATCOM", "NRO", "Trans-Oceanic ISR", "TLE Verification"]}
      />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10 pcm-panel-bg">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            ORBITAL RECONVERGENCE · GUARDIAN POSSE
          </span>
          <div className="flex items-center gap-4">
            <Link href="/satellite-relay-node" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Satellite Relay →</Link>
            <Link href="/wsv-continuity"       className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">WSV →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: USSF / MILSATCOM / NRO / Trans-Oceanic ISR Operations · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Orbital Reconvergence</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            Multi-Satellite Chain Merge and Coverage Assertion — When the Drone Outlasts One Satellite Pass
          </p>
          <div className="flex flex-wrap gap-6 text-[13px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-ORC-001</span>
            <span>GP-#292 ORR · PCM-CLXXIX</span>
            <span>GP-#293 OCA · PCM-CLXXX</span>
            <span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">PREPARING FOR FILING</span>
            <span className="text-muted-foreground">BUILDS ON: Satellite Relay Node (GP-#287/288)</span>
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mt-3 leading-relaxed">
            The Satellite Relay Node (GP-#287/288) covers a single satellite pass. A 24-hour Reaper mission crosses dozens of satellite footprints. Each pass issues an ORC. The drone fills the inter-pass gaps with OSS. At mission end, the collection node has N ORC chains and M gap receipts. The Orbital Reconvergence Receipt (ORR, GP-#292) merges these into a single cryptographic Merkle root. The Orbital Coverage Assertion (OCA, GP-#293) then uses the constellation's published TLE data to prove no unrelayed gap existed anywhere in the mission — an adversary cannot insert frames because every potential gap is accounted for by publicly verifiable orbital mechanics.
          </p>
        </div>

        {/* The multi-satellite problem */}
        <div className="mb-12">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — The Multi-Satellite Seam Problem</div>
          <div className="space-y-0.5 mb-5">
            {[
              { t: "00:00", event: "Mission start — ORC-1 opens (WGS pass begins)", type: "relay" },
              { t: "02:18", event: "ORC-1 closes — drone enters OSS-1 (WGS footprint edge)", type: "gap" },
              { t: "02:31", event: "ORC-2 opens (Iridium pass acquired)", type: "relay" },
              { t: "02:42", event: "ORC-2 closes — drone enters OSS-2", type: "gap" },
              { t: "03:15", event: "ORC-3 opens (next Starlink pass)", type: "relay" },
              { t: "...",   event: "Mission continues — N more passes, M more OSS gaps", type: "cont" },
              { t: "24:00", event: "Mission end — ORR merges all N ORC chains + M OSS receipts", type: "merge" },
            ].map(r => (
              <div key={r.t} className={`flex items-center gap-3 px-4 py-2 rounded border ${r.type === "relay" ? "border-emerald-500/40 bg-emerald-500/5" : r.type === "gap" ? "border-amber-500/40 bg-amber-500/5" : r.type === "merge" ? "border-primary/30 bg-primary/5" : "border-border/30"}`}>
                <span className={`text-[13px] font-mono font-bold w-10 shrink-0 ${r.type === "relay" ? "text-emerald-400" : r.type === "gap" ? "text-amber-400" : r.type === "merge" ? "text-primary" : "text-muted-foreground"}`}>{r.t}</span>
                <span className="text-[13px] font-mono text-muted-foreground">{r.event}</span>
                <span className={`ml-auto text-[7px] font-mono uppercase tracking-widest border rounded px-1.5 py-0.5 ${r.type === "relay" ? "border-emerald-500/40 text-emerald-400" : r.type === "gap" ? "border-amber-500/40 text-amber-400" : r.type === "merge" ? "border-primary/40 text-primary" : "border-border/40 text-muted-foreground"}`}>
                  {r.type === "relay" ? "ORC" : r.type === "gap" ? "OSS" : r.type === "merge" ? "ORR" : "..."}
                </span>
              </div>
            ))}
          </div>
          <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
            Without ORR, the collection node has a list of receipts in no cryptographic relationship to each other. An adversary could claim receipts were reordered, substituted, or fabricated. ORR puts them all in a Merkle tree with a single root — the temporal ordering is proven and the set is complete.
          </p>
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
                    <div className="text-[8px] font-mono uppercase tracking-widest text-amber-400 mb-1">The problem it closes</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{inv.problem}</p>
                  </div>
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

        {/* Constellation support */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">§3 — Constellation Support and ORC Deployment Path</div>
          <div className="border border-border/60 rounded overflow-hidden">
            <div className="grid grid-cols-5 text-[8px] font-mono uppercase tracking-widest text-muted-foreground px-4 py-2 border-b border-border/60 bg-primary/5">
              <span>Constellation</span><span>Orbit</span><span>Coverage</span><span>Pass duration</span><span>ORC deployment</span>
            </div>
            {CONSTELLATIONS.map(c => (
              <div key={c.name} className="grid grid-cols-5 px-4 py-3 border-b border-border/40 last:border-0 items-start gap-2">
                <div className="text-[13px] font-mono font-bold text-foreground">{c.name}</div>
                <div className="text-[8px] font-mono text-muted-foreground">{c.orbit}</div>
                <div className="text-[8px] font-mono text-muted-foreground">{c.coverage}</div>
                <div className="text-[8px] font-mono text-primary">{c.pass_duration}</div>
                <div className="text-[8px] font-mono text-muted-foreground leading-snug">{c.orc_notes}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Mission profiles */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§4 — Mission Profiles</div>
          <div className="space-y-2">
            {MISSION_PROFILES.map(m => (
              <div key={m.mission} className="border border-border/60 rounded p-4">
                <div className="flex items-start gap-2 mb-2">
                  <Globe className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[13px] font-mono font-bold text-foreground">{m.mission}</div>
                    <div className="text-[8px] font-mono text-muted-foreground">{m.path} · {m.sats}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 mt-2">
                  <div>
                    <div className="text-[7px] font-mono uppercase tracking-widest text-amber-400 mb-1">OSS gaps</div>
                    <p className="text-[13px] font-mono text-muted-foreground">{m.oss_gaps}</p>
                  </div>
                  <div>
                    <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1">ORR + OCA result</div>
                    <p className="text-[13px] font-mono text-muted-foreground">{m.orr}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">The constellation is the witness. The TLE data is the proof.</div>
          <p className="text-[13px] font-mono text-muted-foreground mb-5 leading-relaxed">
            ORR and OCA are computed at the ground collection node using only public TLE data and the ORC/OSS receipts from the mission. No access to classified satellite parameters is required. Any third party with access to Space-Track.org can replicate the OCA computation independently — the coverage assertion is publicly verifiable.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@guardianposse.com" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Constellation Integration Scope
            </a>
            <Link href="/satellite-relay-node" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Satellite Relay (ORC) →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[13px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-ORC-001 Rev A · 2026</div>
          <div>GP-#292 (ORR), GP-#293 (OCA): preparing stage — not yet filed. TLE data references Space-Track.org (CSpOC, USSF). SGP4 propagator is a standard, publicly documented algorithm. MILSATCOM constellation references (WGS, AEHF, SDA) are programs of record of USSF — no affiliation implied. Starlink/Iridium are commercial entities — no partnership implied.</div>
        </div>
      </div>
    </div>
  );
}
