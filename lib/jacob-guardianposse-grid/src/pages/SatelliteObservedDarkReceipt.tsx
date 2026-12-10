/**
 * /satellite-observed-dark-receipt
 * Satellite Observed Dark Receipt (SODR) — GP-#321 · PCM-CCVIII
 *
 * The on-host recording insight: a submarine seals evidence during a dive
 * before it can communicate with anyone. The chain was sealed underwater —
 * the surface upload is just a transmission. The record's authenticity comes
 * from the fact that no external party could have modified it before upload.
 *
 * Satellites have the same property. A Low Earth Orbit satellite passes over
 * a maritime or terrestrial target for ~2–8 minutes per pass. During that
 * window, it either detects AIS/RF emissions from a vessel or it does not.
 * The satellite knows its own position, what it could detect given its
 * geometry, and exactly when the signal was present or absent.
 *
 * The SODR seals that observation ON ORBIT — before downlink. When the
 * satellite downlinks to a ground station 15–90 minutes later, the receipt
 * carries an on-orbit timestamp and the satellite's ephemeris at observation
 * time. No ground station operator, no shipping company, no government
 * can modify the observation record — because it was sealed in orbit before
 * any of them received it.
 *
 * SODR bridges the AITR vessel-side chain (what the vessel's own transponder
 * bus recorded) with the independent satellite observation (what an orbit-based
 * receiver actually saw). A vessel that claims its transponder malfunctioned
 * during a discharge event faces a dual-receipt chain: its own gap_receipt
 * says when the transponder went off, and the SODR says whether the satellite
 * observed the dark event from a geometry where it would have detected
 * a functioning transponder.
 */
import { useState } from "react";
import { Link } from "wouter";
import { Satellite, Radio, ShieldCheck, AlertTriangle, Globe, ChevronDown, ChevronUp, GitMerge, Activity } from "lucide-react";
import { IPNotice } from "@/components/IPNotice";
import { VerticalSectorHero } from "@/components/VerticalSectorHero";

/* ─── Satellite dark event detection taxonomy ────────────────────────────────── */
const DARK_TYPES = [
  {
    type: "AIS Dark — Class A Transponder Shutoff Observed from Orbit",
    orbitals: "Orbcomm Generation 2 · Spire Maritime (LEMUR) · exactEarth · HawkEye 360 (RF geolocation)",
    onHostRecording: "The satellite's AIS receiver begins logging signal events for all MMSI identifiers in its footprint from first detection at horizon ingress. For each MMSI that was active on the previous pass, the satellite checks for continued presence. If a previously-active MMSI is absent during a pass, the satellite generates a DARK_EVENT receipt on-orbit: satellite_id, pass_start_utc, pass_end_utc, mmsi_last_active (from previous pass), satellite_position_at_detection, footprint_radius_km (the geographic area covered), and a coverage_confidence score (accounting for atmospheric conditions and antenna geometry).",
    geometricProof: "The satellite's orbital position determines exactly which geographic area it was monitoring. AIS Class A transponders transmit on 161.975 MHz and 162.025 MHz with a range of ~40nm (74km) from shore stations and ~400nm (740km) from LEO orbit. If the satellite's footprint includes the vessel's last known position AND the satellite was above the horizon for that position, the absence of signal is meaningful — the vessel's transponder was not transmitting during that window.",
    multiPassBounding: "A single SODR from one pass establishes that the vessel was dark during pass N. A subsequent SODR from pass N+1 (typically 90–120 minutes later for LEO) establishes whether the vessel had reactivated. Together, the two SODRs bound the dark window: the vessel was dark for AT LEAST the time between passes. If pass N+1 also shows dark, the window extends. The receipt chain accumulates until re-detection — each pass-level SODR is linked to the previous by pass_sequence_mac.",
    aitrBridge: "If the vessel has AITR deployed, its gap_receipt says when the transponder went off and came back on. The SODR chain independently confirms whether the satellite observed the dark event. Agreement between the AITR gap_receipt and the SODR chain is strong corroboration. Disagreement — the AITR shows the transponder was on but the SODR shows no signal detected — is itself evidence: the transponder may be transmitting an extremely low power signal not detectable by satellite (a documented technique for near-shore AIS without satellite visibility).",
  },
  {
    type: "RF Emissions Dark — Radar and Radio Silence from Orbit",
    orbitals: "HawkEye 360 (RF geolocation payload) · Kleos Space · Unseenlabs · ICEYE (SAR + RF)",
    onHostRecording: "Beyond AIS, vessels emit RF across multiple bands: X-band navigation radar (9.2–9.5 GHz), VHF radio communications (156–174 MHz), INMARSAT-C distress alerts, and GMDSS equipment. Commercial RF geolocation satellites (particularly HawkEye 360 and Kleos) detect and geolocate RF emissions across a wide spectrum without the vessel's knowledge — the detection does not require any transponder cooperation. A vessel that disables its AIS transponder but leaves its navigation radar active is still visible to RF geolocation satellites.",
    geometricProof: "RF geolocation satellites use time-difference-of-arrival (TDOA) or frequency-difference-of-arrival (FDOA) between multiple satellite passes or satellite clusters to geolocate the RF source. The SODR for an RF dark event includes: detected_emission_types (AIS / radar / VHF / none), geolocation_uncertainty_km, and a consistency_with_ais_dark flag (whether the RF dark event matches the AIS dark event timing). A vessel with all RF emissions dark (AIS + radar + radio) simultaneously is a more significant dark event than AIS-only dark.",
    multiPassBounding: "RF geolocation dark events have shorter temporal resolution than AIS dark events because multiple satellite passes are required for TDOA geolocation. The SODR for RF dark includes which RF types were detectable vs. absent per pass, allowing investigators to trace the sequence: AIS dark at T+0, radar dark at T+15min, all-RF dark at T+20min, partial return at T+110min.",
    aitrBridge: "The AITR cannot monitor radar or radio silence (it only seals the AIS transponder bus). The SODR RF dark receipt is complementary: the vessel may have its AITR transponder record showing 'malfunctioned' but the RF geolocation satellite shows all other emissions also went silent at the same time — making the malfunction claim implausible.",
  },
  {
    type: "SAR Dark — Synthetic Aperture Radar Position vs. AIS Position Discrepancy",
    orbitals: "ICEYE · Capella Space · Umbra · MDA Chorus (formerly MDA / RADARSAT-2 successor)",
    onHostRecording: "SAR (Synthetic Aperture Radar) satellites image the ocean surface and can detect vessels as radar backscatter targets regardless of whether they are transmitting any RF emissions. A SAR image contains the vessel's actual physical position at image acquisition time. The SODR for a SAR dark event seals: sar_image_id (the acquisition reference), vessel_sar_position (derived from the radar backscatter target), vessel_ais_reported_position (the last AIS position), position_delta_km (the distance between the two), and image_acquisition_utc.",
    geometricProof: "SAR position discrepancy with AIS position is distinct evidence from an AIS dark event. A vessel that is spoofing its AIS position (transmitting a false location) will show as a SAR backscatter target at a DIFFERENT position than its AIS report. The SODR position_delta_km is the direct measurement of the spoof offset. Even if the vessel has an explanation for the position discrepancy (AIS updates every 10 seconds, SAR acquisition takes time), a delta >500m beyond normal AIS update latency is flagged.",
    multiPassBounding: "SAR multi-pass tracking can establish vessel trajectory — where the vessel physically went, based on radar backscatter targets, independent of any AIS position claims. A SODR trajectory chain from multiple SAR passes establishes the actual course during a dark or spoof event.",
    aitrBridge: "AITR position_delta_m is the vessel-side measurement of transponder vs. independent GNSS discrepancy. SODR position_delta_km is the satellite-side measurement of AIS reported position vs. actual SAR-observed position. Agreement between the two (both showing the same discrepancy) is very strong evidence of active position falsification.",
  },
  {
    type: "Cross-Constellation Corroboration — Multiple Satellite Operators Confirm the Same Dark Event",
    orbitals: "Any combination of: Spire Maritime + HawkEye 360 + Orbcomm + Capella Space — independent operators, independent ground systems",
    onHostRecording: "When two or more satellite operators independently detect the same dark event — different satellites, different ground stations, different orbital planes — the cross-constellation SODR chain is the highest-confidence form of dark event documentation. Each satellite's SODR is sealed independently on its own platform. A cross-constellation receipt bridge (CCR-Bridge) hashes the individual SODRs together: ccr_bridge_root = sha256(sodr_1_root ∥ sodr_2_root ∥ ... ∥ sodr_n_root). The cross-constellation bridge proves that multiple independent systems observed the same event — the vessel cannot claim all of them failed simultaneously.",
    geometricProof: "Different orbital planes cover the same geographic area at different angles and times. A dark event confirmed by satellites at different orbital inclinations rules out the geometric explanation (the vessel was simply not in the satellite's footprint) — because two satellites at different orbital planes have overlapping but non-identical footprints. If both confirm dark, the vessel was in the intersection of both footprints.",
    multiPassBounding: "Cross-constellation bounding gives tighter temporal resolution than single-constellation. If Spire (sun-synchronous orbit, ~100 min period) and Orbcomm (inclined orbit, ~90 min period) both confirm dark at T+15min and T+30min respectively, the dark window is bounded to a 15-minute window — much tighter than either satellite could achieve alone.",
    aitrBridge: "AITR vessel-side gap_receipt + cross-constellation SODR CCR-Bridge = the most complete dark event evidence package available: the vessel's own transponder bus records the shutoff, and multiple independent satellite systems independently confirm the absence of signal during a window when the geometry proves detection was possible.",
  },
];

/* ─── SODR receipt fields ────────────────────────────────────────────────────── */
const SODR_FIELDS = [
  { field: "sodr_id",                     cat: "Identifier",  note: "Unique per satellite pass per target vessel — one SODR per pass, chained across passes for the same dark event" },
  { field: "satellite_id",                cat: "Reference",   note: "Satellite identifier: NORAD catalog number + operator identifier + platform name — the identity of the observing asset" },
  { field: "satellite_ephemeris",         cat: "Evidence",    note: "Satellite position and velocity in ECI frame at observation time, derived from onboard GPS or star tracker — the geometric proof of what the satellite could detect" },
  { field: "footprint_polygon",           cat: "Evidence",    note: "The geographic footprint of the satellite's AIS/RF receiver at observation time — the area within which a transmitting vessel would have been detected" },
  { field: "coverage_confidence",         cat: "Evidence",    note: "0.0–1.0 score accounting for antenna geometry, atmospheric absorption, solar activity (for VHF), and known interference sources" },
  { field: "pass_start_utc",             cat: "Evidence",    note: "When the satellite's footprint first included the target geographic area (horizon ingress)" },
  { field: "pass_end_utc",               cat: "Evidence",    note: "When the footprint no longer included the target area (horizon egress)" },
  { field: "target_mmsi",                cat: "Reference",   note: "The vessel MMSI being tracked — set from prior pass detection, not from current pass (current pass may show silence)" },
  { field: "detection_result",           cat: "Evidence",    note: "DETECTED (signal present, position logged) / DARK (vessel in footprint, no signal) / NO_COVERAGE (vessel position outside footprint)" },
  { field: "last_detected_position",     cat: "Evidence",    note: "The vessel's last satellite-detected position — from the most recent pass where detection_result = DETECTED" },
  { field: "dark_window_lower_bound",    cat: "Evidence",    note: "The latest timestamp at which the vessel was DETECTED (beginning of the dark window)" },
  { field: "dark_window_upper_bound",    cat: "Evidence",    note: "The earliest timestamp at which the vessel was DETECTED again after dark (end of the dark window) — null if vessel still dark" },
  { field: "sar_position",              cat: "Evidence",    note: "If a SAR pass is available: vessel's physical position from radar backscatter — null if no concurrent SAR pass" },
  { field: "ais_sar_delta_km",          cat: "Evidence",    note: "Distance between AIS reported position and SAR physical position — null if no SAR; >0.5km triggers POSITION_DISCREPANCY flag" },
  { field: "rf_emissions_observed[]",   cat: "Evidence",    note: "Non-AIS RF emissions detected during pass: RADAR_XBAND / VHF_RADIO / INMARSAT / NONE — supports RF dark corroboration" },
  { field: "pass_sequence_mac",         cat: "Integrity",   note: "HMAC chaining this SODR to the previous pass SODR for the same vessel — the chain covers the entire tracking history" },
  { field: "aitr_gap_ref",             cat: "Reference",   note: "Reference to the AITR gap_receipt for the same dark window (if vessel has AITR deployed) — enables dual-receipt cross-validation" },
  { field: "on_orbit_timestamp",        cat: "Integrity",   note: "The timestamp at which this SODR was sealed on-orbit (before downlink) — cannot be modified by any ground-side party" },
  { field: "sodr_signature",            cat: "Integrity",   note: "Signed by the satellite's onboard HSM or payload signing key — the authenticity root is in orbit, not on the ground" },
  { field: "downlink_receipt",          cat: "Integrity",   note: "The ground station receipt of downlink: downlink_timestamp, ground_station_id, signal_integrity_verified — proves WHEN the ground received it, separate from when it was sealed in orbit" },
];

/* ─── On-orbit vs. ground-generated comparison ───────────────────────────────── */
const COMPARISON = [
  { aspect: "When is the receipt created?", onOrbit: "Sealed on-orbit during the pass window, before downlink", groundGen: "Generated by ground software after processing the downlinked raw data — minutes to hours after observation" },
  { aspect: "Who could modify the record?", onOrbit: "No one — the record was sealed before it reached Earth", groundGen: "Ground station operator, data processing pipeline, or anyone with access to the ground system before the receipt is published" },
  { aspect: "What is the integrity root?", onOrbit: "The satellite's onboard HSM or payload key — physically in orbit", groundGen: "The ground processing system's key — physically accessible on Earth" },
  { aspect: "What does the timestamp prove?", onOrbit: "When the satellite observed the event — independent of ground reception", groundGen: "When the ground system processed the data — could be delayed or backdated" },
  { aspect: "Who can dispute it?", onOrbit: "Only by arguing the satellite's key was compromised or the ephemeris is wrong — both independently verifiable from published orbital data", groundGen: "The ground processing pipeline integrity must be trusted — its key management is not independently verifiable" },
  { aspect: "Analogy", onOrbit: "Submarine seals evidence during dive — chain was sealed before surfacing, upload is just transmission", groundGen: "Submarine fills out paperwork on shore after the dive — the record could have been created at any point" },
];

function DarkCard({ d, open, toggle }: { d: typeof DARK_TYPES[0]; open: boolean; toggle: () => void }) {
  return (
    <div className="border border-border/60 rounded overflow-hidden">
      <button onClick={toggle} className="w-full text-left px-4 py-3 flex items-start justify-between gap-4 hover:bg-primary/5 transition-colors">
        <div className="flex-1">
          <div className="text-[13px] font-mono font-bold text-foreground mb-0.5">{d.type}</div>
          <div className="text-[8px] font-mono text-muted-foreground/60">{d.orbitals}</div>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0 mt-1" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0 mt-1" />}
      </button>
      {open && (
        <div className="px-4 pb-4 pt-1 border-t border-border/40 space-y-3">
          <div>
            <div className="text-[7px] font-mono uppercase tracking-widest text-primary mb-1">On-host recording — what the satellite seals in orbit</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{d.onHostRecording}</p>
          </div>
          <div className="border-l-2 border-sky-500/30 pl-3">
            <div className="text-[7px] font-mono uppercase tracking-widest text-sky-400/80 mb-1">Geometric proof of coverage</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{d.geometricProof}</p>
          </div>
          <div className="border-l-2 border-amber-500/30 pl-3">
            <div className="text-[7px] font-mono uppercase tracking-widest text-amber-400/80 mb-1">Multi-pass bounding of the dark window</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{d.multiPassBounding}</p>
          </div>
          <div className="border-l-2 border-primary/40 pl-3">
            <div className="text-[7px] font-mono uppercase tracking-widest text-primary mb-1">AITR bridge — vessel-side + satellite-side dual receipt</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{d.aitrBridge}</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SatelliteObservedDarkReceipt() {
  const [openDark, setOpenDark] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-background text-foreground">

      <VerticalSectorHero
        title="Satellite Observed Dark Receipt"
        accentWord="Dark"
        subtitle="Tamper-evident receipts for dark-window orbital passes — vessel absence provable to flag state, insurance, and port state control"
        sector="Space & Satellite"
        gp="GP-#321"
        pcm="PCM-CCVIII"
        accent="amber"
        tags={["Maritime Domain Awareness", "OFAC", "BIMCO", "IMO Flag State", "USCG"]}
      />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10 pcm-panel-bg">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            Satellite Observed Dark Receipt · Guardian Posse × VeriGate
          </span>
          <div className="flex items-center gap-4">
            <Link href="/ais-track-integrity" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">AITR →</Link>
            <Link href="/maritime-chain"      className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">MARPOL Chain →</Link>
            <Link href="/verigate-pi-testbed"            className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">VeriGate →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: Maritime Domain Awareness · USCG · OFAC · BIMCO · P&I Clubs · IMO Flag State Authorities · Satellite Intelligence · Port State Control · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Satellite Observed Dark Receipt</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            The Submarine Principle Applied to Orbit — The Receipt Is Sealed Before the Satellite Downlinks. No Ground Operator Can Modify What Was Observed in Space
          </p>
          <div className="flex flex-wrap gap-4 text-[13px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-SODR-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">GP-#321 SODR · PCM-CCVIII — PREPARING FOR FILING</span>
            <span className="text-sky-400 font-bold">BRIDGES: AITR (GP-#320) · FAM-MT GP-#198–203 · VeriGate (GP-#01/02)</span>
            <span className="text-teal-400 font-bold">EXTENDS: WSV on-host recording pattern (GP-#282–284)</span>
          </div>

          {/* The core insight */}
          <div className="mt-5 border border-primary/30 bg-primary/5 rounded p-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-3">The on-host recording principle — submarines to satellites</div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  label: "Submarine (WSV/UAV offline pattern)",
                  desc: "A submarine records sensor and evidence data during the dive when it has no communications. The chain is sealed ON BOARD before surfacing. When it uploads, the receipt's authenticity is rooted in the time it was sealed — not the time it was transmitted. No surface operator could have influenced the sealed chain.",
                  color: "border-sky-500/30 text-sky-400",
                },
                {
                  label: "Satellite (SODR)",
                  desc: "A satellite seals its observation receipt ON ORBIT during the pass window. When it downlinks to a ground station 15–90 minutes later, the receipt carries an on-orbit timestamp and the satellite's ephemeris. The ground station receives the sealed receipt — it doesn't generate it. The chain's integrity root is in orbit.",
                  color: "border-primary/30 text-primary",
                },
                {
                  label: "Vessel (AITR)",
                  desc: "A vessel seals AIS transponder events at the hardware bus — before any logbook entry, before any shoreside upload. The AITR's integrity root is the vessel's own hardware. Together, AITR (vessel side) + SODR (satellite side) create an evidence package where two independent hardware-rooted chains describe the same dark event.",
                  color: "border-teal-500/30 text-teal-400",
                },
              ].map(c => (
                <div key={c.label} className={`border rounded p-3 ${c.color.split(' ')[0]}`}>
                  <div className={`text-[8px] font-mono font-bold mb-2 ${c.color.split(' ')[1]}`}>{c.label}</div>
                  <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{c.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Dark event types */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Satellite className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground">§1 — Four Classes of Satellite-Observed Dark Events — On-Host Recording and Evidence Structure</div>
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mb-4 leading-relaxed">
            Each dark event class uses a different satellite payload type and produces a different evidence record. AIS dark is detected by VHF receivers. RF dark is detected by wideband RF geolocation payloads. SAR dark is position discrepancy detected by radar imaging. Cross-constellation is the multi-operator corroboration bridge. All four seal the receipt on-orbit before any ground station receives it.
          </p>
          <div className="space-y-1.5">
            {DARK_TYPES.map((d, i) => (
              <DarkCard key={d.type} d={d} open={openDark === i} toggle={() => setOpenDark(openDark === i ? null : i)} />
            ))}
          </div>
        </div>

        {/* PCM Innovation Square — GP-#321 SODR */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-5">
            <div className="h-px flex-1 bg-gradient-to-r from-transparent to-border/30" />
            <span className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground">GP Invention</span>
            <div className="h-px flex-1 bg-gradient-to-l from-transparent to-border/30" />
          </div>
          <div className="rounded-2xl border border-teal-500/40 bg-teal-500/6 p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-black/30 text-teal-400">
                <Satellite className="w-6 h-6" />
              </div>
              <div className="text-right">
                <span className="text-[13px] font-mono font-bold border border-teal-500/40 rounded px-1.5 py-px text-teal-400">GP-#321</span>
                <div className="text-[13px] font-mono text-muted-foreground/50 mt-0.5">PCM-CCVIII</div>
              </div>
            </div>
            <div>
              <div className="text-[13px] font-bold font-mono tracking-widest text-teal-400">SODR</div>
              <div className="text-lg font-semibold text-foreground mt-0.5">Satellite Observed Dark Receipt</div>
              <div className="text-[13px] font-mono text-muted-foreground/70 mt-1 leading-relaxed">
                The on-orbit recording principle: the satellite seals the dark event receipt BEFORE downlink. No ground operator can modify what was observed in space. The record's authenticity root is in orbit — not on Earth.
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-teal-500/20">
              {[
                { label: "Pattern", val: "Submarine on-host recording applied to orbit", color: "text-teal-300" },
                { label: "Bridges", val: "AITR (GP-#320) · FAM-MT (GP-#198–203) · VeriGate (GP-#01/02)", color: "text-teal-300" },
                { label: "Status", val: "Preparing for filing", color: "text-amber-400" },
              ].map(f => (
                <div key={f.label}>
                  <div className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground/40 mb-0.5">{f.label}</div>
                  <div className={`text-[13px] font-mono leading-snug ${f.color}`}>{f.val}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* On-orbit vs. ground-generated */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground">§2 — On-Orbit vs. Ground-Generated Receipts — Why the Sealing Location Matters</div>
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mb-4 leading-relaxed">
            Current commercial maritime intelligence products (SpaceEye-X, Windward, SkyTruth, Orbital Insight) process satellite data on the ground and produce vessel dark-event reports that are generated after the fact. The report's integrity depends on the ground processing system's key management. SODR seals the observation at the source — in orbit — making the ground system a transport, not a trust anchor.
          </p>
          <div className="border border-border/60 rounded overflow-hidden">
            <div className="grid grid-cols-12 text-[8px] font-mono uppercase tracking-widest text-muted-foreground px-4 py-2 border-b border-border/40 bg-muted/5">
              <span className="col-span-3">Aspect</span>
              <span className="col-span-4 text-primary">On-Orbit (SODR)</span>
              <span className="col-span-5 text-amber-400/70">Ground-Generated (current practice)</span>
            </div>
            {COMPARISON.map((c, i) => (
              <div key={c.aspect} className={`grid grid-cols-12 px-4 py-2.5 text-[13px] font-mono items-start gap-2 ${i % 2 === 0 ? "" : "bg-muted/5"}`}>
                <span className="col-span-3 text-muted-foreground/70 leading-relaxed">{c.aspect}</span>
                <span className="col-span-4 text-foreground leading-relaxed">{c.onOrbit}</span>
                <span className="col-span-5 text-muted-foreground/60 leading-relaxed">{c.groundGen}</span>
              </div>
            ))}
          </div>
        </div>

        {/* SODR receipt structure */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-2">§3 — SODR Receipt Structure (GP-#321 · PCM-CCVIII)</div>
          <IPNotice context="SODR on-orbit receipt field architecture and multi-pass dark window bounding protocol" />
          <p className="text-[13px] font-mono text-muted-foreground mb-4 leading-relaxed">
            The SODR chain is structured per vessel per satellite pass. Each pass produces one SODR. The pass_sequence_mac chains passes together so the complete tracking history for a vessel is one continuous receipt chain across multiple satellites and multiple operators. The cross-constellation CCR-Bridge hashes the individual operator chains together.
          </p>
          <div className="border border-border/60 rounded overflow-hidden">
            <div className="grid grid-cols-12 text-[8px] font-mono uppercase tracking-widest text-muted-foreground px-4 py-2 border-b border-border/40 bg-muted/5">
              <span className="col-span-4">Field</span><span className="col-span-2">Category</span><span className="col-span-6">Capability</span>
            </div>
            {SODR_FIELDS.map((f, i) => (
              <div key={f.field} className={`grid grid-cols-12 px-4 py-2.5 text-[13px] font-mono items-start gap-2 ${i % 2 === 0 ? "" : "bg-muted/5"}`}>
                <span className="col-span-4 text-primary font-bold break-all">{f.field}</span>
                <span className="col-span-2 text-muted-foreground/70">{f.cat}</span>
                <span className="col-span-6 text-muted-foreground leading-relaxed">{f.note}</span>
              </div>
            ))}
          </div>
        </div>

        {/* AITR + SODR dual receipt chain */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <GitMerge className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground">§4 — AITR + SODR Dual Receipt Chain — The Complete Dark Event Evidence Package</div>
          </div>
          <div className="border border-primary/30 bg-primary/5 rounded p-5 mb-4">
            <div className="text-[13px] font-mono font-bold text-primary mb-3">dark_event_evidence_root = sha256(aitr_gap_receipt_root ∥ sodr_chain_root ∥ ccr_bridge_root)</div>
            <div className="space-y-3">
              {[
                {
                  label: "AITR gap_receipt_root",
                  source: "Vessel's own transponder bus (GP-#320)",
                  desc: "The vessel's sealed record of when its transponder went off and came back on. Sealed at the hardware bus — rooted in the vessel's own key. Cannot be modified by any shore-side party.",
                  color: "text-teal-400",
                },
                {
                  label: "SODR chain_root",
                  source: "Satellite observation, sealed on-orbit (GP-#321)",
                  desc: "The satellite's sealed observation of whether the vessel's signal was present or absent during each pass. The pass_sequence_mac chains the dark window across multiple passes. Sealed in orbit — rooted in the satellite's key.",
                  color: "text-sky-400",
                },
                {
                  label: "CCR-Bridge root",
                  source: "Cross-constellation corroboration (GP-#321 §4)",
                  desc: "When two or more satellite operators independently confirm the same dark event, the CCR-Bridge hashes their individual SODR chains together. Multiple independent observations from multiple orbital planes — the vessel cannot claim all of them failed simultaneously.",
                  color: "text-primary",
                },
              ].map(r => (
                <div key={r.label} className="flex items-start gap-3">
                  <div className={`text-[13px] font-mono font-bold w-36 shrink-0 mt-0.5 ${r.color}`}>{r.label}</div>
                  <div>
                    <div className="text-[8px] font-mono text-muted-foreground/60 mb-0.5">{r.source}</div>
                    <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{r.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="border border-emerald-500/30 bg-emerald-500/5 rounded p-3">
              <div className="text-[8px] font-mono uppercase tracking-widest text-emerald-400 mb-2">When AITR and SODR agree</div>
              <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">The vessel's own record says the transponder went off at T+0 and came back at T+45min. The SODR chain shows the satellite saw dark during passes covering that window. Agreement = strong corroboration. The dual-receipt chain is the inspector's primary evidence package — no witness testimony required to establish the dark event.</p>
            </div>
            <div className="border border-red-500/30 bg-red-500/5 rounded p-3">
              <div className="text-[8px] font-mono uppercase tracking-widest text-red-400 mb-2">When AITR and SODR disagree</div>
              <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">The vessel's AITR shows no gap (transponder always on). The SODR shows the satellite observed no signal during a pass where coverage_confidence = 0.94. Disagreement = the transponder may have been transmitting at sub-detectable power, or using a directional antenna aimed away from the satellite. The discrepancy itself is the evidence of evasion — and it's documented in the chain.</p>
            </div>
          </div>
        </div>

        {/* Regulatory chain */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Globe className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground">§5 — Regulatory Disclosure Chain — From Satellite to Enforcement Authority</div>
          </div>
          <div className="space-y-1.5">
            {[
              { level: "On-orbit sealing", desc: "SODR sealed by satellite during pass. pass_sequence_mac chains to prior pass. on_orbit_timestamp immutable — ground cannot modify it.", badge: "ORBIT", col: "text-sky-400 border-sky-500/40" },
              { level: "Downlink receipt", desc: "Ground station records downlink_timestamp and signal_integrity_verified. The SODR arrives at Earth sealed — the ground station is a witness to receipt, not a creator of the evidence.", badge: "GROUND STATION", col: "text-muted-foreground border-border/40" },
              { level: "VeriGate anchor", desc: "The SODR chain_root is submitted to VeriGate at downlink. The VeriGate anchor provides an independent timestamp for when the satellite evidence arrived on the public record — separate from and after the on_orbit_timestamp.", badge: "VERIGATE", col: "text-primary border-primary/40" },
              { level: "AITR correlation", desc: "The vessel's AITR gap_receipt is cross-referenced against the SODR chain. The dark_event_evidence_root binds both. This happens automatically when both chains share the same target MMSI and overlapping time windows.", badge: "DUAL RECEIPT", col: "text-teal-400 border-teal-500/40" },
              { level: "PSC-BR extension", desc: "The extended PSC-BR hash (FAM-MT GP-#202 + AITR GP-#320 + SODR GP-#321) is the complete inspector evidence package. Port state control inspector boards the vessel. One hash. MARPOL sensor data + AIS position track + satellite dark observation.", badge: "INSPECTOR", col: "text-emerald-400 border-emerald-500/40" },
              { level: "Regulatory disclosure", desc: "USCG, OFAC, Paris MOU, Tokyo MOU, and flag state authorities receive the evidence package with a complete chain of custody from sensor bus → AIS transponder bus → satellite orbit → VeriGate anchor → inspector receipt. The integrity root for each layer is independent — compromising one layer does not compromise the others.", badge: "ENFORCEMENT", col: "text-violet-400 border-violet-500/40" },
            ].map((r, i, arr) => (
              <div key={r.level} className="flex items-start gap-3">
                <div className="flex flex-col items-center w-24 shrink-0">
                  <div className={`text-[7px] font-mono font-bold border px-1.5 py-0.5 rounded whitespace-nowrap ${r.col}`}>{r.badge}</div>
                  {i < arr.length - 1 && <div className="w-px h-3 bg-border/30 my-0.5" />}
                </div>
                <div className="border border-border/40 rounded p-2.5 flex-1 mb-0.5">
                  <div className="text-[13px] font-mono font-bold text-foreground mb-0.5">{r.level}</div>
                  <p className="text-[8px] font-mono text-muted-foreground leading-relaxed">{r.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">The receipt was sealed before it left orbit. The satellite is the witness. The chain proves what it saw — independent of everything on the ground.</div>
          <p className="text-[13px] font-mono text-muted-foreground mb-5 leading-relaxed">
            SODR deploys as a firmware payload on satellite AIS receivers, RF geolocation payloads, and SAR ground processing pipelines that are willing to seal receipts before publishing data products. The on-orbit sealing capability requires a payload signing key provisioned at satellite commissioning (similar to how a submarine is commissioned with its own cryptographic identity). Integration scope: satellite payload firmware + on-orbit receipt generation module + downlink receipt + VeriGate anchor submission + AITR cross-correlation bridge.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@guardianposse.com" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request SODR Integration Scope
            </a>
            <Link href="/ais-track-integrity" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">AITR →</Link>
            <Link href="/maritime-chain"      className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">MARPOL Chain →</Link>
            <Link href="/verigate-pi-testbed"            className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">VeriGate →</Link>
            <Link href="/wsv-continuity"      className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">WSV On-Host Pattern →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[13px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-SODR-001 Rev A · 2026</div>
          <div>GP-#321 (SODR): preparing stage — not yet filed. MARPOL, SOLAS, IEC 61162-1 (NMEA/AIS), ITU Radio Regulations (AIS frequency assignments), and IMO instruments cited as the international regulatory context — SODR does not claim IP in these instruments. Satellite operators named (Orbcomm, Spire, exactEarth, HawkEye 360, ICEYE, Capella Space, Umbra) are independent third parties whose existing platforms provide the observation infrastructure — SODR is a receipt-generation protocol deployable on existing payloads, not a claim on those operators' technology. The method of sealing satellite observation receipts on-orbit before downlink, chaining passes with a MAC sequence, and cross-correlating with vessel-side AITR gap receipts into a dual-receipt dark event evidence package is the subject of the GP-#321 patent claim. PCM-CCVIII = PCM Roman numeral 208.</div>
        </div>
      </div>
    </div>
  );
}
