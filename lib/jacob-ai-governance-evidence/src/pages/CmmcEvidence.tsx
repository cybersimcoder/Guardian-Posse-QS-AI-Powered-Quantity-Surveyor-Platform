import { useState, useCallback } from "react";
import { buildPoamWorkbook, downloadPoamWorkbook, type PoamRow } from "@/lib/poamXlsx";
import { useQuery } from "@tanstack/react-query";
import { getApiBase, apiHeaders, getStoredToken } from "@/lib/api";
import {
  buildCmmcBinderDoc,
  buildFrameworkChecklistDoc,
  triggerDownload,
  type BinderCmmcPractice,
  type BinderFramework,
} from "@/lib/evidenceWordDoc";
import {
  EvidenceCollectionCard,
  type ControlEvidenceSummary,
} from "@/components/EvidenceCollectionCard";
import {
  CMMC_L2_PRACTICES,
  DOMAIN_ORDER,
  DOMAIN_NAMES,
  practicesByDomain,
  statusCounts,
  sprsScore,
  type CmmcPractice,
  type PracticeStatus,
  type DomainCode,
} from "@/lib/cmmcL2Practices";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Shield,
  CheckCircle2,
  AlertCircle,
  XCircle,
  MinusCircle,
  ArrowDownToLine,
  ChevronRight,
  BookOpen,
  Mic,
  Monitor,
  Building2,
  Users,
  FileText,
  FileDown,
  Loader2 as DocxLoader,
  X as DismissIcon,
} from "lucide-react";
import { downloadEvidenceDoc } from "@/lib/evidenceWordDoc";

// ── Status helpers ─────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: PracticeStatus }) {
  const map: Record<PracticeStatus, { label: string; cls: string; Icon: React.ElementType }> = {
    MET:       { label: "MET",       cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300", Icon: CheckCircle2 },
    PARTIAL:   { label: "PARTIAL",   cls: "border-amber-500/40  bg-amber-500/10  text-amber-300",   Icon: AlertCircle  },
    NOT_MET:   { label: "NOT MET",   cls: "border-red-500/40    bg-red-500/10    text-red-300",     Icon: XCircle      },
    NA:        { label: "N/A",       cls: "border-zinc-500/40   bg-zinc-500/10   text-zinc-400",    Icon: MinusCircle  },
    INHERITED: { label: "INHERITED", cls: "border-sky-500/40    bg-sky-500/10    text-sky-300",     Icon: Shield       },
  };
  const { label, cls, Icon } = map[status];
  return (
    <Badge variant="outline" className={`gap-1 text-[10px] font-semibold tracking-wide ${cls}`}>
      <Icon className="h-3 w-3" />{label}
    </Badge>
  );
}

function MethodBadge({ method }: { method: "Examine" | "Interview" | "Test" }) {
  const map = {
    Examine:   { cls: "border-violet-500/30 bg-violet-500/10 text-violet-300", Icon: BookOpen },
    Interview: { cls: "border-blue-500/30   bg-blue-500/10   text-blue-300",   Icon: Mic     },
    Test:      { cls: "border-cyan-500/30   bg-cyan-500/10   text-cyan-300",   Icon: Monitor },
  };
  const { cls, Icon } = map[method];
  return (
    <Badge variant="outline" className={`gap-1 text-[10px] ${cls}`}>
      <Icon className="h-3 w-3" />{method}
    </Badge>
  );
}

// ── Nucleus bridge family overlay ──────────────────────────────────────────────

type NucleusFamilyCode = "FC" | "CC" | "IM" | "AG" | "DR" | "XD";

const NUCLEUS_FAMILY_META: Record<NucleusFamilyCode, { label: string; cls: string; rootReceipt: string }> = {
  FC: { label: "Full Chain Audit",  cls: "border-cyan-500/40 bg-cyan-500/10 text-cyan-300",       rootReceipt: "FCGR-CR"  },
  CC: { label: "Change Control",    cls: "border-blue-500/40 bg-blue-500/10 text-blue-300",       rootReceipt: "CCGR-CR"  },
  IM: { label: "Incident Mgmt",     cls: "border-orange-500/40 bg-orange-500/10 text-orange-300", rootReceipt: "IMGR-CR"  },
  AG: { label: "AI Governance",     cls: "border-violet-500/40 bg-violet-500/10 text-violet-300", rootReceipt: "AGGR-CR"  },
  DR: { label: "Drone/ISR Gov",     cls: "border-red-500/40 bg-red-500/10 text-red-300",          rootReceipt: "DRGR-CR"  },
  XD: { label: "Cross-Domain",      cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300", rootReceipt: "XDSD-CR" },
};

const DOMAIN_NUCLEUS_FAMILIES: Record<DomainCode, NucleusFamilyCode[]> = {
  AC: ["FC", "XD"], AT: ["AG"], AU: ["FC", "IM"], CM: ["CC"], IA: ["FC", "XD"],
  IR: ["IM", "FC"], MA: ["CC"], MP: ["FC"], PE: ["DR", "FC"], PS: ["AG"],
  RA: ["FC", "AG"], CA: ["FC", "CC"], SC: ["XD", "FC"], SI: ["FC", "IM"],
};

function NucleusFamilyChip({ code }: { code: NucleusFamilyCode }) {
  const m = NUCLEUS_FAMILY_META[code];
  return (
    <Badge variant="outline" className={`gap-1 text-[9px] font-mono font-semibold tracking-wide ${m.cls}`}
      title={`${m.label} — root receipt: ${m.rootReceipt} (GP patent-pending)`}>
      FAM-{code}
    </Badge>
  );
}

// ── Domain score bar ───────────────────────────────────────────────────────────

function DomainSummaryRow({ domain }: { domain: DomainCode }) {
  const practices = practicesByDomain(domain);
  const met  = practices.filter(p => p.status === "MET" || p.status === "INHERITED" || p.status === "NA").length;
  const part = practices.filter(p => p.status === "PARTIAL").length;
  const not  = practices.filter(p => p.status === "NOT_MET").length;
  const pct  = Math.round(((met + part * 0.5) / practices.length) * 100);
  return (
    <div className="flex items-center gap-3 py-1">
      <span className="w-8 text-xs font-mono text-muted-foreground">{domain}</span>
      <div className="flex-1 h-2 bg-zinc-800 rounded-full overflow-hidden">
        <div className="h-full bg-primary rounded-full" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs text-muted-foreground w-8 text-right">{pct}%</span>
      <span className="text-[10px] text-muted-foreground w-32 hidden sm:flex items-center gap-1.5 justify-end font-mono">
        <span className="text-emerald-400">{met}M</span>
        <span className="text-amber-400">{part}P</span>
        <span className="text-red-400">{not}X</span>
        <span className="text-zinc-500">/ {practices.length}</span>
      </span>
    </div>
  );
}

// ── Practice card ──────────────────────────────────────────────────────────────

function PracticeRow({
  p,
  mode,
  evidenceSummary,
}: {
  p: CmmcPractice;
  mode: "posture" | "customer";
  evidenceSummary?: ControlEvidenceSummary;
}) {
  const [docxBusy, setDocxBusy] = useState(false);
  const [docxError, setDocxError] = useState<string | null>(null);

  async function handleDocxDownload(e: React.MouseEvent) {
    e.stopPropagation();
    setDocxBusy(true);
    setDocxError(null);
    try {
      const safe = p.id.replace(/[^A-Za-z0-9_-]/g, "-");
      const date = new Date().toISOString().slice(0, 10);
      await downloadEvidenceDoc(
        {
          kind: "cmmc",
          practice: p,
          mode,
          collectedEvidence: evidenceSummary?.items,
        },
        `gp-evidence-cmmc-l2-${safe}-${date}.docx`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setDocxError(`Evidence .docx failed: ${msg}`);
    } finally {
      setDocxBusy(false);
    }
  }

  return (
    <AccordionItem value={p.id} className="border-b border-zinc-800/60 last:border-0">
      <AccordionTrigger className="py-3 px-0 hover:no-underline group">
        <div className="flex items-center gap-3 text-left w-full">
          <StatusBadge status={p.status} />
          <span className="font-mono text-xs text-muted-foreground w-28 shrink-0">{p.id}</span>
          <span className="text-sm text-foreground/90 flex-1 line-clamp-1">{p.requirement}</span>
          <div className="flex gap-1 mr-2 shrink-0 hidden sm:flex">
            {p.evidenceMethods.map(m => <MethodBadge key={m} method={m} />)}
          </div>
        </div>
      </AccordionTrigger>
      <AccordionContent className="pb-4 pt-1">
        <div className="pl-0 sm:pl-32 space-y-3 text-sm">
          {/* ── Collected evidence summary (non-static) ──────────────────── */}
          {evidenceSummary && (evidenceSummary.accepted > 0 || evidenceSummary.suggested > 0) && (
            <div className="flex flex-wrap items-center gap-2 bg-emerald-500/5 border border-emerald-500/20 rounded p-2 text-xs">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span className="text-emerald-300 font-semibold">Collected Evidence:</span>
              {evidenceSummary.accepted > 0 && (
                <span className="text-emerald-300">{evidenceSummary.accepted} accepted</span>
              )}
              {evidenceSummary.suggested > 0 && (
                <span className="text-amber-300 font-semibold">{evidenceSummary.suggested} needs review</span>
              )}
              {evidenceSummary.latestDate && (
                <span className="text-muted-foreground/60 text-[10px]">
                  · latest {new Date(evidenceSummary.latestDate).toLocaleDateString()}
                </span>
              )}
              {evidenceSummary.sourceTypes.length > 0 && (
                <span className="text-[10px] text-muted-foreground/60">
                  · {evidenceSummary.sourceTypes.join(', ')}
                </span>
              )}
            </div>
          )}

          {mode === "posture" ? (
            <>
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Platform Implementation Guidance</p>
                <p className="text-foreground/80">{p.platformEvidence}</p>
              </div>
              {p.evidenceArtifact && (
                <div className="bg-zinc-900/60 border border-zinc-700/50 rounded p-2 font-mono text-xs text-cyan-300">
                  {p.evidenceArtifact}
                </div>
              )}
              {p.gap && (
                <div className="flex gap-2 bg-amber-500/5 border border-amber-500/20 rounded p-2">
                  <AlertCircle className="h-4 w-4 text-amber-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-amber-300 mb-0.5">Gap</p>
                    <p className="text-amber-200/70 text-xs">{p.gap}</p>
                    {p.poamMilestone && (
                      <p className="text-xs text-muted-foreground mt-1">
                        <span className="font-semibold">POA&amp;M →</span> {p.poamMilestone}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Customer Guidance — How to Use the Platform</p>
                <p className="text-foreground/80">{p.customerGuidance}</p>
              </div>
              <div className="flex gap-2 text-xs text-muted-foreground bg-zinc-900/40 border border-zinc-800 rounded p-2">
                <span className="font-semibold text-foreground/60">Assessment methods:</span>
                {p.evidenceMethods.map(m => <MethodBadge key={m} method={m} />)}
              </div>
            </>
          )}

          {/* ── Evidence .docx download ─────────────────────────────────────── */}
          <div className="pt-1 border-t border-zinc-800/60 space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={handleDocxDownload}
                disabled={docxBusy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-primary/40 bg-primary/5 text-primary hover:bg-primary/15 hover:border-primary/70 transition-all disabled:opacity-40 disabled:cursor-wait"
                title="Download print-ready evidence package for your compliance binder"
                aria-busy={docxBusy}
              >
                {docxBusy
                  ? <><DocxLoader className="w-3.5 h-3.5 animate-spin" /> Building…</>
                  : <><FileDown className="w-3.5 h-3.5" /> Evidence .docx</>
                }
              </button>
              <span className="text-[10px] text-muted-foreground/60">
                Print-ready Word report · For compliance binder
              </span>
            </div>
            {/* Visible DOCX error feedback */}
            {docxError && (
              <div
                role="alert"
                aria-live="assertive"
                className="flex items-start gap-1.5 text-xs bg-red-500/10 border border-red-500/30 rounded p-2 text-red-300"
              >
                <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                <span className="flex-1">{docxError}</span>
                <button
                  onClick={() => setDocxError(null)}
                  className="shrink-0 text-red-400 hover:text-red-200"
                  aria-label="Dismiss error"
                >
                  <DismissIcon className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
        </div>
      </AccordionContent>
    </AccordionItem>
  );
}

// ── Domain section ─────────────────────────────────────────────────────────────

function DomainSection({
  domain,
  mode,
  filterStatus,
  evidenceSummaries,
}: {
  domain: DomainCode;
  mode: "posture" | "customer";
  filterStatus: PracticeStatus | "ALL";
  evidenceSummaries?: Map<string, ControlEvidenceSummary>;
}) {
  const practices = practicesByDomain(domain).filter(
    p => filterStatus === "ALL" || p.status === filterStatus
  );
  if (practices.length === 0) return null;
  const allPractices = practicesByDomain(domain);
  const met  = allPractices.filter(p => p.status === "MET" || p.status === "INHERITED" || p.status === "NA").length;
  const part = allPractices.filter(p => p.status === "PARTIAL").length;
  const not  = allPractices.filter(p => p.status === "NOT_MET").length;
  const nucleusFamilies = DOMAIN_NUCLEUS_FAMILIES[domain];

  // Count controls with accepted evidence in this domain (from collected evidence, not static status)
  const withCollectedEvidence = evidenceSummaries
    ? allPractices.filter(p => (evidenceSummaries.get(p.id)?.accepted ?? 0) > 0).length
    : 0;

  return (
    <div className="mb-6">
      <div className="flex flex-wrap items-center gap-2 mb-3 pb-2 border-b border-zinc-800">
        <h3 className="font-semibold text-foreground">{domain}</h3>
        <span className="text-sm text-muted-foreground">{DOMAIN_NAMES[domain]}</span>
        <div className="flex gap-1 flex-wrap">
          {nucleusFamilies.map(f => <NucleusFamilyChip key={f} code={f} />)}
        </div>
        <div className="ml-auto flex gap-1">
          {met > 0  && <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-[10px]">{met} MET</Badge>}
          {part > 0 && <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-300 text-[10px]">{part} PARTIAL</Badge>}
          {not > 0  && <Badge variant="outline" className="border-red-500/40 bg-red-500/10 text-red-300 text-[10px]">{not} NOT MET</Badge>}
          {withCollectedEvidence > 0 && (
            <Badge variant="outline" className="border-blue-500/40 bg-blue-500/10 text-blue-300 text-[10px]">
              {withCollectedEvidence} collected
            </Badge>
          )}
        </div>
      </div>
      <Accordion type="multiple" className="w-full">
        {practices.map(p => (
          <PracticeRow
            key={p.id}
            p={p}
            mode={mode}
            evidenceSummary={evidenceSummaries?.get(p.id)}
          />
        ))}
      </Accordion>
    </div>
  );
}

// ── Posture score card ─────────────────────────────────────────────────────────

function PostureScoreCard() {
  const counts = statusCounts();
  const score  = sprsScore();
  const statuses: Array<{ key: PracticeStatus; label: string; color: string }> = [
    { key: "MET",       label: "MET",       color: "bg-emerald-500" },
    { key: "INHERITED", label: "INHERITED", color: "bg-sky-500"     },
    { key: "PARTIAL",   label: "PARTIAL",   color: "bg-amber-500"   },
    { key: "NA",        label: "N/A",       color: "bg-zinc-600"    },
    { key: "NOT_MET",   label: "NOT MET",   color: "bg-red-500"     },
  ];
  return (
    <Card className="bg-zinc-900/60 border-zinc-800">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Shield className="h-4 w-4 text-primary" />CMMC L2 Posture Score
        </CardTitle>
        <CardDescription>Conservative SPRS approximation · 110 practices · uniform 1-pt weights</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-end gap-3">
          <span className="text-4xl font-bold text-primary tabular-nums">{score.score}</span>
          <span className="text-xl text-muted-foreground mb-1">/ {score.max}</span>
          <span className="text-sm text-muted-foreground mb-1 ml-auto">{score.pct}% complete</span>
        </div>
        <div className="h-2 bg-zinc-800 rounded-full overflow-hidden flex">
          <div className="bg-emerald-500 h-full" style={{ width: `${(counts.MET / 110) * 100}%` }} />
          <div className="bg-sky-500 h-full"     style={{ width: `${(counts.INHERITED / 110) * 100}%` }} />
          <div className="bg-amber-500/70 h-full" style={{ width: `${(counts.PARTIAL / 110) * 50}%` }} />
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
          {statuses.map(s => (
            <div key={s.key} className="text-center">
              <div className={`h-1.5 rounded-full mb-1 ${s.color}`} />
              <p className="text-lg font-bold tabular-nums">{counts[s.key]}</p>
              <p className="text-[10px] text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-muted-foreground border-t border-zinc-800 pt-3">
          Actual DoD SPRS uses practice-specific weights summing to 110 and requires submission
          to PIEE after formal C3PAO assessment. This score supports pre-assessment planning.
        </p>
      </CardContent>
    </Card>
  );
}

// ── Live posture widget ────────────────────────────────────────────────────────

function LivePostureCard() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["cmmc-posture"],
    queryFn: async () => {
      const r = await fetch(`${getApiBase()}/api/cmmc/posture`, {
        headers: { Authorization: `Bearer ${getStoredToken() ?? ""}` },
      });
      if (!r.ok) throw new Error("posture_unavailable");
      return r.json();
    },
    retry: false,
  });

  return (
    <Card className="bg-zinc-900/60 border-zinc-800">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Monitor className="h-4 w-4 text-cyan-400" />
          Live Platform Posture
          <Badge variant="outline" className="ml-auto border-cyan-500/30 bg-cyan-500/10 text-cyan-300 text-[10px]">
            {isLoading ? "loading…" : error ? "error" : "live"}
          </Badge>
        </CardTitle>
        <CardDescription>Real-time control status from the running system</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading && <div className="text-sm text-muted-foreground animate-pulse">Querying platform controls…</div>}
        {error && <div className="text-sm text-amber-400">Could not reach posture endpoint. Ensure you are authenticated.</div>}
        {data && (
          <div className="space-y-2">
            {Object.entries(data.controls as Record<string, Record<string, string>>).map(([key, ctrl]) => (
              <div key={key} className="flex items-start gap-2 text-xs border-b border-zinc-800/50 pb-2 last:border-0">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 mt-0.5 shrink-0" />
                <div>
                  <span className="font-mono text-primary/80">{ctrl["practice"]}</span>
                  <span className="mx-2 text-zinc-600">·</span>
                  <span className="text-muted-foreground">{ctrl["mechanism"] ?? ctrl["note"]}</span>
                </div>
              </div>
            ))}
            <p className="text-[10px] text-muted-foreground pt-1">
              Generated: {new Date(data.generatedAt).toLocaleString()}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────────

export default function CmmcEvidence() {
  const [mode, setMode] = useState<"posture" | "customer">("posture");
  const [filterStatus, setFilterStatus] = useState<PracticeStatus | "ALL">("ALL");
  const [domainFilter, setDomainFilter] = useState<DomainCode | "ALL">("ALL");
  const [pdfBusy, setPdfBusy]           = useState(false);
  const [binderBusy, setBinderBusy]     = useState(false);
  const [checklistBusy, setChecklistBusy] = useState(false);
  const [focusBusy, setFocusBusy]       = useState(false);
  const [binderError, setBinderError]   = useState<string | null>(null);

  // Evidence summaries from collected artifacts (controlId -> summary)
  const [evidenceSummaries, setEvidenceSummaries] = useState<Map<string, ControlEvidenceSummary>>(
    () => new Map()
  );
  const handleSummariesChange = useCallback((m: Map<string, ControlEvidenceSummary>) => {
    setEvidenceSummaries(m);
  }, []);

  const totalPractices = CMMC_L2_PRACTICES.length;

  // ── Binder tool handlers ──────────────────────────────────────────────────

  async function handleCmmcBinderDownload(filter: 'ALL' | 'OPEN' = 'ALL') {
    const setBusy = filter === 'OPEN' ? setFocusBusy : setBinderBusy;
    setBusy(true);
    try {
      const practices: BinderCmmcPractice[] = CMMC_L2_PRACTICES.map(p => ({
        id: p.id,
        domain: p.domain,
        domainName: p.domainName ?? (DOMAIN_NAMES[p.domain as DomainCode] ?? p.domain),
        ref: p.ref,
        level: p.level,
        requirement: p.requirement,
        status: p.status,
        evidenceMethods: p.evidenceMethods,
        platformEvidence: p.platformEvidence,
        evidenceArtifact: p.evidenceArtifact,
        gap: p.gap,
        poamMilestone: p.poamMilestone,
        customerGuidance: p.customerGuidance,
        sprsWeight: p.sprsWeight,
        collectedEvidence: evidenceSummaries.get(p.id)?.items,
      }));
      const blob = await buildCmmcBinderDoc(practices, mode, filter);
      const suffix = filter === 'OPEN' ? '-open-items' : '';
      await triggerDownload(blob, `gp-binder-cmmc-l2${suffix}-${new Date().toISOString().slice(0, 10)}.docx`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setBinderError(`CMMC binder generation failed: ${msg}`);
    }
    finally { setBusy(false); }
  }

  async function handleCmmcChecklistDownload() {
    setChecklistBusy(true);
    try {
      // Build a BinderFramework shape so we can reuse the framework checklist generator
      const fwForChecklist: BinderFramework = {
        id: 'cmmc-l2',
        name: 'Cybersecurity Maturity Model Certification (CMMC) 2.0 Level 2',
        version: 'NIST SP 800-171r2 · 110 Practices',
        badgeLabel: 'CMMC 2.0 L2',
        accentColor: '#3B82F6',
        families: DOMAIN_ORDER.map(domain => ({
          abbrev: domain,
          name: DOMAIN_NAMES[domain as DomainCode] ?? domain,
          controls: CMMC_L2_PRACTICES
            .filter(p => p.domain === domain)
            .map(p => ({
              id: p.id,
              title: p.requirement.slice(0, 80) + (p.requirement.length > 80 ? '…' : ''),
              status: (p.status === 'NOT_MET' ? 'OPEN-POAM'
                : p.status === 'PARTIAL' ? 'PARTIAL'
                : 'MET') as 'MET' | 'PARTIAL' | 'OPEN-POAM',
              mechanism: p.platformEvidence,
              gpReceipt: p.evidenceArtifact ?? 'CRTA-CR',
              artifact: p.platformEvidence.slice(0, 80),
              poamId: p.poamMilestone ? `POA&M-${p.id}` : undefined,
            })),
        })).filter(f => f.controls.length > 0),
      };
      const blob = await buildFrameworkChecklistDoc(fwForChecklist);
      await triggerDownload(blob, `gp-checklist-cmmc-l2-${new Date().toISOString().slice(0, 10)}.docx`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setBinderError(`CMMC checklist generation failed: ${msg}`);
    }
    finally { setChecklistBusy(false); }
  }

  const handleScorecardPdf = async () => {
    setPdfBusy(true);
    try {
      const [{ pdf }, { ScorecardPdf }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("@/lib/cmmc-scorecard-pdf"),
      ]);
      const blob = await pdf(<ScorecardPdf />).toBlob();
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement("a");
      a.href     = url;
      a.download = `gp-cmmc-scorecard-${new Date().toISOString().slice(0, 10)}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error("Scorecard PDF failed:", e);
      alert("PDF generation failed. Check console.");
    } finally {
      setPdfBusy(false);
    }
  };

  const handleDownload = async () => {
    const token = getStoredToken() ?? "";
    const qs = domainFilter !== "ALL" ? `?domain=${domainFilter}` : "";
    const url = `${getApiBase()}/api/cmmc/evidence-pack${qs}`;
    const r = await fetch(url, {
      headers: apiHeaders({ "x-admin-key": localStorage.getItem("gp_admin_key") ?? "" }),
    });
    if (!r.ok) { alert("Evidence pack requires admin access."); return; }
    const blob = await r.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `gp-cmmc-evidence-pack-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  const handlePoamDownload = async () => {
    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);
    const assessedDate = "CMMC L2 Self-Assessment — Guardian Posse, LLC";

    // ── Helper: derive scheduled completion from milestone text ───────────────
    const dueDate = (milestone: string): string => {
      const m = milestone.match(/(\d+)\s*days?/i);
      const days = m ? parseInt(m[1]) : 180;
      return new Date(today.getTime() + days * 86_400_000).toISOString().slice(0, 10);
    };

    // ── Open POA&Ms: NOT_MET / PARTIAL with a milestone defined ─────────────
    let openIdx = 0;
    const openPoams: PoamRow[] = CMMC_L2_PRACTICES
      .filter(p => (p.status === "NOT_MET" || p.status === "PARTIAL") && p.poamMilestone)
      .map(p => ({
        itemIdentifier: `CMMC-${String(++openIdx).padStart(3, "0")}`,
        weaknessOrDeficiency: p.requirement + (p.gap ? ` — Gap: ${p.gap}` : ""),
        securityControl: p.id,
        poc: "Guardian Posse Platform Team",
        resourcesRequired: "Platform engineering + policy team (internal effort, no additional funding required)",
        scheduledCompletionDate: dueDate(p.poamMilestone!),
        milestonesWithDates: p.poamMilestone!,
        changesToMilestones: "",
        identifiedBy: assessedDate,
        riskLevel: p.status === "NOT_MET" ? "High" : "Medium",
        estimatedCost: "$0 (internal platform effort)",
        status: "Ongoing",
        comments: p.gap ?? "",
      }));

    // ── Completed items: MET controls that previously had a POA&M milestone ──
    let compIdx = 0;
    const completedPoams: PoamRow[] = CMMC_L2_PRACTICES
      .filter(p => p.status === "MET" && p.poamMilestone)
      .map(p => ({
        itemIdentifier: `CMMC-C${String(++compIdx).padStart(3, "0")}`,
        weaknessOrDeficiency: p.requirement,
        securityControl: p.id,
        poc: "Guardian Posse Platform Team",
        resourcesRequired: "N/A",
        scheduledCompletionDate: "N/A",
        milestonesWithDates: p.poamMilestone ?? "Completed",
        changesToMilestones: "",
        identifiedBy: assessedDate,
        riskLevel: "Low",
        estimatedCost: "N/A",
        status: `Completed ${todayStr}`,
        comments: "Control fully implemented and evidence verified.",
      }));

    // ── Baseline Accepted: NA controls (inherited / not applicable) ───────────
    let baIdx = 0;
    const baselineAccepted: PoamRow[] = CMMC_L2_PRACTICES
      .filter(p => p.status === "NA" || p.status === "INHERITED")
      .map(p => ({
        itemIdentifier: `CMMC-BA${String(++baIdx).padStart(3, "0")}`,
        weaknessOrDeficiency: p.requirement,
        securityControl: p.id,
        poc: "Compliance Program Manager",
        resourcesRequired: "N/A",
        scheduledCompletionDate: "N/A",
        milestonesWithDates: "N/A — Inherited control or not applicable to platform profile",
        changesToMilestones: "",
        identifiedBy: assessedDate,
        riskLevel: "N/A",
        estimatedCost: "N/A",
        status: "Risk Accepted",
        comments: p.status === "INHERITED"
          ? "Control fully inherited from IaaS/PaaS provider (SOC 2 Type II evidence on file)."
          : "Control determined not applicable to the Guardian Posse cloud-native platform profile.",
      }));

    // ── Build & download ──────────────────────────────────────────────────────
    const wb = buildPoamWorkbook({
      systemName: "Guardian Posse Platform",
      organizationName: "Guardian Posse, LLC",
      dateOfPoam: todayStr,
      dateOfLastUpdate: todayStr,
      issmName: "Guardian Posse Compliance Lead",
      issmEmail: "compliance@gpcybersecurity.com",
      isType: "Cloud / SaaS Platform",
      uid: "GP-CMMC-L2",
      openPoams,
      completedPoams,
      baselineAccepted,
    });
    await downloadPoamWorkbook(wb, `gp-cmmc-poam-${todayStr}.xlsx`);
  };

  const counts = statusCounts();

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Shield className="h-3 w-3" />
          <span>NIST SP 800-171r2 · CMMC 2.0 Level 2 · 110 Practices</span>
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">CMMC L2 Evidence Workspace</h1>
        <p className="text-muted-foreground text-sm max-w-3xl leading-relaxed">
          Consolidated system of record for CMMC Level 2 assessment preparation. All artifacts collected here conform to the Guardian Posse Evidence Package Standard, establishing a strict cryptographic receipt chain for every file.
        </p>
      </div>

      {/* ── Package Standard Guidance ──────────────────────────────────────── */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-5 space-y-3">
          <div className="flex items-center gap-2 text-primary">
            <CheckCircle2 className="h-4 w-4" />
            <h2 className="text-sm font-semibold tracking-wide uppercase">Evidence Package Standard</h2>
          </div>
          <p className="text-xs text-primary/80 leading-relaxed">
            Every submission must link to a specific control and yield a unique SHA-256 hash. The system guarantees that collected artifacts bind into the final DOCX package with explicit <strong>Document Control</strong>, <strong>Requirement</strong> statements, <strong>Implementation Mechanism</strong> mappings, <strong>Assessment Methodology</strong>, and a verifiable <strong>Receipt Chain</strong> for all <strong>Exact Artifacts</strong>.
          </p>
        </div>
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5 space-y-3">
          <div className="flex items-center gap-2 text-amber-500">
            <AlertCircle className="h-4 w-4" />
            <h2 className="text-sm font-semibold tracking-wide uppercase">Review & Attestation</h2>
          </div>
          <p className="text-xs text-amber-500/80 leading-relaxed">
            Uploading an artifact sets its state to <span className="font-semibold text-amber-400">Needs Review</span>. There is no automatic promotion to MET. Authorized reviewers must manually examine the file and cryptographic receipt chain before accepting the artifact into the permanent compliance record to fulfill the <strong>Review-Required Attestation</strong>.
          </p>
        </div>
      </div>

      {/* ── Primary Intake: Evidence Collection ───────────────────────────── */}
      <div id="manual-evidence" className="space-y-3 scroll-mt-20">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">Manual evidence upload &amp; ledger</h2>
          <Badge variant="outline" className="text-[10px] border-primary/30 bg-primary/10 text-primary">Cryptographic Receipt Bound</Badge>
        </div>
        <EvidenceCollectionCard onSummariesChange={handleSummariesChange} />
      </div>

      {/* ── Binder Tools ──────────────────────────────────────────────────── */}
      <div className="rounded-xl border border-zinc-800/60 bg-zinc-900/40 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-blue-400" />
          <h3 className="text-sm font-semibold text-zinc-200 uppercase tracking-wider">Assessor-Ready Binder Generation</h3>
        </div>
        <div className="flex flex-wrap gap-3">
          {/* Complete Binder */}
          <button
            onClick={() => handleCmmcBinderDownload('ALL')}
            disabled={binderBusy}
            title="Complete CMMC L2 Evidence Binder — one Word document with cover, evidence index, per-domain dividers, all 110 practices, and attestation. Ready to print and file."
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium border border-blue-500/40 bg-blue-500/10 text-blue-300 hover:bg-blue-500/20 hover:border-blue-500/60 rounded-lg transition-all disabled:opacity-40 disabled:cursor-wait shadow-sm"
          >
            {binderBusy ? <DocxLoader className="h-4 w-4 animate-spin" /> : <BookOpen className="h-4 w-4" />}
            {binderBusy ? 'Building Binder…' : 'Complete Binder .docx'}
          </button>

          {/* Evidence Checklist */}
          <button
            onClick={handleCmmcChecklistDownload}
            disabled={checklistBusy}
            title="Evidence Collection Checklist — landscape Word document with one checkbox row per practice. Use to track artifact collection as you assemble the physical binder."
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium border border-zinc-700 bg-zinc-800 text-zinc-300 hover:text-zinc-100 hover:border-zinc-500 rounded-lg transition-all disabled:opacity-40 disabled:cursor-wait shadow-sm"
          >
            {checklistBusy ? <DocxLoader className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
            {checklistBusy ? 'Building Checklist…' : 'Evidence Checklist .docx'}
          </button>

          {/* Open Items Focus Package */}
          <button
            onClick={() => handleCmmcBinderDownload('OPEN')}
            disabled={focusBusy}
            title="Remediation Focus Package — isolated binder for PARTIAL and NOT MET practices only. Designed for the remediation team."
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium border border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 hover:border-amber-500/60 rounded-lg transition-all disabled:opacity-40 disabled:cursor-wait shadow-sm"
          >
            {focusBusy ? <DocxLoader className="h-4 w-4 animate-spin" /> : <ArrowDownToLine className="h-4 w-4" />}
            {focusBusy ? 'Building Package…' : 'Remediation Package .docx'}
          </button>
        </div>
        <p className="text-[11px] text-zinc-400 max-w-4xl leading-relaxed">
          <strong className="text-zinc-300">Complete Binder</strong> — cover, index, domain dividers, per-practice pages, attestation, signature block.
          <span className="mx-2 text-zinc-600">|</span>
          <strong className="text-zinc-300">Checklist</strong> — landscape, checkbox per practice, reviewer initials + date columns.
          <span className="mx-2 text-zinc-600">|</span>
          <strong className="text-zinc-300">Remediation Package</strong> — focused sub-binder for PARTIAL &amp; NOT MET practices.
        </p>
        {/* Visible DOCX error feedback for binder tools */}
        {binderError && (
          <div
            role="alert"
            aria-live="assertive"
            className="flex items-start gap-2 text-xs bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-300"
          >
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span className="flex-1">{binderError}</span>
            <button
              onClick={() => setBinderError(null)}
              className="shrink-0 text-red-400 hover:text-red-200"
              aria-label="Dismiss binder error"
            >
              <DismissIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      <Tabs value={mode} onValueChange={v => setMode(v as typeof mode)}>
        <TabsList className="grid h-auto w-full grid-cols-1 gap-1 bg-zinc-900 border border-zinc-800 sm:inline-grid sm:w-auto sm:grid-cols-2">
          <TabsTrigger value="posture" className="gap-2 whitespace-normal py-2 sm:whitespace-nowrap">
            <Building2 className="h-4 w-4" />GP Platform Posture
          </TabsTrigger>
          <TabsTrigger value="customer" className="gap-2 whitespace-normal py-2 sm:whitespace-nowrap">
            <Users className="h-4 w-4" />Customer Evidence Generator
          </TabsTrigger>
        </TabsList>

        {/* ── GP POSTURE TAB ── */}
        <TabsContent value="posture" className="space-y-6 mt-6">
          <p className="text-sm text-muted-foreground">
            Guardian Posse's own CMMC L2 posture — what we've implemented, where we have evidence,
            and what remains in our POA&amp;M. All gaps are disclosed honestly; no control is
            claimed without a re-derivable artifact.
          </p>

          <div className="grid md:grid-cols-2 gap-4">
            <PostureScoreCard />
            <LivePostureCard />
          </div>

          <Card className="bg-zinc-900/60 border-zinc-800">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Coverage by Domain</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1">
              {DOMAIN_ORDER.map(d => <DomainSummaryRow key={d} domain={d} />)}
            </CardContent>
          </Card>

          <div className="flex flex-wrap gap-2 items-center">
            <span className="text-xs text-muted-foreground">Filter:</span>
            {(["ALL", "NOT_MET", "PARTIAL", "MET", "INHERITED", "NA"] as const).map(s => (
              <Button key={s} size="sm" variant={filterStatus === s ? "default" : "outline"}
                className="h-7 text-xs" onClick={() => setFilterStatus(s)}>
                {s === "ALL" ? `All (${totalPractices})` : `${s} (${counts[s as PracticeStatus]})`}
              </Button>
            ))}
            <Button size="sm" variant="outline" className="h-7 text-xs ml-auto gap-1" onClick={handleDownload}>
              <ArrowDownToLine className="h-3 w-3" />Evidence Pack
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-xs gap-1 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/10" onClick={handlePoamDownload}>
              <ArrowDownToLine className="h-3 w-3" />POA&amp;M (.xlsx)
            </Button>
            <Button size="sm" variant="outline" disabled={pdfBusy}
              className="h-7 text-xs gap-1 border-sky-500/30 text-sky-300 hover:bg-sky-500/10 disabled:opacity-50"
              onClick={handleScorecardPdf}>
              <FileText className="h-3 w-3" />{pdfBusy ? "Generating…" : "Scorecard PDF"}
            </Button>
          </div>

          <div className="flex flex-wrap gap-1.5 items-center">
            <span className="text-xs text-muted-foreground">Domain:</span>
            <Button size="sm" variant={domainFilter === "ALL" ? "default" : "ghost"}
              className="h-6 text-xs px-2" onClick={() => setDomainFilter("ALL")}>All</Button>
            {DOMAIN_ORDER.map(d => (
              <Button key={d} size="sm" variant={domainFilter === d ? "default" : "ghost"}
                className="h-6 text-xs px-2 font-mono" onClick={() => setDomainFilter(d)}>{d}</Button>
            ))}
          </div>

          <div>
            {(domainFilter === "ALL" ? DOMAIN_ORDER : [domainFilter]).map(d => (
              <DomainSection
                key={d}
                domain={d}
                mode="posture"
                filterStatus={filterStatus}
                evidenceSummaries={evidenceSummaries}
              />
            ))}
          </div>
        </TabsContent>

        {/* ── CUSTOMER EVIDENCE TAB ── */}
        <TabsContent value="customer" className="space-y-6 mt-6">
          <div className="bg-sky-500/5 border border-sky-500/20 rounded-lg p-4 text-sm">
            <p className="text-sky-200 font-semibold mb-1">For OSC Customers Preparing for CMMC Assessment</p>
            <p className="text-sky-200/70">
              This view shows how your organization can use the Guardian Posse platform's capabilities
              as evidence artifacts in your own CMMC L2 assessment. CMMC assessors use three methods:
              <strong className="text-sky-300"> Examine</strong> (review documentation),
              <strong className="text-sky-300"> Interview</strong> (ask personnel), and
              <strong className="text-sky-300"> Test</strong> (observe system behavior).
              The platform provides Examine and Test artifacts; organizational processes supply Interview.
            </p>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <Card className="bg-zinc-900/60 border-zinc-800">
              <CardContent className="pt-4">
                <p className="text-2xl font-bold text-emerald-400 tabular-nums">
                  {CMMC_L2_PRACTICES.filter(p => p.evidenceMethods.includes("Test")).length}
                </p>
                <p className="text-sm text-muted-foreground">Practices with Test artifacts</p>
                <p className="text-xs text-muted-foreground/60 mt-1">Live system behavior you can demonstrate</p>
              </CardContent>
            </Card>
            <Card className="bg-zinc-900/60 border-zinc-800">
              <CardContent className="pt-4">
                <p className="text-2xl font-bold text-violet-400 tabular-nums">
                  {CMMC_L2_PRACTICES.filter(p => p.evidenceMethods.includes("Examine")).length}
                </p>
                <p className="text-sm text-muted-foreground">Practices with Examine artifacts</p>
                <p className="text-xs text-muted-foreground/60 mt-1">Documentation and records</p>
              </CardContent>
            </Card>
            <Card className="bg-zinc-900/60 border-zinc-800">
              <CardContent className="pt-4">
                <p className="text-2xl font-bold text-blue-400 tabular-nums">
                  {CMMC_L2_PRACTICES.filter(p => p.status === "NA" || p.status === "INHERITED").length}
                </p>
                <p className="text-sm text-muted-foreground">Practices N/A or inherited</p>
                <p className="text-xs text-muted-foreground/60 mt-1">Cloud SaaS boundary — document in SSP</p>
              </CardContent>
            </Card>
          </div>

          <Card className="bg-zinc-900/60 border-zinc-800">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <ChevronRight className="h-4 w-4 text-primary" />Pre-Assessment Evidence Checklist
              </CardTitle>
              <CardDescription>Before your C3PAO assessment — documents to prepare</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid sm:grid-cols-2 gap-2 text-sm">
                {[
                  ["System Security Plan (SSP)",          "CA.L2-3.12.4", "Use OSCAL export as machine-readable supplement"],
                  ["Plan of Action & Milestones (POA&M)", "CA.L2-3.12.2", "Convert this page's gap list to formal POA&M with owners"],
                  ["Account Management Policy",           "AC.L1-3.1.1",  "Document onboarding, modification, termination procedures"],
                  ["Incident Response Plan",              "IR.L2-3.6.1",  "Wire to platform incident tracking endpoint"],
                  ["Security Awareness Training Records", "AT.L2-3.2.1",  "DoD Cyber Awareness Challenge completion certificates"],
                  ["Risk Assessment (NIST SP 800-30)",    "RA.L2-3.11.1", "Threat sources, likelihood/impact ratings"],
                  ["Personnel Screening Records",         "PS.L2-3.9.1",  "Background check records prior to CUI access"],
                  ["Vulnerability Scan Reports",          "RA.L2-3.11.2", "Quarterly scans with remediation records"],
                  ["CUI Scope Definition",                "AC.L2-3.1.3",  "What data is CUI? Where does it flow?"],
                  ["Audit Trail Export",                  "AU.L2-3.3.1",  "GET /api/admin/audit/trail — live evidence"],
                  ["Enclave Posture Report",              "CA.L2-3.12.3", "GET /api/cmmc/posture — timestamp-verified"],
                  ["SSL Labs Report",                     "SC.L2-3.13.8", "TLS configuration evidence"],
                ].map(([doc, practice, note]) => (
                  <div key={doc} className="flex gap-2 bg-zinc-800/40 rounded p-2 border border-zinc-700/30">
                    <CheckCircle2 className="h-4 w-4 text-zinc-500 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-medium text-xs">{doc}</p>
                      <p className="text-[10px] font-mono text-primary/70">{practice}</p>
                      <p className="text-[10px] text-muted-foreground">{note}</p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="flex flex-wrap gap-1.5 items-center">
            <span className="text-xs text-muted-foreground">Domain:</span>
            <Button size="sm" variant={domainFilter === "ALL" ? "default" : "ghost"} className="h-6 text-xs px-2"
              onClick={() => setDomainFilter("ALL")}>All</Button>
            {DOMAIN_ORDER.map(d => (
              <Button key={d} size="sm" variant={domainFilter === d ? "default" : "ghost"}
                className="h-6 text-xs px-2 font-mono" onClick={() => setDomainFilter(d)}>{d}</Button>
            ))}
          </div>

          <div>
            {(domainFilter === "ALL" ? DOMAIN_ORDER : [domainFilter]).map(d => (
              <DomainSection
                key={d}
                domain={d}
                mode="customer"
                filterStatus="ALL"
                evidenceSummaries={evidenceSummaries}
              />
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
