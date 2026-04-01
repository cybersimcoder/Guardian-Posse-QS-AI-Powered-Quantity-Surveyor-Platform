import { useState, useMemo } from "react";
import { Settings, Info, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

export default function BearingLifeCalculator() {
  const [units, setUnits] = useCalcParams<"US" | "SI">("units", "US");
  const [bearingType, setBearingType] = useCalcParams<"ball" | "roller">("bearingType", "ball");
  const [C, setC] = useCalcParams("C", "12000");
  const [P, setP] = useCalcParams("P", "3500");
  const [rpm, setRpm] = useCalcParams("rpm", "1750");
  const [a1, setA1] = useCalcParams("a1", "1.0");
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    const Cv = parseFloat(C) || 0;
    const Pv = parseFloat(P) || 0;
    const RPM = parseFloat(rpm) || 0;
    const A1 = parseFloat(a1) || 1;
    if (!Cv || !Pv || !RPM) return null;
    const p = bearingType === "ball" ? 3 : 10 / 3;
    const L10rev = Math.pow(Cv / Pv, p);
    const L10h = (L10rev * 1e6) / (RPM * 60);
    const L10h_adj = L10h * A1;
    const years = L10h_adj / 8760;
    const GreaseInterval = Math.min(L10h_adj * 0.1, 2000);
    return { L10rev, L10h, L10h_adj, years, GreaseInterval };
  }, [C, P, rpm, a1, bearingType]);

  const fmt0 = (v: number) => v.toFixed(0);
  const fmt2 = (v: number) => v.toFixed(2);
  const loadUnit = units === "US" ? "lbf" : "N";

  const convertLoad = (v: string) => {
    const n = parseFloat(v) || 0;
    return units === "US" ? n : n;
  };

  return (
    <>
      <SiteMeta
        title="Bearing Life Calculator L10 | ISO 281 Ball & Roller Bearing Life Hours — Kojie Tools"
        description="Calculate L10 bearing life in hours and years using ISO 281. Ball and roller bearings — dynamic load rating C, equivalent load P, RPM, and reliability adjustment factor a1."
        canonical={`https://kojie.works${BASE_URL}/bearing-life-calculator`}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-primary mb-1">Mechanical Engineering</p>
          <h1 className="text-3xl font-display font-bold text-foreground">Bearing Life Calculator (L10)</h1>
          <p className="text-muted-foreground mt-2">ISO 281 L10 bearing life — ball and roller bearings — from dynamic load rating, applied load, and speed.</p>
        </div>

        <div className="flex gap-2">
          {(["US", "SI"] as const).map(u => (
            <button key={u} onClick={() => setUnits(u)} className={`px-4 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${units === u ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary"}`}>{u === "US" ? "US (lbf)" : "SI (N)"}</button>
          ))}
        </div>

        <div className="flex gap-2">
          {(["ball", "roller"] as const).map(t => (
            <button key={t} onClick={() => setBearingType(t)} className={`px-4 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${bearingType === t ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary"}`}>{t === "ball" ? "Ball Bearing (p=3)" : "Roller Bearing (p=10/3)"}</button>
          ))}
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Bearing Inputs</p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-semibold text-foreground">Dynamic Load Rating C ({loadUnit})</label>
              <p className="text-xs text-muted-foreground mb-1">From bearing catalog (SKF, NSK, Timken, etc.)</p>
              <input type="number" min="1" value={C} onChange={e => setC(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Equivalent Bearing Load P ({loadUnit})</label>
              <p className="text-xs text-muted-foreground mb-1">Applied radial + axial combined load</p>
              <input type="number" min="1" value={P} onChange={e => setP(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Rotational Speed (RPM)</label>
              <p className="text-xs text-muted-foreground mb-1">Operating shaft speed</p>
              <input type="number" min="1" value={rpm} onChange={e => setRpm(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Reliability Factor a₁</label>
              <p className="text-xs text-muted-foreground mb-1">1.0 = 90% reliability (L10), 0.62 = 95%, 0.33 = 99%</p>
              <input type="number" min="0.01" max="2" step="0.01" value={a1} onChange={e => setA1(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
          </div>
        </div>

        {r && (
          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Bearing Life Results</p>
            <div className="grid grid-cols-2 gap-4">
              {[
                { label: "L10 Life (×10⁶ rev)", value: fmt2(r.L10rev), sub: "At 90% reliability" },
                { label: "L10h Life (base)", value: `${fmt0(r.L10h)} hr`, sub: "At a₁ = 1.0" },
                { label: "Adjusted Life (a₁ × L10h)", value: `${fmt0(r.L10h_adj)} hr`, sub: `At selected reliability` },
                { label: "Life in Years", value: `${fmt2(r.years)} yr`, sub: "Based on 8,760 hr/year" },
              ].map(({ label, value, sub }) => (
                <div key={label} className="rounded-xl border border-border bg-background p-4">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="text-xl font-bold text-primary mt-1">{value}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-primary/20 bg-primary/5 px-5 py-3 text-sm text-muted-foreground">
              Suggested relubrication interval: <strong className="text-primary">{fmt0(r.GreaseInterval)} hr</strong> (≈10% of adjusted L10h or 2,000 hr max — verify with manufacturer)
            </div>
            <SaveToProject
              tool="bearing-life-calculator"
              toolLabel="Bearing Life Calculator (L10)"
              inputs={{ bearingType, C, P, rpm, a1, units }}
              outputs={{ L10rev: fmt2(r.L10rev), L10h: fmt0(r.L10h), L10hAdj: fmt0(r.L10h_adj), years: fmt2(r.years) }}
            />
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
            <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Bearing Life Reference</span>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
              <p><span className="text-foreground font-mono">L10 = (C/P)^p</span> — L10 in millions of revolutions. p = 3 for ball bearings, 10/3 for roller bearings (ISO 281).</p>
              <p><span className="text-foreground font-mono">L10h = L10 × 10⁶ / (60 × n)</span> — Converts to hours at speed n (RPM).</p>
              <p>Equivalent dynamic load: P = X·Fr + Y·Fa where Fr = radial load, Fa = axial (thrust) load. X and Y factors from bearing catalog e-factor table.</p>
              <p>Standards: ISO 281:2007, ANSI/ABMA Std 9 (ball), Std 11 (roller). SKF recommends ISO 281 + a₂₃ (combined lubrication-contamination factor) for precision life estimates.</p>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
          <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <div className="text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Engineering Disclaimer.</strong> Results are for preliminary planning and maintenance reference only. Actual bearing life is affected by lubrication quality, contamination, mounting accuracy, and temperature. Always consult the bearing manufacturer's catalog and a licensed Mechanical PE for critical applications.
          </div>
        </div>
      </div>
    </>
  );
}
