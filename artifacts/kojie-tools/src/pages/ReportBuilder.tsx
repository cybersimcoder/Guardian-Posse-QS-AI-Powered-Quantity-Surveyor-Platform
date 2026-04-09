import { useState } from "react";
import { FileText, Plus, Trash2, Printer, ChevronDown, ChevronUp, ArrowRight, CheckCircle2, Info, Zap, BookOpen } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { DownloadGate } from "@/components/DownloadGate";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}report-builder`;

/* ─── Calc Engine ─────────────────────────────────────────────────────────── */
type Field = { id: string; label: string; unit: string; defaultVal: number; min?: number; max?: number; step?: number; };
type OutputRow = { label: string; value: string; unit: string; highlight?: boolean; };

type CalcDef = {
  id: string;
  label: string;
  discipline: string;
  standard: string;
  description: string;
  why: string;
  fields: Field[];
  compute: (v: Record<string, number>) => OutputRow[];
};

const CALCS: CalcDef[] = [
  {
    id: "voltage-drop",
    label: "Voltage Drop (NEC 310)",
    discipline: "Electrical",
    standard: "NEC 2023 §210.19 / §215.2",
    description: "Calculates conductor voltage drop for feeders and branch circuits. Enter your system voltage, load current, one-way run length, and conductor resistance. The tool checks against the NEC 3% recommendation for branch circuits and 5% total for feeders.",
    why: "Excessive voltage drop degrades equipment performance, trips sensitive controls, and violates NEC recommendations. Nuclear D&D instrumentation and safety-related loads are especially sensitive — a 480V motor receiving 460V may still run, but a 24V signal at 23V may not trip a relay correctly.",
    fields: [
      { id: "v", label: "System Voltage", unit: "V", defaultVal: 480, min: 100, max: 15000, step: 1 },
      { id: "i", label: "Load Current",   unit: "A", defaultVal: 30,  min: 0.1, max: 5000, step: 0.1 },
      { id: "l", label: "One-Way Run Length", unit: "ft", defaultVal: 150, min: 1, max: 5000, step: 1 },
      { id: "r", label: "Conductor Resistance", unit: "Ω/kft", defaultVal: 0.49, min: 0.01, max: 20, step: 0.01 },
      { id: "pf", label: "Power Factor", unit: "", defaultVal: 0.9, min: 0.1, max: 1.0, step: 0.01 },
      { id: "ph", label: "Phases (1 or 3)", unit: "", defaultVal: 3, min: 1, max: 3, step: 2 },
    ],
    compute: ({ v, i, l, r, pf, ph }) => {
      const k = ph === 1 ? 2 : Math.sqrt(3);
      const vd = k * i * l * r / 1000;
      const pct = vd / v * 100;
      return [
        { label: "Voltage Drop", value: vd.toFixed(2), unit: "V" },
        { label: "Voltage Drop %", value: pct.toFixed(2), unit: "%", highlight: true },
        { label: "3% Limit Check", value: pct <= 3 ? "PASS" : "FAIL", unit: pct <= 3 ? "✓" : "✗", highlight: true },
        { label: "Voltage at Load", value: (v - vd).toFixed(1), unit: "V" },
      ];
    },
  },
  {
    id: "wire-sizing",
    label: "Wire Sizing (NEC 430.22 / 310.15)",
    discipline: "Electrical",
    standard: "NEC 2023 §430.22, §310.15(B)(16)",
    description: "Determines the minimum conductor ampacity and cable size for motor branch circuits. Enter the motor Full Load Amps (FLA) and the demand factor — typically 1.25× for motors per NEC §430.22. Returns the AWG or kcmil size from NEC Table 310.15(B)(16) (75°C copper).",
    why: "Undersized wire is a fire hazard and a code violation. For D&D sites, motor circuits running contamination ventilation, pumping, or transfer systems must be sized correctly to survive the full project duration without re-work.",
    fields: [
      { id: "fla", label: "Motor FLA", unit: "A", defaultVal: 21.0, min: 0.1, max: 1500, step: 0.1 },
      { id: "demand_factor", label: "Demand Factor (e.g. 1.25 for motor)", unit: "×", defaultVal: 1.25, min: 1.0, max: 2.0, step: 0.01 },
    ],
    compute: ({ fla, demand_factor }) => {
      const minAmpacity = fla * demand_factor;
      const wire = [
        [14, 20], [12, 25], [10, 35], [8, 50], [6, 65], [4, 85], [3, 100],
        [2, 115], [1, 130], [0, 150], [-1, 175], [-2, 200], [-3, 225], [-4, 260],
      ].find(([, a]) => a >= minAmpacity);
      const awg = wire ? (wire[0] >= 0 ? `${wire[0]} AWG` : `${Math.abs(wire[0])/0 || ""}0 AWG`).replace("0 AWG", wire[0] === 0 ? "1/0 AWG" : wire[0] === -1 ? "2/0 AWG" : wire[0] === -2 ? "3/0 AWG" : "4/0 AWG") : "350 kcmil+";
      return [
        { label: "Required Minimum Ampacity", value: minAmpacity.toFixed(1), unit: "A" },
        { label: "Minimum Conductor Size (75°C Cu)", value: awg, unit: "NEC Table 310.15(B)(16)", highlight: true },
        { label: "Selected Conductor Ampacity", value: wire ? String(wire[1]) : "—", unit: "A", highlight: true },
      ];
    },
  },
  {
    id: "motor-circuit",
    label: "Motor Circuit — NEC 430",
    discipline: "Electrical",
    standard: "NEC 2023 §430.22 / §430.52 / §430.32",
    description: "Full motor branch circuit sizing from a single HP and voltage entry. Looks up FLA from NEC Table 430.250, then calculates minimum conductor ampacity (125%), maximum inverse-time circuit breaker (250%), and overload relay setting (115%). All three outputs are required for a code-compliant motor circuit package.",
    why: "NEC Article 430 requires three separate protection layers for every motor circuit — conductor, short-circuit/ground-fault, and overload. Specifying only the breaker is a common error that fails inspection. This calc produces all three for the calculation package.",
    fields: [
      { id: "hp", label: "Motor HP", unit: "hp", defaultVal: 10, min: 0.5, max: 500, step: 0.5 },
      { id: "voltage", label: "Voltage", unit: "V", defaultVal: 460, min: 100, max: 600, step: 1 },
    ],
    compute: ({ hp, voltage }) => {
      const flaTable: Record<number, Record<number, number>> = {
        0.5: { 460: 1.1, 230: 2.2 }, 1: { 460: 2.1, 230: 4.2 }, 1.5: { 460: 3.0, 230: 6.0 },
        2: { 460: 3.4, 230: 6.8 }, 3: { 460: 4.8, 230: 9.6 }, 5: { 460: 7.6, 230: 15.2 },
        7.5: { 460: 11.0, 230: 22.0 }, 10: { 460: 14.0, 230: 28.0 }, 15: { 460: 21.0, 230: 42.0 },
        20: { 460: 27.0, 230: 54.0 }, 25: { 460: 34.0, 230: 68.0 }, 30: { 460: 40.0, 230: 80.0 },
        40: { 460: 52.0, 230: 104.0 }, 50: { 460: 65.0, 230: 130.0 },
      };
      const volt = voltage >= 400 ? 460 : 230;
      const fla = flaTable[hp]?.[volt] ?? hp * (volt === 460 ? 0.14 : 0.28);
      const conductor = fla * 1.25;
      const breakerMax = fla * 2.50;
      const olSetting = fla * 1.15;
      return [
        { label: "NEC Table 430.250 FLA", value: fla.toFixed(1), unit: "A" },
        { label: "Min Conductor Ampacity (125%)", value: conductor.toFixed(1), unit: "A", highlight: true },
        { label: "Max Breaker (250% ITCB)", value: breakerMax.toFixed(0), unit: "A", highlight: true },
        { label: "OL Relay Setting (115%)", value: olSetting.toFixed(1), unit: "A" },
      ];
    },
  },
  {
    id: "arc-flash",
    label: "Arc Flash — Incident Energy",
    discipline: "Electrical",
    standard: "NFPA 70E-2021 / IEEE 1584-2018",
    description: "Estimates arc flash incident energy and the required PPE category at a working distance. Uses the IEEE 1584-2018 empirical model. Enter bolted fault current (from a short circuit study), protective device clearing time, bus gap, working distance, and system voltage.",
    why: "NFPA 70E and OSHA 1910.132 require arc flash hazard analysis before energized work. For nuclear D&D, radiologically contaminated electrical work requires both radiological and arc flash PPE — this calculation determines the minimum arc rating for the electrical component.",
    fields: [
      { id: "ibf", label: "Bolted Fault Current", unit: "kA", defaultVal: 20, min: 0.5, max: 85, step: 0.1 },
      { id: "t_ms", label: "Arcing Time", unit: "ms", defaultVal: 83, min: 1, max: 2000, step: 1 },
      { id: "g_mm", label: "Bus Gap", unit: "mm", defaultVal: 32, min: 6.35, max: 153, step: 0.5 },
      { id: "d_mm", label: "Working Distance", unit: "mm", defaultVal: 455, min: 100, max: 3000, step: 5 },
      { id: "voltage", label: "System Voltage", unit: "V", defaultVal: 480, min: 208, max: 15000, step: 1 },
    ],
    compute: ({ ibf, t_ms, g_mm, d_mm, voltage }) => {
      const logIarcing = 0.6457 * Math.log10(ibf) - 0.0166 * g_mm / 10 + 0.0185;
      const Iarcing = Math.pow(10, logIarcing);
      const k = voltage < 1000 ? 0.753 : 0.654;
      const logE = k + 1.081 * Math.log10(Iarcing) + 0.0011 * g_mm - 0.113 * Math.log10(d_mm) + Math.log10(t_ms);
      const E = Math.pow(10, logE) * 0.001;
      const ppeMap = E <= 1.2 ? "0 (no PPE required)" : E <= 4 ? "1 (min 4 cal/cm²)" : E <= 8 ? "2 (min 8 cal/cm²)" : E <= 25 ? "3 (min 25 cal/cm²)" : E <= 40 ? "4 (min 40 cal/cm²)" : "Danger — PPE limit exceeded";
      const afb = 2.65 * Math.pow(Iarcing * 1000 * t_ms / 1000, 0.5);
      return [
        { label: "Arcing Current", value: Iarcing.toFixed(2), unit: "kA" },
        { label: "Incident Energy", value: E.toFixed(2), unit: "cal/cm²", highlight: true },
        { label: "PPE Category", value: ppeMap, unit: "", highlight: true },
        { label: "Arc Flash Boundary (est.)", value: (afb / 25.4).toFixed(0), unit: "inches" },
      ];
    },
  },
  {
    id: "pue",
    label: "PUE — Data Center Efficiency",
    discipline: "Data Center",
    standard: "The Green Grid / ASHRAE TC9.9",
    description: "Calculates Power Usage Effectiveness (PUE = Total Facility Power ÷ IT Equipment Power) and quantifies the overhead energy cost in dollars per year. A PUE of 1.0 is theoretically perfect — any value above that represents cooling, lighting, and power distribution overhead.",
    why: "Data center operators, cloud infrastructure managers, and DOE facilities use PUE to benchmark and justify cooling upgrades. Lower PUE = direct OpEx savings. This calculation produces documentation suitable for an energy audit or capital project justification.",
    fields: [
      { id: "total_kw", label: "Total Facility Power", unit: "kW", defaultVal: 2500, min: 1, max: 500000, step: 10 },
      { id: "it_kw",    label: "IT Equipment Power",    unit: "kW", defaultVal: 1800, min: 1, max: 400000, step: 10 },
      { id: "rate",     label: "Energy Rate", unit: "$/kWh", defaultVal: 0.085, min: 0.01, max: 0.50, step: 0.001 },
    ],
    compute: ({ total_kw, it_kw, rate }) => {
      const pue = total_kw / it_kw;
      const overhead = total_kw - it_kw;
      const annual_kwh = overhead * 8760;
      const annual_cost = annual_kwh * rate;
      const tier = pue < 1.2 ? "Excellent (Tier IV)" : pue < 1.5 ? "Good (Tier III)" : pue < 2.0 ? "Average (Tier II)" : "Poor (Tier I)";
      return [
        { label: "PUE", value: pue.toFixed(3), unit: "", highlight: true },
        { label: "Overhead Power", value: overhead.toFixed(0), unit: "kW" },
        { label: "Annual Overhead Energy", value: (annual_kwh / 1000).toFixed(1), unit: "MWh" },
        { label: "Annual Overhead Cost", value: `$${annual_cost.toLocaleString(undefined, { maximumFractionDigits: 0 })}`, unit: "/yr", highlight: true },
        { label: "Efficiency Rating", value: tier, unit: "" },
      ];
    },
  },
  {
    id: "pump",
    label: "Pump BHP & Motor HP",
    discipline: "Mechanical / O&G",
    standard: "Hydraulic Institute Standards / API 610",
    description: "Calculates pump brake horsepower (BHP) from flow rate, total dynamic head (TDH), fluid specific gravity, and pump efficiency. Then selects the next standard NEMA motor HP using the 115% service factor rule — the minimum motor size that can safely drive the pump.",
    why: "Selecting the wrong motor HP is one of the most common pump system errors. Too small and the motor burns out; too large wastes energy and increases capital cost. This calculation produces the basis for motor spec sheets, VFD sizing, and procurement.",
    fields: [
      { id: "q_gpm",  label: "Flow Rate", unit: "GPM", defaultVal: 500, min: 1, max: 100000, step: 1 },
      { id: "h_ft",   label: "Total Dynamic Head", unit: "ft", defaultVal: 120, min: 1, max: 10000, step: 1 },
      { id: "sg",     label: "Specific Gravity", unit: "", defaultVal: 1.0, min: 0.1, max: 3.0, step: 0.01 },
      { id: "eta",    label: "Pump Efficiency", unit: "%", defaultVal: 75, min: 10, max: 95, step: 1 },
    ],
    compute: ({ q_gpm, h_ft, sg, eta }) => {
      const bhp = q_gpm * h_ft * sg / (3960 * eta / 100);
      const motorHPs = [0.5,0.75,1,1.5,2,3,5,7.5,10,15,20,25,30,40,50,60,75,100,125,150,200,250,300,350,400,450,500];
      const motorHP = motorHPs.find(m => m >= bhp * 1.15) ?? Math.ceil(bhp * 1.15);
      return [
        { label: "Pump BHP", value: bhp.toFixed(2), unit: "hp", highlight: true },
        { label: "Motor HP (115% × BHP)", value: String(motorHP), unit: "hp (NEMA standard)", highlight: true },
        { label: "Shaft kW", value: (bhp * 0.7457).toFixed(2), unit: "kW" },
        { label: "HHP (hydraulic)", value: (q_gpm * h_ft * sg / 3960).toFixed(2), unit: "hp" },
      ];
    },
  },
  {
    id: "pipeline",
    label: "Pipeline Pressure Drop (Darcy-Weisbach)",
    discipline: "Oil & Gas / Process",
    standard: "Darcy-Weisbach / Churchill (1977)",
    description: "Computes frictional pressure drop through a straight pipe run using the Darcy-Weisbach equation with the Churchill (1977) friction factor correlation — valid for both laminar and turbulent flow at any Reynolds number. Enter flow rate, pipe geometry, fluid properties, and pipe roughness.",
    why: "Pressure drop drives pump sizing, pipe schedule selection, and system operability. On process and D&D sites, radioactive liquid transfer systems must be sized to ensure flow under worst-case conditions — this calculation provides the documented engineering basis.",
    fields: [
      { id: "q_gpm",  label: "Flow Rate", unit: "GPM", defaultVal: 200, min: 0.1, max: 500000, step: 1 },
      { id: "d_in",   label: "Pipe ID", unit: "in", defaultVal: 4.026, min: 0.1, max: 120, step: 0.001 },
      { id: "l_ft",   label: "Pipe Length", unit: "ft", defaultVal: 500, min: 1, max: 100000, step: 1 },
      { id: "sg",     label: "Specific Gravity", unit: "", defaultVal: 1.0, min: 0.1, max: 3.0, step: 0.01 },
      { id: "visc_cP",label: "Kinematic Viscosity", unit: "cP", defaultVal: 1.0, min: 0.01, max: 10000, step: 0.01 },
      { id: "rough_in",label: "Pipe Roughness", unit: "in", defaultVal: 0.0018, min: 0.00001, max: 0.1, step: 0.00001 },
    ],
    compute: ({ q_gpm, d_in, l_ft, sg, visc_cP, rough_in }) => {
      const d_ft = d_in / 12;
      const A = Math.PI / 4 * d_ft * d_ft;
      const q_ft3s = q_gpm / 448.83;
      const v_fps = q_ft3s / A;
      const rho = sg * 62.4;
      const mu = visc_cP / 1488;
      const Re = rho * v_fps * d_ft / mu;
      const eps_rel = rough_in / d_in;
      let f = 0.02;
      for (let i = 0; i < 100; i++) {
        const f_new = 1 / Math.pow(-2 * Math.log10(eps_rel / 3.7 + 2.51 / (Re * Math.sqrt(f))), 2);
        if (Math.abs(f_new - f) < 1e-8) { f = f_new; break; }
        f = f_new;
      }
      const dp_ft = f * l_ft / d_ft * v_fps * v_fps / (2 * 32.174);
      const dp_psi = dp_ft * rho / 144;
      return [
        { label: "Flow Velocity", value: v_fps.toFixed(2), unit: "ft/s" },
        { label: "Reynolds Number", value: Re.toFixed(0), unit: Re < 2300 ? "(laminar)" : "(turbulent)" },
        { label: "Darcy Friction Factor", value: f.toFixed(5), unit: "" },
        { label: "Pressure Drop", value: dp_psi.toFixed(2), unit: "psi", highlight: true },
        { label: "Head Loss", value: dp_ft.toFixed(2), unit: "ft H₂O" },
      ];
    },
  },
  {
    id: "transformer",
    label: "Transformer Sizing — NEC 450",
    discipline: "Electrical",
    standard: "NEC 2023 §450.3(B) / ANSI C57.12",
    description: "Sizes a dry-type distribution transformer from connected kVA load, demand factor, and power factor. Selects the next standard kVA from the ANSI C57.12 rating table (3–3000 kVA) and calculates the full-load secondary current and maximum secondary overcurrent protection.",
    why: "Transformer sizing affects both capital cost and long-term reliability. An undersized transformer runs hot and fails prematurely; an oversized one wastes capital. The secondary OCP calculation is required by NEC §450.3(B) to be documented in the calculation package.",
    fields: [
      { id: "load_kva",   label: "Connected Load",     unit: "kVA", defaultVal: 75, min: 1, max: 10000, step: 1 },
      { id: "demand_f",   label: "Demand Factor", unit: "", defaultVal: 0.85, min: 0.1, max: 1.0, step: 0.01 },
      { id: "pf",         label: "Power Factor", unit: "", defaultVal: 0.9, min: 0.1, max: 1.0, step: 0.01 },
      { id: "v_secondary",label: "Secondary Voltage", unit: "V", defaultVal: 480, min: 100, max: 15000, step: 1 },
    ],
    compute: ({ load_kva, demand_f, pf: _pf, v_secondary }) => {
      const required = load_kva * demand_f;
      const std = [3,5,7.5,10,15,25,37.5,50,75,100,150,200,250,333,500,750,1000,1500,2000,2500,3000].find(s => s >= required) ?? 3000;
      const i_full = std * 1000 / (v_secondary * Math.sqrt(3));
      const ocp_sec_amp = std * 1000 / (v_secondary * Math.sqrt(3)) * 1.25;
      return [
        { label: "Required kVA (after demand)", value: required.toFixed(1), unit: "kVA" },
        { label: "Selected Standard kVA", value: String(std), unit: "kVA", highlight: true },
        { label: "Secondary FLA", value: i_full.toFixed(1), unit: "A" },
        { label: "Max Secondary OCP (125%)", value: ocp_sec_amp.toFixed(0), unit: "A", highlight: true },
      ];
    },
  },
  {
    id: "ups-runtime",
    label: "UPS Battery Runtime",
    discipline: "Data Center",
    standard: "IEEE 1184 / Manufacturer standards",
    description: "Calculates UPS battery runtime from load, battery capacity (Ah), string voltage, UPS efficiency, and depth of discharge (DoD). Accounts for inverter losses and usable capacity at the selected DoD — the two most common sources of runtime over-estimation.",
    why: "A UPS that appears oversized on paper may provide only a fraction of expected runtime when DoD limits and efficiency losses are factored in. For nuclear facilities and data centers, the runtime analysis must appear in the design calculation package to satisfy IEEE 1184 and AHJ requirements.",
    fields: [
      { id: "load_kw", label: "UPS Load", unit: "kW", defaultVal: 80, min: 0.1, max: 10000, step: 0.1 },
      { id: "ah",      label: "Battery Ah Capacity", unit: "Ah", defaultVal: 100, min: 1, max: 10000, step: 1 },
      { id: "v",       label: "Battery String Voltage", unit: "VDC", defaultVal: 240, min: 12, max: 600, step: 12 },
      { id: "eff",     label: "UPS Efficiency", unit: "%", defaultVal: 92, min: 50, max: 99, step: 0.5 },
      { id: "dod",     label: "Depth of Discharge", unit: "%", defaultVal: 80, min: 10, max: 100, step: 5 },
    ],
    compute: ({ load_kw, ah, v, eff, dod }) => {
      const inputKW = load_kw / (eff / 100);
      const usableAh = ah * dod / 100;
      const runtime_hr = (usableAh * v) / (inputKW * 1000);
      const runtime_min = runtime_hr * 60;
      return [
        { label: "UPS Input Power", value: inputKW.toFixed(2), unit: "kW" },
        { label: "Usable Battery Capacity", value: usableAh.toFixed(0), unit: "Ah" },
        { label: "Runtime", value: runtime_min.toFixed(1), unit: "minutes", highlight: true },
        { label: "Battery Energy", value: (usableAh * v / 1000).toFixed(2), unit: "kWh" },
      ];
    },
  },
  {
    id: "conduit-fill",
    label: "Conduit Fill (NEC Ch. 9)",
    discipline: "Electrical",
    standard: "NEC 2023 Chapter 9, Table 1 / Annex C",
    description: "Calculates the percentage of conduit internal area occupied by conductors and checks against NEC Chapter 9 Table 1 fill limits: 53% for one conductor, 31% for two, 40% for three or more. Enter the number of conductors, their outside diameter, and the conduit internal diameter.",
    why: "Conduit overfill prevents proper heat dissipation and makes pulling cables impossible without damaging insulation. This is one of the most frequently cited electrical inspection failures. The calculation creates the required documentation for design review and field inspection.",
    fields: [
      { id: "n_wires", label: "Number of Conductors", unit: "", defaultVal: 4, min: 1, max: 40, step: 1 },
      { id: "wire_od", label: "Conductor OD (THHN)", unit: "in", defaultVal: 0.306, min: 0.05, max: 2.5, step: 0.001 },
      { id: "conduit_id", label: "Conduit Internal Diameter", unit: "in", defaultVal: 1.610, min: 0.1, max: 12, step: 0.001 },
    ],
    compute: ({ n_wires, wire_od, conduit_id }) => {
      const wireArea = n_wires * Math.PI / 4 * wire_od * wire_od;
      const conduitArea = Math.PI / 4 * conduit_id * conduit_id;
      const fill = wireArea / conduitArea * 100;
      const limit = n_wires === 1 ? 53 : n_wires === 2 ? 31 : 40;
      return [
        { label: "Total Wire Area", value: wireArea.toFixed(4), unit: "in²" },
        { label: "Conduit Area", value: conduitArea.toFixed(4), unit: "in²" },
        { label: "Fill Percentage", value: fill.toFixed(1), unit: "%", highlight: true },
        { label: "NEC Limit", value: String(limit), unit: "%" },
        { label: "Code Check", value: fill <= limit ? "PASS" : "FAIL — upsize conduit", unit: "", highlight: true },
      ];
    },
  },

  // ── ELECTRICAL (additional) ────────────────────────────────────────────────
  {
    id: "short-circuit",
    label: "Short Circuit Current (MVA Method)",
    discipline: "Electrical",
    standard: "IEEE 141 / ANSI C37.13",
    description: "Calculates the available bolted three-phase fault current at a bus using the MVA method. Enter the utility short-circuit MVA at the point of interconnection, transformer kVA, and transformer percent impedance. The result is the symmetrical RMS fault current in kA — required input for breaker interrupting rating and arc flash analysis.",
    why: "Every switchboard, motor control center, and panel must have an interrupting rating equal to or greater than the available fault current. Undersized breakers can fail explosively. This calculation is the starting point for all protective device coordination studies.",
    fields: [
      { id: "utility_mva", label: "Utility Available Fault MVA", unit: "MVA", defaultVal: 500, min: 1, max: 50000, step: 1 },
      { id: "xfmr_kva",   label: "Transformer kVA", unit: "kVA", defaultVal: 1000, min: 1, max: 100000, step: 1 },
      { id: "z_pct",      label: "Transformer %Z", unit: "%", defaultVal: 5.75, min: 0.5, max: 10, step: 0.01 },
      { id: "v_sec",      label: "Secondary Voltage", unit: "V", defaultVal: 480, min: 100, max: 35000, step: 1 },
    ],
    compute: ({ utility_mva, xfmr_kva, z_pct, v_sec }) => {
      const xfmr_mva = xfmr_kva / 1000;
      const z_pu = z_pct / 100;
      const mva_xfmr = xfmr_mva / z_pu;
      const mva_total = 1 / (1 / utility_mva + 1 / mva_xfmr);
      const isc_ka = mva_total * 1000 / (Math.sqrt(3) * v_sec);
      const asym = isc_ka * 1.6;
      return [
        { label: "Transformer Fault MVA", value: mva_xfmr.toFixed(1), unit: "MVA" },
        { label: "Available Fault MVA at Bus", value: mva_total.toFixed(1), unit: "MVA" },
        { label: "Symmetrical Fault Current (Iscc)", value: isc_ka.toFixed(2), unit: "kA rms", highlight: true },
        { label: "Asymmetrical Peak (×1.6)", value: asym.toFixed(2), unit: "kA peak" },
        { label: "Min. Breaker Interrupting Rating", value: `≥ ${Math.ceil(isc_ka * 10) / 10}`, unit: "kA", highlight: true },
      ];
    },
  },
  {
    id: "generator-sizing",
    label: "Generator Sizing — Emergency Power",
    discipline: "Electrical",
    standard: "NEC 2023 §700 / NFPA 110 / IEEE 446",
    description: "Sizes a standby or emergency generator from the connected load. Enter total motor kW (with their inrush factor), non-motor loads, and power factor. The calculation determines minimum genset kVA required to start the largest motor while serving other loads — the most common genset sizing oversight.",
    why: "Emergency generators must start the largest motor cold while serving the running load base. Generators sized only on running kW routinely fail to start — this calculation documents the motor-starting kVA requirement per NFPA 110 and NEC Article 700.",
    fields: [
      { id: "motor_kw",   label: "Largest Motor (running kW)", unit: "kW", defaultVal: 15, min: 0, max: 10000, step: 0.5 },
      { id: "inrush_x",  label: "Motor Inrush Multiplier", unit: "×", defaultVal: 6, min: 1, max: 10, step: 0.5 },
      { id: "other_kw",  label: "Other Running Loads", unit: "kW", defaultVal: 40, min: 0, max: 100000, step: 1 },
      { id: "pf",        label: "Power Factor", unit: "", defaultVal: 0.8, min: 0.6, max: 1.0, step: 0.01 },
      { id: "derating",  label: "Site Derating Factor", unit: "%", defaultVal: 80, min: 50, max: 100, step: 1 },
    ],
    compute: ({ motor_kw, inrush_x, other_kw, pf, derating }) => {
      const motorInrushKVA = motor_kw * inrush_x / pf;
      const runningKVA = (motor_kw + other_kw) / pf;
      const startKVA = motorInrushKVA + other_kw / pf;
      const requiredKVA = Math.max(runningKVA, startKVA) / (derating / 100);
      const stdSizes = [15,20,25,30,35,40,45,50,60,75,100,125,150,175,200,250,300,350,400,500,600,750,1000,1250,1500,2000];
      const selectedKVA = stdSizes.find(s => s >= requiredKVA) ?? Math.ceil(requiredKVA / 50) * 50;
      return [
        { label: "Motor Starting kVA (inrush)", value: motorInrushKVA.toFixed(1), unit: "kVA" },
        { label: "Running Load kVA", value: runningKVA.toFixed(1), unit: "kVA" },
        { label: "Motor-Start Peak kVA", value: startKVA.toFixed(1), unit: "kVA" },
        { label: "Required Genset kVA (with derating)", value: requiredKVA.toFixed(1), unit: "kVA" },
        { label: "Recommended Standard Size", value: String(selectedKVA), unit: "kVA", highlight: true },
      ];
    },
  },
  {
    id: "pf-correction",
    label: "Power Factor Correction — Capacitor Sizing",
    discipline: "Electrical",
    standard: "IEEE 18 / NEMA CP1",
    description: "Calculates the capacitor bank size (kVAR) needed to correct a lagging power factor from an existing measured PF to a target PF. Poor power factor causes utility demand penalties, increased cable losses, and transformer loading. Enter kW load, existing PF, and target PF.",
    why: "Utilities in most jurisdictions penalize power factors below 0.85–0.95. For industrial and D&D sites with large motor loads, a capacitor correction calculation is required to document the kVAR installed and verify compliance with utility interconnection requirements.",
    fields: [
      { id: "kw",      label: "Active Load", unit: "kW", defaultVal: 500, min: 1, max: 100000, step: 1 },
      { id: "pf_existing", label: "Existing Power Factor", unit: "", defaultVal: 0.72, min: 0.1, max: 0.99, step: 0.01 },
      { id: "pf_target",  label: "Target Power Factor", unit: "", defaultVal: 0.95, min: 0.5, max: 1.0, step: 0.01 },
    ],
    compute: ({ kw, pf_existing, pf_target }) => {
      const tan1 = Math.tan(Math.acos(pf_existing));
      const tan2 = Math.tan(Math.acos(pf_target));
      const kvar = kw * (tan1 - tan2);
      const kva_before = kw / pf_existing;
      const kva_after  = kw / pf_target;
      return [
        { label: "Required Capacitor Bank", value: kvar.toFixed(1), unit: "kVAR", highlight: true },
        { label: "kVA Before Correction", value: kva_before.toFixed(1), unit: "kVA" },
        { label: "kVA After Correction", value: kva_after.toFixed(1), unit: "kVA" },
        { label: "kVA Reduction", value: (kva_before - kva_after).toFixed(1), unit: "kVA saved" },
      ];
    },
  },
  {
    id: "grounding-electrode",
    label: "Grounding Electrode Conductor (NEC 250.66)",
    discipline: "Electrical",
    standard: "NEC 2023 §250.66, Table 250.66",
    description: "Determines the minimum grounding electrode conductor (GEC) size from the service entrance conductor size. Uses NEC Table 250.66 — the GEC is not sized by load but by the largest ungrounded service conductor. This is one of the most frequently mis-specified items in grounding design.",
    why: "An undersized GEC provides inadequate ground fault return path and reduces the effectiveness of surge protection. For nuclear and industrial facilities, a documented GEC calculation is part of the grounding and bonding design package required by NEC and often DOE/NRC.",
    fields: [
      { id: "service_awg_kcmil", label: "Service Entrance Conductor (kcmil)", unit: "kcmil", defaultVal: 350, min: 4, max: 2000, step: 1 },
    ],
    compute: ({ service_awg_kcmil }) => {
      const table: [number, string][] = [
        [2, "#8 AWG"], [1/0, "#6 AWG"], [3/0, "#4 AWG"], [350, "#2 AWG"],
        [600, "#1/0 AWG"], [1100, "#3/0 AWG"], [1200, "#3/0 AWG"], [2000, "#4/0 AWG"],
      ];
      const kc = service_awg_kcmil;
      let gec = "#4/0 AWG (≥1200 kcmil)";
      if (kc <= 2)   gec = "#8 AWG";
      else if (kc <= 3.31) gec = "#8 AWG";
      else if (kc <= 26.24) gec = "#8 AWG";
      else if (kc <= 85)  gec = "#6 AWG";
      else if (kc <= 250) gec = "#4 AWG";
      else if (kc <= 500) gec = "#2 AWG";
      else if (kc <= 900) gec = "#1/0 AWG";
      else if (kc <= 1750) gec = "#3/0 AWG";
      else gec = "#4/0 AWG";
      return [
        { label: "Service Conductor", value: kc.toFixed(0), unit: "kcmil" },
        { label: "Min. GEC Size (NEC Table 250.66)", value: gec, unit: "", highlight: true },
        { label: "Note", value: "Copper, per Table 250.66. Al GEC = 1 size larger.", unit: "" },
      ];
    },
  },

  // ── NUCLEAR / RADIOLOGICAL ─────────────────────────────────────────────────
  {
    id: "dose-rate-distance",
    label: "Dose Rate vs Distance (Inverse Square Law)",
    discipline: "Nuclear / Radiological",
    standard: "10 CFR 20 / ICRP 60 / NUREG-1575",
    description: "Projects radiation dose rate at a new distance from a point source using the inverse square law (D₂ = D₁ × (r₁/r₂)²). Enter the known dose rate and measurement distance, then the new distance of interest. Also calculates the shielding required to meet a dose rate limit.",
    why: "Radiological workers on nuclear D&D sites must understand dose rate vs distance for ALARA planning and exclusion zone establishment. This calculation documents the technical basis for stay times, access controls, and barrier placement per 10 CFR 20 and site ALARA program requirements.",
    fields: [
      { id: "d1_mrem_h", label: "Known Dose Rate", unit: "mrem/hr", defaultVal: 200, min: 0.001, max: 1e7, step: 0.001 },
      { id: "r1_ft",     label: "Measurement Distance", unit: "ft", defaultVal: 1, min: 0.01, max: 1000, step: 0.01 },
      { id: "r2_ft",     label: "New Distance", unit: "ft", defaultVal: 6, min: 0.01, max: 1000, step: 0.01 },
      { id: "limit_mrem",label: "Dose Rate Limit", unit: "mrem/hr", defaultVal: 5, min: 0.001, max: 10000, step: 0.001 },
    ],
    compute: ({ d1_mrem_h, r1_ft, r2_ft, limit_mrem }) => {
      const d2 = d1_mrem_h * (r1_ft / r2_ft) ** 2;
      const r_limit = r1_ft * Math.sqrt(d1_mrem_h / limit_mrem);
      const stay_hr = 500 / d2;
      return [
        { label: "Dose Rate at New Distance", value: d2.toFixed(3), unit: "mrem/hr", highlight: true },
        { label: `Distance to reach ≤${limit_mrem} mrem/hr`, value: r_limit.toFixed(2), unit: "ft", highlight: true },
        { label: "Stay Time at New Distance (500 mrem budget)", value: stay_hr > 100 ? ">100" : stay_hr.toFixed(2), unit: "hr" },
        { label: "Annual 50-mrem Occupancy Limit", value: (50 / (d2 * 2000)).toFixed(3), unit: "hr/yr occupied" },
      ];
    },
  },
  {
    id: "shielding-hvl",
    label: "Shielding Thickness (HVL / TVL Method)",
    discipline: "Nuclear / Radiological",
    standard: "NCRP 151 / ANS 6.4.2 / 10 CFR 50 App. B",
    description: "Calculates the material thickness needed to attenuate a radiation source to a target dose rate using the Half-Value Layer (HVL) and Tenth-Value Layer (TVL) method. Covers concrete, lead, steel, and HDPE. Enter source intensity, target dose rate, and material.",
    why: "Shielding calculations are required for design of hot cells, temporary shielding for D&D work, cask storage pads, and posted radiation area barriers. This calculation documents the technical basis for shielding per NCRP 151 and NRC DG-8002.",
    fields: [
      { id: "source_mrem", label: "Source Dose Rate (unshielded, at 1 ft)", unit: "mrem/hr", defaultVal: 10000, min: 1, max: 1e9, step: 1 },
      { id: "target_mrem", label: "Target Dose Rate", unit: "mrem/hr", defaultVal: 2, min: 0.001, max: 10000, step: 0.001 },
      { id: "hvl_in",     label: "HVL of Material (Cs-137 in concrete ≈ 2.4 in)", unit: "in", defaultVal: 2.4, min: 0.01, max: 30, step: 0.01 },
    ],
    compute: ({ source_mrem, target_mrem, hvl_in }) => {
      const tvl_in = hvl_in * Math.log10(2) / Math.log10(2) * (1 / Math.log10(2)) * Math.log10(10) * hvl_in / hvl_in * hvl_in;
      const tvl = hvl_in / Math.log10(2) * Math.log10(10);
      const n_hvl = Math.log2(source_mrem / target_mrem);
      const thickness_in = n_hvl * hvl_in;
      const thickness_ft = thickness_in / 12;
      const actual = source_mrem / Math.pow(2, thickness_in / hvl_in);
      return [
        { label: "Attenuation Required", value: (source_mrem / target_mrem).toFixed(1), unit: "× reduction" },
        { label: "Number of HVLs Needed", value: n_hvl.toFixed(2), unit: "HVLs" },
        { label: "Shielding Thickness", value: thickness_in.toFixed(2), unit: "inches", highlight: true },
        { label: "Shielding Thickness", value: thickness_ft.toFixed(3), unit: "ft" },
        { label: "TVL Equivalent", value: tvl.toFixed(2), unit: "in/TVL" },
        { label: "Dose Rate Through Shield", value: actual.toFixed(3), unit: "mrem/hr (check)", highlight: true },
      ];
    },
  },
  {
    id: "smear-test",
    label: "Smear / Wipe Test — CPM to Activity",
    discipline: "Nuclear / Radiological",
    standard: "NUREG-1575 MARSSIM / 10 CFR 20.1201",
    description: "Converts a smear test count rate (CPM) from a proportional counter or GM tube to removable surface activity (dpm/100cm²). Accounts for detector efficiency, smear collection efficiency, and smear area. Used to determine whether surfaces exceed MARSSIM or NRC release criteria.",
    why: "Smear tests are the primary free-release and area classification tool on nuclear D&D sites. This calculation converts raw CPM readings to regulatory units (dpm/100cm²) required by 10 CFR 20 Appendix B and NUREG-1575 for site release decisions.",
    fields: [
      { id: "cpm",      label: "Gross CPM Reading", unit: "CPM", defaultVal: 2500, min: 0, max: 10000000, step: 1 },
      { id: "bkg_cpm",  label: "Background CPM", unit: "CPM", defaultVal: 150, min: 0, max: 100000, step: 1 },
      { id: "eff_pct",  label: "Detector Efficiency", unit: "%", defaultVal: 15, min: 0.1, max: 100, step: 0.1 },
      { id: "col_pct",  label: "Smear Collection Efficiency", unit: "%", defaultVal: 10, min: 1, max: 100, step: 1 },
      { id: "area_cm2", label: "Smear Area", unit: "cm²", defaultVal: 100, min: 1, max: 1000, step: 1 },
    ],
    compute: ({ cpm, bkg_cpm, eff_pct, col_pct, area_cm2 }) => {
      const net_cpm = Math.max(0, cpm - bkg_cpm);
      const dpm_per_cm2 = net_cpm / (eff_pct / 100) / (col_pct / 100) / area_cm2;
      const dpm_100cm2 = dpm_per_cm2 * 100;
      const bq_100cm2 = dpm_100cm2 / 60;
      const limit_total = 5000;
      const limit_alpha = 100;
      return [
        { label: "Net CPM (gross − background)", value: net_cpm.toFixed(0), unit: "CPM" },
        { label: "Removable Activity", value: dpm_per_cm2.toFixed(1), unit: "dpm/cm²" },
        { label: "Removable Activity (normalized)", value: dpm_100cm2.toFixed(0), unit: "dpm/100cm²", highlight: true },
        { label: "In Bq/100cm²", value: bq_100cm2.toFixed(1), unit: "Bq/100cm²" },
        { label: "NRC Total Release Limit", value: String(limit_total), unit: "dpm/100cm² (beta/gamma)" },
        { label: "Limit Check (beta/γ)", value: dpm_100cm2 <= limit_total ? "PASS — below limit" : "EXCEEDS limit", unit: "", highlight: true },
      ];
    },
  },
  {
    id: "dcgl-soil",
    label: "DCGL-W Soil Screening (Simplified)",
    discipline: "Nuclear / Radiological",
    standard: "NUREG-1575 MARSSIM / EPA PRG / DOE O 458.1",
    description: "Simplified DCGL-W (Derived Concentration Guideline Level — Weighted) calculation for soil at a nuclear D&D site. Compares measured average soil activity against the scan MDC-derived DCGL to classify survey units as Class I, II, or III per MARSSIM. Enter the area-average activity and the DCGL-W for the site.",
    why: "MARSSIM requires every survey unit to demonstrate compliance with the DCGL-W as the final status survey pass/fail criterion. This calculation documents the survey unit classification and pass/fail determination for the Final Status Survey Report submitted to the NRC or DOE.",
    fields: [
      { id: "avg_bq_g",   label: "Survey Unit Average Activity", unit: "Bq/g", defaultVal: 0.28, min: 0, max: 100000, step: 0.001 },
      { id: "dcgl_w",     label: "Site DCGL-W", unit: "Bq/g", defaultVal: 0.56, min: 0.001, max: 100000, step: 0.001 },
      { id: "bkg_bq_g",   label: "Background Activity", unit: "Bq/g", defaultVal: 0.04, min: 0, max: 100, step: 0.001 },
    ],
    compute: ({ avg_bq_g, dcgl_w, bkg_bq_g }) => {
      const net = Math.max(0, avg_bq_g - bkg_bq_g);
      const ratio = net / dcgl_w;
      const classif = ratio < 0.1 ? "Class III (unrestricted release likely)" : ratio < 1.0 ? "Class II — elevated, final status survey needed" : "Class I — exceeds DCGL-W, remediation required";
      return [
        { label: "Net Average Activity (above background)", value: net.toFixed(4), unit: "Bq/g" },
        { label: "Activity/DCGL-W Ratio", value: ratio.toFixed(4), unit: "", highlight: true },
        { label: "MARSSIM Survey Unit Class", value: classif, unit: "", highlight: true },
        { label: "Gross Activity", value: avg_bq_g.toFixed(4), unit: "Bq/g" },
        { label: "% of DCGL-W", value: (ratio * 100).toFixed(1), unit: "%" },
      ];
    },
  },
  {
    id: "decon-factor",
    label: "Decontamination Factor (DF) — Required Reduction",
    discipline: "Nuclear / Radiological",
    standard: "NUREG/CR-7206 / DOE-HDBK-1132-99",
    description: "Calculates the Decontamination Factor (DF) and required activity reduction from an initial contamination level to a target release criterion. Also converts between dpm/100cm² and Bq/cm² and computes number of decontamination cycles needed at a given per-cycle DF.",
    why: "Decontamination planning on D&D sites requires documenting the DF needed to meet MARSSIM or NRC free-release limits. This calculation supports work package planning, cost estimating, and Final Status Survey readiness assessments.",
    fields: [
      { id: "initial_dpm", label: "Initial Contamination", unit: "dpm/100cm²", defaultVal: 50000, min: 1, max: 1e10, step: 1 },
      { id: "target_dpm",  label: "Target Release Limit", unit: "dpm/100cm²", defaultVal: 5000, min: 1, max: 1e8, step: 1 },
      { id: "cycle_df",    label: "Per-Cycle DF (e.g. 5 = 5× reduction)", unit: "×", defaultVal: 3, min: 1.01, max: 1000, step: 0.1 },
    ],
    compute: ({ initial_dpm, target_dpm, cycle_df }) => {
      const df_required = initial_dpm / target_dpm;
      const cycles = Math.ceil(Math.log(df_required) / Math.log(cycle_df));
      const after_cycles = initial_dpm / Math.pow(cycle_df, cycles);
      return [
        { label: "Required DF", value: df_required.toFixed(1), unit: "× reduction", highlight: true },
        { label: "Decon Cycles Required", value: String(cycles), unit: `cycles at DF=${cycle_df}×`, highlight: true },
        { label: "Residual After Cycles", value: after_cycles.toFixed(0), unit: "dpm/100cm²" },
        { label: "Meets Release Limit?", value: after_cycles <= target_dpm ? "YES — meets target" : "NO — increase cycles or DF", unit: "", highlight: true },
      ];
    },
  },

  // ── PIPING / MECHANICAL ────────────────────────────────────────────────────
  {
    id: "pipe-wall-thickness",
    label: "Pipe Wall Thickness (ASME B31.3)",
    discipline: "Piping / Mechanical",
    standard: "ASME B31.3-2022 §304.1.2",
    description: "Calculates the minimum required pipe wall thickness (t_min) for a process pipe under internal pressure per ASME B31.3 Section 304.1.2. Accounts for the mill tolerance (typically 12.5%) and corrosion/erosion allowance to produce the required schedule minimum.",
    why: "Piping pressure integrity calculations are mandatory for process systems containing hazardous or radioactive fluids. This calculation is the primary basis for pipe schedule selection, material specification, and pressure test documentation on process engineering packages.",
    fields: [
      { id: "p_psi",    label: "Design Pressure", unit: "psig", defaultVal: 150, min: 1, max: 20000, step: 1 },
      { id: "od_in",    label: "Nominal OD", unit: "in", defaultVal: 4.5, min: 0.1, max: 60, step: 0.001 },
      { id: "s_psi",    label: "Allowable Stress (S)", unit: "psi", defaultVal: 20000, min: 100, max: 80000, step: 100 },
      { id: "e",        label: "Joint Quality Factor (E)", unit: "", defaultVal: 1.0, min: 0.6, max: 1.0, step: 0.05 },
      { id: "y",        label: "Temperature Coeff. (Y, ≈0.4 for T<900°F)", unit: "", defaultVal: 0.4, min: 0.0, max: 0.7, step: 0.05 },
      { id: "ca_in",    label: "Corrosion Allowance", unit: "in", defaultVal: 0.0625, min: 0, max: 0.5, step: 0.0001 },
    ],
    compute: ({ p_psi, od_in, s_psi, e, y, ca_in }) => {
      const t_calc = (p_psi * od_in) / (2 * (s_psi * e + p_psi * y));
      const t_min_with_ca = t_calc + ca_in;
      const t_required = t_min_with_ca / (1 - 0.125);
      const schedules: [string, number][] = [
        ["Sch 10", 0.120], ["Sch 20", 0.150], ["Sch 40", 0.237], ["Sch 60", 0.281],
        ["Sch 80", 0.337], ["Sch 120", 0.437], ["Sch 160", 0.531], ["Sch XXH", 0.674],
      ];
      const selected = schedules.find(([, t]) => t >= t_required) ?? ["Custom", t_required];
      return [
        { label: "Calculated t (ASME B31.3 §304.1.2)", value: t_calc.toFixed(4), unit: "in" },
        { label: "t with Corrosion Allowance", value: t_min_with_ca.toFixed(4), unit: "in" },
        { label: "t Required (incl. 12.5% mill tol.)", value: t_required.toFixed(4), unit: "in", highlight: true },
        { label: "Minimum Schedule for 4\" NPS", value: selected[0] as string, unit: `(t = ${(selected[1] as number).toFixed(3)} in)`, highlight: true },
      ];
    },
  },
  {
    id: "relief-valve-api520",
    label: "Relief Valve Orifice Area (API 520 Gas)",
    discipline: "Piping / Mechanical",
    standard: "API 520 Part I (10th Ed.) Eq. 3",
    description: "Calculates the required relief valve orifice area for gas/vapor service using the API 520 Equation 3 (critical flow). Enter relieving flow, set pressure, back pressure, temperature, compressibility, molecular weight, and Cp/Cv ratio. Selects the next standard API letter-designation orifice.",
    why: "Relief valve sizing is a life-safety calculation on process systems — an undersized valve cannot relieve pressure fast enough to prevent vessel rupture. This calculation documents the minimum orifice area per API 520 for the design basis overpressure event.",
    fields: [
      { id: "q_lbh",    label: "Required Relief Flow", unit: "lb/hr", defaultVal: 10000, min: 1, max: 1e7, step: 1 },
      { id: "p1_psia",  label: "Set Pressure + Overpressure", unit: "psia", defaultVal: 165, min: 1, max: 10000, step: 1 },
      { id: "t_r",      label: "Relieving Temperature", unit: "°R", defaultVal: 560, min: 300, max: 2000, step: 1 },
      { id: "z",        label: "Compressibility Factor (Z)", unit: "", defaultVal: 1.0, min: 0.1, max: 1.5, step: 0.01 },
      { id: "mw",       label: "Molecular Weight", unit: "lb/lb-mol", defaultVal: 44, min: 1, max: 300, step: 0.1 },
      { id: "k",        label: "Cp/Cv (k)", unit: "", defaultVal: 1.3, min: 1.0, max: 1.7, step: 0.01 },
      { id: "kb",       label: "Back Pressure Correction (Kb ≈ 1 for spring-type)", unit: "", defaultVal: 1.0, min: 0.5, max: 1.0, step: 0.01 },
    ],
    compute: ({ q_lbh, p1_psia, t_r, z, mw, k, kb }) => {
      const c = 520 * Math.sqrt(k * Math.pow(2 / (k + 1), (k + 1) / (k - 1)));
      const kd = 0.975;
      const A_in2 = q_lbh / (c * kd * p1_psia * kb) * Math.sqrt(t_r * z / mw);
      const orifices: [string, number][] = [
        ["D", 0.110], ["E", 0.196], ["F", 0.307], ["G", 0.503], ["H", 0.785],
        ["J", 1.287], ["K", 1.838], ["L", 2.853], ["M", 3.600], ["N", 4.340],
        ["P", 6.380], ["Q", 11.05], ["R", 16.00], ["T", 26.00],
      ];
      const selected = orifices.find(([, a]) => a >= A_in2) ?? ["Custom", A_in2];
      return [
        { label: "API 520 Flow Coefficient C", value: c.toFixed(2), unit: "" },
        { label: "Required Orifice Area", value: A_in2.toFixed(4), unit: "in²", highlight: true },
        { label: "Selected API Orifice", value: selected[0] as string, unit: `(${(selected[1] as number).toFixed(3)} in²)`, highlight: true },
      ];
    },
  },
  {
    id: "lmtd",
    label: "Heat Exchanger — LMTD & Q",
    discipline: "Mechanical / Process",
    standard: "TEMA / ASME PCC-2 / Kern (Process Heat Transfer)",
    description: "Calculates Log Mean Temperature Difference (LMTD) and heat duty for a counterflow or parallel-flow heat exchanger. Enter inlet/outlet temperatures of hot and cold streams. Also calculates required heat transfer area from U and LMTD — the fundamental heat exchanger sizing equation Q = U·A·LMTD.",
    why: "LMTD is the driving force for all heat exchanger designs. This calculation supports specification of shell-and-tube, plate, and coil exchangers on process, HVAC, and D&D liquid treatment systems — and is required input for TEMA data sheets.",
    fields: [
      { id: "th_in",   label: "Hot Inlet Temp", unit: "°F", defaultVal: 250, min: -300, max: 2000, step: 1 },
      { id: "th_out",  label: "Hot Outlet Temp", unit: "°F", defaultVal: 150, min: -300, max: 2000, step: 1 },
      { id: "tc_in",   label: "Cold Inlet Temp", unit: "°F", defaultVal: 60, min: -300, max: 2000, step: 1 },
      { id: "tc_out",  label: "Cold Outlet Temp", unit: "°F", defaultVal: 120, min: -300, max: 2000, step: 1 },
      { id: "u",       label: "Overall Heat Transfer Coeff (U)", unit: "BTU/(hr·ft²·°F)", defaultVal: 100, min: 1, max: 10000, step: 1 },
      { id: "q_duty",  label: "Required Heat Duty", unit: "BTU/hr", defaultVal: 500000, min: 100, max: 1e10, step: 100 },
    ],
    compute: ({ th_in, th_out, tc_in, tc_out, u, q_duty }) => {
      const dt1 = th_in - tc_out;
      const dt2 = th_out - tc_in;
      const lmtd = Math.abs(dt1 - dt2) < 0.001 ? dt1 : (dt1 - dt2) / Math.log(Math.abs(dt1 / dt2));
      const area = q_duty / (u * Math.abs(lmtd));
      return [
        { label: "ΔT₁ (Hot in − Cold out)", value: dt1.toFixed(2), unit: "°F" },
        { label: "ΔT₂ (Hot out − Cold in)", value: dt2.toFixed(2), unit: "°F" },
        { label: "LMTD (counterflow)", value: Math.abs(lmtd).toFixed(2), unit: "°F", highlight: true },
        { label: "Required Heat Transfer Area", value: area.toFixed(1), unit: "ft²", highlight: true },
        { label: "Heat Duty", value: (q_duty / 1000).toFixed(1), unit: "MBtu/hr" },
      ];
    },
  },
  {
    id: "pipe-thermal-expansion",
    label: "Pipe Thermal Expansion",
    discipline: "Piping / Mechanical",
    standard: "ASME B31.3 §319 / CAESAR II methodology",
    description: "Calculates thermal growth of a pipe run from cold to operating temperature. Uses the linear thermal expansion equation ΔL = α × L × ΔT. Select material (carbon steel, stainless, copper, HDPE). Result is the free thermal expansion the expansion loop or flex connector must absorb.",
    why: "Uncontrolled thermal expansion in process piping causes pipe stress failures, support overloads, and nozzle damage. Expansion calculations per ASME B31.3 §319 are required before specifying expansion loops, bellows, or flexible couplings on any hot process line.",
    fields: [
      { id: "l_ft",   label: "Pipe Run Length", unit: "ft", defaultVal: 100, min: 1, max: 10000, step: 1 },
      { id: "t_install", label: "Installation (Cold) Temperature", unit: "°F", defaultVal: 70, min: -200, max: 1500, step: 1 },
      { id: "t_op",      label: "Operating Temperature", unit: "°F", defaultVal: 300, min: -200, max: 1500, step: 1 },
      { id: "alpha",     label: "Coeff of Thermal Expansion α (CS=6.5, SS=9.6, Cu=9.8, HDPE=80 ×10⁻⁶/°F)", unit: "×10⁻⁶/°F", defaultVal: 6.5, min: 0.1, max: 200, step: 0.1 },
    ],
    compute: ({ l_ft, t_install, t_op, alpha }) => {
      const delta_t = t_op - t_install;
      const delta_l_ft = (alpha * 1e-6) * l_ft * delta_t;
      const delta_l_in = delta_l_ft * 12;
      return [
        { label: "ΔT (Operating − Installation)", value: delta_t.toFixed(1), unit: "°F" },
        { label: "Thermal Growth", value: delta_l_in.toFixed(3), unit: "inches", highlight: true },
        { label: "Thermal Growth", value: delta_l_ft.toFixed(4), unit: "ft" },
        { label: "Loop Absorbs (one side, 2× for both legs)", value: (delta_l_in / 2).toFixed(3), unit: "in per leg" },
      ];
    },
  },
  {
    id: "pipe-support-span",
    label: "Pipe Support Maximum Span",
    discipline: "Piping / Mechanical",
    standard: "ASME B31.1 / MSS SP-69 / Grinnell Pipe Hanger Standards",
    description: "Calculates the maximum allowable pipe support spacing based on pipe weight, contents, insulation, and the allowable bending stress. Uses beam bending mechanics (uniform distributed load) limited to the ASME allowable stress for the pipe material.",
    why: "Pipe support spans that exceed maximums cause sag, stress, and potential pipe failure at joints. MSS SP-69 span tables are the code reference, but this calculation documents the engineering basis when non-standard pipe weights or fluids are involved.",
    fields: [
      { id: "od_in",   label: "Pipe OD", unit: "in", defaultVal: 4.5, min: 0.1, max: 60, step: 0.001 },
      { id: "t_in",    label: "Wall Thickness", unit: "in", defaultVal: 0.237, min: 0.01, max: 5, step: 0.001 },
      { id: "sg",      label: "Fluid Specific Gravity", unit: "", defaultVal: 1.0, min: 0, max: 20, step: 0.01 },
      { id: "rho_pipe",label: "Pipe Material Density", unit: "lb/in³", defaultVal: 0.2836, min: 0.01, max: 0.5, step: 0.0001 },
      { id: "s_allow", label: "Allowable Bending Stress", unit: "psi", defaultVal: 15000, min: 100, max: 50000, step: 100 },
    ],
    compute: ({ od_in, t_in, sg, rho_pipe, s_allow }) => {
      const id_in = od_in - 2 * t_in;
      const I = Math.PI / 64 * (Math.pow(od_in, 4) - Math.pow(id_in, 4));
      const c = od_in / 2;
      const Z = I / c;
      const w_pipe = Math.PI / 4 * (od_in ** 2 - id_in ** 2) * rho_pipe;
      const w_fluid = Math.PI / 4 * id_in ** 2 * sg * 0.0361;
      const w_total = (w_pipe + w_fluid) / 12;
      const L_ft = Math.sqrt(10 * s_allow * Z / w_total) / 12;
      return [
        { label: "Section Modulus (Z)", value: Z.toFixed(4), unit: "in³" },
        { label: "Pipe Weight", value: (w_pipe * 12).toFixed(3), unit: "lb/ft" },
        { label: "Fluid Weight", value: (w_fluid * 12).toFixed(3), unit: "lb/ft" },
        { label: "Total Distributed Load", value: ((w_pipe + w_fluid) * 12).toFixed(3), unit: "lb/ft" },
        { label: "Maximum Support Span", value: L_ft.toFixed(1), unit: "ft", highlight: true },
      ];
    },
  },

  // ── HVAC ──────────────────────────────────────────────────────────────────
  {
    id: "duct-pressure",
    label: "Duct Pressure Drop (Darcy, Rectangular)",
    discipline: "HVAC / Mechanical",
    standard: "ASHRAE Fundamentals 2021 Ch. 21 / SMACNA HVAC Duct Design",
    description: "Calculates friction pressure drop in a straight rectangular HVAC duct using the Darcy-Weisbach equation with hydraulic diameter. Enter airflow (CFM), duct dimensions, and duct length. Accounts for galvanized steel roughness (ε = 0.0003 ft). Used to size ductwork and fans.",
    why: "Incorrect duct sizing results in under- or over-pressure systems, poor air distribution, and excessive fan energy use. Duct friction calculations are the basis for fan static pressure selection, required in any mechanical design package or energy analysis.",
    fields: [
      { id: "cfm",    label: "Airflow", unit: "CFM", defaultVal: 2000, min: 1, max: 1000000, step: 1 },
      { id: "w_in",   label: "Duct Width", unit: "in", defaultVal: 24, min: 1, max: 200, step: 0.5 },
      { id: "h_in",   label: "Duct Height", unit: "in", defaultVal: 14, min: 1, max: 200, step: 0.5 },
      { id: "l_ft",   label: "Duct Length", unit: "ft", defaultVal: 100, min: 1, max: 10000, step: 1 },
    ],
    compute: ({ cfm, w_in, h_in, l_ft }) => {
      const w_ft = w_in / 12, h_ft = h_in / 12;
      const A_ft2 = w_ft * h_ft;
      const dh_ft = 4 * A_ft2 / (2 * (w_ft + h_ft));
      const v_fpm = cfm / A_ft2;
      const v_fps = v_fpm / 60;
      const rho = 0.075;
      const mu = 1.21e-5;
      const Re = rho * v_fps * dh_ft / mu;
      const eps = 0.0003 / dh_ft;
      let f = 0.02;
      for (let i = 0; i < 50; i++) {
        const fn = 1 / Math.pow(-2 * Math.log10(eps / 3.7 + 2.51 / (Re * Math.sqrt(f))), 2);
        if (Math.abs(fn - f) < 1e-8) { f = fn; break; }
        f = fn;
      }
      const dp_inwc = f * (l_ft / dh_ft) * (rho * v_fps ** 2) / (2 * 32.174) / 5.192;
      const vp_inwc = (rho / 0.075) * (v_fpm / 4005) ** 2;
      return [
        { label: "Hydraulic Diameter", value: (dh_ft * 12).toFixed(2), unit: "in" },
        { label: "Duct Velocity", value: v_fpm.toFixed(0), unit: "FPM" },
        { label: "Reynolds Number", value: Re.toFixed(0), unit: "" },
        { label: "Friction Factor (f)", value: f.toFixed(5), unit: "" },
        { label: "Pressure Drop (friction)", value: dp_inwc.toFixed(4), unit: "in w.c.", highlight: true },
        { label: "Velocity Pressure", value: vp_inwc.toFixed(4), unit: "in w.c." },
      ];
    },
  },
  {
    id: "cooling-load",
    label: "Sensible Cooling Load (CLTD Method)",
    discipline: "HVAC / Mechanical",
    standard: "ASHRAE Fundamentals 2021 / ACCA Manual J",
    description: "Estimates the sensible cooling load for a room or building zone. Accounts for roof/wall solar gain (CLTD), window solar gain (SCL), and internal gains from lighting and people. This simplified CLTD method provides a fast design load without a full energy simulation.",
    why: "Cooling load calculations size chillers, air handlers, and ductwork. Oversized equipment short-cycles, wasting energy and reducing humidity control. This calculation provides the documented basis for HVAC equipment selection required in mechanical design packages.",
    fields: [
      { id: "roof_area",  label: "Roof Area", unit: "ft²", defaultVal: 2000, min: 0, max: 500000, step: 1 },
      { id: "u_roof",     label: "Roof U-Value", unit: "BTU/(hr·ft²·°F)", defaultVal: 0.05, min: 0.01, max: 2.0, step: 0.001 },
      { id: "cltd_roof",  label: "Roof CLTD", unit: "°F", defaultVal: 55, min: 5, max: 100, step: 1 },
      { id: "wall_area",  label: "Wall Area", unit: "ft²", defaultVal: 1500, min: 0, max: 200000, step: 1 },
      { id: "u_wall",     label: "Wall U-Value", unit: "BTU/(hr·ft²·°F)", defaultVal: 0.08, min: 0.01, max: 2.0, step: 0.001 },
      { id: "cltd_wall",  label: "Wall CLTD", unit: "°F", defaultVal: 25, min: 0, max: 80, step: 1 },
      { id: "lighting_w", label: "Lighting Load", unit: "W", defaultVal: 5000, min: 0, max: 1e6, step: 10 },
      { id: "people",     label: "Number of People", unit: "", defaultVal: 20, min: 0, max: 10000, step: 1 },
    ],
    compute: ({ roof_area, u_roof, cltd_roof, wall_area, u_wall, cltd_wall, lighting_w, people }) => {
      const q_roof = roof_area * u_roof * cltd_roof;
      const q_wall = wall_area * u_wall * cltd_wall;
      const q_light = lighting_w * 3.412;
      const q_people = people * 250;
      const total = q_roof + q_wall + q_light + q_people;
      const tons = total / 12000;
      return [
        { label: "Roof Heat Gain", value: q_roof.toFixed(0), unit: "BTU/hr" },
        { label: "Wall Heat Gain", value: q_wall.toFixed(0), unit: "BTU/hr" },
        { label: "Lighting Heat Gain", value: q_light.toFixed(0), unit: "BTU/hr" },
        { label: "People Heat Gain", value: q_people.toFixed(0), unit: "BTU/hr" },
        { label: "Total Sensible Load", value: total.toFixed(0), unit: "BTU/hr", highlight: true },
        { label: "Cooling Tons Required", value: tons.toFixed(2), unit: "tons", highlight: true },
      ];
    },
  },

  // ── STRUCTURAL / CIVIL ─────────────────────────────────────────────────────
  {
    id: "beam-deflection",
    label: "Beam Deflection — Simply Supported (UDL)",
    discipline: "Structural / Civil",
    standard: "AISC Steel Construction Manual / ASCE 7-22 §L1",
    description: "Calculates maximum mid-span deflection for a simply supported beam under a uniform distributed load (UDL). Uses the standard formula δ_max = 5wL⁴/(384EI). Also checks against the L/360 deflection limit for live load and L/240 for total load per AISC.",
    why: "Beam deflection limits are serviceability requirements that protect finishes, equipment mounts, and piping connections. This calculation documents compliance with AISC and IBC deflection limits as part of the structural design basis for platforms, equipment supports, and framing.",
    fields: [
      { id: "w_plf",   label: "Distributed Load", unit: "lb/ft", defaultVal: 1000, min: 0.1, max: 100000, step: 1 },
      { id: "l_ft",    label: "Span Length", unit: "ft", defaultVal: 20, min: 0.5, max: 500, step: 0.5 },
      { id: "e_psi",   label: "Modulus of Elasticity (E)", unit: "psi", defaultVal: 29e6, min: 1e5, max: 50e6, step: 1e5 },
      { id: "i_in4",   label: "Moment of Inertia (I)", unit: "in⁴", defaultVal: 272, min: 0.001, max: 1e7, step: 0.001 },
    ],
    compute: ({ w_plf, l_ft, e_psi, i_in4 }) => {
      const l_in = l_ft * 12;
      const w_lin = w_plf / 12;
      const delta_in = 5 * w_lin * Math.pow(l_in, 4) / (384 * e_psi * i_in4);
      const limit_360 = l_in / 360;
      const limit_240 = l_in / 240;
      return [
        { label: "Max Deflection (δ_max)", value: delta_in.toFixed(4), unit: "in", highlight: true },
        { label: "L/360 Limit (live load)", value: limit_360.toFixed(4), unit: "in" },
        { label: "L/240 Limit (total load)", value: limit_240.toFixed(4), unit: "in" },
        { label: "L/360 Check", value: delta_in <= limit_360 ? "PASS" : "EXCEEDS L/360", unit: "", highlight: true },
        { label: "Deflection Ratio", value: `L/${(l_in / delta_in).toFixed(0)}`, unit: "" },
        { label: "Max Moment", value: (w_plf * l_ft * l_ft / 8).toFixed(1), unit: "lb·ft" },
      ];
    },
  },
  {
    id: "wind-pressure",
    label: "Wind Pressure — ASCE 7 (Simplified)",
    discipline: "Structural / Civil",
    standard: "ASCE 7-22 §26 / Chapter 27",
    description: "Calculates design wind pressure on a building or structure using the ASCE 7 simplified method. Enter 3-second gust basic wind speed, exposure category factor, height, and importance factor to get the design pressure and base shear for preliminary structural design.",
    why: "Wind load governs the design of tall structures, tanks, equipment skids, and temporary enclosures on D&D sites. This simplified ASCE 7 calculation provides the documented design wind pressure for preliminary structural analysis and permit packages.",
    fields: [
      { id: "v_mph",    label: "Basic Wind Speed (3-sec gust)", unit: "mph", defaultVal: 90, min: 50, max: 200, step: 1 },
      { id: "kz",       label: "Velocity Pressure Coefficient (Kz, Exposure B 30ft ≈ 0.70)", unit: "", defaultVal: 0.70, min: 0.5, max: 1.5, step: 0.01 },
      { id: "kd",       label: "Wind Directionality Factor (Kd)", unit: "", defaultVal: 0.85, min: 0.5, max: 1.0, step: 0.01 },
      { id: "I",        label: "Importance Factor (I)", unit: "", defaultVal: 1.0, min: 0.87, max: 1.5, step: 0.01 },
      { id: "GCp",      label: "Net Pressure Coefficient (GCp, wall = 0.85)", unit: "", defaultVal: 0.85, min: 0.1, max: 4.0, step: 0.01 },
    ],
    compute: ({ v_mph, kz, kd, I, GCp }) => {
      const qz = 0.00256 * kz * kd * I * v_mph * v_mph;
      const p_psf = qz * GCp;
      return [
        { label: "Velocity Pressure (qz)", value: qz.toFixed(2), unit: "psf" },
        { label: "Design Wind Pressure (p)", value: p_psf.toFixed(2), unit: "psf", highlight: true },
        { label: "Design Wind Pressure", value: (p_psf / 144).toFixed(4), unit: "psi" },
        { label: "Note", value: "Use ASCE 7 Ch. 27 for full MWFRS design", unit: "" },
      ];
    },
  },
  {
    id: "bolt-torque",
    label: "Bolt Preload & Torque",
    discipline: "Structural / Mechanical",
    standard: "ASME PCC-1 / AISC 360-22 / ASME B18.2.1",
    description: "Calculates bolt preload force and the required torque to achieve it. Uses the standard torque-tension relationship T = K × F × D, where K is the nut factor (torque coefficient). Provides preload as both a force and percentage of bolt proof load.",
    why: "Proper bolt torque is critical for pressure boundary integrity (flanges, heads), structural connections, and mechanical equipment mounting. This calculation documents the basis for torque specifications in assembly procedures and maintenance work packages.",
    fields: [
      { id: "sae_grade", label: "Bolt Proof Strength (e.g. Gr5=85ksi, Gr8=120ksi, A307=60ksi)", unit: "ksi", defaultVal: 85, min: 10, max: 200, step: 1 },
      { id: "d_in",      label: "Bolt Nominal Diameter", unit: "in", defaultVal: 0.75, min: 0.125, max: 4.0, step: 0.0625 },
      { id: "preload_pct", label: "Target Preload (% of Proof Load)", unit: "%", defaultVal: 75, min: 10, max: 90, step: 5 },
      { id: "K",          label: "Nut Factor K (dry=0.20, oiled=0.15, galv=0.25)", unit: "", defaultVal: 0.20, min: 0.05, max: 0.40, step: 0.01 },
    ],
    compute: ({ sae_grade, d_in, preload_pct, K }) => {
      const A_tensile = Math.PI / 4 * (d_in - 0.9743 / 13) ** 2;
      const f_proof = sae_grade * 1000 * A_tensile;
      const f_preload = f_proof * preload_pct / 100;
      const torque_inlb = K * f_preload * d_in;
      const torque_ftlb = torque_inlb / 12;
      return [
        { label: "Tensile Stress Area", value: A_tensile.toFixed(4), unit: "in²" },
        { label: "Bolt Proof Load", value: f_proof.toFixed(0), unit: "lbf" },
        { label: "Target Preload", value: f_preload.toFixed(0), unit: "lbf" },
        { label: "Required Torque", value: torque_inlb.toFixed(0), unit: "in·lbf", highlight: true },
        { label: "Required Torque", value: torque_ftlb.toFixed(1), unit: "ft·lbf", highlight: true },
      ];
    },
  },

  // ── INSTRUMENTATION & CONTROLS ─────────────────────────────────────────────
  {
    id: "signal-scaling",
    label: "4–20 mA Signal Scaling",
    discipline: "Instrumentation & Controls",
    standard: "ISA 5.1 / IEC 60381-1",
    description: "Converts a raw 4–20 mA current signal from a transmitter to the engineering unit (EU) value it represents, and vice versa. Also calculates the PLC analog input raw count (12-bit = 0–4095) for the given current. Used to program DCS/PLC scaling and verify loop calibration.",
    why: "Incorrect scaling in a DCS or PLC causes every displayed value and alarm setpoint to be wrong — a dangerous condition on process control and nuclear safety-related instrumentation loops. This calculation documents the scaling basis for loop sheets and instrument data sheets.",
    fields: [
      { id: "eu_lo",   label: "EU at 4 mA (Range Low)", unit: "EU", defaultVal: 0, min: -10000, max: 100000, step: 0.1 },
      { id: "eu_hi",   label: "EU at 20 mA (Range High)", unit: "EU", defaultVal: 100, min: -10000, max: 100000, step: 0.1 },
      { id: "i_ma",    label: "Current Signal to Convert", unit: "mA", defaultVal: 12, min: 4, max: 20, step: 0.001 },
    ],
    compute: ({ eu_lo, eu_hi, i_ma, }) => {
      const span = eu_hi - eu_lo;
      const pct = (i_ma - 4) / 16 * 100;
      const eu_val = eu_lo + span * (i_ma - 4) / 16;
      const raw_12bit = Math.round((i_ma - 4) / 16 * 4095);
      const raw_16bit = Math.round((i_ma - 4) / 16 * 65535);
      return [
        { label: "Engineering Unit Value", value: eu_val.toFixed(4), unit: "EU", highlight: true },
        { label: "Signal % of Span", value: pct.toFixed(2), unit: "%" },
        { label: "12-bit ADC Count (0–4095)", value: String(raw_12bit), unit: "counts" },
        { label: "16-bit ADC Count (0–65535)", value: String(raw_16bit), unit: "counts" },
        { label: "Reverse: EU → mA", value: (4 + (eu_val - eu_lo) / span * 16).toFixed(3), unit: "mA" },
      ];
    },
  },
  {
    id: "orifice-dp-flow",
    label: "Orifice Plate — dP to Flow",
    discipline: "Instrumentation & Controls",
    standard: "ISO 5167-2 / AGA-3 / API MPMS Ch. 14",
    description: "Converts a differential pressure (dP) transmitter reading across an orifice plate to volumetric flow. Uses the simplified orifice flow equation Q = Cd × A₀ × √(2ΔP/ρ). Enter pipe ID, orifice bore diameter, differential pressure, and fluid density.",
    why: "Flow measurement via orifice plate is fundamental to process control, custody transfer, and effluent monitoring on industrial and D&D sites. This calculation documents the flow-to-dP relationship for loop sheets, calibration records, and alarm setpoint documentation.",
    fields: [
      { id: "d_pipe_in",  label: "Pipe ID", unit: "in", defaultVal: 4.026, min: 0.1, max: 60, step: 0.001 },
      { id: "d_bore_in",  label: "Orifice Bore Diameter", unit: "in", defaultVal: 2.0, min: 0.1, max: 59, step: 0.001 },
      { id: "dp_inwc",    label: "Differential Pressure", unit: "in w.c.", defaultVal: 100, min: 0.001, max: 1000, step: 0.001 },
      { id: "rho_lbft3",  label: "Fluid Density", unit: "lb/ft³", defaultVal: 62.4, min: 0.001, max: 1500, step: 0.001 },
      { id: "cd",         label: "Discharge Coefficient (Cd ≈ 0.61)", unit: "", defaultVal: 0.61, min: 0.4, max: 0.95, step: 0.001 },
    ],
    compute: ({ d_pipe_in, d_bore_in, dp_inwc, rho_lbft3, cd }) => {
      const beta = d_bore_in / d_pipe_in;
      const a0_ft2 = Math.PI / 4 * (d_bore_in / 12) ** 2;
      const dp_lbft2 = dp_inwc * 5.192;
      const ev = 1 / Math.sqrt(1 - beta ** 4);
      const q_ft3s = cd * ev * a0_ft2 * Math.sqrt(2 * dp_lbft2 / rho_lbft3);
      const q_gpm = q_ft3s * 448.83;
      return [
        { label: "Beta Ratio (β = d/D)", value: beta.toFixed(4), unit: "" },
        { label: "Velocity of Approach (Ev)", value: ev.toFixed(4), unit: "" },
        { label: "Volumetric Flow", value: q_ft3s.toFixed(4), unit: "ft³/s", highlight: true },
        { label: "Volumetric Flow", value: q_gpm.toFixed(1), unit: "GPM", highlight: true },
        { label: "Mass Flow", value: (q_ft3s * rho_lbft3 * 3600).toFixed(1), unit: "lb/hr" },
      ];
    },
  },
  {
    id: "rtd-temp",
    label: "RTD Resistance → Temperature (PT100)",
    discipline: "Instrumentation & Controls",
    standard: "IEC 60751 / DIN EN 60751",
    description: "Converts a measured PT100 RTD resistance to temperature using the Callendar-Van Dusen equation (IEC 60751). Supports both the simplified linear approximation and the quadratic correction for accuracy below 0°C. Also calculates the expected resistance at a user-specified temperature.",
    why: "RTD calibration, loop check, and thermowell design all require accurate R-T conversion. Using the linear approximation introduces measurable error at extremes — this calculation documents the IEC 60751 accurate conversion for loop calibration records and instrument data sheets.",
    fields: [
      { id: "r_ohm",   label: "Measured Resistance", unit: "Ω", defaultVal: 138.51, min: 18.52, max: 390.48, step: 0.01 },
      { id: "t_verify",label: "Expected Temperature (to get expected R)", unit: "°C", defaultVal: 100, min: -200, max: 850, step: 0.1 },
    ],
    compute: ({ r_ohm, t_verify }) => {
      const R0 = 100, A = 3.9083e-3, B = -5.775e-7;
      const t_est = (r_ohm - R0) / (R0 * A);
      const r_iter = (t: number) => R0 * (1 + A * t + B * t * t);
      let t_cvd = t_est;
      for (let i = 0; i < 100; i++) {
        const r_calc = r_iter(t_cvd);
        const dr_dt = R0 * (A + 2 * B * t_cvd);
        const t_new = t_cvd - (r_calc - r_ohm) / dr_dt;
        if (Math.abs(t_new - t_cvd) < 0.0001) { t_cvd = t_new; break; }
        t_cvd = t_new;
      }
      const r_expected = r_iter(t_verify);
      return [
        { label: "Temperature (linear approx.)", value: t_est.toFixed(2), unit: "°C" },
        { label: "Temperature (IEC 60751 CVD)", value: t_cvd.toFixed(3), unit: "°C", highlight: true },
        { label: "Temperature (IEC 60751 CVD)", value: (t_cvd * 9 / 5 + 32).toFixed(3), unit: "°F" },
        { label: "Expected R at verify temp", value: r_expected.toFixed(3), unit: "Ω" },
      ];
    },
  },

  // ── EVM / PROJECT CONTROLS ─────────────────────────────────────────────────
  {
    id: "evm-forecast",
    label: "EVM Forecast — EAC / TCPI / VAC",
    discipline: "Project Controls",
    standard: "ANSI EIA-748 / DOE O 413.3B / PMI PMBOK 7th",
    description: "Computes all major EVM forecast metrics from period actuals. Enter BAC, actual cost (AC), and earned value (EV) to get CPI, SPI, four EAC methods (EAC1–EAC4), schedule variance, cost variance, TCPI, and VAC. This is the standard calculation package for a DOE or federal project EVM report.",
    why: "EVM reporting is mandatory on all DOE projects ≥$20M under DOE O 413.3B and on federal contracts under DFARS 252.234-7002. This calculation documents the monthly performance analysis narrative and forecast, supporting IPR and EAR reporting obligations.",
    fields: [
      { id: "bac", label: "BAC (Budget at Completion)", unit: "$k", defaultVal: 10000, min: 1, max: 1e9, step: 1 },
      { id: "pv",  label: "PV (Planned Value to date)", unit: "$k", defaultVal: 5000, min: 0, max: 1e9, step: 1 },
      { id: "ev",  label: "EV (Earned Value to date)", unit: "$k", defaultVal: 4500, min: 0, max: 1e9, step: 1 },
      { id: "ac",  label: "AC (Actual Cost to date)", unit: "$k", defaultVal: 5200, min: 0, max: 1e9, step: 1 },
    ],
    compute: ({ bac, pv, ev, ac }) => {
      const cpi = ev / ac;
      const spi = ev / pv;
      const cv  = ev - ac;
      const sv  = ev - pv;
      const eac1 = bac / cpi;
      const eac2 = ac + (bac - ev);
      const eac3 = ac + (bac - ev) / cpi;
      const vac  = bac - eac1;
      const etc  = eac1 - ac;
      const tcpi = (bac - ev) / (bac - ac);
      return [
        { label: "CPI (Cost Performance)", value: cpi.toFixed(3), unit: cpi >= 1 ? "(favorable)" : "(unfavorable)", highlight: true },
        { label: "SPI (Schedule Performance)", value: spi.toFixed(3), unit: spi >= 1 ? "(ahead)" : "(behind)" },
        { label: "CV (Cost Variance)", value: cv.toFixed(0), unit: "$k" },
        { label: "SV (Schedule Variance)", value: sv.toFixed(0), unit: "$k" },
        { label: "EAC₁ (BAC/CPI — trending)", value: eac1.toFixed(0), unit: "$k", highlight: true },
        { label: "EAC₂ (AC + remaining at plan)", value: eac2.toFixed(0), unit: "$k" },
        { label: "EAC₃ (AC + remaining at CPI)", value: eac3.toFixed(0), unit: "$k" },
        { label: "VAC (Variance at Completion)", value: vac.toFixed(0), unit: "$k" },
        { label: "ETC (Estimate to Complete)", value: etc.toFixed(0), unit: "$k" },
        { label: "TCPI (To-Complete Performance Index)", value: tcpi.toFixed(3), unit: tcpi <= 1 ? "(achievable)" : "(CHALLENGING)", highlight: true },
      ];
    },
  },
  {
    id: "contingency-budget",
    label: "Contingency & Reserve Analysis",
    discipline: "Project Controls",
    standard: "AACE RP 40R-08 / DOE O 413.3B / PMI PMBOK",
    description: "Calculates the contingency percentage and management reserve needed based on cost estimate type (Class 1–5), project risk level, and estimate uncertainty range. Outputs both contingency (for known unknowns in the cost baseline) and management reserve (for unknown unknowns held above the baseline).",
    why: "DOE O 413.3B requires contingency analysis at each Critical Decision (CD) gate. AACE RP 40R-08 defines the basis for contingency determination by estimate class and uncertainty. This calculation produces the documented basis for the project contingency line item in the cost baseline.",
    fields: [
      { id: "base_cost", label: "Base Cost Estimate", unit: "$k", defaultVal: 5000, min: 1, max: 1e9, step: 1 },
      { id: "range_lo",  label: "Estimate Range — Low End", unit: "% of base", defaultVal: -15, min: -50, max: 0, step: 0.5 },
      { id: "range_hi",  label: "Estimate Range — High End", unit: "% of base", defaultVal: 30, min: 0, max: 200, step: 0.5 },
      { id: "risk_adj",  label: "Risk Adjustment (from risk register, % of base)", unit: "%", defaultVal: 8, min: 0, max: 100, step: 0.5 },
      { id: "mr_pct",   label: "Management Reserve (% of cost baseline + contingency)", unit: "%", defaultVal: 5, min: 0, max: 25, step: 0.5 },
    ],
    compute: ({ base_cost, range_lo, range_hi, risk_adj, mr_pct }) => {
      const contingency_range_pct = (range_hi - range_lo) / 2;
      const contingency_risk = base_cost * risk_adj / 100;
      const contingency_range = base_cost * contingency_range_pct / 100;
      const contingency = contingency_range + contingency_risk;
      const baseline = base_cost + contingency;
      const mgmt_reserve = baseline * mr_pct / 100;
      const total_project_cost = baseline + mgmt_reserve;
      return [
        { label: "Base Cost Estimate", value: base_cost.toFixed(0), unit: "$k" },
        { label: "Contingency (range uncertainty)", value: contingency_range.toFixed(0), unit: "$k" },
        { label: "Contingency (risk register)", value: contingency_risk.toFixed(0), unit: "$k" },
        { label: "Total Contingency", value: contingency.toFixed(0), unit: `$k (${(contingency / base_cost * 100).toFixed(1)}% of base)`, highlight: true },
        { label: "Cost Baseline (incl. contingency)", value: baseline.toFixed(0), unit: "$k", highlight: true },
        { label: "Management Reserve", value: mgmt_reserve.toFixed(0), unit: "$k" },
        { label: "Total Project Cost (TPC)", value: total_project_cost.toFixed(0), unit: "$k", highlight: true },
      ];
    },
  },

  // ── INDUSTRIAL MAINTENANCE ─────────────────────────────────────────────────
  {
    id: "motor-insulation",
    label: "Motor Insulation — Polarization Index (PI)",
    discipline: "Industrial Maintenance",
    standard: "IEEE 43-2013 / NEMA MG1",
    description: "Calculates the Polarization Index (PI = R10min / R1min) from timed insulation resistance (Megger) tests. Also evaluates the result against IEEE 43 acceptance criteria: PI < 1.5 = poor, 2.0–4.0 = good, >4.0 = excellent. Reports pass/fail for motor winding dryness and integrity.",
    why: "A failing insulation resistance Megger test is the first indicator of moisture ingress, winding degradation, or contamination. Motors at nuclear D&D sites operating in humid or contaminated environments must be tested before energization and periodically — this calculation documents the test result for the maintenance work order.",
    fields: [
      { id: "r1_mohm",  label: "Insulation Resistance at 1 min", unit: "MΩ", defaultVal: 500, min: 0.01, max: 100000, step: 0.1 },
      { id: "r10_mohm", label: "Insulation Resistance at 10 min", unit: "MΩ", defaultVal: 1500, min: 0.01, max: 100000, step: 0.1 },
      { id: "temp_c",   label: "Winding Temperature at Test", unit: "°C", defaultVal: 25, min: -20, max: 100, step: 0.5 },
    ],
    compute: ({ r1_mohm, r10_mohm, temp_c }) => {
      const pi = r10_mohm / r1_mohm;
      const r_40c = r1_mohm * Math.pow(0.5, (temp_c - 40) / 10);
      const pi_class = pi < 1.5 ? "POOR — do not energize" : pi < 2.0 ? "QUESTIONABLE — investigate" : pi < 4.0 ? "GOOD — acceptable" : "EXCELLENT";
      const min_r_ieee = 1.0;
      return [
        { label: "R at 1 minute", value: r1_mohm.toFixed(1), unit: "MΩ" },
        { label: "R at 10 minutes", value: r10_mohm.toFixed(1), unit: "MΩ" },
        { label: "Polarization Index (PI)", value: pi.toFixed(2), unit: "", highlight: true },
        { label: "IEEE 43 Assessment", value: pi_class, unit: "", highlight: true },
        { label: "R corrected to 40°C", value: r_40c.toFixed(1), unit: "MΩ" },
        { label: "IEEE 43 Minimum R (1-min)", value: `≥ ${min_r_ieee}`, unit: "MΩ (for V>1kV motors)" },
      ];
    },
  },
  {
    id: "vfd-speed-freq",
    label: "VFD Speed vs Frequency",
    discipline: "Industrial Maintenance",
    standard: "NEMA MG1 / IEC 60034-1 / IEEE 519",
    description: "Calculates motor speed, slip, and output power at any VFD output frequency. Also determines the minimum frequency for a given speed and the frequency range for a specified speed range. Essential for conveyor, pump, and fan drives during commissioning and troubleshooting.",
    why: "VFD drives allow speed control of AC induction motors. Commissioning a VFD requires documenting the frequency-speed relationship, nameplate synchronous speed, operating slip, and power vs frequency curve. This calculation documents the drive set points for the start-up procedure.",
    fields: [
      { id: "poles",   label: "Motor Poles", unit: "", defaultVal: 4, min: 2, max: 12, step: 2 },
      { id: "f_hz",    label: "VFD Output Frequency", unit: "Hz", defaultVal: 45, min: 0.1, max: 500, step: 0.1 },
      { id: "f_rated", label: "Rated Frequency", unit: "Hz", defaultVal: 60, min: 50, max: 400, step: 1 },
      { id: "rpm_rated", label: "Rated Motor Speed", unit: "RPM", defaultVal: 1760, min: 100, max: 30000, step: 1 },
      { id: "hp_rated", label: "Rated Motor HP", unit: "hp", defaultVal: 25, min: 0.1, max: 10000, step: 0.5 },
    ],
    compute: ({ poles, f_hz, f_rated, rpm_rated, hp_rated }) => {
      const ns_rated = 120 * f_rated / poles;
      const slip_rated = (ns_rated - rpm_rated) / ns_rated;
      const ns_new = 120 * f_hz / poles;
      const rpm_new = ns_new * (1 - slip_rated);
      const pwr_factor = f_hz / f_rated;
      const hp_new = hp_rated * Math.pow(pwr_factor, 3);
      const torque_pct = pwr_factor * 100;
      return [
        { label: "Synchronous Speed at Freq", value: ns_new.toFixed(0), unit: "RPM" },
        { label: "Estimated Shaft Speed", value: rpm_new.toFixed(0), unit: "RPM", highlight: true },
        { label: "Speed Ratio", value: (rpm_new / rpm_rated * 100).toFixed(1), unit: "% of rated speed" },
        { label: "Approx. Output HP (cube law)", value: hp_new.toFixed(2), unit: "hp" },
        { label: "Available Torque", value: torque_pct.toFixed(1), unit: "% of rated torque" },
        { label: "Rated Slip", value: (slip_rated * 100).toFixed(2), unit: "%" },
      ];
    },
  },
  {
    id: "bearing-l10",
    label: "Bearing Life (L10 Rating Life)",
    discipline: "Industrial Maintenance",
    standard: "ISO 281:2007 / ABMA 9 & 11",
    description: "Calculates the L10 basic rating life (90% survival) for a rolling element bearing per ISO 281. For ball bearings, the life exponent is 3; for roller bearings, 10/3. Enter dynamic load capacity, equivalent radial load, and speed to get L10 in millions of revolutions and operating hours.",
    why: "Bearing selection and preventive maintenance intervals are based on L10 life. This calculation documents the basis for bearing specification, replacement intervals, and grease replenishment schedules for rotating equipment on process and D&D sites — required in rotating equipment engineering packages.",
    fields: [
      { id: "C_kN",    label: "Dynamic Load Rating (C)", unit: "kN", defaultVal: 35, min: 0.1, max: 10000, step: 0.1 },
      { id: "P_kN",    label: "Equivalent Radial Load (P)", unit: "kN", defaultVal: 8, min: 0.01, max: 5000, step: 0.01 },
      { id: "n_rpm",   label: "Shaft Speed", unit: "RPM", defaultVal: 1760, min: 1, max: 100000, step: 1 },
      { id: "exp",     label: "Life Exponent (3 = ball, 10/3 = roller)", unit: "", defaultVal: 3, min: 3, max: 3.333, step: 0.333 },
    ],
    compute: ({ C_kN, P_kN, n_rpm, exp }) => {
      const L10_MRev = Math.pow(C_kN / P_kN, exp);
      const L10_hr = L10_MRev * 1e6 / (n_rpm * 60);
      const L10_yr = L10_hr / 8760;
      return [
        { label: "L10 Rating Life", value: L10_MRev.toFixed(2), unit: "million revolutions", highlight: true },
        { label: "L10 Life at Speed", value: L10_hr.toFixed(0), unit: "operating hours", highlight: true },
        { label: "L10 Life", value: L10_yr.toFixed(2), unit: "years (continuous)" },
        { label: "C/P Ratio", value: (C_kN / P_kN).toFixed(2), unit: "" },
      ];
    },
  },

  // ── GEOTECHNICAL / GEOLOGY / CONCRETE ─────────────────────────────────────
  {
    id: "bearing-capacity",
    label: "Soil Bearing Capacity — Terzaghi (General Shear)",
    discipline: "Geotechnical / Civil",
    standard: "ASCE 7-22 §11 / Terzaghi (1943) / ASTM D1586",
    description: "Calculates the ultimate and allowable soil bearing capacity for a strip or square footing using Terzaghi's general shear failure equations. Enter soil cohesion, friction angle, unit weight, footing depth, and width. Returns both ultimate (qu) and allowable (qa) capacities with a user-defined factor of safety.",
    why: "Every footing, slab, mat foundation, and temporary equipment pad on an industrial or D&D site must be verified against the allowable bearing capacity of the native soil. This calculation documents the geotechnical basis for foundation design per ASCE 7 §11 and IBC §1806.",
    fields: [
      { id: "c_psf",    label: "Soil Cohesion (c)", unit: "psf", defaultVal: 200, min: 0, max: 100000, step: 1 },
      { id: "phi_deg",  label: "Internal Friction Angle (φ)", unit: "°", defaultVal: 30, min: 0, max: 45, step: 0.5 },
      { id: "gamma_pcf",label: "Soil Unit Weight (γ)", unit: "pcf", defaultVal: 120, min: 50, max: 200, step: 1 },
      { id: "Df_ft",    label: "Footing Depth (Df)", unit: "ft", defaultVal: 3, min: 0.5, max: 50, step: 0.5 },
      { id: "B_ft",     label: "Footing Width (B)", unit: "ft", defaultVal: 4, min: 0.5, max: 100, step: 0.5 },
      { id: "FS",       label: "Factor of Safety", unit: "", defaultVal: 3, min: 1.5, max: 6, step: 0.5 },
      { id: "shape",    label: "Footing Shape (1 = strip, 2 = square/circular)", unit: "", defaultVal: 2, min: 1, max: 2, step: 1 },
    ],
    compute: ({ c_psf, phi_deg, gamma_pcf, Df_ft, B_ft, FS, shape }) => {
      const phi = phi_deg * Math.PI / 180;
      const Nq = Math.exp(Math.PI * Math.tan(phi)) * Math.pow(Math.tan(Math.PI / 4 + phi / 2), 2);
      const Nc = phi_deg === 0 ? 5.14 : (Nq - 1) / Math.tan(phi);
      const Ng = phi_deg === 0 ? 0 : 2 * (Nq + 1) * Math.tan(phi);
      let qu: number;
      if (shape === 1) {
        qu = c_psf * Nc + gamma_pcf * Df_ft * Nq + 0.5 * gamma_pcf * B_ft * Ng;
      } else {
        qu = 1.3 * c_psf * Nc + gamma_pcf * Df_ft * Nq + 0.4 * gamma_pcf * B_ft * Ng;
      }
      const qa = qu / FS;
      const soil_class = phi_deg < 5 ? "Soft clay / silt" : phi_deg < 20 ? "Medium clay / loose sand" : phi_deg < 30 ? "Stiff clay / medium sand" : phi_deg < 38 ? "Dense sand / gravel" : "Very dense gravel";
      return [
        { label: "Bearing Capacity Factors", value: `Nc=${Nc.toFixed(2)}, Nq=${Nq.toFixed(2)}, Nγ=${Ng.toFixed(2)}`, unit: "" },
        { label: "Soil Classification (estimate)", value: soil_class, unit: "" },
        { label: "Ultimate Bearing Capacity (qu)", value: qu.toFixed(0), unit: "psf", highlight: true },
        { label: "Ultimate Bearing Capacity (qu)", value: (qu / 1000).toFixed(2), unit: "ksf" },
        { label: `Allowable Bearing Capacity (qa = qu/FS=${FS})`, value: qa.toFixed(0), unit: "psf", highlight: true },
        { label: "Allowable Bearing Capacity (qa)", value: (qa / 1000).toFixed(3), unit: "ksf" },
      ];
    },
  },
  {
    id: "spt-soil-properties",
    label: "SPT N-Value → Soil Properties",
    discipline: "Geotechnical / Civil",
    standard: "ASTM D1586 / Bowles (1996) / Meyerhof (1956)",
    description: "Converts Standard Penetration Test (SPT) blow counts (N-values) from a geotechnical boring log to estimated soil engineering properties: friction angle, relative density, allowable bearing capacity, and unconfined compressive strength (for clays). Applies overburden correction (N60) per ASTM D1586.",
    why: "SPT testing is the most widely used in-situ geotechnical test in North America. Correlations to engineering properties are required to move from boring log data to foundation design parameters. This calculation documents the SPT interpretation basis for the geotechnical design report.",
    fields: [
      { id: "N_field",  label: "Field SPT Blow Count (N)", unit: "blows/ft", defaultVal: 25, min: 1, max: 100, step: 1 },
      { id: "sigma_v",  label: "Effective Overburden Stress (σ'v)", unit: "psf", defaultVal: 1500, min: 100, max: 20000, step: 50 },
      { id: "Er_pct",   label: "Hammer Energy Ratio (Er %, auto = 60%)", unit: "%", defaultVal: 60, min: 40, max: 95, step: 1 },
    ],
    compute: ({ N_field, sigma_v, Er_pct }) => {
      const N60 = N_field * (Er_pct / 60);
      const CN = Math.min(2.0, Math.sqrt(2117 / sigma_v));
      const N1_60 = N60 * CN;
      const phi_deg = Math.min(45, 27.1 + 0.3 * N1_60 - 0.00054 * N1_60 * N1_60);
      const Dr_pct = Math.min(100, Math.sqrt(N1_60 / 0.92) * 10);
      const qu_clay = N_field * 115;
      const qa_sand = N1_60 > 0 ? Math.max(0, (N1_60 - 15) * 20 + 1500) : 1000;
      const density = N1_60 < 15 ? "Loose" : N1_60 < 35 ? "Medium dense" : N1_60 < 65 ? "Dense" : "Very dense";
      return [
        { label: "N60 (energy-corrected)", value: N60.toFixed(1), unit: "blows/ft" },
        { label: "Overburden Correction Factor (CN)", value: CN.toFixed(3), unit: "" },
        { label: "(N₁)₆₀ (energy + overburden corrected)", value: N1_60.toFixed(1), unit: "blows/ft", highlight: true },
        { label: "Relative Density (Dr) — sands", value: Dr_pct.toFixed(0), unit: "%" },
        { label: "Density Classification", value: density, unit: "" },
        { label: "Friction Angle φ (Meyerhof) — sands", value: phi_deg.toFixed(1), unit: "°", highlight: true },
        { label: "qu (unconfined) — clays only", value: qu_clay.toFixed(0), unit: "psf" },
        { label: "Approximate Allowable Capacity — sands", value: (qa_sand / 1000).toFixed(2), unit: "ksf" },
      ];
    },
  },
  {
    id: "rqd",
    label: "Rock Quality Designation (RQD)",
    discipline: "Geotechnical / Geology",
    standard: "ASTM D6032 / ISRM 1978 / Deere (1963)",
    description: "Calculates Rock Quality Designation (RQD) from a drill core run. RQD is the percentage of core pieces ≥ 100 mm (4 in) in length relative to the total core run length. Also classifies rock quality per Deere's scale and estimates RMR contribution from RQD.",
    why: "RQD is the fundamental rock mass quality index used in geotechnical investigations for excavation, tunneling, underground storage, and foundation engineering in rock. Nuclear facility siting, mine decommissioning, and D&D excavation into rock all require RQD measurement and documentation per ASTM D6032.",
    fields: [
      { id: "run_mm",   label: "Total Core Run Length", unit: "mm", defaultVal: 1500, min: 100, max: 10000, step: 1 },
      { id: "sum_mm",   label: "Sum of Intact Pieces ≥ 100 mm", unit: "mm", defaultVal: 950, min: 0, max: 10000, step: 1 },
    ],
    compute: ({ run_mm, sum_mm }) => {
      const rqd = Math.min(100, (sum_mm / run_mm) * 100);
      const quality = rqd < 25 ? "Very Poor" : rqd < 50 ? "Poor" : rqd < 75 ? "Fair" : rqd < 90 ? "Good" : "Excellent";
      const rmr_rqd = rqd < 25 ? 3 : rqd < 50 ? 8 : rqd < 75 ? 13 : rqd < 90 ? 17 : 20;
      const rec_pct = (sum_mm / run_mm * 100).toFixed(1);
      return [
        { label: "RQD", value: rqd.toFixed(1), unit: "%", highlight: true },
        { label: "Rock Quality (Deere 1963)", value: quality, unit: "", highlight: true },
        { label: "Core Recovery", value: rec_pct, unit: "%" },
        { label: "RMR₈₉ Rating Contribution (from RQD)", value: String(rmr_rqd), unit: "pts (max 20)" },
        { label: "Reference", value: "ASTM D6032 / ISRM", unit: "" },
      ];
    },
  },
  {
    id: "rock-mass-rating",
    label: "Rock Mass Rating (RMR₈₉ — Bieniawski)",
    discipline: "Geotechnical / Geology",
    standard: "Bieniawski (1989) / ISRM / USACE EM 1110-1-2909",
    description: "Calculates the Rock Mass Rating (RMR₈₉) from the five primary parameters: UCS of intact rock, RQD, discontinuity spacing, discontinuity condition, and groundwater. The RMR score (0–100) classifies the rock mass and provides inputs for tunnel support design, slope stability, and foundation bearing capacity.",
    why: "RMR is the industry-standard rock mass classification system required for excavation design in rock, underground structure engineering, and site characterization at nuclear facilities, mines, and major civil projects. USACE EM 1110-1-2909 requires RMR for all rock slope and underground projects.",
    fields: [
      { id: "ucs_mpa",  label: "UCS of Intact Rock", unit: "MPa", defaultVal: 50, min: 1, max: 250, step: 1 },
      { id: "rqd_pct",  label: "RQD", unit: "%", defaultVal: 70, min: 0, max: 100, step: 1 },
      { id: "spacing_mm",label: "Discontinuity Spacing", unit: "mm", defaultVal: 300, min: 5, max: 2000, step: 5 },
      { id: "cond_rating",label: "Discontinuity Condition Rating (0=very rough/fresh → see Bieniawski Table 2)", unit: "pts", defaultVal: 20, min: 0, max: 30, step: 1 },
      { id: "gw_rating", label: "Groundwater Rating (15=dry, 10=damp, 7=wet, 4=dripping, 0=flowing)", unit: "pts", defaultVal: 10, min: 0, max: 15, step: 1 },
    ],
    compute: ({ ucs_mpa, rqd_pct, spacing_mm, cond_rating, gw_rating }) => {
      const r_ucs = ucs_mpa > 250 ? 15 : ucs_mpa > 100 ? 12 : ucs_mpa > 50 ? 7 : ucs_mpa > 25 ? 4 : ucs_mpa > 10 ? 2 : ucs_mpa > 5 ? 1 : 0;
      const r_rqd = rqd_pct > 90 ? 20 : rqd_pct > 75 ? 17 : rqd_pct > 50 ? 13 : rqd_pct > 25 ? 8 : 3;
      const r_spc = spacing_mm > 2000 ? 20 : spacing_mm > 600 ? 15 : spacing_mm > 200 ? 10 : spacing_mm > 60 ? 8 : 5;
      const rmr = r_ucs + r_rqd + r_spc + cond_rating + gw_rating;
      const rmr_class = rmr > 80 ? "Class I — Very Good Rock" : rmr > 60 ? "Class II — Good Rock" : rmr > 40 ? "Class III — Fair Rock" : rmr > 20 ? "Class IV — Poor Rock" : "Class V — Very Poor Rock";
      const stand_time = rmr > 80 ? "10 yr (15 m span)" : rmr > 60 ? "6 mo (8 m span)" : rmr > 40 ? "1 wk (5 m span)" : rmr > 20 ? "10 hr (2.5 m span)" : "30 min (1 m span)";
      return [
        { label: "UCS Rating", value: String(r_ucs), unit: "pts" },
        { label: "RQD Rating", value: String(r_rqd), unit: "pts" },
        { label: "Discontinuity Spacing Rating", value: String(r_spc), unit: "pts" },
        { label: "Condition Rating", value: String(cond_rating), unit: "pts" },
        { label: "Groundwater Rating", value: String(gw_rating), unit: "pts" },
        { label: "RMR₈₉ Total", value: String(rmr), unit: "/ 100", highlight: true },
        { label: "Rock Mass Classification", value: rmr_class, unit: "", highlight: true },
        { label: "Unsupported Stand-up Time", value: stand_time, unit: "(Bieniawski 1989)" },
      ];
    },
  },
  {
    id: "lateral-earth-pressure",
    label: "Lateral Earth Pressure — Rankine Active/Passive",
    discipline: "Geotechnical / Civil",
    standard: "Rankine (1857) / ASCE 7-22 §11 / IBC §1610 / USACE EM 1110-2-2104",
    description: "Calculates Rankine active and passive lateral earth pressure coefficients (Ka, Kp) and the total lateral forces per unit length of wall from backfill soil. Also calculates the hydrostatic component from water table depth. Used for retaining wall, basement, and sheet pile design.",
    why: "Lateral earth pressure is the primary load case for retaining walls, basement walls, excavation bracing, and buried tanks on industrial and D&D sites. This calculation documents the lateral pressure distribution required for structural wall design per IBC §1610 and ASCE 7 loading provisions.",
    fields: [
      { id: "phi_deg",   label: "Soil Friction Angle (φ)", unit: "°", defaultVal: 32, min: 0, max: 45, step: 0.5 },
      { id: "gamma_pcf", label: "Soil Unit Weight (γ)", unit: "pcf", defaultVal: 120, min: 50, max: 180, step: 1 },
      { id: "H_ft",      label: "Wall / Retained Height (H)", unit: "ft", defaultVal: 12, min: 1, max: 200, step: 0.5 },
      { id: "hw_ft",     label: "Water Table Depth from Surface", unit: "ft", defaultVal: 12, min: 0, max: 200, step: 0.5 },
      { id: "c_psf",     label: "Cohesion (c, 0 for sand)", unit: "psf", defaultVal: 0, min: 0, max: 5000, step: 10 },
    ],
    compute: ({ phi_deg, gamma_pcf, H_ft, hw_ft, c_psf }) => {
      const phi = phi_deg * Math.PI / 180;
      const Ka = Math.pow(Math.tan(Math.PI / 4 - phi / 2), 2);
      const Kp = Math.pow(Math.tan(Math.PI / 4 + phi / 2), 2);
      const Pa_soil = 0.5 * Ka * gamma_pcf * H_ft * H_ft - 2 * c_psf * Math.sqrt(Ka) * H_ft;
      const hw_eff = Math.max(0, H_ft - hw_ft);
      const Pw = hw_eff > 0 ? 0.5 * 62.4 * hw_eff * hw_eff : 0;
      const Pa_total = Pa_soil + Pw;
      const Pp_soil = 0.5 * Kp * gamma_pcf * H_ft * H_ft + 2 * c_psf * Math.sqrt(Kp) * H_ft;
      return [
        { label: "Active Pressure Coefficient (Ka)", value: Ka.toFixed(4), unit: "", highlight: true },
        { label: "Passive Pressure Coefficient (Kp)", value: Kp.toFixed(4), unit: "" },
        { label: "Active Earth Force (Pa, soil)", value: Pa_soil.toFixed(0), unit: "lb/ft of wall" },
        { label: "Hydrostatic Force (Pw)", value: Pw.toFixed(0), unit: "lb/ft of wall" },
        { label: "Total Active Force (Pa + Pw)", value: Pa_total.toFixed(0), unit: "lb/ft of wall", highlight: true },
        { label: "Passive Resistance (Pp)", value: Pp_soil.toFixed(0), unit: "lb/ft of wall" },
        { label: "Active Pressure at Base (σa)", value: (Ka * gamma_pcf * H_ft).toFixed(0), unit: "psf" },
      ];
    },
  },
  {
    id: "settlement-elastic",
    label: "Immediate (Elastic) Settlement",
    discipline: "Geotechnical / Civil",
    standard: "Terzaghi & Peck / Bowles (1996) / ASCE 7-22",
    description: "Estimates immediate elastic settlement of a flexible rectangular footing on a homogeneous soil layer. Uses the Steinbrenner (1934) approximation with influence factors for the footing aspect ratio and depth. Returns expected settlement under the net applied pressure.",
    why: "Differential settlement causes structural cracking, equipment misalignment, and piping failures. For sensitive nuclear facility equipment, process vessels, and large equipment pads, the settlement calculation is a required deliverable in the geotechnical report to demonstrate compliance with equipment tolerances.",
    fields: [
      { id: "q_psf",   label: "Net Applied Bearing Pressure (q)", unit: "psf", defaultVal: 2000, min: 1, max: 50000, step: 10 },
      { id: "B_ft",    label: "Footing Width (B)", unit: "ft", defaultVal: 5, min: 0.5, max: 200, step: 0.5 },
      { id: "L_ft",    label: "Footing Length (L)", unit: "ft", defaultVal: 8, min: 0.5, max: 500, step: 0.5 },
      { id: "E_psf",   label: "Soil Modulus of Elasticity (Es)", unit: "psf", defaultVal: 200000, min: 500, max: 50000000, step: 100 },
      { id: "nu",      label: "Poisson's Ratio (ν, clay≈0.45, sand≈0.3)", unit: "", defaultVal: 0.35, min: 0.1, max: 0.5, step: 0.01 },
    ],
    compute: ({ q_psf, B_ft, L_ft, E_psf, nu }) => {
      const m = L_ft / B_ft;
      const A1 = Math.PI / 2 * (Math.log((m * Math.sqrt(1 + m * m + 1)) / (m + Math.sqrt(m * m + 1) + 1)) + m * Math.log((Math.sqrt(1 + m * m) + 1) / (m * (Math.sqrt(1 + m * m) - 1) + 1)));
      const Iw = (1 - nu * nu) * Math.abs(A1);
      const delta_ft = q_psf * B_ft * Iw / E_psf;
      const delta_in = delta_ft * 12;
      const delta_mm = delta_ft * 304.8;
      const allow_in = B_ft <= 4 ? 0.75 : 1.0;
      return [
        { label: "L/B Ratio", value: m.toFixed(2), unit: "" },
        { label: "Influence Factor (Iw)", value: Iw.toFixed(4), unit: "" },
        { label: "Estimated Immediate Settlement", value: delta_in.toFixed(3), unit: "inches", highlight: true },
        { label: "Estimated Immediate Settlement", value: delta_mm.toFixed(1), unit: "mm" },
        { label: "Typical Allowable Settlement", value: allow_in.toFixed(2), unit: "inches (IBC reference)" },
        { label: "Settlement Check", value: delta_in <= allow_in ? "WITHIN typical limit" : "EXCEEDS typical limit — review", unit: "", highlight: true },
      ];
    },
  },
  {
    id: "concrete-fcr",
    label: "Concrete Required Strength (f'cr) — ACI 318",
    discipline: "Geotechnical / Concrete",
    standard: "ACI 318-19 §26.4.3 / ACI 301-16",
    description: "Calculates the required average compressive strength (f'cr) from the specified design strength (f'c) per ACI 318-19 §26.4.3. Accounts for sample standard deviation from prior production records to ensure statistical compliance — concrete mix designs must target f'cr, not f'c, to reliably meet the specified design strength.",
    why: "ACI 318 §26.4.3 requires concrete to be proportioned to achieve f'cr, which is higher than f'c to provide statistical assurance that no more than 1-in-100 strength tests fall below f'c. This calculation is required on all concrete mix design submittals and construction control records for structural concrete.",
    fields: [
      { id: "fc_psi",  label: "Specified Design Strength (f'c)", unit: "psi", defaultVal: 4000, min: 2500, max: 10000, step: 100 },
      { id: "ss_psi",  label: "Sample Std Deviation (s, from 30+ tests; 0 = no data)", unit: "psi", defaultVal: 400, min: 0, max: 2000, step: 10 },
    ],
    compute: ({ fc_psi, ss_psi }) => {
      let fcr: number;
      let method: string;
      if (ss_psi === 0) {
        fcr = fc_psi <= 3000 ? fc_psi + 1000 : fc_psi <= 5000 ? fc_psi + 1200 : fc_psi + 1400;
        method = "No prior data — ACI Table 26.4.3.1(b)";
      } else {
        const fcr1 = fc_psi + 1.34 * ss_psi;
        const fcr2 = fc_psi <= 5000 ? fc_psi + 2.33 * ss_psi - 500 : 0.9 * fc_psi + 2.33 * ss_psi;
        fcr = Math.max(fcr1, fcr2);
        method = "Prior data available — ACI 318-19 §26.4.3.1(a)";
      }
      return [
        { label: "Specified f'c", value: fc_psi.toFixed(0), unit: "psi" },
        { label: "Method Applied", value: method, unit: "" },
        { label: "Required Average Strength (f'cr)", value: fcr.toFixed(0), unit: "psi", highlight: true },
        { label: "Mix Design Overage (f'cr − f'c)", value: (fcr - fc_psi).toFixed(0), unit: "psi" },
        { label: "f'cr (MPa equivalent)", value: (fcr / 145.038).toFixed(1), unit: "MPa" },
      ];
    },
  },
  {
    id: "water-cement-ratio",
    label: "Water-Cement Ratio → Concrete Strength",
    discipline: "Geotechnical / Concrete",
    standard: "ACI 211.1-91 / ACI 318-19 Table 19.3.3 / ASTM C150",
    description: "Estimates concrete 28-day compressive strength from the water-to-cement ratio using the Abrams (1919) law and ACI 318 Table 19.3.3 target values. Also calculates the maximum w/cm allowed for durability exposure categories (ACI 318 Table 19.3.2) and verifies the mix design meets both strength and durability requirements.",
    why: "The w/cm ratio controls both strength and durability. For nuclear facility concrete, wastewater treatment structures, buried vault concrete, and contaminated area slabs, ACI 318 Table 19.3.2 sets strict w/cm limits based on exposure class — this calculation documents both the strength and durability compliance basis.",
    fields: [
      { id: "wc",      label: "Water-Cement Ratio (w/cm)", unit: "", defaultVal: 0.45, min: 0.25, max: 0.80, step: 0.01 },
      { id: "exp_cat", label: "Durability Exposure Category (1=interior/dry, 2=moderate, 3=severe, 4=very severe)", unit: "", defaultVal: 2, min: 1, max: 4, step: 1 },
    ],
    compute: ({ wc, exp_cat }) => {
      const fc_abrams = Math.round(14000 * Math.pow(0.5 / wc, 2.5));
      const wc_limits: Record<number, [number, string]> = {
        1: [0.60, "Exposure Class F0/S0/W0/C0 — interior or protected"],
        2: [0.50, "Exposure Class F1/S1/W1 — moderate (deicing chemicals)"],
        3: [0.45, "Exposure Class F2/S2/W2/C1 — severe"],
        4: [0.40, "Exposure Class F3/S3/W3/C2 — very severe / marine"],
      };
      const [max_wc, exp_label] = wc_limits[exp_cat] ?? [0.50, "Unknown"];
      const ok = wc <= max_wc;
      return [
        { label: "Estimated 28-day f'c (Abrams Law)", value: fc_abrams.toFixed(0), unit: "psi", highlight: true },
        { label: "Estimated f'c", value: (fc_abrams / 145.038).toFixed(1), unit: "MPa" },
        { label: "Exposure Category", value: exp_label, unit: "" },
        { label: "Max Allowable w/cm (ACI 318 Table 19.3.2)", value: max_wc.toFixed(2), unit: "" },
        { label: "Durability Check", value: ok ? `PASS — w/cm ${wc} ≤ ${max_wc}` : `FAIL — w/cm ${wc} exceeds ${max_wc} max`, unit: "", highlight: true },
      ];
    },
  },
  {
    id: "soil-compaction",
    label: "Soil Compaction — Proctor & Field Density Check",
    discipline: "Geotechnical / Civil",
    standard: "ASTM D1557 (Modified Proctor) / ASTM D6938 / AASHTO T-180",
    description: "Verifies field compaction against the laboratory Proctor maximum dry density. Calculates percent compaction, air void ratio, and checks against the specified compaction requirement (typically 90–95% Modified Proctor for structural fills). Converts field unit weight and moisture to dry density.",
    why: "Compaction testing and documentation is required for all structural fill placement on construction and D&D sites — backfill over buried tanks, gravel pads, road base, and nuclear facility floor slabs. Substandard compaction leads to settlement, liquefaction risk, and loss of bearing capacity.",
    fields: [
      { id: "gamma_lab_pcf", label: "Lab Max Dry Density (γd,max)", unit: "pcf", defaultVal: 122, min: 80, max: 160, step: 0.1 },
      { id: "field_wet_pcf", label: "Field Wet Unit Weight", unit: "pcf", defaultVal: 132, min: 80, max: 175, step: 0.1 },
      { id: "field_mc_pct",  label: "Field Moisture Content", unit: "% (by dry weight)", defaultVal: 9.5, min: 0, max: 40, step: 0.1 },
      { id: "req_pct",       label: "Specified Compaction Requirement", unit: "%", defaultVal: 95, min: 80, max: 100, step: 0.5 },
      { id: "Gs",            label: "Specific Gravity of Solids (Gs)", unit: "", defaultVal: 2.70, min: 2.40, max: 3.0, step: 0.01 },
    ],
    compute: ({ gamma_lab_pcf, field_wet_pcf, field_mc_pct, req_pct, Gs }) => {
      const w = field_mc_pct / 100;
      const gamma_d_field = field_wet_pcf / (1 + w);
      const compaction_pct = (gamma_d_field / gamma_lab_pcf) * 100;
      const gamma_w = 62.4;
      const e = (Gs * gamma_w / gamma_d_field) - 1;
      const n_pct = e / (1 + e) * 100;
      const S_pct = (w * Gs / e) * 100;
      const pass = compaction_pct >= req_pct;
      return [
        { label: "Field Dry Unit Weight", value: gamma_d_field.toFixed(2), unit: "pcf", highlight: true },
        { label: "Percent Compaction", value: compaction_pct.toFixed(1), unit: "%", highlight: true },
        { label: `Compaction Spec Check (≥${req_pct}%)`, value: pass ? "PASS" : "FAIL — recompact required", unit: "", highlight: true },
        { label: "Void Ratio (e)", value: e.toFixed(3), unit: "" },
        { label: "Porosity (n)", value: n_pct.toFixed(1), unit: "%" },
        { label: "Degree of Saturation (S)", value: S_pct.toFixed(1), unit: "%" },
      ];
    },
  },
];

/* ─── Types ─────────────────────────────────────────────────────────────────── */
type CalcBlock = {
  id: number;
  calcId: string;
  values: Record<string, number>;
  result: OutputRow[] | null;
  note: string;
  collapsed: boolean;
};

let nextBlockId = 1;

function makeBlock(calcId = CALCS[0].id): CalcBlock {
  const def = CALCS.find(c => c.id === calcId)!;
  const values: Record<string, number> = {};
  def.fields.forEach(f => { values[f.id] = f.defaultVal; });
  return { id: nextBlockId++, calcId, values, result: null, note: "", collapsed: false };
}

/* ─── Component ──────────────────────────────────────────────────────────── */
export default function ReportBuilder() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [projName, setProjName] = useState("");
  const [engineer, setEngineer] = useState("");
  const [client, setClient] = useState("");
  const [docNum, setDocNum] = useState("");
  const [rev, setRev] = useState("0");
  const [projDate, setProjDate] = useState(new Date().toISOString().slice(0, 10));
  const [blocks, setBlocks] = useState<CalcBlock[]>([makeBlock()]);

  const addBlock = () => setBlocks(b => [...b, makeBlock()]);
  const removeBlock = (id: number) => setBlocks(b => b.filter(x => x.id !== id));
  const toggleCollapse = (id: number) => setBlocks(b => b.map(x => x.id === id ? { ...x, collapsed: !x.collapsed } : x));
  const updateBlock = (id: number, patch: Partial<CalcBlock>) => setBlocks(b => b.map(x => x.id === id ? { ...x, ...patch } : x));

  const runCalc = (block: CalcBlock) => {
    const def = CALCS.find(c => c.id === block.calcId);
    if (!def) return;
    const result = def.compute(block.values);
    updateBlock(block.id, { result, collapsed: false });
  };

  const runAll = () => {
    setBlocks(b => b.map(block => {
      const def = CALCS.find(c => c.id === block.calcId);
      if (!def) return block;
      return { ...block, result: def.compute(block.values), collapsed: false };
    }));
  };

  const allComputed = blocks.every(b => b.result !== null);

  return (
    <>
      <SiteMeta
        title="Multi-Calc Engineering Report Builder | Kojie.works"
        description="Build professional multi-discipline engineering calculation reports with printable output. Select from 46 built-in calculators across Electrical, Nuclear/Radiological, Piping, HVAC, Structural, Instrumentation, Geotechnical, Concrete, EVM, and more — enter inputs and generate a formatted report."
        canonical={canonical}
      />

      <div className="min-h-screen bg-background py-10 px-4 print:py-0 print:px-0">
        <div className="max-w-5xl mx-auto">

          {/* Header — hidden on print */}
          <div className="mb-8 print:hidden">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-center">
                <FileText className="w-5 h-5 text-primary" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-bold font-display">Engineering Report Builder</h1>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-primary/20 border border-primary/40 text-primary uppercase tracking-wider">Pro</span>
                </div>
                <p className="text-sm text-muted-foreground">Build a multi-discipline calculation report · print or export as PDF</p>
              </div>
            </div>

            {/* Step indicator */}
            <div className="flex items-center gap-2 mt-5">
              {([1, 2, 3] as const).map((s, i) => (
                <div key={s} className="flex items-center gap-2">
                  <button
                    onClick={() => setStep(s)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-colors ${step === s ? "bg-primary/20 text-primary border border-primary/40" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs ${step === s ? "bg-primary text-background" : "bg-muted text-muted-foreground"}`}>{s}</span>
                    {s === 1 ? "Project Info" : s === 2 ? "Calculations" : "Preview & Export"}
                  </button>
                  {i < 2 && <ArrowRight className="w-3 h-3 text-muted-foreground" />}
                </div>
              ))}
            </div>
          </div>

          {/* ── Step 1: Project Info ── */}
          {step === 1 && (
            <div className="bg-card border border-border rounded-xl p-6">
              <h2 className="font-semibold font-mono text-sm uppercase tracking-wider text-muted-foreground mb-5">Project Information</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {[
                  { id: "projName", label: "Project Name", val: projName, set: setProjName, placeholder: "e.g. Nuclear Decommissioning — Building 18" },
                  { id: "client",  label: "Client / Owner", val: client, set: setClient, placeholder: "e.g. DOE / NRC" },
                  { id: "engineer",label: "Prepared By", val: engineer, set: setEngineer, placeholder: "Engineer name / PE stamp" },
                  { id: "docNum",  label: "Document Number", val: docNum, set: setDocNum, placeholder: "e.g. CALC-2025-001" },
                  { id: "rev",     label: "Revision", val: rev, set: setRev, placeholder: "0" },
                  { id: "date",    label: "Date", val: projDate, set: setProjDate, placeholder: "2025-01-01", type: "date" },
                ].map(f => (
                  <div key={f.id}>
                    <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1 block">{f.label}</label>
                    <input
                      type={(f as any).type ?? "text"}
                      className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm"
                      placeholder={f.placeholder}
                      value={f.val}
                      onChange={e => f.set(e.target.value)}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-6 flex justify-end">
                <button
                  onClick={() => setStep(2)}
                  disabled={!projName}
                  className="flex items-center gap-2 bg-primary text-background font-bold px-5 py-2.5 rounded-xl hover:bg-primary/90 transition-colors text-sm disabled:opacity-50"
                >
                  Next: Add Calculations <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* ── Step 2: Calc Blocks ── */}
          {step === 2 && (
            <div className="space-y-4">

              {/* Guidance banner */}
              <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 flex gap-3">
                <Zap className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div className="text-sm">
                  <span className="font-semibold text-foreground">Add one or more calculation blocks below.</span>
                  <span className="text-muted-foreground"> Select a calculator from the dropdown, enter your values, then click <strong>Calculate</strong>. When all blocks are computed, proceed to Preview to generate a print-ready report with your project header and PE stamp line.</span>
                  <div className="mt-1.5 text-xs text-muted-foreground/80">
                    <BookOpen className="w-3 h-3 inline mr-1" />
                    Each calculator shows a <strong>Why this matters</strong> note explaining the code basis and when it applies — especially useful for nuclear D&D and DOE project deliverables.
                  </div>
                </div>
              </div>

              {blocks.map((block, idx) => {
                const def = CALCS.find(c => c.id === block.calcId)!;
                return (
                  <div key={block.id} className="bg-card border border-border rounded-xl overflow-hidden">
                    <div className="flex items-center justify-between px-5 py-3 border-b border-border">
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-mono text-muted-foreground w-5 text-right">{idx + 1}</span>
                        <select
                          className="bg-background border border-border rounded-lg px-2 py-1.5 text-sm font-medium"
                          value={block.calcId}
                          onChange={e => {
                            const def = CALCS.find(c => c.id === e.target.value)!;
                            const values: Record<string, number> = {};
                            def.fields.forEach(f => { values[f.id] = f.defaultVal; });
                            updateBlock(block.id, { calcId: e.target.value, values, result: null });
                          }}
                        >
                          {CALCS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                        </select>
                        <span className="text-xs text-muted-foreground hidden sm:inline">{def.discipline} · {def.standard}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {block.result && <CheckCircle2 className="w-4 h-4 text-green-400" />}
                        <button onClick={() => toggleCollapse(block.id)} className="text-muted-foreground hover:text-foreground p-1">
                          {block.collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                        </button>
                        <button onClick={() => removeBlock(block.id)} className="text-muted-foreground hover:text-red-400 p-1">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {!block.collapsed && (
                      <div className="p-5">

                        {/* Calculator description + why */}
                        <div className="mb-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="bg-muted/10 border border-border/60 rounded-lg p-3 text-xs text-muted-foreground leading-relaxed">
                            <div className="flex items-center gap-1.5 mb-1">
                              <Info className="w-3 h-3 text-muted-foreground/70 shrink-0" />
                              <span className="font-semibold text-foreground/80 uppercase tracking-wide text-[10px]">What this calculates</span>
                            </div>
                            {def.description}
                          </div>
                          <div className="bg-primary/5 border border-primary/20 rounded-lg p-3 text-xs text-muted-foreground leading-relaxed">
                            <div className="flex items-center gap-1.5 mb-1">
                              <Zap className="w-3 h-3 text-primary shrink-0" />
                              <span className="font-semibold text-primary uppercase tracking-wide text-[10px]">Why this matters</span>
                            </div>
                            {def.why}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-4">
                          {def.fields.map(f => (
                            <div key={f.id}>
                              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1 block">
                                {f.label} {f.unit && <span className="text-muted-foreground/60">({f.unit})</span>}
                              </label>
                              <input
                                type="number"
                                value={block.values[f.id] ?? f.defaultVal}
                                min={f.min} max={f.max} step={f.step}
                                onChange={e => updateBlock(block.id, { values: { ...block.values, [f.id]: parseFloat(e.target.value) }, result: null })}
                                className="w-full bg-background border border-border rounded-lg px-2.5 py-2 text-sm font-mono"
                              />
                            </div>
                          ))}
                        </div>

                        <div className="mb-3">
                          <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1 block">Engineer Note (optional)</label>
                          <input
                            type="text"
                            placeholder="Purpose of this calculation..."
                            value={block.note}
                            onChange={e => updateBlock(block.id, { note: e.target.value })}
                            className="w-full bg-background border border-border rounded-lg px-2.5 py-2 text-sm"
                          />
                        </div>

                        <div className="flex gap-2">
                          <button
                            onClick={() => runCalc(block)}
                            className="bg-primary text-background font-bold px-4 py-2 rounded-lg text-sm hover:bg-primary/90 transition-colors"
                          >
                            Calculate
                          </button>
                        </div>

                        {block.result && (
                          <div className="mt-4 border border-border rounded-xl overflow-hidden">
                            <table className="w-full text-sm">
                              <tbody>
                                {block.result.map((row, i) => (
                                  <tr key={i} className={`border-b border-border/50 ${row.highlight ? "bg-primary/5" : ""}`}>
                                    <td className="px-4 py-2 text-muted-foreground">{row.label}</td>
                                    <td className={`px-4 py-2 font-mono font-bold text-right ${row.highlight ? "text-primary" : ""}`}>
                                      {row.value}
                                    </td>
                                    <td className="px-4 py-2 text-xs text-muted-foreground text-right">{row.unit}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="flex gap-3">
                <button onClick={addBlock} className="flex items-center gap-2 border border-dashed border-border rounded-xl px-4 py-2.5 text-sm text-muted-foreground hover:text-foreground hover:border-border/80 transition-colors">
                  <Plus className="w-4 h-4" /> Add Calculation
                </button>
                <button onClick={runAll} className="flex items-center gap-2 bg-primary/10 border border-primary/30 rounded-xl px-4 py-2.5 text-sm text-primary font-bold hover:bg-primary/20 transition-colors">
                  <CheckCircle2 className="w-4 h-4" /> Calculate All
                </button>
              </div>

              <div className="flex justify-between mt-4">
                <button onClick={() => setStep(1)} className="text-sm text-muted-foreground hover:text-foreground transition-colors">← Back</button>
                <button
                  onClick={() => setStep(3)}
                  disabled={!allComputed}
                  className="flex items-center gap-2 bg-primary text-background font-bold px-5 py-2.5 rounded-xl hover:bg-primary/90 transition-colors text-sm disabled:opacity-50"
                >
                  Preview Report <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* ── Step 3: Print Preview ── */}
          {step === 3 && (
            <div>
              <div className="flex gap-3 mb-6 print:hidden items-center">
                <button onClick={() => setStep(2)} className="text-sm text-muted-foreground hover:text-foreground transition-colors">← Back to Calculations</button>
                <DownloadGate
                  onProceed={() => window.print()}
                  label="Print / Export PDF"
                  className="flex items-center gap-2 bg-primary text-background font-bold px-5 py-2.5 rounded-xl hover:bg-primary/90 transition-colors text-sm ml-auto disabled:opacity-60"
                >
                  <Printer className="w-4 h-4" /> Print / Export PDF
                </DownloadGate>
              </div>

              {/* PRINTABLE REPORT */}
              <div className="bg-white text-gray-900 rounded-xl border border-border p-8 print:rounded-none print:border-none print:p-6 print:shadow-none font-sans">

                {/* Title block */}
                <div className="border-b-2 border-gray-900 pb-4 mb-6">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-widest text-gray-500 mb-1">Engineering Calculation</div>
                      <h1 className="text-xl font-bold text-gray-900">{projName || "Engineering Calculation Report"}</h1>
                      {client && <p className="text-sm text-gray-600 mt-1">Client / Owner: {client}</p>}
                    </div>
                    <div className="text-right text-sm text-gray-600 space-y-0.5">
                      {docNum && <div><span className="font-bold">Doc. No.:</span> {docNum}</div>}
                      <div><span className="font-bold">Rev.:</span> {rev}</div>
                      <div><span className="font-bold">Date:</span> {projDate}</div>
                      {engineer && <div><span className="font-bold">Prepared by:</span> {engineer}</div>}
                    </div>
                  </div>
                </div>

                {/* Table of contents */}
                <div className="mb-8">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-gray-500 border-b border-gray-200 pb-1 mb-3">Contents</h2>
                  <ol className="space-y-1">
                    {blocks.map((block, i) => {
                      const def = CALCS.find(c => c.id === block.calcId)!;
                      return (
                        <li key={block.id} className="text-sm flex gap-3">
                          <span className="text-gray-400 w-5 text-right">{i + 1}.</span>
                          <span>{def.label}</span>
                          <span className="text-gray-400 text-xs ml-auto">{def.discipline}</span>
                        </li>
                      );
                    })}
                  </ol>
                </div>

                {/* Calc blocks */}
                {blocks.map((block, idx) => {
                  const def = CALCS.find(c => c.id === block.calcId)!;
                  return (
                    <div key={block.id} className="mb-8 break-inside-avoid">
                      <div className="flex items-baseline gap-3 border-b border-gray-300 pb-1 mb-3">
                        <span className="text-sm font-bold text-gray-400">{idx + 1}</span>
                        <h3 className="font-bold text-gray-900">{def.label}</h3>
                        <span className="text-xs text-gray-400 ml-auto">{def.standard}</span>
                      </div>

                      {block.note && <p className="text-sm text-gray-600 italic mb-3">Purpose: {block.note}</p>}

                      <div className="grid grid-cols-2 gap-x-8 gap-y-1 mb-4">
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Inputs</p>
                          {def.fields.map(f => (
                            <div key={f.id} className="flex justify-between text-sm border-b border-gray-100 py-1">
                              <span className="text-gray-600">{f.label}</span>
                              <span className="font-mono font-medium">{block.values[f.id]} {f.unit}</span>
                            </div>
                          ))}
                        </div>
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Results</p>
                          {block.result?.map((row, i) => (
                            <div key={i} className={`flex justify-between text-sm border-b border-gray-100 py-1 ${row.highlight ? "font-bold" : ""}`}>
                              <span className={row.highlight ? "text-gray-900" : "text-gray-600"}>{row.label}</span>
                              <span className={`font-mono ${row.highlight ? "text-gray-900" : ""}`}>{row.value} {row.unit}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Footer */}
                <div className="border-t-2 border-gray-300 pt-4 mt-8 text-xs text-gray-400 flex justify-between">
                  <span>Generated by Kojie.works Engineering Calculators — kojie.works</span>
                  <span>{new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</span>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>
    </>
  );
}
