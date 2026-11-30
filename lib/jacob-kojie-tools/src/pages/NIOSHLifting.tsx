import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, CheckCircle, XCircle, ShieldCheck } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}niosh-lifting-equation`;

// NIOSH 1994 Revised Lifting Equation constants
const LC = 51; // lbs — Load Constant

// Frequency Multiplier (FM) table — [lifts/min][duration (≤1hr, ≤2hr, ≤8hr)]
const FM_TABLE: Record<string, [number, number, number]> = {
  "0.2":  [1.00, 0.95, 0.85], "0.5": [0.97, 0.92, 0.81],
  "1":    [0.94, 0.88, 0.75], "2":   [0.91, 0.84, 0.65],
  "3":    [0.88, 0.79, 0.55], "4":   [0.84, 0.72, 0.45],
  "5":    [0.80, 0.60, 0.35], "6":   [0.75, 0.50, 0.27],
  "7":    [0.70, 0.42, 0.22], "8":   [0.60, 0.35, 0.18],
  "9":    [0.52, 0.30, 0.00], "10":  [0.45, 0.26, 0.00],
  "11":   [0.41, 0.23, 0.00], "12":  [0.37, 0.21, 0.00],
  "13":   [0.00, 0.00, 0.00], "14":  [0.00, 0.00, 0.00],
  "15":   [0.00, 0.00, 0.00],
};

// Coupling Multiplier (CM) — good / fair / poor
const CM_TABLE: Record<string, [number, number, number]> = {
  // [origin ≤30in, origin >30in, always]
  "good": [1.00, 1.00, 1.00],
  "fair": [0.95, 1.00, 0.95],
  "poor": [0.90, 0.90, 0.90],
};

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="p-4 bg-card border border-border rounded-xl text-center">
      <p className={`text-2xl font-mono font-bold ${color ?? "text-foreground"}`}>{value}</p>
      <p className="text-xs text-muted-foreground mt-1">{label}</p>
    </div>
  );
}

export default function NIOSHLifting() {
  const [weight,    setWeight]    = useState("");
  const [H,         setH]         = useState("10");
  const [V,         setV]         = useState("30");
  const [D,         setD]         = useState("20");
  const [A,         setA]         = useState("0");
  const [freqKey,   setFreqKey]   = useState("1");
  const [duration,  setDuration]  = useState("0");
  const [coupling,  setCoupling]  = useState("fair");

  type Result = { HM: number; VM: number; DM: number; AM: number; FM: number; CM: number; RWL: number; LI: number; };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  function calculate() {
    setError(""); setResult(null);
    const L   = parseFloat(weight);
    const h   = parseFloat(H);
    const v   = parseFloat(V);
    const d   = parseFloat(D);
    const a   = parseFloat(A) || 0;

    if (!L || L <= 0)  { setError("Enter a positive load weight."); return; }
    if (!h || h <= 0)  { setError("Horizontal distance must be > 0 in."); return; }
    if (v < 0 || v > 70) { setError("Vertical height must be 0–70 in."); return; }
    if (!d || d <= 0)  { setError("Vertical travel distance must be > 0 in."); return; }

    const HM = Math.min(10 / h, 1.0);
    const VM = 1 - 0.0075 * Math.abs(v - 30);
    const DM = Math.max(0.82 + (1.8 / Math.max(d, 10)), 0.0);
    const AM = 1 - 0.0032 * a;
    const fmRow = FM_TABLE[freqKey] ?? [1, 1, 1];
    const FM = fmRow[parseInt(duration)];
    const CM = CM_TABLE[coupling][v > 30 ? 1 : 0];

    const RWL = LC * HM * VM * DM * AM * FM * CM;
    const LI  = L / RWL;

    setResult({ HM, VM, DM, AM, FM, CM, RWL, LI });
  }

  const liColor = (v: number) => v <= 1 ? "text-emerald-400" : v <= 2 ? "text-yellow-400" : "text-red-400";
  const liLabel = (v: number) => v <= 1 ? "Acceptable — LI ≤ 1.0" : v <= 2 ? "Elevated risk — redesign recommended" : "High risk — must redesign task";

  return (
    <>
      <SiteMeta
        title="NIOSH Lifting Equation Calculator — Recommended Weight Limit & Lifting Index"
        description="Calculate RWL and Lifting Index using the 1994 NIOSH Revised Lifting Equation. All 6 task multipliers (HM, VM, DM, AM, FM, CM). Licensed ergonomics tool."
        keywords="NIOSH lifting equation calculator, recommended weight limit RWL, lifting index, ergonomics, OSHA manual handling"
        canonical={canonical}
        jsonLd={{
          "@context": "https://schema.org", "@type": "SoftwareApplication",
          "name": "NIOSH Lifting Equation Calculator", "applicationCategory": "Engineering",
          "description": "1994 NIOSH Revised Lifting Equation — RWL and Lifting Index calculator. Licensed ergonomics compliance tool.",
          "url": canonical, "isAccessibleForFree": true,
        }}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-lime-400/10 text-lime-400 border border-lime-400/20 shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold text-foreground">NIOSH Lifting Equation</h1>
              <span className="text-[13px] font-mono uppercase tracking-widest border rounded-full px-2 py-0.5 bg-lime-400/10 text-lime-400 border-lime-400/20">Licensed Bundle</span>
            </div>
            <p className="text-muted-foreground text-sm leading-relaxed">
              1994 NIOSH Revised Lifting Equation — calculates the Recommended Weight Limit (RWL) and Lifting Index (LI) for any manual lifting task. LI &gt; 1.0 indicates musculoskeletal injury risk.
            </p>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-3">Lifting Task Variables</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Actual Load Weight (lbs)</Label>
              <Input value={weight} onChange={e => setWeight(e.target.value)} placeholder="e.g. 35" />
            </div>
            <div className="space-y-1.5">
              <Label>Horizontal Distance — H (in)</Label>
              <Input value={H} onChange={e => setH(e.target.value)} placeholder="10" />
              <p className="text-xs text-muted-foreground">Hand to ankle mid-point horizontal distance at origin</p>
            </div>
            <div className="space-y-1.5">
              <Label>Vertical Height at Origin — V (in)</Label>
              <Input value={V} onChange={e => setV(e.target.value)} placeholder="30" />
              <p className="text-xs text-muted-foreground">Height of hands at lift origin; knuckle height ≈ 30 in</p>
            </div>
            <div className="space-y-1.5">
              <Label>Vertical Travel Distance — D (in)</Label>
              <Input value={D} onChange={e => setD(e.target.value)} placeholder="20" />
              <p className="text-xs text-muted-foreground">Vertical distance hands travel from origin to destination</p>
            </div>
            <div className="space-y-1.5">
              <Label>Asymmetry Angle — A (degrees)</Label>
              <Input value={A} onChange={e => setA(e.target.value)} placeholder="0" />
              <p className="text-xs text-muted-foreground">Angle of torso twist from sagittal plane; 0° = straight lift</p>
            </div>
            <div className="space-y-1.5">
              <Label>Lift Frequency (lifts / min)</Label>
              <Select value={freqKey} onValueChange={setFreqKey}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.keys(FM_TABLE).map(k => <SelectItem key={k} value={k}>{k} lifts/min</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Session Duration</Label>
              <Select value={duration} onValueChange={setDuration}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">≤ 1 hour</SelectItem>
                  <SelectItem value="1">1–2 hours</SelectItem>
                  <SelectItem value="2">2–8 hours</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Hand / Container Coupling</Label>
              <Select value={coupling} onValueChange={setCoupling}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="good">Good — handles, cut-outs, comfortable grip</SelectItem>
                  <SelectItem value="fair">Fair — some coupling but not optimal</SelectItem>
                  <SelectItem value="poor">Poor — no handles, slippery, awkward</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}
          <Button onClick={calculate} className="w-full bg-lime-500 hover:bg-lime-400 text-black font-bold">
            Calculate RWL & Lifting Index
          </Button>
        </div>

        {result && (
          <div className="space-y-4">
            <div className={`p-5 rounded-2xl border text-center ${result.LI <= 1 ? "bg-emerald-400/10 border-emerald-400/30" : result.LI <= 2 ? "bg-yellow-400/10 border-yellow-400/30" : "bg-red-400/10 border-red-400/30"}`}>
              <div className="flex items-center justify-center gap-2 mb-1">
                {result.LI <= 1 ? <CheckCircle className="w-5 h-5 text-emerald-400" /> : <XCircle className="w-5 h-5 text-red-400" />}
                <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">{liLabel(result.LI)}</span>
              </div>
              <p className={`text-5xl font-mono font-bold ${liColor(result.LI)}`}>LI = {result.LI.toFixed(2)}</p>
              <p className="text-sm text-muted-foreground mt-1">Lifting Index = {parseFloat(weight)} lbs ÷ RWL {result.RWL.toFixed(1)} lbs</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <Stat label="Recommended Weight Limit" value={`${result.RWL.toFixed(1)} lbs`} color="text-foreground" />
              <Stat label="Actual Load" value={`${parseFloat(weight)} lbs`} color={result.LI <= 1 ? "text-emerald-400" : "text-red-400"} />
              <Stat label="Margin / Excess" value={`${(result.RWL - parseFloat(weight)).toFixed(1)} lbs`} color={result.LI <= 1 ? "text-emerald-400" : "text-red-400"} />
            </div>

            <div className="bg-card border border-border rounded-2xl p-5 space-y-2">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Task Multipliers</p>
              {[
                { label: "HM — Horizontal Multiplier",  value: result.HM.toFixed(3), note: `10 / H = 10 / ${H} in` },
                { label: "VM — Vertical Multiplier",    value: result.VM.toFixed(3), note: `1 − 0.0075|V−30| = 1 − 0.0075×|${V}−30|` },
                { label: "DM — Distance Multiplier",    value: result.DM.toFixed(3), note: `0.82 + 1.8/D = 0.82 + 1.8/${D}` },
                { label: "AM — Asymmetry Multiplier",   value: result.AM.toFixed(3), note: `1 − 0.0032 × A = 1 − 0.0032 × ${A}°` },
                { label: "FM — Frequency Multiplier",   value: result.FM.toFixed(3), note: `${freqKey} lifts/min, ${["≤1 hr","1–2 hr","2–8 hr"][parseInt(duration)]}` },
                { label: "CM — Coupling Multiplier",    value: result.CM.toFixed(3), note: `${coupling} coupling, V ${parseFloat(V) > 30 ? ">" : "≤"} 30 in` },
              ].map(r => (
                <div key={r.label} className="flex justify-between items-start text-xs py-1.5 border-b border-border/40 last:border-0 gap-4">
                  <div>
                    <p className="font-semibold text-foreground">{r.label}</p>
                    <p className="text-muted-foreground/70 font-mono">{r.note}</p>
                  </div>
                  <span className="font-mono font-bold text-sm shrink-0">{r.value}</span>
                </div>
              ))}
              <div className="flex justify-between items-center pt-2 text-sm font-bold border-t border-border">
                <span>RWL = 51 × {[result.HM, result.VM, result.DM, result.AM, result.FM, result.CM].map(v => v.toFixed(3)).join(" × ")}</span>
                <span className="text-lime-400">{result.RWL.toFixed(2)} lbs</span>
              </div>
            </div>

            <div className="p-4 bg-lime-400/5 border border-lime-400/20 rounded-xl text-xs text-muted-foreground">
              <p className="font-semibold text-lime-400 text-[13px] uppercase tracking-widest mb-1">Standard Reference</p>
              <p>NIOSH Technical Report 94-110: Applications Manual for the Revised NIOSH Lifting Equation (1994). Load Constant (LC) = 51 lbs. OSHA uses this equation in ergonomics enforcement guidance. LI &gt; 1.0 = elevated risk; LI &gt; 3.0 = immediate intervention.</p>
            </div>
            <SaveToProject
              tool="niosh-lifting"
              toolLabel="NIOSH Lifting Equation"
              inputs={{ weight, H, V, D, A, freqKey, duration, coupling }}
              outputs={{ RWL_lbs: +result.RWL.toFixed(2), LI: +result.LI.toFixed(3) }}
              resultSummary={`LI ${result.LI.toFixed(2)} · RWL ${result.RWL.toFixed(1)} lbs · ${result.LI <= 1 ? "ACCEPTABLE" : result.LI <= 3 ? "ELEVATED RISK" : "IMMEDIATE ACTION"}`}
            />
          </div>
        )}
      </div>
    </>
  );
}
