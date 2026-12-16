import { useState, useMemo } from "react";
import { Rocket, CheckCircle2, AlertTriangle, XCircle, Info, TrendingUp, TrendingDown, Minus, ChevronDown, ChevronUp } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

/* ─── DORA thresholds (Google/DORA 2023 State of DevOps report) ─────────── */
type Tier = "elite" | "high" | "medium" | "low";

const TIER_META: Record<Tier, { label: string; color: string; bg: string; border: string; icon: typeof CheckCircle2; textColor: string }> = {
  elite:  { label: "Elite",  color: "text-primary",    bg: "bg-primary/10",   border: "border-primary/30",   icon: Rocket,        textColor: "var(--clr-ok)" },
  high:   { label: "High",   color: "text-green-400",  bg: "bg-green-500/10", border: "border-green-500/30", icon: CheckCircle2,  textColor: "#4ade80" },
  medium: { label: "Medium", color: "text-yellow-400", bg: "bg-yellow-500/10",border: "border-yellow-500/30",icon: Minus,         textColor: "#facc15" },
  low:    { label: "Low",    color: "text-red-400",    bg: "bg-red-500/10",   border: "border-red-500/30",   icon: XCircle,       textColor: "#f87171" },
};

type DeployFreqUnit = "day" | "week" | "month" | "6months" | "year";

const DEPLOY_LABELS: Record<DeployFreqUnit, string> = {
  day: "Multiple per day",
  week: "Once per day to once per week",
  month: "Once per week to once per month",
  "6months": "Once per month to once every 6 months",
  year: "Less than once every 6 months",
};

function classifyDeploy(unit: DeployFreqUnit): Tier {
  if (unit === "day")      return "elite";
  if (unit === "week")     return "high";
  if (unit === "month")    return "medium";
  return "low";
}

function classifyLeadTime(hours: number): Tier {
  if (hours < 1)    return "elite";
  if (hours < 168)  return "high";   // < 1 week
  if (hours < 720)  return "medium"; // < 1 month
  return "low";
}

function classifyMTTR(hours: number): Tier {
  if (hours < 1)    return "elite";
  if (hours < 24)   return "high";
  if (hours < 168)  return "medium"; // < 1 week
  return "low";
}

function classifyChangeFailure(pct: number): Tier {
  if (pct <= 5)  return "elite";
  if (pct <= 10) return "high";
  if (pct <= 15) return "medium";
  return "low";
}

const TIER_RANK: Record<Tier, number> = { elite: 4, high: 3, medium: 2, low: 1 };

function overallTier(tiers: Tier[]): Tier {
  const min = Math.min(...tiers.map(t => TIER_RANK[t]));
  return (Object.entries(TIER_RANK).find(([, v]) => v === min)?.[0] ?? "low") as Tier;
}

const RECOMMENDATIONS: Record<string, Record<Tier, string>> = {
  deploy: {
    elite:  "Maintain trunk-based development with feature flags and automated progressive delivery.",
    high:   "Consider moving from branch-based to trunk-based development to break the daily barrier.",
    medium: "Automate your release process. Break deployments into smaller, independent changesets.",
    low:    "Prioritize reducing batch size. Large infrequent releases create compounding risk.",
  },
  leadTime: {
    elite:  "Sub-hour lead time is exceptional. Protect it with pre-commit hooks and parallel test execution.",
    high:   "Focus on eliminating manual approval gates and reducing PR review queue time.",
    medium: "Break down large PRs, automate code review checks, and parallelize your build pipeline.",
    low:    "Audit your pipeline for manual handoffs. Each one is a lead-time killer.",
  },
  mttr: {
    elite:  "Sub-hour MTTR is world-class. Document the runbook pattern and share it team-wide.",
    high:   "Add automated canary analysis and self-healing rollback triggers.",
    medium: "Invest in observability (structured logging, distributed tracing, SLO alerting).",
    low:    "Start with on-call runbooks and a known-good rollback procedure before anything else.",
  },
  cfr: {
    elite:  "< 5% change failure rate is elite. Focus on maintaining test coverage as you scale.",
    high:   "Add automated integration tests and contract testing to catch regressions earlier.",
    medium: "Identify the top 3 failure categories from post-mortems and build specific regression tests.",
    low:    "Implement mandatory post-mortems and build a failure mode library. Start TDD for critical paths.",
  },
};

const BENCHMARK_TABLE = [
  { metric: "Deployment Frequency",    elite: "Multiple/day",  high: "Daily – Weekly",   medium: "Weekly – Monthly",   low: "< Once/month" },
  { metric: "Lead Time for Changes",   elite: "< 1 hour",      high: "1 day – 1 week",   medium: "1 week – 1 month",   low: "> 1 month" },
  { metric: "MTTR",                    elite: "< 1 hour",      high: "< 24 hours",        medium: "1 – 7 days",         low: "> 1 week" },
  { metric: "Change Failure Rate",     elite: "0 – 5%",        high: "5 – 10%",           medium: "10 – 15%",           low: "> 15%" },
];

function TierBadge({ tier }: { tier: Tier }) {
  const m = TIER_META[tier];
  const Icon = m.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${m.color} ${m.bg} ${m.border}`}>
      <Icon className="w-3 h-3" /> {m.label}
    </span>
  );
}

interface MetricRowProps {
  label: string;
  tier: Tier;
  recommendation: string;
  children: React.ReactNode;
}
function MetricRow({ label, tier, recommendation, children }: MetricRowProps) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-border bg-background/60 overflow-hidden">
      <div className="flex items-center gap-4 p-4">
        <div className="flex-1">
          <div className="text-xs text-muted-foreground uppercase tracking-wide font-mono mb-1">{label}</div>
          <div>{children}</div>
        </div>
        <div className="flex items-center gap-3">
          <TierBadge tier={tier} />
          <button
            onClick={() => setOpen(o => !o)}
            className="p-1.5 rounded-lg hover:bg-border/50 transition-colors text-muted-foreground"
            aria-label="Toggle recommendation"
          >
            {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>
      {open && (
        <div className="px-4 pb-4 pt-0 border-t border-border/50">
          <p className="text-sm text-muted-foreground leading-relaxed mt-3">{recommendation}</p>
        </div>
      )}
    </div>
  );
}

export default function DoraMetrics() {
  const [deployUnit, setDeployUnit] = useState<DeployFreqUnit>("week");
  const [leadHours, setLeadHours]   = useState("8");
  const [mttrHours, setMttrHours]   = useState("4");
  const [cfrPct, setCfrPct]         = useState("8");
  const [showRef, setShowRef]       = useState(false);

  const leadH = parseFloat(leadHours) || 0;
  const mttrH = parseFloat(mttrHours) || 0;
  const cfrP  = parseFloat(cfrPct)    || 0;

  const tierDeploy = useMemo(() => classifyDeploy(deployUnit),     [deployUnit]);
  const tierLead   = useMemo(() => classifyLeadTime(leadH),        [leadH]);
  const tierMTTR   = useMemo(() => classifyMTTR(mttrH),            [mttrH]);
  const tierCFR    = useMemo(() => classifyChangeFailure(cfrP),    [cfrP]);
  const overall    = useMemo(() => overallTier([tierDeploy, tierLead, tierMTTR, tierCFR]), [tierDeploy, tierLead, tierMTTR, tierCFR]);

  const weakest = useMemo<string>(() => {
    const ranked = [
      { key: "deploy",    tier: tierDeploy },
      { key: "leadTime",  tier: tierLead },
      { key: "mttr",      tier: tierMTTR },
      { key: "cfr",       tier: tierCFR },
    ].sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier]);
    return ranked[0].key;
  }, [tierDeploy, tierLead, tierMTTR, tierCFR]);

  const overallMeta = TIER_META[overall];
  const OverallIcon = overallMeta.icon;

  return (
    <>
      <SiteMeta
        title="DORA Metrics Calculator — DevOps Performance Tier | Kojie"
        description="Classify your software delivery performance against Google DORA research benchmarks: deployment frequency, lead time for changes, MTTR, and change failure rate. Identify your weakest metric and get targeted improvement actions."
        keywords="DORA metrics calculator, DevOps Research Assessment, deployment frequency calculator, lead time for changes, MTTR calculator, change failure rate, DevOps performance tier, Elite High Medium Low DevOps"
        canonical="https://kojie.works/kojie-tools/dora-metrics"
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">

        {/* Header */}
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono uppercase tracking-widest mb-3">
            <Rocket className="w-3.5 h-3.5 text-primary" />
            Software Engineering &amp; DevOps
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">DORA Metrics Calculator</h1>
          <p className="mt-2 text-muted-foreground text-sm leading-relaxed max-w-2xl">
            Classify your team against Google DORA's four key software delivery metrics — used by 33,000+ professionals in the annual State of DevOps report. Enter your real numbers to get your performance tier and the highest-leverage improvement action.
          </p>
        </div>

        {/* Overall result card */}
        <div className={`rounded-2xl border-2 p-6 ${overallMeta.border} ${overallMeta.bg}`}>
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-widest font-mono mb-1">Overall Performance Tier</div>
              <div className={`text-4xl font-display font-black ${overallMeta.color}`}>{overallMeta.label} Performer</div>
              <div className="text-sm text-muted-foreground mt-1">Driven by your weakest metric · expand each row for actions</div>
            </div>
            <OverallIcon className={`w-16 h-16 ${overallMeta.color} opacity-80`} />
          </div>
        </div>

        {/* Metrics */}
        <div className="space-y-3">
          {/* Deployment Frequency */}
          <MetricRow
            label="Deployment Frequency"
            tier={tierDeploy}
            recommendation={RECOMMENDATIONS.deploy[tierDeploy]}
          >
            <select
              value={deployUnit}
              onChange={e => setDeployUnit(e.target.value as DeployFreqUnit)}
              className="bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none w-full max-w-xs"
            >
              <option value="day">Multiple times per day</option>
              <option value="week">Once per day to once per week</option>
              <option value="month">Once per week to once per month</option>
              <option value="6months">Once per month to once every 6 months</option>
              <option value="year">Less than once every 6 months</option>
            </select>
          </MetricRow>

          {/* Lead Time */}
          <MetricRow
            label="Lead Time for Changes (commit → production)"
            tier={tierLead}
            recommendation={RECOMMENDATIONS.leadTime[tierLead]}
          >
            <div className="flex items-center gap-2">
              <input
                type="number" min="0" step="0.5"
                value={leadHours}
                onChange={e => setLeadHours(e.target.value)}
                className="bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none w-28"
              />
              <span className="text-sm text-muted-foreground">hours</span>
              <span className="text-xs text-muted-foreground ml-1">(1 day = 8 h, 1 week = 40 h)</span>
            </div>
          </MetricRow>

          {/* MTTR */}
          <MetricRow
            label="Mean Time to Restore (MTTR)"
            tier={tierMTTR}
            recommendation={RECOMMENDATIONS.mttr[tierMTTR]}
          >
            <div className="flex items-center gap-2">
              <input
                type="number" min="0" step="0.5"
                value={mttrHours}
                onChange={e => setMttrHours(e.target.value)}
                className="bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none w-28"
              />
              <span className="text-sm text-muted-foreground">hours to restore service after incident</span>
            </div>
          </MetricRow>

          {/* CFR */}
          <MetricRow
            label="Change Failure Rate"
            tier={tierCFR}
            recommendation={RECOMMENDATIONS.cfr[tierCFR]}
          >
            <div className="flex items-center gap-2">
              <input
                type="number" min="0" max="100" step="1"
                value={cfrPct}
                onChange={e => setCfrPct(e.target.value)}
                className="bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none w-24"
              />
              <span className="text-sm text-muted-foreground">% of deployments that cause incidents</span>
            </div>
          </MetricRow>
        </div>

        {/* Priority action */}
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-5">
          <div className="flex items-start gap-3">
            <TrendingUp className="w-5 h-5 text-primary mt-0.5 shrink-0" />
            <div>
              <div className="font-semibold text-foreground text-sm mb-1">Highest-Leverage Improvement</div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {RECOMMENDATIONS[weakest][overallTier([tierDeploy, tierLead, tierMTTR, tierCFR])]}
              </p>
            </div>
          </div>
        </div>

        {/* Benchmark table */}
        <div>
          <button
            onClick={() => setShowRef(r => !r)}
            className="flex items-center gap-2 text-sm font-medium text-primary hover:opacity-80 transition-opacity"
          >
            <Info className="w-4 h-4" />
            {showRef ? "Hide" : "Show"} DORA benchmark thresholds
          </button>
          {showRef && (
            <div className="mt-4 rounded-xl border border-border overflow-hidden">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left px-4 py-3 text-muted-foreground font-medium">Metric</th>
                    {(["Elite","High","Medium","Low"] as const).map(t => (
                      <th key={t} className={`text-left px-3 py-3 font-bold ${TIER_META[t.toLowerCase() as Tier].color}`}>{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {BENCHMARK_TABLE.map((row, i) => (
                    <tr key={i} className={i % 2 === 0 ? "bg-background/40" : ""}>
                      <td className="px-4 py-3 text-foreground font-medium">{row.metric}</td>
                      <td className="px-3 py-3 text-primary">{row.elite}</td>
                      <td className="px-3 py-3 text-green-400">{row.high}</td>
                      <td className="px-3 py-3 text-yellow-400">{row.medium}</td>
                      <td className="px-3 py-3 text-red-400">{row.low}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="px-4 py-3 border-t border-border bg-background/30 text-xs text-muted-foreground">
                Source: <em>Accelerate: State of DevOps 2023</em>, Google Cloud/DORA. MTTR thresholds apply to service restoration from an incident (not scheduled downtime).
              </div>
            </div>
          )}
        </div>

        {/* FAQ */}
        <div className="rounded-xl border border-border p-6 space-y-4">
          <h2 className="font-display font-bold text-foreground">About DORA Metrics</h2>
          <div className="space-y-3 text-sm text-muted-foreground leading-relaxed">
            <p><strong className="text-foreground">What are DORA metrics?</strong> The four key metrics from Google's DevOps Research and Assessment (DORA) program that correlate strongly with organizational performance: software delivery velocity and stability working in tandem, not in tension.</p>
            <p><strong className="text-foreground">Why does overall tier use the weakest metric?</strong> DORA research shows that high performers excel across all four metrics simultaneously. A team deploying 10× per day but with 30% change failure rates isn't elite — they're shipping broken software fast. Chains break at the weakest link.</p>
            <p><strong className="text-foreground">What counts as a "deployment"?</strong> Any release of code to the primary production environment used by end users. Internal tools deployments, hotfix-only deploys, and canary releases all count.</p>
          </div>
        </div>

      </div>
    </>
  );
}
