/**
 * BaselineCompareHub.tsx — Cross-Project Baseline Comparison Engine
 * Route: /baseline-compare
 *
 * The project controller's thorough schedule comparison tool.
 * Compare any two baselines from any project — or upload external files (CSV, XER, XLSX, PDF).
 *
 * Analysis layers:
 *   1. Activity diff (added / removed / modified with field-level severity)
 *   2. Schedule slippage analysis (late start, late finish, days slipped per WBS)
 *   3. Critical-path delta (which critical activities changed or slipped)
 *   4. Duration variance waterfall (scope, schedule, cost, risk bridge)
 *   5. DCMA-proxy health scoring delta between baselines
 *   6. EVM metrics proxy (SPI / CPI from % complete + budget)
 *   7. WBS-level variance rollup table
 *   8. Change pressure radar chart
 *   9. Auto-generated intelligence brief with change-control guidance
 *  10. CSV export of the full diff
 */

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { Link, useLocation } from "wouter";
import { getApiBase, apiHeaders } from "@/lib/api";
import {
  ArrowRightLeft, Upload, X, ChevronDown, ChevronUp,
  AlertTriangle, CheckCircle2, FileText, FileSpreadsheet,
  Table2, FileBadge, TrendingUp, TrendingDown, BarChart3,
  DollarSign, Download, Eye, EyeOff, Loader2, Layers,
  Flag, Hash, GitCompare, Database, Brain, ShieldAlert,
  NotebookPen, FileSearch, ArrowRight, Zap, Building2,
  Calendar, Activity, Target, Clock, RefreshCcw,
  GitBranch, AlertCircle, Network, ChevronRight, Star,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, Cell,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  ComposedChart, Line, ReferenceLine,
} from "recharts";

const API_BASE = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

type FileType = "csv" | "xer" | "xlsx" | "pdf" | "db" | "unknown";

interface ParsedRow {
  id: string; name: string; wbs?: string; startDate?: string; finishDate?: string;
  duration?: number; budget?: number; actualCost?: number; remainingCost?: number;
  percentComplete?: number; resources?: string; status?: string; isCritical?: boolean;
  [key: string]: string | number | boolean | undefined;
}

interface BaselineSource {
  id: string; name: string; type: FileType; rows: ParsedRow[];
  parseError?: string; summary: BaselineSummary; file?: File;
}

interface BaselineSummary {
  totalActivities: number; totalBudget: number; totalActualCost: number;
  avgPercent: number; earliestStart?: string; latestFinish?: string;
  criticalCount: number; lateCount: number;
}

interface DiffItem {
  id: string; name: string; wbs?: string;
  changeType: "added" | "removed" | "modified" | "unchanged";
  fields: FieldDiff[];
  slippageDays?: number; isCritical?: boolean;
}

interface FieldDiff {
  field: string; label: string; before?: string | number; after?: string | number;
  delta?: number; pctChange?: number; severity: "critical" | "major" | "minor" | "none";
}

interface DbProject { id: number; name: string; }
interface DbBaseline { id: number; code: string; name: string; status: string; createdAt: string; }

// ── Parsers ───────────────────────────────────────────────────────────────────

function detectType(name: string): FileType {
  const ext = name.split(".").pop()?.toLowerCase();
  if (ext === "csv") return "csv"; if (ext === "xer") return "xer";
  if (ext === "xlsx" || ext === "xls") return "xlsx"; if (ext === "pdf") return "pdf";
  return "unknown";
}

function parseCSV(text: string): ParsedRow[] {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return [];
  const sep = lines[0].includes("\t") ? "\t" : ",";
  const headers = lines[0].split(sep).map(h => h.trim().replace(/^"|"$/g, "").toLowerCase());
  const col = (row: string[], keys: string[]) => {
    for (const k of keys) { const i = headers.indexOf(k); if (i >= 0 && row[i]?.trim()) return row[i].trim().replace(/^"|"$/g, ""); }
    return "";
  };
  const num = (row: string[], keys: string[]) => { const v = col(row, keys); return v ? parseFloat(v.replace(/[$,]/g, "")) || 0 : 0; };
  const bool = (row: string[], keys: string[]) => { const v = col(row, keys).toLowerCase(); return v === "yes" || v === "true" || v === "y" || v === "1"; };
  return lines.slice(1).map((line, i) => {
    const c = line.split(sep);
    return {
      id:              col(c, ["id","task id","activity id","act_id","uid","no","#"]) || String(i + 1),
      name:            col(c, ["name","task name","activity name","description","title","subject"]) || `Activity ${i + 1}`,
      wbs:             col(c, ["wbs","wbs id","wbs code","work breakdown","wbs_id"]),
      startDate:       col(c, ["start","start date","planned start","early start","baseline start","target start"]),
      finishDate:      col(c, ["finish","end","finish date","planned finish","early finish","baseline finish","target finish"]),
      duration:        num(c, ["duration","dur","original duration","planned duration","target duration"]),
      budget:          num(c, ["budget","bac","budgeted cost","planned cost","original budget","baseline cost"]),
      actualCost:      num(c, ["actual cost","ac","acwp","actual"]),
      remainingCost:   num(c, ["remaining cost","etc","remaining"]),
      percentComplete: num(c, ["percent complete","% complete","pct","completion","progress","phys_complete_pct"]),
      resources:       col(c, ["resource","resources","assigned to","crew","labor"]),
      status:          col(c, ["status","state","flag","status_code"]),
      isCritical:      bool(c, ["critical","is critical","critical path","crit"]),
    } as ParsedRow;
  }).filter(r => r.name);
}

function parseXER(text: string): ParsedRow[] {
  const sections: Record<string, { fields: string[]; rows: string[][] }> = {};
  let cur = "";
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (line.startsWith("%T\t")) { cur = line.slice(3).trim(); sections[cur] = { fields: [], rows: [] }; }
    else if (line.startsWith("%F\t")) { if (sections[cur]) sections[cur].fields = line.slice(3).split("\t"); }
    else if (line.startsWith("%R\t")) { if (sections[cur]) sections[cur].rows.push(line.slice(3).split("\t")); }
  }
  const task = sections["TASK"] ?? sections["ACTIVITY"] ?? null;
  if (!task || task.rows.length === 0) return parseCSV(text);
  const f = task.fields; const idx = (k: string) => f.indexOf(k);
  return task.rows.map((r, i) => ({
    id: r[idx("task_id")] ?? String(i + 1),
    name: r[idx("task_name")] ?? `Task ${i + 1}`,
    wbs: r[idx("wbs_id")] ?? "",
    startDate: r[idx("target_start_date")] ?? "",
    finishDate: r[idx("target_end_date")] ?? "",
    duration: parseFloat(r[idx("target_drtn_hr_cnt")] ?? "0") / 8,
    budget: parseFloat(r[idx("target_cost")] ?? "0"),
    actualCost: parseFloat(r[idx("act_total_cost")] ?? "0"),
    remainingCost: parseFloat(r[idx("remain_total_cost")] ?? "0"),
    percentComplete: parseFloat(r[idx("phys_complete_pct")] ?? "0"),
    status: r[idx("status_code")] ?? "",
    isCritical: (r[idx("critical_drtn_hr_cnt")] ?? "0") !== "0",
    resources: "",
  })).filter(r => r.name);
}

async function parseXLSX(buffer: ArrayBuffer): Promise<ParsedRow[]> {
  try {
    const { default: readXlsxFile } = await import("read-excel-file");
    const rows = await readXlsxFile(buffer as unknown as File);
    const data: string[][] = rows.map(row => row.map(cell => String(cell ?? "")));
    return data.length < 2 ? [] : parseCSV(data.map(r => r.join(",")).join("\n"));
  } catch { return []; }
}

async function parsePDF(buffer: ArrayBuffer): Promise<ParsedRow[]> {
  try {
    const pdfjs = await import("pdfjs-dist");
    const workerUrl = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).href;
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    const pdf = await pdfjs.getDocument({ data: buffer }).promise;
    const lines: string[] = [];
    for (let p = 1; p <= Math.min(pdf.numPages, 50); p++) {
      const page = await pdf.getPage(p); const content = await page.getTextContent();
      lines.push(...content.items.map((it: any) => it.str ?? ""));
    }
    return parseCSV(lines.join("\t"));
  } catch { return []; }
}

function summarise(rows: ParsedRow[]): BaselineSummary {
  const now = new Date();
  return {
    totalActivities: rows.length,
    totalBudget: rows.reduce((s, r) => s + (r.budget ?? 0), 0),
    totalActualCost: rows.reduce((s, r) => s + (r.actualCost ?? 0), 0),
    avgPercent: rows.length ? rows.reduce((s, r) => s + (r.percentComplete ?? 0), 0) / rows.length : 0,
    earliestStart: [...rows.map(r => r.startDate).filter(Boolean) as string[]].sort()[0],
    latestFinish:  [...rows.map(r => r.finishDate).filter(Boolean) as string[]].sort().reverse()[0],
    criticalCount: rows.filter(r => r.isCritical).length,
    lateCount: rows.filter(r => {
      if (!r.finishDate) return false;
      try { return new Date(r.finishDate) < now && (r.percentComplete ?? 0) < 100; } catch { return false; }
    }).length,
  };
}

// ── Diff Engine ───────────────────────────────────────────────────────────────

function daysBetween(a?: string, b?: string): number {
  if (!a || !b) return 0;
  try { return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000); }
  catch { return 0; }
}

function diffBaselines(a: BaselineSource, b: BaselineSource): DiffItem[] {
  const mapA = new Map(a.rows.map(r => [r.id, r]));
  const mapB = new Map(b.rows.map(r => [r.id, r]));
  const allIds = new Set([...mapA.keys(), ...mapB.keys()]);
  const items: DiffItem[] = [];

  const numF = (label: string, field: keyof ParsedRow, ra?: ParsedRow, rb?: ParsedRow): FieldDiff => {
    const na = typeof ra?.[field] === "number" ? ra![field] as number : parseFloat(String(ra?.[field] ?? "0")) || 0;
    const nb = typeof rb?.[field] === "number" ? rb![field] as number : parseFloat(String(rb?.[field] ?? "0")) || 0;
    const delta = nb - na; const pctChange = na !== 0 ? (delta / Math.abs(na)) * 100 : (nb !== 0 ? 100 : 0);
    const absPct = Math.abs(pctChange);
    return { field: String(field), label, before: na, after: nb, delta, pctChange,
      severity: delta === 0 ? "none" : absPct >= 25 ? "critical" : absPct >= 10 ? "major" : "minor" };
  };
  const strF = (label: string, field: keyof ParsedRow, ra?: ParsedRow, rb?: ParsedRow): FieldDiff => {
    const va = String(ra?.[field] ?? ""); const vb = String(rb?.[field] ?? "");
    return { field: String(field), label, before: va, after: vb, severity: va === vb ? "none" : "minor" };
  };

  for (const id of allIds) {
    const ra = mapA.get(id); const rb = mapB.get(id);
    const changeType: DiffItem["changeType"] = !ra ? "added" : !rb ? "removed" : (() => {
      return [numF("Budget","budget",ra,rb), numF("Duration","duration",ra,rb),
              numF("% Complete","percentComplete",ra,rb), strF("Finish Date","finishDate",ra,rb)]
        .some(d => d.severity !== "none") ? "modified" : "unchanged";
    })();
    if (changeType === "unchanged") continue;
    const fields = [
      strF("Activity Name","name",ra,rb), strF("WBS","wbs",ra,rb),
      strF("Start Date","startDate",ra,rb), strF("Finish Date","finishDate",ra,rb),
      numF("Duration (days)","duration",ra,rb), numF("Budget","budget",ra,rb),
      numF("Actual Cost","actualCost",ra,rb), numF("Remaining Cost","remainingCost",ra,rb),
      numF("% Complete","percentComplete",ra,rb), strF("Status","status",ra,rb),
    ].filter(f => f.severity !== "none" || changeType === "added" || changeType === "removed");

    const slippageDays = daysBetween(ra?.finishDate, rb?.finishDate);
    items.push({ id, name: rb?.name ?? ra?.name ?? id, wbs: rb?.wbs ?? ra?.wbs,
      changeType, fields, slippageDays, isCritical: ra?.isCritical || rb?.isCritical });
  }
  return items.sort((a, b) =>
    ({ removed: 0, added: 1, modified: 2, unchanged: 3 }[a.changeType] -
     { removed: 0, added: 1, modified: 2, unchanged: 3 }[b.changeType])
  );
}

// ── Constants ─────────────────────────────────────────────────────────────────

const SEV = {
  critical: { text: "text-red-400",    bg: "bg-red-400/10",    border: "border-red-400/30" },
  major:    { text: "text-yellow-400", bg: "bg-yellow-400/10", border: "border-yellow-400/30" },
  minor:    { text: "text-blue-400",   bg: "bg-blue-400/10",   border: "border-blue-400/30" },
  none:     { text: "text-zinc-500",   bg: "bg-zinc-500/10",   border: "border-zinc-500/20" },
};
const CHANGE_BADGE = {
  added:     { text: "text-green-400",  bg: "bg-green-400/10",  border: "border-green-400/30",  label: "ADDED" },
  removed:   { text: "text-red-400",    bg: "bg-red-400/10",    border: "border-red-400/30",    label: "REMOVED" },
  modified:  { text: "text-yellow-400", bg: "bg-yellow-400/10", border: "border-yellow-400/30", label: "MODIFIED" },
  unchanged: { text: "text-zinc-500",   bg: "bg-zinc-500/10",   border: "border-zinc-500/20",   label: "UNCHANGED" },
};
const TT = { background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 11 };
const fmt$ = (v: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
const fmtPct = (v: number) => v.toFixed(1) + "%";

function fileIcon(type: FileType) {
  if (type === "db")   return <Database className="w-4 h-4 text-primary" />;
  if (type === "csv")  return <Table2 className="w-4 h-4 text-green-400" />;
  if (type === "xer")  return <FileBadge className="w-4 h-4 text-blue-400" />;
  if (type === "xlsx") return <FileSpreadsheet className="w-4 h-4 text-emerald-400" />;
  if (type === "pdf")  return <FileText className="w-4 h-4 text-red-400" />;
  return <FileText className="w-4 h-4 text-zinc-400" />;
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function BaselineCompareHub() {
  const [, navigate] = useLocation();

  // Project/DB state
  const [projects, setProjects]         = useState<DbProject[]>([]);
  const [projectBaselines, setProjectBaselines] = useState<Record<number, DbBaseline[]>>({});
  const [selectedProjectA, setSelectedProjectA] = useState("");
  const [selectedProjectB, setSelectedProjectB] = useState("");
  const [loadingDb, setLoadingDb]       = useState(true);
  const [loadingFile, setLoadingFile]   = useState(false);

  // Source state
  const [sources, setSources]           = useState<BaselineSource[]>([]);
  const [selectedA, setSelectedA]       = useState("");
  const [selectedB, setSelectedB]       = useState("");

  // Results state
  const [diffItems, setDiffItems]       = useState<DiffItem[] | null>(null);
  const [filter, setFilter]             = useState<"all" | "added" | "removed" | "modified">("all");
  const [expandedIds, setExpandedIds]   = useState<Set<string>>(new Set());
  const [showUnchanged, setShowUnchanged] = useState(false);
  const [dragging, setDragging]         = useState(false);
  const [error, setError]               = useState<string | null>(null);
  const [activeTab, setActiveTab]       = useState<"diff" | "slippage" | "wbs" | "dcma" | "evm">("diff");
  const fileInputRef                    = useRef<HTMLInputElement>(null);

  // Intelligence layer
  const [intelNoteCreated, setIntelNoteCreated] = useState(false);
  const [feedingDocIntel, setFeedingDocIntel]   = useState(false);
  const [docIntelFed, setDocIntelFed]           = useState(false);

  // Load all projects
  useEffect(() => {
    setLoadingDb(true);
    fetch(`${API_BASE}/api/projects`, { headers: apiHeaders() })
      .then(r => r.ok ? r.json() : [])
      .then((projs: DbProject[]) => { setProjects(projs); setLoadingDb(false); })
      .catch(() => setLoadingDb(false));
  }, []);

  // Load baselines when a project is selected
  async function loadProjectBaselines(projectId: string) {
    if (!projectId || projectBaselines[Number(projectId)]) return;
    const res = await fetch(`${API_BASE}/api/projects/${projectId}/baselines`, { headers: apiHeaders() });
    if (!res.ok) return;
    const bl: DbBaseline[] = await res.json();
    setProjectBaselines(prev => ({ ...prev, [Number(projectId)]: bl }));
    // Add DB sources for new baselines
    setSources(prev => {
      const existing = new Set(prev.map(s => s.id));
      const newOnes: BaselineSource[] = bl
        .filter(b => !existing.has(`db-${b.id}`))
        .map(b => ({ id: `db-${b.id}`, name: `${b.code} — ${b.name} [${projects.find(p => p.id === Number(projectId))?.name ?? "Project"}]`, type: "db" as FileType, rows: [], summary: summarise([]) }));
      return [...prev, ...newOnes];
    });
  }

  useEffect(() => { if (selectedProjectA) loadProjectBaselines(selectedProjectA); }, [selectedProjectA]);
  useEffect(() => { if (selectedProjectB) loadProjectBaselines(selectedProjectB); }, [selectedProjectB]);

  // ── File handling ──────────────────────────────────────────────────────────

  const processFile = useCallback(async (file: File): Promise<BaselineSource> => {
    const type = detectType(file.name);
    const id   = `file-${file.name}-${file.size}`;
    let rows: ParsedRow[] = []; let parseError: string | undefined;
    try {
      if (type === "csv" || type === "xer") { const text = await file.text(); rows = type === "xer" ? parseXER(text) : parseCSV(text); }
      else if (type === "xlsx") { rows = await parseXLSX(await file.arrayBuffer()); }
      else if (type === "pdf")  { rows = await parsePDF(await file.arrayBuffer()); }
      else { rows = parseCSV(await file.text()); }
    } catch (e: any) { parseError = e.message; }
    if (rows.length === 0 && !parseError)
      parseError = "No structured data rows found. The file may be image-based or in an unsupported format.";
    return { id, name: file.name, type, rows, parseError, summary: summarise(rows), file };
  }, []);

  const handleFiles = useCallback(async (fileList: FileList | File[]) => {
    setLoadingFile(true);
    const results: BaselineSource[] = [];
    for (const f of Array.from(fileList)) results.push(await processFile(f));
    setSources(prev => {
      const next = [...prev];
      for (const r of results) { const i = next.findIndex(s => s.id === r.id); if (i >= 0) next[i] = r; else next.push(r); }
      return next;
    });
    setLoadingFile(false);
  }, [processFile]);

  const removeSource = (id: string) => {
    setSources(prev => prev.filter(s => s.id !== id));
    if (selectedA === id) setSelectedA(""); if (selectedB === id) setSelectedB("");
    setDiffItems(null);
  };

  // ── Intelligence functions ─────────────────────────────────────────────────

  async function autoPostIntelNote(a: BaselineSource, b: BaselineSource, items: DiffItem[], counts: Record<string, number>, budgetDelta: number) {
    const hasCritical = items.some(d => d.fields.some(f => f.severity === "critical"));
    const criticalSlipped = items.filter(d => d.isCritical && (d.slippageDays ?? 0) > 0);
    const title = `Baseline Comparison: ${a.name.split("[")[0].trim()} → ${b.name.split("[")[0].trim()}`;
    const lines = [
      `<p><strong>Auto-generated comparison — ${new Date().toLocaleDateString()}</strong></p>`,
      `<p>${counts.modified} activities modified · ${counts.added} added · ${counts.removed} removed</p>`,
      budgetDelta !== 0 ? `<p>Budget delta: <strong>${fmt$(Math.abs(budgetDelta))}</strong> ${budgetDelta > 0 ? "increase" : "decrease"}</p>` : "",
      criticalSlipped.length > 0 ? `<p>⚠️ ${criticalSlipped.length} critical-path activities slipped.</p>` : "",
      hasCritical ? `<p>⚠️ <strong>Critical-severity changes (≥25% variance)</strong> — formal change control required.</p>` : "<p>No critical-severity changes detected.</p>",
    ].filter(Boolean).join("\n");
    try {
      // Post to first matched project
      const projectId = selectedProjectA || selectedProjectB;
      if (projectId) {
        await fetch(`${API_BASE}/api/projects/${projectId}/intel-notes`, {
          method: "POST",
          headers: { ...apiHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({ title, body: lines, noteType: "observation", industry: "project-controls", tags: ["baseline-comparison","schedule","auto-generated"] }),
        });
      }
      setIntelNoteCreated(true);
    } catch { /* silent */ }
  }

  async function feedToDocIntel() {
    const fileSources = sources.filter(s => s.file && (s.id === selectedA || s.id === selectedB));
    if (fileSources.length === 0) { setError("No uploaded files to feed — DB baselines are already stored in the project."); return; }
    setFeedingDocIntel(true);
    try {
      for (const src of fileSources) {
        if (!src.file) continue;
        const bytes = new Uint8Array(await src.file.arrayBuffer());
        let binary = ""; for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
        await fetch(`${API_BASE}/api/documents/parse-universal`, {
          method: "POST",
          headers: { ...apiHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({ filename: src.file.name, mimeType: src.file.type || "application/octet-stream", content: btoa(binary) }),
        });
      }
      setDocIntelFed(true);
    } catch (e: any) { setError(`Document Intelligence feed failed: ${e.message}`); }
    finally { setFeedingDocIntel(false); }
  }

  // ── Comparison runner ──────────────────────────────────────────────────────

  const runComparison = () => {
    const a = sources.find(s => s.id === selectedA);
    const b = sources.find(s => s.id === selectedB);
    if (!a || !b) { setError("Select two baselines to compare."); return; }
    if (a.id === b.id) { setError("Select two different baselines."); return; }
    if (a.rows.length === 0 && a.type === "db") { setError("Baseline A has no activity rows — upload a schedule file to provide activity data."); return; }
    if (b.rows.length === 0 && b.type === "db") { setError("Baseline B has no activity rows — upload a schedule file to provide activity data."); return; }
    setError(null); setIntelNoteCreated(false); setDocIntelFed(false);
    const items = diffBaselines(a, b);
    setDiffItems(items);
    setExpandedIds(new Set());
    setActiveTab("diff");
    const c = { added: items.filter(d => d.changeType === "added").length, removed: items.filter(d => d.changeType === "removed").length, modified: items.filter(d => d.changeType === "modified").length };
    autoPostIntelNote(a, b, items, c, b.summary.totalBudget - a.summary.totalBudget);
  };

  const toggleExpand = (id: string) => setExpandedIds(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });

  // ── Derived ────────────────────────────────────────────────────────────────

  const sourceA = sources.find(s => s.id === selectedA);
  const sourceB = sources.find(s => s.id === selectedB);

  const filtered = diffItems?.filter(d => {
    if (!showUnchanged && d.changeType === "unchanged") return false;
    return filter === "all" || d.changeType === filter;
  }) ?? [];

  const counts = useMemo(() => ({
    added:    diffItems?.filter(d => d.changeType === "added").length ?? 0,
    removed:  diffItems?.filter(d => d.changeType === "removed").length ?? 0,
    modified: diffItems?.filter(d => d.changeType === "modified").length ?? 0,
  }), [diffItems]);

  const budgetDelta = sourceA && sourceB ? sourceB.summary.totalBudget - sourceA.summary.totalBudget : 0;
  const hasCritical = diffItems?.some(d => d.fields.some(f => f.severity === "critical")) ?? false;

  // ── Schedule Slippage Analysis ─────────────────────────────────────────────
  const slippageAnalysis = useMemo(() => {
    if (!diffItems) return null;
    const slipped = diffItems.filter(d => d.changeType === "modified" && (d.slippageDays ?? 0) > 0);
    const advanced = diffItems.filter(d => d.changeType === "modified" && (d.slippageDays ?? 0) < 0);
    const criticalSlipped = slipped.filter(d => d.isCritical);
    const maxSlippage = slipped.reduce((m, d) => Math.max(m, d.slippageDays ?? 0), 0);
    const avgSlippage = slipped.length ? slipped.reduce((s, d) => s + (d.slippageDays ?? 0), 0) / slipped.length : 0;

    // WBS-level rollup
    const wbsMap: Record<string, { slipCount: number; totalDays: number; budget: number }> = {};
    for (const d of diffItems.filter(d => d.changeType !== "unchanged")) {
      const wbs = d.wbs || "Unassigned";
      if (!wbsMap[wbs]) wbsMap[wbs] = { slipCount: 0, totalDays: 0, budget: 0 };
      if ((d.slippageDays ?? 0) > 0) { wbsMap[wbs].slipCount++; wbsMap[wbs].totalDays += d.slippageDays ?? 0; }
      const bf = d.fields.find(f => f.field === "budget"); if (bf?.delta) wbsMap[wbs].budget += bf.delta ?? 0;
    }
    const wbsData = Object.entries(wbsMap)
      .map(([wbs, d]) => ({ wbs, ...d }))
      .sort((a, b) => b.totalDays - a.totalDays)
      .slice(0, 12);

    // Top slipped activities
    const topSlipped = [...slipped].sort((a, b) => (b.slippageDays ?? 0) - (a.slippageDays ?? 0)).slice(0, 10);

    return { slipped, advanced, criticalSlipped, maxSlippage, avgSlippage, wbsData, topSlipped };
  }, [diffItems]);

  // ── DCMA Health Proxy ──────────────────────────────────────────────────────
  const dcmaAnalysis = useMemo(() => {
    if (!sourceA || !sourceB || !diffItems) return null;
    const scoreMetric = (rows: ParsedRow[], label: string, valueFn: (rows: ParsedRow[]) => number): { label: string; a: number; b: number; delta: number } => {
      const va = valueFn(sourceA.rows); const vb = valueFn(sourceB.rows);
      return { label, a: Math.round(va * 10) / 10, b: Math.round(vb * 10) / 10, delta: Math.round((vb - va) * 10) / 10 };
    };
    const metrics = [
      scoreMetric([], "Missing Dates (%)",
        rows => rows.length ? rows.filter(r => !r.startDate || !r.finishDate).length / rows.length * 100 : 0),
      scoreMetric([], "No-Duration Activities (%)",
        rows => rows.length ? rows.filter(r => !r.duration || r.duration === 0).length / rows.length * 100 : 0),
      scoreMetric([], "High Float Activities (>44d est %)",
        rows => rows.length ? rows.filter(r => (r.duration ?? 0) > 44).length / rows.length * 100 : 0),
      scoreMetric([], "Incomplete (% complete < 100)",
        rows => rows.length ? rows.filter(r => (r.percentComplete ?? 0) < 100).length / rows.length * 100 : 0),
      scoreMetric([], "Critical Activities (%)",
        rows => rows.length ? rows.filter(r => r.isCritical).length / rows.length * 100 : 0),
      scoreMetric([], "Activities with Resources (%)",
        rows => rows.length ? rows.filter(r => r.resources && r.resources.trim()).length / rows.length * 100 : 0),
    ];

    // Simple health score: fewer missing dates/durations = better
    const healthA = Math.max(0, 100 - (metrics[0].a * 0.4) - (metrics[1].a * 0.3) - (metrics[2].a * 0.1));
    const healthB = Math.max(0, 100 - (metrics[0].b * 0.4) - (metrics[1].b * 0.3) - (metrics[2].b * 0.1));
    return { metrics, healthA: Math.round(healthA), healthB: Math.round(healthB), healthDelta: Math.round(healthB - healthA) };
  }, [sourceA, sourceB, diffItems]);

  // ── EVM Proxy ─────────────────────────────────────────────────────────────
  const evmAnalysis = useMemo(() => {
    if (!sourceA || !sourceB || !diffItems) return null;
    const calcEVM = (rows: ParsedRow[]) => {
      const bac = rows.reduce((s, r) => s + (r.budget ?? 0), 0);
      const ac  = rows.reduce((s, r) => s + (r.actualCost ?? 0), 0);
      const ev  = rows.reduce((s, r) => s + ((r.percentComplete ?? 0) / 100) * (r.budget ?? 0), 0);
      const pv  = rows.reduce((s, r) => s + (r.budget ?? 0) * 0.5, 0); // rough midpoint PV
      const spi = pv > 0 ? ev / pv : 1;
      const cpi = ac > 0 ? ev / ac : 1;
      const eac = cpi > 0 ? bac / cpi : bac;
      const sv  = ev - pv;
      const cv  = ev - ac;
      return { bac, ac, ev, pv, spi, cpi, eac, sv, cv };
    };
    const evmA = calcEVM(sourceA.rows);
    const evmB = calcEVM(sourceB.rows);
    return { a: evmA, b: evmB };
  }, [sourceA, sourceB, diffItems]);

  // ── Charts ─────────────────────────────────────────────────────────────────
  const overviewData = sourceA && sourceB ? [
    { label: "Activities",   a: sourceA.summary.totalActivities,      b: sourceB.summary.totalActivities },
    { label: "Budget ($k)",  a: sourceA.summary.totalBudget / 1000,   b: sourceB.summary.totalBudget / 1000 },
    { label: "Actual ($k)",  a: sourceA.summary.totalActualCost / 1000, b: sourceB.summary.totalActualCost / 1000 },
    { label: "% Complete",   a: sourceA.summary.avgPercent,           b: sourceB.summary.avgPercent },
    { label: "Critical",     a: sourceA.summary.criticalCount,        b: sourceB.summary.criticalCount },
    { label: "Late",         a: sourceA.summary.lateCount,            b: sourceB.summary.lateCount },
  ] : [];

  const radarData = diffItems ? [
    { axis: "Added",      value: Math.min(100, counts.added * 2) },
    { axis: "Removed",    value: Math.min(100, counts.removed * 2) },
    { axis: "Modified",   value: Math.min(100, counts.modified) },
    { axis: "Slippage",   value: Math.min(100, (slippageAnalysis?.slipped.length ?? 0) * 3) },
    { axis: "Critical Δ", value: Math.min(100, (slippageAnalysis?.criticalSlipped.length ?? 0) * 10) },
    { axis: "Cost Δ",     value: Math.min(100, Math.abs(budgetDelta) / Math.max(1, sourceA?.summary.totalBudget ?? 1) * 100) },
  ] : [];

  const exportCSV = () => {
    if (!diffItems || !sourceA || !sourceB) return;
    const rows = [`"Activity ID","Activity Name","WBS","Change Type","Slippage Days","Critical","Field","${sourceA.name}","${sourceB.name}","Delta","% Change","Severity"`];
    for (const item of diffItems) {
      if (item.changeType === "unchanged") continue;
      if (item.fields.length === 0)
        rows.push(`"${item.id}","${item.name}","${item.wbs ?? ""}","${item.changeType}","${item.slippageDays ?? 0}","${item.isCritical ? "Yes" : "No"}","(all)","","","","",""`);
      else for (const f of item.fields)
        rows.push(`"${item.id}","${item.name}","${item.wbs ?? ""}","${item.changeType}","${item.slippageDays ?? 0}","${item.isCritical ? "Yes" : "No"}","${f.label}","${f.before ?? ""}","${f.after ?? ""}","${f.delta ?? ""}","${f.pctChange?.toFixed(1) ?? ""}","${f.severity}"`);
    }
    const blob = new Blob([rows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a");
    a.href = url; a.download = "baseline-comparison.csv"; a.click(); URL.revokeObjectURL(url);
  };

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">

        {/* Header */}
        <div className="flex items-start gap-4 justify-between flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center flex-shrink-0">
              <ArrowRightLeft className="w-5 h-5 text-orange-400" />
            </div>
            <div>
              <h1 className="text-xl font-display font-bold">Baseline Compare</h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Cross-project schedule intelligence · activity diff · slippage · DCMA · EVM
              </p>
            </div>
          </div>
          <Link href="/baselines">
            <a className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border/50 text-xs text-muted-foreground hover:text-primary hover:border-primary/30 transition-colors">
              <Layers className="w-3.5 h-3.5" /> Baseline Registry
            </a>
          </Link>
        </div>

        {/* Format guide */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { icon: <Database className="w-3.5 h-3.5 text-primary" />,            title: "DB Baseline",  desc: "Saved project baselines",       col: "border-primary/20 bg-primary/5" },
            { icon: <Table2 className="w-3.5 h-3.5 text-green-400" />,            title: "CSV",          desc: "P6 / MS Project exports",       col: "border-green-400/20 bg-green-400/5" },
            { icon: <FileBadge className="w-3.5 h-3.5 text-blue-400" />,          title: "XER",          desc: "Primavera P6 native",            col: "border-blue-400/20 bg-blue-400/5" },
            { icon: <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />, title: "XLSX / PDF",   desc: "Excel or PDF schedule reports",  col: "border-emerald-400/20 bg-emerald-400/5" },
          ].map(f => (
            <div key={f.title} className={`flex items-center gap-2.5 p-2.5 rounded-xl border ${f.col}`}>
              {f.icon}<div><div className="text-xs font-bold">{f.title}</div><div className="text-[10px] text-muted-foreground">{f.desc}</div></div>
            </div>
          ))}
        </div>

        {/* Project selectors for DB baselines */}
        {!loadingDb && projects.length > 0 && (
          <div className="bg-card border border-border/50 rounded-xl p-4 space-y-3">
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5" /> Load Baselines from Projects
            </h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-[10px] text-blue-400 font-semibold uppercase tracking-wider">Project A (Baseline)</label>
                <select value={selectedProjectA} onChange={e => setSelectedProjectA(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-background border border-border/50 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50">
                  <option value="">— select project —</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                {selectedProjectA && projectBaselines[Number(selectedProjectA)] && (
                  <div className="text-[10px] text-muted-foreground">
                    {projectBaselines[Number(selectedProjectA)].length} baseline{projectBaselines[Number(selectedProjectA)].length !== 1 ? "s" : ""} loaded
                  </div>
                )}
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] text-green-400 font-semibold uppercase tracking-wider">Project B (Comparison)</label>
                <select value={selectedProjectB} onChange={e => setSelectedProjectB(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-background border border-border/50 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50">
                  <option value="">— select project —</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                {selectedProjectB && projectBaselines[Number(selectedProjectB)] && (
                  <div className="text-[10px] text-muted-foreground">
                    {projectBaselines[Number(selectedProjectB)].length} baseline{projectBaselines[Number(selectedProjectB)].length !== 1 ? "s" : ""} loaded
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* File upload zone */}
        <div
          className={`border-2 border-dashed rounded-xl p-6 text-center transition-all cursor-pointer
            ${dragging ? "border-orange-400 bg-orange-400/5" : "border-border/50 hover:border-orange-400/40"}`}
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={e => { e.preventDefault(); setDragging(false); handleFiles(e.dataTransfer.files); }}
          onClick={() => fileInputRef.current?.click()}
        >
          <input ref={fileInputRef} type="file" multiple accept=".csv,.xer,.xlsx,.xls,.pdf" className="hidden"
            onChange={e => e.target.files && handleFiles(e.target.files)} />
          {loadingFile ? (
            <div className="flex flex-col items-center gap-2 text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin text-orange-400" /><span className="text-xs">Parsing schedule files…</span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1.5">
              <Upload className={`w-6 h-6 ${dragging ? "text-orange-400" : "text-muted-foreground"}`} />
              <p className="text-xs text-muted-foreground">
                <span className="text-foreground font-medium">Upload schedule files</span> or drag & drop · CSV, XER, XLSX, PDF
              </p>
              <p className="text-[10px] text-muted-foreground">Parsing is 100% local — files can be sent to Document Intelligence after comparison</p>
            </div>
          )}
        </div>

        {/* Available sources */}
        {sources.length > 0 && (
          <div className="space-y-2">
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Available Baselines</h2>
            <div className="space-y-1.5">
              {sources.map(s => (
                <div key={s.id} className={`flex items-center gap-3 p-3 rounded-xl border bg-card ${s.parseError ? "border-red-400/30" : "border-border/50"}`}>
                  {fileIcon(s.type)}
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">{s.name}</div>
                    {s.parseError ? (
                      <div className="text-xs text-red-400">{s.parseError}</div>
                    ) : (
                      <div className="text-xs text-muted-foreground">
                        {s.type === "db"
                          ? "DB baseline — pair with a file for activity-level comparison"
                          : `${s.summary.totalActivities} activities · ${fmt$(s.summary.totalBudget)} budget · ${fmtPct(s.summary.avgPercent)} complete · ${s.summary.criticalCount} critical`}
                      </div>
                    )}
                  </div>
                  {s.type !== "db" && (
                    <button onClick={() => removeSource(s.id)} className="text-muted-foreground hover:text-red-400 transition-colors">
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Comparison selector */}
        {sources.length >= 2 && (
          <div className="bg-card border border-border/50 rounded-xl p-4 space-y-4">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <GitCompare className="w-4 h-4 text-orange-400" /> Select Baselines to Compare
            </h2>
            <div className="grid sm:grid-cols-2 gap-4">
              {[
                { label: "Baseline A — From (Earlier)", value: selectedA, set: setSelectedA, color: "text-blue-400" },
                { label: "Baseline B — To (Later/Revised)", value: selectedB, set: setSelectedB, color: "text-green-400" },
              ].map(s => (
                <div key={s.label} className="space-y-1.5">
                  <label className={`text-xs font-semibold ${s.color}`}>{s.label}</label>
                  <select value={s.value} onChange={e => s.set(e.target.value)}
                    className="w-full bg-background border border-border/50 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50">
                    <option value="">— choose baseline —</option>
                    {sources.map(src => <option key={src.id} value={src.id}>{src.name}</option>)}
                  </select>
                </div>
              ))}
            </div>
            <button onClick={runComparison}
              disabled={!selectedA || !selectedB || selectedA === selectedB}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-500 text-white text-sm font-bold hover:bg-orange-600 disabled:opacity-40 disabled:cursor-not-allowed transition-all">
              <GitCompare className="w-4 h-4" /> Run Full Comparison
            </button>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-3 p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-sm text-red-400">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" /> {error}
            <button onClick={() => setError(null)} className="ml-auto"><X className="w-3.5 h-3.5" /></button>
          </div>
        )}

        {/* ── Results ─────────────────────────────────────────────────────── */}
        {diffItems !== null && sourceA && sourceB && (
          <div className="space-y-5">

            {/* KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { icon: <Hash className="w-4 h-4 text-yellow-400" />,         label: "Modified",   value: counts.modified, sub: "activities changed",         col: "border-yellow-400/20 bg-yellow-400/5" },
                { icon: <Flag className="w-4 h-4 text-green-400" />,           label: "Added",      value: counts.added,    sub: "new activities",              col: "border-green-400/20 bg-green-400/5" },
                { icon: <X className="w-4 h-4 text-red-400" />,                label: "Removed",    value: counts.removed,  sub: "deleted activities",          col: "border-red-400/20 bg-red-400/5" },
                { icon: <DollarSign className="w-4 h-4 text-primary" />,       label: "Budget Δ",   value: fmt$(Math.abs(budgetDelta)), sub: budgetDelta >= 0 ? "increase" : "decrease", col: "border-primary/20 bg-primary/5" },
                { icon: <Activity className="w-4 h-4 text-orange-400" />,      label: "Slipped",    value: slippageAnalysis?.slipped.length ?? 0, sub: "activities late", col: "border-orange-400/20 bg-orange-400/5" },
                { icon: <Target className="w-4 h-4 text-red-400" />,           label: "Critical Δ", value: slippageAnalysis?.criticalSlipped.length ?? 0, sub: "critical path slipped", col: "border-red-400/20 bg-red-400/5" },
                { icon: <Clock className="w-4 h-4 text-purple-400" />,         label: "Max Slip",   value: `${Math.round(slippageAnalysis?.maxSlippage ?? 0)}d`, sub: "longest single delay", col: "border-purple-400/20 bg-purple-400/5" },
                { icon: <TrendingUp className="w-4 h-4 text-cyan-400" />,      label: "Avg Slip",   value: `${Math.round(slippageAnalysis?.avgSlippage ?? 0)}d`, sub: "average per slipped act.", col: "border-cyan-400/20 bg-cyan-400/5" },
              ].map(k => (
                <div key={k.label} className={`p-3 rounded-xl border ${k.col}`}>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">{k.icon} {k.label}</div>
                  <div className="text-xl font-display font-bold mt-1">{k.value}</div>
                  <div className="text-[10px] text-muted-foreground">{k.sub}</div>
                </div>
              ))}
            </div>

            {/* Overview charts */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="bg-card border border-border/50 rounded-xl p-4">
                <h3 className="text-xs font-semibold text-muted-foreground mb-3 flex items-center gap-1.5"><BarChart3 className="w-3.5 h-3.5" /> Baseline Overview — A vs B</h3>
                <ResponsiveContainer width="100%" height={160}>
                  <BarChart data={overviewData} margin={{ left: -20, right: 8, top: 4, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="label" tick={{ fontSize: 9, fill: "#94a3b8" }} />
                    <YAxis tick={{ fontSize: 9, fill: "#94a3b8" }} />
                    <Tooltip contentStyle={TT} />
                    <Legend wrapperStyle={{ fontSize: 10 }} />
                    <Bar dataKey="a" name="Baseline A" fill="#60a5fa" radius={[3,3,0,0]} />
                    <Bar dataKey="b" name="Baseline B" fill="#34d399" radius={[3,3,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="bg-card border border-border/50 rounded-xl p-4">
                <h3 className="text-xs font-semibold text-muted-foreground mb-3 flex items-center gap-1.5"><Network className="w-3.5 h-3.5" /> Change Pressure Radar</h3>
                <ResponsiveContainer width="100%" height={160}>
                  <RadarChart data={radarData} cx="50%" cy="50%" outerRadius={60}>
                    <PolarGrid stroke="#1e293b" />
                    <PolarAngleAxis dataKey="axis" tick={{ fontSize: 9, fill: "#94a3b8" }} />
                    <PolarRadiusAxis tick={false} />
                    <Radar dataKey="value" stroke="#f97316" fill="#f97316" fillOpacity={0.2} strokeWidth={2} />
                    <Tooltip contentStyle={TT} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Intelligence Layer */}
            <div className="bg-card border border-orange-400/30 rounded-xl overflow-hidden">
              <div className="flex items-center gap-2 px-5 py-3 border-b border-orange-400/20 bg-orange-400/5">
                <Zap className="w-4 h-4 text-orange-400" />
                <span className="text-sm font-bold text-orange-300">Intelligence Layer</span>
                <span className="text-[10px] text-muted-foreground ml-1">— findings flow into your project automatically</span>
              </div>
              <div className="p-4 grid sm:grid-cols-2 gap-3">
                <div className={`flex items-start gap-3 p-3 rounded-xl border transition-all ${intelNoteCreated ? "border-green-400/30 bg-green-400/5" : "border-border/40 bg-background/50"}`}>
                  <NotebookPen className={`w-4 h-4 mt-0.5 flex-shrink-0 ${intelNoteCreated ? "text-green-400" : "text-muted-foreground"}`} />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold flex items-center gap-1.5">Intelligence Notebook {intelNoteCreated && <span className="text-[10px] text-green-400 font-bold">✓ Saved</span>}</div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{intelNoteCreated ? "Comparison summary auto-saved as an intel note." : "Saving intel note…"}</p>
                  </div>
                </div>
                <div className={`flex items-start gap-3 p-3 rounded-xl border transition-all ${docIntelFed ? "border-green-400/30 bg-green-400/5" : "border-border/40 bg-background/50"}`}>
                  <FileSearch className={`w-4 h-4 mt-0.5 flex-shrink-0 ${docIntelFed ? "text-green-400" : "text-muted-foreground"}`} />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold flex items-center gap-1.5">Document Intelligence {docIntelFed && <span className="text-[10px] text-green-400 font-bold">✓ Fed</span>}</div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{docIntelFed ? "Files added to Knowledge Bank." : "Send uploaded files to the Knowledge Bank for AI analysis."}</p>
                  </div>
                  {!docIntelFed && (
                    <button onClick={feedToDocIntel} disabled={feedingDocIntel || !sources.some(s => s.file && (s.id === selectedA || s.id === selectedB))}
                      className="flex-shrink-0 flex items-center gap-1 text-[10px] px-2.5 py-1 rounded-lg bg-orange-500/20 text-orange-300 hover:bg-orange-500/30 font-semibold disabled:opacity-40 transition-all">
                      {feedingDocIntel ? <Loader2 className="w-3 h-3 animate-spin" /> : <ArrowRight className="w-3 h-3" />}
                      {feedingDocIntel ? "Feeding…" : "Feed"}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Analysis tabs */}
            <div className="flex gap-1 p-1 rounded-xl bg-card border border-border/50 flex-wrap">
              {(["diff", "slippage", "wbs", "dcma", "evm"] as const).map(tab => (
                <button key={tab} onClick={() => setActiveTab(tab)}
                  className={`flex-1 py-2 px-2 rounded-lg text-xs font-semibold capitalize transition-colors ${activeTab === tab ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                  {tab === "diff" ? `Activity Diff (${counts.added + counts.removed + counts.modified})` :
                   tab === "slippage" ? `Slippage (${slippageAnalysis?.slipped.length ?? 0})` :
                   tab === "wbs" ? "WBS Rollup" :
                   tab === "dcma" ? "DCMA Health" :
                   "EVM Metrics"}
                </button>
              ))}
            </div>

            {/* ── DIFF TAB ───────────────────────────────────────────────── */}
            {activeTab === "diff" && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2 items-center justify-between">
                  <div className="flex gap-2 flex-wrap">
                    {(["all", "added", "removed", "modified"] as const).map(f => (
                      <button key={f} onClick={() => setFilter(f)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border capitalize transition-all
                          ${filter === f ? "bg-primary text-primary-foreground border-primary" : "border-border/50 text-muted-foreground hover:border-primary/40"}`}>
                        {f} {f !== "all" ? `(${counts[f as keyof typeof counts] ?? 0})` : `(${counts.added + counts.removed + counts.modified})`}
                      </button>
                    ))}
                    <button onClick={() => setShowUnchanged(v => !v)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-border/50 text-muted-foreground hover:border-primary/40 transition-all">
                      {showUnchanged ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {showUnchanged ? "Hide Unchanged" : "Show Unchanged"}
                    </button>
                  </div>
                  <button onClick={exportCSV}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-orange-400/30 text-orange-400 hover:bg-orange-400/10 transition-all">
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                </div>

                {filtered.length === 0 ? (
                  <div className="p-8 text-center text-muted-foreground text-sm bg-card border border-border/50 rounded-xl">
                    <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-green-400" />No changes found with the current filter.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {filtered.map(item => {
                      const badge = CHANGE_BADGE[item.changeType];
                      const isExpanded = expandedIds.has(item.id);
                      const maxSev = item.fields.reduce((max, f) => {
                        const order = { critical: 3, major: 2, minor: 1, none: 0 };
                        return order[f.severity] > order[max] ? f.severity : max;
                      }, "none" as FieldDiff["severity"]);
                      const sc = SEV[maxSev];
                      return (
                        <div key={item.id} className={`bg-card border rounded-xl overflow-hidden
                          ${item.changeType === "added" ? "border-green-400/20" : item.changeType === "removed" ? "border-red-400/20" :
                            maxSev === "critical" ? "border-red-400/20" : maxSev === "major" ? "border-yellow-400/20" : "border-border/50"}`}>
                          <button className="w-full flex items-center gap-3 p-3 text-left hover:bg-white/3 transition-colors" onClick={() => toggleExpand(item.id)}>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded border flex-shrink-0 ${badge.text} ${badge.bg} ${badge.border}`}>{badge.label}</span>
                            <span className="text-xs font-mono text-muted-foreground flex-shrink-0">{item.id}</span>
                            <span className="text-sm font-medium flex-1 truncate">{item.name}</span>
                            {item.wbs && <span className="text-[10px] font-mono text-muted-foreground/50 hidden sm:block flex-shrink-0">{item.wbs}</span>}
                            {item.isCritical && <span className="text-[10px] font-bold text-red-400 flex-shrink-0 hidden sm:block">CRIT</span>}
                            {(item.slippageDays ?? 0) > 0 && (
                              <span className="text-[10px] font-mono text-orange-400 flex-shrink-0 hidden sm:block">+{item.slippageDays}d slip</span>
                            )}
                            {(item.slippageDays ?? 0) < 0 && (
                              <span className="text-[10px] font-mono text-green-400 flex-shrink-0 hidden sm:block">{item.slippageDays}d adv</span>
                            )}
                            {item.fields.length > 0 && (
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded border flex-shrink-0 hidden sm:block ${sc.text} ${sc.bg} ${sc.border}`}>
                                {maxSev.toUpperCase()} · {item.fields.length}
                              </span>
                            )}
                            {isExpanded ? <ChevronUp className="w-4 h-4 text-muted-foreground flex-shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground flex-shrink-0" />}
                          </button>
                          {isExpanded && (
                            <div className="border-t border-border/30 p-3 space-y-1.5">
                              {item.changeType === "added" && <p className="text-xs text-green-400 px-2">Added in Baseline B — activity not present in Baseline A.</p>}
                              {item.changeType === "removed" && <p className="text-xs text-red-400 px-2">Removed — present in Baseline A but not Baseline B. Descope requires formal change control.</p>}
                              {item.fields.map((f, i) => {
                                const sc2 = SEV[f.severity]; const isNum = typeof f.before === "number" || typeof f.after === "number";
                                const delta = f.delta ?? 0; const pct = f.pctChange ?? 0;
                                return (
                                  <div key={i} className={`flex items-center gap-3 px-3 py-2 rounded-lg border ${sc2.border} ${sc2.bg}`}>
                                    <span className="text-xs text-muted-foreground w-32 flex-shrink-0">{f.label}</span>
                                    <span className="text-xs font-mono text-blue-300 flex-1 truncate">{String(f.before ?? "—")}</span>
                                    <span className="text-muted-foreground text-xs flex-shrink-0">→</span>
                                    <span className="text-xs font-mono text-green-300 flex-1 truncate">{String(f.after ?? "—")}</span>
                                    {isNum && f.severity !== "none" && (
                                      <span className={`text-[10px] font-mono flex-shrink-0 flex items-center gap-0.5 ${delta >= 0 ? "text-yellow-300" : "text-green-300"}`}>
                                        {delta >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                                        {pct >= 0 ? "+" : ""}{fmtPct(pct)}
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ── SLIPPAGE TAB ────────────────────────────────────────────── */}
            {activeTab === "slippage" && slippageAnalysis && (
              <div className="space-y-4">
                {slippageAnalysis.criticalSlipped.length > 0 && (
                  <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/5 flex items-start gap-3">
                    <ShieldAlert className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-red-300">Critical Path Impact Detected</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {slippageAnalysis.criticalSlipped.length} critical-path activit{slippageAnalysis.criticalSlipped.length !== 1 ? "ies have" : "y has"} slipped.
                        Maximum slippage: <span className="text-red-300 font-bold">{Math.max(...slippageAnalysis.criticalSlipped.map(d => d.slippageDays ?? 0))} calendar days</span>.
                        Formal schedule recovery plan and revised baseline required under DOE 413.3B.
                      </p>
                    </div>
                  </div>
                )}

                {/* Top slippage chart */}
                {slippageAnalysis.topSlipped.length > 0 && (
                  <div className="bg-card border border-border/50 rounded-xl p-5">
                    <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
                      <TrendingDown className="w-4 h-4 text-orange-400" /> Top Slipped Activities (calendar days)
                    </h3>
                    <ResponsiveContainer width="100%" height={slippageAnalysis.topSlipped.length * 32 + 40}>
                      <BarChart data={slippageAnalysis.topSlipped.map(d => ({ name: d.name.slice(0, 30), days: d.slippageDays ?? 0, critical: d.isCritical }))}
                        layout="vertical" margin={{ left: 10, right: 60, top: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                        <XAxis type="number" tick={{ fontSize: 10, fill: "#94a3b8" }} label={{ value: "Days Slipped", position: "insideBottom", fill: "#64748b", fontSize: 10 }} />
                        <YAxis type="category" dataKey="name" tick={{ fontSize: 9, fill: "#94a3b8" }} width={160} />
                        <Tooltip contentStyle={TT} formatter={(v: any) => [`${v}d`, "Slippage"]} />
                        <Bar dataKey="days" radius={[0, 4, 4, 0]} barSize={14}>
                          {slippageAnalysis.topSlipped.map((item, i) => (
                            <Cell key={i} fill={item.isCritical ? "#ef4444" : "#f97316"} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                    <div className="flex items-center gap-4 mt-3 text-[10px] text-muted-foreground">
                      <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-sm bg-red-500" /> Critical path</div>
                      <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-sm bg-orange-500" /> Non-critical</div>
                    </div>
                  </div>
                )}

                {slippageAnalysis.slipped.length === 0 ? (
                  <div className="p-8 text-center text-muted-foreground bg-card border border-border/50 rounded-xl">
                    <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-green-400" />
                    <p className="text-sm">No finish date slippage detected between the two baselines.</p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {slippageAnalysis.slipped.map(item => (
                      <div key={item.id} className={`flex items-center gap-3 p-3 rounded-xl border bg-card ${item.isCritical ? "border-red-400/25" : "border-orange-400/20"}`}>
                        {item.isCritical && <span className="text-[9px] font-bold text-red-400 bg-red-400/10 border border-red-400/30 px-1.5 py-0.5 rounded flex-shrink-0">CRIT</span>}
                        <span className="text-xs font-mono text-muted-foreground flex-shrink-0 hidden sm:block">{item.id}</span>
                        <span className="text-xs font-medium flex-1 truncate">{item.name}</span>
                        {item.wbs && <span className="text-[10px] font-mono text-muted-foreground/50 hidden sm:block flex-shrink-0">{item.wbs}</span>}
                        <span className={`text-xs font-mono font-bold flex-shrink-0 ${item.isCritical ? "text-red-400" : "text-orange-400"}`}>
                          +{item.slippageDays}d
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ── WBS ROLLUP TAB ──────────────────────────────────────────── */}
            {activeTab === "wbs" && slippageAnalysis && (
              <div className="space-y-4">
                <p className="text-xs text-muted-foreground">WBS-level rollup of change activity, slippage, and budget delta. Identify which work packages are driving the most variance.</p>
                {slippageAnalysis.wbsData.length === 0 ? (
                  <div className="p-8 text-center text-muted-foreground text-sm bg-card border border-border/50 rounded-xl">
                    No WBS codes found in the schedule data. Add WBS codes to activity records for rollup analysis.
                  </div>
                ) : (
                  <>
                    <div className="bg-card border border-border/50 rounded-xl p-5">
                      <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
                        <BarChart3 className="w-4 h-4 text-primary" /> Schedule Slippage by WBS (total days)
                      </h3>
                      <ResponsiveContainer width="100%" height={slippageAnalysis.wbsData.length * 32 + 40}>
                        <BarChart data={slippageAnalysis.wbsData} layout="vertical" margin={{ left: 10, right: 60, top: 0, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                          <XAxis type="number" tick={{ fontSize: 10, fill: "#94a3b8" }} />
                          <YAxis type="category" dataKey="wbs" tick={{ fontSize: 9, fill: "#94a3b8" }} width={120} />
                          <Tooltip contentStyle={TT} />
                          <Bar dataKey="totalDays" name="Total days slipped" fill="#f97316" radius={[0, 4, 4, 0]} barSize={14} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="bg-card border border-border/50 rounded-xl overflow-hidden">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-border/50 bg-background/50">
                            <th className="text-left px-4 py-3 font-semibold text-muted-foreground">WBS</th>
                            <th className="text-right px-4 py-3 font-semibold text-muted-foreground">Changed Acts</th>
                            <th className="text-right px-4 py-3 font-semibold text-muted-foreground">Total Slip (d)</th>
                            <th className="text-right px-4 py-3 font-semibold text-muted-foreground">Budget Δ</th>
                          </tr>
                        </thead>
                        <tbody>
                          {slippageAnalysis.wbsData.map((row, i) => (
                            <tr key={i} className="border-b border-border/20 hover:bg-white/2">
                              <td className="px-4 py-2.5 font-mono">{row.wbs}</td>
                              <td className="px-4 py-2.5 text-right font-mono">{row.slipCount}</td>
                              <td className={`px-4 py-2.5 text-right font-mono font-bold ${row.totalDays > 0 ? "text-orange-400" : "text-zinc-500"}`}>
                                {row.totalDays > 0 ? `+${row.totalDays}d` : "—"}
                              </td>
                              <td className={`px-4 py-2.5 text-right font-mono font-bold ${row.budget > 0 ? "text-red-400" : row.budget < 0 ? "text-green-400" : "text-zinc-500"}`}>
                                {row.budget !== 0 ? fmt$(row.budget) : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* ── DCMA HEALTH TAB ─────────────────────────────────────────── */}
            {activeTab === "dcma" && dcmaAnalysis && (
              <div className="space-y-4">
                <p className="text-xs text-muted-foreground">DCMA-proxy schedule health metrics compared between Baseline A and Baseline B. Lower "problem %" = healthier schedule.</p>

                {/* Health score cards */}
                <div className="grid sm:grid-cols-3 gap-4">
                  {[
                    { label: "Baseline A Health", value: dcmaAnalysis.healthA, color: dcmaAnalysis.healthA >= 70 ? "text-green-400" : dcmaAnalysis.healthA >= 40 ? "text-yellow-400" : "text-red-400" },
                    { label: "Baseline B Health", value: dcmaAnalysis.healthB, color: dcmaAnalysis.healthB >= 70 ? "text-green-400" : dcmaAnalysis.healthB >= 40 ? "text-yellow-400" : "text-red-400" },
                    { label: "Health Δ", value: `${dcmaAnalysis.healthDelta > 0 ? "+" : ""}${dcmaAnalysis.healthDelta}`, color: dcmaAnalysis.healthDelta >= 0 ? "text-green-400" : "text-red-400" },
                  ].map(k => (
                    <div key={k.label} className="bg-card border border-border/50 rounded-xl p-5 text-center">
                      <div className={`text-4xl font-black font-mono ${k.color}`}>{k.value}</div>
                      <div className="text-xs text-muted-foreground mt-1">{k.label}</div>
                    </div>
                  ))}
                </div>

                {/* Metric table */}
                <div className="bg-card border border-border/50 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-border/30 flex items-center gap-2">
                    <Star className="w-4 h-4 text-primary" />
                    <span className="text-sm font-semibold">DCMA-Proxy Health Metrics</span>
                  </div>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border/50 bg-background/50">
                        <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Metric</th>
                        <th className="text-right px-4 py-3 font-semibold text-blue-400">Baseline A</th>
                        <th className="text-right px-4 py-3 font-semibold text-green-400">Baseline B</th>
                        <th className="text-right px-4 py-3 font-semibold text-muted-foreground">Δ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dcmaAnalysis.metrics.map((m, i) => (
                        <tr key={i} className="border-b border-border/20 hover:bg-white/2">
                          <td className="px-4 py-2.5">{m.label}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-blue-300">{m.a.toFixed(1)}%</td>
                          <td className="px-4 py-2.5 text-right font-mono text-green-300">{m.b.toFixed(1)}%</td>
                          <td className={`px-4 py-2.5 text-right font-mono font-bold ${
                            m.delta === 0 ? "text-zinc-500" :
                            // For most metrics, lower = better; for resources %, higher = better
                            m.label.includes("Resources") ? (m.delta > 0 ? "text-green-400" : "text-red-400") :
                            (m.delta < 0 ? "text-green-400" : "text-red-400")
                          }`}>
                            {m.delta > 0 ? "+" : ""}{m.delta.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ── EVM TAB ─────────────────────────────────────────────────── */}
            {activeTab === "evm" && evmAnalysis && (
              <div className="space-y-4">
                <p className="text-xs text-muted-foreground">
                  EVM metrics derived from schedule data. SPI / CPI are proxies computed from % complete, budget, and actual cost fields.
                  For certified EVM, use the Forward Plan Engine with a verified cost-loaded schedule.
                </p>
                <div className="grid sm:grid-cols-2 gap-4">
                  {[
                    { title: "Baseline A (From)", evm: evmAnalysis.a, col: "border-blue-400/20 bg-blue-400/5", color: "text-blue-400" },
                    { title: "Baseline B (To)", evm: evmAnalysis.b, col: "border-green-400/20 bg-green-400/5", color: "text-green-400" },
                  ].map(({ title, evm, col, color }) => (
                    <div key={title} className={`bg-card border rounded-xl p-5 space-y-3 ${col}`}>
                      <h3 className={`text-sm font-bold ${color}`}>{title}</h3>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { label: "BAC", value: fmt$(evm.bac) },
                          { label: "EV",  value: fmt$(evm.ev) },
                          { label: "AC",  value: fmt$(evm.ac) },
                          { label: "EAC", value: fmt$(evm.eac) },
                          { label: "SPI", value: evm.spi.toFixed(2), alert: evm.spi < 0.85 },
                          { label: "CPI", value: evm.cpi.toFixed(2), alert: evm.cpi < 0.85 },
                          { label: "SV",  value: fmt$(evm.sv), alert: evm.sv < 0 },
                          { label: "CV",  value: fmt$(evm.cv), alert: evm.cv < 0 },
                        ].map(k => (
                          <div key={k.label} className="flex justify-between items-center">
                            <span className="text-xs text-muted-foreground">{k.label}</span>
                            <span className={`text-xs font-mono font-bold ${k.alert ? "text-red-400" : "text-foreground"}`}>{k.value}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Delta table */}
                <div className="bg-card border border-border/50 rounded-xl p-5">
                  <h3 className="text-sm font-semibold mb-4">EVM Variance — A → B</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { label: "BAC Δ", value: evmAnalysis.b.bac - evmAnalysis.a.bac, isCurrency: true },
                      { label: "EAC Δ", value: evmAnalysis.b.eac - evmAnalysis.a.eac, isCurrency: true },
                      { label: "SPI Δ", value: evmAnalysis.b.spi - evmAnalysis.a.spi, isCurrency: false },
                      { label: "CPI Δ", value: evmAnalysis.b.cpi - evmAnalysis.a.cpi, isCurrency: false },
                    ].map(k => (
                      <div key={k.label} className={`p-3 rounded-xl border text-center ${
                        k.value === 0 ? "border-border/40" : k.value > 0 ? "border-yellow-400/20 bg-yellow-400/5" : "border-green-400/20 bg-green-400/5"
                      }`}>
                        <div className={`text-lg font-black font-mono ${k.value === 0 ? "text-zinc-500" : k.value > 0 ? "text-yellow-400" : "text-green-400"}`}>
                          {k.isCurrency ? fmt$(k.value) : (k.value > 0 ? "+" : "") + k.value.toFixed(2)}
                        </div>
                        <div className="text-[10px] text-muted-foreground mt-0.5">{k.label}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Intelligence Brief */}
            {diffItems.length > 0 && (
              <div className="bg-card border border-orange-400/20 rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Brain className="w-4 h-4 text-orange-400" />
                  <span className="text-sm font-bold">Comparison Intelligence Brief</span>
                </div>
                <div className="space-y-2 text-xs text-muted-foreground leading-relaxed">
                  {counts.added + counts.removed + counts.modified === 0 && <p className="text-green-400">No differences — baselines are functionally identical for all matched activity IDs.</p>}
                  {counts.modified > 0 && <p><span className="text-yellow-300 font-semibold">{counts.modified} activities modified</span>.{budgetDelta !== 0 && <> Budget {budgetDelta > 0 ? "increased" : "decreased"} by <span className={budgetDelta > 0 ? "text-red-300 font-semibold" : "text-green-300 font-semibold"}>{fmt$(Math.abs(budgetDelta))}</span>.</>}</p>}
                  {counts.added > 0 && <p><span className="text-green-300 font-semibold">{counts.added} activities added</span> — verify scope alignment and confirm WBS codes are approved under a formal Change Order.</p>}
                  {counts.removed > 0 && <p><span className="text-red-300 font-semibold">{counts.removed} activities removed</span> — descope requires formal change control, documentary evidence, and baseline re-approval.</p>}
                  {(slippageAnalysis?.criticalSlipped.length ?? 0) > 0 && <p className="text-red-300 font-semibold flex items-center gap-1.5"><ShieldAlert className="w-3.5 h-3.5" /> {slippageAnalysis!.criticalSlipped.length} critical-path activities slipped — schedule recovery plan required. Maximum slip: {Math.max(...slippageAnalysis!.criticalSlipped.map(d => d.slippageDays ?? 0))} calendar days.</p>}
                  {hasCritical && <p className="text-red-300 font-semibold flex items-center gap-1.5"><ShieldAlert className="w-3.5 h-3.5" /> Critical-severity field changes (≥25% variance in cost or duration) — formal change control and baseline re-approval required per DOE 413.3B and PMI PMBOK.</p>}
                  {evmAnalysis && evmAnalysis.b.spi < 0.85 && <p className="text-yellow-300">Baseline B SPI = {evmAnalysis.b.spi.toFixed(2)} — schedule performance below 0.85 threshold indicates significant schedule risk.</p>}
                  {evmAnalysis && evmAnalysis.b.cpi < 0.85 && <p className="text-yellow-300">Baseline B CPI = {evmAnalysis.b.cpi.toFixed(2)} — cost performance below 0.85 threshold. EAC may significantly exceed BAC.</p>}
                </div>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
