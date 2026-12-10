/**
 * /maritime-mesh-relay
 * Maritime Mesh Relay — GP-#289 (VRC) · GP-#290 (SCR) · PCM-CLXXVI/CLXXVII
 *
 * Vessel-to-vessel-to-shore ISR video chain of custody.
 * The dynamic mesh topology: vessels move, buoys are fixed, the relay map is live.
 * Different from MaritimeChain.tsx (MARPOL compliance) — this is maritime ISR video.
 */
import { Link } from "wouter";
import { Anchor, Radio, ShieldCheck, Waves, ArrowRight, Globe, MapPin } from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";
import { VerticalSectorHero } from "@/components/VerticalSectorHero";

const INVENTIONS = [
  {
    id: "GP-#289",
    pcm: "PCM-CLXXVI",
    abbr: "VRC",
    name: "Vessel Relay CRTA",
    subtitle: "Each vessel in the mesh issues a relay receipt — binding its position, heading, and the segment it carried",
    construction: [
      "When a vessel accepts a relay segment from an upstream node (UAV, buoy, or another vessel), it issues a VRC-accept receipt binding: the upstream node's last chain head, the vessel's GPS position and heading at accept time, and the relay session nonce. Position and heading are included because the vessel is moving — the relay topology is dynamic, and the receipt proves which vessel was geometrically capable of receiving the segment.",
      "The vessel relays the stream toward the shore collection node, maintaining a vessel-side CRTA chain for the segment it carries — identical to standard WSV relay. If the vessel loses contact with an upstream source during relay (common in maritime RF conditions), it issues a VRC-gap receipt identical in structure to OSS (GP-#283) — the vessel continues its local chain during the RF gap.",
      "When the vessel passes the segment downstream (to another vessel, a shore station, or a satellite relay), it issues a VRC-close receipt binding: the last relayed frame hash, the downstream node identity, the vessel's GPS position at handoff, and the elapsed relay duration.",
      "The VRC receipt chain for a vessel segment includes position telemetry — the vessel's geometry during relay is part of the record. A segment cannot be attributed to a vessel that was not in RF range of its source: the geometry is verifiable against AIS (Automatic Identification System) position logs, which are independently published.",
    ],
    prior_art_delta: "Existing maritime data relay protocols (SATCOM, LTE maritime, HF) are transparent pipes with no vessel-issued relay receipts. The AIS cross-validation — using publicly available vessel position data as an independent geometry check — is novel. No prior construction requires the relay node to assert its physical position as part of the receipt.",
    use: "USCG maritime domain awareness — proving chain of custody for UAV footage relayed through cutter vessels. Navy MQ-4C Triton relay through surface vessels. CBP maritime interdiction — vessel crew testimony about what their ISR feed showed is anchored by VRC receipts.",
  },
  {
    id: "GP-#290",
    pcm: "PCM-CLXXVII",
    abbr: "SCR",
    name: "Shore Reconvergence Receipt",
    subtitle: "N vessel chains merge at the shore collection node — proving complete maritime coverage with no unattributed temporal or geographic gaps",
    construction: [
      "The shore collection node receives VRC chains from N vessels and fixed buoys. It builds a geographic coverage map: for each point in the maritime patrol zone and each timestamp in the patrol window, exactly one relay node is the authoritative carrier of the corresponding video segment.",
      "The SCR Merkle tree is constructed over the N VRC chain heads — identical structure to the WSV SRR (GP-#284) but with an additional geographic dimension. The SCR root binds: all N chain heads, the patrol zone boundary (GPS polygon), the patrol window timestamps, and a coverage completeness assertion: no point-time pair in the zone is unattributed.",
      "AIS cross-validation is embedded in the SCR: the shore node fetches the published AIS position logs for each vessel in the VRC chains and verifies the vessel positions in the VRC receipts are consistent with the AIS record. AIS data is independently logged by maritime authorities (USCG, IMO) — the shore node is not the only source of position truth.",
      "The SCR is signed by the shore collection node's hardware key and triggers automatic PEP admissibility bundle generation — the maritime footage is court-ready from the dock, not the courthouse.",
    ],
    prior_art_delta: "Maritime surveillance systems (CUAS, AIS, VMS) produce position and detection logs, but no single construction merges N relay chains into a cryptographic coverage completeness proof with independent AIS cross-validation. SCR is the first maritime relay convergence protocol with geographic coverage assertion.",
    use: "USCG evidence submission for maritime drug interdiction and illegal fishing prosecution. Navy theater maritime surveillance with AIS-verified chain of custody. Port state control enforcement — proving what a patrol aircraft or cutter observed during a specific zone patrol.",
  },
];

const TOPOLOGY_NODES = [
  { type: "Fixed sensor buoy",    role: "Capture node",       chain: "VeriGate CRTA-E",    note: "Stationary. Acts like a body cam — single writer, known position. Standard WSV chain origin." },
  { type: "Maritime UAV (drone)", role: "Capture + relay",    chain: "VeriGate CRTA-E + HCR", note: "Airborne. Carries its own VeriGate chain, hands off to vessel relay via HCR." },
  { type: "Coast Guard Cutter",   role: "Relay node",         chain: "VRC",                note: "Moving vessel. Issues VRC receipts with position telemetry. AIS-verifiable geometry." },
  { type: "Commercial vessel",    role: "Relay node (AIS-verified)", chain: "VRC",         note: "AIS-enrolled. Position is publicly logged. VRC geometry cross-validated against AIS." },
  { type: "Shore station",        role: "Collection node",    chain: "SCR",                note: "Fixed. Receives all VRC chains. Issues SCR Merkle root. Triggers PEP bundle." },
  { type: "Satellite pass",       role: "Optional relay",     chain: "ORC (GP-#287)",      note: "When vessel-to-shore RF is not available. ORC bridges satellite gap to SCR." },
];

const MARITIME_SCENARIOS = [
  {
    scenario: "Drug interdiction evidence chain",
    org: "U.S. Coast Guard + DEA",
    chain: "Maritime UAV captures approach of suspect vessel. Footage relays through a Cutter via VRC to shore via SCR. At prosecution: VRC proves the Cutter was in the relay path (AIS-verified), SCR proves no frames were dropped between capture and shore.",
    standard: "21 USC 955a (Maritime Drug Law Enforcement Act) / FRE 901 foundation",
  },
  {
    scenario: "Illegal fishing patrol — EEZ enforcement",
    org: "NOAA Fisheries / USCG",
    chain: "MQ-9B SkyGuardian patrol over the EEZ relays through buoy mesh to shore. SCR proves continuous coverage of the patrol zone — no unattributed temporal gap in which a fishing vessel could have transited undetected. The geographic coverage completeness assertion is the key evidence.",
    standard: "Magnuson-Stevens Act (16 USC 1857) / UNCLOS Art. 73 enforcement",
  },
  {
    scenario: "Port security — pre-entry inspection",
    org: "CBP / Port State Control",
    chain: "Approaching vessel's hull and deck are filmed by a maritime UAV. VRC relay through shore station to CBP evidence store. At any subsequent inspection dispute, the SCR proves what was observed during the approach — before the vessel entered port waters.",
    standard: "33 USC 1228 (Port Security) / ISPS Code",
  },
  {
    scenario: "SAR after-action — proving coverage",
    org: "USCG Search and Rescue",
    chain: "Multi-cutter SAR operation with multiple UAVs. After a fatality, the SCR proves which grid squares were covered, when, and by which relay node. Removes the reconstruction problem from SAR reviews.",
    standard: "14 USC 521 (Search and Rescue) / IAMSAR Manual",
  },
];

export default function MaritimeMeshRelay() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <VerticalSectorHero
        title="Maritime Mesh Relay"
        accentWord="Mesh"
        subtitle="Every relay hop receipted across the vessel mesh — no custody gap at sea"
        sector="Maritime & Naval"
        gp="GP-#289 · GP-#290"
        pcm="PCM-CLXXVI · PCM-CLXXVII"
        accent="cyan"
        tags={["USCG", "CBP Maritime", "NOAA Fisheries", "Navy MDA", "ISR Video Chain"]}
      />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10 pcm-panel-bg">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            MARITIME MESH RELAY · GUARDIAN POSSE × NUCLEUS PCM
          </span>
          <div className="flex items-center gap-4">
            <Link href="/wsv-continuity"        className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">WSV →</Link>
            <Link href="/satellite-relay-node"  className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Satellite →</Link>
            <Link href="/precision-evidence-protocol" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">PEP →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: USCG / CBP Maritime / NOAA Fisheries / Navy MDA · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Maritime Mesh Relay</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            Vessel-to-Vessel-to-Shore ISR Video with AIS-Verified Chain of Custody — The Dynamic Mesh Topology
          </p>
          <div className="flex flex-wrap gap-6 text-[13px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-MMR-001</span>
            <span>GP-#289 VRC · PCM-CLXXVI</span>
            <span>GP-#290 SCR · PCM-CLXXVII</span>
            <span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">PREPARING FOR FILING</span>
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mt-3 leading-relaxed">
            The WSV Continuity Protocol assumes a known relay topology — drone handoffs along a planned route. Maritime operations have no fixed relay infrastructure: vessels move, buoys are sparse, and RF conditions change constantly. The Maritime Mesh Relay adds two inventions to the VeriGate chain: the Vessel Relay CRTA (VRC, GP-#289) — in which each vessel asserts its position as part of its relay receipt, cross-validated against publicly logged AIS data — and the Shore Reconvergence Receipt (SCR, GP-#290), which merges N vessel chains into a geographic coverage completeness proof. Note: the existing MaritimeChain (GP-#198–#203) covers MARPOL compliance and oil record integrity — a separate problem on the same vessels.
          </p>
        </div>

        {/* Why maritime topology is different */}
        <div className="mb-12">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — Why Maritime Topology Breaks the Standard WSV Chain</div>
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="border border-amber-500/50 bg-amber-500/5 rounded p-4">
              <div className="text-[8px] font-mono uppercase tracking-widest text-amber-400 mb-2">WSV assumption</div>
              <div className="space-y-1.5">
                {["Relay nodes are at known fixed positions", "Handoff topology is planned before the mission", "Relay path is static during the mission", "SRR covers N drones, not N relay nodes"].map(s => (
                  <div key={s} className="flex gap-2 items-start text-[13px] font-mono text-muted-foreground">
                    <span className="text-amber-400 shrink-0">·</span>{s}
                  </div>
                ))}
              </div>
            </div>
            <div className="border border-red-500/50 bg-red-500/5 rounded p-4">
              <div className="text-[8px] font-mono uppercase tracking-widest text-red-400 mb-2">Maritime reality</div>
              <div className="space-y-1.5">
                {["Relay vessels move — position changes every second", "Cutters are re-tasked mid-patrol without notice", "RF conditions determine the actual relay path dynamically", "Buoys are fixed but sparse — vessels bridge the gaps"].map(s => (
                  <div key={s} className="flex gap-2 items-start text-[13px] font-mono text-muted-foreground">
                    <span className="text-red-400 shrink-0">·</span>{s}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="border border-primary/30 bg-primary/5 rounded p-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-2">The AIS insight</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
              The geometry problem has a public solution: every AIS-enrolled vessel broadcasts its position continuously and that data is independently logged by maritime authorities. VRC uses the vessel's asserted GPS position in the relay receipt and the SCR cross-validates it against the public AIS log. The relay path is not just claimed — it is geometrically verifiable by any third party with access to public AIS data.
            </p>
          </div>
        </div>

        {/* Topology nodes */}
        <div className="mb-12">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">§2 — Mesh Node Types and Chain Roles</div>
          <div className="border border-border/60 rounded overflow-hidden">
            <div className="grid grid-cols-4 text-[8px] font-mono uppercase tracking-widest text-muted-foreground px-4 py-2 border-b border-border/60 bg-primary/5">
              <span>Node type</span><span>Role</span><span>Chain</span><span>Notes</span>
            </div>
            {TOPOLOGY_NODES.map(n => (
              <div key={n.type} className="grid grid-cols-4 px-4 py-3 border-b border-border/40 last:border-0 items-start gap-2">
                <div className="text-[13px] font-mono font-bold text-foreground">{n.type}</div>
                <div className="text-[13px] font-mono text-muted-foreground">{n.role}</div>
                <div className="text-[13px] font-mono text-primary">{n.chain}</div>
                <div className="text-[13px] font-mono text-muted-foreground leading-snug">{n.note}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Two inventions */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§3 — The Two Inventions</div>
          <div className="space-y-3">
            {INVENTIONS.map(inv => (
              <div key={inv.id} className="border border-border/60 rounded overflow-hidden">
                <div className="px-5 py-4 border-b border-border/60 bg-primary/5">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className="text-[13px] font-mono font-bold text-primary">{inv.id}</span>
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

        {/* Maritime scenarios */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§4 — Use Cases</div>
          <div className="space-y-2">
            {MARITIME_SCENARIOS.map(s => (
              <div key={s.scenario} className="border border-border/60 rounded p-4">
                <div className="flex items-start justify-between gap-4 mb-2">
                  <div>
                    <div className="text-[13px] font-mono font-bold text-foreground">{s.scenario}</div>
                    <div className="text-[8px] font-mono text-muted-foreground mt-0.5">{s.org} · {s.standard}</div>
                  </div>
                </div>
                <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{s.chain}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Chain position */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">§5 — Position in the Full Chain</div>
          <div className="flex flex-wrap items-center gap-1">
            {[
              { l: "Buoy/UAV capture", c: "text-emerald-400" }, { l: "→" },
              { l: "VRC relay mesh ← NEW", c: "text-primary font-bold" }, { l: "→" },
              { l: "ORC sat. relay (opt.)", c: "text-amber-400" }, { l: "→" },
              { l: "SCR shore merge ← NEW", c: "text-primary font-bold" }, { l: "→" },
              { l: "PEP admission", c: "text-sky-400" },
            ].map((n, i) => <span key={i} className={`text-[13px] font-mono ${n.c ?? "text-muted-foreground"}`}>{n.l}</span>)}
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mt-3 leading-relaxed">
            The SCR is the maritime equivalent of the WSV SRR — it is the final assembly point where N relay chains become one admissibility receipt. It automatically triggers the Precision Evidence Protocol bundle, making maritime surveillance footage court-ready at the shore station before any analyst touches it.
          </p>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">Every cutter in the patrol becomes a witness, not just a relay.</div>
          <p className="text-[13px] font-mono text-muted-foreground mb-5 leading-relaxed">
            VRC and SCR deploy as software agents on vessel compute infrastructure — no deck hardware modifications required. AIS cross-validation requires only internet access to a public AIS data feed (MarineTraffic, VesselFinder, or USCG NAIS). For classified maritime operations, the AIS verification can be performed against the government's own NAIS record rather than a public feed.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@guardianposse.com" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request Fleet Integration Scope
            </a>
            <Link href="/wsv-continuity"             className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">WSV Protocol →</Link>
            <Link href="/satellite-relay-node"       className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Satellite Relay →</Link>
            <Link href="/precision-evidence-protocol" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">PEP →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[13px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-MMR-001 Rev A · 2026</div>
          <div>GP-#289 (VRC), GP-#290 (SCR): preparing stage — not yet filed. AIS references are to the publicly available Automatic Identification System (ITU-R M.1371). USCG, CBP, NOAA Fisheries are agencies of the United States Government — no affiliation implied or claimed. The existing MaritimeChain (GP-#198–#203) covers MARPOL compliance; this invention covers maritime ISR video relay — distinct problems, related platforms.</div>
        </div>
      </div>
    </div>
  );
}
