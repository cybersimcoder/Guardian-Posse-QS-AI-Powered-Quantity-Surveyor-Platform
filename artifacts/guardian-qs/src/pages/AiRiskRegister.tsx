import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getApiBase, getStoredToken } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertTriangle, Plus, Pencil, Trash2, ShieldAlert, ClipboardList, CheckCircle2, Clock, Loader2, ChevronUp, ChevronDown, BookOpen, Download } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const API = () => `${getApiBase()}/api/ai-risk-register`;
const tok = () => `Bearer ${getStoredToken() ?? ""}`;
const hdrs = () => ({ "Content-Type": "application/json", Authorization: tok() });

// ── Types ─────────────────────────────────────────────────────────────────────
interface Risk {
  id: number;
  risk_id: string;
  category: string;
  description: string;
  business_impact: string | null;
  likelihood: number;
  impact: number;
  inherentRisk: number;
  existing_controls: string | null;
  control_effectiveness: string;
  residual_likelihood: number;
  residual_impact: number;
  residualRisk: number;
  risk_owner: string | null;
  risk_treatment: string;
  review_frequency: string;
  supporting_evidence: string | null;
  deployment_context: string | null;
  status: string;
  last_reviewed_at: string | null;
  created_at: string;
}

// ── Constants ─────────────────────────────────────────────────────────────────
const CATEGORIES = [
  "Bias & Discrimination", "Hallucination", "Prompt Injection",
  "Sensitive Data Leakage", "Model Drift", "Lack of Explainability",
  "Unauthorized AI Access", "Third-Party AI Risk",
  "Regulatory Non-Compliance", "AI Incident Response",
  "CMMC Practice Gap", "Cryptographic Exposure", "Insider Threat",
  "Configuration Drift", "Physical / Cloud Infrastructure",
  "Supply Chain Compromise", "GP Software Installation", "Other",
];
const TREATMENTS = ["Accept", "Mitigate", "Transfer", "Avoid"];
const EFFECTIVENESS = ["High", "Medium", "Low"];
const FREQUENCIES = ["Monthly", "Quarterly", "Annually"];
const STATUSES = ["Open", "In Review", "Closed"];

const CAT_COLOR: Record<string, string> = {
  "Bias & Discrimination": "bg-purple-500/15 text-purple-300 border-purple-500/30",
  "Hallucination": "bg-amber-500/15 text-amber-300 border-amber-500/30",
  "Prompt Injection": "bg-red-500/15 text-red-300 border-red-500/30",
  "Sensitive Data Leakage": "bg-rose-500/15 text-rose-300 border-rose-500/30",
  "Model Drift": "bg-sky-500/15 text-sky-300 border-sky-500/30",
  "Lack of Explainability": "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
  "Unauthorized AI Access": "bg-orange-500/15 text-orange-300 border-orange-500/30",
  "Third-Party AI Risk": "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
  "Regulatory Non-Compliance": "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  "AI Incident Response": "bg-yellow-500/15 text-yellow-300 border-yellow-500/30",
  "CMMC Practice Gap": "bg-violet-500/15 text-violet-300 border-violet-500/30",
  "Cryptographic Exposure": "bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30",
  "Insider Threat": "bg-pink-500/15 text-pink-300 border-pink-500/30",
  "Configuration Drift": "bg-teal-500/15 text-teal-300 border-teal-500/30",
  "Physical / Cloud Infrastructure": "bg-blue-500/15 text-blue-300 border-blue-500/30",
  "Supply Chain Compromise": "bg-lime-500/15 text-lime-300 border-lime-500/30",
  "GP Software Installation": "bg-green-500/15 text-green-300 border-green-500/30",
  "Other": "bg-zinc-500/15 text-zinc-300 border-zinc-500/30",
};

const TREAT_COLOR: Record<string, string> = {
  Accept: "bg-zinc-700 text-zinc-300",
  Mitigate: "bg-sky-900/60 text-sky-300",
  Transfer: "bg-indigo-900/60 text-indigo-300",
  Avoid: "bg-orange-900/60 text-orange-300",
};

const STATUS_COLOR: Record<string, string> = {
  Open: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  "In Review": "bg-sky-500/15 text-sky-300 border-sky-500/30",
  Closed: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
};

const CTX_COLOR: Record<string, string> = {
  "Data Center":          "bg-blue-500/15 text-blue-300 border-blue-500/30",
  "Business Operations":  "bg-violet-500/15 text-violet-300 border-violet-500/30",
  "Home & SMB":           "bg-teal-500/15 text-teal-300 border-teal-500/30",
};

function riskLevel(score: number): { label: string; cls: string; cell: string } {
  if (score >= 15) return { label: "Critical", cls: "text-red-400 font-bold", cell: "bg-red-500/40 border-red-500/50" };
  if (score >= 10) return { label: "High",     cls: "text-orange-400 font-bold", cell: "bg-orange-500/40 border-orange-500/50" };
  if (score >= 5)  return { label: "Medium",   cls: "text-amber-400", cell: "bg-amber-500/25 border-amber-500/40" };
  return              { label: "Low",      cls: "text-emerald-400", cell: "bg-emerald-500/15 border-emerald-500/30" };
}

// ── Heatmap ───────────────────────────────────────────────────────────────────
function Heatmap({ risks, onFilter }: { risks: Risk[]; onFilter: (l: number, i: number) => void }) {
  const counts: Record<string, number> = {};
  for (const r of risks) counts[`${r.likelihood}_${r.impact}`] = (counts[`${r.likelihood}_${r.impact}`] ?? 0) + 1;

  return (
    <Card className="bg-zinc-900/60 border-zinc-800">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-400" />
          Inherent Risk Heatmap
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-1">
          <div className="flex items-center gap-1">
            <div className="w-16 text-[9px] font-mono uppercase text-muted-foreground/60 text-right pr-1">Impact →</div>
            {[1,2,3,4,5].map(i => (
              <div key={i} className="flex-1 text-center text-[9px] font-mono text-muted-foreground/60">{i}</div>
            ))}
          </div>
          {[5,4,3,2,1].map(l => (
            <div key={l} className="flex items-center gap-1">
              <div className="w-16 text-[9px] font-mono text-muted-foreground/60 text-right pr-1">L={l}</div>
              {[1,2,3,4,5].map(i => {
                const score = l * i;
                const { cell } = riskLevel(score);
                const cnt = counts[`${l}_${i}`] ?? 0;
                return (
                  <button
                    key={i}
                    onClick={() => cnt > 0 && onFilter(l, i)}
                    className={`flex-1 h-8 rounded border text-[10px] font-bold transition-all ${cell} ${cnt > 0 ? "cursor-pointer hover:scale-105" : "opacity-40 cursor-default"}`}
                  >
                    {cnt > 0 ? cnt : ""}
                  </button>
                );
              })}
            </div>
          ))}
          <div className="flex gap-3 mt-2 text-[9px] font-mono text-muted-foreground/60">
            {[["Low","bg-emerald-500/30"],["Medium","bg-amber-500/30"],["High","bg-orange-500/30"],["Critical","bg-red-500/30"]].map(([l,c]) => (
              <span key={l} className="flex items-center gap-1"><span className={`w-2.5 h-2.5 rounded-sm border ${c}`} />{l}</span>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Risk Form (reused in Add + Edit modal) ────────────────────────────────────
interface RiskFormState {
  category: string; description: string; businessImpact: string;
  likelihood: string; impact: string; existingControls: string;
  controlEffectiveness: string; residualLikelihood: string; residualImpact: string;
  riskOwner: string; riskTreatment: string; reviewFrequency: string;
  supportingEvidence: string; deploymentContext: string; status: string;
}

const DEPLOYMENT_CONTEXTS = ["Data Center", "Business Operations", "Home & SMB"];

const BLANK: RiskFormState = {
  category: "Bias & Discrimination", description: "", businessImpact: "",
  likelihood: "3", impact: "3", existingControls: "",
  controlEffectiveness: "Medium", residualLikelihood: "2", residualImpact: "2",
  riskOwner: "", riskTreatment: "Mitigate", reviewFrequency: "Quarterly",
  supportingEvidence: "", deploymentContext: "", status: "Open",
};

function toFormState(r: Risk): RiskFormState {
  return {
    category: r.category, description: r.description,
    businessImpact: r.business_impact ?? "", likelihood: String(r.likelihood),
    impact: String(r.impact), existingControls: r.existing_controls ?? "",
    controlEffectiveness: r.control_effectiveness,
    residualLikelihood: String(r.residual_likelihood),
    residualImpact: String(r.residual_impact), riskOwner: r.risk_owner ?? "",
    riskTreatment: r.risk_treatment, reviewFrequency: r.review_frequency,
    supportingEvidence: r.supporting_evidence ?? "",
    deploymentContext: r.deployment_context ?? "", status: r.status,
  };
}

// ── Main Page ────────────────────────────────────────────────────────────────
export default function AiRiskRegister() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Risk | null>(null);
  const [form, setForm] = useState<RiskFormState>(BLANK);
  const [filterCat, setFilterCat] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterTreatment, setFilterTreatment] = useState("all");
  const [filterContext, setFilterContext] = useState("all");
  const [filterCell, setFilterCell] = useState<{l:number;i:number}|null>(null);
  const [sortKey, setSortKey] = useState<"inherentRisk"|"residualRisk"|"risk_id">("risk_id");
  const [sortAsc, setSortAsc] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [seedingGp, setSeedingGp] = useState(false);
  const [delConfirm, setDelConfirm] = useState<Risk | null>(null);

  const { data: risks = [], isLoading, error } = useQuery<Risk[]>({
    queryKey: ["ai-risk-register"],
    queryFn: async () => {
      const r = await fetch(API(), { headers: { Authorization: tok() } });
      if (!r.ok) throw new Error("fetch_failed");
      return r.json();
    },
    retry: false,
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: any) => {
      const isEdit = !!editing;
      const url = isEdit ? `${API()}/${editing!.id}` : API();
      const r = await fetch(url, { method: isEdit ? "PUT" : "POST", headers: hdrs(), body: JSON.stringify(payload) });
      if (!r.ok) throw new Error(await r.text());
      return r.json();
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["ai-risk-register"] }); setModalOpen(false); toast({ title: editing ? "Risk updated" : "Risk added" }); },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const r = await fetch(`${API()}/${id}`, { method: "DELETE", headers: { Authorization: tok() } });
      if (!r.ok) throw new Error(await r.text());
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["ai-risk-register"] }); setDelConfirm(null); toast({ title: "Risk removed" }); },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  async function handleSeed() {
    setSeeding(true);
    try {
      const r = await fetch(`${API()}/seed`, { method: "POST", headers: { Authorization: tok() } });
      const body = await r.json();
      if (!r.ok) { toast({ title: "Cannot seed", description: body.error, variant: "destructive" }); return; }
      qc.invalidateQueries({ queryKey: ["ai-risk-register"] });
      toast({ title: `Loaded ${body.seeded} starter AI risks` });
    } finally { setSeeding(false); }
  }

  async function handleSeedGp() {
    setSeedingGp(true);
    try {
      const r = await fetch(`${API()}/seed-gp`, { method: "POST", headers: { Authorization: tok() } });
      const body = await r.json();
      if (!r.ok) { toast({ title: "Cannot load GP risks", description: body.error, variant: "destructive" }); return; }
      qc.invalidateQueries({ queryKey: ["ai-risk-register"] });
      toast({ title: `Loaded ${body.seeded} GP installation risks` });
    } finally { setSeedingGp(false); }
  }

  function openAdd() { setEditing(null); setForm(BLANK); setModalOpen(true); }
  function openEdit(r: Risk) { setEditing(r); setForm(toFormState(r)); setModalOpen(true); }

  function handleSubmit() {
    if (!form.description.trim() || !form.category) return;
    saveMutation.mutate({
      category: form.category, description: form.description.trim(),
      businessImpact: form.businessImpact.trim() || null,
      likelihood: parseInt(form.likelihood), impact: parseInt(form.impact),
      existingControls: form.existingControls.trim() || null,
      controlEffectiveness: form.controlEffectiveness,
      residualLikelihood: parseInt(form.residualLikelihood),
      residualImpact: parseInt(form.residualImpact),
      riskOwner: form.riskOwner.trim() || null,
      riskTreatment: form.riskTreatment, reviewFrequency: form.reviewFrequency,
      supportingEvidence: form.supportingEvidence.trim() || null,
      deploymentContext: form.deploymentContext || null,
      status: form.status,
    });
  }

  function toggleSort(key: typeof sortKey) {
    if (sortKey === key) setSortAsc(a => !a);
    else { setSortKey(key); setSortAsc(false); }
  }

  const filtered = useMemo(() => {
    let list = [...risks];
    if (filterCat !== "all") list = list.filter(r => r.category === filterCat);
    if (filterStatus !== "all") list = list.filter(r => r.status === filterStatus);
    if (filterTreatment !== "all") list = list.filter(r => r.risk_treatment === filterTreatment);
    if (filterContext !== "all") list = list.filter(r => r.deployment_context === filterContext);
    if (filterCell) list = list.filter(r => r.likelihood === filterCell.l && r.impact === filterCell.i);
    list.sort((a, b) => {
      const av = a[sortKey] ?? 0;
      const bv = b[sortKey] ?? 0;
      return sortAsc ? (av < bv ? -1 : 1) : (av > bv ? -1 : 1);
    });
    return list;
  }, [risks, filterCat, filterStatus, filterTreatment, filterContext, filterCell, sortKey, sortAsc]);

  const totalOpen = risks.filter(r => r.status === "Open").length;
  const highCrit  = risks.filter(r => r.inherentRisk >= 10).length;
  const avgResidual = risks.length ? Math.round(risks.reduce((s, r) => s + r.residualRisk, 0) / risks.length) : 0;

  function SortIcon({ k }: { k: typeof sortKey }) {
    if (sortKey !== k) return <ChevronUp className="w-3 h-3 opacity-25" />;
    return sortAsc ? <ChevronUp className="w-3 h-3 text-primary" /> : <ChevronDown className="w-3 h-3 text-primary" />;
  }

  function f(v: string, s: string) { return v === s; }

  const formField = (key: keyof RiskFormState) => ({
    value: form[key] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm(p => ({ ...p, [key]: e.target.value })),
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <ShieldAlert className="w-5 h-5 text-amber-400" />
            <h1 className="text-xl font-bold tracking-tight">AI Risk Register</h1>
            <Badge variant="outline" className="text-[9px] font-mono uppercase tracking-widest border-amber-500/40 text-amber-400">
              ISO 42001 · NIST AI RMF · EU AI Act
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground max-w-2xl">
            A living management artifact — not a document created for an audit. Every risk is assigned, monitored, and periodically reviewed.
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {risks.length === 0 && (
            <Button variant="outline" size="sm" onClick={handleSeed} disabled={seeding} className="text-xs font-mono uppercase tracking-widest border-amber-500/40 text-amber-400 hover:bg-amber-500/10">
              {seeding ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <BookOpen className="w-3 h-3 mr-1" />}
              Load 10 Starter Risks
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={handleSeedGp} disabled={seedingGp} className="text-xs font-mono uppercase tracking-widest border-green-500/40 text-green-400 hover:bg-green-500/10">
            {seedingGp ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Download className="w-3 h-3 mr-1" />}
            Load GP Install Risks
          </Button>
          <Button size="sm" onClick={openAdd} className="text-xs font-mono uppercase tracking-widest">
            <Plus className="w-3 h-3 mr-1" /> Add Risk
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { icon: ClipboardList, label: "Total Risks", val: risks.length, color: "text-primary" },
          { icon: AlertTriangle, label: "Open Risks", val: totalOpen, color: "text-amber-400" },
          { icon: ShieldAlert, label: "High / Critical", val: highCrit, color: "text-red-400" },
          { icon: CheckCircle2, label: "Avg Residual Risk", val: `${avgResidual}/25`, color: "text-emerald-400" },
        ].map(({ icon: Icon, label, val, color }) => (
          <Card key={label} className="bg-zinc-900/60 border-zinc-800">
            <CardContent className="pt-4 pb-3">
              <div className="flex items-center gap-2">
                <Icon className={`w-4 h-4 ${color}`} />
                <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">{label}</span>
              </div>
              <div className={`text-2xl font-bold mt-1 ${color}`}>{val}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-16 text-muted-foreground gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading risk register…
        </div>
      )}

      {!isLoading && risks.length === 0 && (
        <Card className="bg-zinc-900/60 border-zinc-800 border-dashed">
          <CardContent className="py-12 text-center space-y-3">
            <ShieldAlert className="w-10 h-10 text-amber-400/40 mx-auto" />
            <p className="text-muted-foreground font-mono text-sm">No AI risks registered yet.</p>
            <p className="text-muted-foreground/60 text-xs max-w-md mx-auto">
              An AI risk that is not assigned, monitored, and periodically reviewed will eventually become an incident.
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <Button variant="outline" size="sm" onClick={handleSeed} disabled={seeding} className="font-mono text-xs border-amber-500/40 text-amber-400 hover:bg-amber-500/10">
                {seeding ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <BookOpen className="w-3 h-3 mr-1" />}
                Load 10 Common AI Risks
              </Button>
              <Button size="sm" onClick={openAdd} className="font-mono text-xs">
                <Plus className="w-3 h-3 mr-1" /> Add First Risk
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {!isLoading && risks.length > 0 && (
        <>
          {/* Heatmap + Filters row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Heatmap risks={risks} onFilter={(l, i) => setFilterCell(prev => prev?.l===l && prev?.i===i ? null : {l,i})} />
            <Card className="bg-zinc-900/60 border-zinc-800 lg:col-span-2">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">Filters</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1 block">Category</Label>
                  <Select value={filterCat} onValueChange={setFilterCat}>
                    <SelectTrigger className="h-8 text-xs bg-zinc-900 border-zinc-700"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Categories</SelectItem>
                      {CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1 block">Status</Label>
                  <Select value={filterStatus} onValueChange={setFilterStatus}>
                    <SelectTrigger className="h-8 text-xs bg-zinc-900 border-zinc-700"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Statuses</SelectItem>
                      {STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1 block">Treatment</Label>
                  <Select value={filterTreatment} onValueChange={setFilterTreatment}>
                    <SelectTrigger className="h-8 text-xs bg-zinc-900 border-zinc-700"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Treatments</SelectItem>
                      {TREATMENTS.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1 block">Context</Label>
                  <Select value={filterContext} onValueChange={setFilterContext}>
                    <SelectTrigger className="h-8 text-xs bg-zinc-900 border-zinc-700"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Contexts</SelectItem>
                      {DEPLOYMENT_CONTEXTS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                {filterCell && (
                  <div className="sm:col-span-2 lg:col-span-4 flex items-center gap-2 text-xs font-mono text-amber-400">
                    <span>Filtered: Likelihood={filterCell.l} × Impact={filterCell.i} (score {filterCell.l*filterCell.i})</span>
                    <button onClick={() => setFilterCell(null)} className="underline text-muted-foreground hover:text-foreground">Clear</button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Table */}
          <Card className="bg-zinc-900/60 border-zinc-800">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-zinc-800 text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                      <th className="text-left px-3 py-2 cursor-pointer hover:text-foreground" onClick={() => toggleSort("risk_id")}>
                        <span className="flex items-center gap-1">ID <SortIcon k="risk_id" /></span>
                      </th>
                      <th className="text-left px-3 py-2">Category</th>
                      <th className="text-left px-3 py-2 min-w-[200px]">Description</th>
                      <th className="text-left px-3 py-2">Owner</th>
                      <th className="text-left px-3 py-2 cursor-pointer hover:text-foreground" onClick={() => toggleSort("inherentRisk")}>
                        <span className="flex items-center gap-1">Inherent <SortIcon k="inherentRisk" /></span>
                      </th>
                      <th className="text-left px-3 py-2">Controls</th>
                      <th className="text-left px-3 py-2 cursor-pointer hover:text-foreground" onClick={() => toggleSort("residualRisk")}>
                        <span className="flex items-center gap-1">Residual <SortIcon k="residualRisk" /></span>
                      </th>
                      <th className="text-left px-3 py-2">Treatment</th>
                      <th className="text-left px-3 py-2">Status</th>
                      <th className="text-left px-3 py-2">Context</th>
                      <th className="text-left px-3 py-2">Review</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(r => {
                      const ih = riskLevel(r.inherentRisk);
                      const rs = riskLevel(r.residualRisk);
                      return (
                        <tr key={r.id} className="border-b border-zinc-800/60 hover:bg-zinc-800/30 transition-colors">
                          <td className="px-3 py-2.5 font-mono text-muted-foreground whitespace-nowrap">{r.risk_id}</td>
                          <td className="px-3 py-2.5">
                            <Badge variant="outline" className={`text-[9px] font-mono whitespace-nowrap ${CAT_COLOR[r.category] ?? CAT_COLOR["Other"]}`}>
                              {r.category}
                            </Badge>
                          </td>
                          <td className="px-3 py-2.5 max-w-[260px]">
                            <p className="line-clamp-2 text-foreground/80">{r.description}</p>
                          </td>
                          <td className="px-3 py-2.5 text-muted-foreground whitespace-nowrap">{r.risk_owner ?? "—"}</td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <span className={`font-mono font-bold ${ih.cls}`}>{r.inherentRisk}</span>
                            <span className="text-muted-foreground/50 font-mono text-[9px] ml-1">{ih.label}</span>
                          </td>
                          <td className="px-3 py-2.5">
                            <Badge className={`text-[9px] font-mono ${r.control_effectiveness === "High" ? "bg-emerald-900/60 text-emerald-300" : r.control_effectiveness === "Medium" ? "bg-amber-900/60 text-amber-300" : "bg-red-900/60 text-red-300"}`}>
                              {r.control_effectiveness}
                            </Badge>
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <span className={`font-mono font-bold ${rs.cls}`}>{r.residualRisk}</span>
                            <span className="text-muted-foreground/50 font-mono text-[9px] ml-1">{rs.label}</span>
                          </td>
                          <td className="px-3 py-2.5">
                            <Badge className={`text-[9px] font-mono ${TREAT_COLOR[r.risk_treatment] ?? ""}`}>{r.risk_treatment}</Badge>
                          </td>
                          <td className="px-3 py-2.5">
                            <Badge variant="outline" className={`text-[9px] font-mono ${STATUS_COLOR[r.status] ?? ""}`}>{r.status}</Badge>
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {r.deployment_context
                              ? <Badge variant="outline" className={`text-[9px] font-mono whitespace-nowrap ${CTX_COLOR[r.deployment_context] ?? "bg-zinc-500/15 text-zinc-300 border-zinc-500/30"}`}>{r.deployment_context}</Badge>
                              : <span className="text-muted-foreground/30 font-mono text-[10px]">—</span>}
                          </td>
                          <td className="px-3 py-2.5 text-muted-foreground whitespace-nowrap">
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3" /> {r.review_frequency}
                            </span>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-1">
                              <button onClick={() => openEdit(r)} className="p-1 rounded hover:bg-zinc-700 text-muted-foreground hover:text-foreground transition-colors">
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button onClick={() => setDelConfirm(r)} className="p-1 rounded hover:bg-red-900/40 text-muted-foreground hover:text-red-400 transition-colors">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {filtered.length === 0 && (
                      <tr><td colSpan={12} className="px-3 py-8 text-center text-muted-foreground text-sm">No risks match the current filters.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Legend */}
          <div className="flex flex-wrap gap-4 text-[10px] font-mono text-muted-foreground/60">
            <span className="font-semibold text-muted-foreground">Inherent = Likelihood × Impact</span>
            {[["Low","text-emerald-400","1–4"],["Medium","text-amber-400","5–9"],["High","text-orange-400","10–14"],["Critical","text-red-400","15–25"]].map(([l,c,r]) => (
              <span key={l} className="flex items-center gap-1"><span className={`w-2 h-2 rounded-full ${c.replace("text","bg")}/60`} /><span className={c}>{l}</span> ({r})</span>
            ))}
          </div>
        </>
      )}

      {/* Add / Edit Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-zinc-950 border-zinc-800">
          <DialogHeader>
            <DialogTitle className="font-mono uppercase tracking-widest text-sm">
              {editing ? `Edit ${editing.risk_id}` : "Add AI Risk"}
            </DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-2">
            <div className="sm:col-span-2">
              <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Risk Category *</Label>
              <Select value={form.category} onValueChange={v => setForm(p => ({ ...p, category: v }))}>
                <SelectTrigger className="mt-1 bg-zinc-900 border-zinc-700"><SelectValue /></SelectTrigger>
                <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Risk Description *</Label>
              <Textarea {...formField("description")} rows={3} placeholder="Describe the risk clearly and specifically…" className="mt-1 bg-zinc-900 border-zinc-700 text-sm resize-none" />
            </div>
            <div className="sm:col-span-2">
              <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Business Impact</Label>
              <Textarea {...formField("businessImpact")} rows={2} placeholder="Financial, regulatory, reputational, operational consequences…" className="mt-1 bg-zinc-900 border-zinc-700 text-sm resize-none" />
            </div>
            <div>
              <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Likelihood (1–5)</Label>
              <Select value={form.likelihood} onValueChange={v => setForm(p => ({ ...p, likelihood: v }))}>
                <SelectTrigger className="mt-1 bg-zinc-900 border-zinc-700"><SelectValue /></SelectTrigger>
                <SelectContent>{[1,2,3,4,5].map(n => <SelectItem key={n} value={String(n)}>{n} — {["Rare","Unlikely","Possible","Likely","Almost Certain"][n-1]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Impact (1–5)</Label>
              <Select value={form.impact} onValueChange={v => setForm(p => ({ ...p, impact: v }))}>
                <SelectTrigger className="mt-1 bg-zinc-900 border-zinc-700"><SelectValue /></SelectTrigger>
                <SelectContent>{[1,2,3,4,5].map(n => <SelectItem key={n} value={String(n)}>{n} — {["Negligible","Minor","Moderate","Major","Catastrophic"][n-1]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2 bg-zinc-900/40 rounded-lg p-3 border border-zinc-800 text-xs font-mono">
              Inherent Risk = {parseInt(form.likelihood)} × {parseInt(form.impact)} = <span className={`font-bold ${riskLevel(parseInt(form.likelihood)*parseInt(form.impact)).cls}`}>{parseInt(form.likelihood)*parseInt(form.impact)} ({riskLevel(parseInt(form.likelihood)*parseInt(form.impact)).label})</span>
            </div>
            <div className="sm:col-span-2">
              <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Existing Controls</Label>
              <Textarea {...formField("existingControls")} rows={2} placeholder="Current controls in place…" className="mt-1 bg-zinc-900 border-zinc-700 text-sm resize-none" />
            </div>
            <div>
              <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Control Effectiveness</Label>
              <Select value={form.controlEffectiveness} onValueChange={v => setForm(p => ({ ...p, controlEffectiveness: v }))}>
                <SelectTrigger className="mt-1 bg-zinc-900 border-zinc-700"><SelectValue /></SelectTrigger>
                <SelectContent>{EFFECTIVENESS.map(e => <SelectItem key={e} value={e}>{e}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Risk Treatment</Label>
              <Select value={form.riskTreatment} onValueChange={v => setForm(p => ({ ...p, riskTreatment: v }))}>
                <SelectTrigger className="mt-1 bg-zinc-900 border-zinc-700"><SelectValue /></SelectTrigger>
                <SelectContent>{TREATMENTS.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Residual Likelihood (1–5)</Label>
              <Select value={form.residualLikelihood} onValueChange={v => setForm(p => ({ ...p, residualLikelihood: v }))}>
                <SelectTrigger className="mt-1 bg-zinc-900 border-zinc-700"><SelectValue /></SelectTrigger>
                <SelectContent>{[1,2,3,4,5].map(n => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Residual Impact (1–5)</Label>
              <Select value={form.residualImpact} onValueChange={v => setForm(p => ({ ...p, residualImpact: v }))}>
                <SelectTrigger className="mt-1 bg-zinc-900 border-zinc-700"><SelectValue /></SelectTrigger>
                <SelectContent>{[1,2,3,4,5].map(n => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2 bg-zinc-900/40 rounded-lg p-3 border border-zinc-800 text-xs font-mono">
              Residual Risk = {parseInt(form.residualLikelihood)} × {parseInt(form.residualImpact)} = <span className={`font-bold ${riskLevel(parseInt(form.residualLikelihood)*parseInt(form.residualImpact)).cls}`}>{parseInt(form.residualLikelihood)*parseInt(form.residualImpact)} ({riskLevel(parseInt(form.residualLikelihood)*parseInt(form.residualImpact)).label})</span>
            </div>
            <div>
              <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Risk Owner</Label>
              <Input {...formField("riskOwner")} placeholder="e.g. CISO, AI Ethics Lead" className="mt-1 bg-zinc-900 border-zinc-700 text-sm" />
            </div>
            <div>
              <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Review Frequency</Label>
              <Select value={form.reviewFrequency} onValueChange={v => setForm(p => ({ ...p, reviewFrequency: v }))}>
                <SelectTrigger className="mt-1 bg-zinc-900 border-zinc-700"><SelectValue /></SelectTrigger>
                <SelectContent>{FREQUENCIES.map(f => <SelectItem key={f} value={f}>{f}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Status</Label>
              <Select value={form.status} onValueChange={v => setForm(p => ({ ...p, status: v }))}>
                <SelectTrigger className="mt-1 bg-zinc-900 border-zinc-700"><SelectValue /></SelectTrigger>
                <SelectContent>{STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Deployment Context</Label>
              <Select value={form.deploymentContext} onValueChange={v => setForm(p => ({ ...p, deploymentContext: v === "general" ? "" : v }))}>
                <SelectTrigger className="mt-1 bg-zinc-900 border-zinc-700"><SelectValue placeholder="General (no specific context)" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="general">General</SelectItem>
                  {DEPLOYMENT_CONTEXTS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Supporting Evidence</Label>
              <Textarea {...formField("supportingEvidence")} rows={2} placeholder="Policy docs, test reports, audit findings, tool outputs…" className="mt-1 bg-zinc-900 border-zinc-700 text-sm resize-none" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)} className="font-mono text-xs">Cancel</Button>
            <Button onClick={handleSubmit} disabled={saveMutation.isPending || !form.description.trim()} className="font-mono text-xs">
              {saveMutation.isPending ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : null}
              {editing ? "Save Changes" : "Add Risk"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <Dialog open={!!delConfirm} onOpenChange={o => !o && setDelConfirm(null)}>
        <DialogContent className="max-w-sm bg-zinc-950 border-zinc-800">
          <DialogHeader>
            <DialogTitle className="font-mono uppercase tracking-widest text-sm text-red-400">Remove Risk?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Remove <span className="font-mono text-foreground">{delConfirm?.risk_id}</span> — {delConfirm?.category}? This cannot be undone.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDelConfirm(null)} className="font-mono text-xs">Cancel</Button>
            <Button variant="destructive" onClick={() => delConfirm && deleteMutation.mutate(delConfirm.id)} disabled={deleteMutation.isPending} className="font-mono text-xs">
              {deleteMutation.isPending ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : null}Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
