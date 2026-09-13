import { useState, useMemo, useCallback } from "react";
import { ClipboardList, Plus, Trash2, Info, Download, TrendingUp, TrendingDown, Minus } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

type RAG = "green" | "yellow" | "red" | "gray";
const RAG_STYLE: Record<RAG, { border: string; bg: string; text: string; badge: string; dot: string }> = {
  green:  { border: "border-green-200",  bg: "bg-green-50",  text: "text-green-700",  badge: "bg-green-600  text-white", dot: "bg-green-500"  },
  yellow: { border: "border-yellow-200", bg: "bg-yellow-50", text: "text-yellow-700", badge: "bg-yellow-500 text-black", dot: "bg-yellow-500" },
  red:    { border: "border-red-200",    bg: "bg-red-50",    text: "text-red-700",    badge: "bg-red-600   text-white", dot: "bg-red-500"    },
  gray:   { border: "border-slate-200",  bg: "bg-slate-50",  text: "text-slate-500",  badge: "bg-slate-500  text-white", dot: "bg-slate-400"   },
};

const STATUS_LABELS: Record<RAG, string> = { green: "On Track", yellow: "At Risk", red: "Off Track", gray: "Not Started" };

type Dimension = "budget" | "schedule" | "scope" | "quality" | "resources";
const DIMENSIONS: { key: Dimension; label: string }[] = [
  { key: "budget",    label: "Budget" },
  { key: "schedule",  label: "Schedule" },
  { key: "scope",     label: "Scope" },
  { key: "quality",   label: "Quality" },
  { key: "resources", label: "Resources" },
];

interface WBSItem {
  id: string;
  name: string;
  bac: string;
  pv: string;
  ev: string;
  ac: string;
  plannedPct: string;
  actualPct: string;
  remarks: string;
}

type DimensionRatings = Record<Dimension, RAG>;

const emptyItem = (): WBSItem => ({
  id: crypto.randomUUID(),
  name: "",
  bac: "", pv: "", ev: "", ac: "",
  plannedPct: "", actualPct: "",
  remarks: "",
});

const parseNum = (s: string) => parseFloat(s.replace(/,/g, "")) || 0;
const fmtM = (v: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
const fmtPct = (v: number) => `${(v * 100).toFixed(1)}%`;
const fmtIx  = (v: number) => v.toFixed(3);

function cpiRag(cpi: number | null): RAG {
  if (cpi === null) return "gray";
  if (cpi >= 0.95) return "green";
  if (cpi >= 0.85) return "yellow";
  return "red";
}
function spiRag(spi: number | null): RAG {
  if (spi === null) return "gray";
  if (spi >= 0.95) return "green";
  if (spi >= 0.85) return "yellow";
  return "red";
}
function ragIcon(rag: RAG) {
  if (rag === "green")  return <TrendingUp   className="w-3 h-3" />;
  if (rag === "yellow") return <Minus         className="w-3 h-3" />;
  if (rag === "red")    return <TrendingDown  className="w-3 h-3" />;
  return null;
}

function overallRag(ratings: DimensionRatings): RAG {
  const vals = Object.values(ratings);
  if (vals.some(v => v === "red"))    return "red";
  if (vals.some(v => v === "yellow")) return "yellow";
  if (vals.every(v => v === "green")) return "green";
  return "gray";
}

const TODAY = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

export default function ProjectStatusReport() {
  const [projectName, setProjectName]  = useState("");
  const [projectManager, setProjectManager] = useState("");
  const [reportPeriod, setReportPeriod] = useState("");
  const [items, setItems] = useState<WBSItem[]>([emptyItem()]);
  const [ratings, setRatings] = useState<DimensionRatings>({
    budget: "gray", schedule: "gray", scope: "gray", quality: "gray", resources: "gray",
  });
  const [highlights, setHighlights]  = useState("");
  const [concerns, setConcerns]      = useState("");
  const [actions, setActions]        = useState("");
  const [showRef, setShowRef]        = useState(false);

  const addItem    = useCallback(() => setItems(r => [...r, emptyItem()]), []);
  const removeItem = useCallback((id: string) => setItems(r => r.filter(x => x.id !== id)), []);
  const updateItem = useCallback((id: string, field: keyof WBSItem, val: string) =>
    setItems(r => r.map(x => x.id === id ? { ...x, [field]: val } : x)), []);

  const parsed = useMemo(() => items.map(item => {
    const bac = parseNum(item.bac);
    const pv  = parseNum(item.pv);
    const ev  = parseNum(item.ev);
    const ac  = parseNum(item.ac);
    const planned = parseNum(item.plannedPct) / 100;
    const actual  = parseNum(item.actualPct)  / 100;

    const hasEVM  = bac > 0 && ac > 0;
    const hasPlan = pv > 0;

    const cpi = hasEVM && ev > 0  ? ev / ac  : null;
    const spi = hasPlan && ev >= 0 ? ev / pv  : null;
    const cv  = hasEVM ? ev - ac  : null;
    const sv  = hasPlan ? ev - pv : null;
    const eac = hasEVM && cpi ? bac / cpi : null;
    const vac = eac !== null ? bac - eac : null;
    const pctVar = planned > 0 ? actual - planned : null;

    return { ...item, bac, pv, ev, ac, planned, actual, cpi, spi, cv, sv, eac, vac, pctVar,
      cpiRag: cpiRag(cpi), spiRag: spiRag(spi) };
  }), [items]);

  const totals = useMemo(() => {
    const validItems = parsed.filter(i => i.bac > 0);
    if (validItems.length === 0) return null;
    const bac = validItems.reduce((s, i) => s + i.bac, 0);
    const pv  = validItems.reduce((s, i) => s + i.pv,  0);
    const ev  = validItems.reduce((s, i) => s + i.ev,  0);
    const ac  = validItems.reduce((s, i) => s + i.ac,  0);
    const cpi = ac > 0 ? ev / ac  : null;
    const spi = pv > 0 ? ev / pv  : null;
    const cv  = ev - ac;
    const sv  = ev - pv;
    const eac = cpi ? bac / cpi : null;
    const vac = eac !== null ? bac - eac : null;
    return { bac, pv, ev, ac, cpi, spi, cv, sv, eac, vac };
  }, [parsed]);

  const overall = overallRag(ratings);
  const overallStyle = RAG_STYLE[overall];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 py-8 px-4 font-sans selection:bg-blue-100 selection:text-blue-900">
      <SiteMeta
        title="Project Controls Status Report | RAG Dashboard | kojie.works"
        description="Period-over-period project controls status report with RAG (Red/Amber/Green) assessment by dimension (Budget, Schedule, Scope, Quality, Resources), EVM roll-up by WBS, and integrated EVM metrics."
        canonical={`${BASE_URL}/project-status-report`}
      />

      {/* Print Header */}
      <div className="hidden print:flex justify-between items-end mb-8 border-b border-slate-300 pb-4">
        <div>
          <h1 className="text-2xl font-bold font-serif text-slate-900">Project Controls Status Report</h1>
          <p className="text-slate-600 text-sm mt-1">EVM roll-up by WBS · Period reporting</p>
        </div>
        <div className="text-right text-xs text-slate-500 font-mono">
          <div>Generated: {TODAY}</div>
          <div>Guardian Posse® Kojie Nuclear Tools</div>
        </div>
      </div>

      {/* Header */}
      <div className="max-w-7xl mx-auto mb-8 print:hidden">
        <div className="flex items-center justify-between">
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
              <ClipboardList className="w-7 h-7 text-blue-700" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 font-serif">Project Controls Status Report</h1>
              <p className="text-slate-600 mt-1 text-sm">RAG assessment by dimension · EVM roll-up by WBS · Period reporting · Per ANSI/EIA-748, DOE O 413.3B</p>
            </div>
          </div>
          <button onClick={() => window.print()} className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 shadow-sm rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors">
            Print Report
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto space-y-6">

        {/* Project Header Fields */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { label: "Project Name", value: projectName, set: setProjectName, placeholder: "Smith-East Lab D&D — KUMC" },
              { label: "Project Manager / PC", value: projectManager, set: setProjectManager, placeholder: "James Collins" },
              { label: "Report Period", value: reportPeriod, set: setReportPeriod, placeholder: `April 2026 — Period 18` },
            ].map(f => (
              <div key={f.label}>
                <label className="block text-[11px] text-slate-500 mb-1.5 uppercase tracking-wider font-bold">{f.label}</label>
                <input
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 text-sm focus:border-blue-400 focus:ring-1 focus:ring-blue-400/20 outline-none transition-all print:border-none print:px-0 print:py-0 print:font-semibold print:text-base print:bg-transparent"
                  value={f.value} onChange={e => f.set(e.target.value)}
                  placeholder={f.placeholder}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Overall Project RAG */}
        <div className={`rounded-xl border ${overallStyle.border} ${overallStyle.bg} p-5`}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className={`w-4 h-4 rounded-full ${overallStyle.dot}`} />
              <span className="font-bold text-slate-900 font-serif text-xl">Overall Project Status</span>
              <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${overallStyle.badge}`}>{STATUS_LABELS[overall]}</span>
            </div>
            <span className="text-xs text-slate-500 font-mono">{TODAY}</span>
          </div>

          {/* Dimension ratings */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {DIMENSIONS.map(dim => {
              const r = ratings[dim.key];
              const s = RAG_STYLE[r];
              return (
                <div key={dim.key} className={`rounded-xl border ${s.border} ${s.bg} p-4 print:border-none print:p-2`}>
                  <div className="text-[11px] text-slate-500 mb-3 uppercase tracking-wider font-bold">{dim.label}</div>
                  <div className="flex gap-1.5 print:hidden">
                    {(["green", "yellow", "red"] as RAG[]).map(rag => (
                      <button
                        key={rag}
                        onClick={() => setRatings(prev => ({ ...prev, [dim.key]: rag }))}
                        className={`flex-1 h-7 rounded text-xs font-semibold transition-all ${
                          r === rag ? RAG_STYLE[rag].badge : "bg-white text-slate-500 border border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        {rag === "green" ? "G" : rag === "yellow" ? "A" : "R"}
                      </button>
                    ))}
                  </div>
                  <div className={`text-sm mt-3 font-semibold ${s.text} print:mt-1`}>{STATUS_LABELS[r]}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Narrative */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            { label: "Period Highlights", value: highlights, set: setHighlights, placeholder: "Key accomplishments this period…" },
            { label: "Issues & Concerns", value: concerns,  set: setConcerns,  placeholder: "Active risks, blockers, concerns…" },
            { label: "Actions & Next Steps", value: actions, set: setActions,  placeholder: "Owner: Action item by date…" },
          ].map(f => (
            <div key={f.label} className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
              <label className="block text-[11px] text-slate-500 mb-3 uppercase tracking-wider font-bold">{f.label}</label>
              <textarea
                rows={4}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 text-sm focus:border-blue-400 focus:ring-1 focus:ring-blue-400/20 outline-none resize-none transition-all print:border-none print:px-0 print:py-0 print:text-base print:bg-transparent"
                value={f.value} onChange={e => f.set(e.target.value)}
                placeholder={f.placeholder}
              />
            </div>
          ))}
        </div>

        {/* EVM Summary Tiles */}
        {totals && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: "BAC", value: fmtM(totals.bac), sub: "Budget at Completion" },
              { label: "EAC", value: totals.eac ? fmtM(totals.eac) : "—", sub: "Estimate at Completion", rag: totals.cpi ? cpiRag(totals.cpi) : "gray" as RAG },
              { label: "CPI", value: totals.cpi ? fmtIx(totals.cpi) : "—", sub: "Cost Performance (EV/AC)", rag: totals.cpi ? cpiRag(totals.cpi) : "gray" as RAG },
              { label: "SPI", value: totals.spi ? fmtIx(totals.spi) : "—", sub: "Schedule Performance (EV/PV)", rag: totals.spi ? spiRag(totals.spi) : "gray" as RAG },
              { label: "EV", value: fmtM(totals.ev), sub: "Earned Value (BCWP)" },
              { label: "AC", value: fmtM(totals.ac), sub: "Actual Cost (ACWP)" },
              { label: "CV", value: fmtM(totals.cv), sub: totals.cv >= 0 ? "Cost Var (under)" : "Cost Var (over)", rag: totals.cv >= 0 ? "green" : "red" as RAG },
              { label: "VAC", value: totals.vac !== null ? fmtM(totals.vac) : "—", sub: "Var at Completion", rag: (totals.vac ?? 0) >= 0 ? "green" : "red" as RAG },
            ].map(t => {
              const s = t.rag ? RAG_STYLE[t.rag] : null;
              return (
                <div key={t.label} className={`rounded-xl p-4 border shadow-sm ${s ? `${s.border} ${s.bg}` : "border-slate-200 bg-white"}`}>
                  <div className="text-[11px] text-slate-500 uppercase tracking-wider font-bold mb-1.5">{t.label}</div>
                  <div className={`text-xl font-bold font-mono ${s ? s.text : "text-slate-900"}`}>{t.value}</div>
                  <div className="text-xs text-slate-500 mt-1.5">{t.sub}</div>
                </div>
              );
            })}
          </div>
        )}

        {/* WBS EVM Table */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-blue-700" />
              <span className="font-bold text-slate-900 font-serif text-lg">WBS / Work Package EVM Detail</span>
            </div>
            <button onClick={addItem} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-sm font-semibold hover:bg-blue-100 transition-colors print:hidden">
              <Plus className="w-4 h-4" /> Add Work Package
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100 text-slate-600 text-[10px] uppercase tracking-wider font-bold">
                  <th className="text-left px-4 py-3 min-w-[180px]">Work Package / WBS</th>
                  <th className="text-right px-3 py-3 w-24">BAC ($)</th>
                  <th className="text-right px-3 py-3 w-24">PV ($)</th>
                  <th className="text-right px-3 py-3 w-24">EV ($)</th>
                  <th className="text-right px-3 py-3 w-24">AC ($)</th>
                  <th className="text-right px-3 py-3 w-20">Plan %</th>
                  <th className="text-right px-3 py-3 w-20">Act %</th>
                  <th className="text-center px-3 py-3 w-16">CPI</th>
                  <th className="text-center px-3 py-3 w-16">SPI</th>
                  <th className="text-right px-3 py-3 w-24">EAC ($)</th>
                  <th className="text-right px-3 py-3 w-24">VAC ($)</th>
                  <th className="text-left px-4 py-3 min-w-[160px]">Remarks</th>
                  <th className="w-8 px-2 print:hidden" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {parsed.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 transition-colors group">
                    <td className="px-4 py-2">
                      <input
                        className="w-full bg-transparent border-b border-transparent focus:border-blue-400 outline-none text-slate-900 font-medium placeholder:text-slate-400 py-1 transition-colors print:border-none"
                        placeholder="e.g. 01 — Radiological Characterization"
                        value={item.name}
                        onChange={e => updateItem(item.id, "name", e.target.value)}
                      />
                    </td>
                    {(["bac", "pv", "ev", "ac"] as const).map(f => (
                      <td key={f} className="px-3 py-2">
                        <input
                          type="number" min="0"
                          className="w-full bg-white border border-slate-200 rounded px-2 py-1.5 text-right font-mono text-xs text-slate-900 focus:border-blue-400 outline-none print:border-none print:bg-transparent print:p-0"
                          placeholder="0"
                          value={item[f]}
                          onChange={e => updateItem(item.id, f, e.target.value)}
                        />
                      </td>
                    ))}
                    {(["plannedPct", "actualPct"] as const).map(f => (
                      <td key={f} className="px-3 py-2">
                        <input
                          type="number" min="0" max="100"
                          className="w-full bg-white border border-slate-200 rounded px-2 py-1.5 text-right font-mono text-xs text-slate-900 focus:border-blue-400 outline-none print:border-none print:bg-transparent print:p-0"
                          placeholder="0"
                          value={item[f]}
                          onChange={e => updateItem(item.id, f, e.target.value)}
                        />
                      </td>
                    ))}
                    <td className="px-3 py-2 text-center">
                      {item.cpi !== null ? (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold font-mono ${RAG_STYLE[item.cpiRag].badge}`}>
                          {fmtIx(item.cpi)}
                        </span>
                      ) : <span className="text-slate-400">—</span>}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {item.spi !== null ? (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold font-mono ${RAG_STYLE[item.spiRag].badge}`}>
                          {fmtIx(item.spi)}
                        </span>
                      ) : <span className="text-slate-400">—</span>}
                    </td>
                    <td className="px-3 py-2 text-right text-slate-600 font-mono text-xs">{item.eac ? fmtM(item.eac) : "—"}</td>
                    <td className={`px-3 py-2 text-right font-mono text-xs font-semibold ${item.vac !== null ? (item.vac >= 0 ? "text-green-600" : "text-red-600") : "text-slate-600"}`}>
                      {item.vac !== null ? fmtM(item.vac) : "—"}
                    </td>
                    <td className="px-4 py-2">
                      <input
                        className="w-full bg-transparent border-b border-transparent focus:border-blue-400 outline-none text-slate-600 placeholder:text-slate-400 text-xs py-1 transition-colors print:border-none"
                        placeholder="Variance explanation…"
                        value={item.remarks}
                        onChange={e => updateItem(item.id, "remarks", e.target.value)}
                      />
                    </td>
                    <td className="px-2 py-2 print:hidden">
                      {items.length > 1 && (
                        <button onClick={() => removeItem(item.id)} className="text-slate-400 opacity-0 group-hover:opacity-100 hover:text-red-500 transition-all p-1">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              {totals && (
                <tfoot>
                  <tr className="border-t-2 border-slate-300 bg-slate-100 font-bold">
                    <td className="px-4 py-3 text-slate-900 font-serif tracking-wide">PROJECT TOTAL</td>
                    <td className="px-3 py-3 text-right text-slate-900 font-mono text-xs">{fmtM(totals.bac)}</td>
                    <td className="px-3 py-3 text-right text-slate-900 font-mono text-xs">{fmtM(totals.pv)}</td>
                    <td className="px-3 py-3 text-right text-slate-900 font-mono text-xs">{fmtM(totals.ev)}</td>
                    <td className="px-3 py-3 text-right text-slate-900 font-mono text-xs">{fmtM(totals.ac)}</td>
                    <td colSpan={2} />
                    <td className="px-3 py-3 text-center">
                      {totals.cpi !== null && (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold font-mono ${RAG_STYLE[cpiRag(totals.cpi)].badge}`}>
                          {fmtIx(totals.cpi)}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-center">
                      {totals.spi !== null && (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold font-mono ${RAG_STYLE[spiRag(totals.spi)].badge}`}>
                          {fmtIx(totals.spi)}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right text-slate-900 font-mono text-xs">{totals.eac ? fmtM(totals.eac) : "—"}</td>
                    <td className={`px-3 py-3 text-right font-mono text-xs ${totals.vac !== null ? (totals.vac >= 0 ? "text-green-600" : "text-red-600") : "text-slate-600"}`}>
                      {totals.vac !== null ? fmtM(totals.vac) : "—"}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>

        {/* DCMA 14-Point Quick Check */}
        {totals && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <ClipboardList className="w-5 h-5 text-blue-700" />
              <span className="font-bold text-slate-900 font-serif text-lg">DCMA 14-Point Schedule Health Indicators</span>
              <span className="text-xs text-slate-500 font-mono ml-2">Computed from EVM data</span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              {[
                {
                  label: "BEI Baseline Execution",
                  value: totals.pv > 0 ? (totals.ev / totals.pv).toFixed(3) : "—",
                  pass: totals.pv > 0 && totals.ev / totals.pv >= 0.95,
                  threshold: "≥ 0.95",
                },
                {
                  label: "CPI Cost Performance",
                  value: totals.cpi ? fmtIx(totals.cpi) : "—",
                  pass: totals.cpi !== null && totals.cpi >= 0.95,
                  threshold: "≥ 0.95",
                },
                {
                  label: "SPI Schedule Performance",
                  value: totals.spi ? fmtIx(totals.spi) : "—",
                  pass: totals.spi !== null && totals.spi >= 0.95,
                  threshold: "≥ 0.95",
                },
                {
                  label: "VAC Budget Adequacy",
                  value: totals.vac !== null ? fmtM(totals.vac) : "—",
                  pass: totals.vac !== null && totals.vac >= 0,
                  threshold: "≥ $0",
                },
              ].map(check => (
                <div key={check.label} className={`rounded-xl p-4 border ${check.pass === true ? "border-green-200 bg-green-50" : check.pass === false ? "border-red-200 bg-red-50" : "border-slate-200 bg-slate-50"}`}>
                  <div className="text-xs text-slate-600 font-bold mb-2 uppercase tracking-wide">{check.label}</div>
                  <div className={`text-xl font-bold font-mono ${check.pass === true ? "text-green-700" : check.pass === false ? "text-red-700" : "text-slate-900"}`}>{check.value}</div>
                  <div className="text-xs text-slate-500 mt-1">Threshold: {check.threshold}</div>
                  {check.pass !== null && (
                    <div className={`mt-2 text-xs font-bold uppercase tracking-wider ${check.pass ? "text-green-700" : "text-red-700"}`}>{check.pass ? "✓ Pass" : "✗ Fail"}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Reference */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm print:hidden">
          <button className="w-full flex items-center justify-between px-5 py-4 hover:bg-slate-50 transition-colors" onClick={() => setShowRef(r => !r)}>
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-slate-500" />
              <span className="text-sm font-bold text-slate-700">Standards & Methodology Reference</span>
            </div>
            <span className="text-slate-500 text-xs font-semibold uppercase tracking-wider">{showRef ? "Hide" : "Show"}</span>
          </button>
          {showRef && (
            <div className="px-5 pb-5 text-xs text-slate-600 space-y-3 border-t border-slate-200 pt-4 leading-relaxed">
              <p><span className="text-slate-900 font-bold">RAG thresholds (CPI/SPI)</span>: Green ≥ 0.95 (within 5%), Amber 0.85–0.95 (5–15% variance), Red &lt; 0.85 (&gt;15% variance). Consistent with DCMA 14-Point §5.1–5.2 and DOE O 413.3B surveillance criteria.</p>
              <p><span className="text-slate-900 font-bold">BEI</span> = EV / PV. DCMA benchmark: BEI ≥ 0.95. Values below 0.95 indicate the baseline is not being executed as planned and the schedule needs corrective action (DCMA Assessment Guide §3.1).</p>
              <p><span className="text-slate-900 font-bold">EAC (Estimate at Completion)</span> = BAC / CPI. This assumes past cost performance continues. Alternative: EAC = AC + ETC (re-estimated remaining work), used when historical CPI is not predictive of future performance.</p>
              <p><span className="text-slate-900 font-bold">VAC (Variance at Completion)</span> = BAC − EAC. Positive = projected under-run; Negative = projected overrun. Negative VAC requires formal EAC corrective action per ANSI/EIA-748 §27.</p>
              <p><span className="text-slate-900 font-bold">Standards</span>: ANSI/EIA-748 (EVMS 32 guidelines), DOE O 413.3B (CD-0 through CD-4 gate reviews), DCMA 14-Point Schedule Assessment, AACE RP 10S-90 (EVM terminology), PMBOK 7th ed, ISO 21502.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
