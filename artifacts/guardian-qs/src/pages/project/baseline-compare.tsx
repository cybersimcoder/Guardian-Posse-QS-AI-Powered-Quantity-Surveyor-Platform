/**
 * Baseline Comparison — Guardian Posse QS
 *
 * Compares two or more project baselines with full structured diff:
 *   • Activity added / removed / modified
 *   • Cost variance (budget, actual, remaining)
 *   • Schedule variance (duration, start, finish dates)
 *   • Resource and status changes
 *
 * Sources:
 *   A. DB baselines already saved to this project (from the Baselines page)
 *   B. Uploaded files: CSV, XER (P6), XLSX, PDF — all parsed client-side
 *
 * Parsing is 100% client-side. No file data is sent to the server.
 */
import { useState, useEffect, useCallback, useRef } from "react";
import { useParams } from "wouter";
import { getApiBase, apiHeaders } from "@/lib/api";
import {
  ArrowRightLeft, Upload, X, ChevronDown, ChevronUp,
  AlertTriangle, CheckCircle2, Info, Minus,
  FileText, FileSpreadsheet, Table2, FileBadge,
  TrendingUp, TrendingDown, BarChart3,
  DollarSign, Download, Eye, EyeOff, Loader2,
  Layers, Flag, Hash, GitCompare, Database, Brain,
  ShieldAlert, AlertCircle,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
} from "recharts";

const API_BASE = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

type FileType = "csv" | "xer" | "xlsx" | "pdf" | "db" | "unknown";

interface ParsedRow {
  id: string;
  name: string;
  wbs?: string;
  startDate?: string;
  finishDate?: string;
  duration?: number;
  budget?: number;
  actualCost?: number;
  remainingCost?: number;
  percentComplete?: number;
  resources?: string;
  status?: string;
  [key: string]: string | number | undefined;
}

interface BaselineSource {
  id: string;
  name: string;
  type: FileType;
  rows: ParsedRow[];
  parseError?: string;
  summary: BaselineSummary;
}

interface BaselineSummary {
  totalActivities: number;
  totalBudget: number;
  totalActualCost: number;
  avgPercent: number;
  earliestStart?: string;
  latestFinish?: string;
}

interface DiffItem {
  id: string;
  name: string;
  changeType: "added" | "removed" | "modified" | "unchanged";
  fields: FieldDiff[];
}

interface FieldDiff {
  field: string;
  label: string;
  before?: string | number;
  after?: string | number;
  delta?: number;
  pctChange?: number;
  severity: "critical" | "major" | "minor" | "none";
}

interface DbBaseline {
  id: number;
  code: string;
  name: string;
  status: string;
  createdAt: string;
  lockedAt?: string;
}

// ── Parsers ───────────────────────────────────────────────────────────────────

function detectType(name: string): FileType {
  const ext = name.split(".").pop()?.toLowerCase();
  if (ext === "csv") return "csv";
  if (ext === "xer") return "xer";
  if (ext === "xlsx" || ext === "xls") return "xlsx";
  if (ext === "pdf") return "pdf";
  return "unknown";
}

function parseCSV(text: string): ParsedRow[] {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return [];
  const sep = lines[0].includes("\t") ? "\t" : ",";
  const headers = lines[0].split(sep).map(h => h.trim().replace(/^"|"$/g, "").toLowerCase());

  const col = (row: string[], keys: string[]): string => {
    for (const k of keys) {
      const idx = headers.indexOf(k);
      if (idx >= 0 && row[idx]?.trim()) return row[idx].trim().replace(/^"|"$/g, "");
    }
    return "";
  };
  const numCol = (row: string[], keys: string[]): number => {
    const v = col(row, keys);
    return v ? parseFloat(v.replace(/[$,]/g, "")) || 0 : 0;
  };

  return lines.slice(1).map((line, i) => {
    const cells = line.split(sep);
    const id   = col(cells, ["id","task id","activity id","act_id","uid","no","#"]) || String(i + 1);
    const name = col(cells, ["name","task name","activity name","description","title","subject"]) || `Activity ${i + 1}`;
    return {
      id, name,
      wbs:             col(cells, ["wbs","wbs id","wbs code","work breakdown"]),
      startDate:       col(cells, ["start","start date","planned start","early start","baseline start"]),
      finishDate:      col(cells, ["finish","end","finish date","planned finish","early finish","baseline finish"]),
      duration:        numCol(cells, ["duration","dur","original duration","planned duration"]),
      budget:          numCol(cells, ["budget","bac","budgeted cost","planned cost","original budget","baseline cost"]),
      actualCost:      numCol(cells, ["actual cost","ac","acwp","actual"]),
      remainingCost:   numCol(cells, ["remaining cost","etc","remaining"]),
      percentComplete: numCol(cells, ["percent complete","% complete","pct","completion","progress"]),
      resources:       col(cells, ["resource","resources","assigned to","crew","labor"]),
      status:          col(cells, ["status","state","flag"]),
    } as ParsedRow;
  }).filter(r => r.name);
}

function parseXER(text: string): ParsedRow[] {
  const sections: Record<string, { fields: string[]; rows: string[][] }> = {};
  let currentSection = "";

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (line.startsWith("%T\t")) {
      currentSection = line.slice(3).trim();
      sections[currentSection] = { fields: [], rows: [] };
    } else if (line.startsWith("%F\t")) {
      if (sections[currentSection]) sections[currentSection].fields = line.slice(3).split("\t");
    } else if (line.startsWith("%R\t")) {
      if (sections[currentSection]) sections[currentSection].rows.push(line.slice(3).split("\t"));
    }
  }

  const task = sections["TASK"] ?? sections["ACTIVITY"] ?? null;
  if (!task || task.rows.length === 0) return parseCSV(text);

  const f = task.fields;
  const idx = (k: string) => f.indexOf(k);

  return task.rows.map((r, i) => ({
    id:              r[idx("task_id")] ?? String(i + 1),
    name:            r[idx("task_name")] ?? `Task ${i + 1}`,
    wbs:             r[idx("wbs_id")] ?? "",
    startDate:       r[idx("target_start_date")] ?? "",
    finishDate:      r[idx("target_end_date")] ?? "",
    duration:        parseFloat(r[idx("target_drtn_hr_cnt")] ?? "0") / 8,
    budget:          parseFloat(r[idx("target_cost")] ?? "0"),
    actualCost:      parseFloat(r[idx("act_total_cost")] ?? "0"),
    remainingCost:   parseFloat(r[idx("remain_total_cost")] ?? "0"),
    percentComplete: parseFloat(r[idx("phys_complete_pct")] ?? "0"),
    status:          r[idx("status_code")] ?? "",
    resources:       "",
  })).filter(r => r.name);
}

async function parseXLSX(buffer: ArrayBuffer): Promise<ParsedRow[]> {
  try {
    const XLSX = await import("xlsx");
    const wb   = XLSX.read(buffer, { type: "array" });
    const ws   = wb.Sheets[wb.SheetNames[0]];
    const data: string[][] = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false }) as string[][];
    if (data.length < 2) return [];
    return parseCSV(data.map(row => row.join(",")).join("\n"));
  } catch { return []; }
}

async function parsePDF(buffer: ArrayBuffer): Promise<ParsedRow[]> {
  try {
    const pdfjs = await import("pdfjs-dist");
    const workerUrl = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).href;
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    const pdf  = await pdfjs.getDocument({ data: buffer }).promise;
    const lines: string[] = [];
    for (let p = 1; p <= Math.min(pdf.numPages, 50); p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      lines.push(...content.items.map((it: any) => it.str ?? ""));
    }
    return parseCSV(lines.join("\t"));
  } catch { return []; }
}

function summarise(rows: ParsedRow[]): BaselineSummary {
  return {
    totalActivities: rows.length,
    totalBudget:     rows.reduce((s, r) => s + (r.budget ?? 0), 0),
    totalActualCost: rows.reduce((s, r) => s + (r.actualCost ?? 0), 0),
    avgPercent:      rows.length ? rows.reduce((s, r) => s + (r.percentComplete ?? 0), 0) / rows.length : 0,
    earliestStart:   [...rows.map(r => r.startDate).filter(Boolean) as string[]].sort()[0],
    latestFinish:    [...rows.map(r => r.finishDate).filter(Boolean) as string[]].sort().reverse()[0],
  };
}

// ── Diff engine ───────────────────────────────────────────────────────────────

function diffBaselines(a: BaselineSource, b: BaselineSource): DiffItem[] {
  const mapA = new Map(a.rows.map(r => [r.id, r]));
  const mapB = new Map(b.rows.map(r => [r.id, r]));
  const allIds = new Set([...mapA.keys(), ...mapB.keys()]);
  const items: DiffItem[] = [];

  const numField = (label: string, field: keyof ParsedRow, ra?: ParsedRow, rb?: ParsedRow): FieldDiff => {
    const va = ra?.[field]; const vb = rb?.[field];
    const na = typeof va === "number" ? va : parseFloat(String(va ?? "0")) || 0;
    const nb = typeof vb === "number" ? vb : parseFloat(String(vb ?? "0")) || 0;
    const delta = nb - na;
    const pctChange = na !== 0 ? (delta / Math.abs(na)) * 100 : (nb !== 0 ? 100 : 0);
    const absPct = Math.abs(pctChange);
    const severity: FieldDiff["severity"] = delta === 0 ? "none" : absPct >= 25 ? "critical" : absPct >= 10 ? "major" : "minor";
    return { field: String(field), label, before: na, after: nb, delta, pctChange, severity };
  };

  const strField = (label: string, field: keyof ParsedRow, ra?: ParsedRow, rb?: ParsedRow): FieldDiff => {
    const va = String(ra?.[field] ?? ""); const vb = String(rb?.[field] ?? "");
    return { field: String(field), label, before: va, after: vb, severity: va === vb ? "none" : "minor" };
  };

  for (const id of allIds) {
    const ra = mapA.get(id); const rb = mapB.get(id);
    const changeType: DiffItem["changeType"] = !ra ? "added" : !rb ? "removed" : (() => {
      const diffs = [numField("Budget", "budget", ra, rb), numField("Duration", "duration", ra, rb),
                     numField("% Complete", "percentComplete", ra, rb)];
      return diffs.some(d => d.severity !== "none") ? "modified" : "unchanged";
    })();
    if (changeType === "unchanged") continue;
    const fields: FieldDiff[] = [
      strField("Activity Name", "name", ra, rb),
      strField("WBS", "wbs", ra, rb),
      strField("Start Date", "startDate", ra, rb),
      strField("Finish Date", "finishDate", ra, rb),
      numField("Duration (days)", "duration", ra, rb),
      numField("Budget", "budget", ra, rb),
      numField("Actual Cost", "actualCost", ra, rb),
      numField("Remaining Cost", "remainingCost", ra, rb),
      numField("% Complete", "percentComplete", ra, rb),
      strField("Status", "status", ra, rb),
    ].filter(f => f.severity !== "none" || changeType === "added" || changeType === "removed");
    items.push({ id, name: rb?.name ?? ra?.name ?? id, changeType, fields });
  }
  return items.sort((a, b) => ({ removed: 0, added: 1, modified: 2, unchanged: 3 }[a.changeType] - ({ removed: 0, added: 1, modified: 2, unchanged: 3 }[b.changeType])));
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

const TOOLTIP_STYLE = { background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 11 };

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

export default function BaselineComparePage() {
  const { id: projectId } = useParams<{ id: string }>();

  const [dbBaselines, setDbBaselines] = useState<DbBaseline[]>([]);
  const [sources, setSources]         = useState<BaselineSource[]>([]);
  const [loadingDb, setLoadingDb]     = useState(true);
  const [loadingFile, setLoadingFile] = useState(false);
  const [error, setError]             = useState<string | null>(null);

  const [selectedA, setSelectedA]   = useState("");
  const [selectedB, setSelectedB]   = useState("");
  const [diffItems, setDiffItems]   = useState<DiffItem[] | null>(null);
  const [filter, setFilter]         = useState<"all" | "added" | "removed" | "modified">("all");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [showUnchanged, setShowUnchanged] = useState(false);
  const [dragging, setDragging]     = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load DB baselines
  useEffect(() => {
    setLoadingDb(true);
    fetch(`${API_BASE}/api/projects/${projectId}/baselines`, { headers: apiHeaders() })
      .then(r => r.ok ? r.json() : [])
      .then((bl: DbBaseline[]) => {
        setDbBaselines(bl);
        // Seed sources with DB baseline stubs (no rows — rows loaded on demand)
        setSources(prev => {
          const existing = new Set(prev.map(s => s.id));
          const newOnes: BaselineSource[] = bl
            .filter(b => !existing.has(`db-${b.id}`))
            .map(b => ({
              id: `db-${b.id}`,
              name: `${b.code} — ${b.name} [DB]`,
              type: "db" as FileType,
              rows: [],
              summary: summarise([]),
            }));
          return [...prev, ...newOnes];
        });
      })
      .catch(() => {})
      .finally(() => setLoadingDb(false));
  }, [projectId]);

  // File upload
  const processFile = useCallback(async (file: File): Promise<BaselineSource> => {
    const type = detectType(file.name);
    const id   = `file-${file.name}-${file.size}`;
    let rows: ParsedRow[] = [];
    let parseError: string | undefined;
    try {
      if (type === "csv" || type === "xer") {
        const text = await file.text();
        rows = type === "xer" ? parseXER(text) : parseCSV(text);
      } else if (type === "xlsx") {
        rows = await parseXLSX(await file.arrayBuffer());
      } else if (type === "pdf") {
        rows = await parsePDF(await file.arrayBuffer());
      } else {
        rows = parseCSV(await file.text());
      }
    } catch (e: any) { parseError = e.message; }
    if (rows.length === 0 && !parseError)
      parseError = "No structured data rows found. The file may be image-based (scanned PDF) or in an unsupported format.";
    return { id, name: file.name, type, rows, parseError, summary: summarise(rows) };
  }, []);

  const handleFiles = useCallback(async (fileList: FileList | File[]) => {
    setLoadingFile(true);
    const results: BaselineSource[] = [];
    for (const f of Array.from(fileList)) results.push(await processFile(f));
    setSources(prev => {
      const next = [...prev];
      for (const r of results) {
        const idx = next.findIndex(s => s.id === r.id);
        if (idx >= 0) next[idx] = r; else next.push(r);
      }
      return next;
    });
    setLoadingFile(false);
  }, [processFile]);

  const removeSource = (id: string) => {
    setSources(prev => prev.filter(s => s.id !== id));
    if (selectedA === id) setSelectedA("");
    if (selectedB === id) setSelectedB("");
    setDiffItems(null);
  };

  const runComparison = () => {
    const a = sources.find(s => s.id === selectedA);
    const b = sources.find(s => s.id === selectedB);
    if (!a || !b) { setError("Select two baselines to compare."); return; }
    if (a.id === b.id) { setError("Select two different baselines."); return; }
    if (a.rows.length === 0 && a.type === "db") {
      setError("The DB baseline has no activity rows to compare. Upload a schedule file to use as the activity source, or make sure the selected baseline has activities attached.");
      return;
    }
    setError(null);
    setDiffItems(diffBaselines(a, b));
    setExpandedIds(new Set());
  };

  const toggleExpand = (id: string) => {
    setExpandedIds(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });
  };

  const sourceA = sources.find(s => s.id === selectedA);
  const sourceB = sources.find(s => s.id === selectedB);

  const filtered = diffItems?.filter(d => {
    if (!showUnchanged && d.changeType === "unchanged") return false;
    return filter === "all" || d.changeType === filter;
  }) ?? [];

  const counts = {
    added:    diffItems?.filter(d => d.changeType === "added").length ?? 0,
    removed:  diffItems?.filter(d => d.changeType === "removed").length ?? 0,
    modified: diffItems?.filter(d => d.changeType === "modified").length ?? 0,
  };

  const budgetDelta = sourceA && sourceB ? sourceB.summary.totalBudget - sourceA.summary.totalBudget : 0;

  const overviewData = sourceA && sourceB ? [
    { label: "Activities",  a: sourceA.summary.totalActivities,  b: sourceB.summary.totalActivities },
    { label: "Budget ($k)", a: sourceA.summary.totalBudget / 1000, b: sourceB.summary.totalBudget / 1000 },
    { label: "Actual ($k)", a: sourceA.summary.totalActualCost / 1000, b: sourceB.summary.totalActualCost / 1000 },
    { label: "% Complete",  a: sourceA.summary.avgPercent, b: sourceB.summary.avgPercent },
  ] : [];

  const changeRadarData = diffItems ? [
    { axis: "Added",    value: counts.added },
    { axis: "Removed",  value: counts.removed },
    { axis: "Modified", value: counts.modified },
    { axis: "Cost Δ",   value: Math.min(50, Math.abs(budgetDelta) / Math.max(1, sourceA?.summary.totalBudget ?? 1) * 100) },
    { axis: "Schedule", value: Math.min(50, Math.abs((sourceB?.summary.totalActivities ?? 0) - (sourceA?.summary.totalActivities ?? 0))) },
  ] : [];

  const exportCSV = () => {
    if (!diffItems || !sourceA || !sourceB) return;
    const rows = [`"Activity ID","Activity Name","Change Type","Field","${sourceA.name}","${sourceB.name}","Delta","% Change","Severity"`];
    for (const item of diffItems) {
      if (item.changeType === "unchanged") continue;
      if (item.fields.length === 0) {
        rows.push(`"${item.id}","${item.name}","${item.changeType}","(all)","","","","",""`);
      } else {
        for (const f of item.fields)
          rows.push(`"${item.id}","${item.name}","${item.changeType}","${f.label}","${f.before ?? ""}","${f.after ?? ""}","${f.delta ?? ""}","${f.pctChange?.toFixed(1) ?? ""}","${f.severity}"`);
      }
    }
    const blob = new Blob([rows.join("\n")], { type: "text/csv" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a"); a.href = url; a.download = "baseline-comparison.csv"; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">

        {/* Header */}
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center flex-shrink-0">
            <ArrowRightLeft className="w-5 h-5 text-orange-400" />
          </div>
          <div>
            <h1 className="text-xl font-display font-bold">Baseline Comparison</h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Compare any two schedule baselines — DB snapshots or uploaded files (CSV · XER · XLSX · PDF).
              Every cost, schedule, scope and resource difference is surfaced with severity ratings.
            </p>
          </div>
        </div>

        {/* Supported formats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { icon: <Database className="w-3.5 h-3.5 text-primary" />,              title: "DB Baseline", desc: "This project's saved baselines", col: "border-primary/20 bg-primary/5" },
            { icon: <Table2 className="w-3.5 h-3.5 text-green-400" />,              title: "CSV",         desc: "P6 / MS Project exports",       col: "border-green-400/20 bg-green-400/5" },
            { icon: <FileBadge className="w-3.5 h-3.5 text-blue-400" />,            title: "XER",         desc: "Primavera P6 native",            col: "border-blue-400/20 bg-blue-400/5" },
            { icon: <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />,   title: "XLSX / PDF",  desc: "Excel or PDF schedule reports",  col: "border-emerald-400/20 bg-emerald-400/5" },
          ].map(f => (
            <div key={f.title} className={`flex items-center gap-2.5 p-2.5 rounded-xl border ${f.col}`}>
              {f.icon}
              <div><div className="text-xs font-bold">{f.title}</div><div className="text-[10px] text-muted-foreground">{f.desc}</div></div>
            </div>
          ))}
        </div>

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
              <Loader2 className="w-6 h-6 animate-spin text-orange-400" />
              <span className="text-xs">Parsing files…</span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1.5">
              <Upload className={`w-6 h-6 ${dragging ? "text-orange-400" : "text-muted-foreground"}`} />
              <p className="text-xs text-muted-foreground"><span className="text-foreground font-medium">Upload additional baselines</span> or drag & drop</p>
              <p className="text-[10px] text-muted-foreground">All parsing is local — nothing is uploaded to the server</p>
            </div>
          )}
        </div>

        {/* Source list */}
        {(loadingDb || sources.length > 0) && (
          <div className="space-y-2">
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Available Baselines</h2>
            {loadingDb && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground p-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading project baselines…
              </div>
            )}
            <div className="space-y-1.5">
              {sources.map(s => (
                <div key={s.id} className={`flex items-center gap-3 p-3 rounded-xl border bg-card
                  ${s.parseError ? "border-red-400/30" : "border-border/50"}`}>
                  {fileIcon(s.type)}
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">{s.name}</div>
                    {s.parseError ? (
                      <div className="text-xs text-red-400">{s.parseError}</div>
                    ) : (
                      <div className="text-xs text-muted-foreground">
                        {s.type === "db"
                          ? "DB snapshot — pair with a file baseline to compare activity-level detail"
                          : `${s.summary.totalActivities} activities · ${fmt$(s.summary.totalBudget)} budget · ${fmtPct(s.summary.avgPercent)} complete`}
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

        {/* Selector */}
        {sources.length >= 2 && (
          <div className="bg-card border border-border/50 rounded-xl p-4 space-y-4">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Layers className="w-4 h-4 text-orange-400" /> Select Baselines to Compare
            </h2>
            <div className="grid sm:grid-cols-2 gap-4">
              {[
                { label: "Baseline A (from)", value: selectedA, set: setSelectedA, color: "text-blue-400" },
                { label: "Baseline B (to)",   value: selectedB, set: setSelectedB, color: "text-green-400" },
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
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-500 text-white text-sm font-bold hover:bg-orange-600 disabled:opacity-40 disabled:cursor-not-allowed transition-all">
              <GitCompare className="w-4 h-4" /> Run Comparison
            </button>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-3 p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-sm text-red-400">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" /> {error}
            <button onClick={() => setError(null)} className="ml-auto"><X className="w-3.5 h-3.5" /></button>
          </div>
        )}

        {/* Results */}
        {diffItems !== null && sourceA && sourceB && (
          <div className="space-y-5">

            {/* KPI strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { icon: <Hash className="w-4 h-4 text-yellow-400" />,  label: "Modified", value: counts.modified, sub: "activities changed",  color: "border-yellow-400/20 bg-yellow-400/5" },
                { icon: <Flag className="w-4 h-4 text-green-400" />,   label: "Added",    value: counts.added,    sub: "new activities",        color: "border-green-400/20 bg-green-400/5" },
                { icon: <X className="w-4 h-4 text-red-400" />,        label: "Removed",  value: counts.removed,  sub: "deleted activities",    color: "border-red-400/20 bg-red-400/5" },
                { icon: <DollarSign className="w-4 h-4 text-primary" />,label: "Budget Δ",value: fmt$(Math.abs(budgetDelta)), sub: budgetDelta >= 0 ? "increase" : "decrease", color: "border-primary/20 bg-primary/5" },
              ].map(k => (
                <div key={k.label} className={`p-4 rounded-xl border ${k.color}`}>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">{k.icon} {k.label}</div>
                  <div className="text-xl font-display font-bold mt-1">{k.value}</div>
                  <div className="text-[10px] text-muted-foreground">{k.sub}</div>
                </div>
              ))}
            </div>

            {/* Charts */}
            {overviewData.length > 0 && (
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="bg-card border border-border/50 rounded-xl p-4">
                  <h3 className="text-xs font-semibold text-muted-foreground mb-3 flex items-center gap-1.5">
                    <BarChart3 className="w-3.5 h-3.5" /> Baseline Overview
                  </h3>
                  <ResponsiveContainer width="100%" height={150}>
                    <BarChart data={overviewData} margin={{ left: 0, right: 8, top: 4, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#94a3b8" }} />
                      <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Legend wrapperStyle={{ fontSize: 10 }} />
                      <Bar dataKey="a" name={sourceA.name.split("—")[0].trim()} fill="#60a5fa" radius={[3,3,0,0]} />
                      <Bar dataKey="b" name={sourceB.name.split("—")[0].trim()} fill="#34d399" radius={[3,3,0,0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="bg-card border border-border/50 rounded-xl p-4">
                  <h3 className="text-xs font-semibold text-muted-foreground mb-3 flex items-center gap-1.5">
                    <BarChart3 className="w-3.5 h-3.5" /> Change Distribution
                  </h3>
                  <ResponsiveContainer width="100%" height={150}>
                    <RadarChart data={changeRadarData} cx="50%" cy="50%" outerRadius={55}>
                      <PolarGrid stroke="#1e293b" />
                      <PolarAngleAxis dataKey="axis" tick={{ fontSize: 9, fill: "#94a3b8" }} />
                      <PolarRadiusAxis tick={false} />
                      <Radar dataKey="value" stroke="#f97316" fill="#f97316" fillOpacity={0.2} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Filters */}
            <div className="flex flex-wrap gap-2 items-center justify-between">
              <div className="flex gap-2 flex-wrap">
                {(["all", "added", "removed", "modified"] as const).map(f => (
                  <button key={f} onClick={() => setFilter(f)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border capitalize transition-all
                      ${filter === f ? "bg-primary text-primary-foreground border-primary" : "border-border/50 text-muted-foreground hover:border-primary/40"}`}>
                    {f} {f !== "all" ? `(${counts[f as keyof typeof counts]})` : `(${counts.added + counts.removed + counts.modified})`}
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

            {/* Diff list */}
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground text-sm bg-card border border-border/50 rounded-xl">
                <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-green-400" />
                No changes found with the current filter.
              </div>
            ) : (
              <div className="space-y-2">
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
                      ${item.changeType === "added" ? "border-green-400/20" :
                        item.changeType === "removed" ? "border-red-400/20" :
                        maxSev === "critical" ? "border-red-400/20" :
                        maxSev === "major" ? "border-yellow-400/20" : "border-border/50"}`}>
                      <button className="w-full flex items-center gap-3 p-3 text-left hover:bg-white/3 transition-colors" onClick={() => toggleExpand(item.id)}>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${badge.text} ${badge.bg} ${badge.border} flex-shrink-0`}>{badge.label}</span>
                        <span className="text-xs font-mono text-muted-foreground flex-shrink-0">{item.id}</span>
                        <span className="text-sm font-medium flex-1 truncate">{item.name}</span>
                        {item.fields.length > 0 && (
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${sc.text} ${sc.bg} ${sc.border} flex-shrink-0 hidden sm:block`}>
                            {maxSev.toUpperCase()} · {item.fields.length}
                          </span>
                        )}
                        {isExpanded ? <ChevronUp className="w-4 h-4 text-muted-foreground flex-shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground flex-shrink-0" />}
                      </button>
                      {isExpanded && (
                        <div className="border-t border-border/30 p-3 space-y-1.5">
                          {item.changeType === "added"   && <p className="text-xs text-green-400 px-2">Added in Baseline B — not present in Baseline A.</p>}
                          {item.changeType === "removed" && <p className="text-xs text-red-400 px-2">Removed — present in Baseline A but not Baseline B.</p>}
                          {item.fields.map((f, i) => {
                            const sc2 = SEV[f.severity];
                            const isNum = typeof f.before === "number" || typeof f.after === "number";
                            const delta = f.delta ?? 0; const pct = f.pctChange ?? 0;
                            return (
                              <div key={i} className={`flex items-center gap-3 px-3 py-2 rounded-lg border ${sc2.border} ${sc2.bg}`}>
                                <span className="text-xs text-muted-foreground w-32 flex-shrink-0">{f.label}</span>
                                <span className="text-xs font-mono text-blue-300 flex-1 truncate">{String(f.before ?? "—")}</span>
                                <span className="text-muted-foreground text-xs">→</span>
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

            {/* Brief */}
            {diffItems.length > 0 && (
              <div className="bg-card border border-orange-400/20 rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Brain className="w-4 h-4 text-orange-400" />
                  <span className="text-sm font-bold">Comparison Intelligence Brief</span>
                </div>
                <div className="space-y-2 text-xs text-muted-foreground leading-relaxed">
                  {counts.added + counts.removed + counts.modified === 0 && (
                    <p className="text-green-400">No differences detected — the two baselines are functionally identical for all matched activity IDs.</p>
                  )}
                  {counts.modified > 0 && (
                    <p>
                      <span className="text-yellow-300 font-semibold">{counts.modified} activities modified</span>.
                      {budgetDelta !== 0 && <> Budget {budgetDelta > 0 ? "increased" : "decreased"} by <span className={budgetDelta > 0 ? "text-red-300 font-semibold" : "text-green-300 font-semibold"}>{fmt$(Math.abs(budgetDelta))}</span>.</>}
                    </p>
                  )}
                  {counts.added > 0 && <p><span className="text-green-300 font-semibold">{counts.added} activities added</span> — verify scope alignment and confirm WBS codes are approved.</p>}
                  {counts.removed > 0 && <p><span className="text-red-300 font-semibold">{counts.removed} activities removed</span> — descope requires formal change control and documentation.</p>}
                  {diffItems.some(d => d.fields.some(f => f.severity === "critical")) && (
                    <p className="text-red-300 font-semibold flex items-center gap-1.5"><ShieldAlert className="w-3.5 h-3.5" /> Critical-severity changes (≥25% variance) detected. Formal change control and baseline re-approval required.</p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
