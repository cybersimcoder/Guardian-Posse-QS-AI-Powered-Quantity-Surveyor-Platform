import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/react";
import { API_BASE } from "@/lib/api";
import { AIGovAmbient } from "@/components/AIGovAmbient";
import { VerticalSectorHero } from "@/components/VerticalSectorHero";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import {
  AlertTriangle, Plus, Pencil, Trash2, ShieldAlert, ClipboardList,
  CheckCircle2, Loader2, ChevronUp, ChevronDown, BookOpen,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const API_URL = () => `${API_BASE}ai-risk-register`;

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
  status: string;
  last_reviewed_at: string | null;
  created_at: string;
}

const CATEGORIES = [
  "Bias & Discrimination", "Hallucination", "Prompt Injection",
  "Sensitive Data Leakage", "Model Drift", "Lack of Explainability",
  "Unauthorized AI Access", "Third-Party AI Risk",
  "Regulatory Non-Compliance", "AI Incident Response",
  "CMMC Practice Gap", "Cryptographic Exposure", "Supply Chain Compromise",
  "Insider Threat", "Configuration Drift", "Physical / Cloud Infrastructure",
  "Other",
];
const TREATMENTS   = ["Accept", "Mitigate", "Transfer", "Avoid"];
const EFFECTIVENESS = ["High", "Medium", "Low"];
const FREQUENCIES  = ["Monthly", "Quarterly", "Annually"];
const STATUSES     = ["Open", "In Review", "Closed"];

const CAT_COLOR: Record<string, string> = {
  "Bias & Discrimination":          "bg-purple-500/15 text-purple-300 border-purple-500/30",
  "Hallucination":                  "bg-amber-500/15 text-amber-300 border-amber-500/30",
  "Prompt Injection":               "bg-red-500/15 text-red-300 border-red-500/30",
  "Sensitive Data Leakage":         "bg-rose-500/15 text-rose-300 border-rose-500/30",
  "Model Drift":                    "bg-sky-500/15 text-sky-300 border-sky-500/30",
  "Lack of Explainability":         "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
  "Unauthorized AI Access":         "bg-orange-500/15 text-orange-300 border-orange-500/30",
  "Third-Party AI Risk":            "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
  "Regulatory Non-Compliance":      "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  "AI Incident Response":           "bg-yellow-500/15 text-yellow-300 border-yellow-500/30",
  "CMMC Practice Gap":              "bg-blue-500/15 text-blue-300 border-blue-500/30",
  "Cryptographic Exposure":         "bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30",
  "Supply Chain Compromise":        "bg-teal-500/15 text-teal-300 border-teal-500/30",
  "Insider Threat":                 "bg-pink-500/15 text-pink-300 border-pink-500/30",
  "Configuration Drift":            "bg-violet-500/15 text-violet-300 border-violet-500/30",
  "Physical / Cloud Infrastructure":"bg-slate-500/15 text-slate-300 border-slate-500/30",
  "Other":                          "bg-zinc-500/15 text-zinc-300 border-zinc-500/30",
};

const TREAT_COLOR: Record<string, string> = {
  Accept:   "bg-zinc-700 text-zinc-300",
  Mitigate: "bg-sky-900/60 text-sky-300",
  Transfer: "bg-indigo-900/60 text-indigo-300",
  Avoid:    "bg-orange-900/60 text-orange-300",
};

const STATUS_COLOR: Record<string, string> = {
  Open:       "bg-amber-500/15 text-amber-300 border-amber-500/30",
  "In Review":"bg-sky-500/15 text-sky-300 border-sky-500/30",
  Closed:     "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
};

function riskLevel(score: number): { label: string; cls: string; cell: string } {
  if (score >= 15) return { label: "Critical", cls: "text-red-400 font-bold",    cell: "bg-red-500/40 border-red-500/50" };
  if (score >= 10) return { label: "High",     cls: "text-orange-400 font-bold", cell: "bg-orange-500/40 border-orange-500/50" };
  if (score >= 5)  return { label: "Medium",   cls: "text-amber-400",            cell: "bg-amber-500/25 border-amber-500/40" };
  return               { label: "Low",      cls: "text-emerald-400",          cell: "bg-emerald-500/15 border-emerald-500/30" };
}

function Heatmap({ risks, onFilter }: { risks: Risk[]; onFilter: (l: number, i: number) => void }) {
  const counts: Record<string, number> = {};
  for (const r of risks) counts[`${r.likelihood}_${r.impact}`] = (counts[`${r.likelihood}_${r.impact}`] ?? 0) + 1;
  return (
    <Card className="bg-zinc-900/60 border-zinc-800">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-400" /> Inherent Risk Heatmap
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-1">
          <div className="flex items-center gap-1">
            <div className="w-16 text-[13px] font-mono uppercase text-muted-foreground/60 text-right pr-1">Impact →</div>
            {[1,2,3,4,5].map(i => <div key={i} className="flex-1 text-center text-[13px] font-mono text-muted-foreground/60">{i}</div>)}
          </div>
          {[5,4,3,2,1].map(l => (
            <div key={l} className="flex items-center gap-1">
              <div className="w-16 text-[13px] font-mono text-muted-foreground/60 text-right pr-1">L={l}</div>
              {[1,2,3,4,5].map(i => {
                const score = l * i;
                const { cell } = riskLevel(score);
                const cnt = counts[`${l}_${i}`] ?? 0;
                return (
                  <button key={i} onClick={() => cnt > 0 && onFilter(l, i)}
                    className={`flex-1 h-8 rounded border text-[13px] font-bold transition-all ${cell} ${cnt > 0 ? "cursor-pointer hover:scale-105" : "opacity-40 cursor-default"}`}>
                    {cnt > 0 ? cnt : ""}
                  </button>
                );
              })}
            </div>
          ))}
          <div className="flex gap-3 mt-2 text-[13px] font-mono text-muted-foreground/60">
            {(["Low","bg-emerald-500/30"],["Medium","bg-amber-500/30"],["High","bg-orange-500/30"],["Critical","bg-red-500/30"]) &&
              [["Low","bg-emerald-500/30"],["Medium","bg-amber-500/30"],["High","bg-orange-500/30"],["Critical","bg-red-500/30"]].map(([l,c]) => (
                <span key={l} className="flex items-center gap-1">
                  <span className={`w-2.5 h-2.5 rounded-sm border ${c}`} />{l}
                </span>
              ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

interface RiskFormState {
  category: string; description: string; businessImpact: string;
  likelihood: string; impact: string; existingControls: string;
  controlEffectiveness: string; residualLikelihood: string; residualImpact: string;
  riskOwner: string; riskTreatment: string; reviewFrequency: string;
  supportingEvidence: string; status: string;
}

const BLANK: RiskFormState = {
  category: "Bias & Discrimination", description: "", businessImpact: "",
  likelihood: "3", impact: "3", existingControls: "",
  controlEffectiveness: "Medium", residualLikelihood: "2", residualImpact: "2",
  riskOwner: "", riskTreatment: "Mitigate", reviewFrequency: "Quarterly",
  supportingEvidence: "", status: "Open",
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
    supportingEvidence: r.supporting_evidence ?? "", status: r.status,
  };
}

export default function RiskRegister() {
  const qc = useQueryClient();
  const { getToken } = useAuth();
  const { toast } = useToast();
  const [modalOpen,       setModalOpen]       = useState(false);
  const [editing,         setEditing]         = useState<Risk | null>(null);
  const [form,            setForm]            = useState<RiskFormState>(BLANK);
  const [filterCat,       setFilterCat]       = useState("all");
  const [filterStatus,    setFilterStatus]    = useState("all");
  const [filterTreatment, setFilterTreatment] = useState("all");
  const [filterCell,      setFilterCell]      = useState<{ l: number; i: number } | null>(null);
  const [sortKey,         setSortKey]         = useState<"inherentRisk" | "residualRisk" | "risk_id">("risk_id");
  const [sortAsc,         setSortAsc]         = useState(true);
  const [seeding,         setSeeding]         = useState(false);
  const [delConfirm,      setDelConfirm]      = useState<Risk | null>(null);

  const authHdr = async () => {
    const token = await getToken();
    return token ? { "Authorization": `Bearer ${token}` } : {};
  };
  const hdrs = async () => ({ ...(await authHdr()), "Content-Type": "application/json" });

  const { data: risks = [], isLoading } = useQuery<Risk[]>({
    queryKey: ["ai-risk-register"],
    queryFn: async () => {
      const r = await fetch(API_URL(), { headers: await authHdr() });
      if (!r.ok) throw new Error("fetch_failed");
      return r.json();
    },
    retry: false,
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: unknown) => {
      const isEdit = !!editing;
      const url = isEdit ? `${API_URL()}/${editing!.id}` : API_URL();
      const r = await fetch(url, { method: isEdit ? "PUT" : "POST", headers: await hdrs(), body: JSON.stringify(payload) });
      if (!r.ok) throw new Error(await r.text());
      return r.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ai-risk-register"] });
      setModalOpen(false);
      toast({ title: editing ? "Risk updated" : "Risk added" });
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const r = await fetch(`${API_URL()}/${id}`, { method: "DELETE", headers: await authHdr() });
      if (!r.ok) throw new Error(await r.text());
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ai-risk-register"] });
      setDelConfirm(null);
      toast({ title: "Risk removed" });
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  async function handleSeed() {
    setSeeding(true);
    try {
      const r = await fetch(`${API_URL()}/seed`, { method: "POST", headers: await authHdr() });
      const body = await r.json();
      if (!r.ok) { toast({ title: "Cannot seed", description: body.error, variant: "destructive" }); return; }
      qc.invalidateQueries({ queryKey: ["ai-risk-register"] });
      toast({ title: `Loaded ${body.seeded} starter AI risks` });
    } finally { setSeeding(false); }
  }

  function openAdd()        { setEditing(null); setForm(BLANK); setModalOpen(true); }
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
      status: form.status,
    });
  }

  function toggleSort(key: typeof sortKey) {
    if (sortKey === key) setSortAsc(a => !a);
    else { setSortKey(key); setSortAsc(false); }
  }

  const filtered = useMemo(() => {
    let list = [...risks];
    if (filterCat       !== "all") list = list.filter(r => r.category       === filterCat);
    if (filterStatus    !== "all") list = list.filter(r => r.status         === filterStatus);
    if (filterTreatment !== "all") list = list.filter(r => r.risk_treatment === filterTreatment);
    if (filterCell) list = list.filter(r => r.likelihood === filterCell.l && r.impact === filterCell.i);
    list.sort((a, b) => {
      const av = a[sortKey] ?? 0;
      const bv = b[sortKey] ?? 0;
      return sortAsc ? (av < bv ? -1 : 1) : (av > bv ? -1 : 1);
    });
    return list;
  }, [risks, filterCat, filterStatus, filterTreatment, filterCell, sortKey, sortAsc]);

  const totalOpen   = risks.filter(r => r.status === "Open").length;
  const highCrit    = risks.filter(r => r.inherentRisk >= 10).length;
  const avgResidual = risks.length
    ? Math.round(risks.reduce((s, r) => s + r.residualRisk, 0) / risks.length) : 0;

  function SortIcon({ k }: { k: typeof sortKey }) {
    if (sortKey !== k) return <ChevronUp className="w-3 h-3 opacity-25" />;
    return sortAsc ? <ChevronUp className="w-3 h-3 text-cyan-400" /> : <ChevronDown className="w-3 h-3 text-cyan-400" />;
  }

  const formField = (key: keyof RiskFormState) => ({
    value: form[key] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm(p => ({ ...p, [key]: e.target.value })),
  });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <VerticalSectorHero
        title="AI Risk Register"
        accentWord="Risk Register"
        subtitle="A living management artifact — not a document created for an audit. Every risk assigned, monitored, and periodically reviewed"
        sector="AI Governance"
        gp="GP-#345–#360"
        pcm="PCM-CCXXXII–CCXLVII"
        accent="amber"
        tags={["ISO 42001", "NIST AI RMF", "EU AI Act Art. 9", "SOC 2 CC9", "CMMC CA.L2-3.12.1"]}
      />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10 pcm-panel-bg">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            AI Risk Register · Guardian Posse × VeriGate
          </span>
          <div className="flex items-center gap-3">
            {risks.length === 0 && (
              <Button variant="outline" size="sm" onClick={handleSeed} disabled={seeding}
                className="text-xs font-mono uppercase tracking-widest border-amber-500/40 text-amber-400 hover:bg-amber-500/10 h-7">
                {seeding ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <BookOpen className="w-3 h-3 mr-1" />}
                Load 25 Platform Risks
              </Button>
            )}
            <Button size="sm" onClick={openAdd}
              className="text-xs font-mono uppercase tracking-widest h-7 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300">
              <Plus className="w-3 h-3 mr-1" /> Add Risk
            </Button>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-8 max-w-7xl space-y-6">

        {/* Summary cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { icon: ClipboardList, label: "Total Risks",       val: risks.length,        color: "text-cyan-400" },
            { icon: AlertTriangle, label: "Open Risks",        val: totalOpen,            color: "text-amber-400" },
            { icon: ShieldAlert,   label: "High / Critical",   val: highCrit,             color: "text-red-400" },
            { icon: CheckCircle2,  label: "Avg Residual Risk", val: `${avgResidual}/25`,  color: "text-emerald-400" },
          ].map(({ icon: Icon, label, val, color }) => (
            <Card key={label} className="bg-zinc-900/60 border-zinc-800">
              <CardContent className="pt-4 pb-3">
                <div className="flex items-center gap-2">
                  <Icon className={`w-4 h-4 ${color}`} />
                  <span className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground">{label}</span>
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
                <Button variant="outline" size="sm" onClick={handleSeed} disabled={seeding}
                  className="font-mono text-xs border-amber-500/40 text-amber-400 hover:bg-amber-500/10">
                  {seeding ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <BookOpen className="w-3 h-3 mr-1" />}
                  Load 25 Platform Risks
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
            {/* Heatmap + Filters */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <Heatmap risks={risks} onFilter={(l, i) =>
                setFilterCell(prev => prev?.l === l && prev?.i === i ? null : { l, i })} />
              <Card className="bg-zinc-900/60 border-zinc-800 lg:col-span-2">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">Filters</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { label: "Category",  val: filterCat,       set: setFilterCat,       opts: ["all", ...CATEGORIES], allLabel: "All Categories" },
                    { label: "Status",    val: filterStatus,    set: setFilterStatus,    opts: ["all", ...STATUSES],   allLabel: "All Statuses"   },
                    { label: "Treatment", val: filterTreatment, set: setFilterTreatment, opts: ["all", ...TREATMENTS], allLabel: "All Treatments" },
                  ].map(({ label, val, set, opts, allLabel }) => (
                    <div key={label}>
                      <Label className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-1 block">{label}</Label>
                      <Select value={val} onValueChange={set}>
                        <SelectTrigger className="h-8 text-xs bg-zinc-900 border-zinc-700"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">{allLabel}</SelectItem>
                          {opts.slice(1).map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  ))}
                  {filterCell && (
                    <div className="sm:col-span-3 flex items-center gap-2 text-xs font-mono text-amber-400">
                      <span>Filtered: Likelihood={filterCell.l} × Impact={filterCell.i} (score {filterCell.l * filterCell.i})</span>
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
                      <tr className="border-b border-zinc-800 text-[13px] font-mono uppercase tracking-widest text-muted-foreground">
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
                              <Badge variant="outline" className={`text-[13px] font-mono whitespace-nowrap ${CAT_COLOR[r.category] ?? CAT_COLOR["Other"]}`}>
                                {r.category}
                              </Badge>
                            </td>
                            <td className="px-3 py-2.5 max-w-[260px]">
                              <p className="line-clamp-2 text-foreground/80">{r.description}</p>
                            </td>
                            <td className="px-3 py-2.5 text-muted-foreground whitespace-nowrap">{r.risk_owner ?? "—"}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              <span className={ih.cls}>{r.inherentRisk}</span>
                              <span className="text-muted-foreground/50 text-[13px] ml-1">({ih.label})</span>
                            </td>
                            <td className="px-3 py-2.5">
                              <span className={`text-[13px] px-1.5 py-0.5 rounded border ${
                                r.control_effectiveness === "High"   ? "border-emerald-500/30 text-emerald-300 bg-emerald-500/10" :
                                r.control_effectiveness === "Medium" ? "border-amber-500/30 text-amber-300 bg-amber-500/10" :
                                "border-red-500/30 text-red-300 bg-red-500/10"}`}>{r.control_effectiveness}</span>
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              <span className={rs.cls}>{r.residualRisk}</span>
                              <span className="text-muted-foreground/50 text-[13px] ml-1">({rs.label})</span>
                            </td>
                            <td className="px-3 py-2.5">
                              <span className={`text-[13px] px-1.5 py-0.5 rounded ${TREAT_COLOR[r.risk_treatment] ?? ""}`}>
                                {r.risk_treatment}
                              </span>
                            </td>
                            <td className="px-3 py-2.5">
                              <Badge variant="outline" className={`text-[13px] ${STATUS_COLOR[r.status] ?? ""}`}>
                                {r.status}
                              </Badge>
                            </td>
                            <td className="px-3 py-2.5 text-muted-foreground whitespace-nowrap">{r.review_frequency}</td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-1">
                                <button onClick={() => openEdit(r)}
                                  className="p-1 rounded hover:bg-white/10 text-muted-foreground hover:text-foreground transition-colors">
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button onClick={() => setDelConfirm(r)}
                                  className="p-1 rounded hover:bg-red-500/10 text-muted-foreground hover:text-red-400 transition-colors">
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {filtered.length === 0 && (
                    <div className="py-10 text-center text-sm text-muted-foreground font-mono">
                      No risks match the current filters.
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </>
        )}

        {/* Add / Edit Modal */}
        <Dialog open={modalOpen} onOpenChange={setModalOpen}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-zinc-900 border-zinc-700">
            <DialogHeader>
              <DialogTitle className="font-mono text-sm uppercase tracking-widest">
                {editing ? "Edit Risk" : "Add AI Risk"}
              </DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-2">
              <div className="sm:col-span-2">
                <Label className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-1 block">Category *</Label>
                <Select value={form.category} onValueChange={v => setForm(p => ({ ...p, category: v }))}>
                  <SelectTrigger className="bg-zinc-800 border-zinc-700"><SelectValue /></SelectTrigger>
                  <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="sm:col-span-2">
                <Label className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-1 block">Description *</Label>
                <Textarea {...formField("description")} rows={3} className="bg-zinc-800 border-zinc-700 text-sm" placeholder="Describe the AI risk…" />
              </div>
              <div className="sm:col-span-2">
                <Label className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-1 block">Business Impact</Label>
                <Textarea {...formField("businessImpact")} rows={2} className="bg-zinc-800 border-zinc-700 text-sm" placeholder="Describe business impact…" />
              </div>
              {[
                { k: "likelihood"        as const, label: "Likelihood (1–5)" },
                { k: "impact"            as const, label: "Impact (1–5)" },
                { k: "residualLikelihood"as const, label: "Residual Likelihood (1–5)" },
                { k: "residualImpact"    as const, label: "Residual Impact (1–5)" },
              ].map(({ k, label }) => (
                <div key={k}>
                  <Label className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-1 block">{label}</Label>
                  <Input {...formField(k)} type="number" min="1" max="5" className="bg-zinc-800 border-zinc-700 text-sm" />
                </div>
              ))}
              <div className="sm:col-span-2">
                <Label className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-1 block">Existing Controls</Label>
                <Textarea {...formField("existingControls")} rows={2} className="bg-zinc-800 border-zinc-700 text-sm" />
              </div>
              {[
                { k: "controlEffectiveness"as const, label: "Control Effectiveness", opts: EFFECTIVENESS },
                { k: "riskTreatment"       as const, label: "Treatment",             opts: TREATMENTS },
                { k: "reviewFrequency"     as const, label: "Review Frequency",      opts: FREQUENCIES },
                { k: "status"              as const, label: "Status",                opts: STATUSES },
              ].map(({ k, label, opts }) => (
                <div key={k}>
                  <Label className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-1 block">{label}</Label>
                  <Select value={form[k]} onValueChange={v => setForm(p => ({ ...p, [k]: v }))}>
                    <SelectTrigger className="bg-zinc-800 border-zinc-700"><SelectValue /></SelectTrigger>
                    <SelectContent>{opts.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              ))}
              <div>
                <Label className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-1 block">Risk Owner</Label>
                <Input {...formField("riskOwner")} className="bg-zinc-800 border-zinc-700 text-sm" placeholder="Owner name or role" />
              </div>
              <div className="sm:col-span-2">
                <Label className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-1 block">Supporting Evidence</Label>
                <Textarea {...formField("supportingEvidence")} rows={2} className="bg-zinc-800 border-zinc-700 text-sm" placeholder="Links, doc refs, notes…" />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setModalOpen(false)} className="text-xs border-zinc-700">Cancel</Button>
              <Button onClick={handleSubmit} disabled={saveMutation.isPending} className="text-xs">
                {saveMutation.isPending ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : null}
                {editing ? "Save Changes" : "Add Risk"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete confirm */}
        <Dialog open={!!delConfirm} onOpenChange={o => !o && setDelConfirm(null)}>
          <DialogContent className="max-w-md bg-zinc-900 border-zinc-700">
            <DialogHeader>
              <DialogTitle className="font-mono text-sm uppercase tracking-widest text-red-400">Confirm Delete</DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground py-2">
              Permanently delete <span className="text-foreground font-mono">{delConfirm?.risk_id}</span>?
              This cannot be undone.
            </p>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDelConfirm(null)} className="text-xs border-zinc-700">Cancel</Button>
              <Button variant="destructive" onClick={() => delConfirm && deleteMutation.mutate(delConfirm.id)}
                disabled={deleteMutation.isPending} className="text-xs">
                {deleteMutation.isPending ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Trash2 className="w-3 h-3 mr-1" />}
                Delete
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

      </div>
    </div>
  );
}
