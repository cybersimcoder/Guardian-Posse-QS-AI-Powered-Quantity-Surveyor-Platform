import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Wifi, Info } from "lucide-react";

const FREQ_PRESETS = [
  { label: "2.4 GHz (802.11b/g/n)", freq: "2.437" },
  { label: "5 GHz (802.11ac/n)", freq: "5.5" },
  { label: "6 GHz (802.11ax Wi-Fi 6E)", freq: "6.5" },
];
const SENSITIVITY_PRESETS = [
  { label: "Typical AP −75 dBm", val: "-75" },
  { label: "Good client −80 dBm", val: "-80" },
  { label: "High-gain CPE −90 dBm", val: "-90" },
];
function fspl(freqGHz: number, distM: number): number {
  return 20 * Math.log10(distM) + 20 * Math.log10(freqGHz * 1e9) - 147.55;
}
function grade(margin: number): { label: string; color: string; bar: string } {
  if (margin >= 25) return { label: "Excellent", color: "text-green-400", bar: "bg-green-400" };
  if (margin >= 15) return { label: "Good", color: "text-primary", bar: "bg-primary" };
  if (margin >= 5)  return { label: "Fair", color: "text-yellow-400", bar: "bg-yellow-400" };
  if (margin >= 0)  return { label: "Marginal", color: "text-orange-400", bar: "bg-orange-400" };
  return { label: "No Link", color: "text-red-400", bar: "bg-red-400" };
}

export default function WiFiPathLossCalculator() {
  const [freqGHz, setFreq] = useState("2.437");
  const [distM, setDist] = useState("50");
  const [distUnit, setDistUnit] = useState<"m"|"ft">("m");
  const [txPow, setTxPow] = useState("20");
  const [txGain, setTxGain] = useState("2");
  const [rxGain, setRxGain] = useState("2");
  const [rxSens, setRxSens] = useState("-80");

  const r = useMemo(() => {
    const f = parseFloat(freqGHz);
    let d = parseFloat(distM);
    if (distUnit === "ft") d *= 0.3048;
    const tx = parseFloat(txPow);
    const txG = parseFloat(txGain);
    const rxG = parseFloat(rxGain);
    const sens = parseFloat(rxSens);
    if (!f || !d || d <= 0 || isNaN(tx) || isNaN(txG) || isNaN(rxG) || isNaN(sens)) return null;

    const loss = fspl(f, d);
    const rxPow = tx + txG + rxG - loss;
    const margin = rxPow - sens;
    const g = grade(margin);

    const maxDistFree = Math.pow(10, ((tx + txG + rxG - sens - 20 * Math.log10(f * 1e9) + 147.55) / 20));

    const distRange = [5, 10, 25, 50, 100, 200, 500, 1000].map(d2 => {
      const dm = distUnit === "ft" ? d2 * 0.3048 : d2;
      const l = fspl(f, dm);
      const rp = tx + txG + rxG - l;
      const m = rp - sens;
      return { dist: d2, loss: l.toFixed(1), rxPow: rp.toFixed(1), margin: m.toFixed(1), g: grade(m) };
    });

    return { loss: loss.toFixed(1), rxPow: rxPow.toFixed(1), margin: margin.toFixed(1), g, maxDistFree: maxDistFree.toFixed(0), distRange };
  }, [freqGHz, distM, distUnit, txPow, txGain, rxGain, rxSens]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="Wi-Fi Path Loss Calculator — Free Space Signal Strength & Range | Kojie Tools"
        description="Calculate Wi-Fi signal strength, free space path loss (FSPL), link margin, and maximum range for 2.4, 5, and 6 GHz bands. Enter TX power, antenna gain, and RX sensitivity. Free."
        keywords="wifi range calculator, free space path loss calculator, wifi signal strength calculator, fspl calculator, wifi coverage estimator, rssi calculator, wifi path loss, 2.4ghz 5ghz range, wifi planning tool"
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-xl bg-violet-500/10 border border-violet-500/20">
              <Wifi className="w-6 h-6 text-violet-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">Wi-Fi Path Loss Calculator</h1>
              <p className="text-sm text-muted-foreground">Free Space Path Loss · Link Budget · Signal Grade · Max Range</p>
            </div>
          </div>
          <div className="bg-card border border-violet-500/15 rounded-xl p-3 flex gap-2 text-xs text-muted-foreground mt-3">
            <Info className="w-3.5 h-3.5 text-violet-400 shrink-0 mt-0.5" />
            <span>FSPL = 20·log₁₀(d) + 20·log₁₀(f) − 147.55 (d in metres, f in Hz). This assumes clear line-of-sight — walls, floors, foliage, and rain add real-world attenuation on top of FSPL. A 25 dB link margin provides headroom for obstacles.</span>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-5 space-y-5">
          <div>
            <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-2">Frequency</label>
            <div className="flex flex-wrap gap-2 mb-2">
              {FREQ_PRESETS.map(p => (
                <button key={p.freq} onClick={() => setFreq(p.freq)}
                  className={`text-xs px-2.5 py-1 rounded-full border font-mono transition-colors ${parseFloat(freqGHz).toFixed(2) === parseFloat(p.freq).toFixed(2) ? "bg-violet-500/20 border-violet-500/50 text-violet-300" : "bg-violet-500/5 border-violet-500/20 text-violet-400 hover:bg-violet-500/15"}`}>
                  {p.label}
                </button>
              ))}
            </div>
            <input type="number" value={freqGHz} onChange={e => setFreq(e.target.value)} step="0.001"
              className="w-40 bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-violet-500 focus:outline-none" />
            <span className="text-xs text-muted-foreground ml-2">GHz</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="sm:col-span-2 flex gap-2">
              <div className="flex-1">
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1">Distance</label>
                <input type="number" value={distM} onChange={e => setDist(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-violet-500 focus:outline-none" />
              </div>
              <div>
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1">Unit</label>
                <select value={distUnit} onChange={e => setDistUnit(e.target.value as "m"|"ft")}
                  className="bg-background border border-border rounded-lg px-2 py-2 text-sm text-foreground focus:border-violet-500 focus:outline-none">
                  <option value="m">m</option>
                  <option value="ft">ft</option>
                </select>
              </div>
            </div>
            {[
              { label: "TX Power (dBm)", val: txPow, set: setTxPow, ph: "20" },
              { label: "TX Antenna Gain (dBi)", val: txGain, set: setTxGain, ph: "2" },
            ].map(f => (
              <div key={f.label}>
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1">{f.label}</label>
                <input type="number" value={f.val} onChange={e => f.set(e.target.value)} placeholder={f.ph}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-violet-500 focus:outline-none" />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1">RX Antenna Gain (dBi)</label>
              <input type="number" value={rxGain} onChange={e => setRxGain(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-violet-500 focus:outline-none" />
            </div>
            <div>
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-2">RX Sensitivity (dBm)</label>
              <div className="flex flex-wrap gap-1.5 mb-1.5">
                {SENSITIVITY_PRESETS.map(p => (
                  <button key={p.val} onClick={() => setRxSens(p.val)}
                    className="text-[10px] px-2 py-0.5 rounded border border-border text-muted-foreground hover:text-foreground hover:border-violet-500/40 font-mono transition-colors">
                    {p.label}
                  </button>
                ))}
              </div>
              <input type="number" value={rxSens} onChange={e => setRxSens(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-violet-500 focus:outline-none" />
            </div>
          </div>
        </div>

        {r && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Path Loss (FSPL)", value: `${r.loss} dB` },
                { label: "Received Signal", value: `${r.rxPow} dBm` },
                { label: "Link Margin", value: `${r.margin} dB`, color: r.g.color },
                { label: "Signal Grade", value: r.g.label, color: r.g.color },
              ].map(k => (
                <div key={k.label} className="bg-card border border-border rounded-xl p-3">
                  <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">{k.label}</p>
                  <p className={`text-lg font-mono font-bold ${k.color ?? "text-foreground"}`}>{k.value}</p>
                </div>
              ))}
            </div>

            <div className="bg-card border border-border rounded-xl p-4">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3">Max LOS Range (free space) at current settings</p>
              <p className="text-3xl font-mono font-bold text-foreground">{r.maxDistFree} m <span className="text-base text-muted-foreground">/ {Math.round(parseFloat(r.maxDistFree) * 3.281)} ft</span></p>
              <p className="text-xs text-muted-foreground mt-1">At this distance, link margin = 0 dB. Plan for at least 15–25 dB margin to handle obstacles and rain fade.</p>
            </div>

            <div className="bg-card border border-border rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 border-b border-border bg-background/50">
                <p className="text-xs font-mono font-bold text-muted-foreground uppercase tracking-wider">Distance vs. Signal Strength ({distUnit})</p>
              </div>
              <div className="divide-y divide-border/50">
                {r.distRange.map(row => (
                  <div key={row.dist} className="px-4 py-2.5 flex items-center gap-4 text-sm">
                    <span className="font-mono text-foreground/60 w-16 shrink-0">{row.dist} {distUnit}</span>
                    <span className="font-mono text-foreground/50 w-20 shrink-0">{row.loss} dB loss</span>
                    <span className="font-mono text-foreground w-24 shrink-0">{row.rxPow} dBm</span>
                    <div className={`text-xs font-semibold ${row.g.color} shrink-0 w-20`}>{row.g.label}</div>
                    <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${row.g.bar}`} style={{ width: `${Math.max(0, Math.min(100, ((parseFloat(row.margin) + 10) / 45) * 100))}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
