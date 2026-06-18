import { useEffect, useState } from "react";
import { Link } from "wouter";
import {
  Fingerprint,
  ListTree,
  Quote,
  Gauge,
  Users,
  ShieldCheck,
  SlidersHorizontal,
  Scale,
  RefreshCw,
  Lock,
  ArrowRight,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { PatentBadge } from "@/components/PatentBadge";
import { fetchGateContract, type GateMathSummary } from "@/lib/api";

const STAGE_ICONS: Record<string, React.ReactNode> = {
  quorum: <Users className="w-4 h-4" />,
  caps: <ShieldCheck className="w-4 h-4" />,
  calibration: <SlidersHorizontal className="w-4 h-4" />,
  verdict: <Scale className="w-4 h-4" />,
  stability: <RefreshCw className="w-4 h-4" />,
};

// The ingestion side of the process. These mirror the real signals computed by
// the parser (legalCorpus.ts) and surfaced on the Knowledgebase ingestion
// receipt — described here for the public, without exposing internals.
const INGESTION_STEPS = [
  {
    icon: <Fingerprint className="w-4 h-4" />,
    title: "Fingerprint",
    body: "Every uploaded authority is normalized and hashed (SHA-256). The fingerprint makes re-uploads detectable and lets any later answer be traced back to the exact text it was grounded on.",
  },
  {
    icon: <ListTree className="w-4 h-4" />,
    title: "Structure-aware chunking",
    body: "Text is split on §, Article, and ¶ markers so retrieval lands on real pinpoints, not arbitrary slices. We measure structure coverage: the share of chunks that begin on a detected marker.",
  },
  {
    icon: <Quote className="w-4 h-4" />,
    title: "Citation detection",
    body: "Reporter, U.S.C., C.F.R., and section-symbol citations are detected and counted as a structural signal — proof the parser found real authority references, never a claim about legal correctness.",
  },
  {
    icon: <Gauge className="w-4 h-4" />,
    title: "Quality score",
    body: "A transparent 0–100 composite of retrievability, chunk-size health, and structure coverage. It scores INGESTION quality (will this text retrieve cleanly?), not the merit of the law itself.",
  },
];

function StatPill({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-md border border-border bg-card px-3 py-2 text-center">
      <p className="text-base font-semibold text-foreground">{value}</p>
      <p className="text-[11px] text-muted-foreground">{label}</p>
    </div>
  );
}

export default function Process() {
  const [contract, setContract] = useState<GateMathSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchGateContract()
      .then((c) => {
        if (active) setContract(c);
      })
      .catch((e: any) => {
        if (active) setError(e?.message ?? "Failed to load the gate contract.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="flex-1">
        {/* Hero */}
        <section className="border-b border-border/60 bg-gradient-to-b from-primary/[0.04] to-transparent">
          <div className="mx-auto w-full max-w-4xl px-4 py-14">
            <p className="text-xs font-mono uppercase tracking-wide text-primary mb-3">The process</p>
            <h1 className="font-serif text-3xl md:text-4xl text-foreground leading-tight mb-4">
              How an answer earns trust here
            </h1>
            <p className="text-base text-muted-foreground leading-relaxed max-w-2xl">
              Two things have to be true before you see a verified answer: the source text had to be ingested cleanly and fingerprinted, and the drafted answer had to survive an independent verification gate. This page documents both — the exact decision boundaries are shown; the proprietary internals are deliberately withheld and labeled as such.
            </p>
            <p className="mt-4 inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground">
              <Lock className="w-3.5 h-3.5 text-primary" />
              Honesty contract: we label what is documented versus withheld, and never overstate what the system proves.
            </p>
          </div>
        </section>

        {/* Stage 1 — Ingestion */}
        <section className="mx-auto w-full max-w-4xl px-4 py-12">
          <div className="flex items-center gap-2.5 mb-1.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">1</span>
            <h2 className="font-serif text-2xl text-foreground">Ingestion — make the source trustworthy</h2>
          </div>
          <p className="text-sm text-muted-foreground mb-6 max-w-2xl leading-relaxed">
            The verification engine grounds against real uploaded authority, not model memory. Each upload produces an auditable ingestion receipt with the signals below.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {INGESTION_STEPS.map((s) => (
              <div key={s.title} className="rounded-xl border border-border bg-card p-4">
                <p className="flex items-center gap-2 text-sm font-medium text-foreground mb-1.5">
                  <span className="text-primary">{s.icon}</span>
                  {s.title}
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">{s.body}</p>
              </div>
            ))}
          </div>
          <div className="mt-5">
            <Link
              href="/corpus"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
              data-testid="link-to-corpus"
              title="The Knowledgebase requires a free sign-in"
            >
              <Lock className="w-3.5 h-3.5" />
              See the ingestion receipt in the Knowledgebase <span className="text-xs font-normal text-muted-foreground">(sign-in required)</span> <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </section>

        {/* Stage 2 — The gate */}
        <section className="border-t border-border/60 bg-muted/30">
          <div className="mx-auto w-full max-w-4xl px-4 py-12">
            <div className="flex items-center gap-2.5 mb-1.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">2</span>
              <h2 className="font-serif text-2xl text-foreground">The verification gate — math behind the verdict</h2>
            </div>
            <p className="text-sm text-muted-foreground mb-6 max-w-2xl leading-relaxed">
              A drafting model proposes an answer; independent agents interrogate it; then a deterministic layer — not the model — decides what you see. The values below are served live from the engine's own constants, so this documentation can never drift from what actually runs.
            </p>

            <PatentBadge
              className="mb-6 max-w-2xl"
              scope="Covers the replay-identity and grounded-citation verdict method described below. Patent record held off-site; status reflects actual filing stage."
            />

            {loading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground py-10 justify-center">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading the live gate contract…
              </div>
            ) : error ? (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700 flex items-start gap-2" data-testid="contract-error">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            ) : contract ? (
              <div className="space-y-6" data-testid="gate-contract">
                {/* Headline constants */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <StatPill label="abstain below" value={`${contract.thresholds.abstainBelow}%`} />
                  <StatPill label="verify at" value={`${contract.thresholds.caveatBelow}%`} />
                  <StatPill label="cap on defect" value={`${contract.caps.onAgentFail}%`} />
                  <StatPill label="replay tolerance" value={`±${contract.replayTolerance}%`} />
                </div>

                {/* Stages */}
                <ol className="space-y-3">
                  {contract.stages.map((stage, i) => (
                    <li
                      key={stage.id}
                      className="rounded-xl border border-border bg-card p-4"
                      data-testid={`gate-stage-${stage.id}`}
                    >
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                          {STAGE_ICONS[stage.id] ?? <span className="text-xs font-semibold">{i + 1}</span>}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground">{stage.title}</p>
                          <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{stage.intent}</p>
                          <p className="mt-2 rounded-md bg-muted px-2.5 py-1.5 font-mono text-[11px] text-foreground/80 leading-relaxed">
                            {stage.rule}
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>

                {/* Threshold contract line */}
                <div className="rounded-xl border border-primary/30 bg-primary/[0.04] p-4">
                  <p className="text-xs font-mono uppercase tracking-wide text-primary mb-1.5">Threshold contract</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">{contract.thresholdContract}</p>
                </div>

                {/* Withheld */}
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-medium text-foreground mb-2">
                    <Lock className="w-4 h-4 text-primary" /> What we deliberately withhold
                  </p>
                  <ul className="space-y-2">
                    {contract.withheld.map((w) => (
                      <li key={w.item} className="rounded-lg border border-dashed border-border bg-card px-3 py-2.5">
                        <p className="text-xs font-medium text-foreground">{w.item}</p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground leading-relaxed">{w.why}</p>
                      </li>
                    ))}
                  </ul>
                </div>

                <p className="text-[11px] text-muted-foreground">
                  Engine version <span className="font-mono text-foreground/70">{contract.engineVersion}</span> · agents: {contract.requiredAgents.join(", ")}
                </p>
              </div>
            ) : null}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
