import { useState, useMemo } from "react";
import { TrendingUp, Plus, Trash2, ChevronDown, ChevronUp } from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine
} from "recharts";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";
import CrossCalcBanner from "@/components/CrossCalcBanner";
import { bridgeEvm } from "@/lib/calcDataBridge";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

type DistType = "linear" | "scurve" | "front" | "back";
interface DataPoint { period: string; ac: string; ev: string; }

function generatePlannedCurve(bac: number, periods: number, dist: DistType): number[] {
  const pv: number[] = [];
  for (let i = 1; i <= periods; i++) {
    const t = i / periods;
    let frac: number;
    switch (dist) {
      case "linear": frac = t; break;
      case "scurve":  { const k=10; const lo=1/(1+Math.exp(k*0.5)), hi=1/(1+Math.exp(-k*0.5)); frac = (1/(1+Math.exp(-k*(t-0.5)))-lo)/(hi-lo); break; }
      case "front":  frac = Math.sqrt(t); break;
      case "back":   frac = t * t; break;
      default: frac = t;
    }
    pv.push(bac * Math.max(0, Math.min(1, frac)));
  }
  return pv;
}

const DIST_OPTIONS: { key: DistType; label: string; desc: string }[] = [
  { key: "scurve",  label: "S-Curve",       desc: "Slow start, fast middle, flat at end — most common" },
  { key: "linear",  label: "Linear",         desc: "Even spend rate every period" },
  { key: "front",   label: "Front-Loaded",   desc: "Heavy early spend — mobilisation-heavy projects" },
  { key: "back",    label: "Back-Loaded",    desc: "Heavy late spend — long-lead equipment, commissioning" },
];

const PERIOD_OPTIONS = [6, 9, 12, 18, 24, 36];

function fmt$(v: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: v >= 1e6 ? "compact" : "standard", maximumFractionDigits: v >= 1e6 ? 1 : 0 }).format(v);
}
function fmtPct(v: number) { return (v * 100).toFixed(1) + "%"; }
function fmtShort(v: number) {
  if (Math.abs(v) >= 1e6) return `$${(v/1e6).toFixed(1)}M`;
  if (Math.abs(v) >= 1e3) return `$${(v/1e3).toFixed(0)}K`;
  return `$${Math.round(v)}`;
}

export default function SCurveGenerator() {
  const params = useCalcParams();
  const [bac,       setBac]      = useState(params.bac ?? "");
  const [periods,   setPeriods]  = useState(params.periods ? Number(params.periods) : 12);
  const [dist,      setDist]     = useState<DistType>((params.dist as DistType) ?? "scurve");
  const [dataPoints, setDataPoints] = useState<DataPoint[]>([{ period: "1", ac: "", ev: "" }]);
  const [showRef,   setShowRef]  = useState(false);
  const [showTable, setShowTable]= useState(false);

  const evmBridge = bridgeEvm.load();
  const bacN = parseFloat(bac.replace(/,/g,"")) || 0;

  const planned = useMemo(() => {
    if (!bacN) return [];
    return generatePlannedCurve(bacN, periods, dist);
  }, [bacN, periods, dist]);

  // Parse entered data points (AC + EV by period)
  const parsedPoints = useMemo(() => {
    return dataPoints
      .map(d => ({
        p:  parseInt(d.period),
        ac: parseFloat(d.ac.replace(/,/g,"")),
        ev: d.ev.trim() ? parseFloat(d.ev.replace(/,/g,"")) : null,
      }))
      .filter(d => !isNaN(d.p) && !isNaN(d.ac) && d.p >= 1 && d.p <= periods && d.ac >= 0);
  }, [dataPoints, periods]);

  // Latest data point for EVM metrics
  const latest = parsedPoints.length > 0
    ? parsedPoints.reduce((mx, d) => d.p > mx.p ? d : mx)
    : null;

  const evm = useMemo(() => {
    if (!latest || !bacN || !planned.length) return null;
    const PV = planned[latest.p - 1];  // planned value at period
    const AC = latest.ac;
    // EV: use entered EV if provided; otherwise assume EV = PV (tracking plan)
    const EV = latest.ev !== null ? latest.ev : PV;
    const SPI = PV > 0 ? EV / PV : null;
    const CPI = AC > 0 ? EV / AC : null;
    const EAC = CPI && CPI > 0 ? bacN / CPI : null;
    const ETC = EAC !== null ? EAC - AC : null;
    const SV  = EV - PV;
    const CV  = EV - AC;
    const TCPI = EAC !== null && (EAC - AC) !== 0 ? (bacN - EV) / (EAC - AC) : null;
    return { PV, AC, EV, SPI, CPI, EAC, ETC, SV, CV, TCPI, period: latest.p, evEntered: latest.ev !== null };
  }, [latest, planned, bacN]);

  // Build recharts data — combine planned + entered actuals
  const chartData = useMemo(() => {
    if (!bacN || !planned.length) return [];
    return planned.map((pv, i) => {
      const period = i + 1;
      const dataPoint = parsedPoints.find(d => d.p === period);
      return {
        period,
        PV: Math.round(pv),
        AC: dataPoint ? Math.round(dataPoint.ac) : undefined,
        EV: dataPoint && dataPoint.ev !== null ? Math.round(dataPoint.ev) : undefined,
      };
    });
  }, [bacN, planned, parsedPoints]);

  const addPoint = () => setDataPoints(a => [...a, { period: String(a.length + 1), ac: "", ev: "" }]);
  const removePoint = (i: number) => setDataPoints(a => a.filter((_, j) => j !== i));
  const updatePoint = (i: number, key: keyof DataPoint, val: string) =>
    setDataPoints(a => a.map((item, j) => j === i ? { ...item, [key]: val } : item));

  const tickFormatter = (v: number) => fmtShort(v);

  return (
    <>
      <SiteMeta
        title="S-Curve Generator — EVM Planned vs Actual | PV · EV · AC"
        description="Licensed project S-curve generator with EVM metrics. Plot planned value (PV), earned value (EV), and actual cost (AC) curves. Compute SPI, CPI, EAC, TCPI in real time. Used for nuclear D&D, data center builds, and ORNL infrastructure projects."
        url={`https://kojie.works${BASE_URL}/s-curve-generator`}
        jsonLd={[{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          "name": "S-Curve Generator",
          "description": "Project S-curve with EVM metrics — PV, EV, AC curves with SPI, CPI, EAC, TCPI.",
          "applicationCategory": "EngineeringApplication",
          "operatingSystem": "Web Browser",
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        }]}
      />

      <div className="max-w-4xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p className="text-xs font-mono tracking-widest text-primary/70 uppercase mb-1">LICENSED CALCULATOR BUNDLE</p>
          <h1 className="text-4xl font-display font-black text-foreground tracking-tight">S-Curve Generator</h1>
          <p className="text-lg font-display text-primary mt-1">PV · EV · AC — Earned Value Progress Curve</p>
          <p className="text-muted-foreground mt-3 leading-relaxed text-sm">
            Generate a planned value (PV) S-curve, overlay actual cost (AC) and earned value (EV) by period, and compute SPI, CPI, EAC, and TCPI in real time. The standard EVM progress visual for nuclear D&D, data center builds, and ORNL infrastructure programs.
          </p>
        </div>

        {evmBridge && !bacN && (
          <CrossCalcBanner
            tool="EVM Calculator"
            detail={`BAC $${evmBridge.bac.toLocaleString()} available — click Load to pre-fill`}
            storageKey="kojie_bridge_evm_scurve_dismissed"
            onLoad={() => setBac(String(evmBridge.bac))}
          />
        )}

        {/* Project Parameters */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-5">
          <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Project Parameters</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Budget at Completion (BAC)</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                <input type="text" inputMode="numeric" value={bac} onChange={e => setBac(e.target.value)}
                  placeholder="e.g. 5,000,000"
                  className="w-full bg-input border border-border rounded-lg pl-8 pr-4 py-3 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Number of Periods (months)</label>
              <div className="flex flex-wrap gap-2">
                {PERIOD_OPTIONS.map(p => (
                  <button key={p} onClick={() => setPeriods(p)}
                    className={`py-2 px-3 rounded-lg text-sm font-mono border transition-colors ${periods === p ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}>
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div>
            <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Spend Distribution</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DIST_OPTIONS.map(d => (
                <button key={d.key} onClick={() => setDist(d.key)}
                  className={`py-2.5 px-4 rounded-lg text-sm text-left border transition-colors ${dist === d.key ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/40"}`}>
                  <div className="font-semibold">{d.label}</div>
                  <div className="text-xs font-normal opacity-70 mt-0.5">{d.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Actuals Entry — AC + EV per period */}
        {bacN > 0 && (
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Actuals — AC & EV by Period</h2>
                <p className="text-xs text-muted-foreground mt-1">Enter cumulative Actual Cost (AC) and Earned Value (EV). If EV is blank, EV = PV (on-plan assumption).</p>
              </div>
              <button onClick={addPoint} className="flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 transition-colors font-mono border border-primary/30 rounded-lg px-3 py-1.5 shrink-0">
                <Plus className="w-3 h-3" /> Add Period
              </button>
            </div>
            <div className="space-y-2">
              <div className="grid grid-cols-[80px_1fr_1fr_20px] gap-2 text-xs text-muted-foreground font-mono uppercase tracking-wide px-1">
                <span>Month</span><span>Actual Cost (AC) $</span><span>Earned Value (EV) $</span><span></span>
              </div>
              {dataPoints.map((d, i) => (
                <div key={i} className="grid grid-cols-[80px_1fr_1fr_20px] gap-2 items-center">
                  <input type="number" min="1" max={periods} value={d.period} onChange={e => updatePoint(i, "period", e.target.value)}
                    placeholder="Mo."
                    className="bg-input border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary/50" />
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                    <input type="text" inputMode="numeric" value={d.ac} onChange={e => updatePoint(i, "ac", e.target.value)}
                      placeholder="Cumulative AC"
                      className="w-full bg-input border border-border rounded-lg pl-7 pr-3 py-2 text-sm font-mono text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-primary/50" />
                  </div>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                    <input type="text" inputMode="numeric" value={d.ev} onChange={e => updatePoint(i, "ev", e.target.value)}
                      placeholder="Optional — EV = PV if blank"
                      className="w-full bg-input border border-border rounded-lg pl-7 pr-3 py-2 text-sm font-mono text-foreground placeholder:text-muted-foreground/30 focus:outline-none focus:ring-1 focus:ring-primary/50" />
                  </div>
                  {dataPoints.length > 1 ? (
                    <button onClick={() => removePoint(i)} className="text-muted-foreground/40 hover:text-red-400 transition-colors justify-self-center">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  ) : <span />}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Recharts S-Curve */}
        {bacN > 0 && planned.length > 0 && (
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Cumulative Progress Curve</h2>
              <div className="flex items-center gap-4 text-xs font-mono text-muted-foreground">
                <span className="flex items-center gap-1.5"><span className="w-4 h-0.5 bg-primary inline-block rounded" />PV</span>
                <span className="flex items-center gap-1.5"><span className="w-4 h-0.5 bg-red-400 inline-block rounded" />AC</span>
                <span className="flex items-center gap-1.5"><span className="w-4 h-0.5 bg-green-400 inline-block rounded" />EV</span>
              </div>
            </div>
            <ResponsiveContainer width="100%" height={320}>
              <LineChart data={chartData} margin={{ top: 5, right: 30, left: 10, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="period"
                  label={{ value: "Period (months)", position: "insideBottom", offset: -12, fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                  tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                <YAxis tickFormatter={tickFormatter}
                  tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                  label={{ value: "Cumulative $", angle: -90, position: "insideLeft", offset: 15, fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: 12 }}
                  labelFormatter={v => `Period ${v}`}
                  formatter={(v: number, name: string) => [fmt$(v), name === "PV" ? "Planned Value" : name === "AC" ? "Actual Cost" : "Earned Value"]}
                />
                <Legend formatter={v => v === "PV" ? "Planned Value (PV)" : v === "AC" ? "Actual Cost (AC)" : "Earned Value (EV)"} wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="PV" stroke="#f97316" strokeWidth={2.5} dot={false} name="PV" />
                <Line type="monotone" dataKey="AC" stroke="#f87171" strokeWidth={2} dot={{ r: 4, fill: "#f87171" }} connectNulls={false} name="AC" />
                <Line type="monotone" dataKey="EV" stroke="#4ade80" strokeWidth={2} dot={{ r: 4, fill: "#4ade80" }} connectNulls={false} name="EV" />
                {evm && <ReferenceLine x={evm.period} stroke="hsl(var(--border))" strokeDasharray="4 4" label={{ value: `Now`, fill: "hsl(var(--muted-foreground))", fontSize: 13, position: "top" }} />}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* EVM Summary */}
        {evm && (
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">EVM Status — Period {evm.period}</h2>
              {!evm.evEntered && (
                <span className="text-xs text-yellow-400/80 bg-yellow-950/30 border border-yellow-700/30 rounded px-2 py-0.5">EV = PV (on-plan assumption — enter EV separately for true EVM)</span>
              )}
            </div>

            {/* Key indices */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Schedule Index (SPI)", val: evm.SPI?.toFixed(3) ?? "—", color: evm.SPI && evm.SPI >= 1 ? "text-green-400" : evm.SPI && evm.SPI >= 0.9 ? "text-yellow-400" : "text-red-400", sub: evm.SPI && evm.SPI >= 1 ? "On or ahead of schedule" : "Behind schedule" },
                { label: "Cost Index (CPI)",     val: evm.CPI?.toFixed(3) ?? "—", color: evm.CPI && evm.CPI >= 1 ? "text-green-400" : evm.CPI && evm.CPI >= 0.9 ? "text-yellow-400" : "text-red-400", sub: evm.CPI && evm.CPI >= 1 ? "Under / on budget" : "Over budget" },
                { label: "Planned Value (PV)",   val: fmt$(evm.PV), color: "text-primary", sub: fmtPct(evm.PV / bacN) + " of BAC" },
                { label: "EAC",                  val: evm.EAC ? fmt$(evm.EAC) : "—", color: evm.EAC && evm.EAC <= bacN ? "text-green-400" : "text-red-400", sub: evm.EAC ? (evm.EAC <= bacN ? `${fmt$(bacN - evm.EAC)} under BAC` : `${fmt$(evm.EAC - bacN)} over BAC`) : "" },
              ].map(m => (
                <div key={m.label} className="bg-background rounded-lg p-4 text-center">
                  <div className={`text-xl font-display font-black ${m.color}`}>{m.val}</div>
                  <div className="text-xs text-muted-foreground mt-1">{m.label}</div>
                  <div className="text-xs text-muted-foreground/60 mt-0.5">{m.sub}</div>
                </div>
              ))}
            </div>

            {/* Secondary metrics */}
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Actual Cost (AC)",    val: fmt$(evm.AC) },
                { label: "Earned Value (EV)",   val: fmt$(evm.EV) },
                { label: "Schedule Var (SV)",   val: `${evm.SV >= 0 ? "+" : ""}${fmt$(evm.SV)}`, color: evm.SV >= 0 ? "text-green-400" : "text-red-400" },
                { label: "Cost Variance (CV)",  val: `${evm.CV >= 0 ? "+" : ""}${fmt$(evm.CV)}`, color: evm.CV >= 0 ? "text-green-400" : "text-red-400" },
                { label: "ETC",                 val: evm.ETC ? fmt$(evm.ETC) : "—" },
                { label: "TCPI",                val: evm.TCPI ? evm.TCPI.toFixed(3) : "—", color: evm.TCPI && evm.TCPI <= 1 ? "text-green-400" : "text-yellow-400" },
              ].map(m => (
                <div key={m.label} className="border border-border rounded-lg p-3">
                  <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                  <p className={`font-mono font-bold text-base mt-0.5 ${(m as any).color ?? "text-foreground"}`}>{m.val}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Save */}
        {bacN > 0 && planned.length > 0 && (
          <SaveToProject
            tool="s-curve-generator"
            toolLabel="S-Curve Generator"
            inputs={{ bac: bacN, periods, distribution: dist, dataPoints: dataPoints.filter(d => d.ac) }}
            outputs={{ planned: planned.map((v, i) => ({ period: i + 1, planned: v })), spi: evm?.SPI, cpi: evm?.CPI, eac: evm?.EAC }}
            resultSummary={`BAC ${fmt$(bacN)} · ${periods} periods · ${dist}${evm ? ` · SPI ${evm.SPI?.toFixed(2)} / CPI ${evm.CPI?.toFixed(2)}` : ""}`}
          />
        )}

        {/* Period Table */}
        {bacN > 0 && planned.length > 0 && (
          <div className="bg-card border border-border rounded-xl overflow-hidden">
            <button onClick={() => setShowTable(!showTable)} className="w-full flex items-center justify-between px-5 py-4 text-sm font-semibold text-foreground hover:bg-foreground/5 transition-colors">
              <div className="flex items-center gap-2"><TrendingUp className="w-4 h-4 text-primary" /> Period-by-Period Planned Value Table</div>
              {showTable ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showTable && (
              <div className="px-5 pb-5 border-t border-border overflow-x-auto mt-4">
                <table className="w-full text-xs font-mono">
                  <thead><tr className="text-muted-foreground border-b border-border">
                    <th className="text-left py-2 pr-3">Mo.</th>
                    <th className="text-right py-2 pr-3">Period PV</th>
                    <th className="text-right py-2 pr-3">Cum. PV</th>
                    <th className="text-right py-2 pr-3">% BAC</th>
                    <th className="text-right py-2 pr-3">AC</th>
                    <th className="text-right py-2">EV</th>
                  </tr></thead>
                  <tbody className="divide-y divide-border/50">
                    {planned.map((pv, i) => {
                      const prevPv = i > 0 ? planned[i-1] : 0;
                      const pt = parsedPoints.find(d => d.p === i + 1);
                      return (
                        <tr key={i} className={pt ? "text-foreground" : "text-muted-foreground"}>
                          <td className="py-1.5 pr-3 font-bold">{i+1}</td>
                          <td className="py-1.5 pr-3 text-right">{fmt$(pv - prevPv)}</td>
                          <td className="py-1.5 pr-3 text-right">{fmt$(pv)}</td>
                          <td className="py-1.5 pr-3 text-right">{fmtPct(pv / bacN)}</td>
                          <td className="py-1.5 pr-3 text-right text-red-300">{pt ? fmt$(pt.ac) : "—"}</td>
                          <td className="py-1.5 text-right text-green-400">{pt ? (pt.ev !== null ? fmt$(pt.ev) : `${fmt$(planned[pt.p-1])} (=PV)`) : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Reference */}
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <button onClick={() => setShowRef(!showRef)} className="w-full flex items-center justify-between px-5 py-4 text-sm font-semibold text-foreground hover:bg-foreground/5 transition-colors">
            <div className="flex items-center gap-2"><TrendingUp className="w-4 h-4 text-primary" /> S-Curve & EVM Reference</div>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-5 pb-5 border-t border-border mt-4 space-y-3 text-sm text-muted-foreground">
              <p><strong className="text-foreground">PV (Planned Value):</strong> The authorised budget for work scheduled through the data date. Generated from BAC × distribution.</p>
              <p><strong className="text-foreground">AC (Actual Cost):</strong> Cumulative cost incurred for work performed through the data date. Enter your actual spend from your cost system.</p>
              <p><strong className="text-foreground">EV (Earned Value):</strong> Budgeted cost of work performed — what the completed work was budgeted to cost. EV = BAC × % complete. If you leave EV blank, the tool assumes EV = PV (on-plan), which overstates performance if you are behind schedule.</p>
              <p><strong className="text-foreground">SPI = EV / PV</strong> — schedule efficiency. {">"} 1 = ahead; {"<"} 1 = behind.</p>
              <p><strong className="text-foreground">CPI = EV / AC</strong> — cost efficiency. {">"} 1 = under budget; {"<"} 1 = over budget.</p>
              <p><strong className="text-foreground">EAC = BAC / CPI</strong> — forecast at completion if current cost efficiency continues.</p>
              <p><strong className="text-foreground">TCPI = (BAC − EV) / (EAC − AC)</strong> — efficiency required to finish within budget. TCPI {">"} 1.1 is typically unrealistic.</p>
              <p><strong className="text-foreground">Nuclear D&D context:</strong> ANO and ORNL decommissioning projects follow a pronounced S-curve — slow at the front (characterisation, regulatory), fast in the middle (bulk demolition, waste removal), flat at the end (final status survey, licence termination). DCGL characterisation spending in early periods is a leading indicator of EAC accuracy.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
