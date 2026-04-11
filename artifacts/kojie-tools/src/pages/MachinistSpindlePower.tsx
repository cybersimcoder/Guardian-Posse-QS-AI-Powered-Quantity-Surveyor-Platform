import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Zap, Info, AlertTriangle, CheckCircle, ChevronDown } from "lucide-react";

// ─── Material specific cutting force (kc) in psi ─────────────────────────────
// Unit power approach: kc = average specific cutting force (psi)
// Source: Machinery's Handbook 31st Ed., Kennametal Engineering Guide, Sandvik Coromant
interface MaterialData {
  name: string;
  group: string;
  kc: number; // psi — unit specific cutting force for 0.010"/tooth chip thickness
  kc_note: string;
}

const MATERIALS: MaterialData[] = [
  { name: "Aluminum 6061",      group: "Aluminum",   kc:  95000, kc_note: "Soft alloy, low kc — power limited by spindle speed" },
  { name: "Aluminum 7075",      group: "Aluminum",   kc: 105000, kc_note: "Harder Al alloy" },
  { name: "Aluminum Cast",      group: "Aluminum",   kc:  85000, kc_note: "Silica content wears tools; kc similar to wrought" },
  { name: "Mild Steel 1018",    group: "Steel",      kc: 220000, kc_note: "Gummy — power consumption higher than hardness suggests" },
  { name: "4140 Steel (Ann)",   group: "Steel",      kc: 260000, kc_note: "Chrome-moly alloy; higher kc than mild steel" },
  { name: "4140 HT (32 Rc)",    group: "Steel",      kc: 310000, kc_note: "Heat treated — significantly higher cutting forces" },
  { name: "D2 Tool Steel",      group: "Tool Steel", kc: 380000, kc_note: "High Cr — abrasive and high cutting force" },
  { name: "Stainless 304",      group: "Stainless",  kc: 390000, kc_note: "Work-hardens aggressively — kc rises with rubbing" },
  { name: "Stainless 316",      group: "Stainless",  kc: 410000, kc_note: "Higher Mo content, slightly higher kc than 304" },
  { name: "Cast Iron Gray",     group: "Cast Iron",  kc: 155000, kc_note: "Brittle fracture chip — lower kc than steel" },
  { name: "Cast Iron Ductile",  group: "Cast Iron",  kc: 175000, kc_note: "More ductile — continuous chip, slightly higher kc" },
  { name: "Titanium Ti-6Al-4V", group: "Titanium",   kc: 320000, kc_note: "Low thermal conductivity — heat stays in tool, not chip" },
  { name: "Inconel 718",        group: "Superalloy", kc: 530000, kc_note: "Highest kc of common workpiece materials" },
  { name: "Hastelloy C276",     group: "Superalloy", kc: 490000, kc_note: "Extreme work-hardening; kc increases with dwell" },
  { name: "Brass 360",          group: "Copper",     kc: 130000, kc_note: "Free-machining — low kc" },
  { name: "Copper OFHC",        group: "Copper",     kc: 175000, kc_note: "Gummy, high ductility — harder than brass to cut cleanly" },
];

// ─── Operation types ──────────────────────────────────────────────────────────
const OPERATIONS = [
  { key: "milling",  label: "Milling (End Mill / Face Mill)" },
  { key: "turning",  label: "Turning (OD / Facing)" },
  { key: "drilling", label: "Drilling" },
];

// ─── VFD drive types ──────────────────────────────────────────────────────────
const VFD_TYPES = [
  { key: "vhz",    label: "V/Hz (Open-Loop Volts/Hz)",     torqueNote: "Constant V/f ratio. Torque falls off at low speed (< 10 Hz). Best for constant-speed spindle loads." },
  { key: "slvc",   label: "Sensorless Vector (SLV/FOC)",   torqueNote: "Full torque down to ~1 Hz without feedback. Recommended for variable-speed CNC spindles." },
  { key: "foc",    label: "Closed-Loop Vector (Encoder)",   torqueNote: "Full torque at zero speed. Required for rigid tapping, thread milling, and orientation (M19)." },
];

// ─── Helper ───────────────────────────────────────────────────────────────────
function n(s: string): number { const v = parseFloat(s); return isNaN(v) ? 0 : v; }

// ─── Component ────────────────────────────────────────────────────────────────
export default function MachinistSpindlePower() {
  // Machining parameters
  const [matIdx, setMatIdx]         = useState(0);
  const [operation, setOperation]   = useState("milling");
  const [sfm, setSfm]               = useState("300");          // surface feet/min
  const [toolDia, setToolDia]       = useState("0.500");        // inches
  const [flutes, setFlutes]         = useState("4");
  const [fpt, setFpt]               = useState("0.002");        // feed/tooth (milling)
  const [feedRev, setFeedRev]       = useState("0.008");        // feed/rev (turning/drilling)
  const [doc, setDoc]               = useState("0.100");        // axial DOC
  const [woc, setWoc]               = useState("0.250");        // radial WOC (milling)
  const [turnDia, setTurnDia]       = useState("2.000");        // workpiece OD (turning)

  // Spindle / drive
  const [motorHp, setMotorHp]       = useState("10");
  const [motorPoles, setMotorPoles] = useState("4");
  const [vfdType, setVfdType]       = useState("slvc");
  const [spindleEff, setSpindleEff] = useState("80");           // %
  const [vfdEff, setVfdEff]         = useState("97");           // %
  const [driveRatio, setDriveRatio] = useState("1.0");          // motor:spindle
  const [lineVoltage, setLineVoltage] = useState("460");        // VAC

  const mat = MATERIALS[matIdx];
  const vfd = VFD_TYPES.find(v => v.key === vfdType)!;

  const results = useMemo(() => {
    const sfmVal  = n(sfm);
    const dia     = n(toolDia);
    const zFlutes = n(flutes);
    const fptVal  = n(fpt);
    const frevVal = n(feedRev);
    const docVal  = n(doc);
    const wocVal  = n(woc);
    const turnDiaVal = n(turnDia);

    // ── RPM from SFM ──────────────────────────────────────────────────────────
    const activeDia = operation === "turning" ? turnDiaVal : dia;
    const spindleRpm = activeDia > 0 ? (sfmVal * 12) / (Math.PI * activeDia) : 0;

    // ── Metal Removal Rate ────────────────────────────────────────────────────
    let mrrIn3Min = 0; // in³/min
    let tableFeedipm = 0;

    if (operation === "milling") {
      tableFeedipm = fptVal * zFlutes * spindleRpm;
      mrrIn3Min = fptVal * zFlutes * spindleRpm * docVal * wocVal;
    } else if (operation === "turning") {
      tableFeedipm = frevVal * spindleRpm; // ipm longitudinal feed
      mrrIn3Min = frevVal * docVal * sfmVal * 12; // f × DOC × Vc_inch_per_min
    } else if (operation === "drilling") {
      // MRR for drilling: feed_rate × π × (D/2)² / 4  (volume per rev × RPM)
      tableFeedipm = frevVal * spindleRpm;
      mrrIn3Min = frevVal * spindleRpm * Math.PI * (dia / 2) * (dia / 2) / 4;
    }

    // ── Net Cutting Power ─────────────────────────────────────────────────────
    // Pc (HP) = MRR (in³/min) × kc (psi) / 396,000
    // 396,000 = 33,000 ft·lbf/min/HP × 12 in/ft
    const netCuttingHp = mrrIn3Min * mat.kc / 396000;
    const netCuttingKw = netCuttingHp * 0.7457;

    // ── Gross Required Power ──────────────────────────────────────────────────
    const etaSpindle = n(spindleEff) / 100;
    const etaVfd     = n(vfdEff)     / 100;
    const etaTotal   = etaSpindle * etaVfd;
    const grossHp    = etaTotal > 0 ? netCuttingHp / etaTotal : 0;
    const grossKw    = grossHp * 0.7457;

    // ── Torque at Spindle ─────────────────────────────────────────────────────
    const cutTorqueInLbf = spindleRpm > 0 ? netCuttingHp * 63025 / spindleRpm : 0;
    const cutTorqueFtLbf = cutTorqueInLbf / 12;
    const cutTorqueNm    = cutTorqueFtLbf * 1.35582;

    // ── Motor torque ──────────────────────────────────────────────────────────
    const motorHpVal  = n(motorHp);
    const poles       = n(motorPoles);
    const ratio       = n(driveRatio);
    const baseSpeedRpm = 3600 / (poles / 2); // synchronous speed (minus ~3% slip ≈ 1750 for 4-pole)
    const motorBaseRpm = baseSpeedRpm * 0.97; // approx synchronous * (1-slip)
    const spindleBaseRpm = motorBaseRpm / ratio;
    const motorRatedTorqueFtLbf = motorHpVal > 0 ? motorHpVal * 5252 / motorBaseRpm : 0;
    const motorRatedTorqueNm    = motorRatedTorqueFtLbf * 1.35582;

    // ── VFD frequency ─────────────────────────────────────────────────────────
    // Motor RPM needed = spindle RPM × drive ratio
    const motorTargetRpm = spindleRpm * ratio;
    const baseFreqHz = 60; // 60 Hz North America
    const outputFreqHz = motorBaseRpm > 0 ? motorTargetRpm / motorBaseRpm * baseFreqHz : 0;
    const isFieldWeakening = outputFreqHz > baseFreqHz;

    // ── Current estimate (at gross load) ─────────────────────────────────────
    const vLine = n(lineVoltage);
    const pf = 0.85; const etaMot = 0.90;
    const loadCurrent = (vLine > 0 && grossHp > 0)
      ? (grossHp * 746) / (Math.sqrt(3) * vLine * pf * etaMot)
      : 0;
    const flaEstimate = (vLine > 0 && motorHpVal > 0)
      ? (motorHpVal * 746) / (Math.sqrt(3) * vLine * pf * etaMot)
      : 0;
    const loadPct = flaEstimate > 0 ? (loadCurrent / flaEstimate) * 100 : 0;

    // ── Motor adequacy ────────────────────────────────────────────────────────
    const hpPct = motorHpVal > 0 ? (grossHp / motorHpVal) * 100 : 100;
    type Adequacy = "oversized" | "good" | "marginal" | "insufficient";
    const adequacy: Adequacy =
      hpPct < 50 ? "oversized" :
      hpPct < 80 ? "good"      :
      hpPct < 100 ? "marginal" : "insufficient";

    // ── Torque adequacy at spindle ────────────────────────────────────────────
    const availableSpindleTorqueFtLbf = motorRatedTorqueFtLbf * ratio * etaSpindle;

    // ── Accel time estimate (empirical for VMC) ───────────────────────────────
    // Simple estimate: time to reach max speed for a 5HP-class spindle ≈ 3-10 s
    // Rule of thumb: accel_time (s) = J_load × ΔΩ / T_accel
    // For a CNC spindle, J is dominated by the tool/collet system:
    // Estimate J_spindle ≈ 0.01 kg·m² (rough for 30-taper), T_accel ≈ rated torque × 1.5
    const accelTimeSec = motorHpVal > 0
      ? Math.max(1.0, 0.3 + motorHpVal * 0.15)  // empirical
      : 0;
    const decelTimeSec = accelTimeSec * 1.2; // decel usually slightly longer

    return {
      spindleRpm, mrrIn3Min, tableFeedipm,
      netCuttingHp, netCuttingKw,
      grossHp, grossKw,
      cutTorqueInLbf, cutTorqueFtLbf, cutTorqueNm,
      motorRatedTorqueFtLbf, motorRatedTorqueNm, availableSpindleTorqueFtLbf,
      outputFreqHz, isFieldWeakening, motorTargetRpm, spindleBaseRpm,
      hpPct, loadCurrent, flaEstimate, loadPct, adequacy,
      accelTimeSec, decelTimeSec,
      etaTotal,
    };
  }, [matIdx, operation, sfm, toolDia, flutes, fpt, feedRev, doc, woc, turnDia,
      motorHp, motorPoles, vfdType, spindleEff, vfdEff, driveRatio, lineVoltage]);

  const ADEQUACY_META = {
    oversized:    { label: "Motor oversized",  color: "text-primary",    bg: "bg-primary/10",    border: "border-primary/30",    icon: <CheckCircle className="w-4 h-4" /> },
    good:         { label: "Good match",       color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/30", icon: <CheckCircle className="w-4 h-4" /> },
    marginal:     { label: "Marginal — thermal overload risk", color: "text-yellow-400", bg: "bg-yellow-500/10", border: "border-yellow-500/30", icon: <AlertTriangle className="w-4 h-4" /> },
    insufficient: { label: "Insufficient power — stall risk",  color: "text-red-400",    bg: "bg-red-500/10",    border: "border-red-500/30",    icon: <AlertTriangle className="w-4 h-4" /> },
  };
  const adeq = ADEQUACY_META[results.adequacy];

  function BarMeter({ pct, color }: { pct: number; color: string }) {
    return (
      <div className="w-full h-2 rounded-full bg-border overflow-hidden">
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.min(pct, 100)}%`, background: color }} />
      </div>
    );
  }
  function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
    return (
      <div>
        <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-0.5">{label}</p>
        <p className="text-xl font-display font-black text-foreground">{value}</p>
        {sub && <p className="text-[11px] text-muted-foreground font-mono">{sub}</p>}
      </div>
    );
  }
  function InputLabel({ children }: { children: React.ReactNode }) {
    return <label className="block text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1">{children}</label>;
  }
  function NumInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
    return (
      <input type="number" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        className="w-full px-3 py-2.5 rounded-lg bg-background border border-border text-foreground text-sm font-mono focus:outline-none focus:border-primary/60 transition-colors" />
    );
  }
  function SelInput({ value, onChange, children }: { value: string; onChange: (v: string) => void; children: React.ReactNode }) {
    return (
      <div className="relative">
        <select value={value} onChange={e => onChange(e.target.value)}
          className="w-full appearance-none px-3 py-2.5 rounded-lg bg-background border border-border text-foreground text-sm focus:outline-none focus:border-primary/60 transition-colors pr-7">
          {children}
        </select>
        <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
      </div>
    );
  }

  return (
    <>
      <SiteMeta
        title="Spindle Power & VFD Sizing Calculator — Machine Shop × AutoSpec | Kojie Tools"
        description="Calculate CNC cutting power (HP/kW), spindle torque, MRR, and VFD output frequency from machining parameters. Feeds and speeds meet motor sizing — Machine Shop meets Automation."
      />

      <div className="min-h-screen bg-background text-foreground">
        {/* Header */}
        <div className="border-b border-border bg-card/50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: "var(--clr-gold-bg)", border: "1px solid var(--clr-gold-border)" }}>
                <Zap className="w-5 h-5" style={{ color: "var(--clr-gold)" }} />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl font-display font-black text-foreground">Spindle Power & VFD Sizing</h1>
                  <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full"
                    style={{ background: "var(--clr-gold-bg)", color: "var(--clr-gold)", border: "1px solid var(--clr-gold-border)" }}>
                    Machine Shop × AutoSpec
                  </span>
                </div>
                <p className="text-sm text-muted-foreground mt-1 max-w-3xl">
                  The feeds and speeds you set at the machine <em>are</em> the torque and current your VFD delivers. Enter machining parameters and get cutting power, spindle torque, MRR, VFD output frequency, and motor adequacy — the two sides of the same physics.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

            {/* ══ LEFT — Inputs ══ */}
            <div className="lg:col-span-2 space-y-4">

              {/* Machining parameters */}
              <div className="bg-card border border-border rounded-xl p-4 space-y-3">
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground">Machining Parameters</p>

                <div>
                  <InputLabel>Workpiece Material</InputLabel>
                  <SelInput value={String(matIdx)} onChange={v => setMatIdx(Number(v))}>
                    {["Aluminum","Steel","Tool Steel","Stainless","Cast Iron","Titanium","Superalloy","Copper"].map(grp => (
                      <optgroup key={grp} label={grp}>
                        {MATERIALS.map((m, i) => m.group === grp && <option key={i} value={i}>{m.name}</option>)}
                      </optgroup>
                    ))}
                  </SelInput>
                  <p className="text-[10px] text-muted-foreground mt-1">kc = {mat.kc.toLocaleString()} psi · {mat.kc_note}</p>
                </div>

                <div>
                  <InputLabel>Operation</InputLabel>
                  <SelInput value={operation} onChange={setOperation}>
                    {OPERATIONS.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
                  </SelInput>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <InputLabel>Cutting Speed (SFM)</InputLabel>
                    <NumInput value={sfm} onChange={setSfm} placeholder="300" />
                  </div>
                  {operation === "turning" ? (
                    <div>
                      <InputLabel>Workpiece OD (in)</InputLabel>
                      <NumInput value={turnDia} onChange={setTurnDia} placeholder="2.0" />
                    </div>
                  ) : (
                    <div>
                      <InputLabel>Tool Diameter (in)</InputLabel>
                      <NumInput value={toolDia} onChange={setToolDia} placeholder="0.500" />
                    </div>
                  )}
                </div>

                {operation === "milling" && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <InputLabel>Flutes</InputLabel>
                      <NumInput value={flutes} onChange={setFlutes} placeholder="4" />
                    </div>
                    <div>
                      <InputLabel>Feed / Tooth (in)</InputLabel>
                      <NumInput value={fpt} onChange={setFpt} placeholder="0.002" />
                    </div>
                    <div>
                      <InputLabel>Axial DOC (in)</InputLabel>
                      <NumInput value={doc} onChange={setDoc} placeholder="0.100" />
                    </div>
                    <div>
                      <InputLabel>Radial WOC (in)</InputLabel>
                      <NumInput value={woc} onChange={setWoc} placeholder="0.250" />
                    </div>
                  </div>
                )}

                {(operation === "turning" || operation === "drilling") && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <InputLabel>Feed / Rev (in)</InputLabel>
                      <NumInput value={feedRev} onChange={setFeedRev} placeholder="0.008" />
                    </div>
                    <div>
                      <InputLabel>{operation === "turning" ? "Depth of Cut (in)" : "Drill Diameter (in)"}</InputLabel>
                      {operation === "turning"
                        ? <NumInput value={doc} onChange={setDoc} placeholder="0.100" />
                        : <NumInput value={toolDia} onChange={setToolDia} placeholder="0.500" />
                      }
                    </div>
                  </div>
                )}
              </div>

              {/* Drive / Motor */}
              <div className="bg-card border border-border rounded-xl p-4 space-y-3">
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground">Motor & VFD</p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <InputLabel>Motor HP (nameplate)</InputLabel>
                    <NumInput value={motorHp} onChange={setMotorHp} placeholder="10" />
                  </div>
                  <div>
                    <InputLabel>Motor Poles</InputLabel>
                    <SelInput value={motorPoles} onChange={setMotorPoles}>
                      <option value="2">2-pole (3600 RPM)</option>
                      <option value="4">4-pole (1800 RPM)</option>
                      <option value="6">6-pole (1200 RPM)</option>
                      <option value="8">8-pole (900 RPM)</option>
                    </SelInput>
                  </div>
                  <div>
                    <InputLabel>Drive Ratio (motor:spindle)</InputLabel>
                    <NumInput value={driveRatio} onChange={setDriveRatio} placeholder="1.0" />
                    <p className="text-[10px] text-muted-foreground mt-1">Direct = 1.0 · Belt/gear ratio otherwise</p>
                  </div>
                  <div>
                    <InputLabel>Line Voltage (VAC)</InputLabel>
                    <SelInput value={lineVoltage} onChange={setLineVoltage}>
                      <option value="230">230 VAC</option>
                      <option value="460">460 VAC (standard US)</option>
                      <option value="480">480 VAC</option>
                      <option value="575">575 VAC</option>
                    </SelInput>
                  </div>
                  <div>
                    <InputLabel>Spindle Efficiency (%)</InputLabel>
                    <NumInput value={spindleEff} onChange={setSpindleEff} placeholder="80" />
                    <p className="text-[10px] text-muted-foreground mt-1">Belt/bearing losses (75–88% typical)</p>
                  </div>
                  <div>
                    <InputLabel>VFD Efficiency (%)</InputLabel>
                    <NumInput value={vfdEff} onChange={setVfdEff} placeholder="97" />
                    <p className="text-[10px] text-muted-foreground mt-1">Typical 95–98%</p>
                  </div>
                </div>
                <div>
                  <InputLabel>VFD Control Mode</InputLabel>
                  <SelInput value={vfdType} onChange={setVfdType}>
                    {VFD_TYPES.map(v => <option key={v.key} value={v.key}>{v.label}</option>)}
                  </SelInput>
                  <p className="text-[10px] text-muted-foreground mt-1">{vfd.torqueNote}</p>
                </div>
              </div>
            </div>

            {/* ══ RIGHT — Results ══ */}
            <div className="lg:col-span-3 space-y-4">

              {/* Adequacy banner */}
              <div className={`rounded-xl border p-4 ${adeq.bg} ${adeq.border}`}>
                <div className="flex items-center gap-3 mb-2">
                  <span className={adeq.color}>{adeq.icon}</span>
                  <span className={`font-display font-black text-base ${adeq.color}`}>{adeq.label}</span>
                  <span className="text-xs text-muted-foreground font-mono ml-auto">
                    {results.grossHp.toFixed(2)} HP req'd / {n(motorHp)} HP installed ({results.hpPct.toFixed(0)}% load)
                  </span>
                </div>
                <BarMeter pct={results.hpPct} color={
                  results.adequacy === "good" ? "#10b981" :
                  results.adequacy === "oversized" ? "var(--clr-ok)" :
                  results.adequacy === "marginal" ? "#eab308" : "#ef4444"
                } />
              </div>

              {/* Cutting power + MRR */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-card border border-border rounded-xl p-4">
                  <Stat label="Net Cutting Power"
                    value={`${results.netCuttingHp.toFixed(2)} HP`}
                    sub={`${results.netCuttingKw.toFixed(2)} kW at cut`} />
                </div>
                <div className="bg-card border border-border rounded-xl p-4">
                  <Stat label="Gross Motor Load"
                    value={`${results.grossHp.toFixed(2)} HP`}
                    sub={`incl. η=${(results.etaTotal * 100).toFixed(0)}% losses`} />
                </div>
                <div className="bg-card border border-border rounded-xl p-4">
                  <Stat label="MRR"
                    value={`${results.mrrIn3Min.toFixed(3)}`}
                    sub="in³/min" />
                </div>
                <div className="bg-card border border-border rounded-xl p-4">
                  <Stat label="Spindle RPM"
                    value={results.spindleRpm > 0 ? results.spindleRpm.toFixed(0) : "—"}
                    sub={`@ ${sfm} SFM`} />
                </div>
              </div>

              {/* Torque */}
              <div className="bg-card border border-border rounded-xl p-4">
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground mb-3">Torque at Spindle</p>
                <div className="grid grid-cols-3 gap-4 text-sm">
                  <div>
                    <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-0.5">Required (cutting)</p>
                    <p className="font-display font-black text-xl text-foreground">{results.cutTorqueInLbf.toFixed(1)} <span className="text-xs font-sans font-normal">in·lbf</span></p>
                    <p className="text-xs text-muted-foreground font-mono">{results.cutTorqueNm.toFixed(2)} N·m</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-0.5">Available (motor→spindle)</p>
                    <p className={`font-display font-black text-xl ${results.availableSpindleTorqueFtLbf * 12 >= results.cutTorqueInLbf ? "text-emerald-400" : "text-red-400"}`}>
                      {(results.availableSpindleTorqueFtLbf * 12).toFixed(1)} <span className="text-xs font-sans font-normal">in·lbf</span>
                    </p>
                    <p className="text-xs text-muted-foreground font-mono">{(results.motorRatedTorqueNm * n(driveRatio) * n(spindleEff) / 100).toFixed(2)} N·m</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-0.5">Table / Feed Rate</p>
                    <p className="font-display font-black text-xl text-foreground">{results.tableFeedipm.toFixed(2)} <span className="text-xs font-sans font-normal">IPM</span></p>
                    <p className="text-xs text-muted-foreground font-mono">{(results.tableFeedipm * 25.4).toFixed(0)} mm/min</p>
                  </div>
                </div>
              </div>

              {/* VFD parameters */}
              <div className="bg-card border border-border rounded-xl p-4">
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground mb-3">VFD Parameters to Program</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <p className="text-muted-foreground mb-0.5">Output Frequency</p>
                    <p className={`font-mono font-bold text-lg ${results.isFieldWeakening ? "text-yellow-400" : "text-foreground"}`}>
                      {results.outputFreqHz.toFixed(1)} Hz
                    </p>
                    {results.isFieldWeakening && (
                      <p className="text-yellow-400 text-[10px] font-mono">⚠ Field weakening — reduced torque</p>
                    )}
                    {!results.isFieldWeakening && (
                      <p className="text-muted-foreground text-[10px] font-mono">Constant torque zone (≤ 60 Hz)</p>
                    )}
                  </div>
                  <div>
                    <p className="text-muted-foreground mb-0.5">Motor Target RPM</p>
                    <p className="font-mono font-bold text-lg text-foreground">{results.motorTargetRpm.toFixed(0)}</p>
                    <p className="text-muted-foreground text-[10px] font-mono">Base RPM: {(n(motorPoles) > 0 ? 3456 / (n(motorPoles)/2) : 0).toFixed(0)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground mb-0.5">Spindle Base Speed</p>
                    <p className="font-mono font-bold text-lg text-foreground">{results.spindleBaseRpm.toFixed(0)} RPM</p>
                    <p className="text-muted-foreground text-[10px] font-mono">at 60 Hz output</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground mb-0.5">Load Current (est.)</p>
                    <p className="font-mono font-bold text-lg text-foreground">{results.loadCurrent.toFixed(1)} A</p>
                    <p className="text-muted-foreground text-[10px] font-mono">FLA est.: {results.flaEstimate.toFixed(1)} A ({results.loadPct.toFixed(0)}% load)</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground mb-0.5">Accel Time (suggest)</p>
                    <p className="font-mono font-bold text-lg text-foreground">{results.accelTimeSec.toFixed(1)} s</p>
                    <p className="text-muted-foreground text-[10px] font-mono">Decel: {results.decelTimeSec.toFixed(1)} s (add braking R)</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground mb-0.5">Control Mode</p>
                    <p className="font-mono font-bold text-sm text-foreground">{VFD_TYPES.find(v => v.key === vfdType)?.label.split("(")[0].trim()}</p>
                    <p className="text-muted-foreground text-[10px] font-mono">
                      {vfdType === "foc" ? "Encoder required" : vfdType === "slvc" ? "No encoder needed" : "V/f only"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Programming notes */}
              <div className="bg-card border border-border rounded-xl p-4">
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground mb-2">VFD Parameter Notes</p>
                <ul className="space-y-1.5 text-xs text-muted-foreground">
                  <li className="flex items-start gap-2"><span className="text-primary mt-0.5">▸</span>
                    <span><span className="font-mono text-foreground">Max Frequency:</span> Set to {Math.ceil(Math.max(results.outputFreqHz * 1.1, 65))} Hz minimum to allow 10% overspeed for tapping cycles (M29 rigid tap requires speed synchronization headroom).</span>
                  </li>
                  <li className="flex items-start gap-2"><span className="text-primary mt-0.5">▸</span>
                    <span><span className="font-mono text-foreground">OL Level:</span> Set motor overload current to {(results.flaEstimate * 1.05).toFixed(1)} A (105% of FLA). VFD thermal model must match motor nameplate — mismatch causes nuisance trips on heavy cuts.</span>
                  </li>
                  {results.isFieldWeakening && (
                    <li className="flex items-start gap-2"><span className="text-yellow-400 mt-0.5">▸</span>
                      <span><span className="font-mono text-yellow-400">Field Weakening Active:</span> At {results.outputFreqHz.toFixed(0)} Hz the motor operates above base speed — torque capacity drops as 1/frequency. Reduce DOC or WOC by {Math.max(0, Math.round((1 - 60 / results.outputFreqHz) * 100))}% from the rated-speed value.</span>
                    </li>
                  )}
                  <li className="flex items-start gap-2"><span className="text-primary mt-0.5">▸</span>
                    <span><span className="font-mono text-foreground">Braking Resistor:</span> Required if decel time &lt; {(results.decelTimeSec * 2).toFixed(0)} s at full speed. DC bus overvoltage faults on fast stops indicate resistor sizing is needed. Size resistor for ≥ 20% of motor kW rating.</span>
                  </li>
                  {vfdType === "vhz" && (
                    <li className="flex items-start gap-2"><span className="text-yellow-400 mt-0.5">▸</span>
                      <span><span className="font-mono text-yellow-400">V/Hz Limitation:</span> Torque at low speed (&lt; 10 Hz) is unreliable. If this spindle runs tapping or boring cycles below {(results.spindleBaseRpm * 10/60).toFixed(0)} RPM, upgrade to Sensorless Vector or Closed-Loop Vector control.</span>
                    </li>
                  )}
                </ul>
              </div>

              <div className="flex items-start gap-2 text-xs text-muted-foreground rounded-lg border border-border/40 bg-background/40 p-3">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <p>Cutting power uses unit specific energy (kc) method per Machinery's Handbook. Current estimates assume 0.85 PF and 90% motor efficiency at load. Verify against actual motor nameplate FLA and VFD output current readings during commissioning.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
