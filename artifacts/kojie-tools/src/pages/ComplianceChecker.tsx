import { useState } from "react";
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
          const pass = wd_in >= afb_in || wd_in >= afb_in;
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
        description: "Airborne concentration as fraction of DAC must not exceed 1.0 in restricted areas without ALara controls.",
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
    ],
  },
];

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
  const [result, setResult] = useState<CheckResult | null>(null);
  const [checkDef, setCheckDef] = useState<CheckDef | null>(null);
  const [stdOpen, setStdOpen] = useState(true);

  const std = STANDARDS.find(s => s.key === selectedStd);

  const pickCheck = (cid: string) => {
    setSelectedCheck(cid);
    setResult(null);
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
    setResult(null);
    setCheckDef(null);
    setInputVals({});
  };

  const runCheck = () => {
    if (!checkDef) return;
    setResult(checkDef.compute(inputVals));
  };

  return (
    <>
      <SiteMeta
        title="Code & Standard Compliance Checker — NEC, NFPA 70E, API 520, ASME B31.3, IPC-2221A | Kojie.works"
        description="Cross-check your engineering calculations against NEC 2023, NFPA 70E, API 520, ASME B31.3, 10 CFR 20, IPC-2221A, AISC 360, ASHRAE 55, and IEC 61508 with exact code citations."
        canonical={canonical}
      />

      <div className="min-h-screen bg-background py-10 px-4">
        <div className="max-w-4xl mx-auto">

          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-primary" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-bold font-display">Code & Standard Compliance Checker</h1>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-primary/20 border border-primary/40 text-primary uppercase tracking-wider">Pro</span>
                </div>
                <p className="text-sm text-muted-foreground">Enter your calculated value · select a standard · get PASS/FAIL with exact code citation</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

            {/* Left: Standard + Check Picker */}
            <div className="lg:col-span-1 space-y-4">
              <div>
                <button
                  className="flex items-center justify-between w-full text-xs font-mono text-muted-foreground uppercase tracking-wider mb-2"
                  onClick={() => setStdOpen(o => !o)}
                >
                  Select Standard {stdOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
                {stdOpen && (
                  <div className="space-y-1">
                    {STANDARDS.map(s => (
                      <button
                        key={s.key}
                        onClick={() => pickStd(s.key)}
                        className={`w-full text-left px-3 py-2.5 rounded-lg text-sm transition-all border ${
                          selectedStd === s.key
                            ? "bg-primary/10 border-primary/40 text-white"
                            : "border-border hover:border-border/80 hover:bg-card/60 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <div className={`font-mono font-bold text-xs ${s.color}`}>{s.shortLabel}</div>
                        <div className="text-xs mt-0.5 truncate">{s.label.split("(")[0].trim()}</div>
                        <div className="text-[10px] text-muted-foreground">{s.domain}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {std && (
                <div>
                  <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-2">Select Check</p>
                  <div className="space-y-1">
                    {std.checks.map(c => (
                      <button
                        key={c.id}
                        onClick={() => pickCheck(c.id)}
                        className={`w-full text-left px-3 py-2.5 rounded-lg text-sm transition-all border ${
                          selectedCheck === c.id
                            ? "bg-primary/10 border-primary/40 text-white"
                            : "border-border hover:border-border/80 hover:bg-card/60 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right: Inputs + Result */}
            <div className="lg:col-span-2">
              {!checkDef && (
                <div className="flex flex-col items-center justify-center h-64 border border-dashed border-border rounded-xl text-muted-foreground">
                  <ShieldCheck className="w-12 h-12 mb-3 opacity-30" />
                  <p className="text-sm">Select a standard and check on the left to begin</p>
                </div>
              )}

              {checkDef && (
                <div className="space-y-5">
                  <div className="bg-card border border-border rounded-xl p-5">
                    <h2 className="font-semibold mb-1">{checkDef.label}</h2>
                    <p className="text-sm text-muted-foreground mb-5">{checkDef.description}</p>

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
                              setInputVals(v => ({ ...v, [inp.id]: parseFloat(e.target.value) }));
                              setResult(null);
                            }}
                            className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono"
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

                  {result && (
                    <div className={`rounded-xl border p-5 ${result.pass ? "bg-green-500/5 border-green-500/30" : "bg-red-500/5 border-red-500/30"}`}>
                      <div className="flex items-center justify-between mb-3">
                        <ResultBadge pass={result.pass} />
                        {result.margin !== undefined && (
                          <span className={`text-xs font-mono ${result.pass ? "text-green-400" : "text-red-400"}`}>
                            {result.margin > 0 ? "+" : ""}{typeof result.margin === "number" ? result.margin.toFixed(3) : result.margin} {result.marginUnit}
                          </span>
                        )}
                      </div>
                      <p className="text-sm mb-4">{result.note}</p>
                      <div className="flex items-start gap-2 bg-background/40 rounded-lg p-3">
                        <AlertTriangle className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                        <div>
                          <p className="text-xs font-mono text-muted-foreground font-bold uppercase tracking-wider">Code Citation</p>
                          <p className="text-sm text-foreground mt-0.5">{result.citation}</p>
                        </div>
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
              {STANDARDS.map(s => (
                <span key={s.key} className={`text-xs font-mono px-2.5 py-1 rounded-full border border-border bg-card ${s.color}`}>
                  {s.shortLabel} · {s.checks.length} checks
                </span>
              ))}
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
