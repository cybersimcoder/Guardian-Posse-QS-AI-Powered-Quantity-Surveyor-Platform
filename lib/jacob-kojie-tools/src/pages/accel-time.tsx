import { useState, useMemo, useEffect } from "react";
import AutoSpecAIPanel from "@/components/AutoSpecAIPanel";
import { trackCalcUse } from "@/lib/calcTrack";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ChevronDown } from "lucide-react";

// Motor WK² estimate (lb·ft²) — Deshpande/EASA approximation
function estimateMotorWK2(hp: number, rpm: number): number {
  // Typical NEMA frame motors — increases with HP, decreases with speed
  return 5.0 * Math.pow(hp, 0.9) / Math.pow(rpm / 1800, 2);
}

// Motor rated torque (lb·ft)
function ratedTorque(hp: number, rpm: number): number {
  return (hp * 5252) / rpm;
}

export default function AccelTime() {
  useEffect(() => { trackCalcUse("accel-time"); }, []);
  const [hp, setHp] = useState(25);
  const [rpm, setRpm] = useState(1800);
  const [loadWK2, setLoadWK2] = useState(20);
  const [useMotorEstimate, setUseMotorEstimate] = useState(true);
  const [motorWK2Manual, setMotorWK2Manual] = useState(5);
  const [speedChangePct, setSpeedChangePct] = useState(100);
  const [torqueMultiplier, setTorqueMultiplier] = useState(100); // % of rated torque available for accel
  const [mode, setMode] = useState("vfd");
  const [formulaOpen, setFormulaOpen] = useState(false);

  const calc = useMemo(() => {
    const motorWK2 = useMotorEstimate ? estimateMotorWK2(hp, rpm) : motorWK2Manual;
    const totalWK2 = motorWK2 + loadWK2;
    const inertiaRatio = loadWK2 / motorWK2;

    const T_rated = ratedTorque(hp, rpm);
    const deltaRpm = rpm * (speedChangePct / 100);

    // Available accelerating torque above load torque (for VFD: T_avg = T_rated × multiplier%)
    const T_avg = T_rated * (torqueMultiplier / 100);

    // NEMA acceleration time formula: t = (WK² × ΔN) / (308 × T_avg)
    const tAccel = (totalWK2 * deltaRpm) / (308 * Math.max(T_avg, 0.001));

    // Required VFD ramp rate (Hz/s)
    // 60 Hz = rated RPM, scaled for partial speed change
    const rampHz = (60 * speedChangePct / 100) / Math.max(tAccel, 0.001);

    // Kinetic energy stored at full speed (kWh)
    // E_joules = WK²_total × (2π×N/60)² / (2 × 32.174)  [WK² in lb·ft²; J = WK²/g slug·ft²]
    const omega = (2 * Math.PI * rpm) / 60;
    const I_slugFt2 = totalWK2 / 32.174;
    const eJoules = 0.5 * I_slugFt2 * omega * omega;
    const eKwh = eJoules / 3_600_000;

    // Decel time (regenerative, assume full motor torque braking + load torque assists)
    const tDecel = mode === "vfd"
      ? (totalWK2 * deltaRpm) / (308 * (T_avg + T_rated * 0.1)) // regen + friction
      : tAccel * 1.1; // approximation for DOL

    // Inertia classification
    let inertiaStatus: "low" | "medium" | "high" | "extreme";
    if (inertiaRatio < 1) inertiaStatus = "low";
    else if (inertiaRatio < 3) inertiaStatus = "medium";
    else if (inertiaRatio < 5) inertiaStatus = "high";
    else inertiaStatus = "extreme";

    return { motorWK2, totalWK2, T_rated, T_avg, deltaRpm, tAccel, tDecel, rampHz, eKwh, inertiaRatio, inertiaStatus };
  }, [hp, rpm, loadWK2, useMotorEstimate, motorWK2Manual, speedChangePct, torqueMultiplier, mode]);

  const inertiaColor = {
    low: "text-green-400", medium: "text-primary", high: "text-yellow-400", extreme: "text-red-400"
  }[calc.inertiaStatus];
  const inertiaLabel = {
    low: "LOW — well matched", medium: "MEDIUM — acceptable", high: "HIGH — verify servo/drive rating", extreme: "EXTREME — consult application engineer"
  }[calc.inertiaStatus];

  const statCell = (label: string, value: string, sub?: string, color?: string) => (
    <div className="p-4 bg-background border border-border rounded-sm">
      <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">{label}</div>
      <div className={`text-3xl font-mono font-bold tabular-nums ${color ?? "text-foreground"}`}>{value}</div>
      {sub && <div className="text-xs font-mono text-muted-foreground mt-1">{sub}</div>}
    </div>
  );

  // SVG speed-time profile
  const w = 400, h = 120, pad = 20;
  const plotW = w - 2 * pad, plotH = h - 2 * pad;
  const tTotal = calc.tAccel + 0.5 + calc.tDecel;
  const toX = (t: number) => pad + (t / tTotal) * plotW;
  const toY = (v: number) => h - pad - v * plotH;
  const rampUpPts = `${toX(0)},${toY(0)} ${toX(calc.tAccel)},${toY(1)}`;
  const holdPts = `${toX(calc.tAccel)},${toY(1)} ${toX(calc.tAccel + 0.5)},${toY(1)}`;
  const rampDnPts = `${toX(calc.tAccel + 0.5)},${toY(1)} ${toX(tTotal)},${toY(0)}`;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-mono font-bold uppercase">Acceleration / Deceleration Time</h1>
        <p className="text-muted-foreground mt-2 font-mono text-sm border-l-2 border-primary pl-3">
          NEMA motor ramp time from system WK² and available torque · t = (WK² × ΔN) / (308 × T<sub>avg</sub>)
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Inputs */}
        <div className="lg:col-span-4 space-y-4">
          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="font-mono text-sm uppercase tracking-wider">Motor Parameters</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Motor Power (HP)</Label>
                <Input type="number" value={hp} onChange={e => setHp(Number(e.target.value))} className="font-mono" />
              </div>
              <div className="space-y-1.5">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Rated Speed (RPM)</Label>
                <Select value={rpm.toString()} onValueChange={v => setRpm(Number(v))}>
                  <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="900">900 RPM (6-pole)</SelectItem>
                    <SelectItem value="1200">1200 RPM (6-pole, 60 Hz)</SelectItem>
                    <SelectItem value="1800">1800 RPM (4-pole)</SelectItem>
                    <SelectItem value="3600">3600 RPM (2-pole)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Drive Mode</Label>
                <Select value={mode} onValueChange={setMode}>
                  <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="vfd">VFD (constant torque ramp)</SelectItem>
                    <SelectItem value="dol">Across-the-line (DOL)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="font-mono text-sm uppercase tracking-wider">Inertia (WK²)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-mono">
                <button
                  onClick={() => setUseMotorEstimate(!useMotorEstimate)}
                  className={`w-10 h-5 rounded-full transition-colors ${useMotorEstimate ? "bg-primary" : "bg-border"} relative`}
                >
                  <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-card transition-all ${useMotorEstimate ? "left-5" : "left-0.5"}`} />
                </button>
                <span className="text-muted-foreground">Auto-estimate motor WK²</span>
              </div>
              {!useMotorEstimate && (
                <div className="space-y-1.5">
                  <Label className="font-mono text-xs text-muted-foreground uppercase">Motor WK² (lb·ft²)</Label>
                  <Input type="number" value={motorWK2Manual} onChange={e => setMotorWK2Manual(Number(e.target.value))} className="font-mono" />
                </div>
              )}
              <div className="space-y-1.5">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Load WK² reflected to motor shaft (lb·ft²)</Label>
                <Input type="number" value={loadWK2} onChange={e => setLoadWK2(Number(e.target.value))} className="font-mono" />
                <p className="text-[10px] text-muted-foreground font-mono">From motor datasheet or: WK²_load = WK²_actual × (N_load/N_motor)²</p>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="font-mono text-sm uppercase tracking-wider">Ramp Settings</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Speed Change — {speedChangePct}%</Label>
                <input type="range" min={10} max={100} step={5} value={speedChangePct}
                  onChange={e => setSpeedChangePct(Number(e.target.value))} className="w-full accent-primary" />
              </div>
              <div className="space-y-1.5">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Accel Torque Available — {torqueMultiplier}% of rated</Label>
                <input type="range" min={50} max={200} step={5} value={torqueMultiplier}
                  onChange={e => setTorqueMultiplier(Number(e.target.value))} className="w-full accent-primary" />
                <p className="text-[10px] text-muted-foreground font-mono">VFD default = 100–150%. Include load torque margin.</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Results */}
        <div className="lg:col-span-8 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {statCell("Accel Time", `${calc.tAccel.toFixed(2)} s`, `0→${speedChangePct}% speed`, "text-primary")}
            {statCell("Decel Time", `${calc.tDecel.toFixed(2)} s`, "Full→0 speed")}
            {statCell("VFD Ramp Rate", `${calc.rampHz.toFixed(2)} Hz/s`, "Required drive ramp setting")}
            {statCell("Kinetic Energy", `${(calc.eKwh * 1000).toFixed(1)} Wh`, "Stored at rated speed")}
          </div>

          {/* Inertia ratio */}
          <div className={`p-4 border rounded-sm ${calc.inertiaStatus === "extreme" ? "border-red-500/30 bg-red-500/5" : calc.inertiaStatus === "high" ? "border-yellow-500/30 bg-yellow-500/5" : "border-border bg-card"}`}>
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">Inertia Ratio WK²_load / WK²_motor</p>
                <p className={`text-3xl font-mono font-bold ${inertiaColor}`}>{calc.inertiaRatio.toFixed(2)} : 1</p>
                <p className={`text-sm font-mono mt-1 ${inertiaColor}`}>{inertiaLabel}</p>
              </div>
              <div className="text-right text-xs font-mono text-muted-foreground">
                <p>Motor WK²: {calc.motorWK2.toFixed(2)} lb·ft²</p>
                <p>Total WK²: {calc.totalWK2.toFixed(2)} lb·ft²</p>
                <p>T_rated: {calc.T_rated.toFixed(1)} lb·ft</p>
                <p>T_avg: {calc.T_avg.toFixed(1)} lb·ft</p>
              </div>
            </div>
          </div>

          {/* Speed profile chart */}
          <Card className="border-border">
            <CardHeader className="pb-2">
              <CardTitle className="font-mono text-sm uppercase tracking-wider">Speed Profile</CardTitle>
            </CardHeader>
            <CardContent>
              <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-28 font-mono">
                <line x1={pad} y1={pad} x2={pad} y2={h-pad} stroke="#333" strokeWidth="1" />
                <line x1={pad} y1={h-pad} x2={w-pad} y2={h-pad} stroke="#333" strokeWidth="1" />
                <polyline points={`${rampUpPts} ${holdPts} ${rampDnPts}`}
                  fill="none" stroke="hsl(167 100% 50%)" strokeWidth="2" strokeLinejoin="round" />
                <text x={pad + 4} y={pad + 12} fill="#666" fontSize="9">100% N</text>
                <text x={pad + 4} y={h - pad - 4} fill="#666" fontSize="9">0</text>
                <text x={toX(calc.tAccel / 2)} y={h - 4} fill="#666" fontSize="9" textAnchor="middle">{calc.tAccel.toFixed(1)}s</text>
                <text x={toX(tTotal - calc.tDecel / 2)} y={h - 4} fill="#666" fontSize="9" textAnchor="middle">{calc.tDecel.toFixed(1)}s</text>
              </svg>
            </CardContent>
          </Card>

          <AutoSpecAIPanel
            calculator="accel-time"
            inputs={{ motor_hp: hp, rated_rpm: rpm, load_WK2_lbft2: loadWK2, useMotorInertiaEstimate: useMotorEstimate, motorWK2_manual_lbft2: motorWK2Manual, speedChange_pct: speedChangePct, torqueAvailable_pctRated: torqueMultiplier, driveMode: mode }}
            outputs={{ motorWK2_lbft2: calc.motorWK2, totalWK2_lbft2: calc.totalWK2, ratedTorque_lbft: calc.T_rated, avgAccelTorque_lbft: calc.T_avg, speedChange_rpm: calc.deltaRpm, accelTime_s: calc.tAccel, decelTime_s: calc.tDecel, rampRate_HzPerS: calc.rampHz, kineticEnergy_kWh: calc.eKwh, inertiaRatio: calc.inertiaRatio, inertiaStatus: calc.inertiaStatus }}
          />

          {/* Formula */}
          <Collapsible open={formulaOpen} onOpenChange={setFormulaOpen}>
            <CollapsibleTrigger className="w-full flex items-center justify-between px-4 py-2 bg-card border border-border rounded-sm text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">
              <span>SHOW NEMA FORMULA BASIS</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${formulaOpen ? "rotate-180" : ""}`} />
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-1 p-4 bg-card border border-border rounded-sm space-y-2 text-xs font-mono">
              <p className="text-primary">// NEMA MG-1 Acceleration Time Formula</p>
              <p>t = (WK² × ΔN) / (308 × T_avg)   [seconds]</p>
              <p className="text-muted-foreground">WK² = total moment of inertia (lb·ft²) = motor + reflected load</p>
              <p className="text-muted-foreground">ΔN  = speed change (RPM)</p>
              <p className="text-muted-foreground">T_avg = average torque available for acceleration (lb·ft)</p>
              <p className="text-muted-foreground">308 = unit conversion: (2π/60) × 32.174 × (1/4) × 60</p>
              <p className="text-primary mt-2">// Supporting equations</p>
              <p>T_rated = (HP × 5252) / RPM   [lb·ft]</p>
              <p>WK²_reflected = WK²_load × (N_load / N_motor)²</p>
              <p>E_kinetic = WK²_total × (2πN/60)² / (4g)   [J]   → convert to Wh ÷ 3600</p>
              <p>Motor WK² estimate ≈ 5.0 × HP^0.9 / (RPM/1800)²   [lb·ft²]  (EASA approximation)</p>
            </CollapsibleContent>
          </Collapsible>
        </div>
      </div>
    </div>
  );
}
