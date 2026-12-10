import { useState, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import {
  Bot, Sparkles, CheckCircle2, AlertTriangle, ChevronRight, ChevronLeft,
  HardHat, Building2, MapPin, Users, Cpu, Eye, Database, Shield, TrendingUp,
  Zap, Radiation, ArrowRight, Plus, X, Brain, Lightbulb, FileText, Search, Loader2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getApiBase, apiHeaders } from "@/lib/api";
import { safeFetchJson } from "@/lib/aiFetch";
import { useAiLoadingMessage, AI_SLOW_MODEL_NOTICE } from "@/lib/aiConfig";

// ── Types ────────────────────────────────────────────────────────────────────
interface AgentConfig {
  agentName: string;
  model: string;
  color: string;
  role: string;
  priority: string;
  reasoning: string;
}
interface PhotoStructure { building: string; wings: string[] }
interface ChecklistItem { step: string; required: boolean }
interface AiAnalysis {
  typeLabel: string;
  riskLevel: string;
  riskColor: string;
  projectCode: string;
  suggestedName: string;
  suggestedAddress?: string;
  suggestedClient?: string;
  boqTrades: string[];
  photoStructure: PhotoStructure[];
  agents: AgentConfig[];
  requiresMARSSIM: boolean;
  hasKnowledgeContext?: boolean;
  knowledgeInsights?: string[];
  agentConsensus: { agreementLevel: string; setupConfidence: number; note: string };
  onboardingChecklist: ChecklistItem[];
}

interface KnowledgeBank {
  entries: Array<{ id: string; filename: string; fileType: string; documentCategory: string; summary: string; keyFindings: string[] }>;
  consolidated: {
    summary: string;
    suggestedName?: string;
    address?: string;
    clientName?: string;
    projectType?: string;
    keyFindings: string[];
  };
}

// ── Constants ────────────────────────────────────────────────────────────────
const PROJECT_TYPES = [
  { id: "commercial", label: "Commercial Construction", icon: "🏢", desc: "Office towers, retail, mixed-use, residential" },
  { id: "industrial", label: "Industrial Facility", icon: "🏭", desc: "Factories, warehouses, processing plants, refineries" },
  { id: "infrastructure", label: "Infrastructure", icon: "🛣️", desc: "Roads, bridges, tunnels, rail, pipelines, utilities" },
  { id: "nuclear", label: "Nuclear / Radiation", icon: "☢️", desc: "Decommissioning, MARSSIM surveys, radiation remediation" },
];

const AGENT_ICONS: Record<string, React.ReactNode> = {
  AiOracle: <Eye className="w-3.5 h-3.5" />,
  DataWizard: <Database className="w-3.5 h-3.5" />,
  ComplianceChief: <Shield className="w-3.5 h-3.5" />,
  SecuritySentinel: <TrendingUp className="w-3.5 h-3.5" />,
};

const AGENT_COLORS: Record<string, string> = {
  blue: "text-blue-400 bg-blue-500/10 border-blue-500/30",
  teal: "text-teal-400 bg-teal-500/10 border-teal-500/30",
  violet: "text-violet-400 bg-violet-500/10 border-violet-500/30",
  orange: "text-orange-400 bg-orange-500/10 border-orange-500/30",
  yellow: "text-yellow-400 bg-yellow-500/10 border-yellow-500/30",
};

const PRIORITY_BADGE: Record<string, string> = {
  CRITICAL: "bg-orange-500/20 text-orange-400 border-orange-500/30",
  HIGH: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
  STANDARD: "bg-primary/20 text-primary border-primary/30",
};

const RISK_STYLE: Record<string, string> = {
  CRITICAL: "text-orange-400 bg-orange-500/10 border-orange-500/30",
  HIGH: "text-yellow-400 bg-yellow-500/10 border-yellow-500/30",
  MODERATE: "text-cyan-400 bg-cyan-500/10 border-cyan-500/30",
  STANDARD: "text-primary bg-primary/10 border-primary/30",
};

// ── Field component ──────────────────────────────────────────────────────────
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{label}</label>
      {children}
    </div>
  );
}

function Input({ value, onChange, placeholder, ...rest }: Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange"> & { value: string; onChange: (v: string) => void }) {
  return (
    <input
      {...rest}
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full rounded-lg border border-border bg-background/50 px-3 py-2.5 text-sm text-foreground focus:outline-none focus:border-primary/60 focus:ring-1 focus:ring-primary/20 transition-all placeholder:text-muted-foreground/50"
    />
  );
}

// ── Step indicator ───────────────────────────────────────────────────────────
function StepDots({ step, total }: { step: number; total: number }) {
  return (
    <div className="flex items-center gap-2">
      {Array.from({ length: total }, (_, i) => (
        <div key={i} className={`h-1.5 rounded-full transition-all duration-300 ${i < step ? "bg-primary w-6" : i === step ? "bg-primary w-8" : "bg-border w-3"}`} />
      ))}
    </div>
  );
}

// ── Main Component ───────────────────────────────────────────────────────────
interface NewProjectModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (project: { id: number; name: string }) => void;
  navigateOnCreated?: boolean;
  loadLegacyKnowledgeBank?: boolean;
}

type EpaFacility = {
  epaId:   string | null;
  name:    string;
  address: string;
  city:    string;
  state:   string;
  zip:     string;
  programs: string[];
  radInfo: boolean;
  rcraHazWaste: boolean;
};

export function NewProjectModal({ open, onClose, onCreated, navigateOnCreated = true, loadLegacyKnowledgeBank = true }: NewProjectModalProps) {
  const [, navigate] = useLocation();
  const mounted = useRef(false);
  const redirectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (redirectTimer.current !== null) clearTimeout(redirectTimer.current);
    };
  }, []);
  const [step, setStep] = useState(0); // 0=details, 1=type, 2=ai-analysis, 3=confirm, 4=done
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [clientName, setClientName] = useState("");
  const [projectType, setProjectType] = useState("");
  const [buildingCount, setBuildingCount] = useState("1");
  const [analysing, setAnalysing] = useState(false);
  const [analysis, setAnalysis] = useState<AiAnalysis | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [knowledgeBank, setKnowledgeBank] = useState<KnowledgeBank | null>(null);

  const [epaFacilities, setEpaFacilities] = useState<EpaFacility[]>([]);
  const [epaLoading,    setEpaLoading]    = useState(false);
  const [epaError,      setEpaError]      = useState("");
  const [epaSearched,   setEpaSearched]   = useState(false);
  const { loadingMessage: aiLoadingMessage } = useAiLoadingMessage(`${getApiBase()}/api`, {
    fast: "",
    slow: AI_SLOW_MODEL_NOTICE,
  });

  async function searchEpaFacilities() {
    const query = address.trim() || name.trim();
    if (!query) return;
    setEpaLoading(true); setEpaError(""); setEpaSearched(false);
    try {
      const API_BASE = getApiBase();
      const params = address.trim()
        ? `address=${encodeURIComponent(address.trim())}`
        : `name=${encodeURIComponent(name.trim())}`;
      const r = await fetch(`${API_BASE}/api/epa/facility?${params}`, { headers: apiHeaders() });
      if (!r.ok) throw new Error("EPA ENVIROFACTS unavailable");
      const json = await r.json();
      setEpaFacilities((json.facilities ?? []).slice(0, 8));
      setEpaSearched(true);
    } catch {
      setEpaError("Could not reach EPA ENVIROFACTS — search manually.");
    } finally {
      setEpaLoading(false);
    }
  }

  function applyEpaFacility(fac: EpaFacility) {
    if (!name && fac.name) setName(fac.name);
    const fullAddr = [fac.address, fac.city, fac.state, fac.zip].filter(Boolean).join(", ");
    if (!address && fullAddr) setAddress(fullAddr);
    if (!clientName && fac.name) setClientName(fac.name);
    if (fac.radInfo) setProjectType("nuclear");
    setEpaFacilities([]);
    setEpaSearched(false);
  }

  useEffect(() => {
    if (open && loadLegacyKnowledgeBank) {
      try {
        const raw = localStorage.getItem("kojie_knowledge_bank");
        if (raw) {
          const kb: KnowledgeBank = JSON.parse(raw);
          setKnowledgeBank(kb);
          // Auto-fill from knowledge bank
          if (!name && kb.consolidated.suggestedName) setName(kb.consolidated.suggestedName);
          if (!address && kb.consolidated.address) setAddress(kb.consolidated.address);
          if (!clientName && kb.consolidated.clientName) setClientName(kb.consolidated.clientName);
          if (!projectType && kb.consolidated.projectType) setProjectType(kb.consolidated.projectType);
        }
      } catch { /* ignore */ }
    }
  }, [open, loadLegacyKnowledgeBank]);

  const resetAndClose = () => {
    setStep(0); setName(""); setAddress(""); setClientName(""); setProjectType("");
    setBuildingCount("1"); setAnalysis(null); setError(null); setKnowledgeBank(null);
    setEpaFacilities([]); setEpaError(""); setEpaSearched(false);
    onClose();
  };

  const runAnalysis = async () => {
    setAnalysing(true);
    setError(null);
    try {
      const knowledgeContext = knowledgeBank?.consolidated
        ? {
            summary: knowledgeBank.consolidated.summary,
            address: knowledgeBank.consolidated.address,
            clientName: knowledgeBank.consolidated.clientName,
            projectType: knowledgeBank.consolidated.projectType,
            suggestedName: knowledgeBank.consolidated.suggestedName,
          }
        : undefined;

      const API_BASE = getApiBase();
      const data = await safeFetchJson<AiAnalysis>(`${API_BASE}/api/projects/ai-assist`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ name, address, clientName, projectType, buildingCount: Number(buildingCount), knowledgeContext }),
      });
      // If AI suggests address/client from knowledge, apply it
      if (data.suggestedAddress && !address) setAddress(data.suggestedAddress);
      if (data.suggestedClient && !clientName) setClientName(data.suggestedClient);
      setAnalysis(data);
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI analysis failed — you can still create the project manually.");
    } finally {
      setAnalysing(false);
    }
  };

  const createProject = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const API_BASE2 = getApiBase();
      const res = await fetch(`${API_BASE2}/api/projects`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({ name: name || analysis?.suggestedName, address, clientName }),
      });
      if (!res.ok) throw new Error();
      const project = await res.json();
      if (!mounted.current) return;
      setStep(4);
      onCreated?.({ id: project.id, name: project.name });
      redirectTimer.current = setTimeout(() => {
        if (!mounted.current) return;
        resetAndClose();
        if (navigateOnCreated) navigate(`/projects/${project.id}`);
      }, 1800);
    } catch {
      if (mounted.current) setError("Failed to create project. Please try again.");
    } finally {
      if (mounted.current) setSubmitting(false);
    }
  };

  const STEPS = 4;

  return (
    <Dialog open={open} onOpenChange={v => !v && resetAndClose()}>
      <DialogContent
        className="max-w-2xl bg-[#0a0f1c] border border-border text-foreground p-0 overflow-hidden flex flex-col max-h-[92vh]"
        onInteractOutside={e => e.preventDefault()}
      >

        {/* Header bar */}
        <div className="relative bg-gradient-to-r from-[#0d1424] to-[#0a1220] border-b border-border px-6 pt-6 pb-5">
          <div className="absolute inset-0 bg-gradient-to-r from-primary/5 via-transparent to-cyan-500/5" />
          <DialogHeader className="relative">
            <DialogTitle className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-cyan-500 flex items-center justify-center shadow-lg shadow-primary/20">
                  {step === 4 ? <CheckCircle2 className="w-5 h-5 text-background" /> : <HardHat className="w-5 h-5 text-background" />}
                </div>
                <div>
                  <p className="text-lg font-display font-bold text-foreground tracking-wide">New Project</p>
                  <p className="text-[10px] font-mono text-muted-foreground">
                    {step === 0 && "Project details"}
                    {step === 1 && "Select project type"}
                    {step === 2 && "AI configuration analysis"}
                    {step === 3 && "Review & confirm"}
                    {step === 4 && "Project created"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                {step < 4 && <StepDots step={step} total={STEPS} />}
                <Badge variant="outline" className="text-[10px] font-mono border-primary/30 text-primary">AI-Assisted</Badge>
              </div>
            </DialogTitle>
          </DialogHeader>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
        <div className="px-6 py-5">

          {/* ── Step 4: Done ── */}
          {step === 4 && (
            <div className="py-10 flex flex-col items-center gap-4 text-center">
              <div className="w-20 h-20 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shadow-xl shadow-primary/10">
                <CheckCircle2 className="w-10 h-10 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">{name || analysis?.suggestedName}</p>
                <p className="text-sm text-muted-foreground mt-1">Project created. Review agent and connection setup before use.</p>
                {analysis?.projectCode && (
                  <p className="text-xs font-mono text-primary mt-2">{analysis.projectCode}</p>
                )}
              </div>
              <p className="text-xs text-muted-foreground animate-pulse">{navigateOnCreated ? "Redirecting to project…" : "Returning to your workspace…"}</p>
            </div>
          )}

          {/* ── Step 0: Project Details ── */}
          {step === 0 && (
            <div className="space-y-5">
              {!loadLegacyKnowledgeBank && (
                <p className="text-xs text-muted-foreground" data-testid="notice-explicit-project-inputs">
                  Enter approved project information here. Shared browser Knowledge Bank drafts are not automatically imported into Jacob; existing imports remain in their original tool.
                </p>
              )}

              {/* Knowledge Bank Banner */}
              {knowledgeBank && knowledgeBank.entries.length > 0 && (
                <div className="flex items-start gap-3 p-3 rounded-xl bg-primary/5 border border-primary/20">
                  <Brain className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-primary mb-1">Knowledge Bank Active — {knowledgeBank.entries.length} document{knowledgeBank.entries.length !== 1 ? "s" : ""} loaded</p>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">Fields below have been pre-filled from your uploaded documents. Edit anything that looks wrong — you're always in control.</p>
                    <div className="flex flex-wrap gap-1 mt-2">
                      {knowledgeBank.entries.map(e => (
                        <span key={e.id} className="text-[9px] font-mono px-1.5 py-0.5 rounded border border-primary/20 bg-primary/10 text-primary truncate max-w-[120px]">{e.filename}</span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4">
                <Field label="Project Name">
                  <Input value={name} onChange={(v: string) => setName(v)} placeholder="e.g. Elk Creek Generating Station Decommission Survey" />
                </Field>
                <Field label="Site Address">
                  <div className="flex gap-2">
                    <Input value={address} onChange={(v: string) => { setAddress(v); setEpaSearched(false); }} placeholder="e.g. 1 Elk Creek Plant Road, Burlington, KS 66839" />
                    <button
                      type="button"
                      onClick={searchEpaFacilities}
                      disabled={epaLoading || (!address.trim() && !name.trim())}
                      title="Search EPA ENVIROFACTS for facility records at this address"
                      className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-lg border border-primary/30 bg-primary/5 text-primary text-xs font-mono hover:bg-primary/15 transition-colors disabled:opacity-40"
                    >
                      {epaLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                      EPA
                    </button>
                  </div>
                </Field>

                {/* EPA ENVIROFACTS Results */}
                {epaError && (
                  <div className="flex items-start gap-2 text-[11px] text-muted-foreground px-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-yellow-400" />{epaError}
                  </div>
                )}
                {epaSearched && epaFacilities.length === 0 && !epaError && (
                  <p className="text-[11px] text-muted-foreground px-1">No EPA-registered facilities found near this address. You can still continue.</p>
                )}
                {epaFacilities.length > 0 && (
                  <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 space-y-2">
                    <p className="text-[10px] font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
                      <Radiation className="w-3 h-3" /> EPA ENVIROFACTS — {epaFacilities.length} facility record{epaFacilities.length !== 1 ? "s" : ""} found
                    </p>
                    <div className="space-y-1.5 max-h-44 overflow-y-auto">
                      {epaFacilities.map((fac, i) => (
                        <button
                          key={fac.epaId ?? i}
                          type="button"
                          onClick={() => applyEpaFacility(fac)}
                          className="w-full text-left p-2.5 rounded-lg border border-border hover:border-primary/40 hover:bg-primary/5 transition-colors"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-foreground truncate">{fac.name}</p>
                              <p className="text-[10px] text-muted-foreground">{[fac.address, fac.city, fac.state].filter(Boolean).join(", ")}</p>
                            </div>
                            <div className="flex gap-1 shrink-0">
                              {fac.radInfo && <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-400 border border-rose-500/20">RADINFO</span>}
                              {fac.rcraHazWaste && <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">RCRA</span>}
                            </div>
                          </div>
                          {fac.epaId && <p className="text-[9px] font-mono text-muted-foreground mt-1">EPA ID: {fac.epaId}</p>}
                        </button>
                      ))}
                    </div>
                    <p className="text-[9px] text-muted-foreground">Click a facility to auto-fill project fields. Source: EPA ENVIROFACTS.</p>
                  </div>
                )}

                <Field label="Client / Principal Contractor">
                  <Input value={clientName} onChange={(v: string) => setClientName(v)} placeholder="e.g. Wolf Creek Operating Corporation" />
                </Field>
                <Field label="Number of Buildings on Site">
                  <div className="flex gap-2">
                    {["1", "2", "3", "4", "5+"].map(n => (
                      <button
                        key={n}
                        onClick={() => setBuildingCount(n === "5+" ? "5" : n)}
                        className={`flex-1 py-2 rounded-lg text-sm font-mono font-bold border transition-all duration-200 ${
                          buildingCount === (n === "5+" ? "5" : n)
                            ? "bg-primary/10 text-primary border-primary/40 shadow-[0_0_8px_rgba(0,255,200,0.1)]"
                            : "bg-background/40 text-muted-foreground border-border hover:border-primary/20 hover:text-foreground"
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </Field>
              </div>

              {error && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs">
                  <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
                </div>
              )}

              <div className="flex justify-end">
                <Button
                  disabled={!name.trim()}
                  onClick={() => setStep(1)}
                  className="bg-primary text-primary-foreground font-bold px-6"
                >
                  Next: Project Type <ChevronRight className="w-4 h-4 ml-1" />
                </Button>
              </div>
            </div>
          )}

          {/* ── Step 1: Project Type ── */}
          {step === 1 && (
            <div className="space-y-5">
              <p className="text-xs text-muted-foreground">Select the type that best describes this project to prepare suggested agents, BOQ trades and tools. Suggestions do not activate agents or connections.</p>
              <div className="grid grid-cols-2 gap-3">
                {PROJECT_TYPES.map(pt => (
                  <button
                    key={pt.id}
                    onClick={() => setProjectType(pt.id)}
                    className={`text-left p-4 rounded-xl border transition-all duration-200 ${
                      projectType === pt.id
                        ? "bg-primary/10 border-primary/40 shadow-[0_0_16px_rgba(0,255,200,0.08)]"
                        : "bg-background/40 border-border hover:border-primary/20"
                    }`}
                  >
                    <div className="text-2xl mb-2">{pt.icon}</div>
                    <p className={`text-sm font-bold mb-1 ${projectType === pt.id ? "text-primary" : "text-foreground"}`}>{pt.label}</p>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">{pt.desc}</p>
                    {projectType === pt.id && (
                      <div className="mt-2 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
                        <span className="text-[10px] text-primary font-mono">Selected</span>
                      </div>
                    )}
                  </button>
                ))}
              </div>

              {projectType === "nuclear" && (
                <div className="flex items-start gap-3 p-3 rounded-lg bg-orange-500/5 border border-orange-500/20">
                  <AlertTriangle className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-orange-400 leading-relaxed">MARSSIM radiation survey module will be automatically activated. Ensure all users have appropriate radiation safety training and clearances.</p>
                </div>
              )}

              {error && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs">
                  <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
                </div>
              )}

              <div className="flex flex-col items-end gap-2">
                <div className="flex gap-3 justify-between w-full">
                  <Button variant="outline" onClick={() => setStep(0)} className="text-foreground border-border">
                    <ChevronLeft className="w-4 h-4 mr-1" /> Back
                  </Button>
                  <Button
                    disabled={!projectType || analysing}
                    onClick={runAnalysis}
                    className="bg-primary text-primary-foreground font-bold px-6"
                  >
                    {analysing ? (
                      <>
                        <div className="w-4 h-4 mr-2 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin" />
                        Agents Analysing…
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4 mr-2" /> Run AI Configuration
                      </>
                    )}
                  </Button>
                </div>
                {analysing && aiLoadingMessage && (
                  <p className="text-[11px] text-amber-400">
                    {aiLoadingMessage}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* ── Step 2: AI Analysis ── */}
          {step === 2 && analysis && (
            <div className="space-y-5 pr-1">

                {/* Knowledge insights */}
                {analysis.hasKnowledgeContext && analysis.knowledgeInsights && analysis.knowledgeInsights.length > 0 && (
                  <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
                    <div className="flex items-center gap-2 mb-3">
                      <Brain className="w-4 h-4 text-primary" />
                      <p className="text-xs font-bold text-primary">Document Intelligence Applied</p>
                      <span className="text-[9px] font-mono bg-primary/20 text-primary px-1.5 py-0.5 rounded border border-primary/30">AI-ENHANCED</span>
                    </div>
                    <div className="space-y-1.5">
                      {analysis.knowledgeInsights.map((insight, i) => (
                        <div key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                          <Lightbulb className="w-3 h-3 text-primary shrink-0 mt-0.5" />
                          {insight}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Project identity */}
                <div className="bg-card border border-border rounded-xl p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">Project Code</p>
                      <p className="text-lg font-mono font-bold text-primary">{analysis.projectCode}</p>
                      <p className="text-base font-bold text-foreground mt-1">{name}</p>
                      {address && <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1"><MapPin className="w-3 h-3" />{address}</p>}
                    </div>
                    <div className="text-right space-y-2 shrink-0">
                      <Badge className={`text-xs border ${RISK_STYLE[analysis.riskLevel]}`}>{analysis.riskLevel} RISK</Badge>
                      <div>
                        <p className="text-[10px] text-muted-foreground">Project Type</p>
                        <p className="text-xs font-bold text-foreground">{analysis.typeLabel}</p>
                      </div>
                    </div>
                  </div>

                  {/* Consensus bar */}
                  <div className="mt-4 p-3 bg-background/50 rounded-lg border border-border flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded bg-primary/10 flex items-center justify-center">
                        <Zap className="w-3 h-3 text-primary" />
                      </div>
                      <div>
                        <p className="text-[10px] font-mono text-muted-foreground">4-Agent Setup Consensus</p>
                        <p className="text-xs text-foreground">{analysis.agentConsensus.note}</p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-lg font-mono font-bold text-primary">{analysis.agentConsensus.setupConfidence}%</p>
                      <p className="text-[9px] font-mono text-muted-foreground">{analysis.agentConsensus.agreementLevel}</p>
                    </div>
                  </div>
                </div>

                {/* Agent configuration */}
                <div className="space-y-2">
                  <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Agent Configuration</p>
                  {analysis.agents.map(agent => (
                    <div key={agent.agentName} className={`rounded-xl border p-3 ${AGENT_COLORS[agent.color] ?? "bg-card border-border text-foreground"}`}>
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="flex items-center gap-2">
                          {AGENT_ICONS[agent.agentName]}
                          <span className="text-xs font-bold">{agent.agentName}</span>
                          <span className="text-[10px] opacity-60 font-mono">{agent.model}</span>
                        </div>
                        <Badge className={`text-[9px] border ${PRIORITY_BADGE[agent.priority] ?? PRIORITY_BADGE["STANDARD"]}`}>
                          {agent.priority}
                        </Badge>
                      </div>
                      <p className="text-[11px] font-medium opacity-90 mb-1">{agent.role}</p>
                      <p className="text-[10px] opacity-70 leading-relaxed">{agent.reasoning}</p>
                    </div>
                  ))}
                </div>

                {/* BOQ Trades */}
                <div className="bg-card border border-border rounded-xl p-4">
                  <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3">Recommended BOQ Trades ({analysis.boqTrades.length})</p>
                  <div className="flex flex-wrap gap-2">
                    {analysis.boqTrades.map(trade => (
                      <div key={trade} className="flex items-center gap-1.5 bg-background/60 border border-border rounded-full px-2.5 py-1">
                        <div className="w-1.5 h-1.5 rounded-full bg-primary" />
                        <span className="text-[11px] text-foreground">{trade}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Photo structure */}
                <div className="bg-card border border-border rounded-xl p-4">
                  <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3">Photo Organization Structure</p>
                  <div className="space-y-2">
                    {analysis.photoStructure.map((ps, i) => (
                      <div key={i} className="flex items-start gap-3">
                        <div className="w-5 h-5 rounded bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                          <Building2 className="w-3 h-3 text-primary" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-foreground">{ps.building}</p>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {ps.wings.map(w => (
                              <span key={w} className="text-[10px] bg-background/60 border border-border rounded px-2 py-0.5 text-muted-foreground">{w}</span>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* MARSSIM alert */}
                {analysis.requiresMARSSIM && (
                  <div className="flex items-start gap-3 p-4 rounded-xl bg-orange-500/5 border border-orange-500/30">
                    <AlertTriangle className="w-5 h-5 text-orange-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold text-orange-400 mb-1">MARSSIM Module Auto-Enabled</p>
                      <p className="text-xs text-muted-foreground leading-relaxed">Radiation survey management (EPA/NRC/DOE/DoD frameworks), DCGL tracking, Wilcoxon Rank Sum statistical testing, and regulatory compliance reporting will be activated for this project.</p>
                    </div>
                  </div>
                )}

                {/* Onboarding checklist */}
                <div className="bg-card border border-border rounded-xl p-4">
                  <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3">Onboarding Checklist</p>
                  <div className="space-y-2">
                    {analysis.onboardingChecklist.map((item, i) => (
                      <div key={i} className="flex items-center gap-3">
                        <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${item.required ? "border-primary/40 bg-primary/10" : "border-border"}`}>
                          {item.required && <div className="w-1.5 h-1.5 rounded-full bg-primary" />}
                        </div>
                        <span className="text-xs text-muted-foreground">{item.step}</span>
                        {item.required && <Badge className="text-[9px] bg-primary/10 text-primary border-primary/20 ml-auto shrink-0">Required</Badge>}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex gap-3 justify-between pt-1">
                  <Button variant="outline" onClick={() => setStep(1)} className="text-foreground border-border">
                    <ChevronLeft className="w-4 h-4 mr-1" /> Back
                  </Button>
                  <Button onClick={() => setStep(3)} className="bg-primary text-primary-foreground font-bold px-6">
                    Confirm Configuration <ChevronRight className="w-4 h-4 ml-1" />
                  </Button>
                </div>
            </div>
          )}

          {/* ── Step 3: Confirm ── */}
          {step === 3 && analysis && (
            <div className="space-y-5">
              <div className="bg-card border border-border rounded-xl p-5 space-y-4">
                <div className="flex items-center gap-3 pb-3 border-b border-border/50">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                    <HardHat className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <p className="text-base font-bold text-foreground">{name}</p>
                    <p className="text-xs font-mono text-primary">{analysis.projectCode} · {analysis.typeLabel}</p>
                  </div>
                  <Badge className={`ml-auto text-xs border ${RISK_STYLE[analysis.riskLevel]}`}>{analysis.riskLevel}</Badge>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  {[
                    { label: "Client", value: clientName || "—" },
                    { label: "Address", value: address || "—" },
                    { label: "BOQ Trades", value: `${analysis.boqTrades.length} categories` },
                    { label: "Photo Structures", value: `${analysis.photoStructure.length} building(s)` },
                    { label: "Suggested Agents", value: `${analysis.agents.length} (not activated)` },
                    { label: "MARSSIM", value: analysis.requiresMARSSIM ? "Enabled ⚠" : "Not required" },
                  ].map(({ label, value }) => (
                    <div key={label}>
                      <p className="text-muted-foreground font-mono uppercase tracking-wider text-[9px] mb-0.5">{label}</p>
                      <p className="text-foreground font-medium">{value}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-background/50 border border-border/50 rounded-lg p-3 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <p className="text-xs text-muted-foreground leading-relaxed">
                  By creating this project you confirm you have authority to survey this site and upload construction photography. All AI measurements are advisory — verify quantities before submitting progress claims.
                </p>
              </div>

              {error && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs">
                  <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
                </div>
              )}

              <div className="flex gap-3 justify-between">
                <Button variant="outline" onClick={() => setStep(2)} className="text-foreground border-border">
                  <ChevronLeft className="w-4 h-4 mr-1" /> Back
                </Button>
                <Button
                  onClick={createProject}
                  disabled={submitting}
                  className="bg-primary text-primary-foreground font-bold px-8 shadow-lg shadow-primary/20"
                >
                  {submitting ? (
                    <>
                      <div className="w-4 h-4 mr-2 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin" />
                      Creating…
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4 mr-2" /> Create Project
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
