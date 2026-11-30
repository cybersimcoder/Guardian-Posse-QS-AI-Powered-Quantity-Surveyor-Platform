/**
 * Air-Sea Evidence Fusion Receipt (ASEFR) — GP-#330 · PCM-CCXVII
 *
 * Binds a drone's sensor position + bearing to target + target vessel AIS MMSI
 * + regulatory violation evidence into one receipt, cross-validated against both
 * the drone imagery chain (VeriGate CRTA) and the AIS track integrity chain.
 * Closes the two-chain gap in maritime enforcement operations.
 */

import { IPNotice } from "@/components/IPNotice";
import {
  Crosshair, GitMerge, Hash, Shield, CheckCircle2, AlertTriangle,
  ExternalLink, ChevronRight, Link2, Network, Activity, Eye,
  Map, Anchor, Layers, FileText,
} from "lucide-react";

const USE_CASES = [
  {
    label: "MARPOL Annex I — Oil Discharge Enforcement",
    icon: Anchor,
    color: "text-teal-400 border-teal-500/30 bg-teal-500/8",
    scenario: "A maritime patrol drone observes a vessel discharging oil at sea. The drone's EO/IR imagery captures the discharge plume and the vessel's hull markings. Separately, AIS shows a vessel at that position at that time.",
    gapBefore: "Two parallel chains: drone imagery (VeriGate CRTA) and AIS track. No single record binds the observed vessel identity to the observed imagery. Defense argues the imagery could depict any vessel at that location.",
    afterASEFR: "ASEFR receipt binds: drone GPS at time of observation + bearing to target + target MMSI decoded from AIS at that timestamp + imagery CRTA head + AIS chain head + discharge evidence hash. The vessel cannot claim the imagery is of a different vessel — its AIS MMSI is bound in the same HMAC as the imagery.",
    regulatory: ["MARPOL Annex I Art. 4", "UNCLOS Art. 220", "33 U.S.C. §1902 (APPS)"],
  },
  {
    label: "OFAC Sanctions — Dark Ship Identification",
    icon: Eye,
    color: "text-violet-400 border-violet-500/30 bg-violet-500/8",
    scenario: "A drone tracks a vessel conducting a ship-to-ship transfer of sanctioned cargo. The vessel has disabled its AIS transponder. The drone observes the hull number and physical characteristics.",
    gapBefore: "Without AIS active, the imagery chain has no MMSI to bind to. Visual hull identification is sworn testimony, not a cryptographic receipt. The vessel claims the imagery is inconclusive.",
    afterASEFR: "ASEFR binds: drone position + target bearing + hull_identifier_hash (visual hull ID anchored from imagery CRTA) + last_known_mmsi (from AIS track before transponder shutoff, via AisTrackIntegrity gap_receipt) + ais_dark_entry_receipt_head. The identity chain from last known MMSI through AIS gap to visual observation is a single verifiable record.",
    regulatory: ["50 U.S.C. §1705 (IEEPA)", "OFAC SDN enforcement", "EO 13662 / 13685"],
  },
  {
    label: "IUU Fishing — Illegal Fishing Zone Evidence",
    icon: Map,
    color: "text-emerald-400 border-emerald-500/30 bg-emerald-500/8",
    scenario: "A fisheries patrol drone observes a vessel fishing inside an exclusive economic zone (EEZ) without a license. The vessel's AIS shows it in international waters, but drone GPS places it 12 miles inside the EEZ boundary.",
    gapBefore: "AIS shows one position; drone GPS shows another. Without a bound receipt tying drone sensor position to vessel position at the same timestamp, the vessel's AIS record (showing it in international waters) is as valid as the drone's position (showing it inside the EEZ). Two conflicting records, neither provably authoritative.",
    afterASEFR: "ASEFR binds: drone GPS (hardware-rooted CRTA) + target vessel AIS MMSI + target_position_hash from drone optical range-bearing + eez_boundary_hash + vessel_AIS_position_hash. The ASEFR proves the drone was at a position inside the EEZ, the vessel MMSI was observed at bearing X, range Y — placing it inside the EEZ boundary. The AIS discrepancy is itself evidence of AIS manipulation (AisTrackIntegrity covers this).",
    regulatory: ["UNCLOS Art. 73", "16 U.S.C. §1861 (Magnuson-Stevens)", "CCAMLR Conservation Measure 10-03"],
  },
  {
    label: "Piracy — Evidence Chain for Prosecution",
    icon: Shield,
    color: "text-red-400 border-red-500/30 bg-red-500/8",
    scenario: "A naval drone observes a piracy attack in progress — a fast attack craft approaching a merchant vessel. The drone images the attack craft and captures the merchant vessel's distress position. Evidence must survive international prosecution.",
    gapBefore: "Drone footage is powerful evidence but can be challenged as edited or out-of-context without chain of custody. The attack craft's identity must be linked to the imagery. Prosecution across multiple jurisdictions requires internationally verifiable chain of custody.",
    afterASEFR: "ASEFR binds: drone position + attack_craft_bearing + merchant_mmsi + attack_craft_visual_hash + imagery_crta_head + distress_position_hash. GPC-CR cross-domain root makes the chain verifiable without the original drone hardware present — the receipt is the forensic evidence.",
    regulatory: ["UNCLOS Art. 105", "SUA Convention Art. 3", "IMO MSC-FAL.1/Circ.3"],
  },
];

const PROOF_CLAIMS = [
  {
    id: "ASEFR.1",
    label: "Co-temporal Position Binding",
    text: "The drone sensor position (hardware-rooted CRTA) and the target vessel AIS position are both bound at the same timestamp in the ASEFR HMAC. A mismatch between drone GPS timestamp and AIS timestamp is structurally detectable — positions from different moments cannot be presented as simultaneous without changing the ASEFR head.",
  },
  {
    id: "ASEFR.2",
    label: "MMSI-to-Imagery Non-Repudiation",
    text: "The target vessel's MMSI (AIS Maritime Mobile Service Identity) is bound in the same HMAC as the imagery CRTA head. The vessel cannot deny appearing in the imagery without invalidating its own AIS record — both are in the ASEFR receipt, and the AIS chain (AisTrackIntegrity) independently verifies the MMSI was at that position.",
  },
  {
    id: "ASEFR.3",
    label: "Violation Evidence Immutability",
    text: "The violation_evidence_hash binds what was alleged at the exact time of observation — before any post-processing, editing, or legal interpretation. Post-hoc modification of the violation evidence (reframing what was observed, cropping imagery, reidentifying a different vessel) produces a different hash and breaks the ASEFR receipt.",
  },
  {
    id: "ASEFR.4",
    label: "Dual-Chain Independent Verification",
    text: "An auditor can independently verify both the drone imagery chain (VeriGate CRTA — no frame substitution between sensor and shore) and the AIS chain (AisTrackIntegrity — no MMSI tampering, no position falsification) and confirm both chains reference the same ASEFR receipt head. Neither chain needs to trust the other — the ASEFR is the binding record.",
  },
  {
    id: "ASEFR.5",
    label: "Dark Ship Extension via Gap Receipt",
    text: "When the target vessel has disabled its AIS transponder, the AisTrackIntegrity gap_receipt documents the moment of AIS shutoff (last known MMSI + position + shutoff timestamp). ASEFR can reference the gap_receipt head as the vessel identity anchor — binding the dark ship's last known identity to the drone's visual observation during the dark period. This closes the 'AIS is off so we can't identify the vessel' defense.",
  },
];

export default function AirSeaEvidenceFusionReceipt() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-14">

        {/* ── Masthead ──────────────────────────────────────────────────────── */}
        <div className="border border-border rounded-xl bg-muted/5 p-6 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-1 font-mono text-[13px] text-muted-foreground/60 uppercase tracking-widest">
            {[
              ["Doc#",    "GP-ASEFR-001"],
              ["Rev",     "1.0"],
              ["Issued",  "2026-07-15"],
              ["GP #",    "330"],
              ["PCM",     "CCXVII"],
              ["Bridges", "VRC/SCR · AIS-TR · VeriGate · MARPOL · GPC-CR"],
            ].map(([k, v]) => (
              <div key={k}><span className="text-muted-foreground/40">{k}: </span><span className="text-foreground/70">{v}</span></div>
            ))}
          </div>
          <div className="border-t border-border pt-4 space-y-2">
            <div className="flex items-center gap-3">
              <Crosshair className="w-5 h-5 text-primary shrink-0" />
              <h1 className="text-xl font-bold tracking-tight">Air-Sea Evidence Fusion Receipt (ASEFR)</h1>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
              Binds a drone's sensor position and bearing to a target vessel's AIS identity and
              regulatory violation evidence into a single cryptographic receipt — cross-validated
              against both the drone imagery chain (VeriGate CRTA) and the AIS track integrity
              chain. Closes the two-chain gap in maritime enforcement operations.
              GP-#330 · PCM-CCXVII.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {["MARPOL Annex I/VI", "UNCLOS Art. 220/73", "OFAC Enforcement", "Magnuson-Stevens Act", "SUA Convention"].map(r => (
                <span key={r} className="text-[13px] font-mono border border-primary/20 bg-primary/5 text-primary/80 px-2 py-0.5 rounded">{r}</span>
              ))}
            </div>
          </div>
        </div>

        {/* ── Bridge gap callout ────────────────────────────────────────────── */}
        <div className="border-l-2 border-red-500/40 bg-red-500/5 rounded-r-xl px-5 py-4 space-y-3">
          <p className="text-[13px] font-mono uppercase tracking-widest text-red-400">
            Bridge Gap — The Two-Chain Problem in Maritime Enforcement
          </p>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            Maritime enforcement operations generate two parallel chains: the drone imagery chain
            (VeriGate CRTA — proves what was filmed, proves no frames were modified) and the AIS
            vessel identity chain (AisTrackIntegrity — proves which vessel was where, proves no
            position falsification). No existing system binds these chains together. A vessel
            observed by a drone can claim the footage depicts a different vessel at that location.
            An AIS record showing a vessel at a position cannot prove the drone observed that
            vessel specifically. The two chains are forensically independent — and that independence
            is a defense. ASEFR closes the gap by making the drone sensor position, the target
            bearing, the vessel MMSI, and the imagery CRTA head a single HMAC-bound receipt.
          </p>
          <div className="grid sm:grid-cols-2 gap-3 pt-1">
            <div className="bg-background/50 rounded-lg border border-red-500/20 p-3 space-y-1.5">
              <p className="text-[13px] font-mono text-red-400 uppercase tracking-widest">Two-chain problem</p>
              <ul className="text-[13px] font-mono text-muted-foreground/70 space-y-1">
                <li>• Drone chain proves: footage is authentic, unmodified</li>
                <li>• AIS chain proves: vessel X was at position Y at time T</li>
                <li>• Neither proves: this footage depicts vessel X specifically</li>
                <li>• Neither proves: the drone was at a position to observe vessel X</li>
                <li>• Neither proves: the observed violation was by vessel X</li>
              </ul>
            </div>
            <div className="bg-background/50 rounded-lg border border-primary/20 p-3 space-y-1.5">
              <p className="text-[13px] font-mono text-primary uppercase tracking-widest">ASEFR solution</p>
              <ul className="text-[13px] font-mono text-muted-foreground/70 space-y-1">
                <li>• Drone GPS (CRTA-rooted) + target bearing + target MMSI in one HMAC</li>
                <li>• Imagery CRTA head + AIS chain head bound at same timestamp</li>
                <li>• Violation evidence hash committed at observation time, not post-processing</li>
                <li>• Dark ship: AIS gap_receipt bridges last known MMSI to visual observation</li>
                <li>• Verifiable independently against both chains simultaneously</li>
              </ul>
            </div>
          </div>
        </div>

        {/* ── §1: ASEFR construction ────────────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§1</span>
            <h2 className="text-base font-bold">The ASEFR Construction</h2>
          </div>
          <div className="font-mono text-[13px] bg-muted/10 border border-border rounded-xl p-4 space-y-3">
            <p className="text-[8px] uppercase tracking-widest text-muted-foreground/40 mb-2">ASEFR receipt construction</p>
            <div className="bg-black/20 rounded-lg p-3 space-y-1.5">
              <p className="text-muted-foreground/40">// Step 1 — position commitment (hardware-rooted at drone sensor)</p>
              <p><span className="text-emerald-400">drone_position_hash</span> = CRTA(lat ∥ lon ∥ alt ∥ ts) <span className="text-muted-foreground/30">// from DroneSwarm chain</span></p>
              <p className="mt-1 text-muted-foreground/40">// Step 2 — target identification at observation time</p>
              <p><span className="text-cyan-400">target_observation_hash</span> = SHA-256(target_bearing ∥ target_range_m ∥ target_mmsi ∥ target_position_hash ∥ ts)</p>
              <p className="mt-1 text-muted-foreground/40">// Step 3 — violation evidence commitment (before any legal processing)</p>
              <p><span className="text-red-400">violation_evidence_hash</span> = SHA-256(violation_type ∥ imagery_crta_head ∥ sensor_data_hash ∥ ts)</p>
              <p className="mt-1 text-muted-foreground/40">// Step 4 — cross-chain binding</p>
              <p><span className="text-amber-400">cross_chain_hash</span> = SHA-256(imagery_crta_head ∥ ais_chain_head ∥ regulatory_framework_hash)</p>
              <p className="mt-1 text-muted-foreground/40">// Step 5 — ASEFR head (the fusion receipt)</p>
              <p><span className="text-primary">ASEFR_head</span> = SHA-256(drone_position_hash ∥ target_observation_hash ∥ violation_evidence_hash ∥ cross_chain_hash ∥ ts)</p>
            </div>
            <p className="text-[13px] text-muted-foreground/50 leading-relaxed">
              The ASEFR_head is the single 32-byte receipt that binds both chains.
              An auditor verifying the ASEFR_head must recompute all five steps from the
              original inputs — any modification to drone position, target MMSI, imagery frames,
              or AIS data breaks the ASEFR_head and is immediately detectable.
            </p>
          </div>
        </section>

        {/* ── §2: Operational use cases ─────────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§2</span>
            <h2 className="text-base font-bold">Operational Use Cases</h2>
          </div>
          <div className="space-y-4">
            {USE_CASES.map((uc) => {
              const Icon = uc.icon;
              return (
                <div key={uc.label} className={`border rounded-xl overflow-hidden border-l-4 ${uc.color}`}>
                  <div className={`px-4 py-2.5 border-b border-border/30 flex items-center gap-3 ${uc.color}`}>
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <p className="text-[13px] font-mono font-bold">{uc.label}</p>
                  </div>
                  <div className="px-4 py-3 bg-muted/3 space-y-3">
                    <p className="text-[13px] text-muted-foreground leading-relaxed">{uc.scenario}</p>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div className="bg-red-500/5 border border-red-500/15 rounded-lg px-3 py-2 space-y-1">
                        <p className="text-[8px] font-mono uppercase tracking-widest text-red-400">Without ASEFR</p>
                        <p className="text-[13px] text-muted-foreground/70 leading-relaxed">{uc.gapBefore}</p>
                      </div>
                      <div className="bg-emerald-500/5 border border-emerald-500/15 rounded-lg px-3 py-2 space-y-1">
                        <p className="text-[8px] font-mono uppercase tracking-widest text-emerald-400">With ASEFR</p>
                        <p className="text-[13px] text-muted-foreground/70 leading-relaxed">{uc.afterASEFR}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {uc.regulatory.map(r => (
                        <span key={r} className="text-[8px] font-mono border border-border bg-muted/10 text-muted-foreground/60 px-1.5 py-0.5 rounded">{r}</span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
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

        {/* ── §4: ASEFR record schema ───────────────────────────────────────── */}
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">§4</span>
            <h2 className="text-base font-bold">ASEFR Record Schema</h2>
          </div>
          <IPNotice context="ASEFR air-sea evidence fusion construction — drone position to vessel AIS identity to regulatory violation binding" />
          <div className="overflow-x-auto">
            <table className="w-full font-mono text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-border">
                  {["Field", "Source chain", "Description"].map(h => (
                    <th key={h} className="text-left py-2 pr-4 text-[13px] uppercase tracking-widest text-muted-foreground/50 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  ["asefr_id",              "Generated",          "Unique identifier for this fusion receipt instance"],
                  ["drone_position_hash",   "DroneSwarm CRTA",    "SHA-256(lat ∥ lon ∥ alt ∥ ts) — hardware-rooted drone position"],
                  ["target_bearing",        "Drone sensor",       "Compass bearing from drone to observed target vessel"],
                  ["target_range_m",        "Drone sensor",       "Estimated range to target — precision depends on sensor type"],
                  ["target_mmsi",           "AIS / visual ID",    "AIS MMSI of target vessel, or hull_identifier_hash if AIS dark"],
                  ["target_position_hash",  "AisTrackIntegrity",  "SHA-256(target_lat ∥ target_lon ∥ ts) from AIS at observation time"],
                  ["imagery_crta_head",     "VeriGate CRTA",      "Drone imagery chain head at observation timestamp — binds footage"],
                  ["ais_chain_head",        "AisTrackIntegrity",  "AIS track integrity chain head at observation timestamp"],
                  ["violation_type",        "Regulatory",         "MARPOL_ANNEX_I / OFAC_SANCTIONS / IUU_FISHING / PIRACY / OTHER"],
                  ["violation_evidence_hash","Generated",         "SHA-256 of violation evidence data at time of observation"],
                  ["ais_gap_receipt_head",  "AisTrackIntegrity",  "Optional — dark ship: last gap_receipt head before transponder shutoff"],
                  ["regulatory_framework",  "Regulatory",         "Primary regulatory framework: MARPOL / UNCLOS / OFAC / CCAMLR"],
                  ["drone_chain_head",      "DroneSwarm",         "Drone telemetry chain head — proves drone was airborne at this time"],
                  ["vrc_chain_head",        "MaritimeMeshRelay",  "Optional — VRC head if footage was relayed through a vessel"],
                  ["ASEFR_head",            "Derived",            "SHA-256 fusion of all five construction steps — the binding receipt"],
                ].map(([field, src, desc]) => (
                  <tr key={field} className="border-b border-border/40">
                    <td className="py-2 pr-4 text-primary/80 whitespace-nowrap font-bold">{field}</td>
                    <td className="py-2 pr-4 text-amber-400/60 text-[8px] whitespace-nowrap">{src}</td>
                    <td className="py-2 text-muted-foreground/60 leading-snug">{desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ── CTA ───────────────────────────────────────────────────────────── */}
        <div className="border border-primary/20 bg-primary/5 rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
              <p className="text-sm font-bold">Maritime Enforcement &amp; Procurement</p>
            </div>
            <p className="text-[13px] text-muted-foreground leading-relaxed max-w-xl">
              ASEFR is available for USCG, US Navy, NOAA Fisheries, OFAC, EU Naval Force, and
              allied maritime enforcement agencies under NDA. Companion inventions VLDAR (GP-#331)
              and MEZDR (GP-#332) complete the drone-maritime chain. Air-Sea Evidence Fusion Chain
              package briefing available to qualified authorities.
            </p>
          </div>
          <a
            href="mailto:kojie@guardianposse.com?subject=ASEFR%20GP-330%20Maritime%20Enforcement%20Inquiry&body=Requesting%20briefing%20on%20ASEFR%20(GP-%23330%20%C2%B7%20PCM-CCXVII)%20and%20the%20drone-maritime%20evidence%20chain."
            className="shrink-0 inline-flex items-center gap-2 rounded-lg bg-primary text-primary-foreground px-4 py-2 text-xs font-mono font-bold hover:bg-primary/90 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            kojie@guardianposse.com
          </a>
        </div>

        <p className="text-[13px] font-mono text-muted-foreground/40 leading-relaxed border-t border-border/50 pt-6">
          GP-#330 (ASEFR) is a patent application of Guardian Posse, LLC under 35 U.S.C. §111 and §119(e).
          Air-Sea Evidence Chain family: ASEFR (GP-#330), VLDAR (GP-#331), MEZDR (GP-#332).
          Guardian Posse, LLC — <a href="mailto:kojie@guardianposse.com" className="underline hover:text-primary transition-colors">kojie@guardianposse.com</a>
        </p>
      </div>
    </div>
  );
}
