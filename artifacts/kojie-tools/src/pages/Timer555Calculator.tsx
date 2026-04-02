import { useState } from "react";
import { Cpu, ChevronDown, ChevronUp, AlertTriangle, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}timer-555-calculator`;

// ── Standard E12/E24 resistor/capacitor values ──
const E24_R = [10,11,12,13,15,16,18,20,22,24,27,30,33,36,39,43,47,51,56,62,68,75,82,91];
const DECADES_R = [1e1,1e2,1e3,1e4,1e5,1e6]; // 10Ω–1MΩ
const STD_R: number[] = DECADES_R.flatMap(d => E24_R.map(v => v * d));

const STD_C = [1e-12,2.2e-12,4.7e-12,10e-12,22e-12,47e-12,100e-12,220e-12,470e-12,
               1e-9,2.2e-9,4.7e-9,10e-9,22e-9,47e-9,100e-9,220e-9,470e-9,
               1e-6,2.2e-6,4.7e-6,10e-6,22e-6,47e-6,100e-6,220e-6,470e-6,1e-3];

function nearestStd(val: number, list: number[]): number {
  return list.reduce((a, b) => Math.abs(b - val) < Math.abs(a - val) ? b : a);
}

function fmtR(r: number): string {
  if (r >= 1e6) return `${(r/1e6).toPrecision(3)}MΩ`;
  if (r >= 1e3) return `${(r/1e3).toPrecision(3)}kΩ`;
  return `${r.toPrecision(3)}Ω`;
}
function fmtC(c: number): string {
  if (c >= 1e-3) return `${(c*1e3).toPrecision(3)}mF`;
  if (c >= 1e-6) return `${(c*1e6).toPrecision(3)}μF`;
  if (c >= 1e-9) return `${(c*1e9).toPrecision(3)}nF`;
  return `${(c*1e12).toPrecision(3)}pF`;
}
function fmtTime(t: number): string {
  if (t >= 1)    return `${t.toFixed(3)} s`;
  if (t >= 1e-3) return `${(t*1e3).toFixed(3)} ms`;
  return `${(t*1e6).toFixed(3)} μs`;
}

type Mode = "astable" | "monostable";
type AstableInput = "freq+duty" | "R1R2C";
type MonostableInput = "time" | "RC";

interface AstableResult {
  f: number; dc: number; t_high: number; t_low: number; period: number;
  R1: number; R2: number; C: number;
  R1_std: number; R2_std: number; C_std: number;
  f_actual: number; dc_actual: number;
}

interface MonostableResult {
  t: number; R: number; C: number;
  R_std: number; C_std: number; t_actual: number;
}

export default function Timer555Calculator() {
  const [mode, setMode] = useState<Mode>("astable");
  const [astInput, setAstInput] = useState<AstableInput>("freq+duty");
  const [monoInput, setMonoInput] = useState<MonostableInput>("time");

  // Astable — freq+duty mode
  const [targetF,  setTargetF]  = useState("");
  const [targetDC, setTargetDC] = useState("50");
  const [capA,     setCapA]     = useState(""); // μF

  // Astable — R1R2C mode
  const [R1in, setR1in] = useState("");
  const [R2in, setR2in] = useState("");
  const [Cin,  setCin]  = useState(""); // μF

  // Monostable — time mode
  const [targetT, setTargetT] = useState(""); // ms
  const [capM,    setCapM]    = useState(""); // μF

  // Monostable — RC mode
  const [Rm, setRm] = useState(""); // kΩ
  const [Cm, setCm] = useState(""); // μF

  const [showRef, setShowRef] = useState(false);
  const [astResult,  setAstResult]  = useState<AstableResult | null>(null);
  const [monoResult, setMonoResult] = useState<MonostableResult | null>(null);
  const [error, setError] = useState("");

  function calcAstable() {
    setError(""); setAstResult(null);
    if (astInput === "R1R2C") {
      const R1 = parseFloat(R1in) * 1e3;
      const R2 = parseFloat(R2in) * 1e3;
      const C  = parseFloat(Cin)  * 1e-6;
      if (!R1||!R2||!C||R1<=0||R2<=0||C<=0) { setError("Enter positive R1 (kΩ), R2 (kΩ), and C (μF)"); return; }
      const t_high = 0.693 * (R1 + R2) * C;
      const t_low  = 0.693 * R2 * C;
      const period = t_high + t_low;
      const f      = 1 / period;
      const dc     = (R1 + R2) / (R1 + 2 * R2);
      setAstResult({ f, dc, t_high, t_low, period, R1, R2, C,
        R1_std: nearestStd(R1, STD_R), R2_std: nearestStd(R2, STD_R), C_std: nearestStd(C, STD_C),
        f_actual: f, dc_actual: dc });
    } else {
      const f  = parseFloat(targetF);
      const dc = parseFloat(targetDC) / 100;
      const C  = parseFloat(capA) * 1e-6;
      if (!f||f<=0)         { setError("Enter a positive target frequency"); return; }
      if (!dc||dc<=0||dc>=1){ setError("Duty cycle must be 1–99%"); return; }
      if (!C||C<=0)         { setError("Enter a positive capacitor value (μF)"); return; }
      if (dc <= 0.5)        { setError("555 astable minimum duty cycle is ~52% (R1+R2)/(R1+2R2). Use a diode across R2 to get <50%."); return; }

      // f = 1.44 / ((R1 + 2R2) × C); dc = (R1+R2)/(R1+2R2)
      // Let x = R1+2R2, then x = 1.44/(f×C), R1+R2 = dc×x, R2 = x - (R1+R2) = x(1-dc), R1 = x×dc - R2 = x×(2dc-1)
      const x  = 1.44 / (f * C);
      const R2 = x * (1 - dc);
      const R1 = x * (2 * dc - 1);
      if (R1 < 1e3) { setError(`R1 = ${fmtR(R1)} is very small — increase C or lower duty cycle closer to 50%`); return; }

      const t_high = 0.693 * (R1 + R2) * C;
      const t_low  = 0.693 * R2 * C;
      const period = t_high + t_low;

      const R1_std = nearestStd(R1, STD_R);
      const R2_std = nearestStd(R2, STD_R);
      const C_std  = nearestStd(C,  STD_C);
      const f_actual  = 1.44 / ((R1_std + 2 * R2_std) * C_std);
      const dc_actual = (R1_std + R2_std) / (R1_std + 2 * R2_std);

      setAstResult({ f, dc, t_high, t_low, period, R1, R2, C,
        R1_std, R2_std, C_std, f_actual, dc_actual });
    }
  }

  function calcMonostable() {
    setError(""); setMonoResult(null);
    if (monoInput === "RC") {
      const R = parseFloat(Rm) * 1e3;
      const C = parseFloat(Cm) * 1e-6;
      if (!R||!C||R<=0||C<=0) { setError("Enter positive R (kΩ) and C (μF)"); return; }
      const t = 1.1 * R * C;
      const R_std = nearestStd(R, STD_R);
      const C_std = nearestStd(C, STD_C);
      setMonoResult({ t, R, C, R_std, C_std, t_actual: 1.1 * R_std * C_std });
    } else {
      const t_ms = parseFloat(targetT);
      const C    = parseFloat(capM) * 1e-6;
      if (!t_ms||t_ms<=0) { setError("Enter a positive pulse time (ms)"); return; }
      if (!C||C<=0)        { setError("Enter a positive capacitor value (μF)"); return; }
      // t = 1.1 × R × C → R = t / (1.1 × C)
      const t = t_ms / 1000;
      const R = t / (1.1 * C);
      if (R < 1e3) { setError(`R = ${fmtR(R)} is very small — use a larger C`); return; }
      const R_std = nearestStd(R, STD_R);
      const C_std = nearestStd(C, STD_C);
      setMonoResult({ t, R, C, R_std, C_std, t_actual: 1.1 * R_std * C_std });
    }
  }

  return (
    <>
      <SiteMeta
        title="555 Timer Calculator — Astable & Monostable Frequency, Duty Cycle, RC"
        description="NE555 timer calculator for astable (oscillator) and monostable (one-shot) modes. Computes frequency, duty cycle, R1/R2/C values, and nearest standard component values."
        canonical={canonical}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <nav className="text-xs text-muted-foreground mb-4 flex items-center gap-1.5">
          <span>COMPUTER &amp; ELECTRONICS</span><span className="opacity-40">/</span><span>ANALOG CIRCUITS</span>
        </nav>

        <div className="flex items-start gap-3 mb-6">
          <Cpu className="text-primary mt-1 shrink-0" size={22} />
          <div>
            <h1 className="text-3xl font-display font-bold tracking-tight">555 Timer Calculator</h1>
            <p className="text-muted-foreground mt-1">
              NE555 / LM555 / TLC555 — astable oscillator mode (frequency + duty cycle) and monostable one-shot mode (pulse width). Computes exact R/C then suggests nearest standard E24 values.
            </p>
          </div>
        </div>

        {/* Mode selector */}
        <div className="flex gap-2 mb-5">
          {(["astable","monostable"] as Mode[]).map(m => (
            <button key={m} onClick={() => { setMode(m); setError(""); setAstResult(null); setMonoResult(null); }}
              className={`px-5 py-2 rounded-full text-sm font-semibold border transition-colors ${
                mode === m ? "bg-primary text-black border-primary" : "border-border text-muted-foreground hover:border-primary/50"
              }`}>
              {m === "astable" ? "Astable (Oscillator)" : "Monostable (One-Shot)"}
            </button>
          ))}
        </div>

        {mode === "astable" && (
          <div className="rounded-xl border border-border bg-card p-6 mb-5 space-y-4">
            <div className="flex gap-2 mb-2">
              {(["freq+duty","R1R2C"] as AstableInput[]).map(m => (
                <button key={m} onClick={() => { setAstInput(m); setError(""); setAstResult(null); }}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                    astInput === m ? "border-primary text-primary" : "border-border text-muted-foreground hover:border-muted-foreground"
                  }`}>
                  {m === "freq+duty" ? "Target freq + duty cycle" : "Known R1, R2, C"}
                </button>
              ))}
            </div>

            {astInput === "freq+duty" ? (
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Target Frequency (Hz)</label>
                  <input type="number" min="0" step="any" value={targetF} onChange={e => setTargetF(e.target.value)}
                    placeholder="e.g. 1000"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Duty Cycle (%)</label>
                  <input type="number" min="52" max="99" step="1" value={targetDC} onChange={e => setTargetDC(e.target.value)}
                    placeholder="52–99"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
                  <p className="text-xs text-muted-foreground mt-1">Min ~52% standard (use diode for &lt;50%)</p>
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Capacitor C (μF)</label>
                  <input type="number" min="0" step="any" value={capA} onChange={e => setCapA(e.target.value)}
                    placeholder="e.g. 0.1"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
                  <p className="text-xs text-muted-foreground mt-1">Choose C first, tool solves R1/R2</p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">R1 (kΩ)</label>
                  <input type="number" min="0" step="any" value={R1in} onChange={e => setR1in(e.target.value)}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">R2 (kΩ)</label>
                  <input type="number" min="0" step="any" value={R2in} onChange={e => setR2in(e.target.value)}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">C (μF)</label>
                  <input type="number" min="0" step="any" value={Cin} onChange={e => setCin(e.target.value)}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
                </div>
              </div>
            )}

            {error && (
              <div className="flex gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/30 rounded-xl p-3">
                <AlertTriangle size={14} className="shrink-0 mt-0.5"/>{error}
              </div>
            )}
            <button onClick={calcAstable}
              className="w-full bg-primary text-black font-bold py-2.5 rounded-xl hover:bg-primary/90 transition-colors">
              Calculate Astable →
            </button>
          </div>
        )}

        {mode === "monostable" && (
          <div className="rounded-xl border border-border bg-card p-6 mb-5 space-y-4">
            <div className="flex gap-2 mb-2">
              {(["time","RC"] as MonostableInput[]).map(m => (
                <button key={m} onClick={() => { setMonoInput(m); setError(""); setMonoResult(null); }}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                    monoInput === m ? "border-primary text-primary" : "border-border text-muted-foreground hover:border-muted-foreground"
                  }`}>
                  {m === "time" ? "Target pulse time" : "Known R, C"}
                </button>
              ))}
            </div>

            {monoInput === "time" ? (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Target Pulse Width (ms)</label>
                  <input type="number" min="0" step="any" value={targetT} onChange={e => setTargetT(e.target.value)}
                    placeholder="e.g. 500"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Capacitor C (μF)</label>
                  <input type="number" min="0" step="any" value={capM} onChange={e => setCapM(e.target.value)}
                    placeholder="e.g. 10"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
                  <p className="text-xs text-muted-foreground mt-1">Choose C first, tool solves R</p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Resistor R (kΩ)</label>
                  <input type="number" min="0" step="any" value={Rm} onChange={e => setRm(e.target.value)}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Capacitor C (μF)</label>
                  <input type="number" min="0" step="any" value={Cm} onChange={e => setCm(e.target.value)}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
                </div>
              </div>
            )}

            {error && (
              <div className="flex gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/30 rounded-xl p-3">
                <AlertTriangle size={14} className="shrink-0 mt-0.5"/>{error}
              </div>
            )}
            <button onClick={calcMonostable}
              className="w-full bg-primary text-black font-bold py-2.5 rounded-xl hover:bg-primary/90 transition-colors">
              Calculate Monostable →
            </button>
          </div>
        )}

        {/* Astable Result */}
        {astResult && (
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-6 space-y-4">
            <p className="text-xs font-mono text-primary uppercase tracking-widest">Astable Result</p>
            <div className="grid grid-cols-3 gap-4 text-center">
              <div>
                <p className="text-xs text-muted-foreground mb-1">Frequency</p>
                <p className="text-2xl font-mono font-bold text-primary">
                  {astResult.f >= 1e3 ? `${(astResult.f/1e3).toFixed(2)} kHz` : `${astResult.f.toFixed(2)} Hz`}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-1">Duty Cycle</p>
                <p className="text-2xl font-mono font-bold text-primary">{(astResult.dc * 100).toFixed(1)}%</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-1">Period</p>
                <p className="text-2xl font-mono font-bold text-primary">{fmtTime(astResult.period)}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="bg-black/20 rounded-lg p-3">
                <p className="text-xs text-muted-foreground mb-1">t_HIGH</p>
                <p className="font-mono font-bold text-foreground">{fmtTime(astResult.t_high)}</p>
              </div>
              <div className="bg-black/20 rounded-lg p-3">
                <p className="text-xs text-muted-foreground mb-1">t_LOW</p>
                <p className="font-mono font-bold text-foreground">{fmtTime(astResult.t_low)}</p>
              </div>
            </div>
            <div className="border-t border-border pt-4">
              <p className="text-xs text-muted-foreground mb-2 uppercase tracking-widest">Component Values</p>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: "R1 (exact)", val: fmtR(astResult.R1), std: fmtR(astResult.R1_std) },
                  { label: "R2 (exact)", val: fmtR(astResult.R2), std: fmtR(astResult.R2_std) },
                  { label: "C (given)",  val: fmtC(astResult.C),  std: fmtC(astResult.C_std)  },
                ].map(({ label, val, std }) => (
                  <div key={label} className="bg-black/20 rounded-lg p-3">
                    <p className="text-xs text-muted-foreground mb-1">{label}</p>
                    <p className="font-mono text-foreground text-xs">{val}</p>
                    <p className="font-mono font-bold text-primary text-sm mt-1">→ {std} std</p>
                  </div>
                ))}
              </div>
              {astInput === "freq+duty" && (
                <p className="text-xs text-muted-foreground mt-2">
                  With standard values: f = {astResult.f_actual >= 1e3 ? `${(astResult.f_actual/1e3).toFixed(2)} kHz` : `${astResult.f_actual.toFixed(2)} Hz`}, duty = {(astResult.dc_actual * 100).toFixed(1)}%
                </p>
              )}
            </div>
          </div>
        )}

        {/* Monostable Result */}
        {monoResult && (
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-6 space-y-4">
            <p className="text-xs font-mono text-primary uppercase tracking-widest">Monostable Result</p>
            <div className="grid grid-cols-2 gap-4 text-center">
              <div>
                <p className="text-xs text-muted-foreground mb-1">Pulse Width (exact)</p>
                <p className="text-3xl font-mono font-bold text-primary">{fmtTime(monoResult.t)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-1">With std components</p>
                <p className="text-3xl font-mono font-bold text-foreground">{fmtTime(monoResult.t_actual)}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "R (exact)", val: fmtR(monoResult.R), std: fmtR(monoResult.R_std) },
                { label: "C (given)", val: fmtC(monoResult.C), std: fmtC(monoResult.C_std) },
              ].map(({ label, val, std }) => (
                <div key={label} className="bg-black/20 rounded-lg p-3">
                  <p className="text-xs text-muted-foreground mb-1">{label}</p>
                  <p className="font-mono text-foreground text-xs">{val}</p>
                  <p className="font-mono font-bold text-primary text-sm mt-1">→ {std} std</p>
                </div>
              ))}
            </div>
          </div>
        )}

        <button onClick={() => setShowRef(r => !r)}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mt-5">
          {showRef ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}
          Equations and application notes
        </button>
        {showRef && (
          <div className="rounded-xl border border-border bg-card p-5 text-xs text-muted-foreground space-y-2 mt-2">
            <p><strong className="text-foreground">Astable:</strong> f = 1.44 / ((R1 + 2R2) × C); t_H = 0.693(R1+R2)C; t_L = 0.693·R2·C; DC = (R1+R2)/(R1+2R2)</p>
            <p><strong className="text-foreground">Monostable:</strong> t = 1.1 × R × C. Triggered on falling edge at pin 2. Output HIGH for pulse width t, then returns LOW until re-triggered.</p>
            <p><strong className="text-foreground">Duty cycle below 50%:</strong> Add a signal diode (1N4148) in parallel with R2, anode toward pin 7. Discharge path bypasses R2: t_L ≈ 0.693·R2·C (diode), t_H ≈ 0.693·R1·C.</p>
            <p><strong className="text-foreground">Supply voltage:</strong> NE555 — 4.5 to 16V; TLC555 (CMOS) — 2V to 15V; LMC555 — 1.5V to 15V.</p>
            <p><strong className="text-foreground">Output current:</strong> NE555 can source/sink ~200mA. Use CMOS variant (TLC555) for &gt;1MHz or low-power applications.</p>
            <div className="flex gap-2 mt-2">
              <Info size={12} className="shrink-0 mt-0.5"/>
              Component calculator uses E24 series standard values. Choose C first (electrolytic for slow timing, film/ceramic for fast oscillators), then let the tool solve R.
            </div>
          </div>
        )}
      </div>
    </>
  );
}
