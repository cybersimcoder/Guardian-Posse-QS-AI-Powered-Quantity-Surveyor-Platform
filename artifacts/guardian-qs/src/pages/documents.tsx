import { useState, useCallback } from "react";
import {
  Upload, FileText, Zap, CheckCircle2, AlertTriangle, ChevronDown, ChevronUp,
  Database, Eye, Shield, TrendingUp, Activity, GitBranch, Calendar,
  BarChart3, Cpu, Info, X, FileCode2, ListChecks, Clock, Download, ScrollText,
  Scale, Image, BookOpen, Trash2, Sparkles, FileSpreadsheet, FileImage,
  FolderOpen, Brain, HardHat, Radiation, Lightbulb
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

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
            {loading ? "Analysing with Kojie AI…" : "Drop files here or click to browse"}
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
  bank, onClear, onRemove, onFeedToProject
}: {
  bank: KnowledgeBank;
  onClear: () => void;
  onRemove: (id: string) => void;
  onFeedToProject: () => void;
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

          {/* Document list */}
          <div className="space-y-1.5">
            {bank.entries.map(entry => (
              <div key={entry.id} className="flex items-start gap-3 p-2.5 rounded-lg bg-background/50 border border-border/40 group">
                <div className="shrink-0 mt-0.5">{typeIcon(entry.fileType)}</div>
                <div className="flex-1 min-w-0">
                  <p className="text-[11px] font-bold text-foreground truncate">{entry.filename}</p>
                  <p className="text-[10px] text-muted-foreground">{entry.documentCategory} · {new Date(entry.parsedAt).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}</p>
                  {entry.keyFindings.length > 0 && (
                    <p className="text-[10px] text-primary mt-0.5 truncate">{entry.keyFindings[0]}</p>
                  )}
                </div>
                <button onClick={() => onRemove(entry.id)} className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all shrink-0">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <p className="text-[10px] text-muted-foreground text-center">
            Click "Feed to New Project" to auto-populate your next project with this knowledge.
          </p>
        </div>
      )}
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

      {/* Critical Path */}
      {result.criticalActivities?.length > 0 && (
        <Section title={`Critical Path Activities (${result.criticalActivities.length})`} icon={AlertTriangle} defaultOpen={false}>
          <div className="space-y-2 pt-1">
            {result.criticalActivities.slice(0, 15).map((a: any, i: number) => (
              <div key={i} className="flex items-start gap-3 p-2.5 bg-background/50 rounded-lg border border-border">
                <div className="w-1.5 h-1.5 rounded-full bg-orange-400 shrink-0 mt-1.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-foreground truncate">{a.name}</p>
                  <p className="text-[10px] text-muted-foreground font-mono">{a.code} · Float: {a.float}</p>
                </div>
                <span className={`text-[10px] font-mono shrink-0 ${STATUS_LABELS[a.status]?.color ?? "text-muted-foreground"}`}>
                  {STATUS_LABELS[a.status]?.label ?? a.status}
                </span>
              </div>
            ))}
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
              This document contains radiation survey or nuclear decommissioning content. Kojie AI has loaded MARSSIM framework context, C-14/H-3 isotope parameters, and DCGL references. This document is now part of your Knowledge Bank and will be used to auto-configure your next nuclear project.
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

// ── Knowledge Bank localStorage helpers ──────────────────────────────────────
function loadLocalKnowledge(): KnowledgeBank | null {
  try { return JSON.parse(localStorage.getItem(KNOWLEDGE_BANK_KEY) ?? "null"); } catch { return null; }
}
function saveLocalKnowledge(bank: KnowledgeBank) {
  localStorage.setItem(KNOWLEDGE_BANK_KEY, JSON.stringify(bank));
}
function clearLocalKnowledge() {
  localStorage.removeItem(KNOWLEDGE_BANK_KEY);
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function Documents() {
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<Array<{ filename: string; data: any; isXer: boolean }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [knowledgeBank, setKnowledgeBank] = useState<KnowledgeBank | null>(loadLocalKnowledge);

  const processFiles = useCallback(async (files: File[]) => {
    setLoading(true);
    setError(null);

    const newResults: typeof results = [];
    let bankEntries: KnowledgeEntry[] = knowledgeBank?.entries ?? [];

    for (const file of files) {
      try {
        const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
        const isXer = ext === "xer";

        if (isXer) {
          const content = await file.text();
          const res = await fetch(`${BASE_URL}/api/documents/parse-xer`, {
            method: "POST",
            headers: { "Content-Type": "text/plain" },
            body: content,
          });
          if (!res.ok) throw new Error("XER parse failed");
          const data = await res.json();
          newResults.push({ filename: file.name, data, isXer: true });

          bankEntries = [...bankEntries, {
            id: crypto.randomUUID(),
            filename: file.name,
            fileType: "xer",
            parsedAt: new Date().toISOString(),
            documentCategory: "Schedule / P6",
            keyFindings: [`Activities: ${data.summary?.totalActivities ?? 0}`, `Milestones: ${data.summary?.milestones ?? 0}`, `Health score: ${data.summary?.healthScore ?? 0}/100`],
            summary: `Primavera P6 schedule: ${data.project?.name ?? file.name}. ${data.summary?.totalActivities ?? 0} activities, ${data.summary?.criticalActivities ?? 0} critical.`,
          }];
        } else {
          const arrayBuffer = await file.arrayBuffer();
          const base64 = btoa(String.fromCharCode(...new Uint8Array(arrayBuffer)));
          const res = await fetch(`${BASE_URL}/api/documents/parse-universal`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ filename: file.name, mimeType: file.type, content: base64 }),
          });
          if (!res.ok) throw new Error(`Parse failed for ${file.name}`);
          const data = await res.json();
          newResults.push({ filename: file.name, data, isXer: false });

          bankEntries = [...bankEntries, {
            id: data.id,
            filename: file.name,
            fileType: data.fileType,
            parsedAt: data.parsedAt,
            documentCategory: data.context?.documentCategory ?? "Document",
            keyFindings: data.context?.keyFindings ?? [],
            summary: data.context?.summary ?? "",
          }];
        }
      } catch (e: any) {
        setError(`Error parsing ${file.name}: ${e?.message ?? "Unknown error"}`);
      }
    }

    if (newResults.length > 0) {
      setResults(prev => [...newResults, ...prev]);

      const allEntries = bankEntries;
      const consolidated = {
        summary: `${allEntries.length} document(s) loaded. ${allEntries.map(e => e.summary).join(" ")}`,
        keyFindings: allEntries.flatMap(e => e.keyFindings),
        address: allEntries.find(e => e.summary.match(/3901|Rainbow|Kansas City|Lawrence/i))?.summary.match(/([\d\w\s,]+(?:Blvd|Ave|Kansas City|KS|Lawrence)[^.]*)/i)?.[1],
        clientName: allEntries.find(e => e.documentCategory.includes("Contract") || e.documentCategory.includes("Survey"))?.summary.match(/KUMC|University of Kansas|Collins/i)?.[0] === "KUMC" ? "University of Kansas Medical Center (KUMC)" : undefined,
        projectType: allEntries.some(e => /nuclear|radiation|survey|marssim/i.test(e.documentCategory)) ? "nuclear" : undefined,
        suggestedName: allEntries.find(e => /nuclear|marssim|decommission|smith.?east/i.test(e.summary))?.summary.match(/Smith.?East\s*Lab[a-z]*/i)?.[0] ?? undefined,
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
    fetch(`${BASE_URL}/api/documents/knowledge`, { method: "DELETE" }).catch(() => {});
  };

  const handleRemoveEntry = (id: string) => {
    if (!knowledgeBank) return;
    const entries = knowledgeBank.entries.filter(e => e.id !== id);
    if (entries.length === 0) { handleClearBank(); return; }
    const newBank = { ...knowledgeBank, entries };
    setKnowledgeBank(newBank);
    saveLocalKnowledge(newBank);
    fetch(`${BASE_URL}/api/documents/knowledge/${id}`, { method: "DELETE" }).catch(() => {});
  };

  const handleFeedToProject = () => {
    if (!knowledgeBank) return;
    localStorage.setItem("kojie_knowledge_bank", JSON.stringify(knowledgeBank));
    window.location.href = `${BASE_URL || "/"}`; // Navigate to dashboard to create project
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 max-w-5xl mx-auto">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">Document Intelligence</h1>
          <p className="text-muted-foreground mt-1">Upload documents and photos for Kojie AI analysis — feeds automatically into project creation.</p>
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
          <p><span className="text-orange-400 font-bold">Nuclear Safety First.</span> Upload your survey plans, isotope reports, characterisation documents, and site photos here. Kojie AI will extract radiation data, DCGL values, hot zone classifications, and regulatory references — then automatically carry this intelligence into any new project you create. Your data drives your safety.</p>
        </div>
      </div>

      {/* Contract download */}
      <ContractDownloadPanel />

      {/* Knowledge Bank — shown if entries exist */}
      {knowledgeBank && knowledgeBank.entries.length > 0 && (
        <KnowledgeBankPanel
          bank={knowledgeBank}
          onClear={handleClearBank}
          onRemove={handleRemoveEntry}
          onFeedToProject={handleFeedToProject}
        />
      )}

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

      {/* Results */}
      {results.length > 0 && (
        <div className="space-y-8">
          {results.map((r, i) => (
            <div key={i}>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <FolderOpen className="w-4 h-4 text-primary" />
                  <p className="text-sm font-bold text-foreground">{r.filename}</p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setResults(prev => prev.filter((_, j) => j !== i))} className="text-muted-foreground hover:text-destructive h-7">
                  <X className="w-3.5 h-3.5" />
                </Button>
              </div>
              {r.isXer ? <XerResults result={r.data} /> : <UniversalResult result={r.data} filename={r.filename} />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Contract Download Panel ───────────────────────────────────────────────────
function ContractDownloadPanel() {
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const res = await fetch(`${BASE_URL}/api/contract/marssim`);
      if (!res.ok) throw new Error("Generation failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "MARSSIM_Survey_Agreement_KUMC_Smith-East_Lab.docx";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 5000);
    } catch (e) {
      console.error(e);
    } finally {
      setDownloading(false);
    }
  };

  const sections = [
    { label: "Parties", detail: "Robert Collins / Collins Federal Services ↔ KUMC" },
    { label: "Scope", detail: "Full MARSSIM survey — Rooms 2007, 3017 + Class 2/3 coverage" },
    { label: "Schedule", detail: "June–August 2026 · ~8 weeks · 7 project phases" },
    { label: "Fee", detail: "$326,000 lump sum · milestone payment schedule" },
    { label: "Isotopes", detail: "C-14 (5,000 dpm/100cm² DCGL_W) · H-3 (LSC only)" },
    { label: "Regulatory", detail: "KDHE K.A.R. 28-35 · NUREG-1575 · NUREG-1757 Vol.2" },
    { label: "Insurance", detail: "CGL $2M · E&O $1M · Umbrella $2M · WC/Auto" },
    { label: "AI Platform", detail: "Kojie AI 4-agent consensus · Sovereign 144 SHA-256 seal" },
    { label: "Governing Law", detail: "State of Kansas · Wyandotte/Johnson County venue" },
    { label: "Exhibit A", detail: "Site-specific isotope parameters table (C-14 · H-3)" },
  ];

  return (
    <div className="rounded-2xl border border-primary/20 bg-primary/5 overflow-hidden">
      <div className="flex items-center justify-between px-6 py-4 border-b border-primary/20 bg-primary/10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center">
            <ScrollText className="w-5 h-5 text-primary" />
          </div>
          <div>
            <p className="text-sm font-bold text-foreground">MARSSIM Survey Services Agreement</p>
            <p className="text-xs text-muted-foreground">Smith-East Lab · University of Kansas Medical Center · Collins Federal Services</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Badge className="text-[9px] bg-primary/20 text-primary border-primary/30 font-mono">KOJIE AI COMPLETE</Badge>
          <Badge className="text-[9px] bg-green-500/20 text-green-400 border-green-500/30 font-mono">READY TO EXECUTE</Badge>
          <Button onClick={handleDownload} disabled={downloading} className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold text-xs shadow-lg shadow-primary/20">
            {downloading ? (
              <><span className="w-3 h-3 rounded-full border-2 border-background/50 border-t-background animate-spin mr-2" />Generating...</>
            ) : downloaded ? (
              <><CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />Downloaded!</>
            ) : (
              <><Download className="w-3.5 h-3.5 mr-1.5" />Download Contract (.docx)</>
            )}
          </Button>
        </div>
      </div>
      <div className="p-5">
        <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
          A comprehensive, site-specific MARSSIM Radiological Survey Services Agreement pre-populated with all real project data. 20 clauses, complete regulatory references, isotope parameters, 7-phase schedule, milestone payment terms, and Exhibit A isotope data table.
        </p>
        <div className="grid grid-cols-2 gap-2">
          {sections.map(s => (
            <div key={s.label} className="flex items-start gap-2 p-2.5 rounded-lg bg-background/60 border border-border/50">
              <Scale className="w-3 h-3 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-[10px] font-bold text-foreground">{s.label}</p>
                <p className="text-[10px] text-muted-foreground">{s.detail}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between p-3 rounded-lg bg-background/40 border border-border/40">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-primary" />
            <span className="text-[10px] font-mono text-primary">Sovereign 144 · Kojie AI · Collins Federal Services</span>
          </div>
          <span className="text-[10px] text-muted-foreground font-mono">{new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</span>
        </div>
      </div>
    </div>
  );
}
