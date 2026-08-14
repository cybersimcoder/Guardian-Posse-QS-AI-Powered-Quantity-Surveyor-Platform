import { useEffect, useRef, useState } from "react";
import { useSession } from "@clerk/react";
import { PaywallGate, recordTrialUse } from "@/components/PaywallGate";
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
  ChevronDown,
  ChevronUp,
  Scale,
  Briefcase,
  FileText,
  Users,
  Globe,
  Building2,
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

const PRACTICE_AREAS = [
  { key: "corporate", label: "Corporate & M&A", icon: <Building2 className="w-3.5 h-3.5" /> },
  { key: "litigation", label: "Civil Litigation", icon: <Gavel className="w-3.5 h-3.5" /> },
  { key: "real-estate", label: "Real Estate", icon: <Scale className="w-3.5 h-3.5" /> },
  { key: "ip", label: "IP & Patents", icon: <ShieldCheck className="w-3.5 h-3.5" /> },
  { key: "employment", label: "Employment", icon: <Users className="w-3.5 h-3.5" /> },
  { key: "regulatory", label: "Regulatory & Compliance", icon: <FileText className="w-3.5 h-3.5" /> },
  { key: "contracts", label: "Contracts", icon: <ScrollText className="w-3.5 h-3.5" /> },
  { key: "criminal", label: "Criminal Defense", icon: <Briefcase className="w-3.5 h-3.5" /> },
];

const MATTER_TYPES = [
  { key: "research-memo", label: "Research Memo" },
  { key: "client-advice", label: "Client Advice Letter" },
  { key: "due-diligence", label: "Due Diligence" },
  { key: "contract-review", label: "Contract Analysis" },
  { key: "brief", label: "Brief / Motion" },
  { key: "general-question", label: "General Question" },
];

const JURISDICTIONS = [
  "United States (federal)",
  "United States (UCC)",
  "California",
  "New York",
  "Texas",
  "Florida",
  "Delaware",
  "Illinois",
  "Washington",
  "Georgia",
  "United Kingdom",
  "European Union",
  "Other / Multiple",
];

const FALLBACK_SCENARIOS: SeedScenario[] = [
  { key: "statute-of-frauds", label: "Must a $500+ sale-of-goods contract be in writing?", jurisdiction: "United States (UCC)" },
  { key: "miranda", label: "Are un-Mirandized statements admissible at trial?", jurisdiction: "United States (federal)" },
  { key: "copyright-duration", label: "How long does copyright last for a work created today?", jurisdiction: "United States (federal)" },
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
  const { session } = useSession();
  const [question, setQuestion] = useState("");
  const [jurisdiction, setJurisdiction] = useState("");
  const [engine, setEngine] = useState<"gemini" | "consensus">("gemini");
  const [practiceArea, setPracticeArea] = useState("");
  const [matterType, setMatterType] = useState("");
  const [opposingConcern, setOpposingConcern] = useState("");
  const [showExamples, setShowExamples] = useState(false);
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
    if (trimmed.length > 1000) {
      setError("Question is too long (1,000 character limit). Please shorten it before verifying.");
      return;
    }
    clearTimers();
    setError(null);
    setResult(null);
    setRevealCount(0);
    setPhase("drafting");

    try {
      const [res] = await Promise.all([
        runVerification(trimmed, j.trim(), false, engine),
        new Promise((r) => setTimeout(r, 1100)),
      ]);
      setResult(res);
      setPhase("verifying");

      session?.getToken().then(token => {
        recordTrialUse("legal-ai", token ?? null).then(trialStatus => {
          if (!trialStatus.hasAccess && !trialStatus.isSubscribed) {
            setTimeout(() => window.location.reload(), 4000);
          }
        }).catch(() => null);
      }).catch(() => null);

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

  function handleSubmit() {
    run(question, jurisdiction);
  }

  const showPipeline = phase !== "idle";

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="flex-1">
      <PaywallGate productKey="legal-ai">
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
              Brief the system. Get a verified answer.
            </h1>
            <p className="text-sm text-muted-foreground mt-2 max-w-2xl leading-relaxed">
              Tell us your practice area, jurisdiction, and what you need to know.
              Four independent agents check every authority before anything reaches you —
              and every step is sealed into a permanent, tamper-evident audit trail.
            </p>
          </div>

          {/* ── Executive input card ── */}
          <div className="rounded-xl border border-border bg-card p-5 md:p-6 shadow-sm space-y-6">

            {/* Practice area */}
            <div>
              <label className="block text-xs font-semibold text-foreground mb-2 uppercase tracking-wide">
                Practice Area
              </label>
              <div className="flex flex-wrap gap-2">
                {PRACTICE_AREAS.map((a) => (
                  <button
                    key={a.key}
                    type="button"
                    disabled={busy}
                    onClick={() => setPracticeArea(a.key === practiceArea ? "" : a.key)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-60 ${
                      practiceArea === a.key
                        ? "border-primary/60 bg-primary/10 text-primary"
                        : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground"
                    }`}
                  >
                    {a.icon}
                    {a.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Matter type */}
            <div>
              <label className="block text-xs font-semibold text-foreground mb-2 uppercase tracking-wide">
                Type of Work Product
              </label>
              <div className="flex flex-wrap gap-2">
                {MATTER_TYPES.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    disabled={busy}
                    onClick={() => setMatterType(m.key === matterType ? "" : m.key)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-60 ${
                      matterType === m.key
                        ? "border-primary/60 bg-primary/10 text-primary"
                        : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Jurisdiction */}
            <div>
              <label htmlFor="jurisdiction" className="block text-xs font-semibold text-foreground mb-2 uppercase tracking-wide">
                Jurisdiction
              </label>
              <div className="relative">
                <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                <select
                  id="jurisdiction"
                  value={jurisdiction}
                  onChange={(e) => setJurisdiction(e.target.value)}
                  disabled={busy}
                  className="w-full sm:w-72 appearance-none rounded-lg border border-border bg-background pl-8 pr-8 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 disabled:opacity-60"
                >
                  <option value="">Select jurisdiction…</option>
                  {JURISDICTIONS.map((j) => (
                    <option key={j} value={j}>{j}</option>
                  ))}
                </select>
                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
              </div>
            </div>

            {/* Engine selector — GPT-5 multi-model consensus vs Gemini standard */}
            <div>
              <label htmlFor="engine-select" className="block text-xs font-semibold text-foreground mb-2 uppercase tracking-wide">
                Verification Engine
              </label>
              <div className="flex gap-2">
                {(["gemini", "consensus"] as const).map((e) => (
                  <button
                    key={e}
                    type="button"
                    id={e === "gemini" ? "engine-select" : undefined}
                    disabled={busy}
                    onClick={() => setEngine(e)}
                    data-testid={`engine-btn-${e}`}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors disabled:opacity-60 ${
                      engine === e
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-foreground/70 border-border hover:border-primary/40"
                    }`}
                    title={e === "gemini"
                      ? "Standard: single Gemini 2.5 Flash pass with 4-role internal verification"
                      : "Multi-Model Consensus: GPT-5 lead · Claude adversarial · Gemini citation — 3-way vote"}
                  >
                    {e === "gemini" ? "Gemini (standard)" : "Multi-Model Consensus"}
                  </button>
                ))}
              </div>
              {engine === "consensus" && (
                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  GPT-5 lead · Claude adversarial · Gemini citation — majority verdict, trimmed-mean confidence
                </p>
              )}
            </div>

            {/* Legal question */}
            <div>
              <label htmlFor="legal-question" className="block text-xs font-semibold text-foreground mb-2 uppercase tracking-wide">
                Legal Question
              </label>
              <textarea
                id="legal-question"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                disabled={busy}
                rows={3}
                maxLength={1000}
                placeholder="e.g., Our client signed a non-compete in California. Can the former employer enforce it in federal court under diversity jurisdiction?"
                className="w-full rounded-lg border border-border bg-background px-3.5 py-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/40 disabled:opacity-60 resize-none leading-relaxed"
              />
              <p className="mt-1 text-[11px] text-muted-foreground flex justify-between">
                <span>Be as specific as you would in a research request to a junior associate — the more context, the sharper the verification.</span>
                <span className={question.length > 950 ? "text-amber-500 font-medium" : ""}>{question.length}/1000</span>
              </p>
            </div>

            {/* Opposing concern */}
            <div>
              <label htmlFor="opposing" className="block text-xs font-semibold text-foreground mb-2 uppercase tracking-wide">
                Opposing Counsel's Likely Argument{" "}
                <span className="normal-case font-normal text-muted-foreground tracking-normal">(optional — strengthens adversarial review)</span>
              </label>
              <textarea
                id="opposing"
                value={opposingConcern}
                onChange={(e) => setOpposingConcern(e.target.value)}
                disabled={busy}
                rows={2}
                placeholder="e.g., They will argue the choice-of-law clause selects New York law, sidestepping California's Business & Professions Code § 16600…"
                className="w-full rounded-lg border border-border bg-background px-3.5 py-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/40 disabled:opacity-60 resize-none leading-relaxed"
              />
            </div>

            {error && (
              <p className="text-sm text-red-600 flex items-center gap-1.5" data-testid="text-error">
                <AlertTriangle className="w-4 h-4" /> {error}
              </p>
            )}

            {/* Actions */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleSubmit}
                disabled={busy || question.trim().length < 6}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
              >
                {busy ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Running verification…</>
                ) : (
                  <><ShieldCheck className="w-4 h-4" /> Verify this question</>
                )}
              </button>

              {/* Quick examples toggle */}
              <button
                type="button"
                onClick={() => setShowExamples(!showExamples)}
                className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                {showExamples ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                Quick examples
              </button>
            </div>

            {/* Scenario chips */}
            {showExamples && (
              <div className="border-t border-border/60 pt-4">
                <p className="text-xs text-muted-foreground mb-2">Click an example to pre-fill and run immediately:</p>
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
            )}
          </div>

          {/* ── Audit trail notice ── */}
          {phase === "idle" && (
            <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-border bg-card/60 px-4 py-3">
              <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <p className="text-xs text-muted-foreground leading-relaxed">
                Every run is sealed into a permanent, tamper-evident record the moment it completes —
                who asked, what sources were checked, what each agent decided, and the final confidence score.
                You can re-verify or export any run at any time from the{" "}
                <Link href="/replay" className="text-primary hover:underline">run ledger</Link>.
              </p>
            </div>
          )}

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
                    <p className="text-xs font-mono uppercase tracking-wide text-muted-foreground mb-1">Unverified draft — not yet checked</p>
                    <p className="text-sm text-foreground leading-relaxed">{result.draftThesis}</p>
                  </div>
                ) : null}
              </PipelineStep>

              {/* Stage 2: agents */}
              {result && (
                <PipelineStep
                  index={2}
                  title="Four independent agents review the draft"
                  state={phase === "done" ? "done" : "running"}
                >
                  <p className="text-xs text-muted-foreground mb-3 leading-relaxed">
                    The drafting model's output is handed to four separate reviewers. Each works independently — they cannot see each other's decisions until after they report.
                  </p>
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
      </PaywallGate>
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
        <span className="ml-auto text-xs">reviewing…</span>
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

      {/* EU AI Act Art. 22 — human oversight gate */}
      {(result.verdict === "abstained" || result.confidence < 70 || result.caveats.length > 0) && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/8 px-4 py-3">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-amber-300 mb-0.5">
              Attorney Review Required Before Reliance
            </p>
            <p className="text-xs text-amber-300/80 leading-relaxed">
              {result.verdict === "abstained"
                ? "The agents could not reach a confident answer. A supervising attorney must determine the correct position independently before this is acted upon."
                : result.confidence < 70
                ? `Confidence is ${result.confidence}% — below the threshold where this answer should be relied upon without attorney review. Treat as a starting point, not a final answer.`
                : `${result.caveats.length} caveat${result.caveats.length !== 1 ? "s" : ""} were raised. Review each before advising a client.`}
            </p>
            <p className="text-[10px] text-amber-300/50 mt-1 font-mono">
              Human oversight required — logged in audit record · EU AI Act Art. 22
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <p className="text-xs text-muted-foreground">{result.confidenceLabel}</p>
        {typeof result.rawConfidence === "number" && result.calibration && (
          <span className="text-[11px] text-muted-foreground/80">
            {result.calibration.applied
              ? `· adjusted from ${result.rawConfidence}% raw (${result.calibration.basis})`
              : `· uncalibrated (${result.calibration.basis})`}
          </span>
        )}
      </div>

      <p className="text-[15px] text-foreground leading-relaxed">{result.verifiedAnswer}</p>

      {result.citations.length > 0 && (
        <div>
          <p className="text-xs font-mono uppercase tracking-wide text-muted-foreground mb-2 flex items-center gap-1.5 flex-wrap">
            <BookOpen className="w-3.5 h-3.5" /> Authorities cited
          </p>
          <div className="space-y-1.5">
            {result.citations.map((c, i) => (
              <div key={i} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-md border border-border bg-background px-3 py-2">
                <span className="text-sm font-medium text-foreground">{c.authority}</span>
                {c.grounded && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">
                    <Link2 className="w-2.5 h-2.5" /> source confirmed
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
            <Link2 className="w-3.5 h-3.5" /> Citation integrity chain
            <span className="ml-1 rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400 normal-case tracking-normal">
              {result.audit.lcraChain.length} source{result.audit.lcraChain.length === 1 ? "" : "s"} locked
            </span>
          </summary>
          <div className="mt-2 rounded-lg border border-sky-500/30 bg-sky-500/[0.06] p-3 space-y-2">
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Each citation is cryptographically locked to the exact source document it came from.
              If the source document changes after this run, the lock breaks — making any tampering
              immediately detectable. Citations are also chained together so that reordering them
              is detectable too.
            </p>
            <div className="space-y-1.5">
              {result.audit.lcraChain.map((link, i) => (
                <div key={i} className="rounded-md border border-sky-500/20 bg-background px-3 py-2 text-[11px] space-y-0.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <Hash className="w-3 h-3 text-sky-400 shrink-0" />
                    <span className="font-medium text-foreground">{link.citationText}</span>
                    {link.chained && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-medium text-sky-400">
                        <Link2 className="w-2 h-2" /> sequence-locked
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-[10px] text-muted-foreground grid grid-cols-[auto_1fr] gap-x-2">
                    <span className="text-muted-foreground/60">lock</span>
                    <span className="truncate">{link.tag.slice(0, 24)}…</span>
                    <span className="text-muted-foreground/60">source</span>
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
          </div>
        </details>
      )}

      {result.grounding?.used && result.grounding.passages.length > 0 && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/[0.06] p-3">
          <p className="text-xs font-mono uppercase tracking-wide text-emerald-400 mb-2 flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5" /> Sources pulled from knowledgebase
            <span className="ml-1 rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">
              {result.grounding.passageCount} excerpt{result.grounding.passageCount === 1 ? "" : "s"}
            </span>
          </p>
          <p className="text-[11px] text-muted-foreground mb-2 leading-relaxed">
            These passages from your firm's corpus were retrieved and used as ground truth during verification:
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

      {(result.regulatoryEvidence && result.regulatoryEvidence.length > 0) && (
        <RegulatoryEvidence items={result.regulatoryEvidence} />
      )}

      {result.audit && (
        <AuditPanel audit={result.audit} />
      )}

      {result.verifiableBundle && (
        <BundlePanel bundle={result.verifiableBundle} />
      )}

      {result.assuranceCase && (
        <AssuranceCasePanel ac={result.assuranceCase} />
      )}
    </div>
  );
}

function RegulatoryEvidence({ items }: { items: RegulatoryEvidenceItem[] }) {
  const statusConfig: Record<EvidenceStatus, { label: string; cls: string }> = {
    mapped: { label: "Mapped", cls: "text-emerald-400 bg-emerald-500/10" },
    partial: { label: "Partial", cls: "text-amber-400 bg-amber-500/10" },
    gap: { label: "Gap", cls: "text-red-400 bg-red-500/10" },
  };
  return (
    <details className="group">
      <summary className="cursor-pointer text-xs font-mono uppercase tracking-wide text-muted-foreground hover:text-foreground flex items-center gap-1.5">
        <Network className="w-3.5 h-3.5" /> Regulatory compliance map
      </summary>
      <div className="mt-2 rounded-lg border border-border bg-background p-3 space-y-2">
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          This run is automatically mapped to the applicable compliance frameworks.
          The evidence is machine-readable and can be exported into a System Security Plan or audit package.
        </p>
        <div className="space-y-1.5">
          {items.map((item, i) => {
            const s = statusConfig[item.status] ?? statusConfig.partial;
            return (
              <div key={i} className="flex flex-wrap items-start gap-x-2 gap-y-1 rounded-md border border-border bg-card px-3 py-2 text-[11px]">
                <span className="font-mono font-bold text-primary shrink-0">{item.control}</span>
                <span className="text-foreground flex-1">{item.description}</span>
                <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-medium ${s.cls}`}>{s.label}</span>
                {item.notes && <span className="w-full text-muted-foreground/70 mt-0.5 pl-0">{item.notes}</span>}
              </div>
            );
          })}
        </div>
      </div>
    </details>
  );
}

function AuditPanel({ audit }: { audit: NonNullable<VerificationResult["audit"]> }) {
  return (
    <details className="group">
      <summary className="cursor-pointer text-xs font-mono uppercase tracking-wide text-muted-foreground hover:text-foreground flex items-center gap-1.5">
        <Shield className="w-3.5 h-3.5" /> Sealed audit record
      </summary>
      <div className="mt-2 rounded-lg border border-violet-500/30 bg-violet-500/[0.05] p-3">
        <p className="text-[11px] text-muted-foreground mb-3 leading-relaxed">
          This record was sealed the moment the run completed.
          It cannot be altered without breaking the cryptographic chain — the same integrity model used in financial audit trails and healthcare records.
        </p>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-[11px]">
          {audit.runId && <AuditRow label="Run ID" value={audit.runId} mono />}
          {audit.inputHash && <AuditRow label="Question fingerprint" value={`${audit.inputHash.slice(0, 20)}…`} mono />}
          {audit.outputHash && <AuditRow label="Answer fingerprint" value={`${audit.outputHash.slice(0, 20)}…`} mono />}
          {audit.configHash && <AuditRow label="Model config fingerprint" value={`${audit.configHash.slice(0, 20)}…`} mono />}
          {audit.timestamp && <AuditRow label="Sealed at" value={new Date(audit.timestamp).toLocaleString()} />}
          {audit.chainRoot && <AuditRow label="Chain root" value={`${audit.chainRoot.slice(0, 20)}…`} mono />}
        </dl>
        {audit.humanOversightRequired !== undefined && (
          <div className="mt-2 flex items-center gap-1.5 text-[10px] font-mono">
            <span className="text-muted-foreground/70">Attorney review required:</span>
            <span className={audit.humanOversightRequired ? "text-amber-400" : "text-emerald-400"}>
              {audit.humanOversightRequired ? "yes" : "no"}
            </span>
          </div>
        )}
      </div>
    </details>
  );
}

function BundlePanel({ bundle }: { bundle: VerifiableBundle }) {
  const [verified, setVerified] = useState<boolean | null>(null);
  function handleVerify() {
    const proof = bundle.disclosureProof as DisclosureProof;
    if (!proof) return;
    const ok = verifyDisclosure(proof, bundle.runId, bundle.inputHash, bundle.outputHash);
    setVerified(ok);
  }
  return (
    <details className="group">
      <summary className="cursor-pointer text-xs font-mono uppercase tracking-wide text-muted-foreground hover:text-foreground flex items-center gap-1.5">
        <Link2 className="w-3.5 h-3.5" /> Download verifiable bundle
      </summary>
      <div className="mt-2 rounded-lg border border-border bg-background p-3 space-y-2">
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          A self-contained package containing the question, answer, all agent reports, and a cryptographic seal.
          Anyone can run the offline verifier to confirm the answer hasn't been altered since it was produced.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => downloadBundle(bundle)}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-1 text-[10px] font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <Download className="w-3 h-3" /> Download bundle
          </button>
          {bundle.disclosureProof && (
            <button
              type="button"
              onClick={handleVerify}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-1 text-[10px] font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <ShieldCheck className="w-3 h-3" /> Verify in-browser
            </button>
          )}
        </div>
        {verified !== null && (
          <p className={`text-[11px] font-medium ${verified ? "text-emerald-400" : "text-red-400"}`}>
            {verified ? "✓ Bundle integrity confirmed — answer unchanged since sealing." : "✗ Verification failed — bundle may have been modified."}
          </p>
        )}
      </div>
    </details>
  );
}

function AssuranceCasePanel({ ac }: { ac: AssuranceCase }) {
  const [verified, setVerified] = useState<{ ok: boolean; errors: string[] } | null>(null);
  function handleVerify() {
    setVerified(verifyAssuranceCase(ac));
  }
  return (
    <details className="group">
      <summary className="cursor-pointer text-xs font-mono uppercase tracking-wide text-muted-foreground hover:text-foreground flex items-center gap-1.5">
        <Layers className="w-3.5 h-3.5" /> Assurance case
        <span className="ml-1 rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary normal-case tracking-normal">
          {ac.nodes?.length ?? 0} nodes
        </span>
      </summary>
      <div className="mt-2 rounded-lg border border-primary/20 bg-primary/[0.04] p-3 space-y-3">
        <div>
          <p className="text-xs font-semibold text-foreground mb-0.5">{ac.claim}</p>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            A structured argument showing exactly why this answer should be trusted —
            each claim is backed by explicit evidence from the agents that reviewed it.
            Exportable for regulatory submissions.
          </p>
        </div>
        {ac.nodes && ac.nodes.length > 0 && (
          <div className="space-y-1.5">
            {ac.nodes.slice(0, 6).map((node: AssuranceNode, i: number) => (
              <div key={i} className="rounded-md border border-primary/15 bg-background px-3 py-2 text-[11px]">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-medium ${
                    node.type === "goal" ? "bg-primary/15 text-primary" :
                    node.type === "strategy" ? "bg-violet-500/15 text-violet-400" :
                    node.type === "evidence" ? "bg-emerald-500/15 text-emerald-400" :
                    "bg-muted text-muted-foreground"
                  }`}>{node.type}</span>
                  <span className="font-mono text-[9px] text-muted-foreground/60">{node.id}</span>
                </div>
                <p className="text-foreground leading-relaxed">{node.content}</p>
              </div>
            ))}
            {ac.nodes.length > 6 && (
              <p className="text-[10px] text-muted-foreground pl-1">+ {ac.nodes.length - 6} more nodes</p>
            )}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleVerify}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-1 text-[10px] font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <ShieldCheck className="w-3 h-3" /> Verify structure
          </button>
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
        {verified !== null && (
          <div className={`text-[11px] font-medium ${verified.ok ? "text-emerald-400" : "text-red-400"}`}>
            {verified.ok ? "✓ Assurance case structure verified." : `✗ Issues: ${verified.errors.join("; ")}`}
          </div>
        )}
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
