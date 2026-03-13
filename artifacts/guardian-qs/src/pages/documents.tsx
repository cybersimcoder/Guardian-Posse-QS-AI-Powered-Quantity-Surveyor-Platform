import { useState, useCallback } from "react";
import {
  Upload, FileText, Zap, CheckCircle2, AlertTriangle, ChevronDown, ChevronUp,
  Database, Eye, Shield, TrendingUp, Activity, GitBranch, Users, Calendar,
  BarChart3, Cpu, Info, X, FileCode2, ListChecks, Clock, Download, ScrollText, Scale
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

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
  TT_Task: "Regular Activity",
  TT_Mile: "Milestone",
  TT_FinMile: "Finish Milestone",
  TT_StartMile: "Start Milestone",
  TT_LOE: "Level of Effort",
  TT_Rsrc: "Resource Dependent",
  TT_WBS: "WBS Summary",
};

const REL_LABELS: Record<string, string> = {
  PR_FS: "Finish → Start",
  PR_SS: "Start → Start",
  PR_FF: "Finish → Finish",
  PR_SF: "Start → Finish",
};

// ── Stat box ──────────────────────────────────────────────────────────────────
function StatBox({ icon: Icon, label, value, sub, color = "text-primary" }: {
  icon: React.ElementType; label: string; value: string | number; sub?: string; color?: string;
}) {
  return (
    <div className="bg-card border border-border rounded-xl p-4 flex flex-col gap-1">
      <div className="flex items-center gap-2 mb-1">
        <Icon className={`w-3.5 h-3.5 ${color}`} />
        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{label}</span>
      </div>
      <span className={`text-2xl font-mono font-bold ${color}`}>{value}</span>
      {sub && <span className="text-[10px] text-muted-foreground">{sub}</span>}
    </div>
  );
}

// ── Health score ring ─────────────────────────────────────────────────────────
function HealthRing({ score }: { score: number }) {
  const color = score >= 80 ? "#00ffc8" : score >= 60 ? "#d4a843" : "#FF6B00";
  const label = score >= 80 ? "Healthy" : score >= 60 ? "Moderate" : "At Risk";
  return (
    <div className="flex flex-col items-center justify-center gap-2">
      <svg width="90" height="90" viewBox="0 0 90 90">
        <circle cx="45" cy="45" r="36" fill="none" stroke="#1e2d47" strokeWidth="8" />
        <circle
          cx="45" cy="45" r="36" fill="none" stroke={color} strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${(score / 100) * 226} 226`}
          transform="rotate(-90 45 45)"
          style={{ transition: "stroke-dasharray 1s ease" }}
        />
        <text x="45" y="49" textAnchor="middle" fontSize="18" fontWeight="bold" fill={color} fontFamily="monospace">{score}</text>
      </svg>
      <span className="text-xs font-mono" style={{ color }}>{label}</span>
    </div>
  );
}

// ── Upload zone ───────────────────────────────────────────────────────────────
function DropZone({ onFile, loading }: { onFile: (f: File) => void; loading: boolean }) {
  const [dragging, setDragging] = useState(false);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) onFile(f);
  }, [onFile]);

  const onInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) onFile(f);
    e.target.value = "";
  };

  return (
    <div
      onDragOver={e => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={`relative border-2 border-dashed rounded-2xl transition-all duration-300 flex flex-col items-center justify-center gap-5 py-16 px-8 text-center cursor-pointer
        ${dragging
          ? "border-primary bg-primary/10 shadow-[0_0_30px_rgba(0,255,200,0.1)]"
          : "border-border hover:border-primary/40 hover:bg-primary/5"
        }
        ${loading ? "opacity-60 pointer-events-none" : ""}
      `}
    >
      <input
        type="file"
        accept=".xer,application/xer,text/plain"
        onChange={onInput}
        className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
        disabled={loading}
      />

      {loading ? (
        <>
          <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-center">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
          <div>
            <p className="text-base font-bold text-foreground">Parsing Schedule…</p>
            <p className="text-xs text-muted-foreground mt-1">4 agents reading activities, WBS, resources & relationships</p>
          </div>
          <div className="flex items-center gap-4">
            {[
              { name: "SecuritySentinel", color: "text-orange-400" },
              { name: "AiOracle", color: "text-blue-400" },
              { name: "DataWizard", color: "text-teal-400" },
              { name: "ComplianceChief", color: "text-violet-400" },
            ].map(a => (
              <div key={a.name} className={`text-[10px] font-mono animate-pulse ${a.color}`}>{a.name}</div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-center">
            <FileCode2 className="w-8 h-8 text-primary" />
          </div>
          <div>
            <p className="text-base font-bold text-foreground">Drop your Primavera P6 XER file here</p>
            <p className="text-xs text-muted-foreground mt-1">or click to browse — max 20 MB</p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {["Activities & Milestones", "WBS Structure", "Critical Path", "Resources", "Logic Links", "Schedule Health"].map(tag => (
              <span key={tag} className="text-[10px] px-2.5 py-1 rounded-full border border-border text-muted-foreground bg-background/40">{tag}</span>
            ))}
          </div>
          <p className="text-[10px] text-muted-foreground/60">Supports Primavera P6 XER exports from all P6 versions</p>
        </>
      )}
    </div>
  );
}

// ── Collapsible section ───────────────────────────────────────────────────────
function Section({ title, icon: Icon, children, defaultOpen = true }: {
  title: string; icon: React.ElementType; children: React.ReactNode; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-muted/20 transition-colors"
      >
        <div className="flex items-center gap-2">
          <Icon className="w-4 h-4 text-primary" />
          <span className="text-sm font-bold text-foreground">{title}</span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
      </button>
      {open && <div className="px-4 pb-4">{children}</div>}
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
      {/* Header strip */}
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
          <Button
            onClick={handleDownload}
            disabled={downloading}
            className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold text-xs shadow-lg shadow-primary/20"
          >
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

      {/* Content overview */}
      <div className="p-5">
        <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
          A comprehensive, site-specific MARSSIM Radiological Survey Services Agreement pre-populated with all real project data from the Smith-East Lab characterization survey.
          Covers all 20 clauses with complete regulatory references, isotope-specific parameters, a 7-phase project schedule, milestone payment terms, insurance requirements, and Exhibit A isotope data table.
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
          <span className="text-[10px] text-muted-foreground font-mono">Agreement Date: {new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</span>
        </div>
      </div>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function Documents() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>("");

  const handleFile = async (file: File) => {
    setFileName(file.name);
    setError(null);
    setResult(null);
    setLoading(true);

    try {
      const text = await file.text();
      const res = await fetch(`${BASE_URL}/api/documents/parse-xer`, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: text,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message ?? "Parse failed");
      }

      const data = await res.json();
      setResult(data);
    } catch (e: any) {
      setError(e?.message ?? "Failed to parse XER file. Ensure it's a valid Primavera P6 export.");
    } finally {
      setLoading(false);
    }
  };

  const reset = () => { setResult(null); setError(null); setFileName(""); };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 max-w-5xl mx-auto">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">Document Intelligence</h1>
          <p className="text-muted-foreground mt-1">Upload Primavera P6 XER schedule files for 4-agent consensus analysis.</p>
        </div>
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-primary/5 border border-primary/20">
          <Cpu className="w-4 h-4 text-primary" />
          <span className="text-xs font-mono text-primary">XER · PDF · XLSX — Coming Soon</span>
        </div>
      </div>

      {/* Info banner */}
      <div className="p-4 rounded-xl bg-blue-500/5 border border-blue-500/20 flex items-start gap-3">
        <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
        <div className="text-xs text-muted-foreground leading-relaxed space-y-1">
          <p><span className="text-blue-400 font-medium">Yes — all four agents are fully trained on Primavera P6 XER format.</span> GPT-4o, Claude 3.5 Sonnet, Gemini 2.5, and Grok can parse activities, WBS, critical path, resource assignments, and logic links from your XER export. The file never leaves your infrastructure — parsing happens on the Guardian Posse server before the structured data is passed to each agent for consensus analysis.</p>
        </div>
      </div>

      {/* ── CONTRACT DOWNLOAD SECTION ─────────────────────────────────────── */}
      <ContractDownloadPanel />

      {/* Upload zone */}
      {!result && (
        <DropZone onFile={handleFile} loading={loading} />
      )}

      {/* Error */}
      {error && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-destructive/10 border border-destructive/20">
          <AlertTriangle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm text-destructive font-medium">Parse Error</p>
            <p className="text-xs text-muted-foreground mt-0.5">{error}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={reset}><X className="w-4 h-4" /></Button>
        </div>
      )}

      {/* Results */}
      {result && (
        <div className="space-y-5">
          {/* File + consensus header */}
          <div className="bg-card border border-border rounded-xl p-5">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                  <FileCode2 className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="text-base font-bold text-foreground">{result.project?.name || fileName}</p>
                  <p className="text-xs font-mono text-muted-foreground">{fileName}</p>
                  {result.project?.planStart && (
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {result.project.planStart} → {result.project.planEnd || "ongoing"}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge className="text-xs border bg-primary/10 text-primary border-primary/20">
                  {result.consensus?.agreementLevel}
                </Badge>
                <Button variant="ghost" size="sm" onClick={reset} className="text-muted-foreground hover:text-foreground">
                  <X className="w-4 h-4 mr-1" /> New File
                </Button>
              </div>
            </div>

            {/* Sovereign hash */}
            <div className="p-3 rounded-lg bg-background/50 border border-primary/10 flex items-center justify-between gap-3">
              <div>
                <p className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider">Sovereign 144 Schedule Hash</p>
                <p className="text-xs font-mono text-primary mt-0.5 break-all">{result.consensus?.sovereign144Hash}</p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[9px] font-mono text-muted-foreground">Consensus</p>
                <p className="text-lg font-mono font-bold text-primary">{result.consensus?.meanConfidence}%</p>
              </div>
            </div>
          </div>

          {/* Stats + health */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatBox icon={Activity} label="Activities" value={result.summary?.totalActivities ?? 0} sub={`${result.summary?.milestones ?? 0} milestones`} />
            <StatBox icon={GitBranch} label="Critical Path" value={result.summary?.criticalActivities ?? 0} color={result.summary?.criticalActivities > 0 ? "text-orange-400" : "text-primary"} sub="zero-float tasks" />
            <StatBox icon={Users} label="Resources" value={result.summary?.resources ?? 0} sub={`${result.summary?.relationships ?? 0} logic links`} />
            <StatBox icon={CheckCircle2} label="Avg Completion" value={`${result.summary?.avgCompletion ?? 0}%`} sub={`${result.summary?.completed ?? 0} complete`} />
          </div>

          {/* Health + progress breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-card border border-border rounded-xl p-5 flex items-center gap-6">
              <HealthRing score={result.summary?.healthScore ?? 0} />
              <div className="flex-1 space-y-2">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Schedule Health</p>
                {[
                  { label: "Not Started", count: result.summary?.notStarted, color: "bg-muted-foreground/40" },
                  { label: "In Progress", count: result.summary?.inProgress, color: "bg-yellow-500" },
                  { label: "Complete", count: result.summary?.completed, color: "bg-primary" },
                ].map(({ label, count, color }) => {
                  const total = result.summary?.totalActivities ?? 1;
                  const pct = total > 0 ? (count / total) * 100 : 0;
                  return (
                    <div key={label}>
                      <div className="flex justify-between text-xs text-muted-foreground mb-1">
                        <span>{label}</span>
                        <span className="font-mono">{count}</span>
                      </div>
                      <div className="h-1.5 bg-background rounded-full overflow-hidden">
                        <div className={`h-full ${color} rounded-full transition-all`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Float distribution */}
            <div className="bg-card border border-border rounded-xl p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3">Total Float Distribution</p>
              <div className="space-y-2">
                {[
                  { label: "Negative Float", key: "negative", color: "bg-red-500", textColor: "text-red-400" },
                  { label: "Critical (0 days)", key: "zero", color: "bg-orange-500", textColor: "text-orange-400" },
                  { label: "Low (≤5 days)", key: "low", color: "bg-yellow-500", textColor: "text-yellow-400" },
                  { label: "Medium (≤20 days)", key: "medium", color: "bg-primary", textColor: "text-primary" },
                  { label: "High (>20 days)", key: "high", color: "bg-cyan-500", textColor: "text-cyan-400" },
                ].map(({ label, key, color, textColor }) => {
                  const val = result.floatDistribution?.[key] ?? 0;
                  const total = result.summary?.totalActivities ?? 1;
                  const pct = total > 0 ? (val / total) * 100 : 0;
                  return (
                    <div key={key}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-muted-foreground">{label}</span>
                        <span className={`font-mono ${textColor}`}>{val}</span>
                      </div>
                      <div className="h-1.5 bg-background rounded-full overflow-hidden">
                        <div className={`h-full ${color} rounded-full`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 4 Agent Analysis */}
          <Section title="4-Agent Consensus Analysis" icon={Cpu}>
            <div className="space-y-3 pt-1">
              {(result.agents ?? []).map((agent: any) => (
                <div key={agent.agentName} className={`rounded-xl border p-4 ${AGENT_COLORS[agent.color] ?? "bg-card border-border"}`}>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      {AGENT_ICONS[agent.agentName]}
                      <span className="text-sm font-bold">{agent.agentName}</span>
                      <span className="text-[10px] opacity-60 font-mono">{agent.model}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono opacity-70">{agent.role}</span>
                      <Badge className="text-[9px] border bg-background/20 border-current">{agent.confidence}%</Badge>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {(agent.findings ?? []).map((finding: string, i: number) => (
                      <div key={i} className="flex items-start gap-2">
                        <span className="text-[10px] leading-relaxed opacity-80">{finding}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Section>

          {/* Critical Path */}
          {result.criticalActivities?.length > 0 && (
            <Section title={`Critical Path Activities (${result.criticalActivities.length})`} icon={AlertTriangle} defaultOpen={false}>
              <ScrollArea className="max-h-72">
                <div className="space-y-0 pt-1">
                  <div className="grid grid-cols-4 gap-2 pb-2 border-b border-border">
                    {["Code", "Activity Name", "Start → End", "Status"].map(h => (
                      <span key={h} className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider">{h}</span>
                    ))}
                  </div>
                  {result.criticalActivities.map((a: any, i: number) => {
                    const statusInfo = STATUS_LABELS[a.status] ?? { label: a.status, color: "text-muted-foreground" };
                    return (
                      <div key={i} className={`grid grid-cols-4 gap-2 py-2 border-b border-border/30 text-xs ${i % 2 === 0 ? "" : "bg-muted/10"}`}>
                        <span className="font-mono text-primary">{a.code}</span>
                        <span className="text-foreground col-span-1 truncate" title={a.name}>{a.name}</span>
                        <span className="text-muted-foreground text-[10px]">{a.start?.slice(0, 10) ?? "—"} → {a.end?.slice(0, 10) ?? "—"}</span>
                        <span className={`text-[10px] ${statusInfo.color}`}>{statusInfo.label}</span>
                      </div>
                    );
                  })}
                </div>
              </ScrollArea>
            </Section>
          )}

          {/* Milestones */}
          {result.milestoneList?.length > 0 && (
            <Section title={`Contract Milestones (${result.milestoneList.length})`} icon={ListChecks} defaultOpen={false}>
              <div className="space-y-2 pt-1">
                {result.milestoneList.map((m: any, i: number) => {
                  const statusInfo = STATUS_LABELS[m.status] ?? { label: m.status, color: "text-muted-foreground" };
                  return (
                    <div key={i} className="flex items-center gap-3 py-2 border-b border-border/30">
                      <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${statusInfo.color}`} />
                      <span className="text-xs font-mono text-primary w-20 shrink-0">{m.code}</span>
                      <span className="text-xs text-foreground flex-1">{m.name}</span>
                      <span className="text-[10px] text-muted-foreground shrink-0">{m.date?.slice(0, 10) ?? "—"}</span>
                      <span className={`text-[10px] shrink-0 ${statusInfo.color}`}>{statusInfo.label}</span>
                    </div>
                  );
                })}
              </div>
            </Section>
          )}

          {/* WBS */}
          {result.wbsSummary?.length > 0 && (
            <Section title={`Work Breakdown Structure (${result.wbsSummary.length} nodes with activities)`} icon={GitBranch} defaultOpen={false}>
              <div className="space-y-1 pt-1">
                {result.wbsSummary.map((w: any, i: number) => (
                  <div key={i} className="flex items-center gap-3 py-1.5 border-b border-border/20">
                    <span className="text-[10px] font-mono text-primary w-6 shrink-0">{i + 1}</span>
                    <span className="text-xs text-foreground flex-1">{w.name}</span>
                    <span className="text-[10px] font-mono text-muted-foreground">{w.activities} activit{w.activities === 1 ? "y" : "ies"}</span>
                  </div>
                ))}
              </div>
            </Section>
          )}

          {/* Resources */}
          {result.resourceSummary?.length > 0 && (
            <Section title={`Resource Summary (${result.resourceSummary.length} active resources)`} icon={Users} defaultOpen={false}>
              <div className="pt-1">
                <div className="grid grid-cols-4 gap-2 pb-2 border-b border-border">
                  {["Code", "Name", "Type", "Assignments"].map(h => (
                    <span key={h} className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider">{h}</span>
                  ))}
                </div>
                <div className="space-y-0">
                  {result.resourceSummary.map((r: any, i: number) => (
                    <div key={i} className={`grid grid-cols-4 gap-2 py-2 border-b border-border/30 text-xs ${i % 2 === 0 ? "" : "bg-muted/10"}`}>
                      <span className="font-mono text-primary">{r.code}</span>
                      <span className="text-foreground">{r.name}</span>
                      <span className="text-muted-foreground text-[10px]">{r.type}</span>
                      <span className="font-mono text-foreground">{r.assignments}</span>
                    </div>
                  ))}
                </div>
              </div>
            </Section>
          )}

          {/* Logic */}
          {Object.keys(result.relationshipTypes ?? {}).length > 0 && (
            <Section title="Logic Link Breakdown" icon={GitBranch} defaultOpen={false}>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2">
                {Object.entries(result.relationshipTypes).map(([type, count]: [string, any]) => (
                  <div key={type} className="bg-background/50 border border-border rounded-lg p-3 text-center">
                    <p className="text-lg font-mono font-bold text-primary">{count}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{REL_LABELS[type] ?? type}</p>
                  </div>
                ))}
              </div>
            </Section>
          )}

          {/* Activity type mix */}
          {Object.keys(result.typeBreakdown ?? {}).length > 0 && (
            <Section title="Activity Type Mix" icon={BarChart3} defaultOpen={false}>
              <div className="flex flex-wrap gap-2 pt-2">
                {Object.entries(result.typeBreakdown).map(([type, count]: [string, any]) => (
                  <div key={type} className="flex items-center gap-2 bg-background/50 border border-border rounded-full px-3 py-1.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary" />
                    <span className="text-xs text-foreground">{TYPE_LABELS[type] ?? type}</span>
                    <span className="text-xs font-mono text-primary">{count}</span>
                  </div>
                ))}
              </div>
            </Section>
          )}
        </div>
      )}

      {/* Capability info footer */}
      {!result && !loading && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              icon: Cpu,
              title: "Agent Training",
              desc: "All four agents (GPT-4o, Claude 3.5 Sonnet, Gemini 2.5, Grok) have extensive training on Primavera P6 XER schema — activity codes, WBS hierarchies, resource calendars, and constraint logic.",
              color: "text-primary",
            },
            {
              icon: FileCode2,
              title: "XER Parsing",
              desc: "The Guardian Posse server parses your XER %T/%F/%R tables server-side, extracting all TASK, WBS, TASKPRED, RSRC, TASKRSRC and PROJECT records before feeding structured JSON to each agent.",
              color: "text-blue-400",
            },
            {
              icon: Clock,
              title: "Coming Soon",
              desc: "PDF contract documents, Excel BOQ workbooks, and MPX schedule files are next on the roadmap. Each will get the same 4-agent consensus treatment with Sovereign 144 verification.",
              color: "text-muted-foreground",
            },
          ].map(({ icon: Icon, title, desc, color }) => (
            <Card key={title} className="glass-panel border-border/50">
              <CardContent className="p-4">
                <Icon className={`w-5 h-5 ${color} mb-3`} />
                <p className="text-sm font-bold text-foreground mb-1.5">{title}</p>
                <p className="text-xs text-muted-foreground leading-relaxed">{desc}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
