import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Wrench, ChevronDown, Info, Gauge, Zap, Activity } from "lucide-react";

// ─── Helpers ──────────────────────────────────────────────────────────────────
function n(s: string): number { const v = parseFloat(s); return isNaN(v) ? 0 : v; }

function InputLabel({ children }: { children: React.ReactNode }) {
  return <label className="block text-[13px] font-mono uppercase tracking-wider text-muted-foreground mb-1">{children}</label>;
}
function NumIn({ value, onChange, placeholder, step }: { value: string; onChange: (v: string) => void; placeholder?: string; step?: string }) {
  return (
    <input type="number" value={value} onChange={e => onChange(e.target.value)}
      placeholder={placeholder} step={step ?? "any"}
      className="w-full px-3 py-2.5 rounded-lg bg-background border border-border text-foreground text-sm font-mono focus:outline-none focus:border-primary/60 transition-colors" />
  );
}
function SelIn({ value, onChange, children }: { value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <div className="relative">
      <select value={value} onChange={e => onChange(e.target.value)}
        className="w-full appearance-none px-3 py-2.5 rounded-lg bg-background border border-border text-foreground text-sm focus:outline-none focus:border-primary/60 transition-colors pr-7">
        {children}
      </select>
      <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
    </div>
  );
}
function Stat({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div>
      <p className="text-[13px] font-mono uppercase tracking-wider text-muted-foreground mb-0.5">{label}</p>
      <p className={`text-2xl font-display font-black ${accent ? "" : "text-foreground"}`} style={accent ? { color: "var(--clr-gold)" } : undefined}>{value}</p>
      {sub && <p className="text-[13px] text-muted-foreground font-mono">{sub}</p>}
    </div>
  );
}

// ─── Tab types ────────────────────────────────────────────────────────────────
type Tab = "compression" | "ports" | "gearing";

// ─── Common engine specs (shared across tabs) ────────────────────────────────
// (each tab uses what it needs)

// ─── Compression Ratio Calculator ────────────────────────────────────────────
function CompressionTab() {
  const [units, setUnits]         = useState<"mm" | "in">("mm");
  const [bore, setBore]           = useState("54.00");    // mm (KX125/YZ125 stock)
  const [stroke, setStroke]       = useState("54.50");    // mm
  const [headVol, setHeadVol]     = useState("15.20");    // cc (2-stroke head chambers are large)
  const [deckHt, setDeckHt]       = useState("0.30");     // mm (deck clearance)
  const [gasketThk, setGasketThk] = useState("0.50");     // mm
  const [gasketBore, setGasketBore] = useState("56.00");  // mm (ID of gasket cutout — slightly larger than bore)
  const [pistonDome, setPistonDome] = useState("0.00");   // cc (+dome, -dish)
  const [cylType, setCylType]     = useState("2stroke");

  // Convert to mm if inches
  const toMm = (v: number) => units === "in" ? v * 25.4 : v;
  const B = toMm(n(bore));
  const S = toMm(n(stroke));
  const Gb = toMm(n(gasketBore));
  const Gt = toMm(n(gasketThk));
  const Dh = toMm(n(deckHt));

  const results = useMemo(() => {
    const boreMm = B, strokeMm = S;
    // Swept volume (cc = mm³ / 1000)
    const sweptCc = (Math.PI / 4) * boreMm ** 2 * strokeMm / 1000;
    // Deck clearance volume (cc)
    const deckCc  = (Math.PI / 4) * boreMm ** 2 * Dh / 1000;
    // Gasket volume (cc)
    const gasketCc = (Math.PI / 4) * Gb ** 2 * Gt / 1000;
    // Piston dome correction (positive = dome, negative = dish)
    const domeCc = n(pistonDome);
    // Head cc
    const headCc  = n(headVol);
    // Total clearance volume
    const clearanceCc = headCc + deckCc + gasketCc - domeCc;
    // Compression ratio
    const cr = clearanceCc > 0 ? (sweptCc + clearanceCc) / clearanceCc : 0;
    // Squish band volume estimate (would need squish angle/clearance — simplified)
    // Bore-to-stroke ratio
    const bsRatio = strokeMm > 0 ? boreMm / strokeMm : 0;
    // Mean piston speed at (hypothetical) 10,000 RPM
    const mps10k = 2 * strokeMm * 10000 / 60 / 1000; // m/s

    return { sweptCc, clearanceCc, cr, bsRatio, mps10k, deckCc, gasketCc };
  }, [B, S, Gb, Gt, Dh, headVol, pistonDome]);

  const crGood = results.cr >= (cylType === "2stroke" ? 6.5 : 9.5) && results.cr <= (cylType === "2stroke" ? 9.5 : 13.5);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
      {/* Inputs */}
      <div className="lg:col-span-2 space-y-4">
        <div className="bg-card border border-border rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground">Engine Geometry</p>
            <div className="flex rounded-lg overflow-hidden border border-border">
              {(["mm","in"] as const).map(u => (
                <button key={u} onClick={() => setUnits(u)}
                  className={`px-3 py-1 text-[13px] font-mono font-bold uppercase transition-colors ${units === u ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                  {u}
                </button>
              ))}
            </div>
          </div>

          <div>
            <InputLabel>Cylinder Type</InputLabel>
            <SelIn value={cylType} onChange={setCylType}>
              <option value="2stroke">2-Stroke</option>
              <option value="4stroke">4-Stroke</option>
            </SelIn>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><InputLabel>Bore ({units})</InputLabel><NumIn value={bore} onChange={setBore} placeholder={units === "mm" ? "66.40" : "2.614"} /></div>
            <div><InputLabel>Stroke ({units})</InputLabel><NumIn value={stroke} onChange={setStroke} placeholder={units === "mm" ? "54.50" : "2.146"} /></div>
          </div>
          <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground pt-1">Clearance Volume Sources</p>
          <div>
            <InputLabel>Head Volume (cc) — measured with burette</InputLabel>
            <NumIn value={headVol} onChange={setHeadVol} placeholder="8.40" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <InputLabel>Deck Clearance ({units})</InputLabel>
              <NumIn value={deckHt} onChange={setDeckHt} placeholder="0.50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Piston-to-deck at TDC</p>
            </div>
            <div>
              <InputLabel>Gasket Thickness ({units})</InputLabel>
              <NumIn value={gasketThk} onChange={setGasketThk} placeholder="0.80" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <InputLabel>Gasket Bore ID ({units})</InputLabel>
              <NumIn value={gasketBore} onChange={setGasketBore} placeholder="70.00" />
            </div>
            <div>
              <InputLabel>Piston Dome (+) / Dish (−) cc</InputLabel>
              <NumIn value={pistonDome} onChange={setPistonDome} placeholder="0.00" />
            </div>
          </div>
        </div>

        <div className="bg-card/40 border border-border/40 rounded-xl p-3">
          <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground mb-2">Head Volume Tip</p>
          <p className="text-xs text-muted-foreground">Seal the squish band with grease and a piston at TDC. Fill the combustion chamber with solvent from a burette through the spark plug hole — cc read directly. Subtract piston dome or add dish from the reading.</p>
        </div>
      </div>

      {/* Results */}
      <div className="lg:col-span-3 space-y-4">
        {/* CR banner */}
        <div className={`rounded-xl border p-4 ${crGood ? "border-emerald-500/30 bg-emerald-500/10" : "border-yellow-500/30 bg-yellow-500/10"}`}>
          <div className="flex items-center gap-3">
            <span className={`text-5xl font-display font-black ${crGood ? "text-emerald-400" : "text-yellow-400"}`}>
              {results.cr > 0 ? results.cr.toFixed(2) : "—"}
            </span>
            <div>
              <p className={`font-bold text-sm ${crGood ? "text-emerald-400" : "text-yellow-400"}`}>
                {results.cr > 0 ? `:1 Geometric Compression Ratio` : "Enter dimensions to calculate"}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {cylType === "2stroke"
                  ? "2-stroke target: 6.5 – 9.5:1 (pipe-dependent) · geometric CR from BDC"
                  : "4-stroke target: 9.5 – 13.5:1 (fuel-dependent)"}
              </p>
              {cylType === "2stroke" && results.cr > 0 && (
                <p className="text-[13px] text-muted-foreground/70 mt-0.5">
                  Effective (trapped) CR will be lower — compression begins after exhaust port closes, not BDC. Use port timing tab to calculate trapped ratio.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Volume breakdown */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="bg-card border border-border rounded-xl p-4">
            <Stat label="Swept Volume" value={`${results.sweptCc.toFixed(2)} cc`} sub="displacement" />
          </div>
          <div className="bg-card border border-border rounded-xl p-4">
            <Stat label="Clearance Volume" value={`${results.clearanceCc.toFixed(2)} cc`} sub="total" />
          </div>
          <div className="bg-card border border-border rounded-xl p-4">
            <Stat label="Bore/Stroke Ratio" value={results.bsRatio.toFixed(3)} sub={results.bsRatio > 1 ? "oversquare" : results.bsRatio < 1 ? "undersquare" : "square"} />
          </div>
          <div className="bg-card border border-border rounded-xl p-4">
            <Stat label="Head cc" value={`${n(headVol).toFixed(2)} cc`} sub="measured" />
          </div>
          <div className="bg-card border border-border rounded-xl p-4">
            <Stat label="Deck Volume" value={`${results.deckCc.toFixed(2)} cc`} sub={`at ${n(deckHt).toFixed(2)} ${units}`} />
          </div>
          <div className="bg-card border border-border rounded-xl p-4">
            <Stat label="Gasket Volume" value={`${results.gasketCc.toFixed(2)} cc`} sub={`${n(gasketBore).toFixed(1)}mm bore`} />
          </div>
        </div>

        {/* MPS */}
        <div className="bg-card border border-border rounded-xl p-4">
          <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground mb-3">Mean Piston Speed Reference</p>
          <div className="space-y-2">
            {[6000,8000,10000,12000,14000].map(rpm => {
              const mps = results.bsRatio > 0 ? 2 * n(units === "in" ? stroke : stroke) * (units === "in" ? 25.4 : 1) * rpm / 60 / 1000 : 0;
              const danger = mps > 22;
              const warn   = mps > 18;
              return (
                <div key={rpm} className="flex items-center gap-3">
                  <span className="text-xs font-mono text-muted-foreground w-20 shrink-0">{rpm.toLocaleString()} RPM</span>
                  <div className="flex-1 h-2 rounded-full bg-border overflow-hidden">
                    <div className="h-full rounded-full transition-all" style={{
                      width: `${Math.min((mps / 25) * 100, 100)}%`,
                      background: danger ? "#ef4444" : warn ? "#eab308" : "var(--clr-ok)",
                    }} />
                  </div>
                  <span className={`text-xs font-mono w-16 text-right ${danger ? "text-red-400" : warn ? "text-yellow-400" : "text-foreground"}`}>
                    {mps.toFixed(1)} m/s
                  </span>
                </div>
              );
            })}
          </div>
          <p className="text-[13px] text-muted-foreground mt-2">Industry limit: ~20 m/s sustained · &gt; 22 m/s = aggressive ring sealing risk</p>
        </div>
      </div>
    </div>
  );
}

// ─── 2-Stroke Port Timing ─────────────────────────────────────────────────────
function PortTimingTab() {
  const [bore, setBore]           = useState("66.40");   // mm
  const [stroke, setStroke]       = useState("54.50");   // mm
  const [rodLen, setRodLen]       = useState("105.00");  // mm (c-to-c)
  // Port heights from bottom of bore (piston top at TDC reference)
  const [exhH, setExhH]           = useState("30.80");   // mm from bottom
  const [transH, setTransH]       = useState("21.50");   // mm from bottom (each side)
  const [intakeH, setIntakeH]     = useState("55.00");   // mm from bottom (piston-ported)

  const results = useMemo(() => {
    const B = n(bore), S = n(stroke), L = n(rodLen);
    const R = S / 2; // crank radius
    // For a given port opening height H from bottom of stroke:
    // Piston is at BDC when crank = 180°, TDC at 0°
    // At TDC: piston crown is at top = stroke above BDC position
    // Port opens when piston top descends to port top height from bottom
    // Height from TDC to port edge = S - H (if H measured from bottom)
    // y from TDC (distance piston has traveled from TDC) = S - H
    // crank angle from TDC: cos(θ) = (L + R - y) / (L + R)  [simplified, exact needs iterative]
    // Exact position: y = R(1 - cosθ) + L - √(L² - R²sin²θ)

    function yFromAngle(deg: number): number {
      const θ = (deg * Math.PI) / 180;
      return R * (1 - Math.cos(θ)) + L - Math.sqrt(L * L - R * R * Math.sin(θ) ** 2);
    }

    function angleFromY(yTarget: number): number {
      // Binary search for angle [0..180] where y = yTarget
      let lo = 0, hi = 180;
      for (let i = 0; i < 60; i++) {
        const mid = (lo + hi) / 2;
        if (yFromAngle(mid) < yTarget) lo = mid; else hi = mid;
      }
      return (lo + hi) / 2;
    }

    const portCalc = (heightFromBottom: number) => {
      const yFromTDC = S - heightFromBottom; // distance piston traveled from TDC
      if (yFromTDC < 0 || yFromTDC > S) return null;
      const angleATDC = angleFromY(yFromTDC);    // degrees ATDC (opens on way down)
      const angleBBDC = 180 - angleATDC;          // degrees BBDC
      const duration = angleBBDC * 2;              // symmetric opening
      return { angleATDC, angleBBDC, duration, heightFromBottom };
    };

    const exh   = portCalc(n(exhH));
    const trans  = portCalc(n(transH));
    const intake = portCalc(n(intakeH));

    // Blowdown period = exhaust opens to transfer opens (ATDC)
    const blowdown = (exh && trans) ? (trans.angleATDC - exh.angleATDC) : 0;

    // Typical targets for MX/enduro 2-stroke:
    // Exhaust: 180-200° duration (opens 82-100° ATDC)
    // Transfer: 110-130° duration (opens 115-130° ATDC)
    // Blowdown: 25-40° for good pipe tuning

    return { exh, trans, intake, blowdown, R, L, S, B };
  }, [bore, stroke, rodLen, exhH, transH, intakeH]);

  const portRow = (label: string, color: string, data: { angleATDC: number; angleBBDC: number; duration: number; heightFromBottom: number } | null | undefined) => {
    if (!data) return null;
    const good = data.duration > 0;
    return (
      <div className="flex items-center gap-3 py-3 border-b border-border/40 last:border-0">
        <div className={`w-3 h-3 rounded-full shrink-0 ${color}`} />
        <div className="flex-1">
          <p className="text-sm font-medium text-foreground">{label}</p>
          <p className="text-[13px] text-muted-foreground font-mono">Opens: {data.heightFromBottom.toFixed(2)} mm from bore bottom</p>
        </div>
        <div className="text-right space-y-0.5">
          <p className="text-xs font-mono font-bold text-foreground">{data.duration.toFixed(1)}° duration</p>
          <p className="text-[13px] font-mono text-muted-foreground">Opens {data.angleATDC.toFixed(1)}° ATDC · {data.angleBBDC.toFixed(1)}° BBDC</p>
        </div>
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
      {/* Inputs */}
      <div className="lg:col-span-2 space-y-4">
        <div className="bg-card border border-border rounded-xl p-4 space-y-3">
          <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground">Engine Dimensions (mm)</p>
          <div className="grid grid-cols-2 gap-2">
            <div><InputLabel>Bore (mm)</InputLabel><NumIn value={bore} onChange={setBore} placeholder="66.40" /></div>
            <div><InputLabel>Stroke (mm)</InputLabel><NumIn value={stroke} onChange={setStroke} placeholder="54.50" /></div>
          </div>
          <div><InputLabel>Connecting Rod Length (c-to-c, mm)</InputLabel><NumIn value={rodLen} onChange={setRodLen} placeholder="105.00" /></div>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 space-y-3">
          <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground">Port Heights (mm from bore bottom)</p>
          <div>
            <InputLabel>Exhaust Port — top edge</InputLabel>
            <NumIn value={exhH} onChange={setExhH} placeholder="30.80" />
            <p className="text-[13px] text-muted-foreground mt-0.5">Measure from very bottom of bore to top of exhaust port opening</p>
          </div>
          <div>
            <InputLabel>Transfer Port — top edge</InputLabel>
            <NumIn value={transH} onChange={setTransH} placeholder="21.50" />
          </div>
          <div>
            <InputLabel>Intake / Reed Cage Port (piston ported only)</InputLabel>
            <NumIn value={intakeH} onChange={setIntakeH} placeholder="55.00" />
          </div>
        </div>

        <div className="bg-card/40 border border-border/40 rounded-xl p-3">
          <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground mb-1">Measurement Tip</p>
          <p className="text-xs text-muted-foreground">Use a depth micrometer or dial depth gauge from the bottom of the cylinder bore. For the exhaust bridge, measure to the highest point of the port window. Verify with a degree wheel on the crank.</p>
        </div>
      </div>

      {/* Results */}
      <div className="lg:col-span-3 space-y-4">
        {/* Port timing table */}
        <div className="bg-card border border-border rounded-xl p-4">
          <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground mb-1">Port Timing</p>
          <p className="text-[13px] text-muted-foreground mb-3 font-mono">Calculated with exact geometric model (rod ratio accounted for)</p>
          {portRow("Exhaust Port",  "bg-red-500",    results.exh)}
          {portRow("Transfer Ports","bg-primary",    results.trans)}
          {portRow("Intake / Reed", "bg-indigo-400", results.intake)}
        </div>

        {/* Key metrics */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-card border border-border rounded-xl p-4">
            <Stat label="Blowdown Period"
              value={`${results.blowdown.toFixed(1)}°`}
              sub="exh open → trans open"
              accent={results.blowdown >= 25 && results.blowdown <= 45} />
          </div>
          <div className="bg-card border border-border rounded-xl p-4">
            <Stat label="Rod Ratio (L/R)"
              value={(results.L / results.R).toFixed(3)}
              sub="higher = less side thrust" />
          </div>
          <div className="bg-card border border-border rounded-xl p-4">
            <Stat label="Transfer Duration"
              value={results.trans ? `${results.trans.duration.toFixed(1)}°` : "—"}
              sub="target: 110–130°" />
          </div>
        </div>

        {/* Tuning notes */}
        <div className="bg-card border border-border rounded-xl p-4">
          <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground mb-2">Tuning Guide</p>
          <div className="space-y-2 text-xs text-muted-foreground">
            {results.blowdown < 25 && results.blowdown > 0 && (
              <div className="flex items-start gap-2"><span className="text-yellow-400">▸</span>
                <span><span className="text-yellow-400 font-mono">Blowdown {results.blowdown.toFixed(1)}° — tight.</span> Exhaust is opening too late relative to transfers. Raise the exhaust port (increase height) to create more blowdown time before fresh charge enters. Risk of transfers pushing fresh charge out the exhaust if blowdown is insufficient.</span>
              </div>
            )}
            {results.blowdown > 45 && (
              <div className="flex items-start gap-2"><span className="text-yellow-400">▸</span>
                <span><span className="text-yellow-400 font-mono">Blowdown {results.blowdown.toFixed(1)}° — wide.</span> Exhaust port is very early. Good for high-RPM power pipe tuning but lower-end torque will suffer. Narrowing the exhaust port (insert) or lowering it gives broader power.</span>
              </div>
            )}
            {results.exh && results.exh.duration > 195 && (
              <div className="flex items-start gap-2"><span className="text-primary">▸</span>
                <span><span className="text-primary font-mono">Exhaust: {results.exh.duration.toFixed(1)}° — race porting.</span> Very aggressive — requires a well-tuned expansion chamber pipe matched to this duration. Power peak will be narrow. Best for MX; too peaky for trail.</span>
              </div>
            )}
            {results.exh && results.exh.duration < 175 && (
              <div className="flex items-start gap-2"><span className="text-primary">▸</span>
                <span><span className="text-primary font-mono">Exhaust: {results.exh.duration.toFixed(1)}° — mild/stock.</span> Wide powerband. Good for trail/enduro. Can raise the exhaust port (0.5 mm increments) to gain mid-top while monitoring blowdown.</span>
              </div>
            )}
            <div className="flex items-start gap-2"><span className="text-muted-foreground/60">▸</span>
              <span>Always degree-wheel verify after any port work. Calculated timing assumes a flat piston crown — domed pistons shift effective port timing by the dome edge geometry.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Gearing Calculator ───────────────────────────────────────────────────────
const TIRE_SIZES: { label: string; od: number }[] = [
  { label: '80/100-21 (21" front MX)', od: 27.5 },
  { label: '90/100-21 (21" front MX wide)', od: 28.0 },
  { label: '100/90-19 (19" rear 125/250 MX)', od: 26.1 },
  { label: '110/90-19 (19" rear standard)', od: 26.6 },
  { label: '120/80-19 (19" rear wide)', od: 26.7 },
  { label: '100/100-18 (18" rear trail)', od: 25.8 },
  { label: '110/100-18 (18" rear wide trail)', od: 26.4 },
  { label: '120/100-18 (18" rear wide)', od: 27.2 },
  { label: '130/90-17 (17" rear SM)', od: 25.3 },
  { label: '140/80-18 (18" rear enduro)', od: 26.7 },
  { label: 'Custom OD (inches)', od: 0 },
];

function GearingTab() {
  const [frontT, setFrontT]     = useState("13");
  const [rearT, setRearT]       = useState("50");
  const [tireIdx, setTireIdx]   = useState(0);
  const [customOD, setCustomOD] = useState("26.5");
  const [rpm, setRpm]           = useState("10000");
  // Multi-gear: gearbox ratios for 6-speed (typical YZ/KX/CR etc.)
  const [g1, setG1] = useState("1.733");
  const [g2, setG2] = useState("1.357");
  const [g3, setG3] = useState("1.100");
  const [g4, setG4] = useState("0.933");
  const [g5, setG5] = useState("0.821");
  const [g6, setG6] = useState("0.750");
  const [primary, setPrimary]   = useState("3.095"); // typical KX125 primary
  const [numGears, setNumGears] = useState("6");

  const tireOD = tireIdx === TIRE_SIZES.length - 1 ? n(customOD) : TIRE_SIZES[tireIdx].od;
  const finalRatio = n(frontT) > 0 ? n(rearT) / n(frontT) : 0;

  type GearEntry = [string, (v: string) => void];
  const GEAR_VALUES: GearEntry[] = [[g1, setG1],[g2, setG2],[g3, setG3],[g4, setG4],[g5, setG5],[g6, setG6]];

  const results = useMemo(() => {
    const ng = n(numGears);
    const gearRatios = [n(g1), n(g2), n(g3), n(g4), n(g5), n(g6)].slice(0, ng);
    const primR      = n(primary);
    const rpmVal     = n(rpm);
    const tireCircIn = Math.PI * tireOD; // inches

    return gearRatios.map((gr, i) => {
      const overall  = primR * gr * finalRatio;
      const spindleRpm = overall > 0 ? rpmVal / overall : 0; // rear wheel RPM
      const speedMph = spindleRpm > 0 ? (spindleRpm * tireCircIn * 60) / (12 * 5280) : 0;
      const speedKph = speedMph * 1.60934;
      return { gear: i + 1, gr, overall, speedMph, speedKph, spindleRpm };
    });
  }, [g1, g2, g3, g4, g5, g6, numGears, primary, finalRatio, rpm, tireOD]);

  // Chain length formula: CL = 2C/p + (F+R)/2 + ((R-F)/2π)²/(C/p)
  // where C = center distance, p = pitch, F = front teeth, R = rear teeth
  // Solve for C given a target chain length
  const [chainLinks, setChainLinks]   = useState("116");
  const [chainPitch, setChainPitch]   = useState("420"); // 420/428/520/525/530
  const [centerDist, setCenterDist]   = useState("16.5"); // inches

  const pitchIn: Record<string, number> = { "420": 0.5, "428": 0.5, "520": 0.625, "525": 0.625, "530": 0.625 };
  const p = pitchIn[chainPitch] ?? 0.5;
  const F = n(frontT), R = n(rearT), C = n(centerDist);
  const computedLinks = C > 0 && p > 0 && F > 0 && R > 0
    ? Math.ceil(2 * C / p + (F + R) / 2 + ((R - F) / (2 * Math.PI)) ** 2 / (C / p))
    : 0;
  const computedCenter = (() => {
    const L = n(chainLinks);
    if (!L || !p || !F || !R) return 0;
    // C = p/4 × [(L - (F+R)/2) + √((L - (F+R)/2)² - 8((R-F)/(2π))²)]
    const a = L - (F + R) / 2;
    const b = 8 * ((R - F) / (2 * Math.PI)) ** 2;
    const disc = a ** 2 - b;
    if (disc < 0) return 0;
    return (p / 4) * (a + Math.sqrt(disc));
  })();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
      {/* Inputs */}
      <div className="lg:col-span-2 space-y-4">
        <div className="bg-card border border-border rounded-xl p-4 space-y-3">
          <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground">Final Drive</p>
          <div className="grid grid-cols-2 gap-2">
            <div><InputLabel>Front Sprocket (teeth)</InputLabel><NumIn value={frontT} onChange={setFrontT} placeholder="13" /></div>
            <div><InputLabel>Rear Sprocket (teeth)</InputLabel><NumIn value={rearT} onChange={setRearT} placeholder="50" /></div>
          </div>
          <div>
            <InputLabel>Tire Size</InputLabel>
            <SelIn value={String(tireIdx)} onChange={v => setTireIdx(Number(v))}>
              {TIRE_SIZES.map((t, i) => <option key={i} value={i}>{t.label}</option>)}
            </SelIn>
          </div>
          {tireIdx === TIRE_SIZES.length - 1 && (
            <div><InputLabel>Custom Tire OD (inches)</InputLabel><NumIn value={customOD} onChange={setCustomOD} placeholder="26.5" /></div>
          )}
        </div>

        <div className="bg-card border border-border rounded-xl p-4 space-y-3">
          <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground">Gearbox</p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <InputLabel>Primary Reduction</InputLabel>
              <NumIn value={primary} onChange={setPrimary} placeholder="3.095" />
            </div>
            <div>
              <InputLabel>Gears</InputLabel>
              <SelIn value={numGears} onChange={setNumGears}>
                {["5","6"].map(g => <option key={g} value={g}>{g}-speed</option>)}
              </SelIn>
            </div>
          </div>
          <div>
            <InputLabel>Simulation RPM</InputLabel>
            <NumIn value={rpm} onChange={setRpm} placeholder="10000" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            {GEAR_VALUES.slice(0, n(numGears)).map(([val, setter], i) => (
              <div key={i}>
                <InputLabel>Gear {i + 1} Ratio</InputLabel>
                <NumIn value={val} onChange={setter as any} />
              </div>
            ))}
          </div>
        </div>

        {/* Chain calc */}
        <div className="bg-card border border-border rounded-xl p-4 space-y-3">
          <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground">Chain Calculator</p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <InputLabel>Chain Pitch</InputLabel>
              <SelIn value={chainPitch} onChange={setChainPitch}>
                <option value="420">420 (½" pitch — 125/150cc)</option>
                <option value="428">428 (½" wide — 250cc mx)</option>
                <option value="520">520 (⅝" pitch — mx/enduro)</option>
                <option value="525">525 (⅝" wide)</option>
                <option value="530">530 (⅝" extra wide)</option>
              </SelIn>
            </div>
            <div>
              <InputLabel>Known Chain Links</InputLabel>
              <NumIn value={chainLinks} onChange={setChainLinks} placeholder="116" step="1" />
            </div>
          </div>
          <div>
            <InputLabel>Known Center Distance (in)</InputLabel>
            <NumIn value={centerDist} onChange={setCenterDist} placeholder="16.5" />
          </div>
        </div>
      </div>

      {/* Results */}
      <div className="lg:col-span-3 space-y-4">

        {/* Speed chart */}
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground">
              Speed @ {Number(rpm).toLocaleString()} RPM — Final ratio {finalRatio.toFixed(3)} · {tireOD.toFixed(1)}″ OD
            </p>
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left px-4 py-2 font-mono text-muted-foreground">Gear</th>
                <th className="text-right px-4 py-2 font-mono text-muted-foreground">Box Ratio</th>
                <th className="text-right px-4 py-2 font-mono text-muted-foreground">Overall</th>
                <th className="text-right px-4 py-2 font-mono text-muted-foreground">MPH</th>
                <th className="text-right px-4 py-2 font-mono text-muted-foreground">KPH</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r, i) => (
                <tr key={i} className="border-b border-border/40 hover:bg-primary/5 transition-colors">
                  <td className="px-4 py-2.5 font-mono font-bold text-foreground">G{r.gear}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-muted-foreground">{r.gr.toFixed(3)}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-muted-foreground">{r.overall.toFixed(3)}</td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold text-foreground">{r.speedMph.toFixed(1)}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-foreground">{r.speedKph.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Speed bar visualization */}
        <div className="bg-card border border-border rounded-xl p-4 space-y-2">
          <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground mb-2">Speed Profile</p>
          {results.map((r, i) => {
            const maxSpd = results[results.length - 1].speedMph || 1;
            return (
              <div key={i} className="flex items-center gap-3">
                <span className="text-xs font-mono text-muted-foreground w-5">G{r.gear}</span>
                <div className="flex-1 h-3 rounded-full bg-border overflow-hidden">
                  <div className="h-full rounded-full" style={{
                    width: `${(r.speedMph / maxSpd) * 100}%`,
                    background: `hsl(${160 + i * 20}, 70%, 50%)`,
                  }} />
                </div>
                <span className="text-xs font-mono text-foreground w-16 text-right">{r.speedMph.toFixed(1)} mph</span>
              </div>
            );
          })}
        </div>

        {/* Chain calculator results */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-card border border-border rounded-xl p-4">
            <Stat label={`Links for ${n(centerDist).toFixed(1)}" center`}
              value={computedLinks > 0 ? `${computedLinks} links` : "—"}
              sub={`${chainPitch} chain · ${n(frontT)}/${n(rearT)} sprockets`} />
          </div>
          <div className="bg-card border border-border rounded-xl p-4">
            <Stat label={`Center for ${n(chainLinks)} links`}
              value={computedCenter > 0 ? `${computedCenter.toFixed(3)}"` : "—"}
              sub={`= ${(computedCenter * 25.4).toFixed(1)} mm`} />
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
const TABS: { key: Tab; label: string; icon: React.ReactNode }[] = [
  { key: "compression", label: "Compression Ratio", icon: <Gauge className="w-3.5 h-3.5" /> },
  { key: "ports",       label: "2-Stroke Port Timing", icon: <Activity className="w-3.5 h-3.5" /> },
  { key: "gearing",    label: "Gearing & Speed", icon: <Zap className="w-3.5 h-3.5" /> },
];

export default function MachinistEngineBuilder() {
  const [tab, setTab] = useState<Tab>("compression");

  return (
    <>
      <SiteMeta
        title="Moto Engine Builder — Machine Shop × Motorsport | Kojie Tools"
        description="CNC machinist meets dirt bike mechanic. Calculate compression ratio from bore/stroke/head volume, 2-stroke port timing from measured port heights, and gearing/speed tables with chain link calculator."
      />

      <div className="min-h-screen bg-background text-foreground">
        {/* Header */}
        <div className="border-b border-border bg-card/50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: "var(--clr-gold-bg)", border: "1px solid var(--clr-gold-border)" }}>
                <Wrench className="w-5 h-5" style={{ color: "var(--clr-gold)" }} />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl font-display font-black text-foreground">Moto Engine Builder</h1>
                  <span className="text-[13px] font-mono font-bold uppercase px-2 py-0.5 rounded-full"
                    style={{ background: "var(--clr-gold-bg)", color: "var(--clr-gold)", border: "1px solid var(--clr-gold-border)" }}>
                    Machine Shop × Motorsport
                  </span>
                </div>
                <p className="text-sm text-muted-foreground mt-1 max-w-3xl">
                  The machinist's side of the engine build. Calculate compression ratio from measured bore, stroke, head cc, deck height, and gasket volume — the same numbers you set on the lathe and mill. Port timing from depth-miked port heights. Gearing and chain math for the final drive.
                </p>
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="flex gap-0 border-t border-border">
              {TABS.map(t => (
                <button key={t.key} onClick={() => setTab(t.key)}
                  className={`flex items-center gap-1.5 px-5 py-3 text-xs font-mono font-bold uppercase tracking-wider transition-colors border-b-2 -mb-px
                    ${tab === t.key
                      ? "border-primary text-primary"
                      : "border-transparent text-muted-foreground hover:text-foreground"}`}>
                  {t.icon} {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
          {tab === "compression" && <CompressionTab />}
          {tab === "ports"       && <PortTimingTab />}
          {tab === "gearing"    && <GearingTab />}

          <div className="mt-6 flex items-start gap-2 text-xs text-muted-foreground rounded-lg border border-border/40 bg-background/40 p-3">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <p>Compression ratio uses the flat-top displacement formula. Port timing uses the exact geometric model accounting for rod ratio — all calculated with the crank/rod/piston triangle. Chain math follows the ANSI standard chain length formula. Verify all calculations with a degree wheel and dial gauge on the actual engine — machined dimensions may differ from nominal by ±0.002–0.010″.</p>
          </div>
        </div>
      </div>
    </>
  );
}
