import { useState, useCallback, useRef, useEffect } from "react";
import { getApiBase, apiHeaders } from "@/lib/api";
import { flagAndRedact } from "@workspace/nucleus-pcm";
import {
  Upload, FileText, CheckCircle2, AlertTriangle, ChevronDown, ChevronUp,
  Database, Eye, Shield, TrendingUp, Activity, GitBranch, Calendar,
  BarChart3, Cpu, Info, X, FileCode2, ListChecks, Clock,
  Image, BookOpen, Trash2, Sparkles, FileSpreadsheet, FileImage,
  FolderOpen, Brain, HardHat, Radiation, Lightbulb, History, User,
  FileCheck2, RefreshCw
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RegContextPanel } from "@/components/RegContextPanel";

const API_BASE = getApiBase();

const KNOWLEDGE_BANK_KEY = "kojie_knowledge_bank";

// ── Brand colours ─────────────────────────────────────────────────────────────
const AGENT_COLORS: Record<string, string> = {
  blue: "text-blue-400 bg-blue-500/10 border-blue-500/30",
  teal: "text-teal-400 bg-teal-500/10 border-teal-500/30",
  violet: "text-violet-400 bg-violet-500/10 border-violet-500/30",
  orange: "text-orange-400 bg-orange-500/10 border-orange-500/30",
};

const AGENT_ICONS: Record<string, React.ReactNode> = {
  AiOracle: <Eye className="w-3.5 h-3.5" />,
  DataWizard: <Database className="w-3.5 h-3.5" />,
  ComplianceChief: <Shield className="w-3.5 h-3.5" />,
  SecuritySentinel: <TrendingUp className="w-3.5 h-3.5" />,
};

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  TK_Complete: { label: "Complete", color: "text-primary" },
  TK_Active: { label: "In Progress", color: "text-yellow-400" },
  TK_NotStart: { label: "Not Started", color: "text-muted-foreground" },
};

const TYPE_LABELS: Record<string, string> = {
  TT_Task: "Regular Activity", TT_Mile: "Milestone", TT_FinMile: "Finish Milestone",
  TT_StartMile: "Start Milestone", TT_LOE: "Level of Effort", TT_Rsrc: "Resource Dependent", TT_WBS: "WBS Summary",
};

const REL_LABELS: Record<string, string> = {
  PR_FS: "Finish → Start", PR_SS: "Start → Start", PR_FF: "Finish → Finish", PR_SF: "Start → Finish",
};

// ── File type helpers ─────────────────────────────────────────────────────────
const FILE_TYPE_MAP: Record<string, { label: string; icon: React.ReactNode; color: string; mimeTypes: string[] }> = {
  xer:  { label: "Primavera XER",  icon: <FileCode2 className="w-5 h-5" />,    color: "text-cyan-400",   mimeTypes: ["text/plain", "application/xer"] },
  docx: { label: "Word Document",  icon: <FileText className="w-5 h-5" />,     color: "text-blue-400",   mimeTypes: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/msword"] },
  pdf:  { label: "PDF Document",   icon: <BookOpen className="w-5 h-5" />,     color: "text-red-400",    mimeTypes: ["application/pdf"] },
  xlsx: { label: "Excel / XLSX",   icon: <FileSpreadsheet className="w-5 h-5" />, color: "text-green-400", mimeTypes: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.ms-excel"] },
  img:  { label: "Site Photo",     icon: <FileImage className="w-5 h-5" />,    color: "text-yellow-400", mimeTypes: ["image/jpeg", "image/png", "image/webp", "image/tiff", "image/gif"] },
  txt:  { label: "Text / CSV",     icon: <FileText className="w-5 h-5" />,     color: "text-primary",    mimeTypes: ["text/plain", "text/csv", "text/markdown"] },
};

function getFileTypeMeta(filename: string, mimeType: string) {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "xer") return FILE_TYPE_MAP.xer;
  if (["docx", "doc"].includes(ext)) return FILE_TYPE_MAP.docx;
  if (ext === "pdf") return FILE_TYPE_MAP.pdf;
  if (["xlsx", "xls"].includes(ext)) return FILE_TYPE_MAP.xlsx;
  if (["jpg", "jpeg", "png", "webp", "gif", "tif", "tiff", "heic"].includes(ext)) return FILE_TYPE_MAP.img;
  return FILE_TYPE_MAP.txt;
}

const ACCEPTED_TYPES = ".xer,.docx,.doc,.pdf,.xlsx,.xls,.jpg,.jpeg,.png,.webp,.tif,.tiff,.heic,.txt,.csv,.md";

// ── Helpers ───────────────────────────────────────────────────────────────────
function StatBox({ icon: Icon, label, value, sub, color = "text-primary" }: {
  icon: React.ElementType; label: string; value: string | number; sub?: string; color?: string;
}) {
  return (
    <div className="bg-card border border-border rounded-xl p-4 flex flex-col gap-1">
      <div className="flex items-center gap-2 mb-1">
        <Icon className={`w-3.5 h-3.5 ${color}`} />
        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{label}</span>
      </div>
      <p className={`text-2xl font-mono font-bold ${color}`}>{value}</p>
      {sub && <p className="text-[10px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

function HealthRing({ score }: { score: number }) {
  const r = 28; const circ = 2 * Math.PI * r;
  const color = score >= 80 ? "#00ffc8" : score >= 60 ? "#facc15" : "#f97316";
  return (
    <div className="relative w-16 h-16">
      <svg viewBox="0 0 72 72" className="w-full h-full -rotate-90">
        <circle cx="36" cy="36" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="6" />
        <circle cx="36" cy="36" r={r} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${(score / 100) * circ} ${circ}`} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <p className="text-sm font-bold font-mono" style={{ color }}>{score}</p>
      </div>
    </div>
  );
}

function Section({ title, icon: Icon, children, defaultOpen = true }: {
  title: string; icon: React.ElementType; children: React.ReactNode; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between p-4 hover:bg-muted/20 transition-colors">
        <div className="flex items-center gap-2">
          <Icon className="w-4 h-4 text-primary" />
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-foreground">{title}</span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
      </button>
      {open && <div className="px-4 pb-4">{children}</div>}
    </div>
  );
}

// ── Drop Zone ─────────────────────────────────────────────────────────────────
function DropZone({ onFiles, loading }: { onFiles: (files: File[]) => void; loading: boolean }) {
  const [dragging, setDragging] = useState(false);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault(); setDragging(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) onFiles(files);
  }, [onFiles]);

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length > 0) onFiles(files);
    e.target.value = "";
  }, [onFiles]);

  return (
    <label
      className={`block w-full border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all duration-300 ${dragging ? "border-primary/80 bg-primary/10 scale-[1.01]" : "border-border hover:border-primary/40 hover:bg-primary/5"}`}
      onDragOver={e => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      <input type="file" className="sr-only" multiple accept={ACCEPTED_TYPES} onChange={handleChange} disabled={loading} />
      <div className="flex flex-col items-center gap-4">
        <div className={`w-16 h-16 rounded-2xl flex items-center justify-center transition-all duration-300 ${dragging ? "bg-primary/20 shadow-[0_0_24px_rgba(0,255,200,0.3)]" : "bg-muted"}`}>
          {loading ? <div className="w-7 h-7 rounded-full border-2 border-primary border-t-transparent animate-spin" /> : <Upload className={`w-8 h-8 ${dragging ? "text-primary" : "text-muted-foreground"}`} />}
        </div>
        <div>
          <p className="text-base font-bold text-foreground mb-1">
            {loading ? "Analysing with Kojie…" : "Drop files here or click to browse"}
          </p>
          <p className="text-sm text-muted-foreground mb-3">
            {loading ? "Guardian Posse agents are extracting intelligence…" : "Upload any mix of documents and photos"}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {Object.values(FILE_TYPE_MAP).map(ft => (
              <span key={ft.label} className={`text-[10px] font-mono px-2 py-1 rounded-full border border-border bg-background/50 ${ft.color}`}>
                {ft.label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </label>
  );
}

// ── Knowledge Bank Panel ──────────────────────────────────────────────────────
interface KnowledgeEntry {
  id: string;
  filename: string;
  fileType: string;
  parsedAt: string;
  documentCategory: string;
  keyFindings: string[];
  summary: string;
  address?: string;
  clientName?: string;
  projectType?: string;
  suggestedName?: string;
  fullResult?: any;
  isXer?: boolean;
}

interface KnowledgeBank {
  entries: KnowledgeEntry[];
  consolidated: {
    summary: string;
    suggestedName?: string;
    address?: string;
    clientName?: string;
    projectType?: string;
    keyFindings: string[];
  };
}

function KnowledgeBankPanel({
  bank, onClear, onRemove, onFeedToProject, onRestoreResult, activeId,
}: {
  bank: KnowledgeBank;
  onClear: () => void;
  onRemove: (id: string) => void;
  onFeedToProject: () => void;
  onRestoreResult: (entry: KnowledgeEntry) => void;
  activeId: string | null;
}) {
  const [open, setOpen] = useState(true);

  const typeIcon = (ft: string) => {
    if (ft === "docx") return <FileText className="w-3.5 h-3.5 text-blue-400" />;
    if (ft === "pdf") return <BookOpen className="w-3.5 h-3.5 text-red-400" />;
    if (ft === "xlsx") return <FileSpreadsheet className="w-3.5 h-3.5 text-green-400" />;
    if (ft === "image") return <FileImage className="w-3.5 h-3.5 text-yellow-400" />;
    if (ft === "xer") return <FileCode2 className="w-3.5 h-3.5 text-cyan-400" />;
    return <FileText className="w-3.5 h-3.5 text-primary" />;
  };

  return (
    <div className="rounded-2xl border border-primary/30 bg-primary/5 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-primary/20 bg-primary/10">
        <div className="flex items-center gap-2">
          <Brain className="w-4 h-4 text-primary" />
          <span className="text-sm font-bold text-foreground">Knowledge Bank</span>
          <Badge className="text-[9px] bg-primary/20 text-primary border-primary/30 font-mono">{bank.entries.length} DOC{bank.entries.length !== 1 ? "S" : ""}</Badge>
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={onFeedToProject}
            size="sm"
            className="bg-primary text-primary-foreground text-xs font-bold h-7 px-3 shadow-md shadow-primary/20"
          >
            <Sparkles className="w-3 h-3 mr-1.5" />
            Feed to New Project
          </Button>
          <Button variant="ghost" size="sm" onClick={onClear} className="h-7 px-2 text-muted-foreground hover:text-destructive">
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
          <button onClick={() => setOpen(o => !o)} className="text-muted-foreground hover:text-foreground transition-colors">
            {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="p-4 space-y-4">
          {/* Consolidated insights */}
          {bank.consolidated.keyFindings.length > 0 && (
            <div className="space-y-2">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1.5"><Lightbulb className="w-3 h-3 text-primary" /> AI Extracted Insights</p>
              <div className="grid grid-cols-1 gap-1.5">
                {bank.consolidated.keyFindings.slice(0, 8).map((f, i) => (
                  <div key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary shrink-0 mt-1.5" />
                    {f}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Auto-filled fields */}
          {(bank.consolidated.address || bank.consolidated.clientName || bank.consolidated.suggestedName) && (
            <div className="grid grid-cols-3 gap-2">
              {bank.consolidated.suggestedName && (
                <div className="p-2.5 rounded-lg bg-background/60 border border-border/50">
                  <p className="text-[9px] font-mono text-muted-foreground uppercase">Project Name</p>
                  <p className="text-[11px] font-bold text-foreground mt-0.5 truncate">{bank.consolidated.suggestedName}</p>
                </div>
              )}
              {bank.consolidated.clientName && (
                <div className="p-2.5 rounded-lg bg-background/60 border border-border/50">
                  <p className="text-[9px] font-mono text-muted-foreground uppercase">Client</p>
                  <p className="text-[11px] font-bold text-foreground mt-0.5 truncate">{bank.consolidated.clientName}</p>
                </div>
              )}
              {bank.consolidated.address && (
                <div className="p-2.5 rounded-lg bg-background/60 border border-border/50">
                  <p className="text-[9px] font-mono text-muted-foreground uppercase">Site Address</p>
                  <p className="text-[11px] font-bold text-foreground mt-0.5 truncate">{bank.consolidated.address}</p>
                </div>
              )}
            </div>
          )}

          {/* Document list — click to restore analysis */}
          <div className="space-y-1.5">
            <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Eye className="w-3 h-3 text-primary" /> Click a document to view its analysis
            </p>
            {bank.entries.map(entry => {
              const isActive = activeId === entry.id;
              const hasResult = !!entry.fullResult;
              return (
                <div
                  key={entry.id}
                  className={`flex items-start gap-3 p-2.5 rounded-lg border group transition-all duration-200 ${
                    isActive
                      ? "bg-primary/10 border-primary/40 ring-1 ring-primary/20"
                      : hasResult
                      ? "bg-background/50 border-border/40 hover:bg-primary/5 hover:border-primary/30 cursor-pointer"
                      : "bg-background/30 border-border/30 opacity-60"
                  }`}
                  onClick={() => hasResult && onRestoreResult(entry)}
                  title={hasResult ? "Click to view analysis results" : "No saved analysis for this document"}
                >
                  <div className="shrink-0 mt-0.5">{typeIcon(entry.fileType)}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className={`text-[11px] font-bold truncate ${isActive ? "text-primary" : "text-foreground"}`}>{entry.filename}</p>
                      {isActive && <Badge className="text-[8px] bg-primary/20 text-primary border-primary/30 font-mono shrink-0">VIEWING</Badge>}
                      {!isActive && hasResult && <Eye className="w-2.5 h-2.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />}
                    </div>
                    <p className="text-[10px] text-muted-foreground">{entry.documentCategory} · {new Date(entry.parsedAt).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}</p>
                    {entry.keyFindings.length > 0 && (
                      <p className="text-[10px] text-primary mt-0.5 truncate">{entry.keyFindings[0]}</p>
                    )}
                  </div>
                  <button
                    onClick={e => { e.stopPropagation(); onRemove(entry.id); }}
                    className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all shrink-0 mt-0.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          <p className="text-[10px] text-muted-foreground text-center">
            Click "Feed to New Project" to auto-populate your next project with this knowledge.
          </p>
        </div>
      )}
    </div>
  );
}

// ── Activity Reasoning Engine ─────────────────────────────────────────────────
function buildReasoning(a: any, project: any): { risk: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"; riskColor: string; agents: { name: string; color: string; icon: string; reasoning: string }[] } {
  const floatHrs = parseFloat(a.float ?? "999");
  const floatDays = isNaN(floatHrs) ? 999 : floatHrs / 8;
  const pct = parseFloat(a.pct ?? "0");
  const dur = a.durationDays ?? 0;

  const risk: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" =
    floatDays < 0 ? "CRITICAL" :
    floatDays === 0 ? "HIGH" :
    floatDays <= 5 ? "MEDIUM" : "LOW";

  const riskColor =
    risk === "CRITICAL" ? "text-red-400" :
    risk === "HIGH" ? "text-orange-400" :
    risk === "MEDIUM" ? "text-yellow-400" : "text-green-400";

  const dateRange = a.start && a.end ? `${a.start} → ${a.end}` : "No dates set";
  const baselineRange = a.baselineStart && a.baselineEnd ? `${a.baselineStart} → ${a.baselineEnd}` : null;
  const statusLabel = STATUS_LABELS[a.status]?.label ?? a.status ?? "Unknown";

  const agents = [
    {
      name: "SecuritySentinel",
      color: "orange",
      icon: "🔒",
      reasoning: [
        floatDays < 0
          ? `⚠ This activity is behind its baseline by ${Math.abs(floatDays).toFixed(1)} days — cascade risk to all successors.`
          : floatDays === 0
          ? `This activity sits on the critical path with zero float. Any delay flows directly to project completion.`
          : `Float of ${floatDays.toFixed(1)} days provides limited buffer — monitor closely.`,
        a.predecessors > 0 ? `Depends on ${a.predecessors} predecessor(s) — upstream delays will directly impact this asset.` : "No predecessors — can start independently but monitor for resource conflicts.",
        a.successors > 0 ? `${a.successors} downstream activit${a.successors === 1 ? "y" : "ies"} depend on this asset completing on time.` : "No successors linked — end-of-chain activity.",
        !a.start ? "⚠ No scheduled dates — chain of custody cannot be established. Assign dates immediately." : `Dates verified: ${dateRange}`,
      ].join(" "),
    },
    {
      name: "AiOracle",
      color: "blue",
      icon: "🧠",
      reasoning: [
        `Baseline position: ${baselineRange ?? dateRange}. Current status: ${statusLabel} — ${pct.toFixed(0)}% complete.`,
        floatDays < 0
          ? `Critical — schedule is ${Math.abs(floatDays).toFixed(1)} days behind the baseline. Immediate recovery action required to avoid project end-date slip.`
          : floatDays === 0
          ? `On the critical path. No buffer. Even a single-day delay will move the project completion date.`
          : `Float of ${floatDays.toFixed(1)} days means this activity can slip up to ${floatDays.toFixed(0)} day${floatDays !== 1 ? "s" : ""} before impacting the project end date.`,
        dur > 0 ? `Planned duration: ${dur} day${dur !== 1 ? "s" : ""}${dur > 20 ? " — long-lead activity, increase monitoring frequency" : dur > 10 ? " — medium-duration, schedule weekly check-ins" : " — short activity, confirm resources are pre-assigned"}.` : "Duration not set — risk of schedule growth.",
        project?.planStart && project?.planEnd ? `Project baseline runs ${project.planStart} → ${project.planEnd}.` : "Project baseline dates not established.",
      ].join(" "),
    },
    {
      name: "DataWizard",
      color: "teal",
      icon: "📊",
      reasoning: [
        `Activity progress: ${pct.toFixed(0)}%. ${a.status === "TK_Complete" ? "✓ Complete — verify actuals are recorded in baseline." : a.status === "TK_Active" ? `In progress — needs to reach 100% before end date ${a.end ?? "TBD"}.` : "Not yet started."}`,
        floatDays < 0 ? `Negative float of ${floatDays.toFixed(1)} days — statistical recovery probability decreases rapidly after 5+ day slippage.`
          : `Float health: ${floatDays <= 0 ? "CRITICAL" : floatDays <= 5 ? "LOW" : floatDays <= 20 ? "MODERATE" : "HEALTHY"}.`,
        a.predecessors + a.successors > 0
          ? `Network density: ${a.predecessors} in-links, ${a.successors} out-links — this asset has ${a.predecessors + a.successors > 5 ? "high" : "moderate"} schedule interconnectivity.`
          : "Isolated activity — low network connectivity, verify logic links are complete.",
        dur > 0 ? `Duration: ${dur} days. If behind: consider parallel working, resource surge, or scope reduction to recover.` : "Zero or missing duration — correct before next schedule update.",
      ].join(" "),
    },
    {
      name: "ComplianceChief",
      color: "violet",
      icon: "⚖️",
      reasoning: [
        a.status === "TK_NotStart" && floatDays <= 5
          ? `⚠ Activity not started with only ${floatDays.toFixed(1)} days float — potential contractual milestone exposure.`
          : a.status === "TK_Complete"
          ? "✓ Complete — ensure completion documentation, sign-off records and as-built dates are filed."
          : "Verify that progress claims and payment milestones align with this activity's completion percentages.",
        baselineRange ? `Contract baseline locked at: ${baselineRange}. Any variation from this baseline must be captured via formal extension of time (EOT) notice.` : "No baseline dates set — this creates contractual exposure. Establish baseline immediately.",
        a.successors > 2 ? `This activity is a high-impact predecessor to ${a.successors} activities — a delay trigger for potential concurrent delay or disruption claims.` : "Low successor impact — standard monitoring protocol applies.",
        floatDays < 0 ? "URGENT: Negative float triggers delay notice obligations under most nuclear decommissioning contracts. Issue formal notice within 48 hours." : "No immediate contractual action required — maintain regular progress reporting.",
      ].join(" "),
    },
  ];

  return { risk, riskColor, agents };
}

// ── Clickable Critical Activity Card ─────────────────────────────────────────
function CriticalActivityCard({ a, project }: { a: any; project: any }) {
  const [open, setOpen] = useState(false);
  const { risk, riskColor, agents } = buildReasoning(a, project);
  const floatDays = (parseFloat(a.float ?? "999") / 8);
  const pct = parseFloat(a.pct ?? "0");

  const riskBg =
    risk === "CRITICAL" ? "border-red-500/30 hover:border-red-500/50" :
    risk === "HIGH" ? "border-orange-500/30 hover:border-orange-500/50" :
    risk === "MEDIUM" ? "border-yellow-500/30 hover:border-yellow-500/50" :
    "border-border hover:border-primary/30";

  const riskBadgeBg =
    risk === "CRITICAL" ? "bg-red-500/20 text-red-400 border-red-500/30" :
    risk === "HIGH" ? "bg-orange-500/20 text-orange-400 border-orange-500/30" :
    risk === "MEDIUM" ? "bg-yellow-500/20 text-yellow-400 border-yellow-500/30" :
    "bg-primary/20 text-primary border-primary/30";

  return (
    <div className={`rounded-xl border bg-background/50 transition-all duration-200 ${riskBg}`}>
      {/* Clickable header */}
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-start gap-3 p-3 text-left hover:bg-white/[0.02] transition-colors"
      >
        <div className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${risk === "CRITICAL" ? "bg-red-400 animate-pulse" : risk === "HIGH" ? "bg-orange-400" : risk === "MEDIUM" ? "bg-yellow-400" : "bg-primary"}`} />
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold text-foreground truncate">{a.name}</p>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            <span className="text-[10px] font-mono text-muted-foreground">{a.code}</span>
            {a.start && <span className="text-[10px] text-muted-foreground">{a.start}{a.end ? ` → ${a.end}` : ""}</span>}
            {a.durationDays > 0 && <span className="text-[10px] text-muted-foreground">{a.durationDays}d</span>}
          </div>
          {/* Mini progress bar */}
          {pct > 0 && (
            <div className="mt-1.5 h-1 w-full bg-white/5 rounded-full overflow-hidden">
              <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${Math.min(100, pct)}%` }} />
            </div>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Badge className={`text-[9px] font-mono border ${riskBadgeBg}`}>{risk}</Badge>
          <span className={`text-[10px] font-mono ${STATUS_LABELS[a.status]?.color ?? "text-muted-foreground"}`}>
            {STATUS_LABELS[a.status]?.label ?? a.status}
          </span>
          {open ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />}
        </div>
      </button>

      {/* Reasoning panel */}
      {open && (
        <div className="border-t border-border/50 p-3 space-y-3">
          {/* Float + position row */}
          <div className="grid grid-cols-3 gap-2">
            <div className="p-2 rounded-lg bg-card border border-border text-center">
              <p className="text-[9px] font-mono text-muted-foreground uppercase">Float</p>
              <p className={`text-sm font-mono font-bold ${riskColor}`}>{isNaN(floatDays) ? "—" : `${floatDays.toFixed(1)}d`}</p>
            </div>
            <div className="p-2 rounded-lg bg-card border border-border text-center">
              <p className="text-[9px] font-mono text-muted-foreground uppercase">Progress</p>
              <p className="text-sm font-mono font-bold text-primary">{pct.toFixed(0)}%</p>
            </div>
            <div className="p-2 rounded-lg bg-card border border-border text-center">
              <p className="text-[9px] font-mono text-muted-foreground uppercase">Links</p>
              <p className="text-sm font-mono font-bold text-cyan-400">{(a.predecessors ?? 0) + (a.successors ?? 0)}</p>
            </div>
          </div>

          {/* Baseline dates */}
          {(a.baselineStart || a.baselineEnd) && (
            <div className="p-2.5 rounded-lg bg-primary/5 border border-primary/20">
              <p className="text-[9px] font-mono text-primary uppercase mb-1">Baseline Position</p>
              <p className="text-[11px] text-foreground font-mono">{a.baselineStart ?? "—"} → {a.baselineEnd ?? "—"}</p>
            </div>
          )}

          {/* Agent reasoning */}
          <div className="space-y-2">
            <p className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Cpu className="w-3 h-3 text-primary" /> Guardian Posse Reasoning
            </p>
            {agents.map(agent => (
              <div key={agent.name} className={`rounded-lg border p-2.5 ${AGENT_COLORS[agent.color] ?? "bg-card border-border"}`}>
                <div className="flex items-center gap-1.5 mb-1.5">
                  <span className="text-[11px]">{agent.icon}</span>
                  <span className="text-[10px] font-bold">{agent.name}</span>
                </div>
                <p className="text-[11px] opacity-80 leading-relaxed">{agent.reasoning}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Asset Tracker ─────────────────────────────────────────────────────────────
function AssetTracker({ activities, project }: { activities: any[]; project: any }) {
  const [selected, setSelected] = useState<any | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "critical" | "active" | "notstart">("all");

  const filtered = activities.filter(a => {
    const matchSearch = !search || a.name?.toLowerCase().includes(search.toLowerCase()) || a.code?.toLowerCase().includes(search.toLowerCase());
    const matchFilter =
      filter === "all" ? true :
      filter === "critical" ? a.isCritical :
      filter === "active" ? a.status === "TK_Active" :
      filter === "notstart" ? a.status === "TK_NotStart" : true;
    return matchSearch && matchFilter;
  });

  const { risk: selRisk, riskColor: selRiskColor, agents: selAgents } = selected ? buildReasoning(selected, project) : { risk: "LOW" as const, riskColor: "", agents: [] };

  return (
    <div className="space-y-3">
      {/* Search + filter bar */}
      <div className="flex gap-2 flex-wrap">
        <div className="flex-1 min-w-40 relative">
          <input
            type="text"
            placeholder="Search assets…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full text-xs bg-background/60 border border-border rounded-lg px-3 py-1.5 text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/40"
          />
        </div>
        {(["all", "critical", "active", "notstart"] as const).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`text-[10px] font-mono px-2.5 py-1 rounded-lg border transition-colors ${filter === f ? "bg-primary/20 text-primary border-primary/40" : "bg-background/40 text-muted-foreground border-border hover:border-primary/20"}`}
          >
            {f === "all" ? `All (${activities.length})` : f === "critical" ? `Critical (${activities.filter(a => a.isCritical).length})` : f === "active" ? `Active (${activities.filter(a => a.status === "TK_Active").length})` : `Not Started (${activities.filter(a => a.status === "TK_NotStart").length})`}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Asset list */}
        <div className="space-y-1.5 max-h-96 overflow-y-auto pr-1">
          {filtered.slice(0, 60).map((a, i) => {
            const floatDays = parseFloat(a.float ?? "999") / 8;
            const riskLevel = floatDays < 0 ? "CRITICAL" : floatDays === 0 ? "HIGH" : floatDays <= 5 ? "MEDIUM" : "LOW";
            const dotColor = riskLevel === "CRITICAL" ? "bg-red-400 animate-pulse" : riskLevel === "HIGH" ? "bg-orange-400" : riskLevel === "MEDIUM" ? "bg-yellow-400" : "bg-primary/40";
            const isSelected = selected?.code === a.code;

            return (
              <button
                key={i}
                onClick={() => setSelected(isSelected ? null : a)}
                className={`w-full flex items-start gap-2.5 p-2.5 rounded-lg border text-left transition-all duration-150 ${isSelected ? "bg-primary/10 border-primary/40 shadow-[0_0_12px_rgba(0,255,200,0.08)]" : "bg-background/40 border-border hover:border-primary/20 hover:bg-primary/5"}`}
              >
                <div className={`w-1.5 h-1.5 rounded-full shrink-0 mt-1.5 ${dotColor}`} />
                <div className="flex-1 min-w-0">
                  <p className="text-[11px] font-bold text-foreground truncate">{a.name}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[9px] font-mono text-muted-foreground">{a.code}</span>
                    {a.durationDays > 0 && <span className="text-[9px] text-muted-foreground">{a.durationDays}d</span>}
                    {a.isCritical && <span className="text-[9px] font-mono text-orange-400">CRITICAL</span>}
                  </div>
                  {(a.pct ?? 0) > 0 && (
                    <div className="mt-1 h-0.5 w-full bg-white/5 rounded-full overflow-hidden">
                      <div className="h-full bg-primary/60 rounded-full" style={{ width: `${Math.min(100, a.pct)}%` }} />
                    </div>
                  )}
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span className={`text-[9px] font-mono ${STATUS_LABELS[a.status]?.color ?? "text-muted-foreground"}`}>
                    {STATUS_LABELS[a.status]?.label ?? a.status}
                  </span>
                  {!isNaN(floatDays) && floatDays < 999 && (
                    <span className={`text-[9px] font-mono ${floatDays < 0 ? "text-red-400" : floatDays === 0 ? "text-orange-400" : "text-muted-foreground"}`}>
                      {floatDays.toFixed(0)}d float
                    </span>
                  )}
                </div>
              </button>
            );
          })}
          {filtered.length === 0 && <p className="text-xs text-muted-foreground text-center py-4">No assets match your filter.</p>}
          {filtered.length > 60 && <p className="text-[10px] text-muted-foreground text-center py-2">Showing 60 of {filtered.length} — refine search to see more</p>}
        </div>

        {/* Reasoning panel */}
        <div>
          {selected ? (
            <div className="rounded-xl border border-primary/20 bg-primary/5 overflow-hidden">
              <div className="px-4 py-3 border-b border-primary/20 bg-primary/10">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-foreground">{selected.name}</p>
                    <p className="text-[10px] font-mono text-muted-foreground">{selected.code} · {selected.durationDays}d</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className={`text-[9px] font-mono border ${selRisk === "CRITICAL" ? "bg-red-500/20 text-red-400 border-red-500/30" : selRisk === "HIGH" ? "bg-orange-500/20 text-orange-400 border-orange-500/30" : selRisk === "MEDIUM" ? "bg-yellow-500/20 text-yellow-400 border-yellow-500/30" : "bg-primary/20 text-primary border-primary/30"}`}>
                      {selRisk} RISK
                    </Badge>
                    <button onClick={() => setSelected(null)} className="text-muted-foreground hover:text-foreground">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
              <div className="p-4 space-y-3 max-h-80 overflow-y-auto">
                {/* Stats row */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: "Float", value: isNaN(parseFloat(selected.float ?? "")) ? "—" : `${(parseFloat(selected.float) / 8).toFixed(1)}d`, color: selRiskColor },
                    { label: "Progress", value: `${(selected.pct ?? 0).toFixed(0)}%`, color: "text-primary" },
                    { label: "Links", value: `${(selected.predecessors ?? 0) + (selected.successors ?? 0)}`, color: "text-cyan-400" },
                  ].map(s => (
                    <div key={s.label} className="text-center p-2 rounded-lg bg-background/60 border border-border">
                      <p className="text-[9px] font-mono text-muted-foreground uppercase">{s.label}</p>
                      <p className={`text-sm font-mono font-bold ${s.color}`}>{s.value}</p>
                    </div>
                  ))}
                </div>

                {/* Baseline */}
                {(selected.baselineStart || selected.baselineEnd) && (
                  <div className="p-2.5 rounded-lg bg-primary/5 border border-primary/20">
                    <p className="text-[9px] font-mono text-primary uppercase mb-1">Baseline Position</p>
                    <p className="text-[11px] text-foreground font-mono">{selected.baselineStart ?? "—"} → {selected.baselineEnd ?? "—"}</p>
                    {selected.start && <p className="text-[11px] text-muted-foreground font-mono mt-0.5">Current: {selected.start} → {selected.end ?? "—"}</p>}
                  </div>
                )}

                {/* Agent reasoning */}
                <div className="space-y-2">
                  <p className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider">Guardian Posse Reasoning</p>
                  {selAgents.map(agent => (
                    <div key={agent.name} className={`rounded-lg border p-2.5 ${AGENT_COLORS[agent.color] ?? "bg-card border-border"}`}>
                      <p className="text-[10px] font-bold mb-1">{agent.icon} {agent.name}</p>
                      <p className="text-[11px] opacity-80 leading-relaxed">{agent.reasoning}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="h-full min-h-40 flex items-center justify-center rounded-xl border border-dashed border-border">
              <div className="text-center px-4">
                <Cpu className="w-6 h-6 text-muted-foreground mx-auto mb-2" />
                <p className="text-xs text-muted-foreground">Click any asset to see Guardian Posse reasoning intelligence, baseline position, and risk factors.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── XER Results ───────────────────────────────────────────────────────────────
function XerResults({ result }: { result: any }) {
  return (
    <div className="space-y-4">
      {/* File + consensus header */}
      <div className="bg-card border border-border rounded-xl p-5">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">Schedule Intelligence</p>
            <p className="text-xl font-bold text-foreground">{result.project?.name}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {result.project?.planStart && result.project?.planEnd ? `${result.project.planStart} → ${result.project.planEnd}` : "Dates not set"}
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-[10px] font-mono text-muted-foreground">Consensus</p>
              <p className="text-lg font-mono font-bold text-primary">{result.consensus?.meanConfidence}%</p>
              <p className="text-[9px] font-mono text-muted-foreground">{result.consensus?.agreementLevel}</p>
            </div>
            <HealthRing score={result.summary?.healthScore ?? 0} />
          </div>
        </div>
        <div className="text-[10px] font-mono text-primary/60 bg-primary/5 rounded p-2 border border-primary/10 break-all">
          {result.consensus?.sovereign144Hash}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatBox icon={Activity} label="Activities" value={result.summary?.totalActivities ?? 0} color="text-primary" />
        <StatBox icon={GitBranch} label="Critical Path" value={result.summary?.criticalActivities ?? 0} color="text-orange-400" />
        <StatBox icon={Calendar} label="Milestones" value={result.summary?.milestones ?? 0} color="text-cyan-400" />
        <StatBox icon={CheckCircle2} label="Completion" value={`${result.summary?.avgCompletion ?? 0}%`} color="text-green-400" />
      </div>

      {/* 4-Agent Analysis */}
      <Section title="4-Agent Consensus Analysis" icon={Cpu} defaultOpen={true}>
        <div className="space-y-3 pt-1">
          {(result.agents ?? []).map((agent: any) => (
            <div key={agent.agentName} className={`rounded-xl border p-3 ${AGENT_COLORS[agent.color] ?? "bg-card border-border text-foreground"}`}>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  {AGENT_ICONS[agent.agentName]}
                  <span className="text-xs font-bold">{agent.agentName}</span>
                  <span className="text-[10px] opacity-60 font-mono">{agent.model}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold">{agent.confidence}%</span>
                  <Badge className="text-[9px] border border-current opacity-70">{agent.role.split("&")[0].trim()}</Badge>
                </div>
              </div>
              <div className="space-y-1">
                {(agent.findings ?? []).map((f: string, i: number) => (
                  <p key={i} className="text-[11px] opacity-80 leading-relaxed">{f}</p>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* Critical Path — now clickable with reasoning */}
      {result.criticalActivities?.length > 0 && (
        <Section title={`Critical Path Activities (${result.criticalActivities.length}) — Click to Analyse`} icon={AlertTriangle} defaultOpen={true}>
          <div className="space-y-2 pt-1">
            {result.criticalActivities.map((a: any, i: number) => (
              <CriticalActivityCard key={i} a={a} project={result.project} />
            ))}
          </div>
        </Section>
      )}

      {/* Asset Tracker */}
      {result.allActivities?.length > 0 && (
        <Section title={`Asset Tracker — ${result.allActivities.length} Activities`} icon={HardHat} defaultOpen={false}>
          <div className="pt-2">
            <AssetTracker activities={result.allActivities} project={result.project} />
          </div>
        </Section>
      )}

      {/* Milestones */}
      {result.milestoneList?.length > 0 && (
        <Section title={`Milestones (${result.milestoneList.length})`} icon={ListChecks} defaultOpen={false}>
          <div className="space-y-2 pt-1">
            {result.milestoneList.map((m: any, i: number) => (
              <div key={i} className="flex items-center justify-between p-2.5 bg-background/50 rounded-lg border border-border">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />
                  <p className="text-xs text-foreground truncate">{m.name}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {m.date && <span className="text-[10px] font-mono text-muted-foreground">{m.date}</span>}
                  <span className={`text-[10px] font-mono ${STATUS_LABELS[m.status]?.color ?? "text-muted-foreground"}`}>
                    {STATUS_LABELS[m.status]?.label ?? m.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* WBS */}
      {result.wbsSummary?.length > 0 && (
        <Section title={`WBS Structure (${result.wbsSummary.length} active)`} icon={GitBranch} defaultOpen={false}>
          <div className="space-y-1.5 pt-1">
            {result.wbsSummary.slice(0, 20).map((w: any, i: number) => (
              <div key={i} className="flex items-center justify-between p-2 bg-background/50 rounded-lg border border-border">
                <p className="text-xs text-foreground">{w.name || w.shortName}</p>
                <span className="text-[10px] font-mono text-muted-foreground">{w.activities} activit{w.activities === 1 ? "y" : "ies"}</span>
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* Relationship types */}
      {Object.keys(result.relationshipTypes ?? {}).length > 0 && (
        <Section title="Relationship Types" icon={GitBranch} defaultOpen={false}>
          <div className="grid grid-cols-2 gap-2 pt-1">
            {Object.entries(result.relationshipTypes).map(([type, cnt]: [string, any]) => (
              <div key={type} className="flex items-center justify-between p-2.5 bg-background/50 rounded-lg border border-border">
                <p className="text-xs text-foreground">{REL_LABELS[type] ?? type}</p>
                <span className="text-xs font-mono font-bold text-primary">{cnt}</span>
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* Type & Float */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Section title="Activity Types" icon={BarChart3} defaultOpen={false}>
          <div className="space-y-1.5 pt-1">
            {Object.entries(result.typeBreakdown ?? {}).map(([type, cnt]: [string, any]) => (
              <div key={type} className="flex items-center justify-between p-2 bg-background/50 rounded-lg border border-border">
                <p className="text-xs text-foreground">{TYPE_LABELS[type] ?? type}</p>
                <span className="text-xs font-mono font-bold text-primary">{cnt}</span>
              </div>
            ))}
          </div>
        </Section>
        <Section title="Float Distribution" icon={Clock} defaultOpen={false}>
          <div className="space-y-1.5 pt-1">
            {Object.entries(result.floatDistribution ?? {}).map(([bucket, cnt]: [string, any]) => (
              <div key={bucket} className="flex items-center justify-between p-2 bg-background/50 rounded-lg border border-border">
                <p className="text-xs text-foreground capitalize">{bucket.replace("_", " ")} Float</p>
                <span className={`text-xs font-mono font-bold ${bucket === "negative" ? "text-red-400" : bucket === "zero" ? "text-orange-400" : "text-primary"}`}>{cnt}</span>
              </div>
            ))}
          </div>
        </Section>
      </div>
    </div>
  );
}

// ── Universal Parse Results ────────────────────────────────────────────────────
function UniversalResult({ result, filename }: { result: any; filename: string }) {
  const typeMeta = getFileTypeMeta(filename, "");
  const isNuclear = result.context?.projectType === "nuclear" || result.context?.documentCategory?.toLowerCase().includes("nuclear") || result.context?.documentCategory?.toLowerCase().includes("radiation") || result.context?.documentCategory?.toLowerCase().includes("survey");

  return (
    <div className="space-y-4">
      {/* File card */}
      <div className="bg-card border border-border rounded-xl p-5">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-start gap-3">
            <div className={`p-3 rounded-xl bg-background/80 ${typeMeta.color}`}>
              {typeMeta.icon}
            </div>
            <div>
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{typeMeta.label}</p>
              <p className="text-lg font-bold text-foreground">{filename}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {(result.sizeBytes / 1024).toFixed(0)} KB · {(result.extractedChars ?? 0).toLocaleString()} characters extracted · {result.context?.documentCategory}
              </p>
            </div>
          </div>
          <div className="shrink-0 text-right">
            <Badge className={`text-[10px] border font-mono ${isNuclear ? "bg-orange-500/20 text-orange-400 border-orange-500/30" : "bg-primary/20 text-primary border-primary/30"}`}>
              {isNuclear ? "NUCLEAR ☢️" : "PARSED ✓"}
            </Badge>
          </div>
        </div>

        <p className="text-xs text-muted-foreground leading-relaxed mb-4">{result.context?.summary}</p>

        <div className="text-[10px] font-mono text-primary/60 bg-primary/5 rounded p-2 border border-primary/10 break-all">
          {result.sovereign144Hash}
        </div>
      </div>

      {/* MARSSIM alert */}
      {isNuclear && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-orange-500/5 border border-orange-500/30">
          <Radiation className="w-5 h-5 text-orange-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-bold text-orange-400 mb-1">Nuclear / Radiation Document Detected</p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              This document contains radiation survey or nuclear decommissioning content. Kojie has loaded MARSSIM framework context, C-14/H-3 isotope parameters, and DCGL references. This document is now part of your Knowledge Bank and will be used to auto-configure your next nuclear project.
            </p>
          </div>
        </div>
      )}

      {/* Key findings */}
      {result.context?.keyFindings?.length > 0 && (
        <div className="bg-card border border-border rounded-xl p-4">
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <Lightbulb className="w-3.5 h-3.5 text-primary" /> AI Extracted Key Data Points
          </p>
          <div className="space-y-2">
            {result.context.keyFindings.map((f: string, i: number) => (
              <div key={i} className="flex items-start gap-2.5 p-2.5 rounded-lg bg-background/50 border border-border">
                <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                <p className="text-xs text-foreground leading-relaxed">{f}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Auto-detected fields */}
      {(result.context?.address || result.context?.clientName || result.context?.suggestedName) && (
        <div className="bg-card border border-border rounded-xl p-4">
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <HardHat className="w-3.5 h-3.5 text-primary" /> Auto-Detected Project Fields
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {result.context?.suggestedName && (
              <div className="p-3 rounded-lg bg-background/60 border border-primary/20">
                <p className="text-[9px] font-mono text-muted-foreground uppercase">Project Name Hint</p>
                <p className="text-xs font-bold text-foreground mt-1">{result.context.suggestedName}</p>
              </div>
            )}
            {result.context?.clientName && (
              <div className="p-3 rounded-lg bg-background/60 border border-primary/20">
                <p className="text-[9px] font-mono text-muted-foreground uppercase">Client</p>
                <p className="text-xs font-bold text-foreground mt-1">{result.context.clientName}</p>
              </div>
            )}
            {result.context?.address && (
              <div className="p-3 rounded-lg bg-background/60 border border-primary/20">
                <p className="text-[9px] font-mono text-muted-foreground uppercase">Site Address</p>
                <p className="text-xs font-bold text-foreground mt-1">{result.context.address}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Image card */}
      {result.fileType === "image" && (
        <div className="bg-card border border-border rounded-xl p-4">
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <Image className="w-3.5 h-3.5 text-yellow-400" /> Site Photo — Queued for Visual AI Analysis
          </p>
          <div className="flex items-start gap-3 p-3 rounded-lg bg-yellow-500/5 border border-yellow-500/20">
            <Info className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
            <p className="text-xs text-muted-foreground leading-relaxed">
              This photo has been added to the Knowledge Bank. When attached to a project, SecuritySentinel will verify chain-of-custody and AiOracle will perform visual quantity extraction — identifying installed items, radiation monitoring equipment, survey boundaries, and hot zone markers.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Raw Upload History Panel ──────────────────────────────────────────────────
interface HistoryEntry {
  id: string;
  filename: string;
  fileType: string;
  sizeBytes: number | null;
  pages: number | null;
  documentCategory: string;
  summary: string | null;
  keyFindings: string[] | null;
  context: any;
  sovereign144Hash: string | null;
  uploadedBy: string | null;
  parsedAt: string;
}

const CATEGORY_COLORS: Record<string, string> = {
  "Radiation Survey":     "bg-orange-500/15 text-orange-400 border-orange-500/30",
  "Nuclear / Decommissioning": "bg-red-500/15 text-red-400 border-red-500/30",
  "Schedule / P6":        "bg-cyan-500/15 text-cyan-400 border-cyan-500/30",
  "Contract / Agreement": "bg-violet-500/15 text-violet-400 border-violet-500/30",
  "General Technical":    "bg-muted/50 text-muted-foreground border-border",
};

function UploadHistoryPanel({ onLoadToBank }: { onLoadToBank?: (entry: HistoryEntry) => void }) {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(true);
  const [filterCat, setFilterCat] = useState<string>("all");
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/documents/history`, { headers: apiHeaders() });
      if (!res.ok) throw new Error("Failed to load history");
      const data = await res.json();
      setEntries(data.entries ?? []);
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const categories = ["all", ...Array.from(new Set(entries.map(e => e.documentCategory)))];
  const filtered = filterCat === "all" ? entries : entries.filter(e => e.documentCategory === filterCat);

  const typeIcon = (ft: string) => {
    if (ft === "pdf")   return <BookOpen className="w-4 h-4 text-red-400" />;
    if (ft === "xlsx")  return <FileSpreadsheet className="w-4 h-4 text-green-400" />;
    if (ft === "docx")  return <FileText className="w-4 h-4 text-blue-400" />;
    if (ft === "xer")   return <FileCode2 className="w-4 h-4 text-cyan-400" />;
    if (ft === "image") return <FileImage className="w-4 h-4 text-yellow-400" />;
    return <FileCheck2 className="w-4 h-4 text-primary" />;
  };

  return (
    <div className="rounded-2xl border border-border bg-card overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-muted/20">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-primary" />
          <span className="text-sm font-bold text-foreground">Raw Upload Report</span>
          {!loading && (
            <Badge className="text-[9px] bg-primary/20 text-primary border-primary/30 font-mono">
              {filtered.length} / {entries.length} DOCS
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={load}
            className="text-muted-foreground hover:text-primary transition-colors p-1"
            title="Refresh"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button onClick={() => setOpen(o => !o)} className="text-muted-foreground hover:text-foreground transition-colors">
            {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="p-4 space-y-4">
          {/* Category filter */}
          {categories.length > 2 && (
            <div className="flex flex-wrap gap-2">
              {categories.map(cat => (
                <button
                  key={cat}
                  onClick={() => setFilterCat(cat)}
                  className={`text-[10px] font-mono px-2.5 py-1 rounded-full border transition-all ${
                    filterCat === cat
                      ? "bg-primary/20 text-primary border-primary/40"
                      : "bg-background/50 text-muted-foreground border-border hover:border-primary/30"
                  }`}
                >
                  {cat === "all" ? "All Categories" : cat}
                </button>
              ))}
            </div>
          )}

          {loading && (
            <div className="flex items-center justify-center py-8 gap-2 text-muted-foreground">
              <div className="w-4 h-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
              <span className="text-xs">Loading upload history…</span>
            </div>
          )}

          {!loading && filtered.length === 0 && (
            <div className="text-center py-8">
              <Database className="w-8 h-8 text-muted-foreground mx-auto mb-2 opacity-40" />
              <p className="text-sm text-muted-foreground">No uploaded documents yet.</p>
              <p className="text-xs text-muted-foreground mt-1 opacity-70">Upload a document above to begin building your persistent knowledge base.</p>
            </div>
          )}

          {!loading && filtered.length > 0 && (
            <div className="space-y-2">
              {filtered.map(entry => {
                const isOpen = expanded === entry.id;
                const catColor = CATEGORY_COLORS[entry.documentCategory] ?? CATEGORY_COLORS["General Technical"];
                const findings = entry.keyFindings ?? [];
                const date = new Date(entry.parsedAt);
                const dateStr = date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
                const timeStr = date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

                return (
                  <div
                    key={entry.id}
                    className={`rounded-xl border transition-all duration-200 overflow-hidden ${
                      isOpen ? "border-primary/30 bg-primary/5" : "border-border bg-background/50 hover:border-border/70"
                    }`}
                  >
                    {/* Row header */}
                    <button
                      className="w-full flex items-center gap-3 p-3 text-left"
                      onClick={() => setExpanded(isOpen ? null : entry.id)}
                    >
                      <div className="shrink-0">{typeIcon(entry.fileType)}</div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start gap-2 flex-wrap">
                          {(() => {
                            const isJd = entry.documentCategory === "Recruiter JDs";
                            let display = entry.filename;
                            if (isJd) {
                              // Strip "JD: " label, then only strip the literal
                              // "Summary\n" prefix artifact from rows where the
                              // source xlsx captured a description block in the
                              // title column. Do NOT strip "Summary " followed
                              // by a space — that's a legitimate role token
                              // (e.g., "Summary Analyst").
                              const cleaned = entry.filename
                                .replace(/^JD:\s*/i, "")
                                .replace(/^Summary\s*\n+/i, "")
                                .replace(/\s+/g, " ")
                                .trim();
                              display = cleaned.length > 0 ? cleaned : entry.filename;
                            }
                            return (
                              <p
                                className={`text-xs font-bold text-foreground flex-1 min-w-0 ${
                                  isJd ? "line-clamp-2 leading-snug" : "truncate"
                                }`}
                                title={entry.filename}
                              >
                                {isJd ? <span className="text-muted-foreground font-normal">JD · </span> : null}
                                {display}
                              </p>
                            );
                          })()}
                          <Badge className={`text-[8px] font-mono border shrink-0 ${catColor}`}>
                            {entry.documentCategory}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                          <span className="text-[10px] text-muted-foreground font-mono">
                            {dateStr} {timeStr}
                          </span>
                          {entry.sizeBytes && (
                            <span className="text-[10px] text-muted-foreground">
                              {(entry.sizeBytes / 1024).toFixed(0)} KB
                            </span>
                          )}
                          {entry.pages && entry.pages > 0 && (
                            <span className="text-[10px] text-muted-foreground">
                              {entry.pages} page{entry.pages !== 1 ? "s" : ""}
                            </span>
                          )}
                          {entry.uploadedBy && (
                            <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                              <User className="w-2.5 h-2.5" />
                              {entry.uploadedBy}
                            </span>
                          )}
                          {findings.length > 0 && (
                            <span className="text-[10px] text-primary">
                              {findings.length} finding{findings.length !== 1 ? "s" : ""} extracted
                            </span>
                          )}
                        </div>
                      </div>
                      {isOpen ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />}
                    </button>

                    {/* Expanded detail */}
                    {isOpen && (
                      <div className="px-4 pb-4 space-y-3 border-t border-border/50">
                        {/* Summary */}
                        {entry.summary && (
                          <p className="text-xs text-muted-foreground leading-relaxed pt-3">{entry.summary}</p>
                        )}

                        {/* Key findings */}
                        {findings.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                              <Lightbulb className="w-2.5 h-2.5 text-primary" /> Extracted Data Points
                            </p>
                            {findings.map((f, i) => (
                              <div key={i} className="flex items-start gap-2 p-2 rounded-lg bg-background/60 border border-border/50">
                                <CheckCircle2 className="w-3 h-3 text-primary shrink-0 mt-0.5" />
                                <p className="text-[11px] text-foreground">{f}</p>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Context fields */}
                        {(entry.context?.address || entry.context?.clientName || entry.context?.suggestedName) && (
                          <div className="grid grid-cols-3 gap-2">
                            {entry.context?.suggestedName && (
                              <div className="p-2 rounded-lg bg-background/60 border border-border/50">
                                <p className="text-[8px] font-mono text-muted-foreground uppercase">Project Hint</p>
                                <p className="text-[10px] font-bold text-foreground mt-0.5 truncate">{entry.context.suggestedName}</p>
                              </div>
                            )}
                            {entry.context?.clientName && (
                              <div className="p-2 rounded-lg bg-background/60 border border-border/50">
                                <p className="text-[8px] font-mono text-muted-foreground uppercase">Client</p>
                                <p className="text-[10px] font-bold text-foreground mt-0.5 truncate">{entry.context.clientName}</p>
                              </div>
                            )}
                            {entry.context?.address && (
                              <div className="p-2 rounded-lg bg-background/60 border border-border/50">
                                <p className="text-[8px] font-mono text-muted-foreground uppercase">Site</p>
                                <p className="text-[10px] font-bold text-foreground mt-0.5 truncate">{entry.context.address}</p>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Load into Knowledge Bank */}
                        {onLoadToBank && (
                          <button
                            onClick={() => onLoadToBank(entry)}
                            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg border border-primary/30 bg-primary/5 text-primary text-[10px] font-mono font-bold hover:bg-primary/10 transition-colors"
                          >
                            <Brain className="w-3 h-3" />
                            Load into Knowledge Bank
                          </button>
                        )}

                        {/* Hash */}
                        {entry.sovereign144Hash && (
                          <div className="text-[9px] font-mono text-primary/50 bg-primary/5 rounded px-2 py-1.5 border border-primary/10 break-all">
                            {entry.sovereign144Hash}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Knowledge Bank localStorage helpers ──────────────────────────────────────
function loadLocalKnowledge(): KnowledgeBank | null {
  try { return JSON.parse(localStorage.getItem(KNOWLEDGE_BANK_KEY) ?? "null"); } catch { return null; }
}
function saveLocalKnowledge(bank: KnowledgeBank) {
  try {
    localStorage.setItem(KNOWLEDGE_BANK_KEY, JSON.stringify(bank));
  } catch {
    // If quota is exceeded, save without fullResult blobs and retry
    const slim: KnowledgeBank = {
      ...bank,
      entries: bank.entries.map(e => ({ ...e, fullResult: undefined })),
    };
    try { localStorage.setItem(KNOWLEDGE_BANK_KEY, JSON.stringify(slim)); } catch { /* give up */ }
  }
}
function clearLocalKnowledge() {
  localStorage.removeItem(KNOWLEDGE_BANK_KEY);
}

// Trim a parse result to a safe storage size before persisting to the Knowledge Bank.
// XER files can have 150 activities × 15 fields each — we keep only the top 30.
// Universal results are already small (no raw text blob is stored).
function trimResultForStorage(data: any, isXer: boolean): any {
  if (!data) return data;
  if (isXer) {
    return {
      ...data,
      allActivities: (data.allActivities ?? []).slice(0, 30),
    };
  }
  // For universal results: strip the raw extractedText if present (shouldn't be, but guard it)
  const { extractedText: _drop, ...rest } = data;
  return rest;
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function Documents() {
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<Array<{ filename: string; data: any; isXer: boolean; entryId?: string }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [piiWarnings, setPiiWarnings] = useState<Array<{ filename: string; count: number }>>([]);
  const [knowledgeBank, setKnowledgeBank] = useState<KnowledgeBank | null>(loadLocalKnowledge);
  const [activeEntryId, setActiveEntryId] = useState<string | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  // Fix 2: Sync DB → Knowledge Bank on mount so history entries appear even after
  // clearing localStorage or opening on a new device.
  useEffect(() => {
    fetch(`${API_BASE}/api/documents/history`)
      .then(r => r.ok ? r.json() : null)
      .then((data: { entries: HistoryEntry[] } | null) => {
        if (!data?.entries?.length) return;
        setKnowledgeBank(prev => {
          const existingIds = new Set(prev?.entries.map(e => e.id) ?? []);
          const newEntries: KnowledgeEntry[] = data.entries
            .filter(h => !existingIds.has(h.id))
            .map(h => ({
              id: h.id,
              filename: h.filename,
              fileType: h.fileType,
              parsedAt: h.parsedAt,
              documentCategory: h.documentCategory,
              keyFindings: h.keyFindings ?? [],
              summary: h.summary ?? "",
              address: h.context?.address ?? undefined,
              clientName: h.context?.clientName ?? undefined,
              projectType: h.context?.projectType ?? undefined,
              suggestedName: h.context?.suggestedName ?? undefined,
              isXer: h.fileType === "xer",
            }));
          if (newEntries.length === 0) return prev;
          const allEntries = [...(prev?.entries ?? []), ...newEntries];
          const consolidated = {
            summary: `${allEntries.length} document(s) loaded. ${allEntries.map(e => e.summary).join(" ")}`,
            keyFindings: allEntries.flatMap(e => e.keyFindings),
            address: allEntries.find(e => e.address)?.address ?? undefined,
            clientName: allEntries.find(e => e.clientName)?.clientName ?? undefined,
            projectType: allEntries.find(e => e.projectType)?.projectType ??
              (allEntries.some(e => /nuclear|radiation|survey|marssim/i.test(e.documentCategory)) ? "nuclear" : undefined),
            suggestedName: allEntries.find(e => e.suggestedName)?.suggestedName ?? undefined,
          };
          const newBank: KnowledgeBank = { entries: allEntries, consolidated };
          saveLocalKnowledge(newBank);
          return newBank;
        });
      })
      .catch(() => {});
  }, []);

  const processFiles = useCallback(async (files: File[]) => {
    setLoading(true);
    setError(null);
    setPiiWarnings([]);

    const newResults: typeof results = [];
    const newPiiWarnings: Array<{ filename: string; count: number }> = [];
    let bankEntries: KnowledgeEntry[] = knowledgeBank?.entries ?? [];

    for (const file of files) {
      try {
        const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
        const isXer = ext === "xer";

        // Informational-only scan: plain-text files (schedule notes, log dumps)
        // are checked for likely PII/CUI before upload. The full file still
        // uploads unredacted — the parser needs complete content to extract
        // context (client name, address, findings) — this just surfaces the
        // scan result so the team knows what left the browser (DCRA, GP-#58).
        if (ext === "txt" || ext === "md") {
          try {
            const textPreview = await file.text();
            const { totalFlagged } = flagAndRedact(textPreview);
            if (totalFlagged > 0) newPiiWarnings.push({ filename: file.name, count: totalFlagged });
          } catch { /* preview scan is best-effort only */ }
        }

        if (isXer) {
          const content = await file.text();
          const res = await fetch(`${API_BASE}/api/documents/parse-xer?filename=${encodeURIComponent(file.name)}`, {
            method: "POST",
            headers: apiHeaders({ "Content-Type": "text/plain" }),
            body: content,
          });
          if (!res.ok) throw new Error("XER parse failed");
          const data = await res.json();
          const entryId = data.id ?? crypto.randomUUID();
          newResults.push({ filename: file.name, data, isXer: true, entryId });

          bankEntries = [...bankEntries, {
            id: entryId,
            filename: file.name,
            fileType: "xer",
            parsedAt: data.parsedAt ?? new Date().toISOString(),
            documentCategory: "Schedule / P6",
            keyFindings: [`Activities: ${data.summary?.totalActivities ?? 0}`, `Milestones: ${data.summary?.milestones ?? 0}`, `Health score: ${data.summary?.healthScore ?? 0}/100`],
            summary: `Primavera P6 schedule: ${data.project?.name ?? file.name}. ${data.summary?.totalActivities ?? 0} activities, ${data.summary?.criticalActivities ?? 0} critical.`,
            suggestedName: data.project?.name ?? undefined,
            fullResult: trimResultForStorage(data, true),
            isXer: true,
          }];
        } else {
          const arrayBuffer = await file.arrayBuffer();
          const uint8 = new Uint8Array(arrayBuffer);
          let binary = "";
          const chunkSize = 8192;
          for (let off = 0; off < uint8.length; off += chunkSize) {
            binary += String.fromCharCode(...uint8.subarray(off, off + chunkSize));
          }
          const base64 = btoa(binary);
          const res = await fetch(`${API_BASE}/api/documents/parse-universal`, {
            method: "POST",
            headers: apiHeaders(),
            body: JSON.stringify({ filename: file.name, mimeType: file.type, content: base64 }),
          });
          if (!res.ok) throw new Error(`Parse failed for ${file.name}`);
          const data = await res.json();
          newResults.push({ filename: file.name, data, isXer: false, entryId: data.id });

          bankEntries = [...bankEntries, {
            id: data.id,
            filename: file.name,
            fileType: data.fileType,
            parsedAt: data.parsedAt,
            documentCategory: data.context?.documentCategory ?? "Document",
            keyFindings: data.context?.keyFindings ?? [],
            summary: data.context?.summary ?? "",
            address: data.context?.address ?? undefined,
            clientName: data.context?.clientName ?? undefined,
            projectType: data.context?.projectType ?? undefined,
            suggestedName: data.context?.suggestedName ?? undefined,
            fullResult: trimResultForStorage(data, false),
            isXer: false,
          }];
        }
      } catch (e: any) {
        setError(`Error parsing ${file.name}: ${e?.message ?? "Unknown error"}`);
      }
    }

    if (newPiiWarnings.length > 0) setPiiWarnings(newPiiWarnings);

    if (newResults.length > 0) {
      setResults(prev => [...newResults, ...prev]);

      const allEntries = bankEntries;
      const consolidated = {
        summary: `${allEntries.length} document(s) loaded. ${allEntries.map(e => e.summary).join(" ")}`,
        keyFindings: allEntries.flatMap(e => e.keyFindings),
        address: allEntries.find(e => e.address)?.address ?? undefined,
        clientName: allEntries.find(e => e.clientName)?.clientName ?? undefined,
        projectType: allEntries.find(e => e.projectType)?.projectType ??
          (allEntries.some(e => /nuclear|radiation|survey|marssim/i.test(e.documentCategory)) ? "nuclear" : undefined),
        suggestedName: allEntries.find(e => e.suggestedName)?.suggestedName ?? undefined,
      };

      const newBank: KnowledgeBank = { entries: allEntries, consolidated };
      setKnowledgeBank(newBank);
      saveLocalKnowledge(newBank);
    }

    setLoading(false);
  }, [knowledgeBank]);

  const handleClearBank = () => {
    setKnowledgeBank(null);
    clearLocalKnowledge();
    setActiveEntryId(null);
    setResults(prev => prev.filter(r => !r.entryId));
    fetch(`${API_BASE}/api/documents/knowledge`, { method: "DELETE" }).catch(() => {});
  };

  const handleRemoveEntry = (id: string) => {
    if (!knowledgeBank) return;
    const entries = knowledgeBank.entries.filter(e => e.id !== id);
    if (entries.length === 0) { handleClearBank(); return; }
    const newBank = { ...knowledgeBank, entries };
    setKnowledgeBank(newBank);
    saveLocalKnowledge(newBank);
    if (activeEntryId === id) {
      setActiveEntryId(null);
      setResults(prev => prev.filter(r => r.entryId !== id));
    }
    fetch(`${API_BASE}/api/documents/knowledge/${id}`, { method: "DELETE" }).catch(() => {});
  };

  const handleFeedToProject = () => {
    if (!knowledgeBank) return;
    localStorage.setItem("kojie_knowledge_bank", JSON.stringify(knowledgeBank));
    window.location.href = `${import.meta.env.BASE_URL || "/"}`; // Navigate to dashboard to create project
  };

  const handleRestoreResult = (entry: KnowledgeEntry) => {
    if (!entry.fullResult) return;
    // Toggle off if already viewing this entry
    if (activeEntryId === entry.id) {
      setActiveEntryId(null);
      setResults(prev => prev.filter(r => r.entryId !== entry.id));
      return;
    }
    // Remove any existing instance of this entry, then prepend it at the top
    setResults(prev => [
      { filename: entry.filename, data: entry.fullResult, isXer: entry.isXer ?? false, entryId: entry.id },
      ...prev.filter(r => r.entryId !== entry.id),
    ]);
    setActiveEntryId(entry.id);
    setTimeout(() => {
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 max-w-5xl mx-auto">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">Document Intelligence</h1>
          <p className="text-muted-foreground mt-1">Upload documents and photos for Kojie analysis — feeds automatically into project creation.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {Object.values(FILE_TYPE_MAP).map(ft => (
            <span key={ft.label} className={`text-[10px] font-mono px-2 py-1 rounded-full border border-border/60 bg-card/80 ${ft.color} flex items-center gap-1`}>
              {ft.icon}
              <span className="ml-1">{ft.label}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Safety note */}
      <div className="p-4 rounded-xl bg-orange-500/5 border border-orange-500/20 flex items-start gap-3">
        <Radiation className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
        <div className="text-xs text-muted-foreground leading-relaxed space-y-1">
          <p><span className="text-orange-400 font-bold">Nuclear Safety First.</span> Upload your survey plans, isotope reports, characterisation documents, and site photos here. Kojie will extract radiation data, DCGL values, hot zone classifications, and regulatory references — then automatically carry this intelligence into any new project you create. Your data drives your safety.</p>
        </div>
      </div>

      {/* Regulatory Context — document retention & record-keeping requirements */}
      <RegContextPanel
        pageContext="documents"
        title="Document Retention & Record-Keeping Regulations"
      />

      {/* Upload zone */}
      <DropZone onFiles={processFiles} loading={loading} />

      {/* Error */}
      {error && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-destructive/10 border border-destructive/20">
          <AlertTriangle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm text-destructive font-medium">Parse Error</p>
            <p className="text-xs text-muted-foreground mt-0.5">{error}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setError(null)}><X className="w-4 h-4" /></Button>
        </div>
      )}

      {/* PII/CUI preview scan notice (informational only — DCRA, GP-#58) */}
      {piiWarnings.length > 0 && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20">
          <Shield className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm text-amber-600 dark:text-amber-400 font-medium">Possible PII/CUI detected in uploaded text</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {piiWarnings.map(w => `${w.filename} (${w.count} pattern${w.count === 1 ? "" : "s"})`).join(", ")} — a browser-side scan flagged likely sensitive patterns before upload. The full file was still sent for parsing; review before sharing this doc further.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setPiiWarnings([])}><X className="w-4 h-4" /></Button>
        </div>
      )}

      {/* Per-file analysis results */}
      {results.length > 0 && (
        <div className="space-y-8" ref={resultsRef}>
          {results.map((r, i) => {
            const isRestored = r.entryId && knowledgeBank?.entries.some(e => e.id === r.entryId);
            return (
              <div key={r.entryId ?? i}>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <FolderOpen className="w-4 h-4 text-primary" />
                    <p className="text-sm font-bold text-foreground">{r.filename}</p>
                    {isRestored && (
                      <Badge className="text-[9px] bg-primary/15 text-primary border-primary/25 font-mono">
                        FROM KNOWLEDGE BANK
                      </Badge>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (r.entryId === activeEntryId) setActiveEntryId(null);
                      setResults(prev => prev.filter((_, j) => j !== i));
                    }}
                    className="text-muted-foreground hover:text-destructive h-7"
                  >
                    <X className="w-3.5 h-3.5" />
                  </Button>
                </div>
                {r.isXer ? <XerResults result={r.data} /> : <UniversalResult result={r.data} filename={r.filename} />}
              </div>
            );
          })}
        </div>
      )}

      {/* Knowledge Bank — persists across sessions, shown whenever entries exist */}
      {knowledgeBank && knowledgeBank.entries.length > 0 && (
        <KnowledgeBankPanel
          bank={knowledgeBank}
          onClear={handleClearBank}
          onRemove={handleRemoveEntry}
          onFeedToProject={handleFeedToProject}
          onRestoreResult={handleRestoreResult}
          activeId={activeEntryId}
        />
      )}

      {/* Raw Upload Report — always shown, reads from DB */}
      <UploadHistoryPanel onLoadToBank={(entry) => {
        setKnowledgeBank(prev => {
          if (prev?.entries.some(e => e.id === entry.id)) return prev;
          const newEntry: KnowledgeEntry = {
            id: entry.id,
            filename: entry.filename,
            fileType: entry.fileType,
            parsedAt: entry.parsedAt,
            documentCategory: entry.documentCategory,
            keyFindings: entry.keyFindings ?? [],
            summary: entry.summary ?? "",
            address: entry.context?.address ?? undefined,
            clientName: entry.context?.clientName ?? undefined,
            projectType: entry.context?.projectType ?? undefined,
            suggestedName: entry.context?.suggestedName ?? undefined,
            isXer: entry.fileType === "xer",
          };
          const allEntries = [...(prev?.entries ?? []), newEntry];
          const consolidated = {
            summary: `${allEntries.length} document(s) loaded.`,
            keyFindings: allEntries.flatMap(e => e.keyFindings),
            address: allEntries.find(e => e.address)?.address ?? undefined,
            clientName: allEntries.find(e => e.clientName)?.clientName ?? undefined,
            projectType: allEntries.find(e => e.projectType)?.projectType ??
              (allEntries.some(e => /nuclear|radiation|survey|marssim/i.test(e.documentCategory)) ? "nuclear" : undefined),
            suggestedName: allEntries.find(e => e.suggestedName)?.suggestedName ?? undefined,
          };
          const newBank: KnowledgeBank = { entries: allEntries, consolidated };
          saveLocalKnowledge(newBank);
          return newBank;
        });
      }} />
    </div>
  );
}

