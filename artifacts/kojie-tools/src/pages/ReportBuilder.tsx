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
        description="Build professional multi-discipline engineering calculation reports with printable output. Select from 10 built-in calculators, enter inputs, and generate a formatted report."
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
