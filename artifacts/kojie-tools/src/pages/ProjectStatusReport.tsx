import { useState, useMemo, useCallback } from "react";
import { ClipboardList, Plus, Trash2, Info, Download, TrendingUp, TrendingDown, Minus } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

type RAG = "green" | "yellow" | "red" | "gray";
const RAG_STYLE: Record<RAG, { border: string; bg: string; text: string; badge: string; dot: string }> = {
  green:  { border: "border-green-500/30",  bg: "bg-green-500/10",  text: "text-green-400",  badge: "bg-green-500  text-white", dot: "bg-green-400"  },
  yellow: { border: "border-yellow-500/30", bg: "bg-yellow-500/10", text: "text-yellow-400", badge: "bg-yellow-500 text-black", dot: "bg-yellow-400" },
  red:    { border: "border-red-500/30",    bg: "bg-red-500/10",    text: "text-red-400",    badge: "bg-red-500   text-white", dot: "bg-red-400"    },
  gray:   { border: "border-gray-700",      bg: "bg-gray-800/20",   text: "text-gray-400",  badge: "bg-gray-600  text-white", dot: "bg-gray-500"   },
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
    <div className="min-h-screen bg-[#0a0a0a] text-gray-100 py-8 px-4">
      <SiteMeta
        title="Project Controls Status Report | RAG Dashboard | kojie.works"
        description="Period-over-period project controls status report with RAG (Red/Amber/Green) assessment by dimension (Budget, Schedule, Scope, Quality, Resources), EVM roll-up by WBS, and integrated EVM metrics."
        canonical={`${BASE_URL}/project-status-report`}
      />

      {/* Header */}
      <div className="max-w-7xl mx-auto mb-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20">
            <ClipboardList className="w-7 h-7 text-blue-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">Project Controls Status Report</h1>
            <p className="text-gray-400 mt-1">RAG assessment by dimension · EVM roll-up by WBS · Period reporting · Per ANSI/EIA-748, DOE O 413.3B, DCMA 14-Point</p>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto space-y-6">

        {/* Project Header Fields */}
        <div className="bg-[#111] border border-gray-800 rounded-xl p-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { label: "Project Name", value: projectName, set: setProjectName, placeholder: "Smith-East Lab D&D — KUMC" },
              { label: "Project Manager / PC", value: projectManager, set: setProjectManager, placeholder: "James Collins" },
              { label: "Report Period", value: reportPeriod, set: setReportPeriod, placeholder: `April 2026 — Period 18` },
            ].map(f => (
              <div key={f.label}>
                <label className="block text-xs text-gray-400 mb-1 uppercase tracking-wider">{f.label}</label>
                <input
                  className="w-full bg-[#0a0a0a] border border-gray-700 rounded-lg px-3 py-2 text-gray-200 focus:border-blue-500 outline-none"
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
              <span className="font-bold text-white text-lg">Overall Project Status</span>
              <span className={`px-3 py-1 rounded-full text-sm font-bold ${overallStyle.badge}`}>{STATUS_LABELS[overall]}</span>
            </div>
            <span className="text-xs text-gray-500">{TODAY}</span>
          </div>

          {/* Dimension ratings */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {DIMENSIONS.map(dim => {
              const r = ratings[dim.key];
              const s = RAG_STYLE[r];
              return (
                <div key={dim.key} className={`rounded-xl border ${s.border} ${s.bg} p-3`}>
                  <div className="text-xs text-gray-400 mb-2 uppercase tracking-wider">{dim.label}</div>
                  <div className="flex gap-1.5">
                    {(["green", "yellow", "red"] as RAG[]).map(rag => (
                      <button
                        key={rag}
                        onClick={() => setRatings(prev => ({ ...prev, [dim.key]: rag }))}
                        className={`flex-1 h-7 rounded text-xs font-semibold transition-all ${
                          r === rag ? RAG_STYLE[rag].badge : "bg-gray-800 text-gray-500 hover:bg-gray-700"
                        }`}
                      >
                        {rag === "green" ? "G" : rag === "yellow" ? "A" : "R"}
                      </button>
                    ))}
                  </div>
                  <div className={`text-xs mt-2 font-semibold ${s.text}`}>{STATUS_LABELS[r]}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Narrative */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { label: "Period Highlights", value: highlights, set: setHighlights, placeholder: "Key accomplishments this period…" },
            { label: "Issues & Concerns", value: concerns,  set: setConcerns,  placeholder: "Active risks, blockers, concerns…" },
            { label: "Actions & Next Steps", value: actions, set: setActions,  placeholder: "Owner: Action item by date…" },
          ].map(f => (
            <div key={f.label} className="bg-[#111] border border-gray-800 rounded-xl p-4">
              <label className="block text-xs text-gray-400 mb-2 uppercase tracking-wider font-semibold">{f.label}</label>
              <textarea
                rows={4}
                className="w-full bg-[#0a0a0a] border border-gray-700 rounded-lg px-3 py-2 text-gray-200 text-sm focus:border-blue-500 outline-none resize-none"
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
              { label: "EAC", value: totals.eac ? fmtM(totals.eac) : "—", sub: "Estimate at Completion (BAC/CPI)", rag: totals.cpi ? cpiRag(totals.cpi) : "gray" as RAG },
              { label: "CPI", value: totals.cpi ? fmtIx(totals.cpi) : "—", sub: "Cost Performance Index (EV/AC)", rag: totals.cpi ? cpiRag(totals.cpi) : "gray" as RAG },
              { label: "SPI", value: totals.spi ? fmtIx(totals.spi) : "—", sub: "Schedule Performance Index (EV/PV)", rag: totals.spi ? spiRag(totals.spi) : "gray" as RAG },
              { label: "EV", value: fmtM(totals.ev), sub: "Earned Value (BCWP)" },
              { label: "AC", value: fmtM(totals.ac), sub: "Actual Cost (ACWP)" },
              { label: "CV", value: fmtM(totals.cv), sub: totals.cv >= 0 ? "Cost Variance (under budget)" : "Cost Variance (over budget)", rag: totals.cv >= 0 ? "green" : "red" as RAG },
              { label: "VAC", value: totals.vac !== null ? fmtM(totals.vac) : "—", sub: "Variance at Completion (BAC−EAC)", rag: (totals.vac ?? 0) >= 0 ? "green" : "red" as RAG },
            ].map(t => {
              const s = t.rag ? RAG_STYLE[t.rag] : null;
              return (
                <div key={t.label} className={`rounded-xl p-4 border ${s ? `${s.border} ${s.bg}` : "border-gray-800 bg-[#111]"}`}>
                  <div className="text-xs text-gray-400 uppercase tracking-wider mb-1">{t.label}</div>
                  <div className={`text-xl font-bold ${s ? s.text : "text-blue-400"}`}>{t.value}</div>
                  <div className="text-xs text-gray-500 mt-1">{t.sub}</div>
                </div>
              );
            })}
          </div>
        )}

        {/* WBS EVM Table */}
        <div className="bg-[#111] border border-gray-800 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-blue-400" />
              <span className="font-semibold text-white">WBS / Work Package EVM Detail</span>
            </div>
            <button onClick={addItem} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-500/10 border border-blue-500/30 text-blue-400 text-sm hover:bg-blue-500/20 transition-colors">
              <Plus className="w-4 h-4" /> Add Work Package
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-gray-800 text-gray-400 text-xs uppercase tracking-wider">
                  <th className="text-left px-3 py-3 min-w-[180px]">Work Package / WBS</th>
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
                  <th className="text-left px-3 py-3 min-w-[140px]">Remarks</th>
                  <th className="w-8 px-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800/50">
                {parsed.map((item) => (
                  <tr key={item.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-3 py-2">
                      <input
                        className="w-full bg-transparent border-b border-gray-700 focus:border-blue-500 outline-none text-gray-200 placeholder-gray-600 py-0.5"
                        placeholder="e.g. 01 — Radiological Characterization"
                        value={item.name}
                        onChange={e => updateItem(item.id, "name", e.target.value)}
                      />
                    </td>
                    {(["bac", "pv", "ev", "ac"] as const).map(f => (
                      <td key={f} className="px-3 py-2">
                        <input
                          type="number" min="0"
                          className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-2 py-1 text-right text-gray-200 focus:border-blue-500 outline-none"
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
                          className="w-full bg-[#0a0a0a] border border-gray-700 rounded px-2 py-1 text-right text-gray-200 focus:border-blue-500 outline-none"
                          placeholder="0"
                          value={item[f]}
                          onChange={e => updateItem(item.id, f, e.target.value)}
                        />
                      </td>
                    ))}
                    <td className="px-3 py-2 text-center">
                      {item.cpi !== null ? (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold ${RAG_STYLE[item.cpiRag].badge}`}>
                          {ragIcon(item.cpiRag)}{fmtIx(item.cpi)}
                        </span>
                      ) : <span className="text-gray-600">—</span>}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {item.spi !== null ? (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold ${RAG_STYLE[item.spiRag].badge}`}>
                          {ragIcon(item.spiRag)}{fmtIx(item.spi)}
                        </span>
                      ) : <span className="text-gray-600">—</span>}
                    </td>
                    <td className="px-3 py-2 text-right text-gray-300">{item.eac ? fmtM(item.eac) : "—"}</td>
                    <td className={`px-3 py-2 text-right font-semibold ${item.vac !== null ? (item.vac >= 0 ? "text-green-400" : "text-red-400") : "text-gray-600"}`}>
                      {item.vac !== null ? fmtM(item.vac) : "—"}
                    </td>
                    <td className="px-3 py-2">
                      <input
                        className="w-full bg-transparent border-b border-gray-700 focus:border-blue-500 outline-none text-gray-400 placeholder-gray-600 py-0.5"
                        placeholder="Variance explanation…"
                        value={item.remarks}
                        onChange={e => updateItem(item.id, "remarks", e.target.value)}
                      />
                    </td>
                    <td className="px-2 py-2">
                      {items.length > 1 && (
                        <button onClick={() => removeItem(item.id)} className="text-gray-600 hover:text-red-400 transition-colors">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              {totals && (
                <tfoot>
                  <tr className="border-t-2 border-gray-700 bg-[#0d0d0d] font-semibold">
                    <td className="px-3 py-2 text-gray-300">PROJECT TOTAL</td>
                    <td className="px-3 py-2 text-right text-gray-200">{fmtM(totals.bac)}</td>
                    <td className="px-3 py-2 text-right text-gray-200">{fmtM(totals.pv)}</td>
                    <td className="px-3 py-2 text-right text-gray-200">{fmtM(totals.ev)}</td>
                    <td className="px-3 py-2 text-right text-gray-200">{fmtM(totals.ac)}</td>
                    <td colSpan={2} />
                    <td className="px-3 py-2 text-center">
                      {totals.cpi !== null && (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold ${RAG_STYLE[cpiRag(totals.cpi)].badge}`}>
                          {ragIcon(cpiRag(totals.cpi))}{fmtIx(totals.cpi)}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {totals.spi !== null && (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold ${RAG_STYLE[spiRag(totals.spi)].badge}`}>
                          {ragIcon(spiRag(totals.spi))}{fmtIx(totals.spi)}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right text-gray-200">{totals.eac ? fmtM(totals.eac) : "—"}</td>
                    <td className={`px-3 py-2 text-right ${totals.vac !== null ? (totals.vac >= 0 ? "text-green-400" : "text-red-400") : "text-gray-600"}`}>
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
          <div className="bg-[#111] border border-gray-800 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <ClipboardList className="w-4 h-4 text-blue-400" />
              <span className="font-semibold text-white">DCMA 14-Point Schedule Health Indicators</span>
              <span className="text-xs text-gray-500">Computed from EVM data above</span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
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
                <div key={check.label} className={`rounded-lg p-3 border ${check.pass === true ? "border-green-500/30 bg-green-500/10" : check.pass === false ? "border-red-500/30 bg-red-500/10" : "border-gray-700 bg-gray-800/20"}`}>
                  <div className="text-gray-400 mb-1">{check.label}</div>
                  <div className={`text-lg font-bold ${check.pass === true ? "text-green-400" : check.pass === false ? "text-red-400" : "text-gray-400"}`}>{check.value}</div>
                  <div className="text-gray-500 mt-0.5">Threshold: {check.threshold}</div>
                  {check.pass !== null && (
                    <div className={`mt-1 font-semibold ${check.pass ? "text-green-400" : "text-red-400"}`}>{check.pass ? "✓ Pass" : "✗ Fail"}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Reference */}
        <div className="bg-[#111] border border-gray-800 rounded-xl overflow-hidden">
          <button className="w-full flex items-center justify-between px-5 py-4 hover:bg-white/[0.02] transition-colors" onClick={() => setShowRef(r => !r)}>
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-gray-400" />
              <span className="text-sm font-semibold text-gray-300">Standards & Methodology Reference</span>
            </div>
            <span className="text-gray-500 text-sm">{showRef ? "Hide" : "Show"}</span>
          </button>
          {showRef && (
            <div className="px-5 pb-5 text-xs text-gray-400 space-y-2 border-t border-gray-800 pt-4">
              <p><span className="text-white font-semibold">RAG thresholds (CPI/SPI)</span>: Green ≥ 0.95 (within 5%), Amber 0.85–0.95 (5–15% variance), Red &lt; 0.85 (&gt;15% variance). Consistent with DCMA 14-Point §5.1–5.2 and DOE O 413.3B surveillance criteria.</p>
              <p><span className="text-white font-semibold">BEI</span> = EV / PV. DCMA benchmark: BEI ≥ 0.95. Values below 0.95 indicate the baseline is not being executed as planned and the schedule needs corrective action (DCMA Assessment Guide §3.1).</p>
              <p><span className="text-white font-semibold">EAC (Estimate at Completion)</span> = BAC / CPI. This assumes past cost performance continues. Alternative: EAC = AC + ETC (re-estimated remaining work), used when historical CPI is not predictive of future performance.</p>
              <p><span className="text-white font-semibold">VAC (Variance at Completion)</span> = BAC − EAC. Positive = projected under-run; Negative = projected overrun. Negative VAC requires formal EAC corrective action per ANSI/EIA-748 §27.</p>
              <p><span className="text-white font-semibold">Standards</span>: ANSI/EIA-748 (EVMS 32 guidelines), DOE O 413.3B (CD-0 through CD-4 gate reviews), DCMA 14-Point Schedule Assessment, AACE RP 10S-90 (EVM terminology), PMBOK 7th ed, ISO 21502.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
