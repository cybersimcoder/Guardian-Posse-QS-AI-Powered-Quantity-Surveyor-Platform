import { useState, useMemo } from "react";
import { Cpu, Info, ChevronDown, ChevronUp } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

const COLORS = [
  { name: "Black",  digit: 0, mult: 1,      tol: null,   bg: "#1a1a1a", text: "#ffffff" },
  { name: "Brown",  digit: 1, mult: 10,     tol: "±1%",  bg: "#8B4513", text: "#ffffff" },
  { name: "Red",    digit: 2, mult: 100,    tol: "±2%",  bg: "#CC0000", text: "#ffffff" },
  { name: "Orange", digit: 3, mult: 1000,   tol: null,   bg: "#FF6600", text: "#ffffff" },
  { name: "Yellow", digit: 4, mult: 10000,  tol: null,   bg: "#CCCC00", text: "#000000" },
  { name: "Green",  digit: 5, mult: 100000, tol: "±0.5%",bg: "#006600", text: "#ffffff" },
  { name: "Blue",   digit: 6, mult: 1e6,    tol: "±0.25%",bg:"#0000CC", text: "#ffffff" },
  { name: "Violet", digit: 7, mult: 1e7,    tol: "±0.1%",bg: "#800080", text: "#ffffff" },
  { name: "Grey",   digit: 8, mult: 1e8,    tol: "±0.05%",bg:"#808080", text: "#ffffff" },
  { name: "White",  digit: 9, mult: 1e9,    tol: null,   bg: "#FFFFFF", text: "#000000" },
  { name: "Gold",   digit: null, mult: 0.1, tol: "±5%",  bg: "#CFB53B", text: "#000000" },
  { name: "Silver", digit: null, mult: 0.01,tol: "±10%", bg: "#C0C0C0", text: "#000000" },
] as const;

const DIGIT_COLORS = COLORS.filter(c => c.digit !== null);
const ALL_COLORS = COLORS;
const MULT_COLORS = COLORS.filter(c => c.mult !== undefined);
const TOL_COLORS = COLORS.filter(c => c.tol !== null);

function fmtOhms(v: number): string {
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)} GΩ`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)} MΩ`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(2)} kΩ`;
  return `${v.toFixed(2)} Ω`;
}

export default function ResistorColorCode() {
  const [bands, setBands] = useCalcParams<"4" | "5">("bands", "4");
  const [b1, setB1] = useCalcParams("b1", "2");
  const [b2, setB2] = useCalcParams("b2", "2");
  const [b3, setB3] = useCalcParams("b3", "2");
  const [b4, setB4] = useCalcParams("b4", "4");
  const [b5, setB5] = useCalcParams("b5", "8");
  const [showRef, setShowRef] = useState(false);
  const [voltage, setVoltage] = useCalcParams("voltage", "5");

  const r = useMemo(() => {
    const is5 = bands === "5";
    const d1 = DIGIT_COLORS[parseInt(b1)];
    const d2 = DIGIT_COLORS[parseInt(b2)];
    const d3 = is5 ? DIGIT_COLORS[parseInt(b3)] : undefined;
    const mult = MULT_COLORS[is5 ? parseInt(b4) : parseInt(b3)];
    const tol = TOL_COLORS[is5 ? parseInt(b5) : parseInt(b4)];
    if (!d1 || !d2 || !mult || !tol) return null;
    const digits = is5 ? d1.digit! * 100 + d2.digit! * 10 + (d3?.digit ?? 0) : d1.digit! * 10 + d2.digit!;
    const ohms = digits * mult.mult;
    const tolPct = parseFloat(tol.tol?.replace("±", "").replace("%", "") ?? "5");
    const minR = ohms * (1 - tolPct / 100);
    const maxR = ohms * (1 + tolPct / 100);
    const V = parseFloat(voltage) || 0;
    const current_mA = V ? (V / ohms) * 1000 : null;
    const power_mW = V ? (V * V / ohms) * 1000 : null;
    return { ohms, tol: tol.tol, minR, maxR, d1, d2, d3, mult, tolColor: tol, current_mA, power_mW };
  }, [b1, b2, b3, b4, b5, bands, voltage]);

  const bandCount = parseInt(bands);

  function ColorSelect({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: typeof COLORS[number][]; label: string }) {
    return (
      <div>
        <label className="text-xs font-semibold text-muted-foreground mb-1 block">{label}</label>
        <select value={value} onChange={e => onChange(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm">
          {options.map((c, i) => <option key={c.name} value={i}>{c.name}</option>)}
        </select>
      </div>
    );
  }

  return (
    <>
      <SiteMeta
        title="Resistor Color Code Calculator | 4-Band & 5-Band — Kojie Tools"
        description="Decode resistor color code bands to resistance value and tolerance. 4-band and 5-band resistors with Ohm's law — voltage, current, and power at any supply voltage."
        canonical={`https://kojie.works${BASE_URL}/resistor-color-code`}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-primary mb-1">Computer Engineering</p>
          <h1 className="text-3xl font-display font-bold text-foreground">Resistor Color Code</h1>
          <p className="text-muted-foreground mt-2">Decode 4-band and 5-band resistor color codes to resistance value and tolerance, with Ohm's law at any supply voltage.</p>
        </div>

        <div className="flex gap-2">
          {(["4", "5"] as const).map(b => (
            <button key={b} onClick={() => setBands(b)} className={`px-4 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${bands === b ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary"}`}>{b}-Band Resistor</button>
          ))}
        </div>

        {r && (
          <div className="flex items-center justify-center gap-1 h-16">
            {[r.d1, r.d2, ...(bands === "5" ? [r.d3] : []), r.mult, r.tolColor].map((c, i) => c && (
              <div key={i} className="w-8 h-12 rounded-sm shadow" style={{ backgroundColor: c.bg, border: `2px solid ${c.bg === "#FFFFFF" ? "#ccc" : c.bg}` }} title={c.name} />
            ))}
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Color Bands</p>
          <div className={`grid gap-4 ${bandCount === 5 ? "grid-cols-3" : "grid-cols-2"}`}>
            <ColorSelect label="Band 1 (1st digit)" value={b1} onChange={setB1} options={DIGIT_COLORS} />
            <ColorSelect label="Band 2 (2nd digit)" value={b2} onChange={setB2} options={DIGIT_COLORS} />
            {bands === "5" && <ColorSelect label="Band 3 (3rd digit)" value={b3} onChange={setB3} options={DIGIT_COLORS} />}
            <ColorSelect label={bands === "5" ? "Band 4 (multiplier)" : "Band 3 (multiplier)"} value={bands === "5" ? b4 : b3} onChange={bands === "5" ? setB4 : setB3} options={MULT_COLORS} />
            <ColorSelect label={bands === "5" ? "Band 5 (tolerance)" : "Band 4 (tolerance)"} value={bands === "5" ? b5 : b4} onChange={bands === "5" ? setB5 : setB4} options={TOL_COLORS} />
          </div>
          <div>
            <label className="text-sm font-semibold text-foreground">Supply Voltage (V) <span className="text-muted-foreground font-normal">— optional Ohm's law</span></label>
            <input type="number" min="0" step="0.1" value={voltage} onChange={e => setVoltage(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm mt-1" />
          </div>
        </div>

        {r && (
          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Resistor Value</p>
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2 rounded-xl border border-primary/20 bg-primary/5 p-4 text-center">
                <p className="text-3xl font-bold text-primary">{fmtOhms(r.ohms)}</p>
                <p className="text-sm text-muted-foreground mt-1">{r.tol}</p>
              </div>
              <div className="rounded-xl border border-border bg-background p-4">
                <p className="text-xs text-muted-foreground">Min Value</p>
                <p className="text-lg font-bold text-foreground mt-1">{fmtOhms(r.minR)}</p>
              </div>
              <div className="rounded-xl border border-border bg-background p-4">
                <p className="text-xs text-muted-foreground">Max Value</p>
                <p className="text-lg font-bold text-foreground mt-1">{fmtOhms(r.maxR)}</p>
              </div>
              {r.current_mA !== null && (
                <div className="rounded-xl border border-border bg-background p-4">
                  <p className="text-xs text-muted-foreground">Current at {voltage}V</p>
                  <p className="text-lg font-bold text-foreground mt-1">{r.current_mA.toFixed(3)} mA</p>
                </div>
              )}
              {r.power_mW !== null && (
                <div className="rounded-xl border border-border bg-background p-4">
                  <p className="text-xs text-muted-foreground">Power at {voltage}V</p>
                  <p className="text-lg font-bold text-foreground mt-1">{r.power_mW.toFixed(3)} mW</p>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
            <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Color Code Reference</span>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
              <p>Mnemonic: <strong className="text-foreground">B</strong>lack <strong className="text-foreground">B</strong>rown <strong className="text-foreground">R</strong>oy <strong className="text-foreground">O</strong>f <strong className="text-foreground">Y</strong>ork <strong className="text-foreground">G</strong>ave <strong className="text-foreground">B</strong>ritain a <strong className="text-foreground">V</strong>ery <strong className="text-foreground">G</strong>ood <strong className="text-foreground">W</strong>ife → 0–9 (Black, Brown, Red, Orange, Yellow, Green, Blue, Violet, Grey, White).</p>
              <p>Standard E24 series (5% tolerance): 10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91 (×10^n).</p>
              <p>SMD resistors use a 3- or 4-digit code: 103 = 10×10³ = 10 kΩ. 5-digit: 10202 = 102×10² = 10.2 kΩ.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
