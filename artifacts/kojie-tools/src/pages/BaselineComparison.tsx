/**
 * Baseline Comparison Tool — Project Controls
 *
 * Accepts CSV, XER (P6 XML), XLSX, and PDF files as baselines
 * and provides a structured diff showing what changed between them.
 *
 * File parsing strategy:
 *   CSV  — Papa-style manual split on comma / tab
 *   XER  — P6 legacy text format: WBS, TASK, TASKRSRC sections
 *   XLSX — Raw binary XLSX via xlsx (SheetJS) library
 *   PDF  — Text extraction via pdfjs-dist (reads embedded text layers)
 *
 * All parsing is fully client-side — no data leaves the browser.
 */
import { useState, useCallback, useRef } from "react";
import {
  GitCompare, Upload, X, ChevronDown, ChevronUp,
  AlertTriangle, CheckCircle2, Info, Minus,
  FileText, FileSpreadsheet, Table2, FileBadge,
  TrendingUp, TrendingDown, BarChart3, Clock,
  DollarSign, Users, Package, Calendar,
  Download, RefreshCcw, Eye, EyeOff, Loader2,
  ArrowRightLeft, Layers, Flag, Hash,
  Sparkles, ArrowRight, Zap, NotebookPen, BookOpen, FileSearch,
} from "lucide-react";

import SiteMeta from "@/components/SiteMeta";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Cell, Legend,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
} from "recharts";

const GQS_URL = typeof window !== "undefined"
  ? window.location.origin.replace(/\/kojie-tools\/?$/, "/guardian-qs")
  : "/guardian-qs";

// ── Types ─────────────────────────────────────────────────────────────────────

type FileType = "csv" | "xer" | "xlsx" | "pdf" | "unknown";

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

interface BaselineFile {
  id: string;
  name: string;
  type: FileType;
  size: number;
  rows: ParsedRow[];
  raw: string;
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
  resourceCount: number;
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

// ── Helpers ────────────────────────────────────────────────────────────────────

function detectType(name: string): FileType {
  const ext = name.split(".").pop()?.toLowerCase();
  if (ext === "csv") return "csv";
  if (ext === "xer") return "xer";
  if (ext === "xlsx" || ext === "xls") return "xlsx";
  if (ext === "pdf") return "pdf";
  return "unknown";
}

function fileIcon(type: FileType) {
  if (type === "csv")  return <Table2 className="w-4 h-4 text-green-400" />;
  if (type === "xer")  return <FileBadge className="w-4 h-4 text-blue-400" />;
  if (type === "xlsx") return <FileSpreadsheet className="w-4 h-4 text-emerald-400" />;
  if (type === "pdf")  return <FileText className="w-4 h-4 text-red-400" />;
  return <FileText className="w-4 h-4 text-zinc-400" />;
}

const fmt$ = (v: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
const fmtN = (v: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(v);
const fmtPct = (v: number) => v.toFixed(1) + "%";

// ── Parsers ───────────────────────────────────────────────────────────────────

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
      id,
      name,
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
  // P6 XER is tab-delimited sections: %T TABLE_NAME / %F FIELDS / %R ROWS / %E end
  const sections: Record<string, { fields: string[]; rows: string[][] }> = {};
  let currentSection = "";
  let currentFields: string[] = [];

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (line.startsWith("%T\t")) {
      currentSection = line.slice(3).trim();
      sections[currentSection] = { fields: [], rows: [] };
    } else if (line.startsWith("%F\t")) {
      currentFields = line.slice(3).split("\t");
      if (sections[currentSection]) sections[currentSection].fields = currentFields;
    } else if (line.startsWith("%R\t")) {
      const vals = line.slice(3).split("\t");
      if (sections[currentSection]) sections[currentSection].rows.push(vals);
    }
  }

  const task = sections["TASK"] ?? sections["ACTIVITY"] ?? null;
  if (!task || task.rows.length === 0) {
    // Fallback: treat as tab-delimited spreadsheet
    return parseCSV(text);
  }

  const f = task.fields;
  const idx = (k: string) => f.indexOf(k);

  return task.rows.map((r, i) => ({
    id:              r[idx("task_id")] ?? r[idx("act_id")] ?? String(i + 1),
    name:            r[idx("task_name")] ?? r[idx("act_name")] ?? `Task ${i + 1}`,
    wbs:             r[idx("wbs_id")] ?? "",
    startDate:       r[idx("target_start_date")] ?? r[idx("early_start_date")] ?? "",
    finishDate:      r[idx("target_end_date")] ?? r[idx("early_end_date")] ?? "",
    duration:        parseFloat(r[idx("target_drtn_hr_cnt")] ?? "0") / 8,
    budget:          parseFloat(r[idx("target_cost")] ?? "0"),
    actualCost:      parseFloat(r[idx("act_total_cost")] ?? "0"),
    remainingCost:   parseFloat(r[idx("remain_total_cost")] ?? "0"),
    percentComplete: parseFloat(r[idx("phys_complete_pct")] ?? r[idx("act_comp_pct")] ?? "0"),
    status:          r[idx("status_code")] ?? "",
    resources:       "",
  })).filter(r => r.name);
}

async function parseXLSX(buffer: ArrayBuffer): Promise<ParsedRow[]> {
  // Manual XLSX parsing: read shared strings + sheet XML from ZIP
  try {
    // Dynamic import to keep bundle clean
    const XLSX = await import("xlsx");
    const wb   = XLSX.read(buffer, { type: "array" });
    const ws   = wb.Sheets[wb.SheetNames[0]];
    const data: string[][] = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false }) as string[][];
    if (data.length < 2) return [];
    const text = data.map(row => row.join(",")).join("\n");
    return parseCSV(text);
  } catch {
    return [];
  }
}

async function parsePDF(buffer: ArrayBuffer): Promise<ParsedRow[]> {
  try {
    const pdfjs = await import("pdfjs-dist");
    // Use the bundled legacy worker compatible with v5
    const workerUrl = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url
    ).href;
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    const pdf  = await pdfjs.getDocument({ data: buffer }).promise;
    const lines: string[] = [];
    for (let p = 1; p <= Math.min(pdf.numPages, 50); p++) {
      const page    = await pdf.getPage(p);
      const content = await page.getTextContent();
      lines.push(...content.items.map((it: any) => it.str ?? ""));
    }
    const text = lines.join("\t");
    return parseCSV(text);
  } catch {
    return [];
  }
}

function summarise(rows: ParsedRow[]): BaselineSummary {
  const totalBudget     = rows.reduce((s, r) => s + (r.budget ?? 0), 0);
  const totalActualCost = rows.reduce((s, r) => s + (r.actualCost ?? 0), 0);
  const avgPercent      = rows.length
    ? rows.reduce((s, r) => s + (r.percentComplete ?? 0), 0) / rows.length
    : 0;
  const starts  = rows.map(r => r.startDate).filter(Boolean) as string[];
  const finishes = rows.map(r => r.finishDate).filter(Boolean) as string[];
  const resources = new Set(rows.map(r => r.resources).filter(Boolean)).size;
  return {
    totalActivities: rows.length,
    totalBudget,
    totalActualCost,
    avgPercent,
    earliestStart: starts.sort()[0],
    latestFinish:  finishes.sort().reverse()[0],
    resourceCount: resources,
  };
}

// ── Diff engine ───────────────────────────────────────────────────────────────

function diffBaselines(a: BaselineFile, b: BaselineFile): DiffItem[] {
  const mapA = new Map(a.rows.map(r => [r.id, r]));
  const mapB = new Map(b.rows.map(r => [r.id, r]));
  const allIds = new Set([...mapA.keys(), ...mapB.keys()]);
  const items: DiffItem[] = [];

  const numField = (label: string, field: keyof ParsedRow, ra?: ParsedRow, rb?: ParsedRow,
    format: "currency" | "number" | "percent" | "text" = "number",
    threshold = 0.05): FieldDiff => {
    const va = ra?.[field];
    const vb = rb?.[field];
    const na = typeof va === "number" ? va : parseFloat(String(va ?? "0")) || 0;
    const nb = typeof vb === "number" ? vb : parseFloat(String(vb ?? "0")) || 0;
    const delta = nb - na;
    const pctChange = na !== 0 ? (delta / Math.abs(na)) * 100 : (nb !== 0 ? 100 : 0);
    const absPct = Math.abs(pctChange);
    const severity: FieldDiff["severity"] =
      delta === 0 ? "none" :
      absPct >= 25 ? "critical" :
      absPct >= 10 ? "major" : "minor";
    return { field: String(field), label, before: na, after: nb, delta, pctChange, severity };
  };

  const strField = (label: string, field: keyof ParsedRow, ra?: ParsedRow, rb?: ParsedRow): FieldDiff => {
    const va = String(ra?.[field] ?? "");
    const vb = String(rb?.[field] ?? "");
    return { field: String(field), label, before: va, after: vb,
      severity: va === vb ? "none" : "minor" };
  };

  for (const id of allIds) {
    const ra = mapA.get(id);
    const rb = mapB.get(id);
    const changeType: DiffItem["changeType"] =
      !ra ? "added" : !rb ? "removed" :
      (() => {
        const diffs = [
          numField("Budget",          "budget",          ra, rb, "currency"),
          numField("Actual Cost",     "actualCost",      ra, rb, "currency"),
          numField("Remaining Cost",  "remainingCost",   ra, rb, "currency"),
          numField("Duration (days)", "duration",        ra, rb, "number"),
          numField("% Complete",      "percentComplete", ra, rb, "percent"),
        ];
        return diffs.some(d => d.severity !== "none") ? "modified" : "unchanged";
      })();

    if (changeType === "unchanged") return;

    const fields: FieldDiff[] = [
      strField("Activity Name",    "name",            ra, rb),
      strField("WBS",              "wbs",             ra, rb),
      strField("Start Date",       "startDate",       ra, rb),
      strField("Finish Date",      "finishDate",      ra, rb),
      numField("Duration (days)",  "duration",        ra, rb, "number"),
      numField("Budget",           "budget",          ra, rb, "currency"),
      numField("Actual Cost",      "actualCost",      ra, rb, "currency"),
      numField("Remaining Cost",   "remainingCost",   ra, rb, "currency"),
      numField("% Complete",       "percentComplete", ra, rb, "percent"),
      strField("Status",           "status",          ra, rb),
    ].filter(f => f.severity !== "none" || changeType === "added" || changeType === "removed");

    items.push({
      id,
      name: rb?.name ?? ra?.name ?? id,
      changeType,
      fields,
    });
  }
  return items.sort((a, b) => {
    const order = { removed: 0, added: 1, modified: 2, unchanged: 3 };
    return order[a.changeType] - order[b.changeType];
  });
}

// ── Severity colours ──────────────────────────────────────────────────────────
const SEV = {
  critical: { text: "text-red-400",    bg: "bg-red-400/10",    border: "border-red-400/30",    icon: AlertTriangle },
  major:    { text: "text-yellow-400", bg: "bg-yellow-400/10", border: "border-yellow-400/30", icon: Minus },
  minor:    { text: "text-blue-400",   bg: "bg-blue-400/10",   border: "border-blue-400/30",   icon: Info },
  none:     { text: "text-zinc-500",   bg: "bg-zinc-500/10",   border: "border-zinc-500/20",   icon: CheckCircle2 },
};

const CHANGE_BADGE = {
  added:     { text: "text-green-400",  bg: "bg-green-400/10",  border: "border-green-400/30",  label: "ADDED" },
  removed:   { text: "text-red-400",    bg: "bg-red-400/10",    border: "border-red-400/30",    label: "REMOVED" },
  modified:  { text: "text-yellow-400", bg: "bg-yellow-400/10", border: "border-yellow-400/30", label: "MODIFIED" },
  unchanged: { text: "text-zinc-500",   bg: "bg-zinc-500/10",   border: "border-zinc-500/20",   label: "UNCHANGED" },
};

const TOOLTIP_STYLE = { background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 11 };

// ── Main Component ─────────────────────────────────────────────────────────────

export default function BaselineComparison() {
  const [files, setFiles]               = useState<BaselineFile[]>([]);
  const [loading, setLoading]           = useState(false);
  const [error, setError]               = useState<string | null>(null);
  const [selectedA, setSelectedA]       = useState<string>("");
  const [selectedB, setSelectedB]       = useState<string>("");
  const [diffItems, setDiffItems]       = useState<DiffItem[] | null>(null);
  const [filter, setFilter]             = useState<"all" | "added" | "removed" | "modified">("all");
  const [expandedIds, setExpandedIds]   = useState<Set<string>>(new Set());
  const [showUnchanged, setShowUnchanged] = useState(false);
  const [dragging, setDragging]         = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── File loading ──────────────────────────────────────────────────────────

  const processFile = useCallback(async (file: File): Promise<BaselineFile> => {
    const type = detectType(file.name);
    const id   = `${file.name}-${file.size}`;
    let rows: ParsedRow[] = [];
    let parseError: string | undefined;
    let raw = "";

    try {
      if (type === "csv" || type === "xer") {
        raw = await file.text();
        rows = type === "csv" ? parseCSV(raw) : parseXER(raw);
      } else if (type === "xlsx") {
        const buf = await file.arrayBuffer();
        rows = await parseXLSX(buf);
      } else if (type === "pdf") {
        const buf = await file.arrayBuffer();
        rows = await parsePDF(buf);
      } else {
        raw = await file.text();
        rows = parseCSV(raw);
      }
    } catch (e: any) {
      parseError = e.message;
    }

    if (rows.length === 0 && !parseError) {
      parseError = "No structured data rows found. The file may be image-based (scanned PDF) or in an unsupported format.";
    }

    return { id, name: file.name, type, size: file.size, rows, raw, parseError, summary: summarise(rows) };
  }, []);

  const handleFiles = useCallback(async (fileList: FileList | File[]) => {
    setLoading(true); setError(null);
    const results: BaselineFile[] = [];
    for (const f of Array.from(fileList)) {
      results.push(await processFile(f));
    }
    setFiles(prev => {
      const next = [...prev];
      for (const r of results) {
        const existing = next.findIndex(f => f.id === r.id);
        if (existing >= 0) next[existing] = r;
        else next.push(r);
      }
      return next;
    });
    setLoading(false);
  }, [processFile]);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault(); setDragging(false);
    handleFiles(e.dataTransfer.files);
  }, [handleFiles]);

  const removeFile = (id: string) => {
    setFiles(prev => prev.filter(f => f.id !== id));
    if (selectedA === id) setSelectedA("");
    if (selectedB === id) setSelectedB("");
    setDiffItems(null);
  };

  // ── Comparison ────────────────────────────────────────────────────────────

  const runComparison = () => {
    const a = files.find(f => f.id === selectedA);
    const b = files.find(f => f.id === selectedB);
    if (!a || !b) { setError("Select two baselines to compare."); return; }
    if (a.id === b.id)   { setError("Select two different baselines."); return; }
    setError(null);
    const items = diffBaselines(a, b);
    setDiffItems(items);
    setExpandedIds(new Set());
  };

  const toggleExpand = (id: string) => {
    setExpandedIds(prev => {
      const s = new Set(prev);
      s.has(id) ? s.delete(id) : s.add(id);
      return s;
    });
  };

  // ── Derived data ──────────────────────────────────────────────────────────

  const fileA = files.find(f => f.id === selectedA);
  const fileB = files.find(f => f.id === selectedB);

  const filtered = diffItems?.filter(d => {
    if (!showUnchanged && d.changeType === "unchanged") return false;
    if (filter === "all") return true;
    return d.changeType === filter;
  }) ?? [];

  const counts = {
    added:    diffItems?.filter(d => d.changeType === "added").length ?? 0,
    removed:  diffItems?.filter(d => d.changeType === "removed").length ?? 0,
    modified: diffItems?.filter(d => d.changeType === "modified").length ?? 0,
  };

  const budgetDelta = fileA && fileB
    ? fileB.summary.totalBudget - fileA.summary.totalBudget
    : 0;
  const activityDelta = fileA && fileB
    ? fileB.summary.totalActivities - fileA.summary.totalActivities
    : 0;

  // ── Summary chart data ────────────────────────────────────────────────────

  const overviewData = fileA && fileB ? [
    { label: "Activities",  a: fileA.summary.totalActivities,  b: fileB.summary.totalActivities },
    { label: "Budget ($k)", a: fileA.summary.totalBudget / 1000, b: fileB.summary.totalBudget / 1000 },
    { label: "Actual ($k)", a: fileA.summary.totalActualCost / 1000, b: fileB.summary.totalActualCost / 1000 },
    { label: "% Complete",  a: fileA.summary.avgPercent, b: fileB.summary.avgPercent },
  ] : [];

  const changeRadarData = diffItems ? [
    { axis: "Added",    value: counts.added },
    { axis: "Removed",  value: counts.removed },
    { axis: "Modified", value: counts.modified },
    { axis: "Cost Δ",   value: Math.min(50, Math.abs(budgetDelta) / Math.max(1, fileA?.summary.totalBudget ?? 1) * 100) },
    { axis: "Schedule", value: Math.min(50, Math.abs(activityDelta)) },
  ] : [];

  // ── CSV export ────────────────────────────────────────────────────────────

  const exportCSV = () => {
    if (!diffItems || !fileA || !fileB) return;
    const rows: string[] = [`"Activity ID","Activity Name","Change Type","Field","${fileA.name}","${fileB.name}","Delta","% Change","Severity"`];
    for (const item of diffItems) {
      if (item.changeType === "unchanged") continue;
      if (item.fields.length === 0) {
        rows.push(`"${item.id}","${item.name}","${item.changeType}","(all)","","","","",""`);
      } else {
        for (const f of item.fields) {
          rows.push(`"${item.id}","${item.name}","${item.changeType}","${f.label}","${f.before ?? ""}","${f.after ?? ""}","${f.delta ?? ""}","${f.pctChange?.toFixed(1) ?? ""}","${f.severity}"`);
        }
      }
    }
    const blob = new Blob([rows.join("\n")], { type: "text/csv" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href = url; a.download = "baseline-comparison.csv"; a.click();
    URL.revokeObjectURL(url);
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="Baseline Comparison Tool — Project Controls"
        description="Compare project schedule baselines from CSV, XER (P6), XLSX and PDF files. Identify cost, schedule, scope and resource changes with structured diff analysis."
        path="/baseline-comparison"
        keywords="baseline comparison, project controls, XER, P6 baseline, schedule comparison, EVM, cost variance"
      />
      <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">

        {/* Header */}
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center flex-shrink-0">
            <ArrowRightLeft className="w-6 h-6 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-display font-bold">Baseline Comparison</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Upload two or more schedule baselines in CSV, XER (P6), XLSX, or PDF format.
              Select any two to compare — the tool will identify every cost, schedule, scope and resource change between them.
            </p>
          </div>
        </div>

        {/* Supported formats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { icon: <Table2 className="w-4 h-4 text-green-400" />,    title: "CSV",  desc: "P6 / MS Project exports", col: "border-green-400/20 bg-green-400/5" },
            { icon: <FileBadge className="w-4 h-4 text-blue-400" />,  title: "XER",  desc: "Primavera P6 native",     col: "border-blue-400/20 bg-blue-400/5" },
            { icon: <FileSpreadsheet className="w-4 h-4 text-emerald-400" />, title: "XLSX", desc: "Excel schedule",  col: "border-emerald-400/20 bg-emerald-400/5" },
            { icon: <FileText className="w-4 h-4 text-red-400" />,    title: "PDF",  desc: "Reports with text layers", col: "border-red-400/20 bg-red-400/5" },
          ].map(f => (
            <div key={f.title} className={`flex items-center gap-3 p-3 rounded-xl border ${f.col}`}>
              {f.icon}
              <div>
                <div className="text-xs font-bold">{f.title}</div>
                <div className="text-[10px] text-muted-foreground">{f.desc}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Drop zone */}
        <div
          className={`border-2 border-dashed rounded-xl p-8 text-center transition-all cursor-pointer
            ${dragging ? "border-primary bg-primary/5" : "border-border/50 hover:border-primary/40 hover:bg-primary/3"}`}
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".csv,.xer,.xlsx,.xls,.pdf"
            className="hidden"
            onChange={e => e.target.files && handleFiles(e.target.files)}
          />
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-muted-foreground">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <span className="text-sm">Parsing files…</span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <Upload className={`w-8 h-8 ${dragging ? "text-primary" : "text-muted-foreground"}`} />
              <p className="text-sm text-muted-foreground">
                <span className="text-foreground font-medium">Click to upload</span> or drag & drop
              </p>
              <p className="text-xs text-muted-foreground">CSV · XER · XLSX · PDF — all parsing is local, nothing is uploaded</p>
            </div>
          )}
        </div>

        {/* Loaded files */}
        {files.length > 0 && (
          <div className="space-y-2">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Loaded Baselines</h2>
            <div className="space-y-2">
              {files.map(f => (
                <div key={f.id} className={`flex items-center gap-3 p-3 rounded-xl border bg-card
                  ${f.parseError ? "border-red-400/30" : "border-border/50"}`}>
                  {fileIcon(f.type)}
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">{f.name}</div>
                    {f.parseError ? (
                      <div className="text-xs text-red-400">{f.parseError}</div>
                    ) : (
                      <div className="text-xs text-muted-foreground">
                        {f.summary.totalActivities} activities · {fmt$(f.summary.totalBudget)} budget · {fmtPct(f.summary.avgPercent)} complete
                      </div>
                    )}
                  </div>
                  <span className="text-[10px] font-mono text-muted-foreground/50 hidden sm:block">
                    {(f.size / 1024).toFixed(0)} KB
                  </span>
                  <button onClick={() => removeFile(f.id)} className="text-muted-foreground hover:text-red-400 transition-colors">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Selector */}
        {files.length >= 2 && (
          <div className="bg-card border border-border/50 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Layers className="w-4 h-4 text-primary" /> Select Baselines to Compare
            </h2>
            <div className="grid sm:grid-cols-2 gap-4">
              {[
                { label: "Baseline A (from)", value: selectedA, set: setSelectedA, color: "text-blue-400" },
                { label: "Baseline B (to)",   value: selectedB, set: setSelectedB, color: "text-green-400" },
              ].map(s => (
                <div key={s.label} className="space-y-1.5">
                  <label className={`text-xs font-semibold ${s.color}`}>{s.label}</label>
                  <select
                    value={s.value}
                    onChange={e => s.set(e.target.value)}
                    className="w-full bg-background border border-border/50 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50"
                  >
                    <option value="">— choose baseline —</option>
                    {files.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                </div>
              ))}
            </div>
            <button
              onClick={runComparison}
              disabled={!selectedA || !selectedB || selectedA === selectedB}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            >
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

        {/* ── Results ── */}
        {diffItems !== null && fileA && fileB && (
          <div className="space-y-5">

            {/* KPI strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                {
                  icon: <Hash className="w-4 h-4 text-yellow-400" />,
                  label: "Modified",
                  value: counts.modified,
                  sub: "activities changed",
                  color: "border-yellow-400/20 bg-yellow-400/5",
                },
                {
                  icon: <Flag className="w-4 h-4 text-green-400" />,
                  label: "Added",
                  value: counts.added,
                  sub: "new activities",
                  color: "border-green-400/20 bg-green-400/5",
                },
                {
                  icon: <X className="w-4 h-4 text-red-400" />,
                  label: "Removed",
                  value: counts.removed,
                  sub: "deleted activities",
                  color: "border-red-400/20 bg-red-400/5",
                },
                {
                  icon: <DollarSign className="w-4 h-4 text-primary" />,
                  label: "Budget Δ",
                  value: fmt$(Math.abs(budgetDelta)),
                  sub: budgetDelta >= 0 ? "increase" : "decrease",
                  color: `border-primary/20 bg-primary/5`,
                },
              ].map(k => (
                <div key={k.label} className={`p-4 rounded-xl border ${k.color} space-y-1`}>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    {k.icon} {k.label}
                  </div>
                  <div className="text-xl font-display font-bold">{k.value}</div>
                  <div className="text-[10px] text-muted-foreground">{k.sub}</div>
                </div>
              ))}
            </div>

            {/* Charts row */}
            {overviewData.length > 0 && (
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="bg-card border border-border/50 rounded-xl p-4">
                  <h3 className="text-xs font-semibold text-muted-foreground mb-3 flex items-center gap-1.5">
                    <BarChart3 className="w-3.5 h-3.5" /> Baseline Overview Comparison
                  </h3>
                  <ResponsiveContainer width="100%" height={160}>
                    <BarChart data={overviewData} margin={{ left: 0, right: 8, top: 4, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#94a3b8" }} />
                      <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Legend wrapperStyle={{ fontSize: 10 }} />
                      <Bar dataKey="a" name={fileA.name.replace(/\.[^.]+$/, "")} fill="#60a5fa" radius={[3,3,0,0]} />
                      <Bar dataKey="b" name={fileB.name.replace(/\.[^.]+$/, "")} fill="#34d399" radius={[3,3,0,0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="bg-card border border-border/50 rounded-xl p-4">
                  <h3 className="text-xs font-semibold text-muted-foreground mb-3 flex items-center gap-1.5">
                    <BarChart3 className="w-3.5 h-3.5" /> Change Distribution
                  </h3>
                  <ResponsiveContainer width="100%" height={160}>
                    <RadarChart data={changeRadarData} cx="50%" cy="50%" outerRadius={60}>
                      <PolarGrid stroke="#1e293b" />
                      <PolarAngleAxis dataKey="axis" tick={{ fontSize: 9, fill: "#94a3b8" }} />
                      <PolarRadiusAxis tick={false} />
                      <Radar dataKey="value" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.2} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Filters and export */}
            <div className="flex flex-wrap gap-2 items-center justify-between">
              <div className="flex gap-2 flex-wrap">
                {(["all", "added", "removed", "modified"] as const).map(f => (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border capitalize transition-all
                      ${filter === f
                        ? "bg-primary text-primary-foreground border-primary"
                        : "border-border/50 text-muted-foreground hover:border-primary/40"}`}
                  >
                    {f} {f !== "all" ? `(${counts[f as keyof typeof counts]})` : `(${(counts.added + counts.removed + counts.modified)})`}
                  </button>
                ))}
                <button
                  onClick={() => setShowUnchanged(v => !v)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-border/50 text-muted-foreground hover:border-primary/40 transition-all"
                >
                  {showUnchanged ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {showUnchanged ? "Hide Unchanged" : "Show Unchanged"}
                </button>
              </div>
              <button
                onClick={exportCSV}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-primary/30 text-primary hover:bg-primary/10 transition-all"
              >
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
                  const sevCfg = SEV[maxSev];
                  return (
                    <div key={item.id} className={`bg-card border rounded-xl overflow-hidden
                      ${item.changeType === "added" ? "border-green-400/20" :
                        item.changeType === "removed" ? "border-red-400/20" :
                        maxSev === "critical" ? "border-red-400/20" :
                        maxSev === "major" ? "border-yellow-400/20" : "border-border/50"}`}>
                      <button
                        className="w-full flex items-center gap-3 p-3 text-left hover:bg-white/3 transition-colors"
                        onClick={() => toggleExpand(item.id)}
                      >
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${badge.text} ${badge.bg} ${badge.border} flex-shrink-0`}>
                          {badge.label}
                        </span>
                        <span className="text-xs font-mono text-muted-foreground flex-shrink-0">{item.id}</span>
                        <span className="text-sm font-medium flex-1 truncate">{item.name}</span>
                        {item.fields.length > 0 && (
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${sevCfg.text} ${sevCfg.bg} ${sevCfg.border} flex-shrink-0 hidden sm:flex items-center gap-1`}>
                            {maxSev.toUpperCase()} · {item.fields.length} field{item.fields.length !== 1 ? "s" : ""}
                          </span>
                        )}
                        {isExpanded ? <ChevronUp className="w-4 h-4 text-muted-foreground flex-shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground flex-shrink-0" />}
                      </button>

                      {isExpanded && (
                        <div className="border-t border-border/30 p-3 space-y-1.5">
                          {item.changeType === "added" && (
                            <p className="text-xs text-green-400 px-2">This activity was added in Baseline B — not present in Baseline A.</p>
                          )}
                          {item.changeType === "removed" && (
                            <p className="text-xs text-red-400 px-2">This activity was removed — present in Baseline A but not Baseline B.</p>
                          )}
                          {item.fields.map((f, i) => {
                            const sc = SEV[f.severity];
                            const isNum = typeof f.before === "number" || typeof f.after === "number";
                            const delta = f.delta ?? 0;
                            const pct   = f.pctChange ?? 0;
                            return (
                              <div key={i} className={`flex items-center gap-3 px-3 py-2 rounded-lg border ${sc.border} ${sc.bg}`}>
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

            {/* Intelligence summary */}
            {diffItems.length > 0 && (
              <div className="bg-card border border-primary/20 rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-primary" />
                  <span className="text-sm font-bold">Comparison Intelligence Brief</span>
                </div>
                <div className="space-y-2 text-xs text-muted-foreground leading-relaxed">
                  {counts.added + counts.removed + counts.modified === 0 && (
                    <p className="text-green-400">No differences detected — the two baselines are functionally identical for all matched activity IDs.</p>
                  )}
                  {counts.modified > 0 && (
                    <p>
                      <span className="text-yellow-300 font-semibold">{counts.modified} activities were modified</span> between the two baselines.
                      {budgetDelta !== 0 && (
                        <> Total budget {budgetDelta > 0 ? "increased" : "decreased"} by{" "}
                          <span className={budgetDelta > 0 ? "text-red-300 font-semibold" : "text-green-300 font-semibold"}>{fmt$(Math.abs(budgetDelta))}</span>.
                        </>
                      )}
                    </p>
                  )}
                  {counts.added > 0 && (
                    <p><span className="text-green-300 font-semibold">{counts.added} new activities</span> were added in Baseline B — verify scope alignment and ensure WBS codes are approved.</p>
                  )}
                  {counts.removed > 0 && (
                    <p><span className="text-red-300 font-semibold">{counts.removed} activities were removed</span> — descope must be formally approved and impact documented in the change log.</p>
                  )}
                  {diffItems.some(d => d.fields.some(f => f.severity === "critical")) && (
                    <p className="text-red-300 font-semibold">Critical-severity changes detected (≥25% variance in cost or duration). These require formal change control and baseline re-approval.</p>
                  )}
                </div>
              </div>
            )}

            {/* ── Project Intelligence Bridge ──────────────────────────────── */}
            <div className="bg-card border border-primary/30 rounded-xl overflow-hidden">
              <div className="flex items-center gap-2 px-5 py-3 border-b border-primary/20 bg-primary/5">
                <Zap className="w-4 h-4 text-primary" />
                <span className="text-sm font-bold">Take this to a project</span>
                <span className="text-[10px] text-muted-foreground ml-1">— link findings to your intelligence layer</span>
              </div>
              <div className="p-4 space-y-3">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Guardian Posse QS connects this comparison to your live project — files feed the Knowledge Bank, findings post to the Intelligence Notebook, and the Site Brief updates automatically.
                </p>
                <div className="grid sm:grid-cols-3 gap-2">
                  {[
                    { icon: <FileSearch className="w-3.5 h-3.5" />, label: "Document Intelligence", desc: "Upload files to Knowledge Bank and create or enrich a project", href: `${GQS_URL}/documents` },
                    { icon: <NotebookPen className="w-3.5 h-3.5" />, label: "Intelligence Notebook", desc: "Comparison auto-posts an intel note when run inside a project", href: `${GQS_URL}/projects` },
                    { icon: <BookOpen className="w-3.5 h-3.5" />, label: "Site Intelligence Brief", desc: "Live project brief updated from comparison findings", href: `${GQS_URL}/projects` },
                  ].map(item => (
                    <a
                      key={item.label}
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex flex-col gap-2 p-3 rounded-xl border border-border/50 hover:border-primary/40 bg-background hover:bg-primary/5 transition-all group"
                    >
                      <div className="flex items-center gap-2 text-primary">{item.icon}<span className="text-xs font-bold">{item.label}</span></div>
                      <p className="text-[10px] text-muted-foreground leading-relaxed">{item.desc}</p>
                      <div className="flex items-center gap-1 text-[10px] text-primary font-semibold mt-auto opacity-0 group-hover:opacity-100 transition-opacity">
                        Open <ArrowRight className="w-3 h-3" />
                      </div>
                    </a>
                  ))}
                </div>
                <a
                  href={`${GQS_URL}/documents`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:bg-primary/90 transition-all"
                >
                  <Sparkles className="w-4 h-4" /> Open Guardian Posse QS <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>

          </div>
        )}
      </div>
    </div>
  );
}
