import { useState, useMemo, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useRoute, useLocation } from "wouter";
import AIInsightPanel from "@/components/AIInsightPanel";
import { RegContextPanel } from "@/components/RegContextPanel";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle, Plus, X, TrendingUp, TrendingDown, Minus,
  ShieldAlert, CheckCircle2, Clock, ChevronDown, ChevronUp,
  BarChart3, Edit2, Trash2, Filter, ArrowUpDown, Loader2,
  Download, BookOpen, DollarSign, Calendar, ChevronRight,
  CheckSquare, Square, Info, ArrowRight, FileWarning, GitBranch, ExternalLink,
  ShieldX, Zap, Server, HeartPulse,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { getApiBase, apiHeaders } from "@/lib/api";
// Cross-app bridge readers (kojie_bridge_*) — schema + physical/regulatory
// invariant validation centralized in src/lib/bridgeReaders.ts.
import {
  readComplianceBridge, readArcFlashBridge, readMtbfBridge, readIso14971Bridge,
  type ComplianceBridge, type ArcFlashBridge, type MtbfBridge, type Iso14971Bridge,
} from "@/lib/bridgeReaders";
import { isHighCatArcFlash, isCriticalMtbf, isElevatedIso14971Risk } from "@/lib/bridgeFilters";

type ProbabilityLevel = 1 | 2 | 3 | 4 | 5;
type ImpactLevel = 1 | 2 | 3 | 4 | 5;

interface RiskAction { text: string; done: boolean; owner: string; dueDate: string; }

interface Risk {
  id: string;
  title: string;
  category: "schedule" | "cost" | "safety" | "regulatory" | "technical" | "environmental" | "resource";
  description: string;
  probability: ProbabilityLevel;
  impact: ImpactLevel;
  residualProbability?: number | null;
  residualImpact?: number | null;
  costImpact?: number | null;
  scheduleImpact?: number | null;
  actions?: RiskAction[];
  owner: string;
  reviewDate: string;
  status: "open" | "mitigating" | "closed" | "accepted";
  trend: "improving" | "stable" | "worsening";
  mitigation: string;
  createdAt: string;
  updatedAt?: string;
}

const API_BASE = getApiBase();

const PROB_LABELS: Record<number, string> = { 5: "Almost Certain", 4: "Likely", 3: "Possible", 2: "Unlikely", 1: "Rare" };
const IMPACT_LABELS: Record<number, string> = { 1: "Negligible", 2: "Minor", 3: "Moderate", 4: "Major", 5: "Catastrophic" };
const CAT_LABELS: Record<Risk["category"], string> = {
  schedule: "Schedule", cost: "Cost", safety: "Safety",
  regulatory: "Regulatory", technical: "Technical", environmental: "Environmental", resource: "Resource",
};
const CAT_COLORS: Record<Risk["category"], string> = {
  schedule: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  cost: "bg-violet-500/10 text-violet-400 border-violet-500/20",
  safety: "bg-red-500/10 text-red-400 border-red-500/20",
  regulatory: "bg-orange-500/10 text-orange-400 border-orange-500/20",
  technical: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  environmental: "bg-green-500/10 text-green-400 border-green-500/20",
  resource: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
};
const STATUS_META: Record<Risk["status"], { label: string; icon: typeof CheckCircle2; cls: string }> = {
  open:       { label: "Open",       icon: AlertTriangle, cls: "bg-red-500/10 text-red-400 border-red-500/20" },
  mitigating: { label: "Mitigating", icon: Clock,         cls: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20" },
  accepted:   { label: "Accepted",   icon: ShieldAlert,   cls: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  closed:     { label: "Closed",     icon: CheckCircle2,  cls: "bg-green-500/10 text-green-400 border-green-500/20" },
};
const STATUS_CYCLE: Risk["status"][] = ["open", "mitigating", "accepted", "closed"];

function score(r: { probability: number; impact: number }) { return r.probability * r.impact; }
function residualScore(r: Risk) {
  if (r.residualProbability && r.residualImpact) return r.residualProbability * r.residualImpact;
  return null;
}
function ragClass(s: number) {
  if (s >= 15) return { bg: "bg-red-500", text: "text-red-400", label: "HIGH", border: "border-red-500/40", barColor: "#ef4444" };
  if (s >= 5)  return { bg: "bg-yellow-500", text: "text-yellow-400", label: "MED", border: "border-yellow-500/40", barColor: "#eab308" };
  return { bg: "bg-green-500", text: "text-green-400", label: "LOW", border: "border-green-500/40", barColor: "#22c55e" };
}
function cellColor(p: number, i: number) {
  const s = p * i;
  if (s >= 15) return "bg-red-500/25 border-red-500/30 hover:bg-red-500/40";
  if (s >= 5)  return "bg-yellow-500/20 border-yellow-500/30 hover:bg-yellow-500/35";
  return "bg-green-500/15 border-green-500/30 hover:bg-green-500/30";
}
function isOverdue(reviewDate: string) {
  if (!reviewDate) return false;
  return new Date(reviewDate) < new Date();
}
function fmtDate(d: string) {
  if (!d) return "";
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" });
}
function fmtMoney(v?: number | null) {
  if (!v && v !== 0) return null;
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(0)}K`;
  return `$${v.toLocaleString()}`;
}

const EMPTY_FORM: Omit<Risk, "id" | "createdAt" | "updatedAt"> = {
  title: "", category: "schedule", description: "",
  probability: 3, impact: 3,
  residualProbability: null, residualImpact: null,
  costImpact: null, scheduleImpact: null, actions: [],
  owner: "", reviewDate: "", status: "open", trend: "stable", mitigation: "",
};

const NRC_LIBRARY: Array<Omit<Risk, "id" | "createdAt" | "updatedAt">> = [
  { title: "Site Characterization Underestimation — C-14 Distribution", category: "regulatory", description: "C-14 concentrations in concrete may exceed DCGL values in areas not included in the initial characterization scope.", probability: 3, impact: 4, residualProbability: 2, residualImpact: 3, costImpact: 450000, scheduleImpact: 90, owner: "RPS", reviewDate: "", status: "open", trend: "stable", mitigation: "Increase smear sampling density in suspect concrete; commission LSC lab priority analysis.", actions: [] },
  { title: "NRC Review Period Extension Beyond 9 Months", category: "regulatory", description: "NRC License Termination review may extend beyond planned timeline due to incomplete FSSR or information requests.", probability: 3, impact: 5, residualProbability: 2, residualImpact: 4, costImpact: 1200000, scheduleImpact: 180, owner: "PM", reviewDate: "", status: "open", trend: "stable", mitigation: "Submit FSSR 60 days early; engage NRC project manager quarterly for pre-submission review.", actions: [] },
  { title: "Worker Radiation Dose Exceedance During Decon", category: "safety", description: "Decon crew exposure may approach 100 mrem/month limit during hot-cell demolition activities.", probability: 2, impact: 5, residualProbability: 1, residualImpact: 3, costImpact: 75000, scheduleImpact: 21, owner: "RSO", reviewDate: "", status: "open", trend: "stable", mitigation: "Implement continuous air monitoring; ALARA pre-job briefings; rotate crew every 30 min in Class 1 areas.", actions: [] },
  { title: "DCGL Exceedance in Class 2 Survey Units — FSS Failure", category: "technical", description: "Final Status Survey Wilcoxon Rank Sum test failure in Class 2 units requiring re-characterization and additional remediation.", probability: 3, impact: 4, residualProbability: 2, residualImpact: 3, costImpact: 600000, scheduleImpact: 120, owner: "FSS Lead", reviewDate: "", status: "open", trend: "stable", mitigation: "Statistical pre-survey sampling; conservative DCGL margins; hot-spot investigation before FSS commencement.", actions: [] },
  { title: "Groundwater Contamination — Tritium Plume Migration", category: "environmental", description: "H-3 tritium plume in soil exceeds DCGL-W; monitoring wells show migration toward site boundary.", probability: 2, impact: 5, residualProbability: 1, residualImpact: 4, costImpact: 2000000, scheduleImpact: 270, owner: "EH&S", reviewDate: "", status: "open", trend: "worsening", mitigation: "Install permeable reactive barriers; quarterly groundwater monitoring; IEMP update to NRC.", actions: [] },
  { title: "Waste Classification Upgrade — LLW to GTCC", category: "cost", description: "Activated metal components may be reclassified from Class A/B LLW to Greater-Than-Class-C, dramatically increasing disposal costs.", probability: 2, impact: 5, residualProbability: 1, residualImpact: 4, costImpact: 3500000, scheduleImpact: 180, owner: "PM", reviewDate: "", status: "open", trend: "stable", mitigation: "Neutron activation analysis on all structural steel; early engagement with DOE for GTCC pathways.", actions: [] },
  { title: "Key Radiological Personnel Unavailability", category: "resource", description: "Loss of Radiation Protection Supervisor mid-project due to attrition or health reasons.", probability: 2, impact: 4, residualProbability: 1, residualImpact: 3, costImpact: 90000, scheduleImpact: 45, owner: "HR", reviewDate: "", status: "open", trend: "stable", mitigation: "Pre-qualify backup RPS from subcontractor pool; cross-train two crew members to RSO level.", actions: [] },
  { title: "Asbestos Co-located with Radioactive Contamination", category: "safety", description: "ACM discovered in pipe lagging co-located with H-3 contamination — requires dual-hazard work controls.", probability: 3, impact: 3, residualProbability: 2, residualImpact: 2, costImpact: 200000, scheduleImpact: 30, owner: "Safety Manager", reviewDate: "", status: "open", trend: "stable", mitigation: "JHA for dual-hazard operations; Tyvek plus supplied-air respirator; separate ACM disposal manifests.", actions: [] },
  { title: "LLW Disposal Site Unavailability", category: "schedule", description: "EnergySolutions or Andrews/Texas Compact site capacity reduction or political closure delays waste shipments.", probability: 2, impact: 4, residualProbability: 1, residualImpact: 3, costImpact: 500000, scheduleImpact: 90, owner: "PM", reviewDate: "", status: "open", trend: "stable", mitigation: "Pre-book disposal capacity; dual-compact agreements; on-site interim storage contingency.", actions: [] },
  { title: "PSDAR Public Comment Period — Community Opposition", category: "regulatory", description: "Local community groups file objections to PSDAR / restrict-release option prolonging NRC 30-day FOIA period.", probability: 2, impact: 3, residualProbability: 1, residualImpact: 2, costImpact: 120000, scheduleImpact: 60, owner: "Community Liaison", reviewDate: "", status: "open", trend: "stable", mitigation: "Public meeting 90 days before PSDAR filing; FAQ materials; local stakeholder advisory committee.", actions: [] },
];

interface LinkedIssue { id: number; issueRef: string; title: string; status: string; severity: string; }

export default function RiskRegister() {
  const [, params] = useRoute("/projects/:id/risk");
  const projectId = params?.id ?? "1";
  const { toast } = useToast();
  const qc = useQueryClient();
  const [, navigate] = useLocation();

  const { data: risks = [], isLoading } = useQuery<Risk[]>({
    queryKey: ["risks", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/risks`, { headers: apiHeaders() }).then(r => r.json()),
    enabled: !!projectId,
  });

  // Fetch linked issues so each risk card shows escalation status
  const { data: allIssues = [] } = useQuery<LinkedIssue[]>({
    queryKey: ["issues", projectId],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/api/projects/${projectId}/issues`, { headers: apiHeaders() });
      if (!r.ok) return [];
      return r.json();
    },
    enabled: !!projectId,
  });
  const issuesByRisk = useMemo(() => {
    const map: Record<string, LinkedIssue[]> = {};
    allIssues.forEach(i => { if (i.status !== "closed" && typeof i === "object" && (i as any).linkedRiskId) { const k = (i as any).linkedRiskId; map[k] = [...(map[k] ?? []), i]; } });
    return map;
  }, [allIssues]);

  // Raise a Change Order from a risk
  const raiseChangeMut = useMutation({
    mutationFn: async (r: Risk) => {
      const today = new Date().toISOString().split("T")[0];
      const changeCount = await fetch(`${API_BASE}/api/projects/${projectId}/change-log`, { headers: apiHeaders() })
        .then(res => res.json()).then((d: any[]) => d.length).catch(() => 0);
      const changeRef = `CCN-${String(changeCount + 1).padStart(3, "0")}`;
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/change-log`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...apiHeaders() },
        body: JSON.stringify({
          changeRef,
          title: `Risk Materialisation — ${r.title}`,
          description: `Change request raised from Risk Register. Risk score: ${r.probability * r.impact} (P${r.probability}×I${r.impact}).\n\nOriginal risk description: ${r.description}\n\nMitigation plan: ${r.mitigation}`,
          requestedBy: r.owner || "Risk Controller",
          status: "pending",
          costImpact: r.costImpact ?? null,
          scheduleImpactDays: r.scheduleImpact ?? null,
          dateSubmitted: today,
          notes: `Linked Risk ID: ${r.id} · Category: ${r.category} · Trend: ${r.trend}`,
        }),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: (_, r) => {
      toast({ title: "Change request raised", description: `CCN logged for "${r.title}" — view in Project Controls.` });
    },
    onError: () => toast({ title: "Error", description: "Could not raise change request.", variant: "destructive" }),
  });

  const createRisk = useMutation({
    mutationFn: (body: object) =>
      fetch(`${API_BASE}/api/projects/${projectId}/risks`, {
        method: "POST", headers: { "Content-Type": "application/json", ...apiHeaders() }, body: JSON.stringify(body),
      }).then(r => r.json()),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["risks", projectId] }); toast({ title: "Risk added to register" }); setShowModal(false); },
  });

  const updateRisk = useMutation({
    mutationFn: ({ id, body }: { id: string; body: object }) =>
      fetch(`${API_BASE}/api/projects/${projectId}/risks/${id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json", ...apiHeaders() }, body: JSON.stringify(body),
      }).then(r => r.json()),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["risks", projectId] }); toast({ title: "Risk updated" }); setShowModal(false); },
  });

  const deleteRisk = useMutation({
    mutationFn: (id: string) =>
      fetch(`${API_BASE}/api/projects/${projectId}/risks/${id}`, { method: "DELETE", headers: apiHeaders() }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["risks", projectId] }); setShowDeleteId(null); toast({ title: "Risk removed" }); },
  });

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<Risk, "id" | "createdAt" | "updatedAt">>(EMPTY_FORM);
  const { t } = useTranslation();

  // ── LOPA bridge from AutoSpec (B10) ─────────────────────────────────────
  interface LopaBridge {
    scenarioName: string; severityKey: string; severityLabel: string;
    ieFreq: number; tmef: number; intermedFreq: number;
    requiredSifPfd: number; rrfRequired: number; sil: string;
    feasible: boolean; alreadyMet: boolean;
    iplCount: number; ipls: { name: string; pfd: number; validated: boolean }[];
    unvalidatedIPLs: number; _ts: number;
  }
  const readLopaBridge = (): LopaBridge | null => {
    try {
      const raw = localStorage.getItem("autospec_bridge_lopa");
      if (!raw) return null;
      const d = JSON.parse(raw) as LopaBridge;
      if (!d._ts || Date.now() - d._ts > 24 * 60 * 60 * 1000) {
        localStorage.removeItem("autospec_bridge_lopa");
        return null;
      }
      // Schema guard — corrupt/legacy payloads must not crash render
      const nums: (keyof LopaBridge)[] = ["ieFreq", "tmef", "intermedFreq", "requiredSifPfd", "rrfRequired", "iplCount", "unvalidatedIPLs"];
      for (const k of nums) {
        if (typeof d[k] !== "number" || !Number.isFinite(d[k] as number)) return null;
      }
      if (typeof d.scenarioName !== "string" || typeof d.severityKey !== "string" || typeof d.sil !== "string") return null;
      if (!Array.isArray(d.ipls)) return null;
      return d;
    } catch { return null; }
  };
  const [lopaBridge, setLopaBridge] = useState<LopaBridge | null>(() => readLopaBridge());

  // Map LOPA severity → P×I (impact) and SIL → probability proxy
  const importLopaScenario = () => {
    if (!lopaBridge) return;
    const impactMap: Record<string, ImpactLevel> = {
      catastrophic: 5, serious: 4, moderate: 3, minor: 2, negligible: 1,
    };
    // Higher SIL requirement = higher residual probability if SIF not yet built
    const probMap: Record<string, ProbabilityLevel> = {
      "≥ SIL 4": 5, "SIL 4": 5, "SIL 3": 4, "SIL 2": 3, "SIL 1": 2, "< SIL 1": 1,
    };
    const impact = impactMap[lopaBridge.severityKey] ?? 3;
    const probability = probMap[lopaBridge.sil] ?? 3;
    const iplList = lopaBridge.ipls.map(i =>
      `${i.validated ? "✓" : "○"} ${i.name} (PFD ${i.pfd.toExponential(1)})`
    ).join("\n  • ");
    setForm({
      ...EMPTY_FORM,
      title: `LOPA — ${lopaBridge.scenarioName}`,
      category: "safety",
      probability,
      impact,
      description:
        `LOPA scenario imported from AutoSpec.\n\n` +
        `Consequence: ${lopaBridge.severityLabel}\n` +
        `Initiating event freq: ${lopaBridge.ieFreq.toExponential(2)} /yr\n` +
        `Mitigated freq (current IPLs): ${lopaBridge.intermedFreq.toExponential(2)} /yr\n` +
        `Tolerable freq (TMEF): ${lopaBridge.tmef.toExponential(2)} /yr\n\n` +
        `Required SIF integrity: ${lopaBridge.sil} (PFD ≤ ${lopaBridge.requiredSifPfd.toExponential(2)}, RRF ${lopaBridge.rrfRequired.toFixed(0)})\n\n` +
        `Independent Protection Layers (${lopaBridge.iplCount}):\n  • ${iplList}` +
        (lopaBridge.unvalidatedIPLs > 0 ? `\n\n⚠ ${lopaBridge.unvalidatedIPLs} IPL(s) not yet validated.` : ""),
      mitigation: lopaBridge.alreadyMet
        ? `Existing IPLs already meet TMEF — verify validation evidence and document SIF as not required.`
        : `Design / procure SIF to ${lopaBridge.sil} (PFD ≤ ${lopaBridge.requiredSifPfd.toExponential(2)}). ISA-61511 §11 SRS required. ` +
          (lopaBridge.unvalidatedIPLs > 0 ? `Validate ${lopaBridge.unvalidatedIPLs} unverified IPL(s) before SIL claim.` : ""),
      owner: "Process Safety Lead",
    });
    setEditingId(null);
    setShowModal(true);
  };
  const dismissLopaBridge = () => {
    try { localStorage.removeItem("autospec_bridge_lopa"); } catch {}
    setLopaBridge(null);
  };

  // ── B9 cyber-findings bridge from Cybersecurity (internal) ──────────────────
  interface CyberBridge {
    critical: number; high: number; totalOpen: number;
    topFinding: {
      title: string; severity: string; affectedSystem: string;
      recommendation: string; framework: string; controlRef: string;
    } | null;
    _ts: number;
  }
  const readCyberBridge = (): CyberBridge | null => {
    if (!projectId) return null;
    try {
      const raw = localStorage.getItem(`gqs-cyber-summary-${projectId}`);
      if (!raw) return null;
      const d = JSON.parse(raw) as CyberBridge;
      if (!d._ts || Date.now() - d._ts > 24 * 60 * 60 * 1000) {
        localStorage.removeItem(`gqs-cyber-summary-${projectId}`);
        return null;
      }
      if (typeof d.critical !== "number" || typeof d.high !== "number" || typeof d.totalOpen !== "number") return null;
      // Don't show banner if no critical/high findings
      if (d.critical === 0 && d.high === 0) return null;
      return d;
    } catch { return null; }
  };
  const [cyberBridge, setCyberBridge] = useState<CyberBridge | null>(() => readCyberBridge());

  // Re-read cyber bridge whenever projectId changes (in-place navigation between projects
  // would otherwise leave stale prior-project state visible)
  useEffect(() => {
    setCyberBridge(readCyberBridge());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const importCyberFinding = () => {
    if (!cyberBridge?.topFinding) return;
    const top = cyberBridge.topFinding;
    const SEV_TO_PI: Record<string, { p: ProbabilityLevel; i: ImpactLevel }> = {
      critical: { p: 4, i: 5 }, high: { p: 4, i: 4 },
      medium: { p: 3, i: 3 },   low: { p: 2, i: 2 },
      info:   { p: 1, i: 1 },
    };
    const { p, i } = SEV_TO_PI[top.severity] ?? { p: 3, i: 3 };
    setForm({
      ...EMPTY_FORM,
      title: `Cyber — ${top.title}`,
      category: "technical",
      probability: p,
      impact: i,
      description:
        `Cybersecurity finding bridged from project's Cybersecurity tab.\n\n` +
        `Severity: ${top.severity}\n` +
        (top.affectedSystem ? `Affected system: ${top.affectedSystem}\n` : "") +
        (top.framework ? `Framework: ${top.framework}${top.controlRef ? " · " + top.controlRef : ""}\n` : "") +
        `\nOpen findings in project: ${cyberBridge.totalOpen} (${cyberBridge.critical} critical, ${cyberBridge.high} high).`,
      mitigation: top.recommendation || "Apply remediation per Cybersecurity finding recommendation; verify with control owner.",
      owner: "Cyber Lead",
    });
    setEditingId(null);
    setShowModal(true);
  };
  const dismissCyberBridge = () => {
    if (!projectId) return;
    try { localStorage.removeItem(`gqs-cyber-summary-${projectId}`); } catch {}
    setCyberBridge(null);
  };

  // ── B8 compliance-failures bridge from Kojie ComplianceChecker (cross-app) ──
  // Schema/invariant validation in src/lib/bridgeReaders.ts. Local filter:
  // suppress when there are no failed checks (no risk to register).
  const readComplianceForRisk = (): ComplianceBridge | null => {
    const d = readComplianceBridge();
    if (!d) return null;
    if (d.failCount === 0 || d.failedChecks.length === 0) return null;
    return d;
  };
  const [complianceBridge, setComplianceBridge] = useState<ComplianceBridge | null>(() => readComplianceForRisk());

  const importComplianceFailure = () => {
    if (!complianceBridge?.failedChecks?.[0]) return;
    const top = complianceBridge.failedChecks[0];
    setForm({
      ...EMPTY_FORM,
      title: `Compliance — ${top.label}`,
      category: "regulatory",
      probability: 4,
      impact: 4,
      description:
        `Compliance failure bridged from Kojie Compliance Checker.\n\n` +
        `${t("bridges.compliance.standardLabel")}: ${top.standard}\n` +
        `${t("bridges.compliance.citationLabel")}: ${top.citation}\n` +
        `\nFailed checks in last run: ${complianceBridge.failCount} of ${complianceBridge.totalChecks}.`,
      mitigation: `Re-run check after remediation; verify against ${top.citation}. Document corrective action and retain evidence for audit trail.`,
      owner: "Compliance Lead",
    });
    setEditingId(null);
    setShowModal(true);
  };
  const dismissComplianceBridge = () => {
    try { localStorage.removeItem("kojie_bridge_compliance"); } catch {}
    setComplianceBridge(null);
  };

  // ── B13 Arc Flash bridge from Kojie ArcFlashCalculator (cross-app, Cat 3+) ──
  // Schema/invariant validation in src/lib/bridgeReaders.ts. Risk register
  // only fires at Cat 3+ ("3", "4", "DNG"/"Dangerous") OR ≥ 8 cal/cm² —
  // 2nd-degree burn risk per IEEE 1584-2018. Cat 0/1/2 stays in supply-chain
  // procurement only, avoiding double-banner noise.
  const readArcFlashForRisk = (): ArcFlashBridge | null => {
    const d = readArcFlashBridge();
    if (!d) return null;
    // Filter predicate is owned by `lib/bridgeFilters.ts` and unit-tested
    // there — keeps the boundary (Cat 3+ OR ≥ 8 cal/cm²) in one place.
    if (!isHighCatArcFlash(d)) return null;
    return d;
  };
  const [arcFlashBridge, setArcFlashBridge] = useState<ArcFlashBridge | null>(() => readArcFlashForRisk());
  const importArcFlashRisk = () => {
    if (!arcFlashBridge) return;
    const isFatal = ["4", "DNG", "Dangerous"].includes(arcFlashBridge.ppeCat) || arcFlashBridge.incidentEnergy_cal >= 40;
    setForm({
      ...EMPTY_FORM,
      title: `Arc Flash exposure — PPE Cat ${arcFlashBridge.ppeCat} (${arcFlashBridge.incidentEnergy_cal.toFixed(1)} cal/cm²)`,
      category: "safety",
      probability: isFatal ? 4 : 3,
      impact: isFatal ? 5 : 4,
      description:
        `Arc flash hazard bridged from Kojie Arc Flash Calculator (NFPA 70E / IEEE 1584-2018).\n\n` +
        `Configuration: ${arcFlashBridge.cfgKey} electrode at ${arcFlashBridge.voltage_kV} kV.\n` +
        `Incident energy: ${arcFlashBridge.incidentEnergy_cal.toFixed(2)} cal/cm² (PPE Cat ${arcFlashBridge.ppeCat} — ${arcFlashBridge.ppeLabel}).\n` +
        `Arc flash boundary: ${arcFlashBridge.afbM.toFixed(2)} m.\n\n` +
        (isFatal
          ? `At Cat 4 / "Dangerous" levels, an arc event is potentially fatal even with rated PPE — engineering controls (de-energize, work clearance, remote racking) take precedence over PPE alone.`
          : `At Cat 3, second- and third-degree burns are likely without correctly rated PPE; mis-categorized PPE is a known root cause of arc-flash injuries.`),
      mitigation: isFatal
        ? `1) De-energize and lock-out before any work within boundary. 2) If energized work is unavoidable, use Energized Electrical Work Permit + 2nd person safety observer + remote racking. 3) Re-run Arc Flash study after any one-line change.`
        : `1) Issue and verify Cat ${arcFlashBridge.ppeCat} arc-rated PPE per NFPA 70E Table 130.7(C)(15)(c). 2) Post arc-flash boundary signage. 3) Energized Electrical Work Permit for any work inside ${arcFlashBridge.afbM.toFixed(2)} m boundary.`,
      owner: "Electrical Safety Lead",
    });
    setEditingId(null);
    setShowModal(true);
  };
  const dismissArcFlashBridge = () => {
    try { localStorage.removeItem("kojie_bridge_arc_flash"); } catch {}
    setArcFlashBridge(null);
  };

  // ── B14 MTBF availability bridge from Kojie MTBFCalculator (cross-app) ─────
  // Schema/invariant validation in src/lib/bridgeReaders.ts. Local filter:
  // surfaces only when availability < 99% (D&D-supporting infrastructure
  // benchmark — two-nines is the floor for systems on the critical path).
  const readMtbfForRisk = (): MtbfBridge | null => {
    const d = readMtbfBridge();
    if (!d) return null;
    // "Two-nines" floor for D&D-supporting infrastructure on the critical
    // path (predicate centralised in `lib/bridgeFilters.ts`).
    if (!isCriticalMtbf(d)) return null;
    return d;
  };
  const [mtbfBridge, setMtbfBridge] = useState<MtbfBridge | null>(() => readMtbfForRisk());
  const importMtbfRisk = () => {
    if (!mtbfBridge) return;
    const isCritical = mtbfBridge.availability_pct < 95;
    setForm({
      ...EMPTY_FORM,
      title: `Infrastructure availability below SLA — ${mtbfBridge.availability_pct.toFixed(2)}%`,
      category: "technical",
      probability: isCritical ? 4 : 3,
      impact: isCritical ? 4 : 3,
      description:
        `Reliability gap bridged from Kojie MTBF Calculator.\n\n` +
        `Availability: ${mtbfBridge.availability_pct.toFixed(3)}% (below 99% two-nines floor for D&D-supporting infrastructure).\n` +
        `MTBF: ${mtbfBridge.mtbf_hr.toFixed(0)} hr  |  MTTR: ${mtbfBridge.mttr_hr.toFixed(2)} hr.\n` +
        `Failure rate: ${mtbfBridge.failureRate.toExponential(2)} failures/hr.\n\n` +
        `Sustained low availability on critical-path systems (process control, ventilation, monitoring) directly erodes schedule and may force re-baselining.`,
      mitigation: isCritical
        ? `1) Identify single-points-of-failure and add redundancy (N+1) for any system on the D&D critical path. 2) Increase preventive maintenance frequency. 3) Stage replacement spares on-site. 4) Re-evaluate failure rate quarterly.`
        : `1) Review preventive maintenance schedule against MTBF prediction. 2) Track incident logs to confirm field MTTR matches calc. 3) Consider redundancy if availability falls further.`,
      owner: "Reliability Engineer",
    });
    setEditingId(null);
    setShowModal(true);
  };
  const dismissMtbfBridge = () => {
    try { localStorage.removeItem("kojie_bridge_mtbf"); } catch {}
    setMtbfBridge(null);
  };

  // ── ISO 14971 medical-device risk bridge from Kojie (cross-app) ───────────
  // Schema/invariant validation in src/lib/bridgeReaders.ts. Local filter:
  // surface only when region != "acceptable" — both ALARP (cost/benefit
  // justification required per §7.4) and intolerable (release forbidden) are
  // Risk-Register-worthy. Predicate centralised in lib/bridgeFilters.ts.
  const readIso14971ForRisk = (): Iso14971Bridge | null => {
    const d = readIso14971Bridge();
    if (!d) return null;
    if (!isElevatedIso14971Risk(d)) return null;
    return d;
  };
  const [iso14971Bridge, setIso14971Bridge] = useState<Iso14971Bridge | null>(() => readIso14971ForRisk());
  const importIso14971Risk = () => {
    if (!iso14971Bridge) return;
    const intolerable = iso14971Bridge.region === "intolerable";
    // Map ISO 14971 5×5 → Guardian's 5×5 register directly (same scale).
    setForm({
      ...EMPTY_FORM,
      title: `Medical-device risk — ${intolerable ? "INTOLERABLE" : "ALARP"} (S${iso14971Bridge.severity}×P${iso14971Bridge.probability} = ${iso14971Bridge.score})`,
      category: "safety",
      probability: iso14971Bridge.probability as ProbabilityLevel,
      impact: iso14971Bridge.severity as ImpactLevel,
      description:
        `Medical-device risk bridged from Kojie ISO 14971 Risk Matrix.\n\n` +
        `Risk region: ${intolerable ? "Intolerable" : "ALARP (As Low As Reasonably Practicable)"}.\n` +
        `Severity (S): ${iso14971Bridge.severity} / 5  ·  Probability (P): ${iso14971Bridge.probability} / 5  ·  Score: ${iso14971Bridge.score}.\n\n` +
        (intolerable
          ? `ISO 14971 §7 prohibits release while an intolerable risk is open. Risk-control measures are REQUIRED before market clearance; re-evaluate region after mitigation.`
          : `ISO 14971 §7.4 requires reducing risk to As Low As Reasonably Practicable, with documented cost/benefit justification for each residual risk.`),
      mitigation: intolerable
        ? `1) Halt release/deployment until risk is reduced. 2) Apply risk-control hierarchy per §7.1: inherent safety by design > protective measures > information for safety. 3) Re-run ISO 14971 matrix after mitigation; document residual risk and benefit/risk analysis.`
        : `1) Apply risk-control measures and re-evaluate against the ISO 14971 matrix. 2) Document cost/benefit justification per §7.4 if residual risk remains in ALARP. 3) Capture in the Risk Management File (RMF) for technical-file inclusion.`,
      owner: "Risk Management Lead",
    });
    setEditingId(null);
    setShowModal(true);
  };
  const dismissIso14971Bridge = () => {
    try { localStorage.removeItem("kojie_bridge_iso14971"); } catch {}
    setIso14971Bridge(null);
  };

  // ── Cross-app bridge refresh hygiene ──────────────────────────────────────
  // All four kojie_bridge_* readers above are seeded once via useState's
  // initialiser, which means a write from another tab (Kojie open in tab B)
  // would not surface here until a hard reload. Re-read on `focus` (user
  // returns to this tab) and on `storage` (cross-tab write — the tab that
  // *fires* a storage event is itself the active one, but the listener
  // catches updates *received* in inactive tabs that the user later focuses).
  // Dismissing a bridge clears its localStorage key, so the read returns null
  // and the banner stays hidden until the source recomputes.
  useEffect(() => {
    const refresh = () => {
      setComplianceBridge(readComplianceForRisk());
      setArcFlashBridge(readArcFlashForRisk());
      setMtbfBridge(readMtbfForRisk());
      setIso14971Bridge(readIso14971ForRisk());
    };
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", refresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [newAction, setNewAction] = useState("");
  const [heatFilter, setHeatFilter] = useState<{ p: number; i: number } | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [catFilter, setCatFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"score" | "date" | "cost">("score");
  const [sortAsc, setSortAsc] = useState(false);
  const [showDeleteId, setShowDeleteId] = useState<string | null>(null);
  const [showLibrary, setShowLibrary] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const openAdd = () => { setForm(EMPTY_FORM); setEditingId(null); setShowModal(true); };
  const openEdit = (r: Risk) => {
    setForm({ title: r.title, category: r.category, description: r.description,
      probability: r.probability, impact: r.impact,
      residualProbability: r.residualProbability ?? null,
      residualImpact: r.residualImpact ?? null,
      costImpact: r.costImpact ?? null, scheduleImpact: r.scheduleImpact ?? null,
      actions: r.actions ?? [],
      owner: r.owner, reviewDate: r.reviewDate, status: r.status, trend: r.trend, mitigation: r.mitigation });
    setEditingId(r.id); setShowModal(true);
  };

  const save = () => {
    if (!form.title.trim()) return;
    if (editingId) updateRisk.mutate({ id: editingId, body: form });
    else createRisk.mutate(form);
  };

  const quickStatus = (r: Risk) => {
    const idx = STATUS_CYCLE.indexOf(r.status);
    const next = STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length];
    updateRisk.mutate({ id: r.id, body: { ...r, status: next } });
  };

  const toggleAction = (r: Risk, idx: number) => {
    const updated = (r.actions ?? []).map((a, i) => i === idx ? { ...a, done: !a.done } : a);
    updateRisk.mutate({ id: r.id, body: { ...r, actions: updated } });
  };

  const addFormAction = () => {
    if (!newAction.trim()) return;
    setForm(f => ({ ...f, actions: [...(f.actions ?? []), { text: newAction.trim(), done: false, owner: "", dueDate: "" }] }));
    setNewAction("");
  };
  const removeFormAction = (i: number) => setForm(f => ({ ...f, actions: (f.actions ?? []).filter((_, j) => j !== i) }));

  const loadLibraryRisk = (template: typeof NRC_LIBRARY[0]) => {
    setForm({ ...template });
    setShowLibrary(false);
    setEditingId(null);
    setShowModal(true);
  };

  const exportCsv = () => {
    const rows = [
      ["ID", "Title", "Category", "Status", "Trend", "Probability", "Impact", "Score", "Residual P", "Residual I", "Residual Score", "Cost Impact ($)", "Schedule Impact (days)", "Owner", "Review Date", "Description", "Mitigation"].join(","),
      ...risks.map(r => [
        r.id, `"${r.title.replace(/"/g, '""')}"`, r.category, r.status, r.trend,
        r.probability, r.impact, score(r),
        r.residualProbability ?? "", r.residualImpact ?? "",
        r.residualProbability && r.residualImpact ? r.residualProbability * r.residualImpact : "",
        r.costImpact ?? "", r.scheduleImpact ?? "",
        `"${r.owner}"`, r.reviewDate,
        `"${(r.description ?? "").replace(/"/g, '""')}"`,
        `"${(r.mitigation ?? "").replace(/"/g, '""')}"`,
      ].join(",")),
    ].join("\n");
    const blob = new Blob([rows], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `risk-register-project-${projectId}.csv`;
    a.click();
    toast({ title: "CSV exported" });
  };

  const filtered = useMemo(() => {
    let list = [...risks];
    if (heatFilter) list = list.filter(r => r.probability === heatFilter.p && r.impact === heatFilter.i);
    if (statusFilter !== "all") list = list.filter(r => r.status === statusFilter);
    if (catFilter !== "all") list = list.filter(r => r.category === catFilter);
    list.sort((a, b) => {
      let diff = 0;
      if (sortBy === "score") diff = score(b) - score(a);
      else if (sortBy === "date") diff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      else if (sortBy === "cost") diff = (b.costImpact ?? 0) - (a.costImpact ?? 0);
      return sortAsc ? -diff : diff;
    });
    return list;
  }, [risks, heatFilter, statusFilter, catFilter, sortBy, sortAsc]);

  const PROB_FRAC: Record<number, number> = { 1: 0.05, 2: 0.2, 3: 0.5, 4: 0.75, 5: 0.95 };

  const summary = useMemo(() => ({
    total: risks.length,
    high: risks.filter(r => score(r) >= 15).length,
    medium: risks.filter(r => score(r) >= 5 && score(r) < 15).length,
    low: risks.filter(r => score(r) < 5).length,
    open: risks.filter(r => r.status === "open").length,
    overdue: risks.filter(r => isOverdue(r.reviewDate) && r.status !== "closed").length,
    totalCostExposure: risks.filter(r => r.status !== "closed").reduce((s, r) => s + (r.costImpact ?? 0), 0),
    totalScheduleExposure: risks.filter(r => r.status !== "closed").reduce((s, r) => s + (r.scheduleImpact ?? 0), 0),
    emv: risks.filter(r => r.status !== "closed" && r.costImpact).reduce((s, r) => s + (PROB_FRAC[r.probability] ?? 0.5) * (r.costImpact ?? 0), 0),
    worsening: risks.filter(r => r.trend === "worsening" && r.status !== "closed").length,
    improving: risks.filter(r => r.trend === "improving" && r.status !== "closed").length,
    stable:    risks.filter(r => r.trend === "stable"    && r.status !== "closed").length,
  }), [risks]);

  // Persist risk EMV to localStorage so Program Dashboard and Funding Plan can read it
  useEffect(() => {
    if (risks.length === 0) return;
    try {
      localStorage.setItem(`gqs-risk-emv-${projectId}`, JSON.stringify({
        emv: summary.emv,
        totalCostExposure: summary.totalCostExposure,
        totalScheduleExposure: summary.totalScheduleExposure,
        openCount: summary.open,
        highCount: summary.high,
        updatedAt: new Date().toISOString(),
      }));
    } catch { /* localStorage unavailable */ }
  }, [summary.emv, summary.totalCostExposure, summary.totalScheduleExposure, summary.open, summary.high, projectId]);

  const risksByCell = useMemo(() => {
    const map: Record<string, Risk[]> = {};
    risks.forEach(r => {
      const k = `${r.probability}_${r.impact}`;
      if (!map[k]) map[k] = [];
      map[k].push(r);
    });
    return map;
  }, [risks]);

  const residualByCell = useMemo(() => {
    const map: Record<string, number> = {};
    risks.forEach(r => {
      if (r.residualProbability && r.residualImpact) {
        const k = `${r.residualProbability}_${r.residualImpact}`;
        map[k] = (map[k] ?? 0) + 1;
      }
    });
    return map;
  }, [risks]);

  const allCategories = useMemo(() => [...new Set(risks.map(r => r.category))], [risks]);

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) setSortAsc(a => !a);
    else { setSortBy(col); setSortAsc(false); }
  };

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-16 text-muted-foreground">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span className="text-sm font-mono">Loading risk register…</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">

      {/* ── AutoSpec LOPA bridge banner (B10) ───────────────────────── */}
      {lopaBridge && (
        <div className="rounded-2xl border border-violet-500/30 bg-violet-500/5 p-4 flex items-start gap-3 animate-in fade-in slide-in-from-top-2 duration-300">
          <GitBranch className="w-5 h-5 text-violet-400 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-1">
              <h3 className="font-bold text-sm text-foreground">
                {t("bridges.lopa.titlePrefix")}<span className="text-violet-400">{lopaBridge.scenarioName}</span>
              </h3>
              <button onClick={dismissLopaBridge} className="text-muted-foreground hover:text-foreground" aria-label={t("common.dismiss")}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed mb-2">
              {t("bridges.lopa.consequence")} <span className="font-mono">{lopaBridge.severityKey}</span> ·{" "}
              {t("bridges.lopa.requiredSif")}{" "}
              <span className={`font-mono font-bold ${
                lopaBridge.sil.includes("4") ? "text-purple-400"
                : lopaBridge.sil === "SIL 3" ? "text-primary"
                : lopaBridge.sil === "SIL 2" ? "text-blue-400"
                : lopaBridge.sil === "SIL 1" ? "text-yellow-400"
                : "text-red-400"
              }`}>{lopaBridge.sil}</span>{" "}
              ({t("bridges.lopa.pfdLabel")} <span className="font-mono">{lopaBridge.requiredSifPfd.toExponential(2)}</span>, {t("bridges.lopa.rrfLabel")}{" "}
              <span className="font-mono">{lopaBridge.rrfRequired.toFixed(0)}</span>) ·{" "}
              <span className="font-mono">{
                lopaBridge.iplCount === 1
                  ? t("bridges.lopa.iplsCreditedOne", { count: lopaBridge.iplCount })
                  : t("bridges.lopa.iplsCreditedOther", { count: lopaBridge.iplCount })
              }</span>
              {lopaBridge.unvalidatedIPLs > 0 ? (
                <> · <span className="text-yellow-400 font-bold">{t("bridges.lopa.unvalidated", { count: lopaBridge.unvalidatedIPLs })}</span></>
              ) : null}
              {lopaBridge.alreadyMet ? (
                <> · <span className="text-emerald-400 font-bold">{t("bridges.lopa.iplsMeetTmef")}</span></>
              ) : null}
            </p>
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={importLopaScenario} className="bg-violet-500/20 text-violet-300 border border-violet-500/30 hover:bg-violet-500/30 h-7 text-xs gap-1.5">
                <ArrowRight className="w-3 h-3" /> {t("bridges.lopa.addAsRisk")}
              </Button>
              <span className="text-[10px] font-mono text-muted-foreground">
                {t("bridges.lopa.bridgedFrom", { minutes: Math.round((Date.now() - lopaBridge._ts) / 60000) })}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ── Cybersecurity bridge banner (B9 — internal) ───────────────── */}
      {cyberBridge && (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/5 p-4 flex items-start gap-3 animate-in fade-in slide-in-from-top-2 duration-300">
          <ShieldX className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-1">
              <h3 className="font-bold text-sm text-foreground">{t("bridges.cyber.title")}</h3>
              <button onClick={dismissCyberBridge} className="text-muted-foreground hover:text-foreground" aria-label={t("common.dismiss")}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed mb-2">
              {t("bridges.cyber.body", { critical: cyberBridge.critical, high: cyberBridge.high })}
            </p>
            {cyberBridge.topFinding && (
              <p className="text-[11px] text-muted-foreground/80 mb-2">
                <span className="font-mono uppercase">{t("bridges.cyber.noOpenSeverityNotice")}:</span>{" "}
                <span className="font-mono text-red-300">{cyberBridge.topFinding.title}</span>
                {cyberBridge.topFinding.affectedSystem ? <> · <span className="font-mono">{cyberBridge.topFinding.affectedSystem}</span></> : null}
              </p>
            )}
            <div className="flex items-center gap-2 flex-wrap">
              <Button size="sm" onClick={importCyberFinding} disabled={!cyberBridge.topFinding}
                      className="bg-red-500/20 text-red-300 border border-red-500/30 hover:bg-red-500/30 h-7 text-xs gap-1.5">
                <ArrowRight className="w-3 h-3" /> {t("bridges.cyber.addAsRisk")}
              </Button>
              <button onClick={() => navigate(`/projects/${projectId}/cybersecurity`)}
                      className="inline-flex items-center gap-1 text-[10px] font-mono text-red-300 hover:underline">
                {t("bridges.cyber.openCyber")} <ExternalLink className="w-2.5 h-2.5" />
              </button>
              <span className="text-[10px] font-mono text-muted-foreground">
                {t("bridges.cyber.bridgedFrom", { minutes: Math.round((Date.now() - cyberBridge._ts) / 60000) })}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ── Compliance failures bridge banner (B8 — cross-app) ───────── */}
      {complianceBridge && (
        <div className="rounded-2xl border border-orange-500/30 bg-orange-500/5 p-4 flex items-start gap-3 animate-in fade-in slide-in-from-top-2 duration-300">
          <FileWarning className="w-5 h-5 text-orange-400 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-1">
              <h3 className="font-bold text-sm text-foreground">{t("bridges.compliance.title")}</h3>
              <button onClick={dismissComplianceBridge} className="text-muted-foreground hover:text-foreground" aria-label={t("common.dismiss")}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed mb-2">
              {t("bridges.compliance.body", { count: complianceBridge.failCount })}
            </p>
            {complianceBridge.failedChecks[0] && (
              <p className="text-[11px] text-muted-foreground/80 mb-2">
                <span className="font-mono uppercase">{t("bridges.compliance.standardLabel")}:</span>{" "}
                <span className="font-mono text-orange-300">{complianceBridge.failedChecks[0].standard}</span>
                {" · "}
                <span className="font-mono">{complianceBridge.failedChecks[0].label}</span>
                {" — "}
                <span className="font-mono text-muted-foreground/60">{complianceBridge.failedChecks[0].citation}</span>
              </p>
            )}
            <div className="flex items-center gap-2 flex-wrap">
              <Button size="sm" onClick={importComplianceFailure}
                      className="bg-orange-500/20 text-orange-300 border border-orange-500/30 hover:bg-orange-500/30 h-7 text-xs gap-1.5">
                <ArrowRight className="w-3 h-3" /> {t("bridges.compliance.addAsRisk")}
              </Button>
              <a href={`${window.location.origin}/kojie-tools/compliance-checker`} target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] font-mono text-orange-300 hover:underline">
                {t("bridges.compliance.openCompliance")} <ExternalLink className="w-2.5 h-2.5" />
              </a>
              <span className="text-[10px] font-mono text-muted-foreground">
                {t("bridges.compliance.bridgedFrom", { minutes: Math.round((Date.now() - complianceBridge._ts) / 60000) })}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ── Arc Flash bridge banner (B13 — cross-app, Cat 3+ only) ────── */}
      {arcFlashBridge && (
        <div className="rounded-2xl border border-yellow-500/30 bg-yellow-500/5 p-4 flex items-start gap-3 animate-in fade-in slide-in-from-top-2 duration-300">
          <Zap className="w-5 h-5 text-yellow-400 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-1">
              <h3 className="font-bold text-sm text-foreground">{t("bridges.arcFlash.title")}</h3>
              <button onClick={dismissArcFlashBridge} className="text-muted-foreground hover:text-foreground" aria-label={t("common.dismiss")}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed mb-2">
              {t("bridges.arcFlash.body", { cat: arcFlashBridge.ppeCat, energy: arcFlashBridge.incidentEnergy_cal.toFixed(2) })}
            </p>
            <p className="text-[11px] text-muted-foreground/80 mb-2">
              <span className="font-mono uppercase">{t("bridges.arcFlash.cfgLabel")}:</span>{" "}
              <span className="font-mono text-yellow-300">{arcFlashBridge.cfgKey} · {arcFlashBridge.voltage_kV} kV</span>
              {" · "}
              <span className="font-mono">{t("bridges.arcFlash.boundaryLabel")}: {arcFlashBridge.afbM.toFixed(2)} m</span>
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              <Button size="sm" onClick={importArcFlashRisk}
                      className="bg-yellow-500/20 text-yellow-300 border border-yellow-500/30 hover:bg-yellow-500/30 h-7 text-xs gap-1.5">
                <ArrowRight className="w-3 h-3" /> {t("bridges.arcFlash.addAsRisk")}
              </Button>
              <a href={`${window.location.origin}/kojie-tools/arc-flash-calculator`} target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] font-mono text-yellow-300 hover:underline">
                {t("bridges.arcFlash.openArcFlash")} <ExternalLink className="w-2.5 h-2.5" />
              </a>
              <span className="text-[10px] font-mono text-muted-foreground">
                {t("bridges.arcFlash.bridgedFrom", { minutes: Math.max(0, Math.round((Date.now() - arcFlashBridge._ts) / 60000)) })}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ── MTBF availability bridge banner (B14 — cross-app, < 99%) ──── */}
      {mtbfBridge && (
        <div className="rounded-2xl border border-blue-500/30 bg-blue-500/5 p-4 flex items-start gap-3 animate-in fade-in slide-in-from-top-2 duration-300">
          <Server className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-1">
              <h3 className="font-bold text-sm text-foreground">{t("bridges.mtbf.title")}</h3>
              <button onClick={dismissMtbfBridge} className="text-muted-foreground hover:text-foreground" aria-label={t("common.dismiss")}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed mb-2">
              {t("bridges.mtbf.body", { availability: mtbfBridge.availability_pct.toFixed(2) })}
            </p>
            <p className="text-[11px] text-muted-foreground/80 mb-2">
              <span className="font-mono uppercase">{t("bridges.mtbf.availabilityLabel")}:</span>{" "}
              <span className="font-mono text-blue-300">{mtbfBridge.availability_pct.toFixed(3)}%</span>
              {" · "}
              <span className="font-mono">{t("bridges.mtbf.mtbfLabel")}: {mtbfBridge.mtbf_hr.toFixed(0)} hr</span>
              {" · "}
              <span className="font-mono">{t("bridges.mtbf.mttrLabel")}: {mtbfBridge.mttr_hr.toFixed(2)} hr</span>
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              <Button size="sm" onClick={importMtbfRisk}
                      className="bg-blue-500/20 text-blue-300 border border-blue-500/30 hover:bg-blue-500/30 h-7 text-xs gap-1.5">
                <ArrowRight className="w-3 h-3" /> {t("bridges.mtbf.addAsRisk")}
              </Button>
              <a href={`${window.location.origin}/kojie-tools/mtbf-calculator`} target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] font-mono text-blue-300 hover:underline">
                {t("bridges.mtbf.openMtbf")} <ExternalLink className="w-2.5 h-2.5" />
              </a>
              <span className="text-[10px] font-mono text-muted-foreground">
                {t("bridges.mtbf.bridgedFrom", { minutes: Math.max(0, Math.round((Date.now() - mtbfBridge._ts) / 60000)) })}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ── ISO 14971 medical-device risk bridge banner (cross-app) ─── */}
      {iso14971Bridge && (
        <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/5 p-4 flex items-start gap-3 animate-in fade-in slide-in-from-top-2 duration-300">
          <HeartPulse className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-1">
              <h3 className="font-bold text-sm text-foreground">
                ISO 14971 medical-device risk — {iso14971Bridge.region === "intolerable" ? "INTOLERABLE" : "ALARP"}
              </h3>
              <button onClick={dismissIso14971Bridge} className="text-muted-foreground hover:text-foreground" aria-label={t("common.dismiss")}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed mb-2">
              {iso14971Bridge.region === "intolerable"
                ? `An intolerable medical-device risk is open in the Kojie ISO 14971 Risk Matrix. Per ISO 14971 §7, release is prohibited until risk-control measures reduce the region.`
                : `An ALARP medical-device risk is open in the Kojie ISO 14971 Risk Matrix. Documented cost/benefit justification is required per ISO 14971 §7.4 before residual risk is accepted.`}
            </p>
            <p className="text-[11px] text-muted-foreground/80 mb-2">
              <span className="font-mono uppercase">Severity × Probability:</span>{" "}
              <span className="font-mono text-cyan-300">S{iso14971Bridge.severity} × P{iso14971Bridge.probability} = {iso14971Bridge.score}</span>
              {" · "}
              <span className="font-mono">Region: {iso14971Bridge.region}</span>
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              <Button size="sm" onClick={importIso14971Risk}
                      className="bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/30 h-7 text-xs gap-1.5">
                <ArrowRight className="w-3 h-3" /> Add as Risk
              </Button>
              <a href={`${window.location.origin}/kojie-tools/iso-14971-risk-matrix`} target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] font-mono text-cyan-300 hover:underline">
                Open ISO 14971 Matrix <ExternalLink className="w-2.5 h-2.5" />
              </a>
              <span className="text-[10px] font-mono text-muted-foreground">
                bridged {Math.max(0, Math.round((Date.now() - iso14971Bridge._ts) / 60000))} min ago
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ── Header ──────────────────────────────────────────────────── */}
      <div className="glass-panel p-6 rounded-2xl border border-border relative overflow-hidden">
        <div className="absolute -right-16 -top-16 w-64 h-64 bg-red-500/6 rounded-full blur-[80px]" />
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <ShieldAlert className="w-5 h-5 text-red-400" />
              <h1 className="text-2xl font-display font-bold text-foreground">Risk Register</h1>
              <Badge className="font-mono text-xs bg-red-500/10 text-red-400 border-red-500/20">PROJECT RISK</Badge>
            </div>
            <p className="text-sm text-muted-foreground">P×I heat map · residual tracking · cost &amp; schedule exposure · mitigation actions</p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button variant="outline" size="sm" onClick={() => setShowLibrary(true)} className="text-xs border-border text-muted-foreground hover:text-foreground gap-1.5">
              <BookOpen className="w-3.5 h-3.5" /> NRC Library
            </Button>
            <Button variant="outline" size="sm" onClick={exportCsv} className="text-xs border-border text-muted-foreground hover:text-foreground gap-1.5">
              <Download className="w-3.5 h-3.5" /> Export CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate(`/projects/${projectId}/monte-carlo`)} className="text-xs border-primary/30 text-primary hover:text-primary hover:bg-primary/5 gap-1.5">
              <BarChart3 className="w-3.5 h-3.5" /> Monte Carlo
            </Button>
            <Button onClick={openAdd} className="bg-primary text-primary-foreground hover:bg-primary/90 gap-1.5 text-sm">
              <Plus className="w-4 h-4" /> Add Risk
            </Button>
          </div>
        </div>

        {/* Summary tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 mt-5 relative z-10">
          {[
            { label: "Total", value: summary.total, cls: "text-foreground" },
            { label: "High", value: summary.high, cls: "text-red-400" },
            { label: "Medium", value: summary.medium, cls: "text-yellow-400" },
            { label: "Low", value: summary.low, cls: "text-green-400" },
            { label: "Open", value: summary.open, cls: "text-orange-400" },
            { label: "Overdue", value: summary.overdue, cls: summary.overdue > 0 ? "text-red-400" : "text-muted-foreground" },
          ].map(tile => (
            <div key={tile.label} className="p-3 bg-background/50 rounded-xl border border-border text-center">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-0.5">{tile.label}</p>
              <p className={`text-xl font-mono font-bold ${tile.cls}`}>{tile.value}</p>
            </div>
          ))}
          {/* Cost exposure tile */}
          <div className="p-3 bg-background/50 rounded-xl border border-border text-center col-span-1">
            <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-0.5">Max Exposure</p>
            <p className="text-base font-mono font-bold text-violet-400 leading-tight">{fmtMoney(summary.totalCostExposure) ?? "—"}</p>
          </div>
          {/* EMV tile */}
          <div className="p-3 bg-background/50 rounded-xl border border-border text-center col-span-1" title="Expected Monetary Value — probability-weighted cost exposure">
            <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-0.5">EMV</p>
            <p className="text-base font-mono font-bold text-cyan-400 leading-tight">{summary.emv > 0 ? fmtMoney(summary.emv) : "—"}</p>
          </div>
        </div>

        {/* Schedule exposure bar */}
        {summary.totalScheduleExposure > 0 && (
          <div className="mt-3 flex items-center gap-3 relative z-10">
            <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider shrink-0">Schedule Exposure</span>
            <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
              <div className="h-full bg-orange-400/70 rounded-full" style={{ width: `${Math.min(100, (summary.totalScheduleExposure / 365) * 100)}%` }} />
            </div>
            <span className="text-xs font-mono text-orange-400 shrink-0">{summary.totalScheduleExposure} days</span>
          </div>
        )}
      </div>

      {/* ── Worsening risk alert strip ────────────────────────────── */}
      {risks.filter(r => r.trend === "worsening" && r.status !== "closed" && score(r) >= 5).length > 0 && (
        <div className="border border-red-500/30 bg-red-500/5 rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-red-400 flex-shrink-0" />
            <p className="text-xs font-bold text-red-400 uppercase tracking-wider">
              {risks.filter(r => r.trend === "worsening" && r.status !== "closed" && score(r) >= 5).length} Worsening Risks — Immediate Review Required
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {risks.filter(r => r.trend === "worsening" && r.status !== "closed" && score(r) >= 5).map(r => {
              const rag = ragClass(score(r));
              return (
                <button key={r.id} onClick={() => setExpandedId(r.id === expandedId ? null : r.id)}
                  className={cn("flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10px] font-mono", rag.border, score(r) >= 15 ? "bg-red-500/10" : "bg-yellow-500/10")}>
                  <TrendingUp className="w-3 h-3 text-red-400" />
                  <span className={rag.text}>{score(r)}</span>
                  <span className="text-foreground/80 max-w-[16ch] truncate">{r.title}</span>
                  {r.costImpact && <span className="text-muted-foreground">· {fmtMoney(r.costImpact)}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Two-column layout ─────────────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-[340px_1fr] gap-5">

        {/* ── 5×5 Heat Map ─────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-primary" /> Risk Matrix
            </h2>
            <div className="flex items-center gap-2">
              {heatFilter && (
                <button onClick={() => setHeatFilter(null)} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1">
                  <X className="w-3 h-3" /> Clear
                </button>
              )}
            </div>
          </div>

          <div className="pl-8">
            <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider text-center mb-1">Impact →</p>
            <div className="grid grid-cols-5 gap-1 mb-1">
              {[1,2,3,4,5].map(i => (
                <div key={i} className="text-[9px] text-muted-foreground text-center font-mono leading-tight">
                  {IMPACT_LABELS[i].slice(0,4)}
                </div>
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            <div className="flex flex-col-reverse gap-1 justify-between shrink-0 w-7">
              {[1,2,3,4,5].map(p => (
                <div key={p} className="text-[9px] text-muted-foreground font-mono text-right h-12 flex items-center justify-end leading-tight">
                  {PROB_LABELS[p].slice(0,3)}
                </div>
              ))}
            </div>
            <div className="flex-1 grid grid-rows-5 gap-1">
              {[5,4,3,2,1].map(p => (
                <div key={p} className="grid grid-cols-5 gap-1">
                  {[1,2,3,4,5].map(i => {
                    const key = `${p}_${i}`;
                    const rkey = `${p}_${i}`;
                    const cellRisks = risksByCell[key] || [];
                    const residualCount = residualByCell[rkey] ?? 0;
                    const isActive = heatFilter?.p === p && heatFilter?.i === i;
                    return (
                      <button
                        key={i}
                        onClick={() => setHeatFilter(isActive ? null : { p, i })}
                        className={cn(
                          "h-12 rounded-lg border transition-all relative flex items-center justify-center",
                          cellColor(p, i),
                          isActive && "ring-2 ring-primary ring-offset-1 ring-offset-card",
                        )}
                        title={`P:${PROB_LABELS[p]} × I:${IMPACT_LABELS[i]} = ${p*i}${cellRisks.length > 0 ? ` · ${cellRisks.length} inherent` : ""}${residualCount > 0 ? ` · ${residualCount} residual` : ""}`}
                      >
                        {cellRisks.length > 0 && (
                          <span className="absolute top-1 left-1 w-4 h-4 rounded-full bg-foreground/90 text-background text-[9px] font-bold flex items-center justify-center shadow-sm">
                            {cellRisks.length}
                          </span>
                        )}
                        {residualCount > 0 && (
                          <span className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-primary/80 text-background text-[9px] font-bold flex items-center justify-center shadow-sm" title="Residual risks landing here">
                            {residualCount}
                          </span>
                        )}
                        <span className="absolute bottom-0.5 right-1 text-[7px] font-mono opacity-30">{p*i}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5 text-[10px] text-muted-foreground pt-1">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-green-500/40 border border-green-500/50" />Low (1–4)</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-yellow-500/40 border border-yellow-500/50" />Medium (5–14)</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-red-500/40 border border-red-500/50" />High (≥15)</span>
            </div>
            <div className="flex items-center gap-3 text-[9px]">
              <span className="flex items-center gap-1"><span className="w-3.5 h-3.5 rounded-full bg-foreground/70 text-background text-[7px] font-bold flex items-center justify-center">n</span> Inherent count</span>
              <span className="flex items-center gap-1"><span className="w-3.5 h-3.5 rounded-full bg-primary/70 text-background text-[7px] font-bold flex items-center justify-center">n</span> Residual count</span>
            </div>
          </div>
          <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider text-center">↑ Probability</p>

          {/* Risk velocity */}
          {risks.filter(r => r.status !== "closed").length > 0 && (
            <div className="border-t border-border/40 pt-3">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-2">Trend Velocity</p>
              <div className="space-y-1.5">
                {[
                  { label: "Worsening", count: summary.worsening, icon: TrendingUp, cls: "text-red-400", bar: "bg-red-500/60" },
                  { label: "Stable",    count: summary.stable,    icon: Minus,      cls: "text-muted-foreground", bar: "bg-muted/60" },
                  { label: "Improving", count: summary.improving, icon: TrendingDown, cls: "text-green-400", bar: "bg-green-500/60" },
                ].map(row => {
                  const Icon = row.icon;
                  const total = risks.filter(r => r.status !== "closed").length;
                  return (
                    <div key={row.label} className="flex items-center gap-2">
                      <Icon className={cn("w-3 h-3 flex-shrink-0", row.cls)} />
                      <div className="flex-1 h-1 bg-muted/30 rounded-full overflow-hidden">
                        <div className={cn("h-full rounded-full", row.bar)} style={{ width: `${total > 0 ? (row.count / total) * 100 : 0}%` }} />
                      </div>
                      <span className={cn("text-[9px] font-mono w-12 text-right", row.cls)}>{row.count} {row.label.toLowerCase()}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Category breakdown */}
          {risks.length > 0 && (
            <div className="border-t border-border/40 pt-3 space-y-1.5">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-2">By Category</p>
              {Object.entries(CAT_LABELS).map(([cat, label]) => {
                const catRisks = risks.filter(r => r.category === cat);
                if (catRisks.length === 0) return null;
                const highCount = catRisks.filter(r => score(r) >= 15).length;
                return (
                  <button key={cat} onClick={() => setCatFilter(catFilter === cat ? "all" : cat)}
                    className={cn("w-full flex items-center gap-2 text-xs hover:bg-muted/20 rounded-lg px-2 py-1 transition-colors", catFilter === cat && "bg-muted/30")}>
                    <span className={cn("text-[9px] font-mono px-1.5 py-0.5 rounded border", CAT_COLORS[cat as Risk["category"]])}>{label}</span>
                    <div className="flex-1 h-1 bg-muted rounded-full overflow-hidden">
                      <div className="h-full rounded-full" style={{
                        width: `${(catRisks.length / risks.length) * 100}%`,
                        backgroundColor: highCount > 0 ? "#ef4444" : catRisks.some(r => score(r) >= 5) ? "#eab308" : "#22c55e",
                      }} />
                    </div>
                    <span className="text-muted-foreground font-mono text-[10px] w-5 text-right">{catRisks.length}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Risk List ─────────────────────────────────────────────── */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden flex flex-col min-h-[500px]">
          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-border/60 bg-muted/10">
            <Filter className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            <select className="bg-background border border-border text-xs text-foreground rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-primary"
              value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="open">Open</option>
              <option value="mitigating">Mitigating</option>
              <option value="accepted">Accepted</option>
              <option value="closed">Closed</option>
            </select>
            <select className="bg-background border border-border text-xs text-foreground rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-primary"
              value={catFilter} onChange={e => setCatFilter(e.target.value)}>
              <option value="all">All Categories</option>
              {allCategories.map(c => <option key={c} value={c}>{CAT_LABELS[c as Risk["category"]]}</option>)}
            </select>
            <div className="flex items-center gap-1 ml-auto">
              {(["score", "cost", "date"] as const).map(col => (
                <button key={col} onClick={() => toggleSort(col)}
                  className={cn("text-[10px] font-mono px-2 py-1 rounded border transition-colors flex items-center gap-1",
                    sortBy === col ? "bg-primary/10 border-primary/30 text-primary" : "border-border text-muted-foreground hover:text-foreground")}>
                  {col === "score" ? "Score" : col === "cost" ? "Cost" : "Date"}
                  {sortBy === col && (sortAsc ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
                </button>
              ))}
            </div>
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto divide-y divide-border/40">
            {filtered.length === 0 && (
              <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                <ShieldAlert className="w-10 h-10 mb-3 opacity-30" />
                {risks.length === 0 ? (
                  <>
                    <p className="text-sm mb-2">No risks logged yet.</p>
                    <div className="flex gap-2">
                      <button onClick={openAdd} className="text-xs text-primary hover:underline">Add the first risk</button>
                      <span className="text-xs text-muted-foreground">or</span>
                      <button onClick={() => setShowLibrary(true)} className="text-xs text-primary hover:underline">load NRC library</button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="text-sm">No risks match current filters.</p>
                    <button onClick={() => { setHeatFilter(null); setStatusFilter("all"); setCatFilter("all"); }} className="text-xs text-primary mt-2">Clear filters</button>
                  </>
                )}
              </div>
            )}
            {filtered.map(r => {
              const s = score(r);
              const rs = residualScore(r);
              const rag = ragClass(s);
              const ragRes = rs !== null ? ragClass(rs) : null;
              const sm = STATUS_META[r.status];
              const StatusIcon = sm.icon;
              const overdue = isOverdue(r.reviewDate) && r.status !== "closed";
              const isExpanded = expandedId === r.id;
              const actionsDone = (r.actions ?? []).filter(a => a.done).length;
              const actionsTotal = (r.actions ?? []).length;
              return (
                <div key={r.id} className="hover:bg-muted/10 transition-colors group">
                  <div className="px-4 py-3">
                    <div className="flex items-start gap-3">
                      {/* Score pill — click to cycle status */}
                      <button
                        onClick={() => quickStatus(r)}
                        title={`Status: ${r.status} — click to advance`}
                        className={cn("shrink-0 w-11 h-11 rounded-xl flex flex-col items-center justify-center font-mono font-black border transition-all hover:scale-105",
                          rag.border,
                          s >= 15 ? "bg-red-500/10 text-red-400" : s >= 5 ? "bg-yellow-500/10 text-yellow-400" : "bg-green-500/10 text-green-400"
                        )}>
                        <span className="text-sm leading-none">{s}</span>
                        <span className="text-[8px] opacity-60 leading-none mt-0.5">{rag.label}</span>
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className="font-semibold text-sm text-foreground leading-tight">{r.title}</span>
                          {overdue && (
                            <Badge className="text-[9px] font-mono bg-red-500/10 text-red-400 border-red-500/30 flex items-center gap-0.5">
                              <AlertTriangle className="w-2.5 h-2.5" /> OVERDUE
                            </Badge>
                          )}
                          {(issuesByRisk[r.id] ?? []).map(iss => {
                            const sevCls = iss.severity === "critical" ? "bg-red-500/10 text-red-400 border-red-500/30" : iss.severity === "high" ? "bg-orange-500/10 text-orange-400 border-orange-500/30" : "bg-amber-500/10 text-amber-400 border-amber-500/25";
                            return (
                              <button key={iss.id} onClick={() => navigate(`/projects/${projectId}/issue-log`)}
                                className={`text-[9px] font-mono px-1.5 py-0.5 rounded border flex items-center gap-0.5 transition-opacity hover:opacity-80 ${sevCls}`}
                                title={`Escalated issue: ${iss.title}`}>
                                <FileWarning className="w-2.5 h-2.5" /> {iss.issueRef}
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 mb-1.5">
                          <Badge className={cn("text-[9px] font-mono border", CAT_COLORS[r.category])}>{CAT_LABELS[r.category]}</Badge>
                          <Badge className={cn("text-[9px] font-mono border flex items-center gap-1", sm.cls)}>
                            <StatusIcon className="w-2.5 h-2.5" /> {sm.label}
                          </Badge>
                          <span className="text-[10px] font-mono text-muted-foreground">P{r.probability}×I{r.impact}</span>
                          {rs !== null && ragRes && (
                            <span className="flex items-center gap-1 text-[10px] font-mono">
                              <ArrowRight className="w-2.5 h-2.5 text-muted-foreground" />
                              <span className={ragRes.text} title="Residual score (post-mitigation)">R:{rs}</span>
                            </span>
                          )}
                          {r.trend === "improving" && <TrendingDown className="w-3 h-3 text-green-400" />}
                          {r.trend === "worsening" && <TrendingUp className="w-3 h-3 text-red-400" />}
                          {r.trend === "stable" && <Minus className="w-3 h-3 text-muted-foreground" />}
                          {r.owner && <span className="text-[10px] text-muted-foreground">Owner: {r.owner}</span>}
                          {r.reviewDate && (
                            <span className={cn("text-[10px] font-mono flex items-center gap-0.5", overdue ? "text-red-400" : "text-muted-foreground")}>
                              <Calendar className="w-3 h-3" /> {fmtDate(r.reviewDate)}
                            </span>
                          )}
                          {r.costImpact && (
                            <span className="text-[10px] font-mono text-violet-400 flex items-center gap-0.5">
                              <DollarSign className="w-3 h-3" />{fmtMoney(r.costImpact)}
                            </span>
                          )}
                          {r.scheduleImpact && (
                            <span className="text-[10px] font-mono text-orange-400">{r.scheduleImpact}d</span>
                          )}
                          {actionsTotal > 0 && (
                            <span className={cn("text-[10px] font-mono flex items-center gap-0.5",
                              actionsDone === actionsTotal ? "text-green-400" : "text-muted-foreground")}>
                              <CheckSquare className="w-3 h-3" /> {actionsDone}/{actionsTotal}
                            </span>
                          )}
                        </div>

                        {r.description && <p className="text-xs text-muted-foreground leading-relaxed mb-1.5 line-clamp-2">{r.description}</p>}

                        {r.mitigation && !isExpanded && (
                          <div className="text-xs text-muted-foreground bg-background/50 rounded-lg px-3 py-1.5 border border-border/40">
                            <span className="text-primary font-mono text-[9px] uppercase tracking-wider mr-1.5">Mitigation:</span>
                            <span className="line-clamp-1">{r.mitigation}</span>
                          </div>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex flex-col gap-1 shrink-0">
                        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => setExpandedId(isExpanded ? null : r.id)} className="p-1.5 rounded-lg hover:bg-muted/30 text-muted-foreground transition-colors" title="Expand">
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                          <button onClick={() => openEdit(r)} className="p-1.5 rounded-lg hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors">
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => setShowDeleteId(r.id)} className="p-1.5 rounded-lg hover:bg-red-500/10 text-muted-foreground hover:text-red-400 transition-colors">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Expanded section */}
                    {isExpanded && (
                      <div className="mt-3 ml-14 space-y-3 animate-in slide-in-from-top-2 duration-150">
                        {r.mitigation && (
                          <div className="text-xs text-muted-foreground bg-background/50 rounded-lg px-3 py-2 border border-border/40">
                            <span className="text-primary font-mono text-[9px] uppercase tracking-wider block mb-1">Mitigation Plan</span>
                            {r.mitigation}
                          </div>
                        )}
                        {(r.residualProbability || r.costImpact || r.scheduleImpact) && (
                          <div className="flex flex-wrap gap-3">
                            {r.residualProbability && r.residualImpact && (
                              <div className="flex items-center gap-2 bg-primary/5 border border-primary/20 rounded-lg px-3 py-2">
                                <span className="text-[10px] font-mono text-muted-foreground">Residual Risk</span>
                                <span className="text-xs font-mono font-bold text-foreground">P{r.residualProbability}×I{r.residualImpact} = {r.residualProbability * r.residualImpact}</span>
                                {ragClass(r.residualProbability * r.residualImpact).label !== rag.label && (
                                  <span className={cn("text-[9px] font-mono", ragClass(r.residualProbability * r.residualImpact).text)}>
                                    ({ragClass(r.residualProbability * r.residualImpact).label})
                                  </span>
                                )}
                              </div>
                            )}
                            {r.costImpact && (
                              <div className="flex items-center gap-2 bg-violet-500/5 border border-violet-500/20 rounded-lg px-3 py-2">
                                <DollarSign className="w-3.5 h-3.5 text-violet-400" />
                                <span className="text-xs font-mono text-violet-300">{fmtMoney(r.costImpact)}</span>
                                <span className="text-[10px] text-muted-foreground">cost exposure</span>
                              </div>
                            )}
                            {r.scheduleImpact && (
                              <div className="flex items-center gap-2 bg-orange-500/5 border border-orange-500/20 rounded-lg px-3 py-2">
                                <Calendar className="w-3.5 h-3.5 text-orange-400" />
                                <span className="text-xs font-mono text-orange-300">{r.scheduleImpact} days</span>
                                <span className="text-[10px] text-muted-foreground">schedule exposure</span>
                              </div>
                            )}
                          </div>
                        )}
                        {actionsTotal > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Mitigation Actions ({actionsDone}/{actionsTotal})</p>
                            {(r.actions ?? []).map((a, idx) => (
                              <button key={idx} onClick={() => toggleAction(r, idx)}
                                className="w-full flex items-start gap-2 text-left hover:bg-muted/20 rounded-lg px-2 py-1.5 transition-colors group/act">
                                {a.done
                                  ? <CheckSquare className="w-3.5 h-3.5 text-green-400 shrink-0 mt-0.5" />
                                  : <Square className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" />}
                                <span className={cn("text-xs flex-1", a.done && "line-through text-muted-foreground")}>{a.text}</span>
                                {a.owner && <span className="text-[10px] text-muted-foreground">{a.owner}</span>}
                                {a.dueDate && <span className="text-[10px] font-mono text-muted-foreground">{fmtDate(a.dueDate)}</span>}
                              </button>
                            ))}
                          </div>
                        )}

                        {/* ── Risk pathway actions ────────────────────────── */}
                        {r.status !== "closed" && (
                          <div className="flex flex-wrap gap-2 pt-1 border-t border-border/30">
                            <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider w-full">Risk Pathways</p>
                            {/* Escalate to Issue Log */}
                            {(issuesByRisk[r.id] ?? []).length === 0 ? (
                              <button
                                onClick={() => {
                                  sessionStorage.setItem("gqs_prefill_issue", JSON.stringify({
                                    title: r.title,
                                    description: r.description,
                                    category: r.category,
                                    linkedRiskId: r.id,
                                    costImpact: r.costImpact,
                                    scheduleImpact: r.scheduleImpact,
                                    owner: r.owner,
                                    raisedBy: r.owner,
                                  }));
                                  navigate(`/projects/${projectId}/issue-log`);
                                }}
                                className="flex items-center gap-1.5 text-[10px] font-mono px-2.5 py-1.5 rounded-lg border border-amber-500/30 bg-amber-500/5 text-amber-400 hover:bg-amber-500/15 transition-colors"
                              >
                                <FileWarning className="w-3 h-3" /> Escalate to Issue Log
                              </button>
                            ) : (
                              <button
                                onClick={() => navigate(`/projects/${projectId}/issue-log`)}
                                className="flex items-center gap-1.5 text-[10px] font-mono px-2.5 py-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors"
                              >
                                <FileWarning className="w-3 h-3" />
                                {(issuesByRisk[r.id] ?? []).length} issue{(issuesByRisk[r.id] ?? []).length !== 1 ? "s" : ""} logged → View
                              </button>
                            )}
                            {/* Raise Change Order */}
                            {(r.costImpact || r.scheduleImpact || r.probability * r.impact >= 9) && (
                              <button
                                onClick={() => raiseChangeMut.mutate(r)}
                                disabled={raiseChangeMut.isPending}
                                className="flex items-center gap-1.5 text-[10px] font-mono px-2.5 py-1.5 rounded-lg border border-violet-500/30 bg-violet-500/5 text-violet-400 hover:bg-violet-500/15 transition-colors disabled:opacity-50"
                              >
                                {raiseChangeMut.isPending
                                  ? <Loader2 className="w-3 h-3 animate-spin" />
                                  : <GitBranch className="w-3 h-3" />}
                                Raise Change Order
                              </button>
                            )}
                            {/* Jump to risk report */}
                            <button
                              onClick={() => navigate(`/projects/${projectId}/risk-report`)}
                              className="flex items-center gap-1.5 text-[10px] font-mono px-2.5 py-1.5 rounded-lg border border-border/40 bg-muted/10 text-muted-foreground hover:text-foreground hover:bg-muted/20 transition-colors ml-auto"
                            >
                              <ExternalLink className="w-3 h-3" /> Risk Report
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {filtered.length > 0 && (
            <div className="px-4 py-2 border-t border-border/40 bg-muted/5 flex items-center justify-between text-[10px] font-mono text-muted-foreground">
              <span>{filtered.length} of {risks.length} risks</span>
              {summary.totalCostExposure > 0 && (
                <span>Total exposure (filtered): {fmtMoney(filtered.reduce((s, r) => s + (r.costImpact ?? 0), 0))}</span>
              )}
            </div>
          )}
        </div>
      </div>

      <AIInsightPanel projectId={projectId!} page="risk" />

      {/* ── Add / Edit Modal ─────────────────────────────────────────── */}
      <Dialog open={showModal} onOpenChange={v => { if (!v) setShowModal(false); }}>
        <DialogContent className="bg-card border-border max-w-2xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-xl flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-red-400" />
              {editingId ? "Edit Risk" : "Add Risk"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {/* Title */}
            <div className="space-y-1.5">
              <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Risk Title *</Label>
              <Input value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Characterization Uncertainty — C-14 in concrete" className="bg-background/50" />
            </div>

            {/* Category + Status */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Category</Label>
                <Select value={form.category} onValueChange={v => setForm(p => ({ ...p, category: v as Risk["category"] }))}>
                  <SelectTrigger className="bg-background/50"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(CAT_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Status</Label>
                <Select value={form.status} onValueChange={v => setForm(p => ({ ...p, status: v as Risk["status"] }))}>
                  <SelectTrigger className="bg-background/50"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="mitigating">Mitigating</SelectItem>
                    <SelectItem value="accepted">Accepted</SelectItem>
                    <SelectItem value="closed">Closed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Description */}
            <div className="space-y-1.5">
              <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Description</Label>
              <textarea value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
                rows={2} placeholder="Describe the risk scenario and potential consequences…"
                className="w-full bg-background/50 border border-input rounded-md px-3 py-2 text-sm resize-none focus:outline-none focus:ring-1 focus:ring-primary" />
            </div>

            {/* Inherent P×I */}
            <div className="space-y-2">
              <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Inherent Risk (Pre-Mitigation)</Label>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">Probability (1–5)</span>
                  <div className="flex gap-1">
                    {[1,2,3,4,5].map(v => (
                      <button key={v} onClick={() => setForm(p => ({ ...p, probability: v as ProbabilityLevel }))}
                        className={cn("flex-1 h-8 rounded text-xs font-mono font-bold transition-all border",
                          form.probability === v ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/50"
                        )}>{v}</button>
                    ))}
                  </div>
                  <p className="text-[10px] text-muted-foreground">{PROB_LABELS[form.probability]}</p>
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">Impact (1–5)</span>
                  <div className="flex gap-1">
                    {[1,2,3,4,5].map(v => (
                      <button key={v} onClick={() => setForm(p => ({ ...p, impact: v as ImpactLevel }))}
                        className={cn("flex-1 h-8 rounded text-xs font-mono font-bold transition-all border",
                          form.impact === v ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/50"
                        )}>{v}</button>
                    ))}
                  </div>
                  <p className="text-[10px] text-muted-foreground">{IMPACT_LABELS[form.impact]}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">Inherent Score:</span>
                <span className={cn("text-sm font-mono font-bold", ragClass(score({ probability: form.probability, impact: form.impact })).text)}>
                  {score({ probability: form.probability, impact: form.impact })} — {ragClass(score({ probability: form.probability, impact: form.impact })).label}
                </span>
              </div>
            </div>

            {/* Residual P×I */}
            <div className="space-y-2 border border-primary/20 rounded-xl p-3 bg-primary/5">
              <Label className="text-xs font-mono text-primary uppercase tracking-wider">Residual Risk (Post-Mitigation)</Label>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">Residual Probability</span>
                  <div className="flex gap-1">
                    {[null,1,2,3,4,5].map(v => (
                      <button key={v ?? 0} onClick={() => setForm(p => ({ ...p, residualProbability: v }))}
                        className={cn("flex-1 h-7 rounded text-xs font-mono font-bold transition-all border",
                          form.residualProbability === v
                            ? "bg-primary text-primary-foreground border-primary"
                            : "border-border text-muted-foreground hover:border-primary/50"
                        )}>{v ?? "—"}</button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">Residual Impact</span>
                  <div className="flex gap-1">
                    {[null,1,2,3,4,5].map(v => (
                      <button key={v ?? 0} onClick={() => setForm(p => ({ ...p, residualImpact: v }))}
                        className={cn("flex-1 h-7 rounded text-xs font-mono font-bold transition-all border",
                          form.residualImpact === v
                            ? "bg-primary text-primary-foreground border-primary"
                            : "border-border text-muted-foreground hover:border-primary/50"
                        )}>{v ?? "—"}</button>
                    ))}
                  </div>
                </div>
              </div>
              {form.residualProbability && form.residualImpact && (
                <p className="text-xs text-muted-foreground">
                  Residual Score: <span className={cn("font-mono font-bold", ragClass(form.residualProbability * form.residualImpact).text)}>
                    {form.residualProbability * form.residualImpact} — {ragClass(form.residualProbability * form.residualImpact).label}
                  </span>
                </p>
              )}
            </div>

            {/* Cost + Schedule Impact */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                  <DollarSign className="w-3 h-3" /> Cost Impact ($)
                </Label>
                <Input type="number" value={form.costImpact ?? ""} min={0}
                  onChange={e => setForm(p => ({ ...p, costImpact: e.target.value ? Number(e.target.value) : null }))}
                  placeholder="e.g. 450000" className="bg-background/50" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> Schedule Impact (days)
                </Label>
                <Input type="number" value={form.scheduleImpact ?? ""} min={0}
                  onChange={e => setForm(p => ({ ...p, scheduleImpact: e.target.value ? Number(e.target.value) : null }))}
                  placeholder="e.g. 90" className="bg-background/50" />
              </div>
            </div>

            {/* Owner + Review Date + Trend */}
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Risk Owner</Label>
                <Input value={form.owner} onChange={e => setForm(p => ({ ...p, owner: e.target.value }))} placeholder="e.g. RSO" className="bg-background/50" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Review Date</Label>
                <Input type="date" value={form.reviewDate} onChange={e => setForm(p => ({ ...p, reviewDate: e.target.value }))} className="bg-background/50" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Trend</Label>
                <Select value={form.trend} onValueChange={v => setForm(p => ({ ...p, trend: v as Risk["trend"] }))}>
                  <SelectTrigger className="bg-background/50"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="improving">↓ Improving</SelectItem>
                    <SelectItem value="stable">→ Stable</SelectItem>
                    <SelectItem value="worsening">↑ Worsening</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Mitigation */}
            <div className="space-y-1.5">
              <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Mitigation Strategy</Label>
              <textarea value={form.mitigation} onChange={e => setForm(p => ({ ...p, mitigation: e.target.value }))}
                rows={2} placeholder="Describe specific mitigation measures, controls, and contingencies…"
                className="w-full bg-background/50 border border-input rounded-md px-3 py-2 text-sm resize-none focus:outline-none focus:ring-1 focus:ring-primary" />
            </div>

            {/* Action items */}
            <div className="space-y-2">
              <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Mitigation Actions</Label>
              {(form.actions ?? []).map((a, i) => (
                <div key={i} className="flex items-center gap-2 bg-background/50 rounded-lg border border-border/40 px-3 py-2">
                  <CheckSquare className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <span className="text-xs flex-1">{a.text}</span>
                  <button onClick={() => removeFormAction(i)} className="text-muted-foreground hover:text-red-400 transition-colors">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <div className="flex gap-2">
                <Input value={newAction} onChange={e => setNewAction(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && addFormAction()}
                  placeholder="Add action item… (press Enter)" className="bg-background/50 text-sm" />
                <Button variant="outline" size="sm" onClick={addFormAction} className="shrink-0">
                  <Plus className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button onClick={save} disabled={!form.title.trim() || createRisk.isPending || updateRisk.isPending}
              className="bg-primary text-primary-foreground hover:bg-primary/90">
              {(createRisk.isPending || updateRisk.isPending) ? <Loader2 className="w-4 h-4 animate-spin" /> : (editingId ? "Save Changes" : "Add to Register")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── NRC Library Modal ─────────────────────────────────────────── */}
      <Dialog open={showLibrary} onOpenChange={setShowLibrary}>
        <DialogContent className="bg-card border-border max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-display text-lg">
              <BookOpen className="w-5 h-5 text-primary" /> NRC D&amp;D Risk Library
            </DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground -mt-2 mb-2">
            10 pre-built risk templates for nuclear decommissioning projects. Click a risk to load it into the Add Risk form.
          </p>
          <div className="space-y-2">
            {NRC_LIBRARY.map((t, i) => {
              const s = score(t);
              const rag = ragClass(s);
              const rs = t.residualProbability && t.residualImpact ? t.residualProbability * t.residualImpact : null;
              return (
                <button key={i} onClick={() => loadLibraryRisk(t)}
                  className="w-full text-left flex items-start gap-3 p-3 rounded-xl border border-border hover:border-primary/40 hover:bg-muted/20 transition-all group">
                  <div className={cn("shrink-0 w-10 h-10 rounded-lg flex flex-col items-center justify-center font-mono font-black text-sm border",
                    rag.border, s >= 15 ? "bg-red-500/10 text-red-400" : s >= 5 ? "bg-yellow-500/10 text-yellow-400" : "bg-green-500/10 text-green-400")}>
                    <span className="text-sm leading-none">{s}</span>
                    {rs !== null && <span className={cn("text-[8px] leading-none", ragClass(rs).text)}>→{rs}</span>}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-sm font-semibold text-foreground leading-tight">{t.title}</span>
                      <Badge className={cn("text-[9px] font-mono border shrink-0", CAT_COLORS[t.category])}>{CAT_LABELS[t.category]}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-2">{t.description}</p>
                    <div className="flex items-center gap-3 mt-1">
                      {t.costImpact && <span className="text-[10px] font-mono text-violet-400">{fmtMoney(t.costImpact)}</span>}
                      {t.scheduleImpact && <span className="text-[10px] font-mono text-orange-400">{t.scheduleImpact}d</span>}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors shrink-0 mt-3" />
                </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Delete Confirm ─────────────────────────────────────────────── */}
      <Dialog open={!!showDeleteId} onOpenChange={v => { if (!v) setShowDeleteId(null); }}>
        <DialogContent className="bg-card border-border max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-400">
              <Trash2 className="w-4 h-4" /> Remove Risk
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">This risk will be permanently deleted from the register. This cannot be undone.</p>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowDeleteId(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => showDeleteId && deleteRisk.mutate(showDeleteId)} disabled={deleteRisk.isPending}>
              {deleteRisk.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Delete Risk"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <RegContextPanel pageContext="risk" title="DOE PC/PM — Risk Management Regs" />
    </div>
  );
}
