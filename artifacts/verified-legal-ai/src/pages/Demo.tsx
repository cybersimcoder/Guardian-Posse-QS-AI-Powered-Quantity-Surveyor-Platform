import { useEffect, useRef, useState } from "react";
import {
  ShieldCheck,
  ScrollText,
  Gavel,
  Swords,
  FileSearch,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowRight,
  BookOpen,
  Sparkles,
  ShieldAlert,
  Ban,
  Layers,
  Database,
  Link2,
  History,
  Hash,
  Shield,
  Network,
  Download,
} from "lucide-react";
import { Link } from "wouter";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import {
  fetchScenarios,
  runVerification,
  type VerificationResult,
  type AgentReport,
  type SeedScenario,
  type RegulatoryEvidenceItem,
  type EvidenceStatus,
  type VerifiableBundle,
  type DisclosureProof,
  type AssuranceCase,
  type AssuranceNode,
} from "@/lib/api";
import { verifyDisclosure } from "@/lib/bundleVerify";
import {
  verifyAssuranceCase,
  exportGSN,
  exportSACM,
  downloadJson,
} from "@/lib/assuranceCase";
import { downloadBundle } from "@/lib/bundleExport";
import { PATENT_07, PATENT_08, PATENT_11, PATENT_12, patentLabel } from "@/lib/patent";

const AGENT_ICONS: Record<string, React.ReactNode> = {
  citation: <FileSearch className="w-4 h-4" />,
  "good-law": <Gavel className="w-4 h-4" />,
  adversarial: <Swords className="w-4 h-4" />,
  provenance: <ScrollText className="w-4 h-4" />,
};

const FALLBACK_SCENARIOS: SeedScenario[] = [
  { key: "non-compete", label: "Is a nationwide employee non-compete enforceable?", jurisdiction: "United States (federal + state)" },
  { key: "fair-use", label: "Is training an AI model on copyrighted works fair use?", jurisdiction: "United States (federal)" },
  { key: "at-will", label: "Can an at-will employee challenge their termination?", jurisdiction: "United States (federal + state)" },
];

type Phase = "idle" | "drafting" | "verifying" | "done" | "error";

function statusMeta(status: AgentReport["status"]) {
  switch (status) {
    case "pass":
      return { icon: <CheckCircle2 className="w-4 h-4" />, color: "text-emerald-400", bg: "bg-emerald-500/[0.08]", border: "border-emerald-500/30", label: "Pass" };
    case "fail":
      return { icon: <XCircle className="w-4 h-4" />, color: "text-red-400", bg: "bg-red-500/[0.08]", border: "border-red-500/30", label: "Fail" };
    default:
      return { icon: <AlertTriangle className="w-4 h-4" />, color: "text-amber-400", bg: "bg-amber-500/[0.08]", border: "border-amber-500/30", label: "Flagged" };
  }
}

function confColor(c: number) {
  if (c >= 85) return "bg-emerald-500";
  if (c >= 70) return "bg-amber-500";
  if (c >= 50) return "bg-orange-500";
  return "bg-red-500";
}

export default function Demo() {
  const [question, setQuestion] = useState("");
  const [jurisdiction, setJurisdiction] = useState("");
  const [scenarios, setScenarios] = useState<SeedScenario[]>(FALLBACK_SCENARIOS);
  const [phase, setPhase] = useState<Phase>("idle");
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [revealCount, setRevealCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    fetchScenarios().then((s) => {
      if (s.length) setScenarios(s);
    });
    return () => timers.current.forEach(clearTimeout);
  }, []);

  const busy = phase === "drafting" || phase === "verifying";

  function clearTimers() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }

  async function run(q: string, j: string) {
    if (busy) return;
    const trimmed = q.trim();
    if (trimmed.length < 6) {
      setError("Enter a legal question (at least a few words).");
      return;
    }
    clearTimers();
    setError(null);
    setResult(null);
    setRevealCount(0);
    setPhase("drafting");

    try {
      // Give the "drafting" stage a beat so the pipeline reads as sequential.
      const [res] = await Promise.all([
        runVerification(trimmed, j.trim()),
        new Promise((r) => setTimeout(r, 1100)),
      ]);
      setResult(res);
      setPhase("verifying");

      // Staged reveal of each verification agent.
      res.agents.forEach((_, i) => {
        timers.current.push(
          setTimeout(() => {
            setRevealCount(i + 1);
            if (i === res.agents.length - 1) {
              timers.current.push(setTimeout(() => setPhase("done"), 700));
            }
          }, 850 * (i + 1)),
        );
      });
    } catch (e: any) {
      setError(e?.message ?? "Something went wrong.");
      setPhase("error");
    }
  }

  function loadScenario(s: SeedScenario) {
    setQuestion(s.label);
    setJurisdiction(s.jurisdiction);
    run(s.label, s.jurisdiction);
  }

  const showPipeline = phase !== "idle";

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="flex-1">
        <div className="container mx-auto px-4 md:px-8 py-10 max-w-5xl">
          {/* Intro */}
          <div className="mb-8">
            <div className="flex items-start justify-between gap-4">
              <p className="text-xs font-mono uppercase tracking-wider text-primary mb-2 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Verification Workspace
              </p>
              <div className="flex items-center gap-2">
                <Link
                  href="/corpus"
                  className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
                  data-testid="link-corpus"
                >
                  <Database className="w-3.5 h-3.5" /> Knowledgebase
                </Link>
                <Link
                  href="/replay"
                  className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
                  data-testid="link-replay"
                >
                  <History className="w-3.5 h-3.5" /> Run ledger
                </Link>
              </div>
            </div>
            <h1 className="text-2xl md:text-3xl font-serif font-bold text-foreground tracking-tight">
              From thesis to verified answer
            </h1>
            <p className="text-sm text-muted-foreground mt-2 max-w-2xl leading-relaxed">
              Ask a legal question. A drafting model proposes an answer, then four independent agents interrogate it —
              checking that every authority is real, still good law, and survives the opposing argument — before anything
              is shown to you with a confidence score and a full audit trail.
            </p>
          </div>

          {/* Input card */}
          <div className="rounded-xl border border-border bg-card p-5 md:p-6 shadow-sm">
            <label className="block text-xs font-medium text-foreground mb-1.5">Legal question</label>
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g. Is a nationwide non-compete enforceable against a software engineer?"
              rows={3}
              disabled={busy}
              data-testid="input-question"
              className="w-full resize-none rounded-md border border-input bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/40 disabled:opacity-60"
            />
            <div className="flex flex-col sm:flex-row gap-3 mt-3">
              <input
                value={jurisdiction}
                onChange={(e) => setJurisdiction(e.target.value)}
                placeholder="Jurisdiction (optional) — e.g. California"
                disabled={busy}
                data-testid="input-jurisdiction"
                className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/40 disabled:opacity-60"
              />
              <button
                onClick={() => run(question, jurisdiction)}
                disabled={busy}
                data-testid="button-run"
                className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md bg-primary px-5 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                {busy ? "Verifying…" : "Run verification"}
              </button>
            </div>

            {error && (
              <p className="mt-3 text-sm text-red-600 flex items-center gap-1.5" data-testid="text-error">
                <AlertTriangle className="w-4 h-4" /> {error}
              </p>
            )}

            <div className="mt-4 pt-4 border-t border-border">
              <p className="text-xs text-muted-foreground mb-2">Or try a prepared example:</p>
              <div className="flex flex-wrap gap-2">
                {scenarios.map((s) => (
                  <button
                    key={s.key}
                    onClick={() => loadScenario(s)}
                    disabled={busy}
                    data-testid={`chip-${s.key}`}
                    className="rounded-full border border-border bg-background px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground disabled:opacity-60"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Pipeline */}
          {showPipeline && (
            <div className="mt-8 space-y-6">
              {/* Stage 1: draft */}
              <PipelineStep
                index={1}
                title="Drafting model — initial thesis"
                state={phase === "drafting" ? "running" : "done"}
              >
                {phase === "drafting" ? (
                  <ShimmerLines />
                ) : result ? (
                  <div className="rounded-md bg-muted/60 border border-border px-3.5 py-3">
                    <p className="text-xs font-mono uppercase tracking-wide text-muted-foreground mb-1">Unverified draft</p>
                    <p className="text-sm text-foreground leading-relaxed">{result.draftThesis}</p>
                  </div>
                ) : null}
              </PipelineStep>

              {/* Stage 2: agents */}
              {result && (
                <PipelineStep
                  index={2}
                  title="Verification gate — four independent agents"
                  state={phase === "done" ? "done" : "running"}
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    {result.agents.map((agent, i) => (
                      <AgentCard key={agent.id || i} agent={agent} revealed={revealCount > i} />
                    ))}
                  </div>
                </PipelineStep>
              )}

              {/* Stage 3: verified answer */}
              {result && phase === "done" && (
                <PipelineStep index={3} title="Verified answer" state="done" highlight>
                  <VerifiedAnswer result={result} />
                </PipelineStep>
              )}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}

function PipelineStep({
  index,
  title,
  state,
  highlight,
  children,
}: {
  index: number;
  title: string;
  state: "running" | "done";
  highlight?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={`rounded-xl border p-5 ${highlight ? "border-primary/30 bg-primary/[0.03]" : "border-border bg-card"} shadow-sm`}>
      <div className="flex items-center gap-2.5 mb-4">
        <span
          className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
            state === "running" ? "bg-muted text-muted-foreground" : "bg-primary text-primary-foreground"
          }`}
        >
          {state === "running" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : index}
        </span>
        <h2 className="text-sm font-semibold text-foreground tracking-tight">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function AgentCard({ agent, revealed }: { agent: AgentReport; revealed: boolean }) {
  if (!revealed) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-background px-4 py-3.5 flex items-center gap-2.5 text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin" />
        <div className="flex items-center gap-1.5 text-sm">
          {AGENT_ICONS[agent.id] ?? <ShieldCheck className="w-4 h-4" />}
          <span>{agent.name}</span>
        </div>
        <span className="ml-auto text-xs">running…</span>
      </div>
    );
  }
  const meta = statusMeta(agent.status);
  return (
    <div className={`rounded-lg border ${meta.border} ${meta.bg} px-4 py-3.5 animate-in fade-in slide-in-from-bottom-1 duration-300`}>
      <div className="flex items-center gap-2 mb-1">
        <span className="text-primary">{AGENT_ICONS[agent.id] ?? <ShieldCheck className="w-4 h-4" />}</span>
        <span className="text-sm font-semibold text-foreground">{agent.name}</span>
        <span className={`ml-auto inline-flex items-center gap-1 text-xs font-medium ${meta.color}`}>
          {meta.icon}
          {meta.label}
        </span>
      </div>
      <p className="text-xs text-muted-foreground mb-2">{agent.role}</p>
      <p className="text-sm text-foreground mb-2 leading-relaxed">{agent.summary}</p>
      <ul className="space-y-1">
        {agent.findings.map((f, i) => (
          <li key={i} className="flex gap-1.5 text-xs text-muted-foreground leading-relaxed">
            <ArrowRight className="w-3 h-3 mt-0.5 shrink-0 text-primary" />
            <span>{f}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function VerifiedAnswer({ result }: { result: VerificationResult }) {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <VerdictBadge verdict={result.verdict} />
          <span className="text-xs text-muted-foreground">
            Source: {result.source === "ai" ? "live model + verification" : "curated example"}
          </span>
        </div>
        <div className="flex items-center gap-2 min-w-[200px]">
          <div className="flex-1">
            <div className="flex justify-between text-xs mb-1">
              <span className="text-muted-foreground">Confidence</span>
              <span className="font-medium text-foreground">{result.confidence}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
              <div className={`h-full rounded-full ${confColor(result.confidence)} transition-all duration-700`} style={{ width: `${result.confidence}%` }} />
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <p className="text-xs text-muted-foreground">{result.confidenceLabel}</p>
        {typeof result.rawConfidence === "number" && result.calibration && (
          <span className="text-[11px] text-muted-foreground/80">
            {result.calibration.applied
              ? `· calibrated from ${result.rawConfidence}% (${result.calibration.basis})`
              : `· uncalibrated (${result.calibration.basis})`}
          </span>
        )}
        <PatentMarker label={patentLabel(PATENT_08)} title="Platt Calibration Formal Bounds — Invention #08" />
      </div>

      <p className="text-[15px] text-foreground leading-relaxed">{result.verifiedAnswer}</p>

      {result.citations.length > 0 && (
        <div>
          <p className="text-xs font-mono uppercase tracking-wide text-muted-foreground mb-2 flex items-center gap-1.5 flex-wrap">
            <BookOpen className="w-3.5 h-3.5" /> Authorities cited
            <PatentMarker label={patentLabel(PATENT_07)} title="Legal Citation Round-Trip Attestation — Invention #07" />
          </p>
          <div className="space-y-1.5">
            {result.citations.map((c, i) => (
              <div key={i} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-md border border-border bg-background px-3 py-2">
                <span className="text-sm font-medium text-foreground">{c.authority}</span>
                {c.grounded && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">
                    <Link2 className="w-2.5 h-2.5" /> grounded
                  </span>
                )}
                {c.pinpoint && <span className="text-xs text-muted-foreground">{c.pinpoint}</span>}
                <span className="text-xs text-muted-foreground">· {c.type}</span>
                <span className="ml-auto text-xs font-medium text-primary">{c.treatment}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {result.audit?.lcraChain && result.audit.lcraChain.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer text-xs font-mono uppercase tracking-wide text-muted-foreground hover:text-foreground flex items-center gap-1.5 flex-wrap">
            <Link2 className="w-3.5 h-3.5" /> Citation attestation chain
            <span className="ml-1 rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400 normal-case tracking-normal">
              {result.audit.lcraChain.length} grounded link{result.audit.lcraChain.length === 1 ? "" : "s"}
            </span>
            <PatentMarker label={patentLabel(PATENT_07)} title="Invention #07 — Legal Citation Round-Trip Attestation" />
          </summary>
          <div className="mt-2 rounded-lg border border-sky-500/30 bg-sky-500/[0.06] p-3 space-y-2">
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Each grounded citation is HMAC-bound to the corpus document it was retrieved from
              at run time (<code className="font-mono">lcraTag = HMAC(key, &#123;queryHash, docId, contentHash, citation, position[, prevTag]&#125;)</code>).
              If the corpus changes, the tag will no longer verify — detecting citation drift.
              The <code className="font-mono">chained</code> flag means this link's tag also binds the previous citation's tag,
              making reordering detectable.
            </p>
            <div className="space-y-1.5">
              {result.audit.lcraChain.map((link, i) => (
                <div key={i} className="rounded-md border border-sky-500/20 bg-background px-3 py-2 text-[11px] space-y-0.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <Hash className="w-3 h-3 text-sky-400 shrink-0" />
                    <span className="font-medium text-foreground">{link.citationText}</span>
                    {link.chained && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-medium text-sky-400">
                        <Link2 className="w-2 h-2" /> chain-bound
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-[10px] text-muted-foreground grid grid-cols-[auto_1fr] gap-x-2">
                    <span className="text-muted-foreground/60">tag</span>
                    <span className="truncate">{link.tag.slice(0, 24)}…</span>
                    <span className="text-muted-foreground/60">content</span>
                    <span className="truncate">{link.contentHash.slice(0, 24)}…</span>
                    {link.prevTag && (
                      <>
                        <span className="text-muted-foreground/60">prev</span>
                        <span className="truncate">{link.prevTag.slice(0, 24)}…</span>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[10px] text-muted-foreground/70 font-mono">
              Formal proofs: LCRA_Properties.thy · Patent application filed 2026-06-22 (Invention #07)
            </p>
          </div>
        </details>
      )}

      {result.grounding?.used && result.grounding.passages.length > 0 && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/[0.06] p-3">
          <p className="text-xs font-mono uppercase tracking-wide text-emerald-400 mb-2 flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5" /> Knowledgebase grounding
            <span className="ml-1 rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">
              {result.grounding.passageCount} excerpt{result.grounding.passageCount === 1 ? "" : "s"}
            </span>
          </p>
          <p className="text-[11px] text-muted-foreground mb-2 leading-relaxed">
            The verification pass checked this answer against the firm's uploaded corpus. Excerpts retrieved as ground truth:
          </p>
          <div className="space-y-1.5">
            {result.grounding.passages.map((p, i) => (
              <details key={i} className="rounded-md border border-emerald-500/20 bg-background px-3 py-2">
                <summary className="cursor-pointer list-none">
                  <span className="text-sm font-medium text-foreground">{p.citation || p.title}</span>
                  {p.sectionRef && <span className="ml-1.5 text-xs text-muted-foreground">{p.sectionRef}</span>}
                  {p.jurisdiction && <span className="ml-1.5 text-xs text-muted-foreground">· {p.jurisdiction}</span>}
                  {p.goodLawStatus && p.goodLawStatus !== "good" && (
                    <span className="ml-1.5 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-400">
                      {p.goodLawStatus} law
                    </span>
                  )}
                </summary>
                <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed whitespace-pre-wrap">{p.excerpt}</p>
              </details>
            ))}
          </div>
        </div>
      )}

      {result.caveats.length > 0 && (
        <div>
          <p className="text-xs font-mono uppercase tracking-wide text-muted-foreground mb-2 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" /> Caveats
          </p>
          <ul className="space-y-1">
            {result.caveats.map((c, i) => (
              <li key={i} className="flex gap-1.5 text-sm text-muted-foreground leading-relaxed">
                <span className="text-amber-500 mt-0.5">·</span>
                <span>{c}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.passes && result.passes.length > 0 && (
        <div>
          <p className="text-xs font-mono uppercase tracking-wide text-muted-foreground mb-2 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5" /> Independent passes
          </p>
          <ol className="space-y-1.5">
            {result.passes.map((p, i) => (
              <li key={i} className="flex gap-2 text-xs text-muted-foreground leading-relaxed">
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[9px] font-semibold text-primary">
                  {i + 1}
                </span>
                <span>{p}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      <details className="group">
        <summary className="cursor-pointer text-xs font-mono uppercase tracking-wide text-muted-foreground hover:text-foreground flex items-center gap-1.5">
          <ScrollText className="w-3.5 h-3.5" /> Provenance trail
        </summary>
        <ol className="mt-2 space-y-1.5 border-l border-border pl-4">
          {result.provenance.map((p, i) => (
            <li key={i} className="text-xs text-muted-foreground leading-relaxed relative">
              <span className="absolute -left-[1.30rem] top-0.5 flex h-3 w-3 items-center justify-center rounded-full bg-primary/15 text-[9px] font-semibold text-primary">
                {i + 1}
              </span>
              {p}
            </li>
          ))}
        </ol>
      </details>

      {result.audit && (
        <details className="group">
          <summary className="cursor-pointer text-xs font-mono uppercase tracking-wide text-muted-foreground hover:text-foreground flex items-center gap-1.5">
            <ScrollText className="w-3.5 h-3.5" /> Audit record
            <span className="ml-1 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground normal-case tracking-normal">
              {result.audit.persisted ? "logged" : "not stored"}
            </span>
          </summary>
          <div className="mt-2 space-y-2 rounded-md border border-border bg-background p-3">
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Every run is pinned to an explicit engine configuration and recorded so it can be
              re-run and checked for stability. The model passes are stochastic; the verdict and
              grounded-citation set are the stable contract.
            </p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
              <AuditRow label="Run ID" value={result.audit.runId} mono />
              <AuditRow label="Engine" value={result.audit.engineVersion} mono />
              <AuditRow label="Model" value={result.audit.model} mono />
              <AuditRow
                label="Prompts"
                value={`${result.audit.promptVersions.draft} / ${result.audit.promptVersions.verify}`}
                mono
              />
              <AuditRow
                label="Temperatures"
                value={`${result.audit.temperatures.draft ?? "—"} / ${result.audit.temperatures.verify ?? "—"}`}
                mono
              />
              <AuditRow
                label="Confidence"
                value={`${result.audit.rawConfidence}% raw → ${result.audit.calibratedConfidence}%`}
              />
              <AuditRow
                label="Grounded cites"
                value={`${result.audit.groundedCitationCount} / ${result.audit.citationCount}`}
              />
              <AuditRow label="Passages" value={String(result.audit.passageCount)} />
              <AuditRow label="Input hash" value={result.audit.inputHash.slice(0, 16) + "…"} mono />
              <AuditRow label="Output hash" value={result.audit.outputHash.slice(0, 16) + "…"} mono />
              <AuditRow label="Latency" value={`${result.audit.latencyMs} ms`} />
            </dl>
            <p className="text-[11px] text-muted-foreground/80 leading-relaxed border-t border-border pt-2">
              {result.audit.thresholdContract}
            </p>
          </div>
        </details>
      )}

      {result.audit?.regulatoryEvidence && result.audit.regulatoryEvidence.length > 0 && (
        <RegulatoryEvidencePanel items={result.audit.regulatoryEvidence} />
      )}

      {result.audit?.bundle && <BundlePanel bundle={result.audit.bundle} />}

      {result.audit?.assuranceCase && <AssuranceCasePanel ac={result.audit.assuranceCase} />}

      <p className="text-[11px] text-muted-foreground border-t border-border pt-3">
        Demonstration only — not legal advice and not a substitute for a licensed attorney.
      </p>
    </div>
  );
}

function RegulatoryEvidencePanel({ items }: { items: RegulatoryEvidenceItem[] }) {
  return (
    <details className="group">
      <summary className="cursor-pointer text-xs font-mono uppercase tracking-wide text-muted-foreground hover:text-foreground flex items-center gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5" /> Regulatory evidence
        <span className="ml-1 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground normal-case tracking-normal">
          {items.length} items · ABA · NIST AI RMF · EU AI Act
        </span>
      </summary>
      <div className="mt-2 space-y-2 rounded-md border border-border bg-background p-3">
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          Deterministic regulatory annotations computed from this run's actual output — not
          generic claims. Each item cites the specific audit field that evidences it.
          "Requires-human" means the record is produced but professional judgment is required.
        </p>
        <div className="space-y-2 mt-1">
          {items.map((item) => (
            <RegulatoryItem key={`${item.framework}-${item.ruleId}`} item={item} />
          ))}
        </div>
        <p className="text-[10px] text-muted-foreground/60 border-t border-border pt-2 mt-2">
          <a href="/verified-legal-ai/certification" className="hover:text-primary transition-colors underline">
            View complete certification package →
          </a>
        </p>
      </div>
    </details>
  );
}

function RegulatoryItem({ item }: { item: RegulatoryEvidenceItem }) {
  const { badge, border, bg } = evidenceStatusMeta(item.status);
  return (
    <div className={`rounded border ${border} ${bg} px-3 py-2.5 space-y-1`}>
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-[10px] font-semibold text-foreground/80 shrink-0">
            {item.framework}
          </span>
          <span className="text-muted-foreground/50">·</span>
          <span className="font-mono text-[10px] font-bold text-foreground shrink-0">{item.ruleId}</span>
          <span className="text-xs text-muted-foreground truncate hidden sm:block">{item.requirement}</span>
        </div>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-medium uppercase tracking-wide ${badge}`}>
          {item.status.replace("-", " ")}
        </span>
      </div>
      <p className="text-xs text-muted-foreground leading-relaxed sm:hidden">{item.requirement}</p>
      <p className="text-[11px] text-muted-foreground leading-relaxed">{item.evidence}</p>
      <p className="font-mono text-[9px] text-muted-foreground/50">{item.runArtifact}</p>
    </div>
  );
}

function evidenceStatusMeta(status: EvidenceStatus) {
  switch (status) {
    case "evidenced":
      return {
        badge: "bg-emerald-500/20 text-emerald-400",
        border: "border-emerald-500/30",
        bg: "bg-emerald-500/[0.06]",
      };
    case "partial":
      return {
        badge: "bg-amber-500/20 text-amber-400",
        border: "border-amber-500/30",
        bg: "bg-amber-500/[0.06]",
      };
    case "requires-human":
      return {
        badge: "bg-sky-500/20 text-sky-400",
        border: "border-sky-500/30",
        bg: "bg-sky-500/[0.06]",
      };
    default:
      return {
        badge: "bg-muted text-muted-foreground",
        border: "border-border",
        bg: "bg-background",
      };
  }
}

const LEAF_TITLES: Record<string, string> = {
  input: "Input commitment",
  output: "Output commitment",
  grounding: "Grounding commitment",
  "lcra-head": "LCRA chain head",
  "confidence-cert": "Confidence certificate",
  "regulatory-map": "Regulatory evidence map",
};

function DisclosureRow({
  bundle,
  disclosure,
  tampered,
}: {
  bundle: VerifiableBundle;
  disclosure: DisclosureProof;
  tampered: boolean;
}) {
  // When "tampered" is on, corrupt the disclosed value to prove that a swapped
  // value no longer folds to the published root. The recomputation runs entirely
  // in the browser via the same SHA-256 the server uses — no server trust.
  const shown: DisclosureProof = tampered
    ? { ...disclosure, value: disclosure.value.replace(/.$/, (c) => (c === "0" ? "1" : "0")) }
    : disclosure;
  const ok = verifyDisclosure(bundle, shown);
  return (
    <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-2.5 py-1.5">
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-foreground">{LEAF_TITLES[disclosure.label] ?? disclosure.label}</p>
        <p className="font-mono text-[10px] text-muted-foreground break-all">
          {shown.value.slice(0, 24)}… · {shown.proof.length}-step proof
        </p>
      </div>
      {ok ? (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
          <CheckCircle2 className="w-3 h-3" /> Folds to root
        </span>
      ) : (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-500/10 px-1.5 py-0.5 text-[10px] font-medium text-red-400">
          <XCircle className="w-3 h-3" /> Root mismatch
        </span>
      )}
    </div>
  );
}

function BundlePanel({ bundle }: { bundle: VerifiableBundle }) {
  const [tampered, setTampered] = useState(false);
  return (
    <details className="group">
      <summary className="cursor-pointer text-xs font-mono uppercase tracking-wide text-muted-foreground hover:text-foreground flex items-center gap-1.5">
        <Layers className="w-3.5 h-3.5" /> Compliance bundle
        <PatentMarker label={patentLabel(PATENT_11)} title="Invention #11 — Verifiable Compliance Bundle" />
      </summary>
      <div className="mt-2 space-y-3 rounded-md border border-border bg-background p-3">
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          The six per-run compliance artifacts are bound into one Merkle root with domain-separated
          leaf/node hashing. The two non-privileged leaves ship with selective-disclosure proofs you
          can verify here — the privileged leaves (question, answer, grounding, citation chain) stay
          hidden. Each run's root links to the previous run's, so deleted or reordered runs are
          detectable. Merkle trees and hash chains are classical; the novelty is the combination.
        </p>

        <div className="rounded-md border border-dashed border-border bg-muted/20 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-foreground">Re-verify it yourself, offline</p>
              <p className="text-[10px] text-muted-foreground leading-relaxed">
                Download the bundle and recompute every hash with a standalone verifier — no server,
                no trust in this UI.
              </p>
            </div>
            <button
              type="button"
              onClick={() => downloadBundle(bundle)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
            >
              <Download className="w-3.5 h-3.5" /> Download bundle
            </button>
          </div>
          <p className="mt-1.5 text-[10px] text-muted-foreground/70 leading-relaxed">
            Verify offline with{" "}
            <a
              href={`${import.meta.env.BASE_URL}verify-bundle.html`}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-foreground underline underline-offset-2 hover:text-primary"
            >
              the standalone page
            </a>{" "}
            or <code className="rounded bg-muted px-1 py-0.5">node scripts/verify-bundle.mjs &lt;file&gt;</code>.
          </p>
        </div>

        <dl className="grid grid-cols-1 gap-y-1.5 text-[11px]">
          <AuditRow label="Bundle root" value={bundle.root.slice(0, 32) + "…"} mono />
          <AuditRow
            label="Previous root"
            value={bundle.prevRoot ? bundle.prevRoot.slice(0, 32) + "…" : "— (genesis run)"}
            mono
          />
          <AuditRow label="Chained head" value={bundle.chainedHead.slice(0, 32) + "…"} mono />
        </dl>

        <div>
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground/70 mb-1.5">
            Six committed leaves
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {bundle.leaves.map((leaf) => (
              <div
                key={leaf.label}
                className="flex items-center justify-between gap-1 rounded border border-border px-2 py-1"
              >
                <span className="text-[10px] text-foreground truncate">
                  {LEAF_TITLES[leaf.label] ?? leaf.label}
                </span>
                <span
                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-medium ${
                    leaf.disclosable
                      ? "bg-sky-500/10 text-sky-400"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {leaf.disclosable ? "disclosable" : "private"}
                </span>
              </div>
            ))}
          </div>
        </div>

        {bundle.disclosure.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground/70">
                Selective-disclosure verification
              </p>
              <button
                type="button"
                onClick={() => setTampered((t) => !t)}
                className={`rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                  tampered
                    ? "border-red-500/50 bg-red-500/20 text-red-400"
                    : "border-border bg-muted/40 text-muted-foreground hover:text-foreground"
                }`}
              >
                {tampered ? "Tampering: ON" : "Simulate tamper"}
              </button>
            </div>
            {bundle.disclosure.map((d) => (
              <DisclosureRow key={d.label} bundle={bundle} disclosure={d} tampered={tampered} />
            ))}
            <p className="text-[10px] text-muted-foreground/70 leading-relaxed">
              {tampered
                ? "A single flipped character in a disclosed value changes its leaf hash, so the fold no longer reaches the published root."
                : "Each disclosed value is re-hashed in your browser and folded through its proof — the result equals the published root."}
            </p>
          </div>
        )}
      </div>
    </details>
  );
}

const GSN_LABELS: Record<string, string> = {
  goal: "Goal",
  strategy: "Strategy",
  solution: "Solution",
  context: "Context",
  assumption: "Assumption",
  justification: "Justification",
};

const NODE_STATUS_STYLE: Record<string, string> = {
  proved: "bg-primary/10 text-primary",
  attested: "bg-sky-500/10 text-sky-400",
  "self-asserted": "bg-muted text-muted-foreground",
};

function AssuranceNodeRow({ node }: { node: AssuranceNode }) {
  const indent = /^Sn/.test(node.id) ? "ml-4" : node.id.startsWith("G") && node.id !== "G0" ? "ml-2" : "";
  return (
    <div className={`rounded-md border border-border bg-muted/30 px-2.5 py-1.5 ${indent}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-foreground">
            <span className="font-mono text-muted-foreground/70">{node.id}</span>{" "}
            <span className="text-[9px] uppercase tracking-wide text-muted-foreground/60">
              {GSN_LABELS[node.gsnType] ?? node.gsnType} · {node.sacmType}
            </span>
          </p>
          <p className="text-[11px] text-foreground/90 leading-snug mt-0.5">{node.statement}</p>
          <p className="text-[10px] text-muted-foreground/70 leading-snug mt-0.5">{node.basis}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span
            className={`rounded-full px-1.5 py-0.5 text-[9px] font-medium ${
              NODE_STATUS_STYLE[node.status] ?? "bg-muted text-muted-foreground"
            }`}
          >
            {node.status}
          </span>
          {node.confidence !== null && (
            <span className="rounded-full bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-medium text-amber-400">
              {node.confidence}% calibrated
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function AssuranceCasePanel({ ac }: { ac: AssuranceCase }) {
  const [tampered, setTampered] = useState(false);
  // Recompute the verdict entirely in the browser. When "tampered" is on, edit a
  // node's statement so its digest no longer matches and the fold misses the root.
  const shown: AssuranceCase = tampered
    ? {
        ...ac,
        nodes: ac.nodes.map((n) =>
          n.id === "G0" ? { ...n, statement: n.statement + " (altered)" } : n,
        ),
      }
    : ac;
  const verify = verifyAssuranceCase(shown);
  const counts = ac.nodes.reduce<Record<string, number>>((acc, n) => {
    acc[n.status] = (acc[n.status] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <details className="group">
      <summary className="cursor-pointer text-xs font-mono uppercase tracking-wide text-muted-foreground hover:text-foreground flex items-center gap-1.5">
        <Network className="w-3.5 h-3.5" /> Assurance case
        <PatentMarker label={patentLabel(PATENT_12)} title="Invention #12 — ARCOS-methodology-aligned Assurance Case" />
      </summary>
      <div className="mt-2 space-y-3 rounded-md border border-border bg-background p-3">
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          A machine-readable claim → argument → evidence graph over this run. Each node is grounded
          in a sorry-free Isabelle/HOL theorem (<code>proved</code>), a cryptographic artifact this
          run produced (<code>attested</code>), or an authored process claim (<code>self-asserted</code>).
          The whole argument is folded into one digest that is bound to the run's compliance-bundle
          root, so editing any node — or pointing the case at different evidence — breaks the fold.
          <strong> ARCOS-methodology-aligned and GSN/SACM-aligned (notation only)</strong> — not an
          ARCOS certification, a DO-178C credit, or a SACM/GSN conformance certification. SHA-256 and
          hash folds are classical; the novelty is the combination.
        </p>

        <dl className="grid grid-cols-1 gap-y-1.5 text-[11px]">
          <AuditRow label="Case root" value={ac.root.slice(0, 32) + "…"} mono />
          <AuditRow label="Bound bundle root" value={ac.boundBundleRoot.slice(0, 32) + "…"} mono />
          <AuditRow
            label="Nodes"
            value={`${ac.nodes.length} · ${counts.proved ?? 0} proved · ${counts.attested ?? 0} attested · ${counts["self-asserted"] ?? 0} self-asserted`}
          />
        </dl>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground/70">
              Browser re-verification
            </p>
            <button
              type="button"
              onClick={() => setTampered((t) => !t)}
              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                tampered
                  ? "border-red-500/50 bg-red-500/20 text-red-400"
                  : "border-border bg-muted/40 text-muted-foreground hover:text-foreground"
              }`}
            >
              {tampered ? "Tampering: ON" : "Simulate tamper"}
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-2.5 py-1.5">
            <p className="text-[11px] text-foreground">
              {tampered
                ? "Edited node G0; re-folding in your browser…"
                : "Re-derived every node digest + the fold in your browser."}
            </p>
            {verify.ok ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                <CheckCircle2 className="w-3 h-3" /> Folds to root
              </span>
            ) : (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-500/10 px-1.5 py-0.5 text-[10px] font-medium text-red-400">
                <XCircle className="w-3 h-3" /> {verify.badNodeId ? `${verify.badNodeId} digest mismatch` : "Root mismatch"}
              </span>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground/70">Argument graph</p>
          {ac.nodes.map((n) => (
            <AssuranceNodeRow key={n.id} node={n} />
          ))}
        </div>

        <div className="flex flex-wrap gap-2 border-t border-border pt-2">
          <button
            type="button"
            onClick={() => downloadJson(`assurance-case-gsn.json`, exportGSN(ac))}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-1 text-[10px] font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <Download className="w-3 h-3" /> Export GSN JSON
          </button>
          <button
            type="button"
            onClick={() => downloadJson(`assurance-case-sacm.json`, exportSACM(ac))}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-1 text-[10px] font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <Download className="w-3 h-3" /> Export SACM JSON
          </button>
        </div>
      </div>
    </details>
  );
}

function AuditRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex flex-col">
      <dt className="text-muted-foreground/70 uppercase tracking-wide text-[9px]">{label}</dt>
      <dd className={`text-foreground ${mono ? "font-mono" : ""} break-all`}>{value}</dd>
    </div>
  );
}

function PatentMarker({ label, title }: { label: string; title?: string }) {
  return (
    <span
      title={title}
      className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-medium text-amber-400 font-mono uppercase tracking-wide"
    >
      <Shield className="w-2.5 h-2.5 shrink-0" />
      {label}
    </span>
  );
}

function VerdictBadge({ verdict }: { verdict: VerificationResult["verdict"] }) {
  const map = {
    verified: {
      icon: <ShieldCheck className="w-3.5 h-3.5" />,
      label: "Verified",
      cls: "bg-primary/10 text-primary",
    },
    caveated: {
      icon: <ShieldAlert className="w-3.5 h-3.5" />,
      label: "Verified with caveats",
      cls: "bg-amber-500/10 text-amber-400",
    },
    abstained: {
      icon: <Ban className="w-3.5 h-3.5" />,
      label: "Abstained",
      cls: "bg-red-500/10 text-red-400",
    },
  } as const;
  const v = map[verdict] ?? map.caveated;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${v.cls}`}>
      {v.icon} {v.label}
    </span>
  );
}

function ShimmerLines() {
  return (
    <div className="space-y-2">
      {[100, 92, 70].map((w, i) => (
        <div key={i} className="h-3 rounded bg-muted animate-pulse" style={{ width: `${w}%` }} />
      ))}
    </div>
  );
}
