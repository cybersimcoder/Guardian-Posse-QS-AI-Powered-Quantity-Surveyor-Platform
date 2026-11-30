/**
 * /electronic-warfare-chain
 * Multi-Source Position Receipt (MSPR) — GP-#294 · PCM-CLXXXI
 * AIS Spoof Detection Receipt (ASDR) — GP-#295 · PCM-CLXXXII
 *
 * The chain that survives GPS spoofing and AIS falsification.
 * South China Sea, Black Sea, and any denied-area maritime ISR.
 * When the adversary controls the positioning infrastructure, what's the fallback?
 */
import { Link } from "wouter";
import { Radio, ShieldCheck, AlertTriangle, Navigation, Eye, Zap, Globe } from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";
import { VerticalSectorHero } from "@/components/VerticalSectorHero";

const THREAT_SCENARIOS = [
  {
    threat: "GPS spoofing — South China Sea",
    documented: true,
    ref: "U.S. NGA Navigational Warning 2019; MarineTraffic anomaly reports 2019–2024",
    how: "Shore-based GPS spoofing installations broadcast false GPS signals that overwhelm legitimate satellite signals. Affected vessels and drones receive position data that is off by tens to hundreds of miles. The vessel's GPS log shows it was somewhere it wasn't.",
    chain_impact: "VRC receipts include vessel GPS position. If GPS is spoofed, the VRC position assertion is false — the AIS cross-validation in the SCR will detect the inconsistency (the AIS-logged position, which is also GPS-derived from a different receiver, may differ), but if both are spoofed from the same source, both are wrong.",
    mspr_fix: "MSPR adds dead-reckoning continuity from the vessel's INS (Inertial Navigation System), which is GPS-independent. If GPS and INS diverge by more than a threshold derived from the vessel's known performance envelope, MSPR flags a GPS ANOMALY and switches to INS primary with GPS DEGRADED status.",
  },
  {
    threat: "AIS falsification — illegal fishing and gray-zone operations",
    documented: true,
    ref: "Global Fishing Watch 2022; CSIS Maritime Transparency Initiative reports",
    how: "AIS is an unauthenticated broadcast protocol (ITU-R M.1371). Any vessel can broadcast false MMSI numbers, false positions, or turn AIS off entirely. 'Dark' vessels that disable AIS are a documented enforcement evasion technique. State actors in gray-zone operations routinely spoof AIS to create false shipping activity.",
    chain_impact: "The SCR cross-validates VRC relay vessel positions against published AIS logs. If the relay vessel has falsified its AIS position or gone dark, the AIS cross-validation fails or produces a false match.",
    mspr_fix: "MSPR provides a secondary position source (INS dead reckoning) for the relay vessel's own position assertion — independent of AIS. ASDR detects AIS-vs-INS divergence and flags it explicitly as an AIS INTEGRITY ANOMALY, not a chain failure.",
  },
  {
    threat: "GPS denial — electronic warfare (Russia, Ukraine Black Sea 2022–2024)",
    documented: true,
    ref: "U.S. MARAD Advisory 2023-010; multiple NOTAM advisories Black Sea / Eastern Med",
    how: "Military-grade GPS jamming creates large dead zones where GPS signals are entirely blocked. Unlike spoofing, jamming produces a clear GPS-no-signal condition (detectable). Vessels in the dead zone lose GPS-based positioning entirely.",
    chain_impact: "VRC receipts cannot include GPS position if GPS is denied. Without position, the AIS cross-validation in the SCR cannot verify relay geometry. The chain cannot prove the vessel was in the relay path.",
    mspr_fix: "MSPR uses INS dead reckoning as position primary when GPS is denied (clearly flagged as GPS DENIED state, not spoofed). Celestial fix (sun-sight or star-sight via the vessel's navigation system) provides an independent position corroboration point when dead reckoning accumulates drift.",
  },
  {
    threat: "GNSS constellation substitution (PNT spoofing via BeiDou)",
    documented: false,
    ref: "Theoretical threat; NRO / DIA threat models",
    how: "Advanced adversary provides accurate BeiDou positions while jamming GPS/GLONASS. The vessel's receiver accepts the 'correct-seeming' BeiDou signal. Positions are accurate but the adversary controls what the vessel thinks it is — a more sophisticated version of standard GPS spoofing.",
    chain_impact: "Single-constellation receivers cannot detect this attack. Cross-constellation receivers that require GPS+GLONASS+Galileo agreement would detect the substitution.",
    mspr_fix: "MSPR records which GNSS constellations were in active agreement for each position fix. A VRC with only BeiDou agreement (GPS/GLONASS absent) triggers a CONSTELLATION ANOMALY flag. The INS dead reckoning continues as backup.",
  },
];

const INVENTIONS = [
  {
    id: "GP-#294",
    pcm: "PCM-CLXXXI",
    abbr: "MSPR",
    name: "Multi-Source Position Receipt",
    subtitle: "When GPS is denied or spoofed, the vessel's relay receipt uses INS dead reckoning + celestial fix — position sources no adversary controls",
    color: "text-red-400",
    border: "border-red-500/40",
    bg: "bg-red-500/6",
    icon: <Navigation className="w-6 h-6" />,
    construction: [
      "The MSPR is an extension to the VRC (GP-#289). In GPS-nominal conditions, VRC uses GPS as its position source. When MSPR is active, the VRC position field carries a multi-source position bundle instead of a single GPS coordinate.",
      "The multi-source position bundle includes: GPS fix (with signal quality indicator and constellation mask), INS dead-reckoning position (integrated from last known-good GPS fix, with accumulated drift estimate), celestial fix if available (sun azimuth + altitude computation from vessel clock, cross-validates dead reckoning to ±0.5 nautical miles), and GNSS constellation mask (which of GPS/GLONASS/Galileo/BeiDou are in active agreement).",
      "The MSPR assigns a position confidence tier to the VRC: NOMINAL (GPS + multi-constellation agreement), DEGRADED-SPOOFED (GPS present but diverging from INS by >threshold), DENIED-DR (GPS absent, INS primary, celestial corroboration if available), or ANOMALY (GPS present but constellation substitution detected). The tier is included in the VRC receipt.",
      "The SCR at the shore collection node uses the position confidence tier in its AIS cross-validation. A DENIED-DR VRC is cross-validated against the AIS log using the INS-derived position rather than GPS — the geometric check still works because the INS dead reckoning is continuous, not absent.",
    ],
    prior_art_delta: "Dead reckoning and celestial navigation are ancient. GNSS multi-constellation receivers exist. No prior construction embeds a multi-source position confidence tier into a cryptographic relay receipt and uses that tier to modulate the cross-validation logic at the reconvergence node. The novelty is the integration of position source hierarchy into the chain-of-custody structure.",
    honesty: "INS dead reckoning accumulates drift — approximately 0.1–0.5 nautical miles per hour for a ship-grade IMU. For a 24-hour operation with GPS denied, the dead reckoning error may be 2.4–12 nautical miles. The MSPR reports the accumulated drift estimate in the position bundle — the review authority knows the position precision they are relying on.",
  },
  {
    id: "GP-#295",
    pcm: "PCM-CLXXXII",
    abbr: "ASDR",
    name: "AIS Spoof Detection Receipt",
    subtitle: "Cross-validating AIS broadcast data against INS-derived vessel position to detect falsification — issued at the relay vessel itself",
    color: "text-orange-400",
    border: "border-orange-500/40",
    bg: "bg-orange-500/6",
    icon: <Radio className="w-6 h-6" />,
    construction: [
      "The ASDR is issued by the relay vessel continuously during its relay session. It compares two independent position sources: the vessel's own INS-derived position (from MSPR) and the AIS position broadcasts received from other vessels in the area. If the vessel's own AIS broadcast (what it is transmitting) diverges from its INS position by more than the AIS broadcast update tolerance (0.1 nm for vessels underway), the ASDR flags an AIS SELF-DIVERGENCE anomaly.",
      "The ASDR also monitors received AIS broadcasts from neighboring vessels. If a vessel's AIS track is geometrically inconsistent with expected vessel motion (teleportation, impossible speed vectors, position jumps larger than drift could explain), the ASDR flags an AIS TRAFFIC ANOMALY for that MMSI. This is independent of whether the anomalous vessel is in the relay chain.",
      "The ASDR is included as a sub-receipt in the VRC. When the SCR performs AIS cross-validation at shore, it receives not just the relay vessel's AIS log but the vessel's own ASDR record — the vessel's self-assessment of its AIS environment integrity during the relay session.",
      "An AIS SELF-DIVERGENCE anomaly does not invalidate the chain — the VRC still carries a valid MSPR position. It flags that the vessel's AIS broadcast was inconsistent with its actual position, which is legally significant information (was the vessel 'dark'? was its AIS hacked?) but does not break the chain's cryptographic integrity.",
    ],
    prior_art_delta: "AIS anomaly detection systems (Global Fishing Watch, MarineTraffic AIS monitoring) detect positional inconsistencies in AIS streams. No prior system embeds AIS self-consistency verification into a cryptographic relay receipt that travels with the chain to the collection node and the legal admissibility bundle. The ASDR is the first construction where the relay vessel attests to its own AIS environment integrity as part of its relay receipt.",
    honesty: "ASDR detects AIS broadcast inconsistency — it does not determine why the inconsistency exists. A legitimate vessel maneuvering rapidly can trigger a false AIS TRAFFIC ANOMALY. The ASDR is an integrity signal, not a fraud determination. The review authority (not the protocol) makes the determination of whether an anomaly indicates adversarial action.",
  },
];

const FALLBACK_HIERARCHY = [
  { tier: "NOMINAL",          condition: "GPS + ≥2 GNSS constellations in agreement", position_precision: "±5 meters", ais_cross_val: "Full GPS-based cross-validation", legal_weight: "Full chain integrity" },
  { tier: "DEGRADED",         condition: "GPS present, single constellation, INS in agreement", position_precision: "±15 meters", ais_cross_val: "GPS cross-validation with DEGRADED flag", legal_weight: "Chain intact — tier noted" },
  { tier: "SPOOFED",          condition: "GPS present, INS divergence >1nm", position_precision: "INS primary ±0.1nm/hr drift", ais_cross_val: "INS-based cross-validation, GPS SPOOFED flag", legal_weight: "Chain intact — spoofing event recorded" },
  { tier: "DENIED-DR",        condition: "GPS absent (jamming), INS dead reckoning primary", position_precision: "INS ±0.1–0.5nm/hr drift (reported)", ais_cross_val: "INS-based, GPS DENIED flag, celestial corroboration if available", legal_weight: "Chain intact — denial event recorded, precision bounds stated" },
  { tier: "DENIED-CELESTIAL", condition: "GPS absent, INS + celestial fix corroboration", position_precision: "±0.5 nautical miles (celestial)", ais_cross_val: "Celestial-corroborated cross-validation", legal_weight: "Chain intact — best available non-electronic position" },
];

export default function ElectronicWarfareChain() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <VerticalSectorHero
        title="Electronic Warfare Chain"
        accentWord="Warfare"
        subtitle="GPS spoofed. AIS falsified. The chain that survives — multi-source position and AIS integrity for denied-area maritime ISR"
        sector="Defense & Maritime"
        gp="GP-#294 · GP-#295"
        pcm="PCM-CLXXXI · PCM-CLXXXII"
        accent="red"
        tags={["Navy MDA", "CBP Maritime", "USCG", "STANAG 4671", "South China Sea"]}
      />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10 pcm-panel-bg">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            ELECTRONIC WARFARE CHAIN · GUARDIAN POSSE × NUCLEUS PCM
          </span>
          <div className="flex items-center gap-4">
            <Link href="/maritime-mesh-relay" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Maritime Relay →</Link>
            <Link href="/wsv-continuity"      className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">WSV →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: USCG / Navy MDA / CBP Maritime / NOAA Fisheries / Allied Naval Operations · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Electronic Warfare Chain</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            GPS Spoofed. AIS Falsified. The Chain That Survives — Multi-Source Position and AIS Integrity for Denied-Area Maritime ISR
          </p>
          <div className="flex flex-wrap gap-6 text-[13px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-EWC-001</span>
            <span>GP-#294 MSPR · PCM-CLXXXI</span>
            <span>GP-#295 ASDR · PCM-CLXXXII</span>
            <span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">PREPARING FOR FILING</span>
            <span className="text-muted-foreground">BUILDS ON: Maritime Mesh Relay (GP-#289/290)</span>
          </div>
          <div className="border border-red-500/40 bg-red-500/5 rounded p-4 mt-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-red-400 mb-2">Documented threat — not hypothetical</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
              GPS spoofing in the South China Sea is documented by U.S. NGA navigational warnings and independent researchers. AIS falsification is routine in illegal fishing operations (documented by Global Fishing Watch) and in gray-zone military operations. GPS jamming in the Black Sea was active throughout 2022–2024 (U.S. MARAD advisories). Any maritime chain-of-custody system that relies solely on GPS and AIS fails under adversarial conditions. The Maritime Mesh Relay (GP-#289/290) is the baseline. This is the hardened version.
            </p>
          </div>
        </div>

        {/* Threat scenarios */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§1 — Documented Threats and Chain Impact</div>
          <div className="space-y-2">
            {THREAT_SCENARIOS.map(t => (
              <div key={t.threat} className="border border-border/60 rounded overflow-hidden">
                <div className="px-4 py-3 border-b border-border/60 flex items-center gap-3 bg-background">
                  <AlertTriangle className={`w-4 h-4 shrink-0 ${t.documented ? "text-red-400" : "text-amber-400"}`} />
                  <div>
                    <div className="text-[13px] font-mono font-bold text-foreground">{t.threat}</div>
                    <div className="text-[8px] font-mono text-muted-foreground mt-0.5">
                      {t.documented ? "✓ documented" : "⊘ theoretical"} · {t.ref}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-3 divide-x divide-border/40">
                  <div className="p-3">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground mb-1">Attack mechanism</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{t.how}</p>
                  </div>
                  <div className="p-3">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-red-400 mb-1">Chain impact without MSPR/ASDR</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{t.chain_impact}</p>
                  </div>
                  <div className="p-3">
                    <div className="text-[7px] font-mono uppercase tracking-widest text-emerald-400 mb-1">MSPR/ASDR answer</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{t.mspr_fix}</p>
                  </div>
                </div>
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
                  <div className="border border-amber-500/40 bg-amber-500/5 rounded p-3">
                    <div className="text-[8px] font-mono uppercase tracking-widest text-amber-400 mb-1">Honest scope</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{inv.honesty}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Fallback tier table */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">§3 — Position Confidence Tier Hierarchy</div>
          <div className="border border-border/60 rounded overflow-hidden">
            <div className="grid grid-cols-5 text-[8px] font-mono uppercase tracking-widest text-muted-foreground px-4 py-2 border-b border-border/60 bg-primary/5">
              <span>Tier</span><span>Condition</span><span>Precision</span><span>AIS cross-val</span><span>Legal weight</span>
            </div>
            {FALLBACK_HIERARCHY.map(r => (
              <div key={r.tier} className={`grid grid-cols-5 px-4 py-3 border-b border-border/40 last:border-0 items-start gap-2 ${r.tier === "NOMINAL" ? "bg-emerald-500/3" : r.tier.startsWith("DENIED") ? "bg-amber-500/3" : r.tier === "SPOOFED" ? "bg-red-500/3" : ""}`}>
                <span className={`text-[13px] font-mono font-bold ${r.tier === "NOMINAL" ? "text-emerald-400" : r.tier === "DEGRADED" ? "text-primary" : r.tier === "SPOOFED" ? "text-red-400" : "text-amber-400"}`}>{r.tier}</span>
                <p className="text-[8px] font-mono text-muted-foreground leading-snug">{r.condition}</p>
                <p className="text-[8px] font-mono text-muted-foreground">{r.position_precision}</p>
                <p className="text-[8px] font-mono text-muted-foreground leading-snug">{r.ais_cross_val}</p>
                <p className="text-[8px] font-mono text-muted-foreground leading-snug">{r.legal_weight}</p>
              </div>
            ))}
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mt-3 leading-relaxed">
            The chain does not fail when GPS is denied — it degrades gracefully and records the degradation explicitly. A review authority seeing a DENIED-DR VRC knows: the relay vessel's position is INS-derived with ±0.5nm/hr drift, GPS was denied in this area at this time, and here is the drift estimate. That is more information than a chain that fails silently and produces no receipt at all.
          </p>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">The celestial fix is unjammable. The stars don't spoof.</div>
          <p className="text-[13px] font-mono text-muted-foreground mb-5 leading-relaxed">
            MSPR and ASDR are software extensions to the vessel relay agent. No new hardware is required for INS dead reckoning — all modern vessels have an IMU. Celestial fix requires the vessel's existing electronic chart system. GNSS multi-constellation monitoring requires a multi-constellation GNSS receiver (standard on new commercial vessels; retrofit available for older hulls).
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@guardianposse.com" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request EW-Hardened Fleet Brief
            </a>
            <Link href="/maritime-mesh-relay" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Maritime Mesh Relay →</Link>
            <Link href="/satellite-relay-node" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Satellite Relay →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[13px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-EWC-001 Rev A · 2026</div>
          <div>GP-#294 (MSPR), GP-#295 (ASDR): preparing stage — not yet filed. GPS spoofing documentation sourced from U.S. NGA navigational warnings and independent maritime research (not classified). AIS anomaly documentation from Global Fishing Watch (public). MARAD advisories are public. INS drift estimates are representative of ship-grade IMU performance — specific vessel performance varies. "Celestial fix" refers to standard maritime celestial navigation using the vessel's existing systems — not a novel technique, only the integration into the receipt structure is new.</div>
        </div>
      </div>
    </div>
  );
}
