/**
 * Progress Claims — project-configurable payment tranche structure.
 *
 * Payment structure (tranches + contract value) is stored per-project in the DB
 * via GET/PUT /api/projects/:id/payment-structure. If no structure is configured,
 * sensible WCOC-style defaults are shown with a prominent configure prompt.
 */

import { useRoute } from "wouter";
import { useEffect, useState, useMemo } from "react";
import {
  FileSpreadsheet, Plus, Download, CheckCircle2, AlertTriangle,
  Clock, Radiation, DollarSign, BarChart3, Settings, X, Save,
  Trash2, PlusCircle, Info,
} from "lucide-react";
import AIInsightPanel from "@/components/AIInsightPanel";
import { RegContextPanel } from "@/components/RegContextPanel";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { exportClaimPDF } from "@/lib/export-pdf";
import { GenerateClaimModal } from "@/components/GenerateClaimModal";
import { getApiBase, apiHeaders } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";

const API_BASE = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

interface PaymentTranche {
  tranche: number;
  milestone: string;
  value: number;
  pct: number;
}

interface PaymentStructure {
  contractValue: number;
  tranches: PaymentTranche[];
}

interface Claim {
  id: number;
  claimNumber: number;
  periodStart: string;
  periodEnd: string;
  value: number;
  status: string;
  hash: string | null;
  trancheMilestone?: string;
}

interface Project {
  id: number;
  name: string;
  address?: string;
  clientName?: string;
}

// ── WCOC fallback defaults ────────────────────────────────────────────────────
// Used only when a project has no custom payment structure configured.

const WCOC_DEFAULTS: PaymentStructure = {
  contractValue: 326000,
  tranches: [
    { tranche: 1, milestone: "Mobilisation & Characterisation Plan", value: 48900,  pct: 15 },
    { tranche: 2, milestone: "Class 1 Survey Complete",              value: 81500,  pct: 25 },
    { tranche: 3, milestone: "Class 2 & 3 Survey Complete",          value: 97800,  pct: 30 },
    { tranche: 4, milestone: "LSC Analysis & Data Reduction",        value: 65200,  pct: 20 },
    { tranche: 5, milestone: "Final Report & KDHE Submission",       value: 32600,  pct: 10 },
  ],
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function statusBadge(status: string) {
  if (status === "approved")
    return <Badge className="bg-primary/20 text-primary border-primary/30"><CheckCircle2 className="w-3 h-3 mr-1" />Approved</Badge>;
  if (status === "submitted")
    return <Badge className="bg-cyan-500/20 text-cyan-400 border-cyan-500/30">Submitted</Badge>;
  if (status === "pending")
    return <Badge className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30"><Clock className="w-3 h-3 mr-1" />Pending</Badge>;
  return <Badge variant="outline" className="text-muted-foreground">Draft</Badge>;
}

// ── Configure Panel ───────────────────────────────────────────────────────────

interface ConfigurePanelProps {
  current: PaymentStructure;
  onSave: (s: PaymentStructure) => void;
  onCancel: () => void;
  saving: boolean;
}

function ConfigurePanel({ current, onSave, onCancel, saving }: ConfigurePanelProps) {
  const [contractValue, setContractValue] = useState(String(current.contractValue));
  const [rows, setRows] = useState<PaymentTranche[]>(current.tranches.map(t => ({ ...t })));

  const updateRow = (idx: number, field: keyof PaymentTranche, val: string) => {
    setRows(prev => prev.map((r, i) => i !== idx ? r : {
      ...r,
      [field]: field === "milestone" ? val : Number(val) || 0,
    }));
  };

  const addRow = () => {
    setRows(prev => [
      ...prev,
      { tranche: prev.length + 1, milestone: "", value: 0, pct: 0 },
    ]);
  };

  const removeRow = (idx: number) => {
    setRows(prev => prev.filter((_, i) => i !== idx).map((r, i) => ({ ...r, tranche: i + 1 })));
  };

  const handleSave = () => {
    const cv = parseFloat(contractValue);
    if (!cv || cv <= 0) return;
    onSave({ contractValue: cv, tranches: rows });
  };

  const totalPct   = rows.reduce((s, r) => s + r.pct,   0);
  const totalValue = rows.reduce((s, r) => s + r.value, 0);
  const pctOk      = Math.abs(totalPct - 100) < 1;
  const cv         = parseFloat(contractValue) || 0;
  const valueOk    = Math.abs(totalValue - cv) < 1;

  return (
    <div className="rounded-2xl border border-border bg-card/80 p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-foreground">Configure Payment Structure</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Define the milestone tranches for this project's contract. These are stored and shared across all users on this project.
          </p>
        </div>
        <button onClick={onCancel} className="text-muted-foreground hover:text-foreground transition-colors">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Contract value */}
      <div className="flex items-center gap-3">
        <label className="text-xs font-mono uppercase text-muted-foreground tracking-wider whitespace-nowrap">Contract Value ($)</label>
        <Input
          type="number"
          value={contractValue}
          onChange={e => setContractValue(e.target.value)}
          className="h-8 w-40 text-sm font-mono bg-background/60"
          placeholder="326000"
          min={0}
        />
        {cv > 0 && !valueOk && (
          <span className="text-xs text-yellow-400">⚠ Tranche values sum to ${totalValue.toLocaleString()} — should equal contract value</span>
        )}
        {cv > 0 && valueOk && <span className="text-xs text-green-400">✓ Values balanced</span>}
      </div>

      {/* Tranche table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b border-border">
              <th className="text-left text-[10px] font-mono uppercase text-muted-foreground py-1.5 pr-3 w-10">#</th>
              <th className="text-left text-[10px] font-mono uppercase text-muted-foreground py-1.5 pr-3">Milestone Description</th>
              <th className="text-left text-[10px] font-mono uppercase text-muted-foreground py-1.5 pr-3 w-32">Value ($)</th>
              <th className="text-left text-[10px] font-mono uppercase text-muted-foreground py-1.5 pr-3 w-20">% of Contract</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr key={idx} className="border-b border-border/40">
                <td className="py-1.5 pr-3 text-xs font-mono text-muted-foreground">{row.tranche}</td>
                <td className="py-1.5 pr-3">
                  <Input
                    value={row.milestone}
                    onChange={e => updateRow(idx, "milestone", e.target.value)}
                    className="h-7 text-xs bg-background/60"
                    placeholder="Milestone description…"
                  />
                </td>
                <td className="py-1.5 pr-3">
                  <Input
                    type="number"
                    value={row.value || ""}
                    onChange={e => updateRow(idx, "value", e.target.value)}
                    className="h-7 text-xs font-mono bg-background/60"
                    placeholder="0"
                    min={0}
                  />
                </td>
                <td className="py-1.5 pr-3">
                  <Input
                    type="number"
                    value={row.pct || ""}
                    onChange={e => updateRow(idx, "pct", e.target.value)}
                    className="h-7 text-xs font-mono bg-background/60"
                    placeholder="0"
                    min={0}
                    max={100}
                  />
                </td>
                <td className="py-1.5">
                  <button
                    onClick={() => removeRow(idx)}
                    disabled={rows.length <= 1}
                    className="text-muted-foreground hover:text-destructive transition-colors disabled:opacity-30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-border">
              <td />
              <td className="py-1.5 text-xs font-bold text-muted-foreground">TOTAL</td>
              <td className="py-1.5 text-xs font-mono font-bold text-foreground">${totalValue.toLocaleString()}</td>
              <td className={`py-1.5 text-xs font-mono font-bold ${pctOk ? "text-green-400" : "text-yellow-400"}`}>{totalPct}%</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      {!pctOk && <p className="text-xs text-yellow-400">⚠ Percentages should sum to 100% (currently {totalPct}%)</p>}

      <div className="flex items-center gap-3">
        <Button
          size="sm"
          onClick={addRow}
          variant="outline"
          className="h-8 text-xs gap-1.5 text-foreground border-border"
        >
          <PlusCircle className="w-3.5 h-3.5" /> Add Tranche
        </Button>
        <div className="flex-1" />
        <Button size="sm" variant="outline" onClick={onCancel} className="h-8 text-xs text-foreground">Cancel</Button>
        <Button
          size="sm"
          onClick={handleSave}
          disabled={saving || !cv || rows.some(r => !r.milestone)}
          className="h-8 text-xs gap-1.5"
        >
          {saving ? (
            <span className="w-3 h-3 rounded-full border-2 border-primary-foreground border-t-transparent animate-spin" />
          ) : (
            <Save className="w-3.5 h-3.5" />
          )}
          Save Structure
        </Button>
      </div>
    </div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────────

export default function ProgressClaims() {
  const [, params] = useRoute("/projects/:id/claims");
  const projectId = Number(params?.id ?? 1);
  const { toast } = useToast();

  const [project, setProject]           = useState<Project | null>(null);
  const [claims, setClaims]             = useState<Claim[]>([]);
  const [loadingClaims, setLoading]     = useState(true);
  const [exporting, setExporting]       = useState<number | null>(null);
  const [showGenerate, setShowGenerate] = useState(false);
  const [fetchError, setFetchError]     = useState<string | null>(null);

  // Payment structure state
  const [rawStructure, setRawStructure]   = useState<PaymentStructure | null>(null);
  const [loadingStructure, setLoadingStruct] = useState(true);
  const [showConfigure, setShowConfigure]   = useState(false);
  const [savingStructure, setSavingStructure] = useState(false);
  const isDefaultStructure = rawStructure === null;

  // Effective structure — use custom if configured, WCOC defaults otherwise
  const structure: PaymentStructure = rawStructure ?? WCOC_DEFAULTS;
  const { contractValue: CONTRACT_TOTAL, tranches: PAYMENT_TRANCHES } = structure;

  // ── Fetch data ──────────────────────────────────────────────────────────────

  useEffect(() => {
    setLoading(true);
    setFetchError(null);

    Promise.all([
      fetch(`${API_BASE}/api/projects/${projectId}`,               { headers: apiHeaders() }).then(r => r.ok ? r.json() : null),
      fetch(`${API_BASE}/api/projects/${projectId}/claims`,         { headers: apiHeaders() }).then(r => r.ok ? r.json() : []),
      fetch(`${API_BASE}/api/projects/${projectId}/payment-structure`, { headers: apiHeaders() }).then(r => r.ok ? r.json() : null),
    ])
      .then(([proj, rawClaims, ps]) => {
        if (proj)   setProject(proj);

        // Map API claims → local shape, annotate with milestone from current structure
        const mapped: Claim[] = (rawClaims as any[]).map(c => ({
          id:               c.id,
          claimNumber:      c.claimNumber,
          periodStart:      c.periodStart,
          periodEnd:        c.periodEnd,
          value:            c.totalValue ?? c.claimedValue ?? 0,
          status:           c.status ?? "draft",
          hash:             c.sovereign144Hash ?? null,
        }));
        setClaims(mapped);

        // Set payment structure (null = using defaults)
        if (ps && ps.contractValue && ps.tranches) {
          setRawStructure({ contractValue: ps.contractValue, tranches: ps.tranches });
        } else {
          setRawStructure(null);
        }
      })
      .catch(() => setFetchError("Could not load claims from server."))
      .finally(() => { setLoading(false); setLoadingStruct(false); });
  }, [projectId]);

  // Re-annotate claims whenever the structure changes
  const annotatedClaims = useMemo(() =>
    claims.map(c => ({
      ...c,
      trancheMilestone: PAYMENT_TRANCHES[c.claimNumber - 1]?.milestone,
    })),
    [claims, PAYMENT_TRANCHES]
  );

  // ── Save payment structure ──────────────────────────────────────────────────

  const handleSaveStructure = async (s: PaymentStructure) => {
    setSavingStructure(true);
    try {
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/payment-structure`, {
        method: "PUT",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ contractValue: s.contractValue, tranches: s.tranches }),
      });
      if (!res.ok) throw new Error("Save failed");
      const saved = await res.json();
      setRawStructure({ contractValue: saved.contractValue, tranches: saved.tranches as PaymentTranche[] });
      setShowConfigure(false);
      toast({ title: "Payment structure saved", description: `${s.tranches.length} tranches · $${s.contractValue.toLocaleString()} contract value` });
    } catch {
      toast({ title: "Error", description: "Could not save payment structure", variant: "destructive" });
    } finally {
      setSavingStructure(false);
    }
  };

  // ── PDF export ──────────────────────────────────────────────────────────────

  const handleExport = async (claim: Claim) => {
    setExporting(claim.id);
    await new Promise(r => setTimeout(r, 300));
    exportClaimPDF({
      claimNumber:    claim.claimNumber,
      periodStart:    claim.periodStart,
      periodEnd:      claim.periodEnd,
      value:          claim.value,
      status:         claim.status,
      hash:           claim.hash,
      projectName:    project?.name    ?? "Project",
      projectAddress: project?.address ?? "",
    });
    setExporting(null);
  };

  const handleCreated = (raw: { id: number; claimNumber: number; periodStart: string; periodEnd: string; value: number; status: string; hash: string | null }) => {
    const claim: Claim = {
      ...raw,
      trancheMilestone: PAYMENT_TRANCHES[raw.claimNumber - 1]?.milestone,
    };
    setClaims(prev => [...prev, claim]);
  };

  // ── Derived totals ──────────────────────────────────────────────────────────

  const totalClaimed  = annotatedClaims.reduce((s, c) => s + c.value, 0);
  const totalApproved = annotatedClaims.filter(c => c.status === "approved").reduce((s, c) => s + c.value, 0);
  const remaining     = CONTRACT_TOTAL - totalApproved;
  const nextTranche   = PAYMENT_TRANCHES.find(t => !annotatedClaims.some(c => c.claimNumber === t.tranche));

  const firstTranche = PAYMENT_TRANCHES[0];

  return (
    <div className="space-y-8 animate-in fade-in duration-500">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">Progress Claims</h1>
          <p className="text-muted-foreground mt-1">
            Generate mathematically verified payment applications
            {project?.name ? ` — ${project.name}` : ""}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-9 text-xs gap-1.5 text-foreground border-border"
            onClick={() => setShowConfigure(prev => !prev)}
          >
            <Settings className="w-3.5 h-3.5" />
            {showConfigure ? "Close" : "Configure Structure"}
          </Button>
          <Button
            className="bg-primary text-primary-foreground font-bold tracking-wide"
            onClick={() => setShowGenerate(true)}
          >
            <Plus className="w-4 h-4 mr-2" />
            GENERATE CLAIM
          </Button>
        </div>
      </div>

      {/* Defaults-active banner */}
      {isDefaultStructure && !showConfigure && (
        <div className="flex items-start gap-3 rounded-xl border border-yellow-500/30 bg-yellow-500/5 p-4">
          <Info className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-sm text-foreground/90 font-medium">Using WCOC default payment structure</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              This project has no custom contract structure configured. The 5-tranche WCOC nuclear decommissioning template is shown as a starting point.
              Click <strong>Configure Structure</strong> above to set the correct milestones and values for this project.
            </p>
          </div>
          <button onClick={() => setShowConfigure(true)} className="text-xs text-yellow-400 hover:underline whitespace-nowrap font-medium">
            Configure →
          </button>
        </div>
      )}

      {/* Configured banner */}
      {!isDefaultStructure && !showConfigure && (
        <div className="flex items-center gap-3 rounded-xl border border-primary/20 bg-primary/5 px-4 py-2.5">
          <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
          <p className="text-sm text-foreground/90">
            <span className="font-medium">Custom structure active</span>
            <span className="text-muted-foreground ml-2">
              {PAYMENT_TRANCHES.length} tranches · ${CONTRACT_TOTAL.toLocaleString()} contract value
            </span>
          </p>
        </div>
      )}

      {/* Configure panel */}
      {showConfigure && (
        <ConfigurePanel
          current={structure}
          onSave={handleSaveStructure}
          onCancel={() => setShowConfigure(false)}
          saving={savingStructure}
        />
      )}

      {/* Contract summary bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { icon: DollarSign,   label: "Contract Value",  value: `$${CONTRACT_TOTAL.toLocaleString()}`,   color: "text-primary" },
          { icon: BarChart3,    label: "Total Claimed",   value: `$${totalClaimed.toLocaleString()}`,     color: "text-cyan-400" },
          { icon: CheckCircle2, label: "Approved",        value: `$${totalApproved.toLocaleString()}`,    color: "text-green-400" },
          { icon: Clock,        label: "Remaining",       value: `$${remaining.toLocaleString()}`,        color: "text-orange-400" },
        ].map(s => (
          <div key={s.label} className="bg-card border border-border rounded-xl p-4">
            <div className="flex items-center gap-2 mb-1">
              <s.icon className={`w-3.5 h-3.5 ${s.color}`} />
              <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{s.label}</span>
            </div>
            <p className={`text-xl font-mono font-bold ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Payment schedule */}
      <div className={`rounded-2xl border overflow-hidden ${isDefaultStructure ? "border-orange-500/20 bg-orange-500/5" : "border-primary/20 bg-primary/5"}`}>
        <div className={`flex items-center gap-3 px-5 py-3 border-b ${isDefaultStructure ? "border-orange-500/20 bg-orange-500/10" : "border-primary/20 bg-primary/10"}`}>
          <Radiation className={`w-4 h-4 ${isDefaultStructure ? "text-orange-400" : "text-primary"}`} />
          <span className="text-sm font-bold text-foreground">
            {project?.name ?? "Project"} — {PAYMENT_TRANCHES.length}-Tranche Payment Schedule
          </span>
          <span className="text-xs font-mono text-muted-foreground ml-auto">
            {project?.clientName ?? "Client"} · ${CONTRACT_TOTAL.toLocaleString()} contract
            {isDefaultStructure && " · WCOC defaults"}
          </span>
        </div>
        <div className={`p-4 grid gap-2`} style={{ gridTemplateColumns: `repeat(${Math.min(PAYMENT_TRANCHES.length, 5)}, 1fr)` }}>
          {PAYMENT_TRANCHES.map(t => {
            const matchedClaim = annotatedClaims.find(c => c.claimNumber === t.tranche);
            const isPaid    = matchedClaim?.status === "approved";
            const isSubmit  = matchedClaim?.status === "submitted";
            const isDraft   = matchedClaim?.status === "draft";
            const isNext    = !matchedClaim && t.tranche === nextTranche?.tranche;

            return (
              <div
                key={t.tranche}
                className={`rounded-xl border p-3 text-center transition-all ${
                  isPaid   ? "bg-primary/10 border-primary/40" :
                  isSubmit ? "bg-cyan-500/10 border-cyan-500/30" :
                  isDraft  ? "bg-border/40 border-border" :
                  isNext   ? "bg-orange-500/10 border-orange-500/30 ring-1 ring-orange-500/20" :
                             "bg-background/30 border-border/40 opacity-60"
                }`}
              >
                <p className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Tranche {t.tranche}</p>
                <p className={`text-base font-mono font-bold mb-1 ${isPaid ? "text-primary" : isSubmit ? "text-cyan-400" : isNext ? "text-orange-400" : "text-foreground"}`}>
                  ${t.value.toLocaleString()}
                </p>
                <p className="text-[9px] text-muted-foreground leading-tight mb-1.5">{t.milestone}</p>
                <div className={`text-[8px] font-mono px-1.5 py-0.5 rounded-full inline-block ${
                  isPaid   ? "bg-primary/20 text-primary" :
                  isSubmit ? "bg-cyan-500/20 text-cyan-400" :
                  isDraft  ? "bg-border text-muted-foreground" :
                  isNext   ? "bg-orange-500/20 text-orange-400" :
                             "text-muted-foreground"
                }`}>
                  {isPaid ? "✓ Approved" : isSubmit ? "Submitted" : isDraft ? "Draft" : isNext ? "Next" : `${t.pct}%`}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Error state */}
      {fetchError && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-destructive/10 border border-destructive/20">
          <AlertTriangle className="w-4 h-4 text-destructive shrink-0" />
          <p className="text-sm text-destructive">{fetchError}</p>
        </div>
      )}

      {/* Claims list */}
      {loadingClaims ? (
        <div className="flex items-center justify-center py-16 gap-3 text-muted-foreground">
          <div className="w-5 h-5 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <span className="text-sm">Loading claims from database…</span>
        </div>
      ) : annotatedClaims.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-border rounded-2xl">
          <FileSpreadsheet className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
          <p className="text-base font-bold text-foreground mb-1">No claims yet</p>
          <p className="text-sm text-muted-foreground mb-4">
            {firstTranche
              ? `Generate your first claim against Tranche 1 — ${firstTranche.milestone} ($${firstTranche.value.toLocaleString()}).`
              : "Generate your first progress claim below."}
          </p>
          <Button
            className="bg-primary text-primary-foreground font-bold"
            onClick={() => setShowGenerate(true)}
          >
            <Plus className="w-4 h-4 mr-2" />
            Generate First Claim
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {annotatedClaims.map(claim => (
            <Card key={claim.id} className="glass-panel border-border/50 hover:border-primary/30 transition-colors">
              <CardContent className="p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-background border border-border flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-6 h-6 text-primary" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-foreground flex items-center gap-3 flex-wrap">
                      Claim #{claim.claimNumber}
                      {statusBadge(claim.status)}
                    </h3>
                    {claim.trancheMilestone && (
                      <p className="text-xs font-mono text-primary mt-0.5">
                        Tranche {claim.claimNumber} — {claim.trancheMilestone}
                      </p>
                    )}
                    <p className="text-sm text-muted-foreground font-mono mt-1">
                      {new Date(claim.periodStart + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      {" — "}
                      {new Date(claim.periodEnd + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    </p>
                  </div>
                </div>

                <div className="text-right flex-1 md:flex-none">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Claim Value</p>
                  <p className="text-2xl font-mono font-bold text-foreground">${claim.value.toLocaleString()}</p>
                  {PAYMENT_TRANCHES[claim.claimNumber - 1] && (
                    <p className="text-[10px] font-mono text-muted-foreground mt-0.5">
                      {PAYMENT_TRANCHES[claim.claimNumber - 1].pct}% of contract
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-2 min-w-[200px]">
                  {claim.hash && (
                    <div className="bg-background/80 border border-border rounded px-2 py-1 flex items-center justify-center gap-1.5">
                      <CheckCircle2 className="w-3 h-3 text-cyan-500" />
                      <span className="text-[10px] font-mono text-cyan-500 truncate">Verified: {claim.hash.substring(0, 8)}…</span>
                    </div>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full text-xs text-foreground"
                    onClick={() => handleExport(claim)}
                    disabled={exporting === claim.id}
                  >
                    {exporting === claim.id ? (
                      <>
                        <span className="w-3 h-3 mr-2 rounded-full border-2 border-primary border-t-transparent animate-spin inline-block" />
                        Generating…
                      </>
                    ) : (
                      <>
                        <Download className="w-3 h-3 mr-2" /> Export PDF
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <GenerateClaimModal
        open={showGenerate}
        onClose={() => setShowGenerate(false)}
        projectId={projectId}
        onCreated={handleCreated}
      />

      <AIInsightPanel projectId={projectId} page="claims" />

      <RegContextPanel pageContext="claims" title="DOE PC/PM — Cost & Progress Claims Regs" />
    </div>
  );
}
