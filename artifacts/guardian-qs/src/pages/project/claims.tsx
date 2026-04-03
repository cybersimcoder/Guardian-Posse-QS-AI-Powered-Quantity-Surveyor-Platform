import { useRoute } from "wouter";
import { useEffect, useState } from "react";
import {
  FileSpreadsheet, Plus, Download, CheckCircle2, AlertTriangle,
  Clock, Radiation, DollarSign, BarChart3, Info,
} from "lucide-react";
import AIInsightPanel from "@/components/AIInsightPanel";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { exportClaimPDF } from "@/lib/export-pdf";
import { GenerateClaimModal } from "@/components/GenerateClaimModal";
import { getApiBase, apiHeaders } from "@/lib/api";

const API_BASE = getApiBase();

// ── Real KUMC contract tranche structure (mirrors MARSSIM_CONTEXT in backend) ──
const PAYMENT_TRANCHES = [
  { tranche: 1, milestone: "Mobilisation & Characterisation Plan", value: 48900,  pct: 15 },
  { tranche: 2, milestone: "Class 1 Survey Complete",              value: 81500,  pct: 25 },
  { tranche: 3, milestone: "Class 2 & 3 Survey Complete",          value: 97800,  pct: 30 },
  { tranche: 4, milestone: "LSC Analysis & Data Reduction",        value: 65200,  pct: 20 },
  { tranche: 5, milestone: "Final Report & KDHE Submission",       value: 32600,  pct: 10 },
];
const CONTRACT_TOTAL = 326000;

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

function statusBadge(status: string) {
  if (status === "approved")
    return <Badge className="bg-primary/20 text-primary border-primary/30"><CheckCircle2 className="w-3 h-3 mr-1" />Approved</Badge>;
  if (status === "submitted")
    return <Badge className="bg-cyan-500/20 text-cyan-400 border-cyan-500/30">Submitted</Badge>;
  if (status === "pending")
    return <Badge className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30"><Clock className="w-3 h-3 mr-1" />Pending</Badge>;
  return <Badge variant="outline" className="text-muted-foreground">Draft</Badge>;
}

export default function ProgressClaims() {
  const [match, params] = useRoute("/projects/:id/claims");
  const projectId = Number(params?.id ?? 1);

  const [project, setProject]         = useState<Project | null>(null);
  const [claims, setClaims]           = useState<Claim[]>([]);
  const [loadingClaims, setLoading]   = useState(true);
  const [exporting, setExporting]     = useState<number | null>(null);
  const [showGenerate, setShowGenerate] = useState(false);
  const [fetchError, setFetchError]   = useState<string | null>(null);

  // Fetch project + claims from the real API
  useEffect(() => {
    setLoading(true);
    setFetchError(null);

    Promise.all([
      fetch(`${API_BASE}/api/projects/${projectId}`, { headers: apiHeaders() }).then(r => r.ok ? r.json() : null),
      fetch(`${API_BASE}/api/projects/${projectId}/claims`, { headers: apiHeaders() }).then(r => r.ok ? r.json() : []),
    ])
      .then(([proj, rawClaims]) => {
        if (proj) setProject(proj);

        // Map API claims → local shape, annotate with tranche milestone where claim number matches
        const mapped: Claim[] = (rawClaims as any[]).map(c => ({
          id:              c.id,
          claimNumber:     c.claimNumber,
          periodStart:     c.periodStart,
          periodEnd:       c.periodEnd,
          value:           c.totalValue ?? c.claimedValue ?? 0,
          status:          c.status ?? "draft",
          hash:            c.sovereign144Hash ?? null,
          trancheMilestone: PAYMENT_TRANCHES[c.claimNumber - 1]?.milestone,
        }));

        setClaims(mapped);
      })
      .catch(() => setFetchError("Could not load claims from server."))
      .finally(() => setLoading(false));
  }, [projectId]);

  const handleExport = async (claim: Claim) => {
    setExporting(claim.id);
    await new Promise(r => setTimeout(r, 300));
    exportClaimPDF({
      claimNumber:  claim.claimNumber,
      periodStart:  claim.periodStart,
      periodEnd:    claim.periodEnd,
      value:        claim.value,
      status:       claim.status,
      hash:         claim.hash,
      projectName:  project?.name  ?? "Smith-East Lab — Nuclear Decommissioning Survey",
      projectAddress: project?.address ?? "3901 Rainbow Blvd, Kansas City, KS 66160",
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

  // Derived totals
  const totalClaimed   = claims.reduce((s, c) => s + c.value, 0);
  const totalApproved  = claims.filter(c => c.status === "approved").reduce((s, c) => s + c.value, 0);
  const remaining      = CONTRACT_TOTAL - totalApproved;
  const nextTranche    = PAYMENT_TRANCHES.find(t => !claims.some(c => c.claimNumber === t.tranche));

  return (
    <div className="space-y-8 animate-in fade-in duration-500">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">Progress Claims</h1>
          <p className="text-muted-foreground mt-1">
            Generate mathematically verified payment applications — KUMC Smith-East Lab nuclear decommissioning.
          </p>
        </div>
        <Button
          className="bg-primary text-primary-foreground font-bold tracking-wide"
          onClick={() => setShowGenerate(true)}
        >
          <Plus className="w-4 h-4 mr-2" />
          GENERATE CLAIM
        </Button>
      </div>

      {/* Context Banner */}
      <div className="bg-card border border-primary/15 rounded-xl p-4 flex gap-3">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <div className="space-y-2.5 min-w-0">
          <p className="text-sm text-foreground/90 leading-relaxed">
            This project's payment structure follows a <strong className="text-foreground font-medium">5-tranche milestone model</strong> tied directly to MARSSIM survey completion phases and KDHE regulatory acceptance: <span className="font-mono text-xs text-primary">Tranche 1</span> Mobilisation &amp; Characterisation Plan ($48,900 / 15%); <span className="font-mono text-xs text-primary">Tranche 2</span> Class 1 Survey Complete ($81,500 / 25%); <span className="font-mono text-xs text-primary">Tranche 3</span> Class 2 &amp; 3 Survey Complete ($97,800 / 30%); <span className="font-mono text-xs text-primary">Tranche 4</span> LSC Analysis &amp; Data Reduction ($65,200 / 20%); <span className="font-mono text-xs text-primary">Tranche 5</span> Final Report &amp; KDHE Submission ($32,600 / 10%). Total contract value: <span className="font-mono text-primary">$326,000</span>.
          </p>
          <p className="text-sm text-foreground/90 leading-relaxed">
            <strong className="text-foreground font-medium">Milestone acceptance risk:</strong> Each tranche triggers only after the corresponding milestone is formally accepted — a claim submitted before KDHE accepts the Class 1 survey results (Tranche 2) will be disputed by Collins Federal Services. The acceptance chain is: Guardian QS survey data → MARSSIM statistical test pass (Sign Test + WRS Test) → KDHE inspector sign-off → Collins contract acceptance → payment release. Any gap in survey coverage that causes a MARSSIM test failure delays the entire payment tranche downstream.
          </p>
          <p className="text-sm text-foreground/90 leading-relaxed">
            <strong className="text-foreground font-medium">Each generated claim is mathematically hashed</strong> (Sovereign 144 verification) — the hash is printed on the PDF and provides a tamper-evident record for contract dispute proceedings. If Collins disputes a claim value, the hash proves the amount was set at claim generation time and was not retroactively modified.
          </p>
        </div>
      </div>

      {/* Contract summary bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { icon: DollarSign,  label: "Contract Value",  value: `$${CONTRACT_TOTAL.toLocaleString()}`,    color: "text-primary" },
          { icon: BarChart3,   label: "Total Claimed",   value: `$${totalClaimed.toLocaleString()}`,      color: "text-cyan-400" },
          { icon: CheckCircle2,label: "Approved",        value: `$${totalApproved.toLocaleString()}`,     color: "text-green-400" },
          { icon: Clock,       label: "Remaining",       value: `$${remaining.toLocaleString()}`,         color: "text-orange-400" },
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

      {/* 5-Tranche payment schedule */}
      <div className="rounded-2xl border border-orange-500/20 bg-orange-500/5 overflow-hidden">
        <div className="flex items-center gap-3 px-5 py-3 border-b border-orange-500/20 bg-orange-500/10">
          <Radiation className="w-4 h-4 text-orange-400" />
          <span className="text-sm font-bold text-foreground">KUMC Smith-East Lab — 5-Tranche Payment Schedule</span>
          <span className="text-xs font-mono text-muted-foreground ml-auto">Collins Federal Services · $326,000 lump sum · Kansas K.A.R. 28-35</span>
        </div>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-5 gap-2">
          {PAYMENT_TRANCHES.map(t => {
            const matchedClaim = claims.find(c => c.claimNumber === t.tranche);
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
      ) : claims.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-border rounded-2xl">
          <FileSpreadsheet className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
          <p className="text-base font-bold text-foreground mb-1">No claims yet</p>
          <p className="text-sm text-muted-foreground mb-4">
            This project has no payment claims recorded. Generate your first claim against Tranche 1 — Mobilisation & Characterisation Plan ($48,900).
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
          {claims.map(claim => (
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
    </div>
  );
}
