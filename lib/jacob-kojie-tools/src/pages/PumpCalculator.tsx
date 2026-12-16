import { useState, useMemo } from "react";
import { Activity, Info, ChevronDown, ChevronUp, Zap } from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine, Dot
} from "recharts";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function fmt2(v: number) { return v.toFixed(2); }
function fmt1(v: number) { return v.toFixed(1); }

const MOTOR_SIZES = [0.5, 0.75, 1, 1.5, 2, 3, 5, 7.5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 200, 250, 300, 350, 400, 450, 500];

// System curve materials (Hazen-Williams C)
const PIPE_MATERIALS = [
  { label: "PVC / HDPE (C=150)",               C: 150 },
  { label: "New steel / galvanized (C=130)",    C: 130 },
  { label: "Cast iron, lined (C=120)",          C: 120 },
  { label: "Old cast iron (C=100)",             C: 100 },
  { label: "Concrete (C=100)",                  C: 100 },
  { label: "Corroded steel (C=80)",             C: 80  },
];

// Hazen-Williams head loss (ft) for a given flow (GPM), pipe D (in), length (ft), C factor
function hwHeadLoss(Q_gpm: number, D_in: number, L_ft: number, C: number): number {
  if (Q_gpm <= 0 || D_in <= 0 || L_ft <= 0 || C <= 0) return 0;
  // hf = 10.67 × L × Q^1.852 / (C^1.852 × D^4.87)  [units: ft, GPM, in]
  return 10.67 * L_ft * Math.pow(Q_gpm, 1.852) / (Math.pow(C, 1.852) * Math.pow(D_in, 4.87));
}

// Fit pump curve from 3 operating points: shutoff head H0, design (Qd, Hd), runout (Qr, Hr)
// Returns polynomial: H = a + b*Q + c*Q²
function fitPumpCurve(H0: number, Qd: number, Hd: number, Qr: number, Hr: number): [number, number, number] | null {
  // Solve 3x3 system: [[1, 0, 0], [1, Qd, Qd²], [1, Qr, Qr²]] [a,b,c] = [H0, Hd, Hr]
  if (H0 <= 0 || Qd <= 0 || Qr <= 0) return null;
  const det = Qd * Qr * Qr - Qr * Qd * Qd;
  if (Math.abs(det) < 1e-9) return null;
  const a = H0;
  // b and c from the 2-point system after substituting a=H0
  // [Qd, Qd²][b] = [Hd - H0]
  // [Qr, Qr²][c]   [Hr - H0]
  const d1 = Hd - H0, d2 = Hr - H0;
  const det2 = Qd * Qr * Qr - Qr * Qd * Qd;
  const b = (d1 * Qr * Qr - d2 * Qd * Qd) / det2;
  const c = (Qd * d2 - Qr * d1) / det2;
  return [a, b, c];
}

// Find operating point intersection (system curve = pump curve)
// System: H = Hs + K*Q^1.852, Pump: H = a + b*Q + c*Q²
// Binary search for Q where pumpH(Q) - sysH(Q) = 0
function findOperatingPoint(
  Hs: number, K_sys: number,
  pumpABC: [number, number, number]
): { Q: number; H: number } | null {
  const [a, b, c] = pumpABC;
  const pumpH = (Q: number) => a + b * Q + c * Q * Q;
  const sysH  = (Q: number) => Hs + K_sys * Math.pow(Q, 1.852);
  const f = (Q: number) => pumpH(Q) - sysH(Q);
  let lo = 0, hi = 5000, flo = f(lo), fhi = f(hi);
  if (flo * fhi > 0) return null; // no crossing
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) * flo < 0) { hi = mid; fhi = f(mid); }
    else { lo = mid; flo = f(mid); }
  }
  const Q = (lo + hi) / 2;
  const H = sysH(Q);
  return H > 0 ? { Q, H } : null;
}

export default function PumpCalculator() {
  const params = useCalcParams();

  // ── BHP inputs ──
  const [flow,    setFlow]    = useState(params.flow ?? "500");
  const [head,    setHead]    = useState(params.head ?? "120");
  const [sg,      setSg]      = useState(params.sg ?? "1.0");
  const [effPump, setEffPump] = useState(params.eff_pump ?? "75");
  const [effMot,  setEffMot]  = useState(params.eff_mot ?? "92");
  const [rpm,     setRpm]     = useState(params.rpm ?? "1750");
  const [sf,      setSf]      = useState(params.sf ?? "1.15");
  const [units,   setUnits]   = useState<"us" | "si">("us");
  const [showRef, setShowRef] = useState(false);
  const [tab,     setTab]     = useState<"bhp" | "system" | "affinity">("bhp");

  // ── System Curve inputs ──
  const [Hs,      setHs]      = useState("40");     // static head (ft)
  const [pipeD,   setPipeD]   = useState("4");      // pipe OD inches
  const [pipeL,   setPipeL]   = useState("500");    // pipe length ft
  const [matIdx,  setMatIdx]  = useState(0);

  // ── Pump Curve (3 point) ──
  const [pH0,     setPH0]     = useState("180");   // shutoff head (ft)
  const [pQd,     setPQd]     = useState("500");   // design flow
  const [pHd,     setPHd]     = useState("120");   // design head
  const [pQr,     setPQr]     = useState("750");   // runout flow
  const [pHr,     setPHr]     = useState("70");    // runout head

  // ── Affinity Laws ──
  const [rpmNew,  setRpmNew]  = useState("1400");

  // ── BHP result ──
  const r = useMemo(() => {
    const Q  = parseFloat(flow) || 0;
    const H  = parseFloat(head) || 0;
    const SG = parseFloat(sg)   || 1.0;
    const eP = (parseFloat(effPump) || 75) / 100;
    const eM = (parseFloat(effMot)  || 92) / 100;
    const N  = parseFloat(rpm)  || 1750;
    const SF = parseFloat(sf)   || 1.15;
    if (Q <= 0 || H <= 0) return null;
    let bhp: number, kW: number;
    if (units === "us") {
      bhp = (Q * H * SG) / (3960 * eP);
      kW  = bhp * 0.7457;
    } else {
      kW  = (Q * H * SG * 9.81) / (3600 * eP);
      bhp = kW / 0.7457;
    }
    const kWe = kW / eM;
    const motorHP    = bhp / eM;
    const motorHP_sf = motorHP * SF;
    const rec = MOTOR_SIZES.find(m => m >= motorHP_sf) ?? MOTOR_SIZES[MOTOR_SIZES.length - 1];
    const Q_gpm = units === "us" ? Q : Q * 4.4029;
    const H_ft  = units === "us" ? H : H * 3.2808;
    const Ns = H_ft > 0 ? (N * Math.sqrt(Q_gpm)) / Math.pow(H_ft, 0.75) : 0;
    const pumpType = Ns < 500 ? "Positive Displacement recommended" : Ns < 2000 ? "Centrifugal — Radial Flow" : Ns < 6000 ? "Centrifugal — Mixed Flow" : "Axial / Propeller";
    return { bhp, kW, kWe, motorHP, motorHP_sf, rec, Ns, pumpType, SG, eP, eM, N, SF };
  }, [flow, head, sg, effPump, effMot, rpm, sf, units]);

  // ── System + Pump Curve ──
  const curves = useMemo(() => {
    const mat   = PIPE_MATERIALS[matIdx];
    const D_in  = parseFloat(pipeD) || 0;
    const L_ft  = parseFloat(pipeL) || 0;
    const Hs_ft = parseFloat(Hs)    || 0;
    const H0    = parseFloat(pH0)   || 0;
    const Qd    = parseFloat(pQd)   || 0;
    const Hd    = parseFloat(pHd)   || 0;
    const Qr    = parseFloat(pQr)   || 0;
    const Hr    = parseFloat(pHr)   || 0;

    if (D_in <= 0 || L_ft <= 0) return null;

    // System curve: H = Hs + hf(Q)
    const K_sys = D_in > 0 && L_ft > 0
      ? 10.67 * L_ft / (Math.pow(mat.C, 1.852) * Math.pow(D_in, 4.87))
      : 0;

    // Pump curve polynomial
    const abc = H0 > 0 && Qd > 0 && Qr > 0 ? fitPumpCurve(H0, Qd, Hd, Qr, Hr) : null;

    // Generate chart data
    const Qmax = abc ? Math.max(Qr * 1.1, 1000) : 1000;
    const points: { Q: number; sys: number; pump: number | undefined }[] = [];
    for (let i = 0; i <= 50; i++) {
      const Q = (Qmax / 50) * i;
      const sysH  = Hs_ft + K_sys * Math.pow(Q, 1.852);
      const pumpH = abc ? abc[0] + abc[1] * Q + abc[2] * Q * Q : undefined;
      if (sysH >= 0 && (pumpH === undefined || pumpH >= 0)) {
        points.push({ Q: Math.round(Q), sys: Math.round(sysH * 10) / 10, pump: pumpH !== undefined ? Math.round(pumpH * 10) / 10 : undefined });
      }
    }

    // Operating point
    const op = abc ? findOperatingPoint(Hs_ft, K_sys, abc) : null;

    return { points, op, K_sys, abc, Hs_ft };
  }, [matIdx, pipeD, pipeL, Hs, pH0, pQd, pHd, pQr, pHr]);

  // ── Affinity Laws ──
  const affinity = useMemo(() => {
    const N1 = parseFloat(rpm)    || 1750;
    const N2 = parseFloat(rpmNew) || 1400;
    const Q1 = parseFloat(flow)   || 0;
    const H1 = parseFloat(head)   || 0;
    if (N1 <= 0 || N2 <= 0) return null;
    const ratio = N2 / N1;
    const Q2 = Q1 * ratio;
    const H2 = H1 * ratio * ratio;
    const P2_ratio = ratio * ratio * ratio; // P ∝ N³
    const bhp1 = r?.bhp ?? 0;
    const P2 = bhp1 * P2_ratio;
    return { N1, N2, ratio, Q1, Q2, H1, H2, P1: bhp1, P2 };
  }, [rpm, rpmNew, flow, head, r]);

  return (
    <>
      <SiteMeta
        title="Pump System Curve & BHP Calculator | Kojie.works"
        description="Centrifugal pump calculator with system curve and pump curve intersection. Calculate BHP, motor HP, specific speed, system resistance curve (Hazen-Williams), operating point, and affinity laws for speed changes. US and SI units."
        canonical={`${BASE_URL}/pump-calculator`}
      />
      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wider font-mono">
              <Activity className="w-3.5 h-3.5 text-primary" />
              Oil & Gas / Process Engineering
            </div>
            <h1 className="text-3xl font-bold">Pump System Curve Calculator</h1>
            <p className="text-muted-foreground text-sm">Brake horsepower, motor selection, system resistance curve (Hazen-Williams), pump curve intersection, and affinity law speed scaling.</p>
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

          {/* Tabs */}
          <div className="flex border-b border-border">
            {[
              { key: "bhp",     label: "Pump BHP / Motor Sizing" },
              { key: "system",  label: "System + Pump Curve" },
              { key: "affinity",label: "Affinity Laws" },
            ].map(t => (
              <button key={t.key} onClick={() => setTab(t.key as typeof tab)}
                className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors -mb-px ${tab === t.key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
                {t.label}
              </button>
            ))}
          </div>

          {/* ── TAB 1: BHP ── */}
          {tab === "bhp" && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
                <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Pump Inputs</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    { label: `Flow Rate (${units === "us" ? "GPM" : "m³/h"})`, val: flow, set: setFlow, hint: units === "us" ? "US gallons per minute" : "Cubic meters per hour" },
                    { label: `TDH (${units === "us" ? "ft" : "m"})`, val: head, set: setHead, hint: "Total dynamic head = static + friction + pressure head" },
                    { label: "Specific Gravity (SG)", val: sg, set: setSg, hint: "Water = 1.0, crude oil ≈ 0.85–0.90, brine > 1.0" },
                    { label: "Pump Efficiency (%)", val: effPump, set: setEffPump, hint: "Hydraulic + volumetric efficiency. Centrifugal: 65–85%" },
                    { label: "Motor Efficiency (%)", val: effMot, set: setEffMot, hint: "NEMA Premium: 90–95% for ≥10HP motors" },
                    { label: "Pump Speed (RPM)", val: rpm, set: setRpm, hint: "60Hz: 1750=4-pole, 3600=2-pole. 50Hz: 1450=4-pole." },
                    { label: "Motor Service Factor (SF)", val: sf, set: setSf, hint: "General service: 1.15. API 610: 1.25." },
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
                  {r.Ns < 500 && (
                    <div className="rounded-xl border border-orange-500/30 bg-orange-500/10 px-4 py-3 text-sm text-orange-300 flex gap-2">
                      <Activity className="w-4 h-4 shrink-0 mt-0.5 text-orange-400" />
                      <span><strong>Specific Speed {fmt1(r.Ns)} — Centrifugal pump not recommended.</strong> Ns below 500 → high-head, low-flow — consider a positive displacement pump.</span>
                    </div>
                  )}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                    {[
                      { label: "Brake Horsepower (BHP)",    value: `${fmt2(r.bhp)} HP`,       big: true },
                      { label: "Hydraulic Power",            value: `${fmt2(r.kW)} kW`,         big: true },
                      { label: "Electrical Input",           value: `${fmt2(r.kWe)} kW`,        big: true },
                      { label: "Motor HP (calculated)",      value: `${fmt2(r.motorHP)} HP` },
                      { label: `Motor HP w/ ${r.SF}× SF`,   value: `${fmt2(r.motorHP_sf)} HP` },
                      { label: "Recommended Frame",          value: `${r.rec} HP` },
                      { label: "Specific Speed (Ns)",        value: fmt1(r.Ns), sub: r.pumpType },
                    ].map(m => (
                      <div key={m.label} className={`rounded-xl border p-4 ${(m as any).big ? "border-primary/30 bg-primary/5" : "border-border bg-card"}`}>
                        <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                        <p className={`font-bold font-mono text-foreground mt-1 ${(m as any).big ? "text-2xl text-primary" : "text-lg"}`}>{m.value}</p>
                        {(m as any).sub && <p className="text-xs text-muted-foreground mt-0.5">{(m as any).sub}</p>}
                      </div>
                    ))}
                  </div>
                  <SaveToProject tool="pump-calculator" toolLabel="Pump BHP Calculator"
                    inputs={{ flow, head, sg, effPump, effMot, units }}
                    outputs={{ bhp: r.bhp, kW: r.kW, kWe: r.kWe, motorHP: r.motorHP, recommendedFrame: r.rec, Ns: r.Ns }} />
                </div>
              )}
            </div>
          )}

          {/* ── TAB 2: System + Pump Curve ── */}
          {tab === "system" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {/* System Curve */}
                <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
                  <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">System Curve (Hazen-Williams)</h2>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs text-muted-foreground mb-1">Static Head / Elevation + Pressure Head (ft)</label>
                      <input value={Hs} onChange={e => setHs(e.target.value)} placeholder="40"
                        className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary" />
                    </div>
                    <div>
                      <label className="block text-xs text-muted-foreground mb-1">Pipe Inside Diameter (inches)</label>
                      <input value={pipeD} onChange={e => setPipeD(e.target.value)} placeholder="4"
                        className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary" />
                    </div>
                    <div>
                      <label className="block text-xs text-muted-foreground mb-1">Total Pipe Equivalent Length (ft)</label>
                      <input value={pipeL} onChange={e => setPipeL(e.target.value)} placeholder="500"
                        className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary" />
                      <p className="text-xs text-muted-foreground mt-1">Include fittings (×1.3–1.5 multiplier on straight pipe length)</p>
                    </div>
                    <div>
                      <label className="block text-xs text-muted-foreground mb-1">Pipe Material / C Factor</label>
                      <select value={matIdx} onChange={e => setMatIdx(Number(e.target.value))}
                        className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm">
                        {PIPE_MATERIALS.map((m, i) => <option key={i} value={i}>{m.label}</option>)}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Pump Curve */}
                <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
                  <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Pump Curve (3 Operating Points)</h2>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs text-muted-foreground mb-1">Shutoff Head H₀ (ft, Q=0)</label>
                      <input value={pH0} onChange={e => setPH0(e.target.value)} placeholder="180"
                        className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary" />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs text-muted-foreground mb-1">Design Flow (GPM)</label>
                        <input value={pQd} onChange={e => setPQd(e.target.value)} placeholder="500"
                          className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary" />
                      </div>
                      <div>
                        <label className="block text-xs text-muted-foreground mb-1">Design Head (ft)</label>
                        <input value={pHd} onChange={e => setPHd(e.target.value)} placeholder="120"
                          className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs text-muted-foreground mb-1">Runout Flow (GPM)</label>
                        <input value={pQr} onChange={e => setPQr(e.target.value)} placeholder="750"
                          className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary" />
                      </div>
                      <div>
                        <label className="block text-xs text-muted-foreground mb-1">Runout Head (ft)</label>
                        <input value={pHr} onChange={e => setPHr(e.target.value)} placeholder="70"
                          className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary" />
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">Enter points from the manufacturer pump curve. Shutoff = max head at zero flow. Runout = max flow at minimum head.</p>
                  </div>
                </div>
              </div>

              {curves && (
                <>
                  {/* Operating Point Summary */}
                  {curves.op && (
                    <div className="grid grid-cols-3 gap-3">
                      <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
                        <p className="text-[13px] uppercase tracking-wide text-muted-foreground">Operating Flow</p>
                        <p className="font-bold font-mono text-xl text-primary mt-1">{fmt1(curves.op.Q)} <span className="text-sm font-normal text-muted-foreground">GPM</span></p>
                      </div>
                      <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
                        <p className="text-[13px] uppercase tracking-wide text-muted-foreground">Operating Head</p>
                        <p className="font-bold font-mono text-xl text-primary mt-1">{fmt1(curves.op.H)} <span className="text-sm font-normal text-muted-foreground">ft</span></p>
                      </div>
                      <div className="rounded-xl border border-secondary/20 bg-secondary/5 p-4">
                        <p className="text-[13px] uppercase tracking-wide text-muted-foreground">Static Head</p>
                        <p className="font-bold font-mono text-xl text-secondary mt-1">{parseFloat(Hs) || 0} <span className="text-sm font-normal text-muted-foreground">ft</span></p>
                      </div>
                    </div>
                  )}

                  {/* Recharts */}
                  <div className="rounded-2xl border border-border bg-card p-5">
                    <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-4">System Curve vs. Pump Curve</h3>
                    <ResponsiveContainer width="100%" height={320}>
                      <LineChart data={curves.points} margin={{ top: 5, right: 30, left: 10, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis dataKey="Q" label={{ value: "Flow (GPM)", position: "insideBottom", offset: -3, fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                        <YAxis label={{ value: "Head (ft)", angle: -90, position: "insideLeft", offset: 10, fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                        <Tooltip
                          contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: 12 }}
                          labelFormatter={v => `Flow: ${v} GPM`}
                          formatter={(v: number, name: string) => [`${v} ft`, name === "sys" ? "System Curve" : "Pump Curve"]}
                        />
                        <Legend formatter={v => v === "sys" ? "System Curve" : "Pump Curve"} wrapperStyle={{ fontSize: 12 }} />
                        <Line type="monotone" dataKey="sys"  stroke="#3b82f6" strokeWidth={2} dot={false} name="sys" />
                        <Line type="monotone" dataKey="pump" stroke="#f97316" strokeWidth={2} dot={false} name="pump" connectNulls={false} />
                        {curves.op && (
                          <ReferenceLine x={Math.round(curves.op.Q)} stroke="#22c55e" strokeWidth={2} strokeDasharray="4 4" label={{ value: `OP: ${fmt1(curves.op.Q)} GPM`, fill: "#22c55e", fontSize: 12.5, position: "top" }} />
                        )}
                      </LineChart>
                    </ResponsiveContainer>
                    {!curves.op && curves.points.some(p => p.pump !== undefined) && (
                      <p className="text-xs text-yellow-400 text-center mt-2">No intersection found — the pump curve and system curve may not cross in the displayed flow range. Check your shutoff head vs. static head, and runout flow range.</p>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* ── TAB 3: Affinity Laws ── */}
          {tab === "affinity" && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
                <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Affinity Laws — Speed Change (ANSI/HI)</h2>
                <p className="text-xs text-muted-foreground">For a centrifugal pump operating on a VFD or different impeller speed, apply the affinity laws: Q ∝ N, H ∝ N², P ∝ N³. Use the BHP tab to set design point first.</p>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-muted-foreground mb-1">Original Speed N₁ (RPM)</label>
                    <input value={rpm} readOnly className="w-full bg-muted/20 border border-border rounded-lg px-3 py-2 text-sm font-mono text-muted-foreground" />
                    <p className="text-xs text-muted-foreground mt-1">From BHP tab (edit there)</p>
                  </div>
                  <div>
                    <label className="block text-xs text-muted-foreground mb-1">New Speed N₂ (RPM)</label>
                    <input type="number" min="100" max="5000" value={rpmNew} onChange={e => setRpmNew(e.target.value)}
                      className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary" />
                    <p className="text-xs text-muted-foreground mt-1">VFD output, sheave change, or trimmed impeller</p>
                  </div>
                </div>
              </div>

              {affinity && (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-4">
                    {[
                      { label: "Speed Ratio N₂/N₁", value: `${(affinity.ratio*100).toFixed(1)}%` },
                      { label: "New Flow Q₂", value: `${fmt1(affinity.Q2)} GPM`, primary: true },
                      { label: "New Head H₂", value: `${fmt1(affinity.H2)} ft`, primary: true },
                    ].map(m => (
                      <div key={m.label} className={`rounded-xl border p-4 ${(m as any).primary ? "border-primary/30 bg-primary/5" : "border-border bg-card"}`}>
                        <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                        <p className={`font-bold font-mono mt-1 ${(m as any).primary ? "text-xl text-primary" : "text-lg text-foreground"}`}>{m.value}</p>
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    {[
                      { label: "Original BHP P₁", value: `${fmt2(affinity.P1)} HP` },
                      { label: "New BHP P₂", value: `${fmt2(affinity.P2)} HP`, primary: true },
                      { label: "Power Reduction", value: `${(100*(1-affinity.P2/Math.max(affinity.P1,0.001))).toFixed(1)}%${affinity.P2 < affinity.P1 ? " savings" : " increase"}`, primary: affinity.P2 < affinity.P1 },
                    ].map(m => (
                      <div key={m.label} className={`rounded-xl border p-4 ${(m as any).primary ? "border-secondary/30 bg-secondary/5" : "border-border bg-card"}`}>
                        <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                        <p className={`font-bold font-mono mt-1 ${(m as any).primary ? "text-xl text-secondary" : "text-lg text-foreground"}`}>{m.value}</p>
                      </div>
                    ))}
                  </div>
                  <div className="bg-muted/20 rounded-xl p-4 text-xs text-muted-foreground space-y-1">
                    <p className="font-mono">Q₂/Q₁ = N₂/N₁ = {affinity.ratio.toFixed(3)} → Q₂ = {fmt1(affinity.Q1)} × {affinity.ratio.toFixed(3)} = <strong className="text-foreground">{fmt1(affinity.Q2)} GPM</strong></p>
                    <p className="font-mono">H₂/H₁ = (N₂/N₁)² = {(affinity.ratio**2).toFixed(3)} → H₂ = {fmt1(affinity.H1)} × {(affinity.ratio**2).toFixed(3)} = <strong className="text-foreground">{fmt1(affinity.H2)} ft</strong></p>
                    <p className="font-mono">P₂/P₁ = (N₂/N₁)³ = {(affinity.ratio**3).toFixed(3)} → P₂ = {fmt2(affinity.P1)} × {(affinity.ratio**3).toFixed(3)} = <strong className="text-foreground">{fmt2(affinity.P2)} HP</strong></p>
                    <p className="mt-2">ANSI/HI 1.3 Affinity Laws. Valid for geometrically similar operating points on the same pump. Does not account for changes in pump efficiency at off-design speeds. For VFD applications, verify motor insulation class (NEMA MG1-31) and VFD harmonic limits.</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Reference */}
          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
              <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Pump Engineering Reference</span>
              {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showRef && (
              <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-2">
                <p><span className="text-foreground font-mono">BHP = (GPM × TDH × SG) / (3960 × η_pump)</span></p>
                <p><span className="text-foreground font-mono">kW  = (m³/h × H × SG × 9.81) / (3600 × η_pump)</span></p>
                <p><span className="text-foreground font-mono">H_sys = H_static + 10.67 × L × Q^1.852 / (C^1.852 × D^4.87)</span>  (Hazen-Williams)</p>
                <p>Specific Speed Ns guides pump type: Ns below 500 → PD pump; 500–2000 → radial centrifugal; 2000–6000 → mixed flow; above 6000 → axial/propeller.</p>
                <p>Standards: HI 1.3 (ANSI/HI centrifugal), API 610 (petroleum centrifugal), ASME PTC 8.2.</p>
              </div>
            )}
          </div>

        </div>
      </div>
    </>
  );
}
