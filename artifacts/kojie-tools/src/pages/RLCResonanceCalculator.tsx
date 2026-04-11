import { useState } from "react";
import { Radio, ChevronDown, ChevronUp, AlertTriangle, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}rlc-resonance`;

function fmtF(f: number): string {
  if (f >= 1e9) return `${(f/1e9).toPrecision(4)} GHz`;
  if (f >= 1e6) return `${(f/1e6).toPrecision(4)} MHz`;
  if (f >= 1e3) return `${(f/1e3).toPrecision(4)} kHz`;
  return `${f.toPrecision(4)} Hz`;
}
function fmtZ(z: number): string {
  if (z >= 1e6) return `${(z/1e6).toFixed(3)} MΩ`;
  if (z >= 1e3) return `${(z/1e3).toFixed(3)} kΩ`;
  return `${z.toFixed(3)} Ω`;
}

// Generate impedance vs frequency sweep (±2 decades from f0)
function sweep(R: number, L: number, C: number, topology: "series" | "parallel", f0: number, n = 80) {
  const fMin = f0 / 100; const fMax = f0 * 100;
  const points: { f: number; Z: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const f = fMin * Math.pow(fMax / fMin, i / n);
    const w = 2 * Math.PI * f;
    let Z: number;
    if (topology === "series") {
      const Zr = R;
      const ZL = w * L;
      const Zc = 1 / (w * C);
      Z = Math.sqrt(Zr * Zr + (ZL - Zc) ** 2);
    } else {
      const w2 = w * w;
      const denom = (1 - w2 * L * C) ** 2 + (w * C * R) ** 2;
      Z = Math.sqrt(L * L / (C * C) / denom + (R / (w * C)) ** 2);
      // Simplified: |Z_par| = 1/Y where Y = 1/jωL + 1/R + jωC
      // Re(Y) = 1/R, Im(Y) = ωC - 1/(ωL)
      const Yre = 1/R, Yim = w*C - 1/(w*L);
      Z = 1 / Math.sqrt(Yre*Yre + Yim*Yim);
    }
    points.push({ f, Z });
  }
  return points;
}

interface Result {
  topology: "series" | "parallel";
  R: number; L: number; C: number;
  f0: number; omega0: number;
  Q: number;
  BW: number; f_lower: number; f_upper: number;
  Z_resonance: number;
  XL_at_f0: number; XC_at_f0: number;
  // Series specific
  Vr_Vs?: number;
  // Parallel specific
  Z_parallel_peak?: number;
}

export default function RLCResonanceCalculator() {
  const [topology, setTopology] = useState<"series"|"parallel">("series");
  const [R,  setR]  = useState("");   // Ω
  const [L,  setL]  = useState("");   // mH
  const [C,  setC]  = useState("");   // μF

  const [showRef, setShowRef] = useState(false);
  const [result, setResult]   = useState<Result | null>(null);
  const [chart,  setChart]    = useState<{ f: number; Z: number }[]>([]);
  const [error,  setError]    = useState("");

  function calculate() {
    setError(""); setResult(null); setChart([]);
    const Rn = parseFloat(R);
    const Ln = parseFloat(L) * 1e-3;
    const Cn = parseFloat(C) * 1e-6;
    if (!Rn||Rn<0)    { setError("Enter a non-negative resistance (Ω)"); return; }
    if (!Ln||Ln<=0)   { setError("Enter a positive inductance (mH)"); return; }
    if (!Cn||Cn<=0)   { setError("Enter a positive capacitance (μF)"); return; }

    const f0     = 1 / (2 * Math.PI * Math.sqrt(Ln * Cn));
    const omega0 = 2 * Math.PI * f0;
    const XL     = omega0 * Ln;
    const XC     = 1 / (omega0 * Cn);

    let Q: number, Z_res: number, BW: number;

    if (topology === "series") {
      // Series RLC: Z = R + j(ωL - 1/ωC)
      Q   = (1/Rn) * Math.sqrt(Ln/Cn);   // or XL/R
      Z_res = Rn;
      BW  = Rn / (2 * Math.PI * Ln);
    } else {
      // Parallel RLC (ideal — real inductor resistance in series with L)
      Q   = Rn * Math.sqrt(Cn/Ln);
      Z_res = Rn; // at resonance, imaginary parts cancel: Z_par = R (purely resistive for ideal parallel)
      // More precisely for ideal parallel: Z = L/(CR) at resonance
      Z_res = Ln / (Cn * Rn);
      BW  = 1 / (2 * Math.PI * Rn * Cn);
    }

    const f_lower = f0 - BW / 2;
    const f_upper = f0 + BW / 2;

    const pts = sweep(Rn, Ln, Cn, topology, f0);
    setChart(pts);

    setResult({
      topology, R: Rn, L: Ln, C: Cn,
      f0, omega0,
      Q: parseFloat(Q.toFixed(3)),
      BW, f_lower: Math.max(f_lower, 0), f_upper,
      Z_resonance: Z_res,
      XL_at_f0: XL, XC_at_f0: XC,
    });
  }

  // Tiny ASCII-style bar chart of impedance vs frequency
  function ChartBar() {
    if (!chart.length || !result) return null;
    const maxZ = Math.max(...chart.map(p => p.Z));
    const H = 60;
    const W = chart.length;
    const viewBox = `0 0 ${W} ${H}`;
    const polyline = chart.map((p, i) => {
      const x = i;
      const y = H - (p.Z / maxZ) * H * 0.9;
      return `${x},${y}`;
    }).join(" ");

    // Mark f0
    const f0idx = chart.reduce((best, p, i) =>
      Math.abs(p.f - result.f0) < Math.abs(chart[best].f - result.f0) ? i : best, 0);

    return (
      <div className="mt-4">
        <p className="text-xs text-muted-foreground mb-1 uppercase tracking-widest">Impedance |Z| vs Frequency</p>
        <svg viewBox={viewBox} className="w-full h-24 rounded-lg bg-black/30" preserveAspectRatio="none">
          <polyline points={polyline} fill="none" stroke="var(--clr-ok)" strokeWidth="1.5"/>
          <line x1={f0idx} y1={0} x2={f0idx} y2={H} stroke="#facc15" strokeWidth="1" strokeDasharray="3,2"/>
        </svg>
        <div className="flex justify-between text-xs text-muted-foreground mt-1">
          <span>f₀/100</span>
          <span className="text-yellow-400">— f₀ = {fmtF(result.f0)}</span>
          <span>f₀×100</span>
        </div>
      </div>
    );
  }

  return (
    <>
      <SiteMeta
        title="RLC Resonance Calculator — Series & Parallel, f₀, Q Factor, Bandwidth"
        description="Series and parallel RLC circuit resonant frequency, Q factor, bandwidth, impedance at resonance, and reactance. Includes impedance vs frequency sweep chart."
        canonical={canonical}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <nav className="text-xs text-muted-foreground mb-4 flex items-center gap-1.5">
          <span>COMPUTER &amp; ELECTRONICS</span><span className="opacity-40">/</span><span>ANALOG CIRCUITS</span>
        </nav>

        <div className="flex items-start gap-3 mb-6">
          <Radio className="text-primary mt-1 shrink-0" size={22} />
          <div>
            <h1 className="text-3xl font-display font-bold tracking-tight">RLC Resonance Calculator</h1>
            <p className="text-muted-foreground mt-1">
              Series and parallel RLC — resonant frequency f₀, Q factor, 3 dB bandwidth, half-power frequencies, impedance at resonance, and a log-scale impedance sweep chart.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 mb-5 space-y-4">
          <div className="flex gap-2 mb-2">
            {(["series","parallel"] as const).map(t => (
              <button key={t} onClick={() => { setTopology(t); setError(""); setResult(null); setChart([]); }}
                className={`px-5 py-2 rounded-full text-sm font-semibold border transition-colors ${
                  topology === t ? "bg-primary text-black border-primary" : "border-border text-muted-foreground hover:border-primary/50"
                }`}>
                {t === "series" ? "Series RLC" : "Parallel RLC"}
              </button>
            ))}
          </div>

          <p className="text-xs text-muted-foreground">
            {topology === "series"
              ? "Series RLC: minimum impedance at resonance. Used in bandpass filters, series-resonant converters, and impedance matching."
              : "Parallel RLC: maximum impedance at resonance (tank circuit). Used in RF amplifiers, oscillators, and notch filters."}
          </p>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Resistance R (Ω)</label>
              <input type="number" min="0" step="any" value={R} onChange={e => setR(e.target.value)}
                placeholder={topology === "series" ? "e.g. 10" : "e.g. 10000"}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              <p className="text-xs text-muted-foreground mt-1">
                {topology === "series" ? "Series loss resistance" : "Parallel load resistance"}
              </p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Inductance L (mH)</label>
              <input type="number" min="0" step="any" value={L} onChange={e => setL(e.target.value)}
                placeholder="e.g. 10"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Capacitance C (μF)</label>
              <input type="number" min="0" step="any" value={C} onChange={e => setC(e.target.value)}
                placeholder="e.g. 0.01"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>
          </div>

          {error && (
            <div className="flex gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/30 rounded-xl p-3">
              <AlertTriangle size={14} className="shrink-0 mt-0.5"/>{error}
            </div>
          )}

          <button onClick={calculate}
            className="w-full bg-primary text-black font-bold py-2.5 rounded-xl hover:bg-primary/90 transition-colors">
            Calculate Resonance →
          </button>
        </div>

        {result && (
          <div className="space-y-4">
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-6">
              <p className="text-xs font-mono text-primary uppercase tracking-widest mb-4">
                {topology === "series" ? "Series" : "Parallel"} RLC — Result
              </p>

              <div className="grid grid-cols-2 gap-4 mb-4">
                <div className="text-center bg-black/20 rounded-lg p-4">
                  <p className="text-xs text-muted-foreground mb-1">Resonant Frequency f₀</p>
                  <p className="text-3xl font-mono font-bold text-primary">{fmtF(result.f0)}</p>
                  <p className="text-xs text-muted-foreground">ω₀ = {(result.omega0 / (2*Math.PI) >= 1e6 ? (result.omega0/1e3).toFixed(0)+"k" : result.omega0.toFixed(1))} rad/s</p>
                </div>
                <div className="text-center bg-black/20 rounded-lg p-4">
                  <p className="text-xs text-muted-foreground mb-1">Q Factor</p>
                  <p className="text-3xl font-mono font-bold text-primary">{result.Q.toFixed(2)}</p>
                  <p className="text-xs text-muted-foreground">
                    {result.Q < 0.5 ? "Over-damped" : result.Q === 0.5 ? "Critically damped" : result.Q < 5 ? "Under-damped" : "High-Q (narrow BW)"}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center mb-4">
                <div className="bg-black/20 rounded-lg p-3">
                  <p className="text-xs text-muted-foreground mb-1">3 dB Bandwidth</p>
                  <p className="font-mono font-bold text-foreground">{fmtF(result.BW)}</p>
                </div>
                <div className="bg-black/20 rounded-lg p-3">
                  <p className="text-xs text-muted-foreground mb-1">f lower (−3 dB)</p>
                  <p className="font-mono font-bold text-foreground">{fmtF(result.f_lower)}</p>
                </div>
                <div className="bg-black/20 rounded-lg p-3">
                  <p className="text-xs text-muted-foreground mb-1">f upper (−3 dB)</p>
                  <p className="font-mono font-bold text-foreground">{fmtF(result.f_upper)}</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="bg-black/20 rounded-lg p-3">
                  <p className="text-xs text-muted-foreground mb-1">Z at resonance</p>
                  <p className="font-mono font-bold text-foreground">{fmtZ(result.Z_resonance)}</p>
                  <p className="text-xs text-muted-foreground">
                    {topology === "series" ? "(= R, minimum)" : "(= L/CR, maximum)"}
                  </p>
                </div>
                <div className="bg-black/20 rounded-lg p-3">
                  <p className="text-xs text-muted-foreground mb-1">XL at f₀</p>
                  <p className="font-mono font-bold text-foreground">{fmtZ(result.XL_at_f0)}</p>
                </div>
                <div className="bg-black/20 rounded-lg p-3">
                  <p className="text-xs text-muted-foreground mb-1">XC at f₀</p>
                  <p className="font-mono font-bold text-foreground">{fmtZ(result.XC_at_f0)}</p>
                </div>
              </div>

              <ChartBar />
            </div>

            <div className="flex gap-2 text-xs text-muted-foreground border border-border rounded-xl p-3">
              <Info size={12} className="shrink-0 mt-0.5"/>
              {topology === "series"
                ? `At resonance, XL = XC and they cancel — total impedance is purely R. Voltage across L and C individually can be Q × Vs. High Q = sharp resonance peak, narrow bandwidth.`
                : `Parallel tank at resonance: source current splits but output voltage is maximum. Used in RF oscillators, LC filters, and impedance transformation. Q × R = characteristic impedance √(L/C) = ${fmtZ(Math.sqrt(result.L/result.C))}.`}
            </div>
          </div>
        )}

        <button onClick={() => setShowRef(r => !r)}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mt-5">
          {showRef ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}
          Equations reference
        </button>
        {showRef && (
          <div className="rounded-xl border border-border bg-card p-5 text-xs text-muted-foreground space-y-2 mt-2">
            <p><strong className="text-foreground">Resonant frequency:</strong> f₀ = 1/(2π√(LC)) — same for series and parallel (for ideal components).</p>
            <p><strong className="text-foreground">Series Q:</strong> Q = (1/R)√(L/C) = ω₀L/R = 1/(ω₀CR). High Q = low loss = narrow bandwidth.</p>
            <p><strong className="text-foreground">Parallel Q:</strong> Q = R√(C/L) = R/(ω₀L) = ω₀CR.</p>
            <p><strong className="text-foreground">Bandwidth (−3 dB):</strong> BW = f₀/Q. For series: BW = R/(2πL). For parallel: BW = 1/(2πRC).</p>
            <p><strong className="text-foreground">Half-power frequencies:</strong> f₁,₂ = f₀ ± BW/2 (approximation valid for Q &gt; 2).</p>
            <p><strong className="text-foreground">Impedance at resonance — series:</strong> Z = R (purely resistive). Parallel: Z = L/(CR) = Q²R.</p>
            <p><strong className="text-foreground">Characteristic impedance:</strong> Z₀ = √(L/C) — voltage magnification factor in series, current magnification in parallel.</p>
          </div>
        )}
      </div>
    </>
  );
}
