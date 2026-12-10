/**
 * Argument-Graph Mutation Firewall (AGMF)
 * GP-#1998 AGMF-CR — Core Receipt
 *
 * Runs a verified legal answer through five adversarial mutations and returns
 * a Fragility Score (0–100) measuring how stable the verdict is against
 * structural challenges. A BRITTLE verdict should never be relied on without
 * independent counsel review.
 *
 * Disclaimer: legal research aid only — not legal advice.
 */

import { useState, useCallback } from "react";
import { useUser } from "@clerk/react";
import { deviceOperator } from "@/lib/device-mode";
import { isCloudLocalAccountBuild } from "@workspace/api-client-react";
import { Link } from "wouter";
import {
  ArrowLeft,
  FlaskConical,
  ShieldCheck,
  ShieldAlert,
  ShieldX,
  ChevronDown,
  ChevronUp,
  Loader2,
  Scale,
  BookOpen,
  Globe,
  Clock,
  Ban,
  Shuffle,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Sparkles,
  Lock,
} from "lucide-react";
import { API_BASE, runVerification } from "@/lib/api";

// ── Types ──────────────────────────────────────────────────────────────────────

interface MutationResult {
  id: string;
  label: string;
  icon: string;
  mutationApplied: string;
  verdictHolds: boolean;
  mutatedVerdict: "verified" | "caveated" | "abstained";
  confidence: number;
  reasoning: string;
}

interface FragilityResult {
  score: number;
  rating: "STABLE" | "FRAGILE" | "BRITTLE";
  flippedCount: number;
  totalMutations: number;
}

interface AnalysisResult {
  fragility: FragilityResult;
  mutations: MutationResult[];
  loadBearingCitations: string[];
  minimumMutationSet: string[];
  gp: string;
  // base verification snapshot
  verifiedAnswer: string;
  verdict: string;
  confidence: number;
  question: string;
  jurisdiction: string;
}

type Phase =
  | "idle"
  | "verifying"
  | "mutating"
  | "done"
  | "error";

// ── Helpers ────────────────────────────────────────────────────────────────────

const ICON_MAP: Record<string, typeof BookOpen> = {
  citation_removal: BookOpen,
  jurisdiction_shift: Globe,
  temporal_reversal: Clock,
  exception_negation: Ban,
  burden_inversion: Scale,
};

const RATING_META = {
  STABLE: {
    Icon: ShieldCheck,
    color: "text-emerald-400",
    border: "border-emerald-500/40",
    bg: "bg-emerald-500/10",
    gaugeColor: "#10b981",
    label: "STABLE",
    description:
      "The verdict holds under all or nearly all adversarial mutations. High reliance confidence.",
  },
  FRAGILE: {
    Icon: ShieldAlert,
    color: "text-amber-400",
    border: "border-amber-500/40",
    bg: "bg-amber-500/10",
    gaugeColor: "#f59e0b",
    label: "FRAGILE",
    description:
      "Some mutations reverse the verdict. Treat with caution; verify the specific risk areas before relying.",
  },
  BRITTLE: {
    Icon: ShieldX,
    color: "text-rose-400",
    border: "border-rose-500/40",
    bg: "bg-rose-500/10",
    gaugeColor: "#ef4444",
    label: "BRITTLE",
    description:
      "Most mutations reverse the verdict. Do not rely on this answer without independent legal counsel.",
  },
};

// ── Fragility Gauge (SVG semicircle) ─────────────────────────────────────────

function FragilityGauge({
  score,
  rating,
}: {
  score: number;
  rating: "STABLE" | "FRAGILE" | "BRITTLE";
}) {
  const meta = RATING_META[rating];
  const clampedScore = Math.max(0, Math.min(100, score));

  // Semicircle: center (100,100), radius 78, left→right
  // angle 0° = left point (20,100); angle 180° = right point (180,100)
  const deg = (clampedScore / 100) * 180; // 0–180
  const rad = ((deg - 180) * Math.PI) / 180;
  const ex = 100 + 78 * Math.cos(rad);
  const ey = 100 + 78 * Math.sin(rad);
  const largeArc = deg > 90 ? 1 : 0;

  return (
    <div className="flex flex-col items-center gap-2">
      <svg viewBox="0 0 200 110" className="w-52 h-28 overflow-visible">
        {/* Track */}
        <path
          d="M 22 100 A 78 78 0 0 1 178 100"
          fill="none"
          stroke="#1e293b"
          strokeWidth="14"
          strokeLinecap="round"
        />
        {/* Danger zone ticks */}
        <path d="M 178 100 A 78 78 0 0 0 134 30" fill="none" stroke="#ef444430" strokeWidth="14" strokeLinecap="round" />
        <path d="M 134 30 A 78 78 0 0 0 100 22" fill="none" stroke="#f59e0b25" strokeWidth="14" strokeLinecap="round" />
        {/* Score arc */}
        {clampedScore > 1 && (
          <path
            d={`M 22 100 A 78 78 0 ${largeArc} 1 ${ex.toFixed(2)} ${ey.toFixed(2)}`}
            fill="none"
            stroke={meta.gaugeColor}
            strokeWidth="14"
            strokeLinecap="round"
          />
        )}
        {/* Center text */}
        <text
          x="100"
          y="84"
          textAnchor="middle"
          fill="white"
          fontSize="30"
          fontWeight="bold"
          fontFamily="serif"
        >
          {clampedScore}
        </text>
        <text
          x="100"
          y="102"
          textAnchor="middle"
          fill={meta.gaugeColor}
          fontSize="11"
          fontWeight="bold"
          letterSpacing="2"
        >
          {rating}
        </text>
        {/* Min/max labels */}
        <text x="14" y="116" textAnchor="middle" fill="#64748b" fontSize="9">0</text>
        <text x="186" y="116" textAnchor="middle" fill="#64748b" fontSize="9">100</text>
      </svg>
      <p className={`text-xs text-center max-w-xs leading-relaxed ${meta.color}`}>
        {meta.description}
      </p>
    </div>
  );
}

// ── Mutation Card ─────────────────────────────────────────────────────────────

function MutationCard({ m, index }: { m: MutationResult; index: number }) {
  const [open, setOpen] = useState(false);
  const IconComp = ICON_MAP[m.id] ?? Shuffle;

  const holdColor = m.verdictHolds
    ? "text-emerald-400"
    : m.mutatedVerdict === "caveated"
    ? "text-amber-400"
    : "text-rose-400";

  const HoldIcon = m.verdictHolds
    ? CheckCircle2
    : m.mutatedVerdict === "caveated"
    ? AlertTriangle
    : XCircle;

  const verdictBadge: Record<string, string> = {
    verified: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
    caveated: "bg-amber-500/20 text-amber-300 border-amber-500/30",
    abstained: "bg-rose-500/20 text-rose-300 border-rose-500/30",
  };

  return (
    <div
      className={`rounded-xl border transition-all ${
        m.verdictHolds
          ? "border-border/50 bg-card/40"
          : "border-rose-500/30 bg-rose-500/5"
      }`}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-4 p-4 text-left"
      >
        <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-primary/10 shrink-0">
          <IconComp className="w-4.5 h-4.5 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-foreground">{m.label}</span>
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
                verdictBadge[m.mutatedVerdict] ?? verdictBadge.caveated
              }`}
            >
              {m.mutatedVerdict}
            </span>
            {!m.verdictHolds && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border bg-rose-500/20 text-rose-300 border-rose-500/30">
                FLIPS VERDICT
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5 truncate pr-4">
            {m.mutationApplied}
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <p className={`text-lg font-bold ${holdColor}`}>{m.confidence}%</p>
            <p className="text-[10px] text-muted-foreground">confidence</p>
          </div>
          <HoldIcon className={`w-5 h-5 ${holdColor}`} />
          {open ? (
            <ChevronUp className="w-4 h-4 text-muted-foreground" />
          ) : (
            <ChevronDown className="w-4 h-4 text-muted-foreground" />
          )}
        </div>
      </button>

      {open && (
        <div className="px-4 pb-4">
          <div className="rounded-lg bg-muted/20 border border-border/30 p-3">
            <p className="text-xs font-semibold text-muted-foreground mb-1 uppercase tracking-wider">
              Examiner Reasoning
            </p>
            <p className="text-sm leading-relaxed text-foreground/90">{m.reasoning}</p>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function MutationAnalysis() {
  // Constant per page load: the Clerk hook is only used when hosted.
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const isSignedIn = deviceOperator || isCloudLocalAccountBuild() ? false : useUser().isSignedIn;

  const [question, setQuestion] = useState("");
  const [jurisdiction, setJurisdiction] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [expandAll, setExpandAll] = useState(false);

  const runAnalysis = useCallback(async () => {
    if (!question.trim()) return;
    setPhase("verifying");
    setErrorMsg("");
    setResult(null);

    try {
      // Phase 1: verification
      const verif = await runVerification(question.trim(), jurisdiction.trim() || "General U.S. law");

      if (verif.verdict === "abstained" || !verif.verifiedAnswer?.trim()) {
        throw new Error("Verification abstained or returned no answer; mutation analysis requires an answer to examine.");
      }

      // Phase 2: mutation probes
      setPhase("mutating");

      const mutRes = await fetch(`${API_BASE}legal-verify/mutation-analysis`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          question: question.trim(),
          jurisdiction: jurisdiction.trim() || "General U.S. law",
          answer: verif.verifiedAnswer,
          verdict: verif.verdict,
          confidence: verif.confidence,
          citations: verif.citations ?? [],
        }),
      });

      if (!mutRes.headers.get("content-type")?.includes("application/json")) {
        throw new Error("Mutation analysis returned an unexpected response. Please try again.");
      }
      const mutData = await mutRes.json();
      if (!mutRes.ok || !mutData.ok) {
        throw new Error(mutData.error ?? "Mutation analysis failed.");
      }

      setResult({
        ...mutData,
        verifiedAnswer: verif.verifiedAnswer,
        verdict: verif.verdict,
        confidence: verif.confidence,
        question: question.trim(),
        jurisdiction: jurisdiction.trim() || "General U.S. law",
      });
      setPhase("done");
    } catch (err: any) {
      setErrorMsg(err?.message ?? "Analysis failed.");
      setPhase("error");
    }
  }, [question, jurisdiction]);

  const verdictColors: Record<string, string> = {
    verified:  "text-emerald-400",
    caveated:  "text-amber-400",
    abstained: "text-rose-400",
  };
  const verdictIcons: Record<string, typeof CheckCircle2> = {
    verified:  CheckCircle2,
    caveated:  AlertTriangle,
    abstained: XCircle,
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Hero */}
      <div className="border-b border-border/40 bg-card/30">
        <div className="container mx-auto px-4 md:px-8 py-8">
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-6">
            <ArrowLeft className="w-4 h-4" /> Back to Legal AI
          </Link>

          <div className="flex items-start gap-4">
            <div className="flex items-center justify-center w-14 h-14 rounded-xl bg-primary/10 border border-primary/20 shrink-0">
              <FlaskConical className="w-7 h-7 text-primary" />
            </div>
            <div>
              <h1 className="text-3xl font-serif font-bold tracking-tight text-foreground">
                Argument Mutation Engine
              </h1>
              <p className="text-muted-foreground mt-1">
                Five adversarial mutations. One Fragility Score. Know how stable a verdict really is.
              </p>
              <p className="text-xs text-muted-foreground/60 mt-2">
                Sign-in required · Legal research aid only — not legal advice · Review with qualified counsel before acting ·{" "}
                <span className="text-primary/70">GP-#1998 AGMF-CR</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 md:px-8 py-10 max-w-4xl">

        {/* Auth gate */}
        {!isSignedIn && deviceOperator && (
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-8 text-center mb-10" data-testid="device-account-notice">
            <Lock className="w-8 h-8 text-primary mx-auto mb-3" />
            <h2 className="text-lg font-semibold mb-1">Running analyses is account-bound</h2>
            <p className="text-sm text-muted-foreground">
              The Hub computer's installation operator is not a customer account, so live analyses
              and saved records are unavailable here. This page remains available for reference.
            </p>
          </div>
        )}
        {!isSignedIn && !deviceOperator && (
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-8 text-center mb-10">
            <Lock className="w-8 h-8 text-primary mx-auto mb-3" />
            <h2 className="text-lg font-semibold mb-1">Sign in to run mutation analysis</h2>
            <p className="text-sm text-muted-foreground mb-4">
              The Argument Mutation Engine requires a free Guardian Posse account.
            </p>
            <Link
              href="/sign-in"
              className="inline-flex items-center gap-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 h-9 px-5 text-sm font-medium transition-colors"
            >
              Sign in to continue
            </Link>
          </div>
        )}

        {/* Input form */}
        {isSignedIn && (
          <div className="rounded-xl border border-border/60 bg-card/50 p-6 mb-8">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-4">
              Legal Question
            </h2>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">
                  Question
                </label>
                <textarea
                  rows={3}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="e.g. Can an employer require mandatory overtime without compensation in California?"
                  className="w-full rounded-lg border border-border bg-background/60 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none"
                  disabled={phase === "verifying" || phase === "mutating"}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">
                  Jurisdiction{" "}
                  <span className="text-muted-foreground font-normal">(optional — defaults to general U.S. law)</span>
                </label>
                <input
                  type="text"
                  value={jurisdiction}
                  onChange={(e) => setJurisdiction(e.target.value)}
                  placeholder="e.g. California, New York, Federal"
                  className="w-full rounded-lg border border-border bg-background/60 px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/50"
                  disabled={phase === "verifying" || phase === "mutating"}
                />
              </div>

              <button
                type="button"
                onClick={runAnalysis}
                disabled={!question.trim() || phase === "verifying" || phase === "mutating"}
                className="inline-flex items-center gap-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed h-10 px-5 text-sm font-semibold transition-colors"
              >
                {phase === "verifying" || phase === "mutating" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FlaskConical className="w-4 h-4" />
                )}
                {phase === "verifying"
                  ? "Verifying legal question…"
                  : phase === "mutating"
                  ? "Running 5 mutation probes…"
                  : "Run Mutation Analysis"}
              </button>
            </div>

            {/* Progress indicator */}
            {(phase === "verifying" || phase === "mutating") && (
              <div className="mt-5 pt-5 border-t border-border/30">
                <div className="flex items-center gap-3">
                  {/* Step 1 */}
                  <div className={`flex items-center gap-2 text-sm ${phase === "verifying" ? "text-primary" : "text-emerald-400"}`}>
                    {phase === "verifying" ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span className="font-medium">4-Agent Verification</span>
                  </div>

                  <div className="flex-1 h-px bg-border/40" />

                  {/* Step 2 */}
                  <div className={`flex items-center gap-2 text-sm ${phase === "mutating" ? "text-primary" : "text-muted-foreground/50"}`}>
                    {phase === "mutating" ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <FlaskConical className="w-4 h-4" />
                    )}
                    <span className="font-medium">5 Mutation Probes</span>
                  </div>

                  <div className="flex-1 h-px bg-border/40" />

                  {/* Step 3 */}
                  <div className="flex items-center gap-2 text-sm text-muted-foreground/50">
                    <Sparkles className="w-4 h-4" />
                    <span className="font-medium">Fragility Report</span>
                  </div>
                </div>

                <p className="mt-3 text-xs text-muted-foreground/60 text-center">
                  {phase === "verifying"
                    ? "Running citation verification, good-law check, adversarial review, and confidence assessment…"
                    : "Running citation removal · jurisdiction shift · temporal reversal · exception negation · burden inversion…"}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Error */}
        {phase === "error" && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/5 p-4 mb-6 flex items-start gap-3">
            <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-rose-400">Analysis failed</p>
              <p className="text-xs text-muted-foreground mt-0.5">{errorMsg}</p>
            </div>
          </div>
        )}

        {/* Results */}
        {phase === "done" && result && (
          <div className="space-y-8 animate-in fade-in duration-500">

            {/* Fragility header */}
            <div className={`rounded-2xl border p-6 ${RATING_META[result.fragility.rating].border} ${RATING_META[result.fragility.rating].bg}`}>
              <div className="flex flex-col md:flex-row items-center md:items-start gap-6">

                {/* Gauge */}
                <div className="shrink-0">
                  <FragilityGauge score={result.fragility.score} rating={result.fragility.rating} />
                </div>

                {/* Stats */}
                <div className="flex-1 min-w-0 space-y-3">
                  <div>
                    <h2 className="text-xl font-bold font-serif text-foreground">
                      Fragility Report
                    </h2>
                    <p className="text-sm text-muted-foreground mt-0.5 line-clamp-2">
                      {result.question}
                      {result.jurisdiction && ` — ${result.jurisdiction}`}
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-lg border border-border/40 bg-background/40 p-3 text-center">
                      <p className="text-2xl font-bold text-foreground">{result.fragility.flippedCount}</p>
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wide mt-0.5">Verdicts Flipped</p>
                    </div>
                    <div className="rounded-lg border border-border/40 bg-background/40 p-3 text-center">
                      <p className="text-2xl font-bold text-foreground">{result.fragility.totalMutations - result.fragility.flippedCount}</p>
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wide mt-0.5">Verdicts Held</p>
                    </div>
                    <div className="rounded-lg border border-border/40 bg-background/40 p-3 text-center">
                      <p className={`text-2xl font-bold ${verdictColors[result.verdict] ?? "text-foreground"}`}>
                        {result.confidence}%
                      </p>
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wide mt-0.5">Base Confidence</p>
                    </div>
                  </div>

                  {/* Base verdict */}
                  <div className="flex items-center gap-2">
                    {(() => {
                      const VIcon = verdictIcons[result.verdict] ?? CheckCircle2;
                      return <VIcon className={`w-4 h-4 ${verdictColors[result.verdict] ?? "text-primary"}`} />;
                    })()}
                    <span className="text-sm">
                      Base verdict:{" "}
                      <strong className={`capitalize ${verdictColors[result.verdict] ?? "text-foreground"}`}>
                        {result.verdict}
                      </strong>
                    </span>
                  </div>

                  {/* Minimum mutation set */}
                  {result.minimumMutationSet.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                        Minimum flip set ({result.minimumMutationSet.length} mutation{result.minimumMutationSet.length !== 1 ? "s" : ""}):
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {result.minimumMutationSet.map((label) => (
                          <span
                            key={label}
                            className="text-[11px] font-medium px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/25"
                          >
                            {label}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Load-bearing citations */}
                  {result.loadBearingCitations.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                        Load-bearing citation:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {result.loadBearingCitations.map((c) => (
                          <span
                            key={c}
                            className="text-[11px] font-medium px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/25"
                          >
                            {c}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Mutation cards */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                  5 Adversarial Mutation Probes
                </h3>
                <button
                  type="button"
                  onClick={() => setExpandAll((v) => !v)}
                  className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
                >
                  {expandAll ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  {expandAll ? "Collapse all" : "Expand all"}
                </button>
              </div>

              <div className="space-y-2">
                {result.mutations.map((m, i) => (
                  <MutationCard key={m.id} m={m} index={i} />
                ))}
              </div>
            </div>

            {/* Original answer */}
            <div className="rounded-xl border border-border/50 bg-card/30 p-5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
                Verified Answer (base)
              </h3>
              <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">
                {result.verifiedAnswer}
              </p>
            </div>

            {/* Invention footer */}
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 flex items-start gap-3">
              <Sparkles className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-primary">{result.gp}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  The Argument-Graph Mutation Firewall is a Guardian Posse proprietary invention.
                  Fragility Scoring, Minimal Mutation Set identification, Load-Bearing Citation
                  extraction, and Verdict Reversal Boundary analysis are patent-pending
                  (GP-NP-110 — preparing).
                </p>
              </div>
            </div>

            {/* Run another */}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setPhase("idle");
                  setResult(null);
                  setQuestion("");
                  setJurisdiction("");
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-border bg-background/60 hover:bg-muted/50 h-9 px-4 text-sm font-medium transition-colors"
              >
                Analyze another question
              </button>
              <Link
                href="/verify"
                className="inline-flex items-center gap-2 rounded-lg bg-primary/15 text-primary hover:bg-primary/25 h-9 px-4 text-sm font-medium transition-colors border border-primary/30"
              >
                Full verification demo
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
