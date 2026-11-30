import { useState, useEffect } from "react";
import { bridgeCompliance } from "@/lib/calcDataBridge";
import { ShieldCheck, CheckCircle2, XCircle, AlertTriangle, ChevronDown, ChevronRight } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}compliance-checker`;

/* ─── Standards Database ──────────────────────────────────────────────────── */
type CheckResult = { pass: boolean; margin?: number; marginUnit?: string; citation: string; note: string; };

type CheckDef = {
  id: string;
  label: string;
  description: string;
  inputs: { id: string; label: string; unit: string; defaultVal: number; min?: number; max?: number; step?: number; }[];
  compute: (vals: Record<string, number>) => CheckResult;
};

type Standard = {
  key: string;
  label: string;
  shortLabel: string;
  domain: string;
  color: string;
  checks: CheckDef[];
};

const STANDARDS: Standard[] = [
  /* ── NEC 2023 ── */
  {
    key: "nec", label: "NEC 2023 (NFPA 70)", shortLabel: "NEC", domain: "Electrical", color: "text-yellow-400",
    checks: [
      {
        id: "nec-voltage-drop-branch",
        label: "Voltage Drop — Branch Circuit (NEC 210.19 Informational Note 4)",
        description: "Branch circuit voltage drop shall not exceed 3% for best practice. Load VD + feeder VD ≤ 5%.",
        inputs: [
          { id: "vd_pct", label: "Calculated Voltage Drop", unit: "%", defaultVal: 2.5, min: 0, max: 10, step: 0.1 },
          { id: "type", label: "Circuit Type (0=branch, 1=feeder)", unit: "", defaultVal: 0, min: 0, max: 1, step: 1 },
        ],
        compute: ({ vd_pct, type }) => {
          const limit = type === 0 ? 3.0 : 2.0;
          const pass = vd_pct <= limit;
          return {
            pass,
            margin: limit - vd_pct,
            marginUnit: "% headroom",
            citation: type === 0 ? "NEC 2023 §210.19(A) Informational Note 4" : "NEC 2023 §215.2(A)(1) Informational Note 2",
            note: pass
              ? `${vd_pct.toFixed(1)}% is within the ${limit}% recommended limit.`
              : `${vd_pct.toFixed(1)}% exceeds the ${limit}% recommended limit by ${(vd_pct - limit).toFixed(2)}%. Increase conductor size or shorten run.`,
          };
        },
      },
      {
        id: "nec-conduit-fill",
        label: "Conduit Fill (NEC Ch. 9, Table 1)",
        description: "Maximum fill percentage: 1 conductor = 53%, 2 = 31%, 3+ = 40%.",
        inputs: [
          { id: "fill_pct", label: "Calculated Fill %", unit: "%", defaultVal: 35, min: 0, max: 100, step: 0.5 },
          { id: "n_conductors", label: "Number of Conductors", unit: "", defaultVal: 3, min: 1, max: 50, step: 1 },
        ],
        compute: ({ fill_pct, n_conductors }) => {
          const limit = n_conductors === 1 ? 53 : n_conductors === 2 ? 31 : 40;
          const pass = fill_pct <= limit;
          return {
            pass,
            margin: limit - fill_pct,
            marginUnit: "% headroom",
            citation: "NEC 2023 Chapter 9, Table 1",
            note: pass
              ? `${fill_pct.toFixed(1)}% fill is within the ${limit}% limit for ${n_conductors} conductor(s).`
              : `${fill_pct.toFixed(1)}% exceeds ${limit}% limit for ${n_conductors} conductor(s). Upsize conduit.`,
          };
        },
      },
      {
        id: "nec-motor-conductor",
        label: "Motor Branch Circuit Conductor (NEC 430.22)",
        description: "Motor branch conductors must be rated ≥ 125% of motor FLA.",
        inputs: [
          { id: "conductor_a", label: "Conductor Ampacity", unit: "A", defaultVal: 28, min: 1, max: 2000, step: 1 },
          { id: "motor_fla", label: "Motor FLA", unit: "A", defaultVal: 21.0, min: 0.1, max: 1500, step: 0.1 },
        ],
        compute: ({ conductor_a, motor_fla }) => {
          const required = motor_fla * 1.25;
          const pass = conductor_a >= required;
          return {
            pass,
            margin: conductor_a - required,
            marginUnit: "A headroom",
            citation: "NEC 2023 §430.22(A)",
            note: pass
              ? `${conductor_a}A ≥ 125% × ${motor_fla}A FLA = ${required.toFixed(1)}A required. ✓`
              : `${conductor_a}A < ${required.toFixed(1)}A required (125% × ${motor_fla}A). Upsize conductor.`,
          };
        },
      },
      {
        id: "nec-continuous-load",
        label: "Continuous Load on Circuit Breaker (NEC 210.20 / 384.16)",
        description: "Breaker must be rated ≥ 125% of continuous load.",
        inputs: [
          { id: "breaker_a", label: "Breaker Rating", unit: "A", defaultVal: 20, min: 1, max: 6000, step: 1 },
          { id: "cont_load_a", label: "Continuous Load", unit: "A", defaultVal: 12, min: 0.1, max: 5000, step: 0.1 },
        ],
        compute: ({ breaker_a, cont_load_a }) => {
          const required = cont_load_a * 1.25;
          const pass = breaker_a >= required;
          return {
            pass,
            margin: breaker_a - required,
            marginUnit: "A headroom",
            citation: "NEC 2023 §210.20(A), §384.16",
            note: pass
              ? `${breaker_a}A breaker ≥ 125% × ${cont_load_a}A = ${required.toFixed(1)}A. ✓`
              : `${breaker_a}A breaker < ${required.toFixed(1)}A required. Upsize to next standard rating.`,
          };
        },
      },
      {
        id: "nec-motor-overload",
        label: "Motor Overload Protection Sizing (NEC 430.32)",
        description: "Thermal overload relay (OLR) trip current must be ≤ 125% of motor nameplate FLA for standard motors (115% if motor marked for 1.0 SF or >40°C rise). Maximum per NEC 430.32(A)(1).",
        inputs: [
          { id: "olr_trip_a", label: "OLR Trip Current", unit: "A", defaultVal: 26.0, min: 0.1, max: 1500, step: 0.1 },
          { id: "motor_fla", label: "Motor Nameplate FLA", unit: "A", defaultVal: 21.0, min: 0.1, max: 1500, step: 0.1 },
          { id: "sf_ge115", label: "Service Factor ≥ 1.15 or Temp Rise ≤ 40°C? (1=Yes, 0=No)", unit: "", defaultVal: 1, min: 0, max: 1, step: 1 },
        ],
        compute: ({ olr_trip_a, motor_fla, sf_ge115 }) => {
          const pct = sf_ge115 >= 0.5 ? 1.25 : 1.15;
          const limit = motor_fla * pct;
          const pass = olr_trip_a <= limit;
          return {
            pass,
            margin: limit - olr_trip_a,
            marginUnit: "A headroom",
            citation: "NEC 2023 §430.32(A)(1)",
            note: pass
              ? `OLR trip ${olr_trip_a}A ≤ ${(pct * 100).toFixed(0)}% × ${motor_fla}A FLA = ${limit.toFixed(1)}A max. ✓`
              : `OLR trip ${olr_trip_a}A > ${limit.toFixed(1)}A max (${(pct * 100).toFixed(0)}% × ${motor_fla}A). Reduce overload relay setting.`,
          };
        },
      },
      {
        id: "nec-gfci",
        label: "GFCI Protection — Required Ampere Rating Threshold (NEC 210.8)",
        description: "GFCI protection is required for 15A and 20A, 125V-rated receptacles (fed by 120V circuits) through 250V in specified locations. 120V circuits use 125V-rated receptacles and are fully in scope. Check if the circuit requires GFCI protection.",
        inputs: [
          { id: "circuit_a", label: "Circuit Rating", unit: "A", defaultVal: 20, min: 1, max: 60, step: 1 },
          { id: "voltage_v", label: "Circuit Voltage (120 V = standard US single-phase)", unit: "V", defaultVal: 120, min: 100, max: 480, step: 1 },
          { id: "location", label: "Location (0=Dry commercial/office, 1=Bathroom/Kitchen/Garage/Outdoor/Crawlspace/etc.)", unit: "", defaultVal: 1, min: 0, max: 1, step: 1 },
        ],
        compute: ({ circuit_a, voltage_v, location }) => {
          const inGfciRange = circuit_a <= 20 && voltage_v >= 110 && voltage_v <= 250;
          const requiredLocation = location >= 0.5;
          const gfciRequired = inGfciRange && requiredLocation;
          return {
            pass: !gfciRequired,
            citation: "NEC 2023 §210.8(A) / §210.8(B)",
            note: gfciRequired
              ? `${circuit_a}A, ${voltage_v}V circuit in a GFCI-required location — GFCI receptacle or GFCI circuit breaker is REQUIRED per NEC §210.8. (This check flags the requirement; verify GFCI device is installed.)`
              : inGfciRange && !requiredLocation
              ? `${circuit_a}A, ${voltage_v}V circuit — location classified as non-required. Verify occupancy type; GFCI may still apply depending on specific use per NEC §210.8.`
              : `${circuit_a}A / ${voltage_v}V is outside the ≤20A, 110–250V GFCI scope per NEC §210.8. Standard protection applies.`,
          };
        },
      },
      {
        id: "nec-temp-derate",
        label: "Conductor Ampacity — Ambient Temperature Correction (NEC 310.15(B)(1))",
        description: "Conductor ampacity must be derated when ambient temperature exceeds the 30°C base. Corrected ampacity = Base ampacity × √((T_rated − T_ambient) / (T_rated − 30)).",
        inputs: [
          { id: "base_ampacity", label: "Base Ampacity (at 30°C)", unit: "A", defaultVal: 30, min: 1, max: 2000, step: 1 },
          { id: "ambient_c", label: "Actual Ambient Temperature", unit: "°C", defaultVal: 45, min: -40, max: 90, step: 1 },
          { id: "conductor_rating_c", label: "Conductor Insulation Temp Rating", unit: "°C", defaultVal: 75, min: 60, max: 90, step: 15 },
          { id: "required_a", label: "Required Load Current", unit: "A", defaultVal: 24, min: 0.1, max: 2000, step: 0.1 },
        ],
        compute: ({ base_ampacity, ambient_c, conductor_rating_c, required_a }) => {
          const cf = Math.sqrt((conductor_rating_c - ambient_c) / (conductor_rating_c - 30));
          const corrected = base_ampacity * cf;
          const pass = corrected >= required_a;
          return {
            pass,
            margin: corrected - required_a,
            marginUnit: "A headroom",
            citation: "NEC 2023 §310.15(B)(1) / Table 310.15(B)(1)",
            note: pass
              ? `Derated ampacity ${corrected.toFixed(1)}A (${base_ampacity}A × ${cf.toFixed(3)} at ${ambient_c}°C) ≥ ${required_a}A required. ✓`
              : `Derated ampacity ${corrected.toFixed(1)}A < ${required_a}A at ${ambient_c}°C. Upsize conductor or use 90°C-rated insulation.`,
          };
        },
      },
      {
        id: "nec-sccr",
        label: "Short-Circuit Current Rating (SCCR) — NEC 110.10",
        description: "Equipment SCCR must equal or exceed the available fault current (AFC) at the point of installation. Applies to panelboards, MCCs, switchgear, and listed equipment.",
        inputs: [
          { id: "sccr_ka", label: "Equipment SCCR", unit: "kA", defaultVal: 22, min: 0.1, max: 200, step: 0.1 },
          { id: "afc_ka", label: "Available Fault Current (AFC)", unit: "kA", defaultVal: 18, min: 0.1, max: 200, step: 0.1 },
        ],
        compute: ({ sccr_ka, afc_ka }) => {
          const pass = sccr_ka >= afc_ka;
          return {
            pass,
            margin: sccr_ka - afc_ka,
            marginUnit: "kA margin",
            citation: "NEC 2023 §110.10 / §110.9",
            note: pass
              ? `Equipment SCCR ${sccr_ka}kA ≥ AFC ${afc_ka}kA. Equipment is rated for the available fault current. ✓`
              : `Equipment SCCR ${sccr_ka}kA < AFC ${afc_ka}kA. Equipment may fail catastrophically during a fault. Upgrade SCCR rating or add current-limiting fuses upstream.`,
          };
        },
      },
      {
        id: "nec-bundling",
        label: "Conductor Bundling Derating (NEC 310.15(C)(1))",
        description: "When more than 3 current-carrying conductors (CCC) are bundled, ampacity must be derated: 4–6 = 80%, 7–9 = 70%, 10–20 = 50%, 21–30 = 45%, 31–40 = 40%, 41+ = 35%.",
        inputs: [
          { id: "base_ampacity", label: "Base Ampacity", unit: "A", defaultVal: 30, min: 1, max: 2000, step: 1 },
          { id: "n_ccc", label: "Number of Current-Carrying Conductors", unit: "", defaultVal: 9, min: 1, max: 100, step: 1 },
          { id: "required_a", label: "Required Load Current", unit: "A", defaultVal: 18, min: 0.1, max: 2000, step: 0.1 },
        ],
        compute: ({ base_ampacity, n_ccc, required_a }) => {
          let factor = 1.0;
          if (n_ccc <= 3)       factor = 1.0;
          else if (n_ccc <= 6)  factor = 0.80;
          else if (n_ccc <= 9)  factor = 0.70;
          else if (n_ccc <= 20) factor = 0.50;
          else if (n_ccc <= 30) factor = 0.45;
          else if (n_ccc <= 40) factor = 0.40;
          else                   factor = 0.35;
          const derated = base_ampacity * factor;
          const pass = derated >= required_a;
          return {
            pass,
            margin: derated - required_a,
            marginUnit: "A headroom",
            citation: "NEC 2023 §310.15(C)(1) / Table 310.15(C)(1)",
            note: pass
              ? `Derated ampacity ${derated.toFixed(1)}A (${base_ampacity}A × ${(factor * 100).toFixed(0)}% for ${n_ccc} CCC) ≥ ${required_a}A required. ✓`
              : `Derated ampacity ${derated.toFixed(1)}A < ${required_a}A. Separate conductors, use conduit, or upsize conductors.`,
          };
        },
      },
      {
        id: "nec-xfmr-secondary",
        label: "Transformer Secondary Conductor Sizing (NEC 240.21(C))",
        description: "Transformer secondary conductors must be rated ≥ 125% of secondary FLA for continuous loads. Secondary FLA = kVA × 1000 / (√3 × V_LL) for 3-phase, or kVA × 1000 / V for single-phase.",
        inputs: [
          { id: "conductor_a", label: "Secondary Conductor Ampacity", unit: "A", defaultVal: 250, min: 1, max: 3000, step: 1 },
          { id: "kva", label: "Transformer kVA Rating", unit: "kVA", defaultVal: 150, min: 0.5, max: 10000, step: 0.5 },
          { id: "sec_v", label: "Secondary Voltage (Line-to-Line)", unit: "V", defaultVal: 480, min: 100, max: 15000, step: 1 },
          { id: "three_phase", label: "Three-Phase? (0=Single-Phase, 1=Three-Phase)", unit: "", defaultVal: 1, min: 0, max: 1, step: 1 },
        ],
        compute: ({ conductor_a, kva, sec_v, three_phase }) => {
          const fla = three_phase >= 0.5
            ? (kva * 1000) / (Math.sqrt(3) * sec_v)
            : (kva * 1000) / sec_v;
          const required = fla * 1.25;
          const pass = conductor_a >= required;
          return {
            pass,
            margin: conductor_a - required,
            marginUnit: "A headroom",
            citation: "NEC 2023 §240.21(C) / §450.3",
            note: pass
              ? `Secondary FLA = ${fla.toFixed(1)}A. 125% = ${required.toFixed(1)}A ≤ conductor ${conductor_a}A. ✓`
              : `Secondary FLA = ${fla.toFixed(1)}A. 125% = ${required.toFixed(1)}A > conductor ${conductor_a}A. Upsize secondary conductors.`,
          };
        },
      },
      {
        id: "nec-motor-disconnect",
        label: "Motor Disconnecting Means Rating (NEC 430.110)",
        description: "Motor disconnect switch must be rated ≥ 115% of motor FLA per NEC 430.110(A). Applies to single motor installations.",
        inputs: [
          { id: "disconnect_a", label: "Disconnect Ampere Rating", unit: "A", defaultVal: 30, min: 1, max: 6000, step: 1 },
          { id: "motor_fla", label: "Motor FLA (Nameplate)", unit: "A", defaultVal: 21.0, min: 0.1, max: 1500, step: 0.1 },
        ],
        compute: ({ disconnect_a, motor_fla }) => {
          const required = motor_fla * 1.15;
          const pass = disconnect_a >= required;
          return {
            pass,
            margin: disconnect_a - required,
            marginUnit: "A headroom",
            citation: "NEC 2023 §430.110(A)",
            note: pass
              ? `Disconnect ${disconnect_a}A ≥ 115% × ${motor_fla}A FLA = ${required.toFixed(1)}A. ✓`
              : `Disconnect ${disconnect_a}A < ${required.toFixed(1)}A required (115% × ${motor_fla}A FLA). Upsize disconnect.`,
          };
        },
      },
      {
        id: "nec-panelboard-load",
        label: "Panelboard Continuous Load Capacity (NEC 408.36 / 210.20)",
        description: "A panelboard's continuous load must not exceed 80% of the panelboard's busbar ampere rating. Total load = sum of all circuit loads; continuous load = loads on for 3 hours or more.",
        inputs: [
          { id: "panel_a", label: "Panelboard Busbar Rating", unit: "A", defaultVal: 200, min: 30, max: 6000, step: 10 },
          { id: "cont_load_a", label: "Total Continuous Load on Panel", unit: "A", defaultVal: 145, min: 0, max: 6000, step: 1 },
          { id: "noncont_load_a", label: "Total Non-Continuous Load on Panel", unit: "A", defaultVal: 20, min: 0, max: 6000, step: 1 },
        ],
        compute: ({ panel_a, cont_load_a, noncont_load_a }) => {
          const effectiveLoad = cont_load_a * 1.25 + noncont_load_a;
          const pass = effectiveLoad <= panel_a;
          return {
            pass,
            margin: panel_a - effectiveLoad,
            marginUnit: "A headroom",
            citation: "NEC 2023 §408.36 / §210.20(A)",
            note: pass
              ? `Effective load ${effectiveLoad.toFixed(0)}A (125%×${cont_load_a}A cont + ${noncont_load_a}A non-cont) ≤ ${panel_a}A panelboard rating. ✓`
              : `Effective load ${effectiveLoad.toFixed(0)}A exceeds ${panel_a}A panelboard rating. Reduce load, split circuits, or upsize panelboard.`,
          };
        },
      },
      {
        id: "nec-neutral-sizing",
        label: "Neutral Conductor Sizing — Unbalanced Load (NEC 220.61)",
        description: "The neutral conductor carries only the unbalanced current between phases. For a balanced 3-phase system with linear loads, the neutral carries zero; for unbalanced or nonlinear loads, the neutral must be sized for the maximum phase imbalance or harmonic current.",
        inputs: [
          { id: "neutral_a", label: "Neutral Conductor Ampacity", unit: "A", defaultVal: 100, min: 1, max: 3000, step: 1 },
          { id: "phase_a_a", label: "Phase A Load", unit: "A", defaultVal: 60, min: 0, max: 3000, step: 1 },
          { id: "phase_b_a", label: "Phase B Load", unit: "A", defaultVal: 80, min: 0, max: 3000, step: 1 },
          { id: "phase_c_a", label: "Phase C Load", unit: "A", defaultVal: 40, min: 0, max: 3000, step: 1 },
        ],
        compute: ({ neutral_a, phase_a_a, phase_b_a, phase_c_a }) => {
          const avg = (phase_a_a + phase_b_a + phase_c_a) / 3;
          const imbalance = Math.max(
            Math.abs(phase_a_a - avg),
            Math.abs(phase_b_a - avg),
            Math.abs(phase_c_a - avg),
          );
          const worstPhase = Math.max(phase_a_a, phase_b_a, phase_c_a);
          const neutralRequired = worstPhase - Math.min(phase_a_a, phase_b_a, phase_c_a);
          const imbalancePct = (imbalance / avg) * 100;
          const pass = neutral_a >= neutralRequired;
          return {
            pass,
            margin: neutral_a - neutralRequired,
            marginUnit: "A headroom",
            citation: "NEC 2023 §220.61 / §310.15",
            note: pass
              ? `Worst-case neutral demand ${neutralRequired.toFixed(1)}A ≤ neutral ampacity ${neutral_a}A. Phase imbalance ${imbalancePct.toFixed(1)}%. ✓`
              : `Neutral demand ${neutralRequired.toFixed(1)}A > neutral ampacity ${neutral_a}A. Rebalance loads across phases or upsize neutral conductor.`,
          };
        },
      },
    ],
  },

  /* ── NFPA 70E ── */
  {
    key: "nfpa70e", label: "NFPA 70E-2021 (Arc Flash)", shortLabel: "NFPA 70E", domain: "Electrical", color: "text-orange-400",
    checks: [
      {
        id: "70e-ppe-category",
        label: "PPE Category vs Incident Energy",
        description: "Select PPE category and verify the assigned arc rating meets or exceeds the calculated incident energy.",
        inputs: [
          { id: "ie_calcm2", label: "Calculated Incident Energy", unit: "cal/cm²", defaultVal: 6.5, min: 0, max: 200, step: 0.1 },
          { id: "ppe_cat",   label: "PPE Category (1–4)", unit: "", defaultVal: 2, min: 1, max: 4, step: 1 },
        ],
        compute: ({ ie_calcm2, ppe_cat }) => {
          const catRatings = [0, 4, 8, 25, 40];
          const minRating = catRatings[Math.round(ppe_cat)] ?? 4;
          const pass = ie_calcm2 <= minRating;
          return {
            pass,
            margin: minRating - ie_calcm2,
            marginUnit: "cal/cm² headroom",
            citation: "NFPA 70E-2021 Table 130.7(C)(15)(a)",
            note: pass
              ? `${ie_calcm2} cal/cm² ≤ PPE Category ${Math.round(ppe_cat)} minimum arc rating of ${minRating} cal/cm².`
              : `${ie_calcm2} cal/cm² exceeds Cat ${Math.round(ppe_cat)} (${minRating} cal/cm²). Upgrade to Cat ${Math.min(4, Math.round(ppe_cat) + 1)} or higher.`,
          };
        },
      },
      {
        id: "70e-approach-boundary",
        label: "Arc Flash Boundary vs Working Distance",
        description: "Working distance must exceed the arc flash boundary for unprotected personnel.",
        inputs: [
          { id: "afb_in", label: "Arc Flash Boundary", unit: "inches", defaultVal: 72, min: 0, max: 500, step: 1 },
          { id: "wd_in",  label: "Working Distance",   unit: "inches", defaultVal: 18, min: 0, max: 200, step: 1 },
        ],
        compute: ({ afb_in, wd_in }) => {
          const inside = wd_in < afb_in;
          return {
            pass: !inside,
            margin: wd_in - afb_in,
            marginUnit: "in from boundary",
            citation: "NFPA 70E-2021 §130.5(B)",
            note: inside
              ? `Working distance (${wd_in}″) is inside the arc flash boundary (${afb_in}″). PPE is required.`
              : `Working distance (${wd_in}″) exceeds the arc flash boundary (${afb_in}″). No arc flash PPE required at this location.`,
          };
        },
      },
      {
        id: "70e-restricted-approach",
        label: "Restricted Approach Boundary — Exposed Energized Conductors (Table 130.4(D)(a))",
        description: "Verify that the worker's closest approach distance to an exposed, energized part does not cross the Restricted Approach Boundary (RAB) without appropriate shock PPE. Only qualified persons may cross the Limited Approach Boundary.",
        inputs: [
          { id: "system_kv", label: "System Voltage (phase-to-phase)", unit: "kV", defaultVal: 4.16, min: 0.05, max: 800, step: 0.01 },
          { id: "worker_dist_in", label: "Worker's Closest Distance to Exposed Part", unit: "inches", defaultVal: 48, min: 0, max: 3000, step: 1 },
        ],
        compute: ({ system_kv, worker_dist_in }) => {
          let rab_in = 0, lab_in = 0;
          if (system_kv < 0.05) { rab_in = 0; lab_in = 42; }
          else if (system_kv <= 0.75) { rab_in = 12; lab_in = 42; }
          else if (system_kv <= 2.0)  { rab_in = 15; lab_in = 42; }
          else if (system_kv <= 15)   { rab_in = 15; lab_in = 72; }
          else if (system_kv <= 36)   { rab_in = 37; lab_in = 144; }
          else if (system_kv <= 46)   { rab_in = 49; lab_in = 144; }
          else if (system_kv <= 72.5) { rab_in = 61; lab_in = 192; }
          else if (system_kv <= 121)  { rab_in = 85; lab_in = 264; }
          else if (system_kv <= 145)  { rab_in = 97; lab_in = 312; }
          else if (system_kv <= 169)  { rab_in = 109; lab_in = 360; }
          else if (system_kv <= 242)  { rab_in = 145; lab_in = 480; }
          else { rab_in = 241; lab_in = 720; }
          const insideRab = worker_dist_in < rab_in;
          const insideLab = worker_dist_in < lab_in;
          return {
            pass: !insideRab,
            margin: worker_dist_in - rab_in,
            marginUnit: "in from RAB",
            citation: "NFPA 70E-2021 Table 130.4(D)(a)",
            note: insideRab
              ? `${worker_dist_in}″ is inside the Restricted Approach Boundary (${rab_in}″) for ${system_kv}kV. Rubber insulating gloves with sleeves and full shock PPE are REQUIRED.`
              : insideLab
              ? `${worker_dist_in}″ is outside RAB (${rab_in}″) but inside the Limited Approach Boundary (${lab_in}″). Only qualified persons may work here; shock hazard awareness required.`
              : `${worker_dist_in}″ exceeds the Limited Approach Boundary (${lab_in}″) for ${system_kv}kV. No shock PPE required — unqualified persons may approach.`,
          };
        },
      },
      {
        id: "70e-glove-class",
        label: "Shock Protection — Rubber Insulating Glove Class vs System Voltage (Table 130.4(C)(a))",
        description: "NFPA 70E classifies rubber insulating gloves from Class 00 to Class 4. The selected glove class must have a rated proof-test voltage exceeding the system voltage to which the worker is exposed.",
        inputs: [
          { id: "glove_class", label: "Glove Class (00=0, 0=1, 1=2, 2=3, 3=4, 4=5)", unit: "class 0–4", defaultVal: 2, min: 0, max: 4, step: 1 },
          { id: "system_v", label: "Maximum System Voltage (phase-to-ground)", unit: "V", defaultVal: 7200, min: 50, max: 36000, step: 100 },
        ],
        compute: ({ glove_class, system_v }) => {
          const gloveMaxV: Record<number, number> = { 0: 500, 1: 1000, 2: 7500, 3: 17000, 4: 26500 };
          const cls = Math.round(Math.min(4, Math.max(0, glove_class)));
          const rated = gloveMaxV[cls] ?? 500;
          const pass = rated >= system_v;
          return {
            pass,
            margin: rated - system_v,
            marginUnit: "V margin",
            citation: "NFPA 70E-2021 Table 130.4(C)(a) / ASTM D120",
            note: pass
              ? `Class ${cls} gloves (rated to ${rated.toLocaleString()}V) are adequate for ${system_v.toLocaleString()}V exposure. ✓`
              : `Class ${cls} gloves (rated to ${rated.toLocaleString()}V) are INSUFFICIENT for ${system_v.toLocaleString()}V. Upgrade to Class ${Math.min(4, cls + 1)} or higher.`,
          };
        },
      },
    ],
  },

  /* ── API 520 ── */
  {
    key: "api520", label: "API 520 (Relief Valve Sizing)", shortLabel: "API 520", domain: "Oil & Gas / Process", color: "text-amber-400",
    checks: [
      {
        id: "api520-psv-area",
        label: "Required vs Selected PSV Orifice Area",
        description: "Selected orifice area must equal or exceed the calculated required area per API 520 Part I.",
        inputs: [
          { id: "a_req",  label: "Required Orifice Area (A)", unit: "in²", defaultVal: 0.18, min: 0.001, max: 50, step: 0.001 },
          { id: "a_sel",  label: "Selected Orifice Area (A_eff)", unit: "in²", defaultVal: 0.307, min: 0.001, max: 50, step: 0.001 },
        ],
        compute: ({ a_req, a_sel }) => {
          const pass = a_sel >= a_req;
          return {
            pass,
            margin: a_sel - a_req,
            marginUnit: "in² margin",
            citation: "API 520 Part I §4.3 / Table 4 Letter Designation",
            note: pass
              ? `Selected area ${a_sel.toFixed(4)} in² ≥ required ${a_req.toFixed(4)} in². ✓`
              : `Selected area ${a_sel.toFixed(4)} in² < required ${a_req.toFixed(4)} in². Select next larger orifice letter designation.`,
          };
        },
      },
      {
        id: "api520-backpressure",
        label: "Back Pressure Ratio (Conventional PSV)",
        description: "For conventional PSVs, back pressure must not exceed 10% of set pressure to avoid chatter.",
        inputs: [
          { id: "p_back", label: "Back Pressure", unit: "psig", defaultVal: 15, min: 0, max: 2000, step: 1 },
          { id: "p_set",  label: "Set Pressure",  unit: "psig", defaultVal: 200, min: 1, max: 20000, step: 1 },
        ],
        compute: ({ p_back, p_set }) => {
          const ratio = p_back / p_set * 100;
          const pass = ratio <= 10;
          return {
            pass,
            margin: 10 - ratio,
            marginUnit: "% headroom",
            citation: "API 520 Part I §5.7.2.1",
            note: pass
              ? `Back pressure ratio ${ratio.toFixed(1)}% ≤ 10% limit for conventional PSV. ✓`
              : `Back pressure ratio ${ratio.toFixed(1)}% exceeds 10% limit. Consider balanced-bellows or pilot-operated PSV.`,
          };
        },
      },
      {
        id: "api520-accumulation",
        label: "Allowable Accumulation — Set Pressure vs MAWP (API 520 / 521)",
        description: "The relieving pressure (set pressure + accumulation) must not exceed the code-allowable limit. Non-fire: 110% MAWP (single PRD), Fire: 121% MAWP. Check that set pressure is set correctly for the scenario.",
        inputs: [
          { id: "set_psig",  label: "PSV Set Pressure", unit: "psig", defaultVal: 100, min: 1, max: 20000, step: 1 },
          { id: "mawp_psig", label: "Vessel MAWP", unit: "psig", defaultVal: 100, min: 1, max: 20000, step: 1 },
          { id: "fire_case", label: "Fire Case? (0=No, 1=Yes)", unit: "", defaultVal: 0, min: 0, max: 1, step: 1 },
          { id: "acc_pct",   label: "Actual Accumulation %", unit: "%", defaultVal: 10, min: 0, max: 50, step: 0.1 },
        ],
        compute: ({ set_psig, mawp_psig, fire_case, acc_pct }) => {
          const pSetLimit = mawp_psig;
          const accLimit = fire_case >= 0.5 ? 21 : 10;
          const relieving = set_psig * (1 + acc_pct / 100);
          const allowable = mawp_psig * (1 + accLimit / 100);
          const passSet = set_psig <= pSetLimit;
          const passRel = relieving <= allowable;
          const pass = passSet && passRel;
          return {
            pass,
            margin: allowable - relieving,
            marginUnit: "psig headroom",
            citation: fire_case >= 0.5 ? "API 521 §5.15.1.1 / API 520 Part I §4.1" : "API 520 Part I §4.1",
            note: pass
              ? `Set pressure ${set_psig}psig ≤ MAWP ${mawp_psig}psig. Relieving pressure ${relieving.toFixed(0)}psig ≤ ${accLimit}% accumulation limit ${allowable.toFixed(0)}psig. ✓`
              : !passSet
              ? `Set pressure ${set_psig}psig > MAWP ${mawp_psig}psig. PSV must be set ≤ MAWP.`
              : `Relieving pressure ${relieving.toFixed(0)}psig exceeds ${accLimit}% accumulation limit of ${allowable.toFixed(0)}psig (${fire_case >= 0.5 ? "fire" : "non-fire"} case). Reduce accumulation or lower set pressure.`,
          };
        },
      },
      {
        id: "api520-inlet-drop",
        label: "PSV Inlet Pressure Drop — 3% Rule (API 520 Part II §5.6)",
        description: "The pressure drop in the inlet piping to a PSV must not exceed 3% of the PSV set pressure at the rated flow to prevent chattering (dynamic instability).",
        inputs: [
          { id: "dp_psi",  label: "Calculated Inlet Pressure Drop", unit: "psi", defaultVal: 2.5, min: 0, max: 500, step: 0.1 },
          { id: "p_set",   label: "PSV Set Pressure", unit: "psig", defaultVal: 100, min: 1, max: 20000, step: 1 },
        ],
        compute: ({ dp_psi, p_set }) => {
          const limit_psi = p_set * 0.03;
          const dp_pct = dp_psi / p_set * 100;
          const pass = dp_psi <= limit_psi;
          return {
            pass,
            margin: limit_psi - dp_psi,
            marginUnit: "psi headroom",
            citation: "API 520 Part II:2015 §5.6 / API 521 §5.4.3",
            note: pass
              ? `Inlet ΔP ${dp_psi}psi (${dp_pct.toFixed(1)}%) ≤ 3% of ${p_set}psig set = ${limit_psi.toFixed(1)}psi. ✓`
              : `Inlet ΔP ${dp_psi}psi (${dp_pct.toFixed(1)}%) > 3% limit (${limit_psi.toFixed(1)}psi). PSV will chatter. Upsize inlet line or reduce line length.`,
          };
        },
      },
    ],
  },

  /* ── ASME B31.3 ── */
  {
    key: "b313", label: "ASME B31.3 (Process Piping)", shortLabel: "ASME B31.3", domain: "Mechanical / O&G", color: "text-blue-400",
    checks: [
      {
        id: "b313-wall",
        label: "Minimum Wall Thickness (§304.1.2)",
        description: "Calculated minimum wall t_m = (P×D)/(2×(S×E+P×Y)) + CA. Actual wall must meet or exceed t_m.",
        inputs: [
          { id: "t_actual", label: "Actual Wall Thickness", unit: "in", defaultVal: 0.280, min: 0.01, max: 10, step: 0.001 },
          { id: "P",  label: "Design Pressure", unit: "psig", defaultVal: 300, min: 1, max: 60000, step: 1 },
          { id: "D",  label: "Outside Diameter", unit: "in", defaultVal: 4.500, min: 0.1, max: 100, step: 0.001 },
          { id: "S",  label: "Allowable Stress (S)", unit: "psi", defaultVal: 17500, min: 1000, max: 100000, step: 100 },
          { id: "E",  label: "Weld Quality Factor (E)", unit: "", defaultVal: 1.0, min: 0.6, max: 1.0, step: 0.05 },
          { id: "Y",  label: "Y Coefficient", unit: "", defaultVal: 0.4, min: 0.3, max: 0.7, step: 0.05 },
          { id: "CA", label: "Corrosion Allowance", unit: "in", defaultVal: 0.063, min: 0, max: 1, step: 0.001 },
        ],
        compute: ({ t_actual, P, D, S, E, Y, CA }) => {
          const t_min = (P * D) / (2 * (S * E + P * Y)) + CA;
          const pass = t_actual >= t_min;
          return {
            pass,
            margin: t_actual - t_min,
            marginUnit: "in wall margin",
            citation: "ASME B31.3-2020 §304.1.2",
            note: pass
              ? `Actual ${t_actual.toFixed(3)}″ ≥ t_min ${t_min.toFixed(3)}″. ✓`
              : `Actual ${t_actual.toFixed(3)}″ < t_min ${t_min.toFixed(3)}″. Upsize wall or reduce pressure.`,
          };
        },
      },
      {
        id: "b313-sustained-stress",
        label: "Sustained Stress Check — Pressure + Weight (§302.3.5)",
        description: "The longitudinal stress due to sustained loads (S_L = P×D/(4×t) + 0.75i×M_A/Z) must not exceed the hot allowable stress S_h. S_L ≤ S_h.",
        inputs: [
          { id: "SL_psi", label: "Calculated Sustained Stress S_L", unit: "psi", defaultVal: 12000, min: 0, max: 200000, step: 100 },
          { id: "Sh_psi", label: "Hot Allowable Stress S_h", unit: "psi", defaultVal: 17500, min: 1000, max: 200000, step: 100 },
        ],
        compute: ({ SL_psi, Sh_psi }) => {
          const ratio = SL_psi / Sh_psi;
          const pass = SL_psi <= Sh_psi;
          return {
            pass,
            margin: Sh_psi - SL_psi,
            marginUnit: "psi headroom",
            citation: "ASME B31.3-2020 §302.3.5(c)",
            note: pass
              ? `S_L ${SL_psi.toLocaleString()}psi ≤ S_h ${Sh_psi.toLocaleString()}psi (${(ratio * 100).toFixed(1)}% utilization). ✓`
              : `S_L ${SL_psi.toLocaleString()}psi > S_h ${Sh_psi.toLocaleString()}psi. Add pipe supports, reduce span, or upsize wall.`,
          };
        },
      },
      {
        id: "b313-hydro-test",
        label: "Hydrostatic Pressure Test Limit (§345.4.2)",
        description: "Hydrostatic test pressure must be ≥ 1.5× design pressure (adjusted for temperature ratio), and must not stress the weakest component above 90% of yield at test temperature.",
        inputs: [
          { id: "p_test",   label: "Applied Test Pressure", unit: "psig", defaultVal: 450, min: 1, max: 100000, step: 1 },
          { id: "p_design", label: "Design Pressure",       unit: "psig", defaultVal: 300, min: 1, max: 60000, step: 1 },
          { id: "Sc_psi",   label: "Cold Allowable Stress (S_c)", unit: "psi", defaultVal: 20000, min: 1000, max: 200000, step: 100 },
          { id: "Sh_psi",   label: "Hot Allowable Stress (S_h)",  unit: "psi", defaultVal: 17500, min: 1000, max: 200000, step: 100 },
        ],
        compute: ({ p_test, p_design, Sc_psi, Sh_psi }) => {
          const minTest = 1.5 * p_design * (Sc_psi / Sh_psi);
          const pass = p_test >= minTest;
          return {
            pass,
            margin: p_test - minTest,
            marginUnit: "psig vs min test",
            citation: "ASME B31.3-2020 §345.4.2(a)",
            note: pass
              ? `Test pressure ${p_test}psig ≥ minimum required ${minTest.toFixed(0)}psig (1.5×${p_design}×${(Sc_psi / Sh_psi).toFixed(3)}). ✓`
              : `Test pressure ${p_test}psig < minimum required ${minTest.toFixed(0)}psig. Increase test pressure or verify temperature ratio.`,
          };
        },
      },
      {
        id: "b313-thermal-expansion",
        label: "Thermal Expansion Stress Range (§319.4.4(a))",
        description: "The calculated expansion stress range S_E must not exceed the allowable displacement stress range S_A = f(1.25S_c + 0.25S_h).",
        inputs: [
          { id: "SE_psi", label: "Expansion Stress Range S_E", unit: "psi", defaultVal: 18000, min: 0, max: 200000, step: 100 },
          { id: "Sc_psi", label: "Cold Allowable Stress S_c", unit: "psi", defaultVal: 20000, min: 1000, max: 200000, step: 100 },
          { id: "Sh_psi", label: "Hot Allowable Stress S_h",  unit: "psi", defaultVal: 17500, min: 1000, max: 200000, step: 100 },
          { id: "f",      label: "Stress Range Reduction Factor f", unit: "", defaultVal: 1.0, min: 0.15, max: 1.0, step: 0.05 },
        ],
        compute: ({ SE_psi, Sc_psi, Sh_psi, f }) => {
          const SA = f * (1.25 * Sc_psi + 0.25 * Sh_psi);
          const pass = SE_psi <= SA;
          return {
            pass,
            margin: SA - SE_psi,
            marginUnit: "psi headroom",
            citation: "ASME B31.3-2020 §319.4.4(a)",
            note: pass
              ? `S_E ${SE_psi.toLocaleString()}psi ≤ S_A ${SA.toFixed(0)}psi (f=${f}, 1.25×S_c + 0.25×S_h). ✓`
              : `S_E ${SE_psi.toLocaleString()}psi > S_A ${SA.toFixed(0)}psi. Add expansion loops/bellows, reduce anchor span, or increase flexibility.`,
          };
        },
      },
    ],
  },

  /* ── 10 CFR 20 ── */
  {
    key: "cfr20", label: "10 CFR 20 (NRC Dose Limits)", shortLabel: "10 CFR 20", domain: "Nuclear", color: "text-green-400",
    checks: [
      {
        id: "cfr20-worker-dose",
        label: "Occupational Dose Limit (§20.1201)",
        description: "Annual whole-body effective dose to radiation workers must not exceed 5 rem (50 mSv).",
        inputs: [
          { id: "dose_rem", label: "Calculated Annual Dose", unit: "rem", defaultVal: 1.8, min: 0, max: 100, step: 0.01 },
        ],
        compute: ({ dose_rem }) => {
          const limit = 5.0;
          const alara = 0.1;
          const pass = dose_rem <= limit;
          return {
            pass,
            margin: limit - dose_rem,
            marginUnit: "rem headroom",
            citation: "10 CFR 20.1201(a)(1)(i)",
            note: pass
              ? `${dose_rem.toFixed(2)} rem ≤ 5 rem regulatory limit.${dose_rem > alara ? " Note: Exceeds 100 mrem ALARA guidance — evaluate dose reduction measures." : " Within ALARA target."}`
              : `${dose_rem.toFixed(2)} rem exceeds the 5 rem annual occupational limit. Immediate corrective action required.`,
          };
        },
      },
      {
        id: "cfr20-public-dose",
        label: "Public Dose Limit (§20.1301)",
        description: "Total annual dose to any member of the public must not exceed 100 mrem (1 mSv).",
        inputs: [
          { id: "dose_mrem", label: "Calculated Annual Public Dose", unit: "mrem", defaultVal: 8.5, min: 0, max: 200, step: 0.1 },
        ],
        compute: ({ dose_mrem }) => {
          const limit = 100;
          const pass = dose_mrem <= limit;
          return {
            pass,
            margin: limit - dose_mrem,
            marginUnit: "mrem headroom",
            citation: "10 CFR 20.1301(a)(1)",
            note: pass
              ? `${dose_mrem.toFixed(1)} mrem ≤ 100 mrem annual public dose limit. ✓`
              : `${dose_mrem.toFixed(1)} mrem exceeds 100 mrem public limit. Evaluate source reduction or shielding.`,
          };
        },
      },
      {
        id: "cfr20-effluent-air",
        label: "Airborne Radioactivity — Restricted Area (§20.1201 / App. B)",
        description: "Airborne concentration as fraction of DAC must not exceed 1.0 in restricted areas without ALARA controls.",
        inputs: [
          { id: "dac_fraction", label: "Airborne Conc. as Fraction of DAC", unit: "DAC", defaultVal: 0.08, min: 0, max: 10, step: 0.01 },
        ],
        compute: ({ dac_fraction }) => {
          const limit = 1.0;
          const actionLevel = 0.1;
          const pass = dac_fraction <= limit;
          return {
            pass,
            margin: limit - dac_fraction,
            marginUnit: "DAC headroom",
            citation: "10 CFR 20.1201(a)(1)(ii) / Appendix B, Table 1",
            note: pass
              ? `${dac_fraction.toFixed(2)} DAC ≤ 1.0 DAC regulatory limit.${dac_fraction >= actionLevel ? " Exceeds 0.1 DAC — respiratory protection evaluation required per 10 CFR 20.1703." : ""}`
              : `${dac_fraction.toFixed(2)} DAC exceeds 1.0 DAC. Immediately post area, require respiratory protection per 10 CFR 20.1701.`,
          };
        },
      },
      {
        id: "cfr20-extremity-dose",
        label: "Extremity (Shallow-Dose Equivalent) Limit (§20.1201(a)(2))",
        description: "The annual shallow-dose equivalent to the skin of the whole body or any extremity (hands, forearms, feet, ankles) must not exceed 50 rem (500 mSv) per year.",
        inputs: [
          { id: "shallow_rem", label: "Calculated Annual Shallow Dose Equivalent", unit: "rem", defaultVal: 8.5, min: 0, max: 200, step: 0.1 },
        ],
        compute: ({ shallow_rem }) => {
          const limit = 50;
          const pass = shallow_rem <= limit;
          return {
            pass,
            margin: limit - shallow_rem,
            marginUnit: "rem headroom",
            citation: "10 CFR 20.1201(a)(2)(ii)",
            note: pass
              ? `Shallow dose ${shallow_rem.toFixed(1)} rem ≤ 50 rem annual extremity limit.${shallow_rem > 5 ? " Note: Exceeds whole-body limit — evaluate if skin/extremity exposure is the dominant pathway." : ""} ✓`
              : `Shallow dose ${shallow_rem.toFixed(1)} rem exceeds 50 rem annual limit. Immediately evaluate skin contamination sources and hand dose reduction measures.`,
          };
        },
      },
    ],
  },

  /* ── IPC-2221A ── */
  {
    key: "ipc2221a", label: "IPC-2221A (PCB Design)", shortLabel: "IPC-2221A", domain: "Electronics", color: "text-violet-400",
    checks: [
      {
        id: "ipc-trace-width",
        label: "PCB Trace Width vs Current Capacity",
        description: "Trace width must carry the specified current without exceeding the allowed temperature rise. IPC-2221A §6.2.",
        inputs: [
          { id: "trace_mils", label: "Trace Width", unit: "mils", defaultVal: 30, min: 1, max: 1000, step: 1 },
          { id: "current_a",  label: "Trace Current", unit: "A", defaultVal: 1.5, min: 0.01, max: 50, step: 0.1 },
          { id: "temp_rise",  label: "Allowable Temp Rise", unit: "°C", defaultVal: 10, min: 5, max: 50, step: 1 },
          { id: "oz_cu",      label: "Copper Weight", unit: "oz/ft²", defaultVal: 1, min: 0.5, max: 4, step: 0.5 },
          { id: "is_external", label: "Layer (0=internal, 1=external)", unit: "", defaultVal: 1, min: 0, max: 1, step: 1 },
        ],
        compute: ({ trace_mils, current_a, temp_rise, oz_cu, is_external }) => {
          const k = is_external >= 0.5 ? 0.048 : 0.024;
          const b = 0.44;
          const c = 0.725;
          const thickness_mils = oz_cu * 1.37;
          const area_mils2 = trace_mils * thickness_mils;
          const i_max = k * Math.pow(temp_rise, b) * Math.pow(area_mils2, c);
          const pass = i_max >= current_a;
          return {
            pass,
            margin: i_max - current_a,
            marginUnit: "A capacity margin",
            citation: "IPC-2221A §6.2 / Eq. 6-1",
            note: pass
              ? `${trace_mils} mil trace carries up to ${i_max.toFixed(2)}A ≥ ${current_a}A required. ✓`
              : `${trace_mils} mil trace rated only ${i_max.toFixed(2)}A < ${current_a}A required. Widen trace to ~${Math.ceil(trace_mils * current_a / i_max)} mils.`,
          };
        },
      },
      {
        id: "ipc-clearance",
        label: "Conductor Clearance vs Voltage (Table 6-1)",
        description: "Minimum clearance between conductors based on peak voltage per IPC-2221A Table 6-1 (external conductors, non-coated).",
        inputs: [
          { id: "clearance_mils", label: "Actual Clearance", unit: "mils", defaultVal: 80, min: 1, max: 2000, step: 1 },
          { id: "voltage_v",      label: "Peak Voltage (V)", unit: "V", defaultVal: 120, min: 0, max: 10000, step: 1 },
        ],
        compute: ({ clearance_mils, voltage_v }) => {
          let min_mils = 0;
          if (voltage_v <= 15)   min_mils = 15;
          else if (voltage_v <= 30)  min_mils = 15;
          else if (voltage_v <= 50)  min_mils = 15;
          else if (voltage_v <= 100) min_mils = 25;
          else if (voltage_v <= 150) min_mils = 40;
          else if (voltage_v <= 170) min_mils = 40;
          else if (voltage_v <= 250) min_mils = 60;
          else if (voltage_v <= 300) min_mils = 60;
          else if (voltage_v <= 500) min_mils = 100;
          else min_mils = Math.ceil(voltage_v / 5);
          const pass = clearance_mils >= min_mils;
          return {
            pass,
            margin: clearance_mils - min_mils,
            marginUnit: "mil margin",
            citation: "IPC-2221A Table 6-1 (B1: external, uncoated, sea level)",
            note: pass
              ? `${clearance_mils} mils ≥ ${min_mils} mils required for ${voltage_v}V peak. ✓`
              : `${clearance_mils} mils < ${min_mils} mils required for ${voltage_v}V. Increase clearance or apply conformal coating (allows tighter spacing).`,
          };
        },
      },
      {
        id: "ipc-via-current",
        label: "PCB Via Current Capacity (IPC-2221A §6.2 / IPC-7251)",
        description: "Estimates via current capacity from drilled diameter and copper plating thickness using the same IPC-2221A thermal model as trace width. Via barrel cross-section area must handle the full current without exceeding the temperature rise limit.",
        inputs: [
          { id: "via_dia_mils",  label: "Via Drilled Diameter", unit: "mils", defaultVal: 12, min: 4, max: 200, step: 1 },
          { id: "plating_mils",  label: "Cu Plating Thickness", unit: "mils", defaultVal: 1, min: 0.5, max: 3, step: 0.1 },
          { id: "current_a",     label: "Via Current",           unit: "A", defaultVal: 0.8, min: 0.01, max: 30, step: 0.05 },
          { id: "temp_rise",     label: "Allowable Temp Rise",   unit: "°C", defaultVal: 10, min: 5, max: 50, step: 1 },
        ],
        compute: ({ via_dia_mils, plating_mils, current_a, temp_rise }) => {
          const circumference = Math.PI * via_dia_mils;
          const area_mils2 = circumference * plating_mils;
          const k = 0.048;
          const i_max = k * Math.pow(temp_rise, 0.44) * Math.pow(area_mils2, 0.725);
          const pass = i_max >= current_a;
          return {
            pass,
            margin: i_max - current_a,
            marginUnit: "A capacity margin",
            citation: "IPC-2221A §6.2 / IPC-7251 via barrel model",
            note: pass
              ? `Via (${via_dia_mils}mil dia, ${plating_mils}mil Cu) rated ~${i_max.toFixed(2)}A ≥ ${current_a}A required. ✓`
              : `Via rated ~${i_max.toFixed(2)}A < ${current_a}A required. Increase via diameter, add plating, or use multiple vias in parallel.`,
          };
        },
      },
    ],
  },

  /* ── AISC 360 ── */
  {
    key: "aisc360", label: "AISC 360-22 (Steel Construction)", shortLabel: "AISC 360", domain: "Civil / Structural", color: "text-emerald-400",
    checks: [
      {
        id: "aisc-dcr",
        label: "Demand-to-Capacity Ratio (DCR) — Any Member",
        description: "The combined demand-to-capacity ratio must not exceed 1.0 (LRFD basis, φ = 0.90).",
        inputs: [
          { id: "demand",   label: "Applied Load (Demand)",  unit: "kips", defaultVal: 85, min: 0, max: 100000, step: 1 },
          { id: "capacity", label: "Design Capacity (φRn)",  unit: "kips", defaultVal: 120, min: 0.1, max: 100000, step: 1 },
        ],
        compute: ({ demand, capacity }) => {
          const dcr = demand / capacity;
          const pass = dcr <= 1.0;
          return {
            pass,
            margin: 1.0 - dcr,
            marginUnit: "DCR headroom",
            citation: "AISC 360-22 §B3.3 (LRFD) / ASCE 7-22",
            note: pass
              ? `DCR = ${dcr.toFixed(3)} ≤ 1.0. Member is adequate. (${((1 - dcr) * 100).toFixed(0)}% reserve)`
              : `DCR = ${dcr.toFixed(3)} > 1.0. Member is overstressed by ${((dcr - 1) * 100).toFixed(0)}%. Increase section size.`,
          };
        },
      },
      {
        id: "aisc-lrfd-combo",
        label: "LRFD Load Combination Check (ASCE 7 / AISC)",
        description: "Governing LRFD combination: 1.2D + 1.6L vs φRn.",
        inputs: [
          { id: "dead_k",   label: "Dead Load (D)", unit: "kips", defaultVal: 40, min: 0, max: 50000, step: 1 },
          { id: "live_k",   label: "Live Load (L)",  unit: "kips", defaultVal: 60, min: 0, max: 50000, step: 1 },
          { id: "phi_rn",   label: "Design Capacity (φRn)", unit: "kips", defaultVal: 200, min: 0.1, max: 100000, step: 1 },
        ],
        compute: ({ dead_k, live_k, phi_rn }) => {
          const combo = 1.2 * dead_k + 1.6 * live_k;
          const pass = combo <= phi_rn;
          return {
            pass,
            margin: phi_rn - combo,
            marginUnit: "kips reserve",
            citation: "ASCE 7-22 §2.3.1 Combo 2 / AISC 360-22 §B3.3",
            note: pass
              ? `1.2D + 1.6L = ${combo.toFixed(0)} kips ≤ φRn = ${phi_rn.toFixed(0)} kips. ✓`
              : `1.2D + 1.6L = ${combo.toFixed(0)} kips > φRn = ${phi_rn.toFixed(0)} kips. Member overstressed. Increase section.`,
          };
        },
      },
      {
        id: "aisc-slenderness",
        label: "Column / Compression Member Slenderness Ratio (AISC 360-22 §E2)",
        description: "The slenderness ratio KL/r of a compression member must not exceed 200 (preferred limit per AISC commentary). Values above 200 indicate an extremely slender column prone to elastic buckling.",
        inputs: [
          { id: "K",    label: "Effective Length Factor K", unit: "", defaultVal: 1.0, min: 0.5, max: 2.1, step: 0.05 },
          { id: "L_in", label: "Unbraced Length L", unit: "inches", defaultVal: 120, min: 1, max: 10000, step: 1 },
          { id: "r_in", label: "Least Radius of Gyration r", unit: "inches", defaultVal: 1.18, min: 0.1, max: 50, step: 0.01 },
        ],
        compute: ({ K, L_in, r_in }) => {
          const kl_r = (K * L_in) / r_in;
          const pass = kl_r <= 200;
          return {
            pass,
            margin: 200 - kl_r,
            marginUnit: "KL/r headroom",
            citation: "AISC 360-22 §E2 / Commentary §C-E2",
            note: pass
              ? `KL/r = ${kl_r.toFixed(1)} ≤ 200 preferred limit. ${kl_r > 150 ? "Note: KL/r > 150 — consider adding bracing to improve efficiency." : "Column slenderness is satisfactory. ✓"}`
              : `KL/r = ${kl_r.toFixed(1)} exceeds 200. Member is excessively slender. Add bracing to reduce effective length or increase section size.`,
          };
        },
      },
    ],
  },

  /* ── ASHRAE 55 ── */
  {
    key: "ashrae55", label: "ASHRAE 55-2023 (Thermal Comfort)", shortLabel: "ASHRAE 55", domain: "Mechanical / HVAC", color: "text-sky-400",
    checks: [
      {
        id: "ashrae-operative-temp",
        label: "Operative Temperature — Typical Summer/Winter Comfort Zone",
        description: "Operative temperature must fall within the ASHRAE 55 thermal comfort zone for the given season.",
        inputs: [
          { id: "t_op", label: "Operative Temperature", unit: "°F", defaultVal: 73, min: 50, max: 100, step: 0.5 },
          { id: "season", label: "Season (0=Winter, 1=Summer)", unit: "", defaultVal: 1, min: 0, max: 1, step: 1 },
        ],
        compute: ({ t_op, season }) => {
          const [lo, hi] = season >= 0.5 ? [73, 79] : [68, 76];
          const pass = t_op >= lo && t_op <= hi;
          return {
            pass,
            margin: pass ? Math.min(t_op - lo, hi - t_op) : Math.min(Math.abs(t_op - lo), Math.abs(t_op - hi)),
            marginUnit: "°F from boundary",
            citation: "ASHRAE 55-2023 §5.3.1 / Figure 5.2.1.2",
            note: pass
              ? `${t_op}°F is within the ${season >= 0.5 ? "summer" : "winter"} comfort zone (${lo}–${hi}°F operative temperature). ✓`
              : `${t_op}°F is outside the ${season >= 0.5 ? "summer" : "winter"} comfort zone (${lo}–${hi}°F). Adjust HVAC setpoint.`,
          };
        },
      },
      {
        id: "ashrae-rh",
        label: "Relative Humidity — Comfort Limit",
        description: "ASHRAE 55 recommends RH between 30% and 60% for comfort and indoor air quality.",
        inputs: [
          { id: "rh_pct", label: "Relative Humidity", unit: "%", defaultVal: 48, min: 0, max: 100, step: 1 },
        ],
        compute: ({ rh_pct }) => {
          const pass = rh_pct >= 30 && rh_pct <= 60;
          return {
            pass,
            margin: pass ? Math.min(rh_pct - 30, 60 - rh_pct) : Math.min(Math.abs(rh_pct - 30), Math.abs(rh_pct - 60)),
            marginUnit: "% RH from boundary",
            citation: "ASHRAE 55-2023 §5.3 / ASHRAE 62.1 Humidity Guidance",
            note: pass
              ? `${rh_pct}% RH is within the 30–60% recommended comfort range. ✓`
              : rh_pct < 30
              ? `${rh_pct}% RH is below 30% minimum — dry air complaint risk. Humidification recommended.`
              : `${rh_pct}% RH exceeds 60% — mold/condensation risk. Dehumidification required.`,
          };
        },
      },
      {
        id: "ashrae-airspeed",
        label: "Air Speed — Elevated Air Speed Comfort Allowance (§5.3.3)",
        description: "ASHRAE 55 permits occupants to accept higher operative temperatures when mean air speed is elevated. At speeds above 0.2 m/s, the upper comfort boundary can be extended up to 3.5°C (6.3°F) depending on speed and occupant control.",
        inputs: [
          { id: "v_ms",    label: "Mean Air Speed", unit: "m/s", defaultVal: 0.35, min: 0, max: 2.0, step: 0.05 },
          { id: "t_op_f",  label: "Operative Temperature", unit: "°F", defaultVal: 81, min: 60, max: 100, step: 0.5 },
          { id: "season",  label: "Season (0=Winter, 1=Summer)", unit: "", defaultVal: 1, min: 0, max: 1, step: 1 },
        ],
        compute: ({ v_ms, t_op_f, season }) => {
          const baseHi = season >= 0.5 ? 79 : 76;
          let allowance_f = 0;
          if (v_ms >= 0.6)      allowance_f = 6.3;
          else if (v_ms >= 0.4) allowance_f = 3.6;
          else if (v_ms >= 0.2) allowance_f = 1.8;
          const adjustedHi = baseHi + allowance_f;
          const baseLo = season >= 0.5 ? 73 : 68;
          const pass = t_op_f >= baseLo && t_op_f <= adjustedHi;
          return {
            pass,
            margin: adjustedHi - t_op_f,
            marginUnit: "°F from boundary",
            citation: "ASHRAE 55-2023 §5.3.3 / Table 5.3.3",
            note: pass
              ? `${t_op_f}°F within allowable range (${baseLo}–${adjustedHi.toFixed(1)}°F) at ${v_ms}m/s air speed. Elevated air speed provides +${allowance_f.toFixed(1)}°F allowance. ✓`
              : allowance_f === 0
              ? `Air speed ${v_ms}m/s < 0.2 m/s — no elevated-air-speed allowance applies. Operative temperature standard limit applies (${baseLo}–${baseHi}°F).`
              : `${t_op_f}°F exceeds even the elevated-speed upper limit of ${adjustedHi.toFixed(1)}°F at ${v_ms}m/s. Increase air speed beyond 0.6 m/s or reduce operative temperature.`,
          };
        },
      },
    ],
  },

  /* ── ISA-5.1 / IEC 61508 ── */
  {
    key: "iec61508", label: "IEC 61508 / ISA 84 (Safety Instrumented Systems)", shortLabel: "IEC 61508", domain: "Automation / Safety", color: "text-red-400",
    checks: [
      {
        id: "iec-pfd-sil",
        label: "PFD avg vs SIL Level",
        description: "Average Probability of Failure on Demand (PFDavg) must fall within the SIL target range.",
        inputs: [
          { id: "pfd_exp", label: "PFDavg Exponent (e.g. -3 for 1×10⁻³)", unit: "power of 10", defaultVal: -3, min: -8, max: -1, step: 1 },
          { id: "sil",     label: "Required SIL Level (1–4)", unit: "", defaultVal: 2, min: 1, max: 4, step: 1 },
        ],
        compute: ({ pfd_exp, sil }) => {
          const pfd = Math.pow(10, pfd_exp);
          const silRanges: Record<number, [number, number]> = {
            1: [1e-2, 1e-1], 2: [1e-3, 1e-2], 3: [1e-4, 1e-3], 4: [1e-5, 1e-4],
          };
          const [lo, hi] = silRanges[Math.round(sil)] ?? [1e-3, 1e-2];
          const pass = pfd >= lo && pfd < hi;
          return {
            pass,
            citation: "IEC 61508-1:2010 Table 2 / ISA 84.00.01",
            note: pass
              ? `PFDavg = 1×10^(${pfd_exp}) is within SIL ${Math.round(sil)} range (${lo} – ${hi}). ✓`
              : `PFDavg = 1×10^(${pfd_exp}) is outside SIL ${Math.round(sil)} range (${lo} – ${hi}). Redesign SIS architecture.`,
          };
        },
      },
      {
        id: "iec-sff",
        label: "Safe Failure Fraction (SFF) vs SIL / Hardware Fault Tolerance (IEC 61508-2 Table 3)",
        description: "SFF = (λS + λDD) / (λS + λD). For Type A subsystems (simple hardware), SFF must meet the minimum threshold for the desired SIL at the design's HFT. HFT 0 = SIL 1 at SFF<60%, SIL 2 at 60–90%, SIL 3 at ≥90%. HFT 1 raises the bar by one SIL. Type B (complex) requires SFF ≥ 90% for SIL 3 at HFT 1.",
        inputs: [
          { id: "sff_pct",    label: "Calculated SFF", unit: "%", defaultVal: 72, min: 0, max: 100, step: 0.1 },
          { id: "hft",        label: "Hardware Fault Tolerance (HFT)", unit: "", defaultVal: 1, min: 0, max: 2, step: 1 },
          { id: "target_sil", label: "Target SIL", unit: "", defaultVal: 2, min: 1, max: 3, step: 1 },
          { id: "type_b",     label: "Type B hardware? (0=Type A simple, 1=Type B complex)", unit: "", defaultVal: 0, min: 0, max: 1, step: 1 },
        ],
        compute: ({ sff_pct, hft, target_sil, type_b }) => {
          const hftN = Math.round(Math.min(2, Math.max(0, hft)));
          const silN = Math.round(Math.min(3, Math.max(1, target_sil)));
          const isTypeB = type_b >= 0.5;
          const minSff: Record<string, number> = {
            "A_0_1": 0, "A_0_2": 60, "A_0_3": 90,
            "A_1_1": 0, "A_1_2": 0,  "A_1_3": 60,
            "A_2_1": 0, "A_2_2": 0,  "A_2_3": 0,
            "B_0_1": 60, "B_0_2": 90, "B_0_3": 99,
            "B_1_1": 60, "B_1_2": 60, "B_1_3": 90,
            "B_2_1": 60, "B_2_2": 60, "B_2_3": 60,
          };
          const key = `${isTypeB ? "B" : "A"}_${hftN}_${silN}`;
          const minRequired = minSff[key] ?? 60;
          const pass = sff_pct >= minRequired;
          return {
            pass,
            margin: sff_pct - minRequired,
            marginUnit: "% SFF headroom",
            citation: "IEC 61508-2:2010 Table 3 (Type A) / Table 4 (Type B)",
            note: pass
              ? `SFF ${sff_pct.toFixed(1)}% ≥ ${minRequired}% required for SIL ${silN} (Type ${isTypeB ? "B" : "A"}, HFT ${hftN}). ✓`
              : `SFF ${sff_pct.toFixed(1)}% < ${minRequired}% required for SIL ${silN} (Type ${isTypeB ? "B" : "A"}, HFT ${hftN}). Improve diagnostic coverage, add redundancy, or redesign.`,
          };
        },
      },
      {
        id: "iec-rrf",
        label: "Risk Reduction Factor (RRF) vs Required SIL",
        description: "RRF = 1 / PFDavg. The SIF must provide a Risk Reduction Factor meeting or exceeding the target RRF derived from the safety requirements specification. SIL 1: RRF 10–100, SIL 2: 100–1,000, SIL 3: 1,000–10,000, SIL 4: 10,000–100,000.",
        inputs: [
          { id: "rrf",        label: "Calculated RRF (= 1 / PFDavg)", unit: "", defaultVal: 250, min: 1, max: 200000, step: 1 },
          { id: "target_sil", label: "Required SIL Level (1–4)", unit: "", defaultVal: 2, min: 1, max: 4, step: 1 },
        ],
        compute: ({ rrf, target_sil }) => {
          const silN = Math.round(Math.min(4, Math.max(1, target_sil)));
          const rrfRanges: Record<number, [number, number]> = {
            1: [10, 100], 2: [100, 1000], 3: [1000, 10000], 4: [10000, 100000],
          };
          const [lo, hi] = rrfRanges[silN] ?? [100, 1000];
          const pass = rrf >= lo && rrf < hi;
          return {
            pass,
            margin: rrf - lo,
            marginUnit: "RRF margin above SIL minimum",
            citation: "IEC 61508-1:2010 Table 2 / IEC 61511 §9.3",
            note: pass
              ? `RRF = ${rrf.toLocaleString()} is within SIL ${silN} range (${lo.toLocaleString()} – ${hi.toLocaleString()}). ✓`
              : rrf < lo
              ? `RRF = ${rrf.toLocaleString()} is below the SIL ${silN} minimum of ${lo.toLocaleString()}. SIF PFDavg is too high — improve architectural or diagnostic measures.`
              : `RRF = ${rrf.toLocaleString()} exceeds SIL ${silN} upper bound (${hi.toLocaleString()}). The system actually achieves SIL ${silN + 1 <= 4 ? silN + 1 : 4} — verify the target SIL in the SRS.`,
          };
        },
      },
    ],
  },
];

/* ─── Helpers ─────────────────────────────────────────────────────────────── */

/** Split "Check Name (REG §XX.YY)" → { name, ref } */
function extractRegRef(label: string): { name: string; ref: string | null } {
  const m = label.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  return m ? { name: m[1].trim(), ref: m[2].trim() } : { name: label, ref: null };
}

/* ─── Component ──────────────────────────────────────────────────────────── */

function ResultBadge({ pass }: { pass: boolean }) {
  return pass
    ? <span className="flex items-center gap-1 text-green-400 font-mono font-bold text-sm"><CheckCircle2 className="w-4 h-4" /> PASS</span>
    : <span className="flex items-center gap-1 text-red-400 font-mono font-bold text-sm"><XCircle className="w-4 h-4" /> FAIL</span>;
}

export default function ComplianceChecker() {
  const [selectedStd, setSelectedStd] = useState<string>("nec");
  const [selectedCheck, setSelectedCheck] = useState<string>("");
  const [inputVals, setInputVals] = useState<Record<string, number>>({});
  const [results, setResults] = useState<Record<string, CheckResult>>({});
  const [checkDef, setCheckDef] = useState<CheckDef | null>(null);

  useEffect(() => {
    const checkedIds = Object.keys(results);
    if (checkedIds.length === 0) return;
    const failedChecks: import("@/lib/calcDataBridge").FailedCheck[] = [];
    for (const std of STANDARDS) {
      for (const c of std.checks) {
        const r = results[c.id];
        if (r && !r.pass) {
          failedChecks.push({ checkId: c.id, label: c.label, standard: std.shortLabel, citation: r.citation });
        }
      }
    }
    const passCount = checkedIds.filter(id => results[id].pass).length;
    bridgeCompliance.save({
      totalChecks: checkedIds.length,
      passCount,
      failCount: checkedIds.length - passCount,
      failedChecks,
    });
  }, [results]);

  const std = STANDARDS.find(s => s.key === selectedStd)!;
  const currentResult = selectedCheck ? results[selectedCheck] : null;

  const pickCheck = (cid: string) => {
    setSelectedCheck(cid);
    const def = std?.checks.find(c => c.id === cid);
    if (def) {
      setCheckDef(def);
      const defaults: Record<string, number> = {};
      def.inputs.forEach(inp => { defaults[inp.id] = inp.defaultVal; });
      setInputVals(defaults);
    }
  };

  const pickStd = (key: string) => {
    setSelectedStd(key);
    setSelectedCheck("");
    setCheckDef(null);
    setInputVals({});
  };

  const runCheck = () => {
    if (!checkDef) return;
    const r = checkDef.compute(inputVals);
    setResults(prev => ({ ...prev, [checkDef.id]: r }));
  };

  const { name: checkName, ref: checkRef } = checkDef ? extractRegRef(checkDef.label) : { name: "", ref: null };

  return (
    <>
      <SiteMeta
        title="Code & Standard Compliance Checker — NEC, NFPA 70E, API 520, ASME B31.3, IPC-2221A | Kojie.works"
        description="Cross-check your engineering calculations against NEC 2023, NFPA 70E, API 520, ASME B31.3, 10 CFR 20, IPC-2221A, AISC 360, ASHRAE 55, and IEC 61508 with exact code citations."
        canonical={canonical}
      />

      <div className="min-h-screen bg-background py-8 px-4">
        <div className="max-w-7xl mx-auto">

          {/* Header */}
          <div className="mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-center flex-shrink-0">
                <ShieldCheck className="w-5 h-5 text-primary" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-2xl font-bold font-display">Code & Standard Compliance Checker</h1>
                  <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded-full bg-primary/20 border border-primary/40 text-primary uppercase tracking-wider">Pro</span>
                </div>
                <p className="text-sm text-muted-foreground">Select a standard → pick a check → enter your values → get PASS/FAIL with exact code citation</p>
              </div>
            </div>
          </div>

          {/* ── Column headers (desktop only) ── */}
          <div className="hidden lg:grid lg:grid-cols-[220px_300px_1fr] gap-4 mb-2 text-[13px] font-mono uppercase tracking-widest text-muted-foreground px-1">
            <span>① Standard</span>
            <span>② Regulation Check</span>
            <span>③ Run Check / Result</span>
          </div>

          {/* ── 3-Column grid ── */}
          <div className="grid grid-cols-1 lg:grid-cols-[220px_300px_1fr] gap-4 items-start">

            {/* ── Col 1: Standards ── */}
            <div className="space-y-1 lg:sticky lg:top-20">
              {STANDARDS.map(s => {
                const runCount  = s.checks.filter(c => results[c.id] !== undefined).length;
                const passCount = s.checks.filter(c => results[c.id]?.pass === true).length;
                const failCount = runCount - passCount;
                return (
                  <button
                    key={s.key}
                    onClick={() => pickStd(s.key)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl border transition-all ${
                      selectedStd === s.key
                        ? "bg-primary/10 border-primary/40"
                        : "border-border/50 bg-card/40 hover:border-border hover:bg-card/80"
                    }`}
                  >
                    <div className={`font-mono font-bold text-xs ${s.color}`}>{s.shortLabel}</div>
                    <div className="text-[13px] text-foreground/80 mt-0.5 leading-tight">{s.label}</div>
                    <div className="flex items-center justify-between mt-1">
                      <span className="text-[13px] text-muted-foreground">{s.domain}</span>
                      <span className="text-[13px] text-muted-foreground font-mono">
                        {runCount === 0 ? `${s.checks.length} checks` : `${passCount}✓ ${failCount > 0 ? `${failCount}✗` : ""} / ${s.checks.length}`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* ── Col 2: Checks for selected standard ── */}
            <div className="space-y-1.5 lg:max-h-[calc(100vh-220px)] lg:overflow-y-auto lg:pr-1">
              <div className="flex items-center justify-between mb-2 px-0.5">
                <span className={`text-xs font-bold font-mono ${std.color}`}>{std.label}</span>
                <span className="text-[13px] text-muted-foreground">{std.checks.length} checks</span>
              </div>
              {std.checks.map(c => {
                const { name, ref } = extractRegRef(c.label);
                const r = results[c.id];
                return (
                  <button
                    key={c.id}
                    onClick={() => pickCheck(c.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl border transition-all ${
                      selectedCheck === c.id
                        ? "bg-primary/10 border-primary/40"
                        : r
                          ? r.pass
                            ? "border-green-500/30 bg-green-500/5 hover:border-green-500/50"
                            : "border-red-500/30 bg-red-500/5 hover:border-red-500/50"
                          : "border-border/50 bg-card/40 hover:border-border hover:bg-card/80"
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        {ref && (
                          <div className={`text-[13px] font-mono font-bold mb-0.5 ${std.color}`}>{ref}</div>
                        )}
                        <div className="text-xs font-semibold leading-tight text-foreground">{name}</div>
                        <div className="text-[13px] text-muted-foreground mt-0.5 line-clamp-2 leading-relaxed">{c.description}</div>
                      </div>
                      {r && (
                        <div className="flex-shrink-0 mt-0.5">
                          {r.pass
                            ? <CheckCircle2 className="w-4 h-4 text-green-400" />
                            : <XCircle className="w-4 h-4 text-red-400" />}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* ── Col 3: Run panel ── */}
            <div>
              {!checkDef ? (
                <div className="flex flex-col items-center justify-center min-h-[320px] border border-dashed border-border rounded-xl text-muted-foreground">
                  <ShieldCheck className="w-12 h-12 mb-3 opacity-20" />
                  <p className="text-sm font-medium">Select a check from column ②</p>
                  <p className="text-xs text-muted-foreground/60 mt-1">Enter your values and run to get PASS/FAIL with exact citation</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="bg-card border border-border rounded-xl p-5">
                    {/* Reg pill */}
                    <div className="flex items-center gap-2 flex-wrap mb-3">
                      {checkRef && (
                        <span className={`inline-flex items-center gap-1.5 text-[13px] font-mono font-bold px-2.5 py-1 rounded-full border ${std.color} bg-muted/10 border-border/50`}>
                          <ShieldCheck className="w-3 h-3" /> {checkRef}
                        </span>
                      )}
                      <span className="text-[13px] text-muted-foreground border border-border/40 rounded-full px-2.5 py-1 font-mono">{std.shortLabel} · {std.domain}</span>
                    </div>
                    <h2 className="font-semibold text-base mb-1">{checkName}</h2>
                    <p className="text-sm text-muted-foreground mb-5 leading-relaxed">{checkDef.description}</p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {checkDef.inputs.map(inp => (
                        <div key={inp.id}>
                          <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1 block">
                            {inp.label} {inp.unit && <span className="text-muted-foreground/60">({inp.unit})</span>}
                          </label>
                          <input
                            type="number"
                            value={inputVals[inp.id] ?? inp.defaultVal}
                            min={inp.min}
                            max={inp.max}
                            step={inp.step}
                            onChange={e => {
                              const parsed = parseFloat(e.target.value);
                              setInputVals(v => ({ ...v, [inp.id]: isNaN(parsed) ? inp.defaultVal : parsed }));
                            }}
                            className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:border-primary focus:outline-none transition-colors"
                          />
                        </div>
                      ))}
                    </div>

                    <button
                      onClick={runCheck}
                      className="mt-5 w-full bg-primary text-background font-bold py-2.5 rounded-xl hover:bg-primary/90 transition-colors text-sm"
                    >
                      Run Compliance Check
                    </button>
                  </div>

                  {currentResult && (
                    <div className={`rounded-xl border p-5 ${currentResult.pass ? "bg-green-500/5 border-green-500/30" : "bg-red-500/5 border-red-500/30"}`}>
                      <div className="flex items-center justify-between mb-3">
                        <ResultBadge pass={currentResult.pass} />
                        {currentResult.margin !== undefined && (
                          <span className={`text-xs font-mono ${currentResult.pass ? "text-green-400" : "text-red-400"}`}>
                            {currentResult.margin > 0 ? "+" : ""}{typeof currentResult.margin === "number" ? currentResult.margin.toFixed(3) : currentResult.margin} {currentResult.marginUnit}
                          </span>
                        )}
                      </div>
                      <p className="text-sm mb-4 leading-relaxed">{currentResult.note}</p>
                      <div className="flex items-start gap-2 bg-background/50 rounded-xl p-3 border border-border/40">
                        <ShieldCheck className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                        <div>
                          <p className="text-[13px] font-mono text-muted-foreground font-bold uppercase tracking-wider">Exact Code Citation</p>
                          <p className="text-sm text-foreground mt-0.5 font-mono">{currentResult.citation}</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Other results for this standard */}
                  {std.checks.some(c => c.id !== selectedCheck && results[c.id] !== undefined) && (
                    <div className="bg-card border border-border/50 rounded-xl p-4">
                      <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-3">Other {std.shortLabel} Results This Session</p>
                      <div className="space-y-1.5">
                        {std.checks.filter(c => c.id !== selectedCheck && results[c.id] !== undefined).map(c => {
                          const r = results[c.id];
                          const { name: n, ref: rr } = extractRegRef(c.label);
                          return (
                            <button key={c.id} onClick={() => pickCheck(c.id)}
                              className="w-full flex items-center gap-3 text-left hover:bg-muted/10 rounded-lg px-2 py-1.5 transition-colors">
                              {r.pass ? <CheckCircle2 className="w-3.5 h-3.5 text-green-400 flex-shrink-0" /> : <XCircle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />}
                              <div className="flex-1 min-w-0">
                                {rr && <span className={`text-[13px] font-mono font-bold mr-1.5 ${std.color}`}>{rr}</span>}
                                <span className="text-[13px] text-muted-foreground">{n}</span>
                              </div>
                              <span className={`text-[13px] font-mono font-bold flex-shrink-0 ${r.pass ? "text-green-400" : "text-red-400"}`}>{r.pass ? "PASS" : "FAIL"}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Coverage summary */}
          <div className="mt-10 border-t border-border pt-6">
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3">Standards Coverage</p>
            <div className="flex flex-wrap gap-2">
              {STANDARDS.map(s => {
                const runCount  = s.checks.filter(c => results[c.id] !== undefined).length;
                const passCount = s.checks.filter(c => results[c.id]?.pass === true).length;
                return (
                  <span key={s.key} className={`text-xs font-mono px-2.5 py-1 rounded-full border border-border bg-card ${s.color}`}>
                    {s.shortLabel} · {runCount > 0 ? `${passCount}/${runCount} run · ` : ""}{s.checks.length} checks
                  </span>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              Checks are based on the 2020–2023 edition of each standard. Always verify against the adopted code edition for your jurisdiction. This tool does not replace a licensed engineer's review.
            </p>
          </div>

        </div>
      </div>
    </>
  );
}
