import { useState, useMemo } from "react";
import { Activity, Info, ChevronDown, ChevronUp } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

type Config = "inverting" | "noninverting" | "follower" | "differential";

export default function OpAmpGain() {
  const [config, setConfig] = useCalcParams<Config>("config", "noninverting");
  const [R1, setR1] = useCalcParams("R1", "10");
  const [R2, setR2] = useCalcParams("R2", "100");
  const [GBP, setGBP] = useCalcParams("GBP", "1");
  const [Vin, setVin] = useCalcParams("Vin", "1");
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    const r1 = parseFloat(R1) * 1e3 || 10e3;
    const r2 = parseFloat(R2) * 1e3 || 100e3;
    const gbp = parseFloat(GBP) * 1e6 || 1e6;
    const vin = parseFloat(Vin) || 1;
    let gain = 1, Rin_kOhm = Infinity, invertedOutput = false;
    if (config === "inverting") {
      gain = -(r2 / r1);
      Rin_kOhm = r1 / 1e3;
      invertedOutput = true;
    } else if (config === "noninverting") {
      gain = 1 + r2 / r1;
      Rin_kOhm = Infinity;
    } else if (config === "follower") {
      gain = 1;
      Rin_kOhm = Infinity;
    } else if (config === "differential") {
      gain = r2 / r1;
      Rin_kOhm = 2 * r1 / 1e3;
    }
    const bw = gbp / Math.abs(gain);
    const vout = gain * vin;
    return { gain, gainAbs: Math.abs(gain), gaindB: 20 * Math.log10(Math.abs(gain)), bw, vout, Rin_kOhm, invertedOutput };
  }, [config, R1, R2, GBP, Vin]);

  const fmt2 = (v: number) => v.toFixed(2);

  const configs: { key: Config; label: string }[] = [
    { key: "noninverting", label: "Non-Inverting" },
    { key: "inverting", label: "Inverting" },
    { key: "follower", label: "Voltage Follower" },
    { key: "differential", label: "Differential" },
  ];

  return (
    <>
      <SiteMeta
        title="Op-Amp Gain Calculator | Inverting, Non-Inverting, Differential — Kojie Tools"
        description="Calculate op-amp gain, bandwidth, output voltage, and input impedance for inverting, non-inverting, voltage follower, and differential amplifier configurations."
        canonical={`https://kojie.works${BASE_URL}/op-amp-gain`}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-primary mb-1">Computer Engineering</p>
          <h1 className="text-3xl font-display font-bold text-foreground">Op-Amp Gain Calculator</h1>
          <p className="text-muted-foreground mt-2">Gain, bandwidth, output voltage, and input impedance for the four fundamental op-amp circuit configurations.</p>
        </div>

        <div className="flex gap-2 flex-wrap">
          {configs.map(({ key, label }) => (
            <button key={key} onClick={() => setConfig(key)} className={`px-4 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${config === key ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary"}`}>{label}</button>
          ))}
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Op-Amp Parameters</p>
          <div className="grid grid-cols-2 gap-4">
            {config !== "follower" && (
              <>
                <div>
                  <label className="text-sm font-semibold text-foreground">R1 (kΩ)</label>
                  <p className="text-xs text-muted-foreground mb-1">{config === "inverting" ? "Input resistor" : config === "differential" ? "Input resistors (both)" : "Feedback bottom resistor"}</p>
                  <input type="number" min="0.1" step="1" value={R1} onChange={e => setR1(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="text-sm font-semibold text-foreground">R2 (kΩ)</label>
                  <p className="text-xs text-muted-foreground mb-1">{config === "inverting" ? "Feedback resistor" : "Feedback top resistor"}</p>
                  <input type="number" min="0.1" step="1" value={R2} onChange={e => setR2(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
                </div>
              </>
            )}
            <div>
              <label className="text-sm font-semibold text-foreground">Gain-Bandwidth Product (MHz)</label>
              <p className="text-xs text-muted-foreground mb-1">LM741: 1 MHz, LM358: 1 MHz, TL071: 3 MHz, LM324: 1 MHz, OPA2134: 8 MHz</p>
              <input type="number" min="0.1" step="0.5" value={GBP} onChange={e => setGBP(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">Input Voltage Vin (V)</label>
              <p className="text-xs text-muted-foreground mb-1">Signal input for output voltage calculation</p>
              <input type="number" step="0.1" value={Vin} onChange={e => setVin(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </div>
          </div>
        </div>

        {r && (
          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Op-Amp Results</p>
            <div className="grid grid-cols-2 gap-4">
              {[
                { label: "Voltage Gain", value: `${fmt2(r.gain)} V/V`, sub: r.invertedOutput ? "Inverted (180° phase shift)" : "Non-inverting" },
                { label: "Gain (dB)", value: `${fmt2(r.gainAbs === 1 ? 0 : r.gaindB)} dB`, sub: "20 × log₁₀|Av|" },
                { label: "−3 dB Bandwidth", value: r.bw >= 1e6 ? `${(r.bw / 1e6).toFixed(2)} MHz` : `${(r.bw / 1e3).toFixed(2)} kHz`, sub: "GBP / |gain|" },
                { label: "Output Voltage", value: `${fmt2(r.vout)} V`, sub: `For Vin = ${Vin} V` },
                { label: "Input Impedance", value: r.Rin_kOhm === Infinity ? "Very high (∞)" : `${fmt2(r.Rin_kOhm)} kΩ`, sub: "Differential or inverting" },
              ].map(({ label, value, sub }) => (
                <div key={label} className="rounded-xl border border-border bg-background p-4">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="text-xl font-bold text-primary mt-1">{value}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
            <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Op-Amp Reference</span>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
              <p><strong className="text-foreground">Inverting:</strong> <span className="font-mono">Av = −R2/R1</span>. Rin = R1. Virtual ground at inverting input.</p>
              <p><strong className="text-foreground">Non-Inverting:</strong> <span className="font-mono">Av = 1 + R2/R1</span>. Very high Rin (input direct to +). Minimum gain = 1.</p>
              <p><strong className="text-foreground">Voltage Follower:</strong> <span className="font-mono">Av = 1</span>. Buffer — very high Rin, very low Rout. Isolates load from source.</p>
              <p><strong className="text-foreground">Differential:</strong> <span className="font-mono">Av = R2/R1</span> (if all resistors matched). Rin = 2R1. Good common-mode rejection. Use instrumentation amp (INA128 etc.) for better CMRR.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
