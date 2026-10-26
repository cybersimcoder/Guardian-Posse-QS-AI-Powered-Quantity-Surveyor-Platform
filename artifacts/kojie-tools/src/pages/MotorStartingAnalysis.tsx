import { useState, useMemo } from "react";
import { Zap, ChevronDown, ChevronUp, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import ChartExportPanel from "@/components/ChartExportPanel";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ReferenceLine, ResponsiveContainer,
} from "recharts";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

// ─── Motor Starting Analysis — NEMA / IEC ──────────────────────────────────
// Locked Rotor Current (LRA), voltage dip during DOL start,
// starting torque estimate, acceleration time, and alternative starting methods

// NEMA Code Letters (NEC Table 430.7(B)) — kVA/HP at locked rotor
const NEMA_CODES = [
  { code: "A", kvaHP: 3.15, label: "A — ≤3.15 kVA/HP" },
  { code: "B", kvaHP: 3.55, label: "B — 3.15–3.55 kVA/HP" },
  { code: "C", kvaHP: 4.0,  label: "C — 3.55–4.0 kVA/HP" },
  { code: "D", kvaHP: 4.5,  label: "D — 4.0–4.5 kVA/HP (high-slip)" },
  { code: "E", kvaHP: 5.0,  label: "E — 4.5–5.0 kVA/HP" },
  { code: "F", kvaHP: 5.6,  label: "F — 5.0–5.6 kVA/HP" },
  { code: "G", kvaHP: 6.3,  label: "G — 5.6–6.3 kVA/HP" },
  { code: "H", kvaHP: 7.1,  label: "H — 6.3–7.1 kVA/HP (common NEMA design B)" },
  { code: "J", kvaHP: 8.0,  label: "J — 7.1–8.0 kVA/HP" },
  { code: "K", kvaHP: 9.0,  label: "K — 8.0–9.0 kVA/HP" },
  { code: "L", kvaHP: 10.0, label: "L — 9.0–10.0 kVA/HP" },
  { code: "M", kvaHP: 11.2, label: "M — 10.0–11.2 kVA/HP" },
  { code: "N", kvaHP: 12.5, label: "N — 11.2–12.5 kVA/HP (MV motors)" },
];

// Starting methods and their current/torque reduction factors
const STARTING_METHODS = [
  { key: "DOL",    label: "Direct-On-Line (DOL / full-voltage)",     Ifactor: 1.00, Tfactor: 1.00, note: "Full starting current and torque. Simplest, causes maximum voltage dip." },
  { key: "SD",     label: "Star-Delta (wye-delta) — open transition", Ifactor: 0.33, Tfactor: 0.33, note: "Current and torque reduced to 1/3. Suitable for low starting torque loads (fans, pumps). Transition transient possible." },
  { key: "AT65",   label: "Autotransformer — 65% tap",               Ifactor: 0.42, Tfactor: 0.42, note: "Current reduced to 42% (0.65²). Closed transition version eliminates switching transient." },
  { key: "AT80",   label: "Autotransformer — 80% tap",               Ifactor: 0.64, Tfactor: 0.64, note: "Current reduced to 64% (0.80²). Higher starting torque than 65% tap." },
  { key: "SS",     label: "Soft Starter (electronic)",               Ifactor: 0.30, Tfactor: 0.40, note: "Typically 2–3× FLA starting current ramp. Adjustable. Eliminates transients. Best for conveyors, compressors." },
  { key: "VFD",    label: "VFD / Variable Frequency Drive",          Ifactor: 1.00, Tfactor: 1.00, note: "Draws FLA during ramp-up — voltage dip is minimal (drawn from DC bus). Eliminates starting current spike entirely at the motor terminals." },
  { key: "WR",     label: "Wound-Rotor (external resistance)",       Ifactor: 0.50, Tfactor: 0.70, note: "Resistance in rotor circuit limits starting current while maintaining high starting torque. Suited for high-inertia loads." },
];

// System impedance from transformer kVA, %Z, and cable
function systemImpedance_pu(xfmrKVA: number, xfmrZ_pct: number, sysBase_kVA: number): number {
  // Zxfmr(pu on motor base) = (xfmrZ_pct/100) × (sysBase_kVA / xfmrKVA)
  return (xfmrZ_pct / 100) * (sysBase_kVA / xfmrKVA);
}

// Voltage dip during starting: V_dip = Z_motor_start / (Z_sys + Z_motor_start)
function voltageDip(I_start_pu: number, Z_sys_pu: number): number {
  // V_remaining = 1 / (1 + I_start_pu × Z_sys_pu)  (simplified)
  const V_rem = 1 / (1 + I_start_pu * Z_sys_pu);
  return (1 - V_rem) * 100; // percentage dip
}

// Acceleration time estimate: t = (WK² × ΔN) / (308 × T_avg)  [NEMA MG1-12.43]
// WK² = moment of inertia (lb·ft²), ΔN = speed change (RPM), T_avg = average accelerating torque (lb·ft)
function accelTime(WK2: number, N_rated: number, T_avg_lbft: number): number {
  if (T_avg_lbft <= 0 || N_rated <= 0) return 0;
  return (WK2 * N_rated) / (308 * T_avg_lbft);
}

const VOLTAGES = [
  { v: 208,   label: "208 V" }, { v: 230,   label: "230 V" },
  { v: 460,   label: "460 V" }, { v: 480,   label: "480 V" },
  { v: 575,   label: "575 V" }, { v: 2300,  label: "2,300 V" },
  { v: 4000,  label: "4,000 V" }, { v: 4160,  label: "4,160 V" },
  { v: 6600,  label: "6,600 V" }, { v: 13200, label: "13,200 V" },
];

const MOTOR_HP_SIZES = [1,2,3,5,7.5,10,15,20,25,30,40,50,60,75,100,125,150,200,250,300,350,400,500,600,700,800,1000,1250,1500,2000];

export default function MotorStartingAnalysis() {
  const [hp,       setHp]       = useState("100");
  const [voltV,    setVoltV]    = useState("460");
  const [customV,  setCustomV]  = useState("");
  const [phases,   setPhases]   = useState<1 | 3>(3);
  const [pf,       setPf]       = useState("0.85");     // full-load power factor
  const [effPct,   setEffPct]   = useState("92");       // motor efficiency %
  const [nemaCode, setNemaCode] = useState("H");        // NEMA code letter
  const [method,   setMethod]   = useState("DOL");
  const [xfmrKVA,  setXfmrKVA] = useState("500");
  const [xfmrZ,    setXfmrZ]   = useState("5.75");     // %Z
  const [cableZ,   setCableZ]   = useState("0.5");      // cable impedance % on motor base
  const [WK2,      setWK2]      = useState("");          // lb·ft² (optional)
  const [showRef,  setShowRef]  = useState(false);

  const HP   = parseFloat(hp)    || 0;
  const V    = parseFloat(voltV) || parseFloat(customV) || 460;
  const code = NEMA_CODES.find(c => c.code === nemaCode)!;
  const meth = STARTING_METHODS.find(m => m.key === method)!;

  const r = useMemo(() => {
    if (HP <= 0 || V <= 0) return null;
    const pfN   = parseFloat(pf)    || 0.85;
    const effN  = (parseFloat(effPct) || 92) / 100;
    const n     = phases;

    // Full-load current (FLA)
    const FLA = n === 3
      ? (HP * 746) / (Math.sqrt(3) * V * pfN * effN)
      : (HP * 746) / (V * pfN * effN);

    // Locked rotor kVA and LRA
    const LR_kVA = code.kvaHP * HP;
    const LRA    = n === 3
      ? (LR_kVA * 1000) / (Math.sqrt(3) * V)
      : (LR_kVA * 1000) / V;
    const LRA_FLA_ratio = FLA > 0 ? LRA / FLA : 0;

    // Starting method adjusted current
    const I_start    = LRA * meth.Ifactor;
    const I_start_FLA = FLA > 0 ? I_start / FLA : 0;

    // System impedance (pu on motor kVA base)
    const motorKVA = n === 3
      ? (HP * 0.7457) / effN  // kW → kVA approx
      : (HP * 0.7457) / effN;

    const xKVA = parseFloat(xfmrKVA) || 1000;
    const xZ   = parseFloat(xfmrZ)   || 5.75;
    const zCab = (parseFloat(cableZ) || 0) / 100;

    const Zsys_pu = systemImpedance_pu(xKVA, xZ, motorKVA) + zCab;

    // LRA in pu on motor kVA base
    const LRA_pu = FLA > 0 ? LRA / FLA : 6;
    const Istart_pu = LRA_pu * meth.Ifactor;

    const dip_pct    = voltageDip(Istart_pu, Zsys_pu);
    const V_dip      = V * (1 - dip_pct/100);

    // Starting torque (NEMA: at locked rotor, torque ∝ Istart²)
    // Rated torque = HP × 5252 / RPM (for 1800 RPM as default)
    const RPM_rated   = 1800;
    const T_rated_lbft = (HP * 5252) / RPM_rated;
    const T_start_lbft = T_rated_lbft * meth.Tfactor * 1.5; // approx LR torque ≈ 1.5× rated for NEMA B

    // Acceleration time (if WK² given)
    const WK2n = parseFloat(WK2);
    const T_avg = T_start_lbft - T_rated_lbft; // average accelerating torque
    const tAccel = WK2n > 0 && T_avg > 0 ? accelTime(WK2n, RPM_rated, T_avg) : null;

    // Starting kVA (from utility)
    const startKVA = n === 3
      ? (Math.sqrt(3) * V * I_start) / 1000
      : (V * I_start) / 1000;

    const dipOK = dip_pct < 10; // typical utility limit 10% for industrial

    return { FLA, LRA, LRA_FLA_ratio, I_start, I_start_FLA, dip_pct, V_dip, startKVA, T_start_lbft, T_rated_lbft, tAccel, dipOK, Zsys_pu };
  }, [HP, V, pf, effPct, phases, code, meth, xfmrKVA, xfmrZ, cableZ, WK2]);

  // Chart: Starting current (% FLA) vs % speed — all methods compared
  const motorChartData = useMemo(() => {
    if (!r || r.FLA <= 0 || r.LRA <= 0) return [];
    const lraRatio = r.LRA_FLA_ratio;
    const speeds = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100];
    return speeds.map(spd => {
      const row: Record<string, number> = { speed_pct: spd };
      STARTING_METHODS.forEach(m => {
        const I_start_ratio = lraRatio * m.Ifactor; // ratio relative to FLA
        const factor = m.key === "VFD" ? 1.0 : 1.0; // VFD draws FLA at ramp (from DC bus)
        if (m.key === "VFD") {
          row[m.key] = 100; // VFD presents ~FLA at all speeds
        } else {
          // Empirical induction motor shape: current drops from I_start to FLA as speed increases
          const t = spd / 100;
          const I_pct = (1 + (I_start_ratio - 1) * Math.pow(1 - t, 0.85)) * 100;
          row[m.key] = parseFloat(I_pct.toFixed(1));
        }
        void factor;
      });
      return row;
    });
  }, [r]);

  const motorStructured = useMemo(() => {
    if (!r) return {};
    return {
      calculator: "motor-starting-current-vs-speed",
      standard: "NEMA MG1 / NEC 430.7(B) / IEEE 141",
      generated: new Date().toISOString(),
      inputs: {
        hp: HP, voltage_V: V, phases, nema_code: nemaCode,
        fla_A: r.FLA.toFixed(2), lra_A: r.LRA.toFixed(2),
        lra_fla_ratio: r.LRA_FLA_ratio.toFixed(2),
        selected_method: meth.key,
      },
      results: {
        starting_current_A: r.I_start.toFixed(2),
        voltage_dip_pct: r.dip_pct.toFixed(1),
        starting_kVA: r.startKVA.toFixed(1),
      },
      chart: {
        xAxis: { key: "speed_pct", label: "% Synchronous Speed" },
        yAxis: { label: "Current (% of FLA)" },
        series: STARTING_METHODS.map((m, i) => ({
          key: m.key,
          label: m.label.split(" —")[0],
          color: ["#ef4444","#22c55e","#3b82f6","#06b6d4","#a855f7","#f97316","#eab308"][i] ?? "#888",
        })),
        data: motorChartData,
      },
    };
  }, [r, HP, V, phases, nemaCode, meth, motorChartData]);

  const fmt1 = (v: number) => v.toFixed(1);
  const fmt2 = (v: number) => v.toFixed(2);
  const fmtI = (v: number) => v < 10 ? v.toFixed(2) : v.toFixed(1);

  return (
    <>
      <SiteMeta
        title="Motor Starting Analysis — LRA, Voltage Dip, NEMA Code | Kojie.works"
        description="Motor starting analysis calculator. Compute locked rotor current (LRA), starting kVA, voltage dip during DOL start, and compare starting methods (DOL, star-delta, autotransformer, soft starter, VFD). NEMA code letter based. Licensed engineering tool."
        canonical={`https://kojie.works${BASE_URL}/motor-starting-analysis`}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p className="text-xs font-mono tracking-widest text-primary/70 uppercase mb-1">ELECTRICAL · NEMA MG1 · IEC 60034</p>
          <h1 className="text-4xl font-display font-black tracking-tight">Motor Starting Analysis</h1>
          <p className="text-lg font-display text-primary mt-1">LRA · Voltage Dip · Starting Method Comparison</p>
          <p className="text-muted-foreground mt-3 text-sm leading-relaxed">
            Locked rotor current (LRA), starting kVA, voltage dip at the bus during start, starting torque, and acceleration time. Compare DOL, star-delta, autotransformer, soft starter, and VFD starting methods.
          </p>
        </div>

        {/* Motor Parameters */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Motor Parameters</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Motor Rating (HP)</label>
              <select value={hp} onChange={e => setHp(e.target.value)}
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground">
                {MOTOR_HP_SIZES.map(h => <option key={h} value={h}>{h} HP</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Phases</label>
              <div className="flex gap-2">
                {([1, 3] as const).map(n => (
                  <button key={n} onClick={() => setPhases(n)}
                    className={`flex-1 py-2 px-3 rounded-lg text-sm font-semibold border transition-colors ${phases === n ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground"}`}>
                    {n === 1 ? "1-Phase" : "3-Phase"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Voltage */}
          <div>
            <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Rated Voltage</label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {VOLTAGES.slice(0, 6).map(v => (
                <button key={v.v} onClick={() => { setVoltV(String(v.v)); setCustomV(""); }}
                  className={`py-2 px-2 rounded-lg text-xs font-mono border transition-colors ${voltV === String(v.v) && !customV ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}>
                  {v.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2">
              {VOLTAGES.slice(6).map(v => (
                <button key={v.v} onClick={() => { setVoltV(String(v.v)); setCustomV(""); }}
                  className={`py-2 px-2 rounded-lg text-xs font-mono border transition-colors ${voltV === String(v.v) && !customV ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}>
                  {v.label}
                </button>
              ))}
              <input type="number" value={customV} placeholder="Custom V"
                onChange={e => { setCustomV(e.target.value); setVoltV(""); }}
                className="py-2 px-3 rounded-lg text-xs font-mono border border-border bg-input text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Power Factor (FLA)</label>
              <input type="number" step="0.01" min="0.5" max="1" value={pf} onChange={e => setPf(e.target.value)}
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-xs text-muted-foreground mt-1">Typical: 0.85–0.90</p>
            </div>
            <div>
              <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Efficiency (%)</label>
              <input type="number" step="0.1" min="50" max="99" value={effPct} onChange={e => setEffPct(e.target.value)}
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-xs text-muted-foreground mt-1">NEMA Premium: 92–96%</p>
            </div>
            <div>
              <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">WK² (lb·ft²) opt.</label>
              <input type="number" min="0" value={WK2} onChange={e => setWK2(e.target.value)} placeholder="For accel. time"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-xs text-muted-foreground mt-1">From motor nameplate</p>
            </div>
          </div>

          {/* NEMA Code */}
          <div>
            <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">NEMA Code Letter (NEC Table 430.7(B))</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {NEMA_CODES.map(c => (
                <button key={c.code} onClick={() => setNemaCode(c.code)}
                  className={`py-2 px-3 rounded-lg text-xs text-left border transition-colors ${nemaCode === c.code ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/40"}`}>
                  <div className="font-mono font-bold">{c.code}</div>
                  <div className="text-[13px]">{c.kvaHP} kVA/HP</div>
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground mt-2">Code H is most common for NEMA Design B 460V motors (6.3–7.1 kVA/HP).</p>
          </div>
        </div>

        {/* System / Transformer */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Supply System (for Voltage Dip Calculation)</h2>
          <div className="grid grid-cols-3 gap-4">
            {[
              { label: "Transformer kVA", val: xfmrKVA, set: setXfmrKVA, hint: "Serving transformer nameplate kVA" },
              { label: "Transformer %Z", val: xfmrZ,   set: setXfmrZ,   hint: "Typical: 5.0–5.75% for dist. xfmr" },
              { label: "Cable Impedance (%)", val: cableZ, set: setCableZ, hint: "Cable % impedance on motor base" },
            ].map(({ label, val, set, hint }) => (
              <div key={label}>
                <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-1">{label}</label>
                <input type="number" step="any" value={val} onChange={e => set(e.target.value)}
                  className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50" />
                <p className="text-xs text-muted-foreground mt-1">{hint}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Starting Method */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-3">
          <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Starting Method</h2>
          <div className="space-y-2">
            {STARTING_METHODS.map(m => (
              <button key={m.key} onClick={() => setMethod(m.key)}
                className={`w-full text-left py-2.5 px-4 rounded-lg border text-xs transition-colors ${method === m.key ? "bg-primary/10 border-primary/50 text-foreground" : "border-border text-muted-foreground hover:border-primary/30"}`}>
                <div className="font-mono font-semibold text-sm">{m.label}</div>
                <div className="text-muted-foreground mt-0.5">{m.note}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Results */}
        {r && (
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Starting Analysis Results</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                { label: "Full-Load Current (FLA)", val: `${fmtI(r.FLA)} A`,        big: true },
                { label: "Locked Rotor Current (LRA)", val: `${fmtI(r.LRA)} A`,     big: true },
                { label: "LRA/FLA Ratio",            val: `${fmt1(r.LRA_FLA_ratio)}×`, big: true },
                { label: `Starting Current (${meth.key})`, val: `${fmtI(r.I_start)} A` },
                { label: "Starting kVA",             val: `${fmt1(r.startKVA)} kVA` },
                { label: "Starting Torque (est.)",   val: `${fmt1(r.T_start_lbft)} lb·ft` },
              ].map(m => (
                <div key={m.label} className={`rounded-xl border p-3 ${(m as any).big ? "border-primary/30 bg-primary/5" : "border-border bg-muted/20"}`}>
                  <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                  <p className={`font-bold font-mono mt-1 ${(m as any).big ? "text-lg text-primary" : "text-sm"}`}>{m.val}</p>
                </div>
              ))}
            </div>

            {/* Voltage Dip */}
            <div className={`rounded-xl border p-4 ${r.dipOK ? "border-green-700/40 bg-green-950/20" : "border-yellow-700/40 bg-yellow-950/20"}`}>
              <div className="flex items-start gap-3">
                <Zap className={`w-5 h-5 shrink-0 mt-0.5 ${r.dipOK ? "text-green-400" : "text-yellow-400"}`} />
                <div className="flex-1">
                  <div className={`font-bold text-lg ${r.dipOK ? "text-green-400" : "text-yellow-400"}`}>
                    {fmt1(r.dip_pct)}% Voltage Dip — {r.dipOK ? "ACCEPTABLE" : "REVIEW REQUIRED"}
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">
                    Bus voltage drops to <strong className="text-foreground">{fmt1(r.V_dip)} V</strong> ({fmt1(100 - r.dip_pct)}%) during starting.
                    {!r.dipOK && " Dip exceeds 10% — evaluate motor starting method or upgrade transformer."}
                  </div>
                  <div className="text-xs text-muted-foreground mt-2">
                    System Zsys = {(r.Zsys_pu * 100).toFixed(2)}% on motor base. Starting I = {fmt1(r.I_start_FLA)}× FLA.
                  </div>
                </div>
              </div>
            </div>

            {r.tAccel !== null && (
              <div className="bg-muted/20 border border-border rounded-xl p-4">
                <p className="text-[13px] uppercase tracking-wide text-muted-foreground">Estimated Acceleration Time (NEMA MG1-12.43)</p>
                <p className="font-mono font-bold text-xl text-primary mt-1">{fmt2(r.tAccel)} s</p>
                <p className="text-xs text-muted-foreground mt-1">WK² = {WK2} lb·ft² × {fmt1(1800)} RPM / (308 × {fmt1(r.T_start_lbft - r.T_rated_lbft)} lb·ft avg accelerating torque)</p>
              </div>
            )}

            <SaveToProject tool="motor-starting-analysis" toolLabel="Motor Starting Analysis"
              inputs={{ hp: HP, voltage: V, phases, nemaCode, method, xfmrKVA: parseFloat(xfmrKVA), xfmrZ: parseFloat(xfmrZ) }}
              outputs={{
                FLA_A: r.FLA, LRA_A: r.LRA, LRA_FLA_ratio: r.LRA_FLA_ratio,
                startingCurrent_A: r.I_start, voltageDip_pct: r.dip_pct, startingKVA: r.startKVA,
                ...(motorChartData.length > 0 ? {
                  chartMeta: {
                    type: "motor-starting-current-vs-speed",
                    title: "Starting Current vs Speed — All Methods",
                    standard: "NEMA MG1 / NEC 430.7(B) / IEEE 141",
                    series: STARTING_METHODS.map(m => m.key),
                    selectedMethod: meth.key,
                    LRA_FLA_ratio: r.LRA_FLA_ratio,
                    exportAvailable: true,
                  },
                } : {}),
              }}
              resultSummary={`${HP} HP · ${V} V · ${meth.key} · Dip=${r.dip_pct.toFixed(1)}% · ${r.dipOK ? "OK" : "REVIEW"}`}
            />
          </div>
        )}

        {/* Chart: Starting Current vs % Speed — all methods */}
        {motorChartData.length > 0 && r && (
          <ChartExportPanel
            title="Starting Current vs Speed — All Methods"
            subtitle={`${HP} HP · ${V} V · NEMA ${nemaCode} · LRA/FLA = ${r.LRA_FLA_ratio.toFixed(1)}× · Selected: ${meth.key}`}
            filename={`motor-starting-${HP}hp-${V}v-${nemaCode}`}
            structuredOutput={motorStructured}
          >
            <p className="text-[13px] text-muted-foreground mb-3">
              Induction motor line current (% of FLA) during starting vs. % synchronous speed, plotted for every starting method. Lower curves mean less voltage dip and less stress on the bus.
            </p>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={motorChartData} margin={{ top: 4, right: 20, left: 0, bottom: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--clr-chart-grid)" />
                <XAxis dataKey="speed_pct" stroke="#6b7280" tick={{ fontSize: 11 }}
                  label={{ value: "% Synchronous Speed", position: "insideBottom", offset: -8, fontSize: 12.5, fill: "#6b7280" }}
                  tickFormatter={v => `${v}%`} />
                <YAxis stroke="#6b7280" tick={{ fontSize: 11 }}
                  label={{ value: "Current (% FLA)", angle: -90, position: "insideLeft", fontSize: 12.5, fill: "#6b7280" }} />
                <Tooltip
                  contentStyle={{ background: "var(--clr-chart-bg)", border: "1px solid #f97316", borderRadius: 8, fontSize: 11 }}
                  formatter={(val: number, name: string) => [`${val.toFixed(1)}% FLA`, name]}
                  labelFormatter={v => `${v}% speed`}
                />
                <Legend wrapperStyle={{ fontSize: 13, paddingTop: 8 }} />
                <ReferenceLine y={100} stroke="#ffffff20" strokeDasharray="4 3" strokeWidth={1}
                  label={{ value: "FLA", fontSize: 12.5, fill: "#ffffff50", position: "insideTopRight" }} />
                {[
                  { key: "DOL", color: "#ef4444", dash: ""        },
                  { key: "SD",  color: "#22c55e", dash: ""        },
                  { key: "AT65",color: "#3b82f6", dash: ""        },
                  { key: "AT80",color: "#06b6d4", dash: "5 3"     },
                  { key: "SS",  color: "#a855f7", dash: "5 3"     },
                  { key: "VFD", color: "#f97316", dash: "3 2"     },
                  { key: "WR",  color: "#eab308", dash: "5 3"     },
                ].map(({ key, color, dash }) => (
                  <Line
                    key={key}
                    type="monotone"
                    dataKey={key}
                    name={STARTING_METHODS.find(m => m.key === key)?.label.split(" —")[0] ?? key}
                    stroke={color}
                    strokeWidth={key === method ? 2.5 : 1.2}
                    strokeDasharray={dash}
                    dot={false}
                    activeDot={{ r: 3 }}
                    opacity={key === method ? 1 : 0.55}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
            <p className="text-[13px] text-muted-foreground mt-2 text-center">
              Bold line = your selected method ({meth.key}). All other methods shown at 55% opacity for comparison.
            </p>
          </ChartExportPanel>
        )}

        {/* Reference */}
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-5 py-4 text-sm text-muted-foreground hover:text-foreground">
            <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Motor Starting Reference</span>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-5 pb-5 border-t border-border text-xs text-muted-foreground space-y-2 mt-3">
              <p><strong className="text-foreground">LRA</strong> = (NEMA code kVA/HP × HP × 1000) / (√3 × V) for 3φ motors.</p>
              <p><strong className="text-foreground">Voltage dip</strong>: Industry limits are typically 10% for industrial buses (ERCOT, WECC). Sensitive loads (data centers, CNC) may require 3–5% limits.</p>
              <p><strong className="text-foreground">Star-delta</strong>: Reduces LRA to 1/3 and torque to 1/3. The load torque at start must be less than 1/3 of the motor's rated torque (fans, centrifugal pumps are ideal).</p>
              <p><strong className="text-foreground">Autotransformer</strong>: Current reduction = tap²; torque reduction = tap². 65% tap → 42% current, 80% tap → 64%.</p>
              <p><strong className="text-foreground">Soft starter</strong>: Uses SCRs to gradually increase voltage. Starting current typically 2–4× FLA (vs. 6–8× DOL). Does not provide speed control after starting.</p>
              <p><strong className="text-foreground">VFD</strong>: The motor draws only FLA during controlled ramp. The VFD itself draws from the DC bus — peak input current spike is small. Best for variable-torque loads.</p>
              <p>References: NEC Table 430.7(B) · NEMA MG1 · IEEE 141 (Red Book) · IEC 60034-12</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
