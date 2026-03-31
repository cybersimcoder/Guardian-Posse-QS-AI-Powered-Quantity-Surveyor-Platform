import { useState, useMemo } from "react";
import { Activity, Info, ChevronDown, ChevronUp } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function fmt2(v: number) { return v.toFixed(2); }
function fmt1(v: number) { return v.toFixed(1); }

// Standard motor frame sizes (HP) for selection
const MOTOR_SIZES = [0.5, 0.75, 1, 1.5, 2, 3, 5, 7.5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 200, 250, 300, 350, 400, 450, 500];

export default function PumpCalculator() {
  const params = useCalcParams();
  const [flow, setFlow]       = useState(params.flow ?? "");        // GPM
  const [head, setHead]       = useState(params.head ?? "");        // feet TDH
  const [sg, setSg]           = useState(params.sg ?? "1.0");
  const [effPump, setEffPump] = useState(params.eff_pump ?? "75");  // %
  const [effMot, setEffMot]   = useState(params.eff_mot ?? "92");   // %
  const [rpm, setRpm]         = useState(params.rpm ?? "1750");     // RPM — 1750=4-pole 60Hz, 3600=2-pole, 1450=4-pole 50Hz
  const [sf, setSf]           = useState(params.sf ?? "1.15");      // Motor service factor (1.15 general, 1.25 API 610)
  const [units, setUnits]     = useState<"us" | "si">("us");
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    const Q   = parseFloat(flow)   || 0;     // GPM or m³/h
    const H   = parseFloat(head)   || 0;     // ft or m
    const SG  = parseFloat(sg)     || 1.0;
    const eP  = (parseFloat(effPump) || 75) / 100;
    const eM  = (parseFloat(effMot)  || 92) / 100;
    const N   = parseFloat(rpm)    || 1750;  // RPM
    const SF  = parseFloat(sf)     || 1.15;  // service factor
    if (Q <= 0 || H <= 0) return null;

    let bhp: number, kW: number, kWe: number;
    if (units === "us") {
      // BHP = (GPM × TDH × SG) / (3960 × η_pump)
      bhp = (Q * H * SG) / (3960 * eP);
      kW  = bhp * 0.7457;
    } else {
      // kW_hydraulic = (m³/h × m × SG × 9.81) / (3600 × η_pump)
      kW  = (Q * H * SG * 9.81) / (3600 * eP);
      bhp = kW / 0.7457;
    }
    kWe = kW / eM;             // motor electrical input kW
    const motorHP    = bhp / eM;         // motor HP required before service factor
    const motorHP_sf = motorHP * SF;     // with service factor applied

    // Recommended motor frame — sized to motorHP × service factor
    const rec = MOTOR_SIZES.find(m => m >= motorHP_sf) ?? MOTOR_SIZES[MOTOR_SIZES.length - 1];

    // Specific speed (US): Ns = (N × √Q_gpm) / H_ft^(3/4)
    const Q_gpm = units === "us" ? Q : Q * 4.4029;
    const H_ft  = units === "us" ? H : H * 3.2808;
    const Ns = H_ft > 0 ? (N * Math.sqrt(Q_gpm)) / Math.pow(H_ft, 0.75) : 0;
    const pumpType = Ns < 500 ? "Positive Displacement recommended" : Ns < 2000 ? "Centrifugal — Radial Flow" : Ns < 6000 ? "Centrifugal — Mixed Flow" : "Axial / Propeller";

    return { bhp, kW, kWe, motorHP, motorHP_sf, rec, Ns, pumpType, SG, eP, eM, N, SF };
  }, [flow, head, sg, effPump, effMot, rpm, sf, units]);

  return (
    <>
      <SiteMeta
        title="Pump BHP & Motor HP Calculator | Kojie.works"
        description="Calculate pump brake horsepower (BHP), motor HP, and electrical kW consumption for centrifugal pumps. Includes specific speed and motor frame selection. Free O&G engineering tool."
        canonical={`${BASE_URL}/pump-calculator`}
      />
      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wider font-mono">
              <Activity className="w-3.5 h-3.5 text-primary" />
              Oil & Gas / Process
            </div>
            <h1 className="text-3xl font-bold">Pump Head & BHP Calculator</h1>
            <p className="text-muted-foreground">Calculates brake horsepower, required motor HP, and electrical power consumption for centrifugal pumps. Also recommends pump type from specific speed.</p>
          </div>

          {/* Unit toggle */}
          <div className="flex gap-2 items-center">
            <span className="text-sm text-muted-foreground">Units:</span>
            {(["us", "si"] as const).map(u => (
              <button key={u} onClick={() => setUnits(u)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${units === u ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"}`}>
                {u === "us" ? "US (GPM, ft)" : "SI (m³/h, m)"}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Pump Inputs</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { label: `Flow Rate (${units === "us" ? "GPM" : "m³/h"})`, val: flow, set: setFlow, hint: units === "us" ? "US gallons per minute" : "Cubic meters per hour" },
                { label: `Total Dynamic Head — TDH (${units === "us" ? "feet" : "meters"})`, val: head, set: setHead, hint: "Static head + friction head + pressure head" },
                { label: "Specific Gravity (SG)", val: sg, set: setSg, hint: "Water = 1.0, crude oil ≈ 0.85–0.90, brine > 1.0" },
                { label: "Pump Efficiency (%)", val: effPump, set: setEffPump, hint: "Hydraulic + volumetric efficiency. Typical centrifugal: 65–85%" },
                { label: "Motor Efficiency (%)", val: effMot, set: setEffMot, hint: "Typical NEMA Premium: 90–95% for ≥10HP motors" },
                { label: "Pump Speed (RPM)", val: rpm, set: setRpm, hint: "60Hz: 1750=4-pole, 3600=2-pole. 50Hz: 1450=4-pole. VFD: enter design speed." },
                { label: "Motor Service Factor (SF)", val: sf, set: setSf, hint: "General service: 1.15. API 610 centrifugal pumps: 1.25. Applied to motor frame selection." },
              ].map(({ label, val, set, hint }) => (
                <div key={label} className="space-y-1">
                  <label className="text-sm font-medium">{label}</label>
                  <p className="text-xs text-muted-foreground">{hint}</p>
                  <input value={val} onChange={e => set(e.target.value)} placeholder="0"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
                </div>
              ))}
            </div>
          </div>

          {r && (
            <div className="space-y-4">
              {/* PD pump warning */}
              {r.Ns < 500 && (
                <div className="rounded-xl border border-orange-500/30 bg-orange-500/10 px-4 py-3 text-sm text-orange-300 flex gap-2">
                  <Activity className="w-4 h-4 shrink-0 mt-0.5 text-orange-400" />
                  <span><strong>Specific Speed {fmt1(r.Ns)} — Centrifugal pump is not recommended for this duty.</strong> Ns below 500 indicates a high-head, low-flow condition where centrifugal pumps are inefficient and prone to instability. A <strong>positive displacement pump</strong> (reciprocating, gear, screw) is the correct machine type for this operating point. BHP calculation is still shown for reference, but verify machine selection before proceeding.</span>
                </div>
              )}
              {/* Results grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {[
                  { label: "Brake Horsepower (BHP)",    value: `${fmt2(r.bhp)} HP`,       sub: "Shaft power required from motor", big: true },
                  { label: "Hydraulic Power",            value: `${fmt2(r.kW)} kW`,        sub: "Power delivered to fluid",       big: true },
                  { label: "Electrical Input",           value: `${fmt2(r.kWe)} kW`,       sub: "Motor electrical draw (AC)",     big: true },
                  { label: "Motor HP (calculated)",      value: `${fmt2(r.motorHP)} HP`,   sub: "BHP ÷ motor η (before SF)" },
                  { label: `Motor HP w/ ${r.SF}× SF`,   value: `${fmt2(r.motorHP_sf)} HP`, sub: "Used for frame selection" },
                  { label: "Recommended Frame",          value: `${r.rec} HP`,              sub: `Next NEMA size ≥ ${fmt2(r.motorHP_sf)} HP` },
                  { label: "Specific Speed (Ns)",        value: fmt1(r.Ns),                 sub: `${r.pumpType} (at ${r.N} RPM)` },
                ].map(m => (
                  <div key={m.label} className={`rounded-xl border border-border bg-card p-4 ${(m as any).big ? "border-primary/30 bg-primary/5" : ""}`}>
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                    <p className={`font-bold font-mono text-foreground mt-1 ${(m as any).big ? "text-2xl text-primary" : "text-lg"}`}>{m.value}</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{m.sub}</p>
                  </div>
                ))}
              </div>
              <SaveToProject
                tool="pump-calculator"
                toolLabel="Pump BHP Calculator"
                inputs={{ flow, head, sg, effPump, effMot, units }}
                outputs={{ bhp: r.bhp, kW: r.kW, kWe: r.kWe, motorHP: r.motorHP, recommendedFrame: r.rec, specificSpeed: r.Ns, pumpType: r.pumpType }}
              />
            </div>
          )}

          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
              <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Pump Engineering Reference</span>
              {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showRef && (
              <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
                <p><span className="text-foreground font-mono">BHP = (GPM × TDH × SG) / (3960 × η)</span></p>
                <p><span className="text-foreground font-mono">kW = (m³/h × H × SG × 9.81) / (3600 × η)</span></p>
                <p>Specific Speed Ns guides pump type selection. Ns &lt;500: PD pump. 500–2000: radial centrifugal. 2000–6000: mixed flow. &gt;6000: axial/propeller. Always add 15–25% service factor to motor HP and verify NPSH available &gt; NPSHr from manufacturer curve.</p>
                <p>Standards: HI 1.3 (ANSI/HI), API 610 (centrifugal pumps for petroleum), ASME PTC 8.2.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
