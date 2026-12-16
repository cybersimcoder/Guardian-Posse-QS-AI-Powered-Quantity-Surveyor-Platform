/**
 * Maritime Exclusion Zone Drone Receipt (MEZDR) — GP-#332 · PCM-CCXIX
 *
 * Maritime exclusion zones have different declaring authorities, temporal dynamics,
 * and regulatory frameworks than FAA geofences. MEZDR covers authorization for
 * drone entry into maritime exclusion zones, observation chain inside the zone,
 * and exit compliance — all under the maritime authority's jurisdiction, not the FAA's.
 */

import { IPNotice } from "@/components/IPNotice";
import {
  MapPin, Shield, Clock, CheckCircle2, AlertTriangle, ExternalLink,
  ChevronRight, GitMerge, Navigation, Anchor, Eye, AlertOctagon,
  Activity, Lock, ArrowDownUp,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Maritime exclusion zone taxonomy
// ─────────────────────────────────────────────────────────────────────────────

const ZONE_TYPES = [
  {
    type: "SAFETY_ZONE_500M",
    authority: "Offshore platform operator / coastal state",
    framework: "UNCLOS Art. 60(4–6)",
    color: "text-amber-400 border-amber-500/30 bg-amber-500/8",
    desc: "500-meter safety zone around artificial islands, installations, and structures in the EEZ. Declared by the coastal state and operated by the facility operator. All vessels — and drones — must receive authorization before entry.",
    duration: "Permanent while structure exists — zone does not expire, but authorization windows are time-bounded",
    declaring: "Coastal state authority (BSEE in US, OGA in UK, NOAA for marine protected areas)",
    drone_relevance: "Inspection drones for offshore wind, oil platform, cable landing stations. MEZDR proves the drone was authorized before entry, and what it observed inside the zone.",
  },
  {
    type: "NAVAL_EXCLUSION",
    authority: "Naval commander / fleet commander",
    framework: "UNCLOS Art. 95 + DoD EM-PEL",
    color: "text-red-400 border-red-500/30 bg-red-500/8",
    desc: "Naval exclusion zones declared around active fleet operations, weapons testing ranges, or operational security areas. Temporal — declared for an operation and expire when the operation ends. Unauthorized drone entry is a security violation with prosecution implications.",
    duration: "Mission-specific — declared and expired per operation; zones can change during multi-day exercises",
    declaring: "Fleet commander or range safety officer — NOTAM-equivalent maritime notice (HYDROLANT/HYDROPAC)",
    drone_relevance: "Contractor inspection drones for naval vessel maintenance, authorized intelligence collection. MEZDR proves authorization from fleet commander — the only authority that can grant entry.",
  },
  {
    type: "VESSEL_SAFETY_ZONE",
    authority: "Vessel master / port authority",
    framework: "COLREGS Rules 8/16/17",
    color: "text-cyan-400 border-cyan-500/30 bg-cyan-500/8",
    desc: "Dynamic safety zone around a specific vessel — declared by the vessel master (particularly for vessels in distress, vessels carrying dangerous cargo, or vessels engaged in restricted operations). Zone moves with the vessel.",
    duration: "Dynamic — zone follows vessel movement, expires when special condition ends",
    declaring: "Vessel master — SOLAS Chapter V provisions for vessels restricted in ability to maneuver",
    drone_relevance: "SAR drone operations coordinating with vessels in distress. Maritime interdiction drone operations. MEZDR proves the drone was operating inside the vessel's safety zone under the master's authorization.",
  },
  {
    type: "EMERGENCY_ZONE",
    authority: "Maritime rescue coordination center (MRCC)",
    framework: "SOLAS Chapter V Regulation 33",
    color: "text-violet-400 border-violet-500/30 bg-violet-500/8",
    desc: "Emergency exclusion zone declared around a maritime search and rescue operation, oil spill response, or maritime accident. Access restricted to authorized response assets — including drones that are part of the response.",
    duration: "Temporary — exists only for the duration of the emergency; MRCC closes the zone on resolution",
    declaring: "USCG MRCC, UK Coastguard, or equivalent national maritime rescue authority",
    drone_relevance: "SAR drones, survey drones for spill response, damage assessment drones. MEZDR proves the drone was an authorized response asset — separating it from voyeur/media drones that entered without authorization.",
  },
  {
    type: "RESTRICTED_FISHING",
    authority: "Fisheries management organization (RFO)",
    framework: "UNCLOS Art. 62/73 + CCAMLR/NAFO/IOTC",
    color: "text-emerald-400 border-emerald-500/30 bg-emerald-500/8",
    desc: "Restricted fishing zone where fishing is prohibited, limited by season, or limited by vessel type. Patrol drones authorized by the RFO may enter to conduct surveillance. Unauthorized drone entry could be classified as interference with fisheries enforcement.",
    duration: "Seasonal or permanent — defined by fisheries management measures",
    declaring: "Regional fisheries management organization or coastal state fisheries authority",
    drone_relevance: "IUU fishing patrol drones authorized by RFO. MEZDR proves the patrol drone was authorized to enter the restricted zone — critical when drone evidence is used to prosecute IUU fishing.",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// How MEZDR differs from BVLOS GEO-AR
// ─────────────────────────────────────────────────────────────────────────────

const DIFFERENTIATORS = [
  { dimension: "Declaring authority", bvlosGeoAr: "FAA (or national CAA) — aviation authority", mezdr: "Maritime authority: port authority, naval commander, platform operator, MRCC, RFO" },
  { dimension: "Zone boundary definition", bvlosGeoAr: "Static GPS polygon registered with aviation authority", mezdr: "Dynamic (vessel safety zones move), or precisely surveyed (500m circles), or operationally declared (naval zones)" },
  { dimension: "Zone temporal validity", bvlosGeoAr: "Filed with aviation authority — stable over time", mezdr: "Mission-specific or emergency-specific — can be declared and expired within hours; must check zone validity at time of entry" },
  { dimension: "Regulatory framework", bvlosGeoAr: "14 CFR Part 107, ICAO Annex 11 (airspace)", mezdr: "UNCLOS, COLREGS, SOLAS, IMO circulars, fisheries management measures" },
  { dimension: "Authorization grantor", bvlosGeoAr: "FAA LAANC / waiver system — automated", mezdr: "Zone-declaring authority — manual authorization from maritime official, not an automated system" },
  { dimension: "Evidence of observation inside zone", bvlosGeoAr: "GEO-AR proves drone stayed inside geofence", mezdr: "MEZDR proves drone was authorized AND proves what drone observed inside zone (observation chain bound to zone authorization)" },
  { dimension: "Overlap with other frameworks", bvlosGeoAr: "None — purely aviation", mezdr: "May overlap with ICAO (if zone is in controlled airspace) AND maritime law. VLDAR (GP-#331) covers vessel-launched scenario" },
];

const PROOF_CLAIMS = [
  {
    id: "MEZDR.1",
    label: "Zone Temporal Validity at Entry",
    text: "The zone_valid_start and zone_valid_end timestamps in the MEZDR receipt are bound in the HMAC at zone declaration time — not at entry time. The drone's entry_ts must fall within the zone's valid window. Entry before zone_valid_start or after zone_valid_end is structural proof of unauthorized entry — no investigation needed.",
  },
  {
    id: "MEZDR.2",
    label: "Declaring Authority Non-Repudiation",
    text: "The maritime authority who declared the zone and granted entry authorization is bound in the MEZDR receipt. Unlike FAA LAANC (automated, impersonal), maritime zone authorization is granted by a named official (fleet commander, port captain, MRCC coordinator). That official's identity is in the HMAC — they cannot deny having granted authorization.",
  },
  {
    id: "MEZDR.3",
    label: "Authorized Observation Binding",
    text: "All drone observations made inside the zone are committed to the MEZDR observation chain. The observation_chain_head binds what the drone observed inside the zone to the zone authorization receipt. Observations inside the zone are authorized evidence — they were made by an authorized drone, inside an active zone, with the observation chain proving no frames were added or removed.",
  },
  {
    id: "MEZDR.4",
    label: "Exit Compliance Detection",
    text: "The MEZDR receipt binds the drone's exit_ts. An exit_ts later than zone_valid_end is structural proof of overstay — the drone operated inside the zone after authorization expired. Conversely, an ASEFR receipt (GP-#330) referencing observations made inside the zone, outside the MEZDR authorization window, is structural proof of unauthorized observation.",
  },
  {
    id: "MEZDR.5",
    label: "Zone Type Regulatory Mapping",
    text: "The zone_type field (SAFETY_ZONE_500M / NAVAL_EXCLUSION / VESSEL_SAFETY_ZONE / EMERGENCY_ZONE / RESTRICTED_FISHING) maps directly to the specific regulatory framework applying to that zone. An auditor reviewing a MEZDR receipt can immediately identify the regulatory basis without additional investigation — the zone type is bound in the receipt at declaration time.",
  },
];

export default function MaritimeExclusionZoneDroneReceipt() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-14">

        {/* ── Masthead ──────────────────────────────────────────────────────── */}
        <div className="border border-border rounded-xl bg-muted/5 p-6 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-1 font-mono text-[13px] text-muted-foreground/60 uppercase tracking-widest">
            {[
              ["Doc#",    "GP-MEZDR-001"],
              ["Rev",     "1.0"],
              ["Issued",  "2026-07-15"],
              ["GP #",    "332"],
              ["PCM",     "CCXIX"],
              ["Bridges", "BvlosChain GEO-AR · VLDAR · ASEFR · VRC/SCR · WPR"],
            ].map(([k, v]) => (
              <div key={k}><span className="text-muted-foreground/40">{k}: </span><span className="text-foreground/70">{v}</span></div>
            ))}
          </div>
          <div className="border-t border-border pt-4 space-y-2">
            <div className="flex items-center gap-3">
              <MapPin className="w-5 h-5 text-primary shrink-0" />
              <h1 className="text-xl font-bold tracking-tight">Maritime Exclusion Zone Drone Receipt (MEZDR)</h1>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
              Maritime exclusion zones are declared by maritime authorities (not the FAA),
              are temporally dynamic, and operate under UNCLOS/COLREGS/SOLAS — not ICAO.
              MEZDR covers drone entry authorization from the maritime authority, observation
              chain inside the zone, and exit compliance — closing the gap between BVLOS
              geofence receipts (aviation domain) and maritime exclusion zone authority.
              GP-#332 · PCM-CCXIX.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {["UNCLOS Art. 60", "COLREGS Rule 8", "SOLAS V/33", "IMO Circ. 645", "CCAMLR CM 10-03"].map(r => (
                <span key={r} className="text-[13px] font-mono border border-primary/20 bg-primary/5 text-primary/80 px-2 py-0.5 rounded">{r}</span>
              ))}
            </div>
          </div>
        </div>

        {/* ── Bridge gap callout ────────────────────────────────────────────── */}
        <div className="border-l-2 border-red-500/40 bg-red-500/5 rounded-r-xl px-5 py-4 space-y-3">
          <p className="text-[13px] font-mono uppercase tracking-widest text-red-400">
            Bridge Gap — BVLOS Geofence ≠ Maritime Exclusion Zone
          </p>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            The BVLOS Chain's GEO-AR receipt proves a drone stayed within an FAA-registered
            geofence boundary. Maritime exclusion zones are a completely different construct:
            they are declared by maritime authorities who have no interface with the FAA system,
            they move with vessels, they can be declared and expired within hours during an
            emergency, and the consequences of unauthorized entry are maritime law violations
            (UNCLOS, SOLAS) not aviation violations (14 CFR). A drone operating in a maritime
            exclusion zone with only a BVLOS waiver has no receipt from the maritime authority.
            The maritime authority has no record of the drone's authorized entry. MEZDR closes
            the authority gap — a receipt from the maritime declaring authority, not the FAA.
          </p>
        </div>

        {/* ── §1: Zone taxonomy ─────────────────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§1</span>
            <h2 className="text-base font-bold">Maritime Exclusion Zone Taxonomy</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            Five distinct zone types, each with its own declaring authority, temporal dynamics,
            and regulatory framework. MEZDR covers all five — the zone_type field in the receipt
            determines which regulatory framework an auditor applies.
          </p>
          <div className="space-y-3">
            {ZONE_TYPES.map((z) => (
              <div key={z.type} className={`border rounded-xl overflow-hidden border-l-4 ${z.color}`}>
                <div className={`px-4 py-2.5 border-b border-border/30 flex items-center gap-3 ${z.color}`}>
                  <span className="text-[13px] font-mono font-bold">{z.type}</span>
                  <span className="text-[8px] font-mono opacity-50">— {z.framework}</span>
                </div>
                <div className="px-4 py-3 bg-muted/3 space-y-2">
                  <p className="text-[13px] text-muted-foreground leading-relaxed">{z.desc}</p>
                  <div className="grid sm:grid-cols-3 gap-2 text-[13px] font-mono">
                    <div className="space-y-0.5">
                      <p className="text-[8px] uppercase tracking-widest opacity-40">Declaring authority</p>
                      <p className="text-muted-foreground/60">{z.declaring}</p>
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-[8px] uppercase tracking-widest opacity-40">Duration</p>
                      <p className="text-muted-foreground/60">{z.duration}</p>
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-[8px] uppercase tracking-widest text-primary/40">Drone relevance</p>
                      <p className="text-primary/60">{z.drone_relevance}</p>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── §2: MEZDR vs. BVLOS GEO-AR ───────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§2</span>
            <h2 className="text-base font-bold">MEZDR vs. BVLOS GEO-AR — Why a New Invention</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full font-mono text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-border">
                  {["Dimension", "BVLOS GEO-AR (GP-#209)", "MEZDR (GP-#332)"].map(h => (
                    <th key={h} className="text-left py-2 pr-4 text-[13px] uppercase tracking-widest text-muted-foreground/50 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DIFFERENTIATORS.map(({ dimension, bvlosGeoAr, mezdr }) => (
                  <tr key={dimension} className="border-b border-border/40">
                    <td className="py-2.5 pr-4 text-muted-foreground/70 font-bold text-[13px]">{dimension}</td>
                    <td className="py-2.5 pr-4 text-amber-400/70">{bvlosGeoAr}</td>
                    <td className="py-2.5 text-primary/70">{mezdr}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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
            <h2 className="text-base font-bold">MEZDR Event Schema</h2>
          </div>
          <IPNotice context="MEZDR maritime exclusion zone drone authorization — maritime authority as declaring entity, zone temporal validity binding, observation chain inside zone" />
          <div className="overflow-x-auto">
            <table className="w-full font-mono text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-border">
                  {["Field", "Type", "Description"].map(h => (
                    <th key={h} className="text-left py-2 pr-4 text-[13px] uppercase tracking-widest text-muted-foreground/50 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  ["mezdr_id",                "string",    "Unique identifier for this zone authorization instance"],
                  ["zone_id",                 "string",    "Unique identifier for the maritime exclusion zone"],
                  ["zone_type",               "enum",      "SAFETY_ZONE_500M / NAVAL_EXCLUSION / VESSEL_SAFETY_ZONE / EMERGENCY_ZONE / RESTRICTED_FISHING"],
                  ["zone_declaring_authority","string",    "Identity of the maritime authority declaring the zone — bound in HMAC"],
                  ["zone_boundary_hash",      "hex-64",    "SHA-256 of GPS polygon defining zone at declaration time — captures dynamic zones"],
                  ["zone_valid_start",        "ISO-8601",  "Zone declaration effective time — drone entry before this is unauthorized"],
                  ["zone_valid_end",          "ISO-8601",  "Zone expiry time — drone operation after this is unauthorized overstay"],
                  ["regulatory_basis",        "string",    "UNCLOS Art. 60 / COLREGS Rule 8 / SOLAS V/33 / IMO Circ. 645 / CCAMLR"],
                  ["drone_auth_id",           "string",    "Specific authorization reference from zone-declaring authority"],
                  ["authorized_purpose",      "string",    "INSPECTION / SAR / SURVEILLANCE / SURVEY / FISHERIES_PATROL"],
                  ["authorized_purpose_hash", "hex-64",    "SHA-256 of specific authorized activities — scope binding"],
                  ["entry_ts",                "ISO-8601",  "Actual drone entry timestamp — must be within zone_valid_start to zone_valid_end"],
                  ["exit_ts",                 "ISO-8601",  "Actual drone exit timestamp — must be ≤ zone_valid_end for compliance"],
                  ["observation_chain_head",  "hex-64",    "Chain head covering drone observations made inside the zone — authorized evidence"],
                  ["vldar_ref",               "hex-64?",   "Optional — VLDAR launch authorization head if vessel-launched (GP-#331)"],
                  ["asefr_refs",              "hex-64[]",  "Optional — ASEFR receipt heads for enforcement observations inside zone (GP-#330)"],
                  ["mezdr_head",              "hex-64",    "HMAC-derived receipt head — the zone authorization binding record"],
                ].map(([field, type, desc]) => (
                  <tr key={field} className="border-b border-border/40">
                    <td className="py-2 pr-4 text-primary/80 whitespace-nowrap font-bold">{field}</td>
                    <td className="py-2 pr-4 text-amber-400/60 text-[8px] whitespace-nowrap">{type}</td>
                    <td className="py-2 text-muted-foreground/60 leading-snug">{desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ── §5: Complete drone-maritime chain ─────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§5</span>
            <h2 className="text-base font-bold">Complete Drone-Maritime Chain</h2>
          </div>
          <div className="space-y-1.5">
            {[
              { gp: "GP-#289/#290", abbr: "VRC/SCR", name: "Maritime Mesh Relay",                 role: "Drone footage relay through vessels — AIS-verified chain of custody", color: "text-teal-400", status: "existing" },
              { gp: "GP-#330",      abbr: "ASEFR",   name: "Air-Sea Evidence Fusion Receipt",      role: "Drone sensor position + vessel AIS MMSI + violation evidence — single enforcement receipt", color: "text-cyan-400", status: "new" },
              { gp: "GP-#331",      abbr: "VLDAR",   name: "Vessel-Launched Drone Auth Receipt",   role: "Vessel MMSI as C2 root — launch auth, comms-loss ROE, autonomous accountability", color: "text-violet-400", status: "new" },
              { gp: "GP-#332",      abbr: "MEZDR",   name: "Maritime Exclusion Zone Drone Receipt", role: "Maritime authority authorization — zone temporal validity, observation chain, exit compliance", color: "text-primary", status: "new" },
            ].map(({ gp, abbr, name, role, color, status }) => (
              <div key={gp} className={`flex items-start gap-4 px-4 py-3 rounded-lg border ${status === "new" ? "border-primary/20 bg-primary/5" : "border-border bg-muted/5"}`}>
                <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${color}`} />
                <div>
                  <p className={`text-[13px] font-mono font-bold ${color}`}>
                    {abbr} <span className="text-muted-foreground/40 font-normal">{gp}</span>
                    {status === "new" && <span className="ml-2 text-[8px] border border-primary/30 rounded px-1 py-0.5 text-primary/60">NEW</span>}
                    {" — "}{name}
                  </p>
                  <p className="text-[13px] font-mono text-muted-foreground/60 mt-0.5">{role}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── CTA ───────────────────────────────────────────────────────────── */}
        <div className="border border-primary/20 bg-primary/5 rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
              <p className="text-sm font-bold">Offshore Energy / Naval / Fisheries Procurement</p>
            </div>
            <p className="text-[13px] text-muted-foreground leading-relaxed max-w-xl">
              MEZDR addresses real operational gaps for offshore platform inspection (BSEE),
              naval exercise zone management (NAVSEA), and fisheries patrol (NOAA / CCAMLR).
              Complete Drone-Maritime Chain package: ASEFR (GP-#330) + VLDAR (GP-#331) +
              MEZDR (GP-#332) + existing VRC/SCR (GP-#289/#290). Briefings under NDA.
            </p>
          </div>
          <a
            href="mailto:kojie@guardianposse.com?subject=MEZDR%20GP-332%20Maritime%20Zone%20Inquiry&body=Requesting%20briefing%20on%20MEZDR%20(GP-%23332%20%C2%B7%20PCM-CCXIX)%20and%20the%20Drone-Maritime%20Chain%20package."
            className="shrink-0 inline-flex items-center gap-2 rounded-lg bg-primary text-primary-foreground px-4 py-2 text-xs font-mono font-bold hover:bg-primary/90 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            kojie@guardianposse.com
          </a>
        </div>

        <p className="text-[13px] font-mono text-muted-foreground/40 leading-relaxed border-t border-border/50 pt-6">
          GP-#332 (MEZDR) is a patent application of Guardian Posse, LLC under 35 U.S.C. §111 and §119(e).
          Drone-Maritime Chain: ASEFR (GP-#330), VLDAR (GP-#331), MEZDR (GP-#332).
          Guardian Posse, LLC — <a href="mailto:kojie@guardianposse.com" className="underline hover:text-primary transition-colors">kojie@guardianposse.com</a>
        </p>
      </div>
    </div>
  );
}
