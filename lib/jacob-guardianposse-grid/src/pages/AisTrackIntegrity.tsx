/**
 * /ais-track-integrity
 * AIS Track Integrity Receipt (AITR) — GP-#320 · PCM-CCVII
 *
 * The existing FAM-MT MARPOL chain (GP-#198–#203) seals discharge sensor data
 * at the pump level — oil ppm, OWS state, ballast flow, fuel sulfur. But MARPOL
 * enforcement requires proving two things simultaneously: (1) the discharge
 * event happened AND (2) the vessel was at sea when it happened, not at a
 * licensed port reception facility. AIS position is the enforcement backbone
 * that connects a sensor-level ORB-CR receipt to a specific geographic location.
 *
 * The problem: vessels switch off their AIS transponders during illegal
 * discharge events — a pattern documented by SkyTruth, Windward, and the
 * Pew Charitable Trusts in satellite AIS gap analysis. Port state control
 * inspectors then reconstruct vessel position from shore-based AIS aggregators
 * (MarineTraffic, VesselFinder) — data that is not signed, not tamper-evident,
 * has known coverage gaps in open ocean, and can be spoofed.
 *
 * AITR seals the AIS transponder message stream at the vessel's own Class A
 * transponder bus (NMEA 0183 / IEC 61162-1 serial output), VeriGate-anchors
 * the position chain at each voyage waypoint, detects dark-ship events (AIS
 * blackout gaps) as sealed gap receipts, and cross-correlates the track with
 * ORB-CR discharge receipts to produce an inspector evidence package that
 * proves position and discharge simultaneously — from hardware-rooted records
 * that neither the crew nor the operator can retroactively modify.
 */
import { useState } from "react";
import { Link } from "wouter";
import { Anchor, MapPin, AlertTriangle, ShieldCheck, ChevronDown, ChevronUp, Activity, Globe, GitMerge } from "lucide-react";
import { IPNotice } from "@/components/IPNotice";
import { VerticalSectorHero } from "@/components/VerticalSectorHero";

/* ─── AIS manipulation taxonomy ─────────────────────────────────────────────── */
const MANIPULATION_TYPES = [
  {
    type: "Dark Ship — AIS Transponder Shutdown",
    imo_ref: "SOLAS V/19 — mandatory Class A AIS; IMO Circ. 1886 (2016) — shutoff only permitted if master believes it creates a security risk",
    mechanism: "The vessel's Class A AIS transponder is powered off or placed in 'silent mode' during the illegal discharge event. Shore-based AIS aggregators see the vessel's last transmitted position, then a gap, then reacquisition after the vessel has moved. The gap appears as a simple signal outage — the vessel can claim poor satellite coverage, hardware fault, or interference.",
    enforcement_gap: "AIS aggregators (MarineTraffic, VesselFinder) receive AIS over VHF coastal stations (range ~40nm) and commercial satellites (Orbcomm, Spire, exactEarth). Polar orbit satellite coverage is sporadic in open ocean — coverage gaps of 30–90 minutes are normal. A vessel can time its transponder shutoff to coincide with a known satellite gap and the outage is invisible against the background of legitimate coverage gaps.",
    aitr_response: "The AITR seals AIS position messages at the vessel's own transponder serial output bus — the source, not a shore-based receiver. A shutoff is detected as a gap in the sealed chain: the last valid position message before shutdown, the shutdown event (if the transponder reports it), and the first valid message after restart are all part of the AITR chain. The gap receipt captures: gap_start_position, gap_duration_seconds, gap_start_local_time, and a flag for whether the gap coincides with an ORB-CR discharge event. An inspector does not need to trust shore-based coverage data — the vessel's own sealed chain shows whether the transponder was on or off.",
    risk_level: "CRITICAL",
  },
  {
    type: "Position Spoofing — False GPS Feed to Transponder",
    imo_ref: "IEC 62388:2007 (AIS Class A requirements) — transponder must use its own internal GNSS, not an external feed",
    mechanism: "The AIS transponder is fed a false GPS signal (e.g., from a GPS simulator device or manipulated NMEA 0183 serial stream) that places the vessel at a different position than its actual location. The transponder transmits the false position to all shore stations and AIS satellites. The vessel's actual GNSS receiver shows the true position; the transponder reports a false one. This has been documented in conflict zones (GPS spoofing near Iranian ports, Crimea, and the Caspian Sea) and is increasingly accessible with commercial GPS spoofers.",
    enforcement_gap: "Shore-based AIS systems have no mechanism to verify whether an AIS position is from the transponder's own internal GNSS or from an external false feed. AIS messages include no cryptographic signature or position origin attestation. Port state control inspectors rely entirely on the published AIS record.",
    aitr_response: "The AITR co-binds the AIS transponder position message with the vessel's independent GNSS receiver output at the same timestamp. A discrepancy between the two sources — beyond normal GNSS accuracy variance (typically <10m RMS for Class A equipment) — is flagged as a POSITION_SPOOF_CANDIDATE receipt. The AITR does not require GNSS raw signals (which would be difficult to access on the vessel's existing equipment); it uses the NMEA 0183 $GPRMC or $GPGGA sentence from the vessel's chart plotter or integrated navigation system as the independent position reference. Position discrepancy threshold: >50m triggers a flagged receipt; >500m triggers a POSITION_SPOOF_ALERT receipt.",
    risk_level: "HIGH",
  },
  {
    type: "AIS Message Manipulation — Post-Hoc Log Editing",
    imo_ref: "SOLAS V/19.2.1.7 — AIS must transmit data continuously; no standard requires the ship to maintain a local AIS log, making post-hoc log reconstruction feasible",
    mechanism: "The vessel maintains its own internal AIS voyage data log (many Class A transponders write a local NMEA log to a connected PC or the ECDIS system). When port state control requests the voyage log, the operator retrieves the log and edits or reconstructs it to remove the discharge period or insert false 'at anchor' entries. Shore-based AIS records may corroborate the edited log if the vessel was in a coverage gap during the manipulation.",
    enforcement_gap: "There is no standard requirement for the vessel to maintain a tamper-evident AIS log. The ECDIS (Electronic Chart Display and Information System) voyage log is a common evidence source, but ECDIS systems typically store data in proprietary formats with no cryptographic integrity verification. An experienced operator can reconstruct an ECDIS log to match a desired position history.",
    aitr_response: "The AITR chain is sealed incrementally at each AIS position interval (Class A transmits every 2–10 seconds when underway at >14 knots, every 10 seconds at 3–14 knots, every 3 minutes at anchor). Each sealed message includes the message sequence number, the raw NMEA sentence, and the chain MAC binding it to the previous message. The chain root is submitted to VeriGate at each waypoint boundary (port departure, waypoint crossing, zone boundary). A reconstructed log cannot produce a valid AITR chain — the VeriGate anchor timestamps and the chain MAC sequence would not match a log written after the fact.",
    risk_level: "HIGH",
  },
  {
    type: "MARPOL Zone Boundary Evasion — Position Record Gaps at ECA Crossings",
    imo_ref: "MARPOL Annex VI Reg. 14 — 0.1% sulfur cap in Emission Control Areas (ECAs); Reg. 16.9 — fuel change-over before entering ECA",
    mechanism: "MARPOL Annex VI requires vessels to switch from high-sulfur HFO to low-sulfur fuel before entering an ECA (North Sea, Baltic, North American, US Caribbean). The fuel change-over must be completed before the ECA boundary is crossed. Vessels sometimes cross the ECA boundary on high-sulfur fuel and then document the changeover as having occurred before the boundary. The fuel change-over time and the vessel position at changeover are the two critical evidence points — and both can be manipulated in the paper record.",
    enforcement_gap: "Port state control inspectors can audit the fuel oil record book changeover time and the AIS position at that time — but only if the inspector independently knows where the vessel was at the recorded changeover time. A 30-minute AIS gap near an ECA boundary makes this reconstruction impossible. AIS positions from shore-based aggregators may also have coverage gaps exactly at the offshore ECA boundary.",
    aitr_response: "The AITR chain includes ECA zone boundary crossing detection: when the vessel's sealed position crosses a published ECA boundary polygon (MARPOL Annex VI, Appendix VII coordinates), the AITR issues an ECA_ENTRY_RECEIPT co-binding: the exact boundary-crossing position, the timestamp, the last FUE-AR (fuel oil sulfur attestation receipt from FAM-MT GP-#201), and the fuel sulfur percentage at crossing time. If the FUE-AR shows >0.1% sulfur at ECA entry, the AITR flags an ECA_VIOLATION_CANDIDATE receipt for the inspector's evidence package.",
    risk_level: "MEDIUM",
  },
  {
    type: "Sanctions Evasion — AIS Identity Falsification",
    imo_ref: "OFAC regulations; IMO Circ. 1897 (2021) — alerts on deceptive shipping practices; MMSI/IMO number mismatches",
    mechanism: "Vessels carrying sanctioned cargo (Iranian oil, Russian oil, North Korean coal) disable or change their AIS MMSI (Maritime Mobile Service Identity) number, falsify their ship name or flag, or transmit a deceased vessel's IMO number. The 'dark fleet' of oil tankers involved in sanctions evasion typically combines multiple techniques: transponder shutoff in open ocean, false flag registration, and position manipulation near transfer points.",
    enforcement_gap: "While not strictly a MARPOL enforcement issue, the same AIS integrity infrastructure that enables MARPOL enforcement also enables sanctions screening — and the same manipulation techniques are used. OFAC and USCG maritime interdiction both rely on AIS identity as a screening input.",
    aitr_response: "The AITR seals the transponder's MMSI, IMO number, ship name, and call sign fields at each message interval. Any change to these static identity fields during a voyage generates an IDENTITY_CHANGE_RECEIPT. The AITR is linked to the vessel's commissioning record (the initial MMSI/IMO binding sealed at deployment) — an identity change during a voyage is immediately detectable against the commissioning chain.",
    risk_level: "HIGH",
  },
];

/* ─── AITR receipt fields ────────────────────────────────────────────────────── */
const AITR_FIELDS = [
  { field: "aitr_id",                    cat: "Identifier",    note: "Unique per voyage waypoint interval — one AITR chain per voyage, individual receipts per waypoint boundary" },
  { field: "vessel_id",                  cat: "Reference",     note: "MMSI + IMO number at commissioning — sealed at deployment; any runtime mismatch is flagged as IDENTITY_CHANGE_RECEIPT" },
  { field: "commissioning_root",         cat: "Reference",     note: "The VeriGate anchor hash of the vessel's commissioning record — binds the expected MMSI/IMO/flag to the chain at deployment time" },
  { field: "position_source",            cat: "Evidence",      note: "TRANSPONDER_INTERNAL (class A internal GNSS) vs EXTERNAL_FEED (NMEA serial from ECDIS/chart plotter) — logged per message" },
  { field: "transponder_position",       cat: "Evidence",      note: "The position, course, speed from the AIS transponder output ($AIVDM sentence decoded)" },
  { field: "independent_gnss_position",  cat: "Evidence",      note: "Position from the vessel's independent GNSS source ($GPRMC from chart plotter or ECDIS) — co-bound with transponder position for spoof detection" },
  { field: "position_delta_m",           cat: "Evidence",      note: "Distance in meters between transponder and independent GNSS positions — >50m triggers SPOOF_CANDIDATE, >500m triggers SPOOF_ALERT" },
  { field: "message_sequence",           cat: "Integrity",     note: "The raw AIS message sequence number from the transponder — gaps in the sequence are flagged alongside chain MAC gaps" },
  { field: "chain_mac",                  cat: "Integrity",     note: "HMAC binding this message to the previous message hash — an edited or reconstructed log cannot reproduce a valid chain MAC sequence" },
  { field: "gap_receipt",                cat: "Evidence",      note: "Issued when the transponder goes silent: gap_start_position, gap_start_timestamp, gap_duration_seconds, ORB_CR_during_gap (boolean)" },
  { field: "zone_flags[]",               cat: "Compliance",    note: "ECA_NORTH_SEA / ECA_BALTIC / ECA_NORTH_AMERICA / ECA_CARIB / IMO_2020_GLOBAL — updated as vessel crosses zone boundaries" },
  { field: "eca_entry_receipt",          cat: "Compliance",    note: "Issued at each ECA boundary crossing: crossing_position, crossing_timestamp, fue_ar_ref (the concurrent FUE-AR receipt), fuel_sulfur_pct_at_crossing" },
  { field: "orb_cr_refs[]",             cat: "Reference",     note: "ORB-CR (oil record book receipts from FAM-MT GP-#198) that occurred during this voyage segment — co-binds discharge events with position track" },
  { field: "psc_evidence_root",          cat: "Reference",     note: "The PSC-BR bridge hash (FAM-MT GP-#202) for this voyage, extended to include AITR track root — the unified inspector evidence package" },
  { field: "verigate_anchor[]",          cat: "Integrity",     note: "VeriGate anchor submissions at departure, each waypoint, zone boundary crossings, and arrival — external verification points the inspector can check" },
  { field: "aitr_signature",             cat: "Integrity",     note: "Signed by the vessel's hardware security module (or software key if HSM not present) — chain authenticity at source" },
];

/* ─── Cross-correlation with FAM-MT ─────────────────────────────────────────── */
const FAM_MT_BRIDGE = [
  {
    fam_mt: "ORB-CR (GP-#198)",
    desc: "Oil Record Book CRTA — bilge pump activation, OWS bypass state, oil ppm",
    aitr_bridge: "For every ORB-CR discharge event, the AITR provides the co-bound position at that exact timestamp. The inspector's evidence package includes both: the ORB-CR proves WHAT happened at the sensor bus; the AITR proves WHERE the vessel was at that moment. A gap_receipt that coincides with an ORB-CR discharge event is the most direct evidence of AIS manipulation to conceal a MARPOL violation.",
    evidence_weight: "CRITICAL — the dual-receipt proof is exactly what the Carnival Corporation prosecution lacked; the 'magic pipe' was documented on video but the position proof required crew testimony",
  },
  {
    fam_mt: "SEP-SR (GP-#199)",
    desc: "Oily Water Separator Sync Receipt — inlet/outlet ppm, bypass state",
    aitr_bridge: "SEP-SR bypass events co-bound with AITR position provide the geographic location of each OWS bypass occurrence. Port state control inspectors can verify: the bypass happened at sea (not at a port reception facility), in what waters (EEZ, high seas, Special Area), and at what time relative to the vessel's voyage.",
    evidence_weight: "HIGH — geographic context determines which coastal state has enforcement jurisdiction and what penalties apply",
  },
  {
    fam_mt: "FUE-AR (GP-#201)",
    desc: "Fuel Oil Sulfur Attestation Receipt — bunker delivery sulfur %, fuel switchover timing",
    aitr_bridge: "The ECA_ENTRY_RECEIPT co-binds the fuel sulfur percentage at the exact moment of ECA boundary crossing. A FUE-AR showing >0.1% sulfur combined with an ECA_ENTRY_RECEIPT showing the vessel was inside the ECA boundary is a complete MARPOL Annex VI enforcement package — no separate ship audit required.",
    evidence_weight: "HIGH — ECA compliance is time-and-position dependent; the FUE-AR alone cannot prove when the switchover occurred relative to the ECA boundary",
  },
  {
    fam_mt: "PSC-BR (GP-#202)",
    desc: "Port State Control Bridge Receipt — ORB + SEP + BWM sensor roots",
    aitr_bridge: "AITR extends PSC-BR with a fourth root: the AITR voyage track root. The extended PSC-BR hash binds sensor data (ORB + SEP + BWM) with position track (AITR) into a single inspector receipt. The inspector receives one chain: the complete voyage environmental compliance posture — where the vessel was AND what its sensors reported — in one tamper-evident package.",
    evidence_weight: "CRITICAL — the PSC-BR currently lacks position data; AITR closes the enforcement evidence gap",
  },
];

/* ─── Enforcement case studies (documented, public record) ───────────────────── */
const CASE_STUDIES = [
  {
    case: "Carnival Corporation / Princess Cruises (2016–2019)",
    finding: "Five-year federal probation, $40M fine (2016 + 2019 violations). 'Magic pipe' bypassed OWS and discharged oily bilge water directly overboard across multiple vessels. Engineers falsified oil record books. Second violation (2019) occurred while on probation from the first.",
    aitr_relevance: "The prosecution relied on witness testimony and video of the bypass hardware — not on a sealed sensor record. ORB-CR + AITR would have provided a hardware-rooted record of every bypass event co-bound with position, making the falsified logbooks irrelevant and enabling detection without a whistleblower.",
  },
  {
    case: "Mein Schiff 5 / TUI Cruises (2019)",
    finding: "German prosecutors investigated after port measurements detected sulfur emissions exceeding MARPOL Annex VI limits in Hamburg port. Investigation centered on whether the scrubber was operating correctly or whether the exhaust gas cleaning system was bypassed.",
    aitr_relevance: "FUE-AR + AITR ECA entry receipt would provide a hardware-rooted record of the scrubber state, fuel type, and vessel position at each ECA boundary crossing — reducing the investigation to a receipt verification rather than a technical engineering audit of scrubber operation.",
  },
  {
    case: "M/T Heroic Idun / IMO oil tanker flag investigations (2022–2024)",
    finding: "Part of the documented pattern of crude oil tankers joining the 'dark fleet' to bypass Russian oil sanctions — AIS transponder shutoffs, flag switches, and identity changes near ship-to-ship transfer points in the Eastern Mediterranean, Gulf of Oman, and waters near Malaysia.",
    aitr_relevance: "IDENTITY_CHANGE_RECEIPT + gap_receipt chain would document the precise timing and position of transponder shutoff, identity change events, and re-activation — creating the evidence package for OFAC enforcement and port state control investigation of sanctions evasion combined with potential MARPOL Annex I violations during STS transfer operations.",
  },
];

function ManipCard({ m, open, toggle }: { m: typeof MANIPULATION_TYPES[0]; open: boolean; toggle: () => void }) {
  const riskColor = m.risk_level === 'CRITICAL' ? 'text-red-400 border-red-500/40' : m.risk_level === 'HIGH' ? 'text-amber-400 border-amber-500/40' : 'text-sky-400 border-sky-500/40';
  return (
    <div className="border border-border/60 rounded overflow-hidden">
      <button onClick={toggle} className="w-full text-left px-4 py-3 flex items-start justify-between gap-4 hover:bg-primary/5 transition-colors">
        <div className="flex-1">
          <div className="flex items-center gap-3 mb-0.5">
            <div className="text-[13px] font-mono font-bold text-foreground">{m.type}</div>
            <span className={`text-[7px] font-mono uppercase tracking-widest border px-1.5 py-0.5 rounded ${riskColor}`}>{m.risk_level}</span>
          </div>
          <div className="text-[8px] font-mono text-muted-foreground/60">{m.imo_ref}</div>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0 mt-1" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0 mt-1" />}
      </button>
      {open && (
        <div className="px-4 pb-4 pt-1 border-t border-border/40 space-y-3">
          <div>
            <div className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground mb-1">How vessels do it</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{m.mechanism}</p>
          </div>
          <div className="border-l-2 border-amber-500/30 pl-3">
            <div className="text-[7px] font-mono uppercase tracking-widest text-amber-400/80 mb-1">Why current enforcement cannot detect it</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{m.enforcement_gap}</p>
          </div>
          <div className="border-l-2 border-primary/40 pl-3">
            <div className="text-[7px] font-mono uppercase tracking-widest text-primary mb-1">AITR response</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{m.aitr_response}</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AisTrackIntegrity() {
  const [openManip, setOpenManip] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-background text-foreground">

      <VerticalSectorHero
        title="AIS Track Integrity Receipt"
        accentWord="Track Integrity"
        subtitle="Vessel position spoofing is documented doctrine — AIS falsification is detectable only when the chain is sealed at the sensor"
        sector="Maritime & Naval"
        gp="GP-#320"
        pcm="PCM-CCVII"
        accent="cyan"
        tags={["MARPOL Annex I", "IMO MDA", "USCG 33 CFR §151", "Port State Control", "Paris/Tokyo MOU"]}
      />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10 pcm-panel-bg">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            AIS Track Integrity Receipt · Guardian Posse × VeriGate · FAM-MT Extension
          </span>
          <div className="flex items-center gap-4">
            <Link href="/maritime-chain"   className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">MARPOL Chain →</Link>
            <Link href="/verigate-pi-testbed"         className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">VeriGate →</Link>
            <Link href="/layer2-topology-forensics" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">L2TER →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: Port State Control Officers · USCG · OFAC · IMO Flag State Inspectors · MARPOL Enforcement · Maritime Lawyers · P&I Clubs · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">AIS Track Integrity Receipt</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            The Discharge Sensor Chain Proves What Happened. AITR Proves Where the Vessel Was When It Happened — Sealed at the Transponder Bus, Before Any Shore-Based Aggregator Sees It
          </p>
          <div className="flex flex-wrap gap-4 text-[13px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-AITR-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">GP-#320 AITR · PCM-CCVII — PREPARING FOR FILING</span>
            <span className="text-sky-400 font-bold">EXTENDS: FAM-MT GP-#198–#203 (ORB-CR / SEP-SR / FUE-AR / PSC-BR)</span>
            <span className="text-teal-400 font-bold">BRIDGES: VeriGate (GP-#01/02) · L2TER (GP-#318) · RTAR (GP-#319)</span>
          </div>

          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="border border-amber-500/30 bg-amber-500/5 rounded p-3">
              <div className="text-[7px] font-mono uppercase tracking-widest text-amber-400 mb-2">The gap in FAM-MT today</div>
              <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
                The ORB-CR seals <span className="text-foreground font-bold">what</span> the OWS sensor reported. The SEP-SR seals <span className="text-foreground font-bold">what</span> the oil ppm was. The FUE-AR seals <span className="text-foreground font-bold">what</span> fuel was burning. None of them seal <span className="text-foreground font-bold">where the vessel was</span> when any of these events occurred. A vessel that goes dark on AIS for 45 minutes can discharge, restart the transponder, and the FAM-MT receipts cannot be linked to a geographic location.
              </p>
            </div>
            <div className="border border-primary/30 bg-primary/5 rounded p-3">
              <div className="text-[7px] font-mono uppercase tracking-widest text-primary mb-2">What AITR adds</div>
              <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
                AITR seals the AIS transponder message stream at the vessel's own hardware bus — before it reaches any shore station or satellite. The sealed position chain is co-bound with FAM-MT discharge receipts at each event. A dark-ship gap is detected as a sealed gap receipt that the inspector can cross-reference against concurrent ORB-CR events. The evidence package becomes: <span className="text-foreground font-bold">what happened + where it happened + whether the transponder was suppressed during it</span>.
              </p>
            </div>
          </div>
        </div>

        {/* Five manipulation types */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <AlertTriangle className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground">§1 — Five AIS Manipulation Patterns — How Vessels Evade MARPOL Enforcement and What AITR Seals</div>
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mb-4 leading-relaxed">
            Every AIS manipulation technique has a documented enforcement gap. Port state control inspectors currently cannot detect most of these patterns because they rely on shore-based AIS data that is collected after the fact. AITR seals the evidence at the transponder bus — before any manipulation of the secondary record is possible.
          </p>
          <div className="space-y-1.5">
            {MANIPULATION_TYPES.map((m, i) => (
              <ManipCard key={m.type} m={m} open={openManip === i} toggle={() => setOpenManip(openManip === i ? null : i)} />
            ))}
          </div>
        </div>

        {/* FAM-MT bridge */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <GitMerge className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground">§2 — FAM-MT Extension — How AITR Completes Each Existing MARPOL Receipt</div>
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mb-4 leading-relaxed">
            AITR is not a replacement for FAM-MT — it is the missing position layer that makes FAM-MT receipts actionable for geographic enforcement jurisdiction. Each FAM-MT receipt addresses a different MARPOL provision; AITR adds the position proof that connects each receipt to a specific location, coastal state, and applicable legal standard.
          </p>
          <div className="space-y-2">
            {FAM_MT_BRIDGE.map((b, i) => (
              <div key={b.fam_mt} className={`border rounded p-4 ${b.evidence_weight.startsWith('CRITICAL') ? 'border-primary/40 bg-primary/5' : 'border-border/60'}`}>
                <div className="flex items-start gap-3 mb-2">
                  <div className={`text-[13px] font-mono font-bold px-2 py-0.5 rounded border ${b.evidence_weight.startsWith('CRITICAL') ? 'border-primary/40 text-primary' : 'border-amber-500/40 text-amber-400'}`}>{b.fam_mt}</div>
                  <div className="text-[13px] font-mono text-muted-foreground/70 italic">{b.desc}</div>
                </div>
                <p className="text-[13px] font-mono text-muted-foreground leading-relaxed mb-2">{b.aitr_bridge}</p>
                <div className={`text-[8px] font-mono ${b.evidence_weight.startsWith('CRITICAL') ? 'text-primary' : 'text-amber-400'}`}>
                  Evidence weight: {b.evidence_weight}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* AITR receipt structure */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-2">§3 — AITR Receipt Structure (GP-#320 · PCM-CCVII)</div>
          <IPNotice context="AITR receipt field architecture and FAM-MT position-layer extension protocol" />
          <p className="text-[13px] font-mono text-muted-foreground mb-4 leading-relaxed">
            The AITR chain is structured as a voyage-level chain (one chain per voyage) with waypoint-interval receipts (issued at each position update, zone boundary crossing, and port event). The gap_receipt is the critical evidence record: it is issued automatically when the sealed AIS message stream has a gap exceeding the Class A normal transmission interval plus a configurable tolerance (default: 3× the expected interval for the vessel's current speed/maneuver state).
          </p>
          <div className="border border-border/60 rounded overflow-hidden">
            <div className="grid grid-cols-12 text-[8px] font-mono uppercase tracking-widest text-muted-foreground px-4 py-2 border-b border-border/40 bg-muted/5">
              <span className="col-span-4">Field</span><span className="col-span-2">Category</span><span className="col-span-6">Capability</span>
            </div>
            {AITR_FIELDS.map((f, i) => (
              <div key={f.field} className={`grid grid-cols-12 px-4 py-2.5 text-[13px] font-mono items-start gap-2 ${i % 2 === 0 ? "" : "bg-muted/5"}`}>
                <span className="col-span-4 text-primary font-bold break-all">{f.field}</span>
                <span className="col-span-2 text-muted-foreground/70">{f.cat}</span>
                <span className="col-span-6 text-muted-foreground leading-relaxed">{f.note}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Inspector evidence package */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground">§4 — The Inspector Evidence Package — What PSC-BR Looks Like with AITR Extended</div>
          </div>
          <div className="border border-border/60 rounded p-5 space-y-3">
            <div className="text-[13px] font-mono font-bold text-foreground mb-3">Extended PSC-BR hash = sha256(orbRoot ∥ sepRoot ∥ bwmRoot ∥ fueRoot ∥ <span className="text-primary">aitrVoyageRoot</span>)</div>
            {[
              { root: "orbRoot", source: "ORB-CR (FAM-MT GP-#198)", content: "Bilge pump activation events, OWS bypass state, oil ppm per discharge cycle — the discharge record" },
              { root: "sepRoot", source: "SEP-SR (FAM-MT GP-#199)", content: "Oily water separator inlet/outlet ppm, treatment flow rate, 15ppm alarm states" },
              { root: "bwmRoot", source: "BWM-CR (FAM-MT GP-#200)", content: "Ballast water UV dose, flow rate, discharge valve state per ballast exchange" },
              { root: "fueRoot", source: "FUE-AR (FAM-MT GP-#201)", content: "Fuel oil sulfur percentage, bunkering events, ECA changeover timing" },
              { root: "aitrVoyageRoot", source: "AITR (GP-#320) — NEW", content: "Complete sealed position track, gap receipts, ECA entry receipts, spoof detection flags — the geographic proof layer" },
            ].map((r, i) => (
              <div key={r.root} className={`flex items-start gap-3 rounded p-2.5 ${r.root === 'aitrVoyageRoot' ? 'border border-primary/30 bg-primary/5' : 'border border-border/30'}`}>
                <code className={`text-[13px] font-mono font-bold w-32 shrink-0 mt-0.5 ${r.root === 'aitrVoyageRoot' ? 'text-primary' : 'text-sky-400'}`}>{r.root}</code>
                <div>
                  <div className="text-[8px] font-mono text-muted-foreground/70 mb-0.5">{r.source}</div>
                  <div className="text-[13px] font-mono text-muted-foreground">{r.content}</div>
                </div>
              </div>
            ))}
            <p className="text-[13px] font-mono text-muted-foreground pt-2 border-t border-border/40 leading-relaxed">
              The inspector boards the vessel and requests the PSC-BR. One hash. One verification against VeriGate. The complete environmental compliance posture for the voyage — what the sensors reported AND where the vessel was — is in the chain. No paper logbook comparison. No trusting the ECDIS voyage history. No relying on shore-based AIS aggregator coverage.
            </p>
          </div>
        </div>

        {/* Case studies */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Activity className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground">§5 — Documented Enforcement Cases — What AITR Changes in Each</div>
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mb-4 leading-relaxed">These are public record enforcement actions. The analysis of what AITR would have provided in each case is based on publicly documented findings, not on access to confidential enforcement materials.</p>
          <div className="space-y-2">
            {CASE_STUDIES.map((c, i) => (
              <div key={c.case} className="border border-border/60 rounded p-4">
                <div className="text-[13px] font-mono font-bold text-foreground mb-1">{c.case}</div>
                <div className="text-[8px] font-mono text-muted-foreground/70 mb-2 leading-relaxed">{c.finding}</div>
                <div className="border-l-2 border-primary/40 pl-3">
                  <div className="text-[7px] font-mono uppercase tracking-widest text-primary mb-1">What AITR + FAM-MT changes</div>
                  <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{c.aitr_relevance}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">The FAM-MT chain proves the discharge. AITR proves where the ship was. Together they close the enforcement evidence gap that has made MARPOL fraud systematic.</div>
          <p className="text-[13px] font-mono text-muted-foreground mb-5 leading-relaxed">
            AITR deploys as a hardware tap on the vessel's Class A AIS transponder NMEA 0183 serial output — no modification to the transponder itself, no regulatory approval required for the tap device. The sealed chain is maintained by the same edge module as FAM-MT. The extended PSC-BR hash is available to port state control inspectors via the VeriGate verification interface, accessible before the inspection team boards the vessel. Integration scope: NMEA serial tap hardware + AITR module + VeriGate anchor + PSC-BR extension.
          </p>
          <p className="text-[13px] font-mono text-amber-400/80 mb-5 leading-relaxed">
            IMO Carbon Intensity Indicator (CII) compliance chain is the natural follow-on — the same AITR voyage track infrastructure that enables MARPOL position enforcement also provides the verified fuel consumption + distance data for CII A-E annual rating calculation. Inquire about CII-CR (IMO 2023 Carbon Intensity Chain Receipt).
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@guardianposse.com" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request AITR Integration Scope
            </a>
            <Link href="/maritime-chain"   className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">FAM-MT Chain →</Link>
            <Link href="/verigate-pi-testbed"         className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">VeriGate →</Link>
            <Link href="/layer2-topology-forensics" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">L2TER →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[13px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-AITR-001 Rev A · 2026</div>
          <div>GP-#320 (AITR): preparing stage — not yet filed. MARPOL (International Convention for the Prevention of Pollution from Ships), SOLAS (International Convention for the Safety of Life at Sea), IEC 61162-1 (NMEA 0183 maritime navigation standard), IEC 62388 (AIS Class A requirements), and IMO instruments cited as the regulatory and standards context within which AIS messages are produced and enforced — AITR does not claim any IP in these international instruments or standards. The method of sealing AIS transponder message streams at the vessel's serial output bus with a CRTA chain that binds position records to FAM-MT discharge receipts and detects dark-ship events as sealed gap receipts is the subject of the GP-#320 patent claim. PCM-CCVII = PCM Roman numeral 207. FAM-MT (GP-#198–#203) is a separate Guardian Posse invention family that AITR extends. Enforcement case studies cited are from publicly available court records and press releases.</div>
        </div>
      </div>
    </div>
  );
}
