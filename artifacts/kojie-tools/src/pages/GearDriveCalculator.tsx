import { useState, useMemo } from "react";
import { Settings, Info, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

type Mode = "gear" | "belt";

export default function GearDriveCalculator() {
  const [units, setUnits] = useCalcParams<"US" | "SI">("units", "US");
  const [mode, setMode] = useCalcParams<Mode>("mode", "gear");
  const [n1, setN1] = useCalcParams("n1", mode === "gear" ? "20" : "4");
  const [n2, setN2] = useCalcParams("n2", mode === "gear" ? "60" : "12");
  const [rpm, setRpm] = useCalcParams("rpm", "1750");
  const [power, setPower] = useCalcParams("power", "5");
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    const N1 = parseFloat(n1) || 0;
    const N2 = parseFloat(n2) || 0;
    const RPM = parseFloat(rpm) || 0;
    const P = parseFloat(power) || 0;
    if (!N1 || !N2 || !RPM) return null;
    const ratio = N2 / N1;
    const outRpm = RPM / ratio;
    const torqueIn = units === "US"
      ? (P * 5252) / RPM
      : (P * 1000 * 9549) / RPM;
    const torqueOut = torqueIn * ratio * 0.97;
    return { ratio, outRpm, torqueIn, torqueOut };
  }, [n1, n2, rpm, power, units, mode]);

  const fmt2 = (v: number) => v.toFixed(2);
  const torqueUnit = units === "US" ? "lb·ft" : "N·m";
  const powerLabel = units === "US" ? "HP" : "kW";

  return (
    <>
      <SiteMeta
        title="Gear & Belt Drive Calculator | Speed Ratio, Output RPM, Torque — Kojie Tools"
        description="Calculate gear ratio, output RPM, and torque for spur gear drives and belt/chain drives. Input/output speed and torque from gear teeth count or pulley diameter."
        canonical={`https://kojie.works${BASE_URL}/gear-drive-calculator`}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-primary mb-1">Mechanical Engineering</p>
          <h1 className="text-3xl font-display font-bold text-foreground">Gear &amp; Belt Drive Calculator</h1>
          <p className="text-muted-foreground mt-2">Speed ratio, output RPM, and torque for gear drives and belt/chain drives. Assumes 97% mechanical efficiency.</p>
        </div>

        <div className="flex gap-2">
          {(["US", "SI"] as const).map(u => (
            <button key={u} onClick={() => setUnits(u)} className={`px-4 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${units === u ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary"}`}>{u === "US" ? "US (HP, lb·ft, RPM)" : "SI (kW, N·m, RPM)"}</button>
          ))}
        </div>

        <div className="flex gap-2">
          {(["gear", "belt"] as const).map(m => (
            <button key={m} onClick={() => setMode(m)} className={`px-4 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${mode === m ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary"}`}>{m === "gear" ? "Gear / Chain Drive" : "Belt / Pulley Drive"}</button>
          ))}
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">{mode === "gear" ? "Gear Teeth" : "Pulley / Sprocket Diameter"}</p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-semibold text-foreground">{mode === "gear" ? "Driver Teeth (N₁)" : `Driver Diameter ${units === "US" ? "(in)" : "(mm)"}`}</label>
              <p className="text-xs text-muted-foreground mb-1">{mode === "gear" ? "Number of teeth on input gear/sprocket" : "Diameter of the driving pulley or sprocket"}</p>
              <input type="number" min="1" value={n1} onChange={e => setN1(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">{mode === "gear" ? "Driven Teeth (N₂)" : `Driven Diameter ${units === "US" ? "(in)" : "(mm)"}`}</label>
              <p className="text-xs text-muted-foreground mb-1">{mode === "gear" ? "Number of teeth on output gear/sprocket" : "Diameter of the driven pulley or sprocket"}</p>
              <input type="number" min="1" value={n2} onChange={e => setN2(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Input Speed (RPM)</label>
              <p className="text-xs text-muted-foreground mb-1">Motor or driver shaft speed</p>
              <input type="number" min="1" value={rpm} onChange={e => setRpm(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Input Power ({powerLabel})</label>
              <p className="text-xs text-muted-foreground mb-1">Motor nameplate power rating</p>
              <input type="number" min="0.01" step="0.1" value={power} onChange={e => setPower(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
          </div>
        </div>

        {r && (
          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Drive Results</p>
            <div className="grid grid-cols-2 gap-4">
              {[
                { label: "Drive Ratio", value: `${fmt2(r.ratio)} : 1`, sub: `${r.ratio >= 1 ? "Speed reduction" : "Speed increase"}` },
                { label: "Output Speed", value: `${fmt2(r.outRpm)} RPM`, sub: "Driven shaft speed" },
                { label: `Input Torque`, value: `${fmt2(r.torqueIn)} ${torqueUnit}`, sub: "At driver shaft" },
                { label: `Output Torque`, value: `${fmt2(r.torqueOut)} ${torqueUnit}`, sub: "At driven shaft (97% eff.)" },
              ].map(({ label, value, sub }) => (
                <div key={label} className="rounded-xl border border-border bg-background p-4">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="text-xl font-bold text-primary mt-1">{value}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
                </div>
              ))}
            </div>
            <SaveToProject
              tool="gear-drive-calculator"
              toolLabel="Gear & Belt Drive Calculator"
              inputs={{ mode, n1, n2, rpm, power, units }}
              outputs={{ ratio: fmt2(r.ratio), outRpm: fmt2(r.outRpm), torqueIn: fmt2(r.torqueIn), torqueOut: fmt2(r.torqueOut) }}
            />
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
            <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Drive Engineering Reference</span>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
              <p><span className="text-foreground font-mono">Gear Ratio = N₂/N₁ = ω_in/ω_out</span> — For chains/sprockets, ratio is driven/driver teeth. For belt/pulleys, ratio is driven/driver diameter.</p>
              <p><span className="text-foreground font-mono">Torque_out = Torque_in × ratio × η</span> — η = mechanical efficiency (97% typical for spur gears, 98% for chain, 95–96% for V-belt).</p>
              <p>AGMA service factors: 1.0 (uniform load), 1.25 (moderate shock), 1.50–1.75 (heavy shock). Apply to required torque before selecting gear rating. Standards: AGMA 2001-D04, ISO 6336.</p>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
          <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <div className="text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Engineering Disclaimer.</strong> Results are for preliminary planning and educational reference only. Final drive selection must account for AGMA service factors, thermal ratings, mounting loads, and environmental conditions. Equipment selection for production machinery should be reviewed by a licensed Mechanical PE.
          </div>
        </div>
      </div>
    </>
  );
}
