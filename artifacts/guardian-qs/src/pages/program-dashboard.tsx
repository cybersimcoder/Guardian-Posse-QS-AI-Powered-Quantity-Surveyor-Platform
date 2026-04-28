import { useMemo, useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import {
  TrendingUp, TrendingDown, Minus, BarChart3, AlertTriangle,
  CheckCircle2, AlertCircle, DollarSign, Loader2, ExternalLink,
  Radiation, ShieldAlert, Info, ChevronDown, ChevronUp,
  ArrowRight, BookOpen, CalendarDays, Layers, FileBarChart2,
  Network, Truck, Activity, Wifi,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getApiBase, apiHeaders } from "@/lib/api";

const API_BASE = getApiBase();

const fmt$ = (v: number | null | undefined) =>
  v == null ? "—" : "$" + v.toLocaleString("en-US", { maximumFractionDigits: 0 });
const fmtIdx = (v: number | null | undefined) =>
  v == null ? "—" : v.toFixed(3);

function health(spi: number | null, cpi: number | null) {
  if (spi == null && cpi == null) return "no-data";
  const min = Math.min(spi ?? 1, cpi ?? 1);
  if (min >= 1.0) return "green";
  if (min >= 0.85) return "yellow";
  return "red";
}
const HEALTH_META = {
  "no-data": { label: "No EVM Data",  cls: "bg-muted/10 text-muted-foreground border-muted/20",      icon: Minus },
  green:     { label: "On Track",     cls: "bg-green-500/10 text-green-400 border-green-500/20",     icon: CheckCircle2 },
  yellow:    { label: "Watch",        cls: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",  icon: AlertCircle },
  red:       { label: "At Risk",      cls: "bg-red-500/10 text-red-400 border-red-500/20",           icon: AlertTriangle },
};

type ProjectSummary = {
  projectId: number;
  projectName: string;
  status: string;
  overallCompletion: number;
  bac: number | null;
  ev: number | null;
  pv: number | null;
  ac: number | null;
  spi: number | null;
  cpi: number | null;
  eac: number | null;
  vac: number | null;
  latestPeriod: string | null;
  latestDate: string | null;
  pendingChanges: number;
  fssTotal: number;
  fssPassing: number;
  fssFailing: number;
  fssSurveys: number;
  openRisks: number;
};

function IndexPill({ value }: { value: number | null }) {
  const color = value == null ? "text-muted-foreground"
    : value >= 1.0 ? "text-green-400"
    : value >= 0.85 ? "text-yellow-400"
    : "text-red-400";
  return <span className={cn("font-mono font-bold text-sm", color)}>{fmtIdx(value)}</span>;
}

const METRIC_INFO: Record<string, { title: string; source: string; action: string }> = {
  onTrack: {
    title: "On Track (SPI & CPI ≥ 1.0)",
    source: "Counts projects where both Schedule and Cost Performance Indexes are ≥ 1.0. Populated when you enter an EVM Snapshot via Project Controls.",
    action: "Open any project → Controls → EVM Snapshots to enter a period.",
  },
  watch: {
    title: "Watch (0.85–1.0)",
    source: "Projects where at least one performance index is between 0.85 and 1.0. A yellow flag — monitor closely and investigate root causes.",
    action: "Click a project row → Controls to see the breakdown and add notes.",
  },
  atRisk: {
    title: "At Risk (< 0.85)",
    source: "Projects where at least one index is below 0.85. Requires corrective action and a recovery plan.",
    action: "Open the project → Risk Register or Change Log to document the corrective action.",
  },
  pendingChanges: {
    title: "Pending Change Orders",
    source: "Sum of all change log entries with status 'Pending' across the portfolio. Each entry has a cost and schedule impact.",
    action: "Open a project → Controls → Change Log to review and approve pending changes.",
  },
  fssUnits: {
    title: "FSS Units Passing",
    source: "Radiological survey units that have passed Final Status Survey (MARSSIM). Drawn from the MARSSIM survey module within each project.",
    action: "Open a project → MARSSIM Surveys to enter survey results and track unit clearance.",
  },
  openRisks: {
    title: "Open Risk Items",
    source: "Count of risk register entries with status 'open' across all projects. Each risk has a probability, impact, and mitigation plan.",
    action: "Open a project → Risk Register to log, score, and manage risks.",
  },
};

function MetricTooltip({ metricKey, children }: { metricKey: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const info = METRIC_INFO[metricKey];
  return (
    <div className="relative">
      {children}
      <button
        onClick={() => setOpen(o => !o)}
        className="absolute top-3 right-3 text-muted-foreground/50 hover:text-muted-foreground transition-colors"
        title="How does this populate?"
      >
        <Info className="w-3.5 h-3.5" />
      </button>
      {open && (
        <div className="absolute z-20 top-9 right-0 w-64 bg-popover border border-border rounded-xl shadow-xl p-3 text-xs">
          <p className="font-semibold text-foreground mb-1">{info.title}</p>
          <p className="text-muted-foreground mb-2">{info.source}</p>
          <p className="text-primary font-medium">→ {info.action}</p>
          <button onClick={() => setOpen(false)} className="absolute top-2 right-2 text-muted-foreground hover:text-foreground">
            <Minus className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
}

const PIPELINE_STEPS = [
  {
    icon: BookOpen,
    label: "Site Intelligence Brief",
    desc: "Upload your project's license, isotopes, DCGLs, and regulatory context.",
    href: "/site-intelligence",
    step: 1,
  },
  {
    icon: CalendarDays,
    label: "Schedule Snapshot",
    desc: "Upload your XER, CSV, or MS Project file to score schedule health and identify the critical path.",
    href: "/schedule-snapshot",
    step: 2,
  },
  {
    icon: Layers,
    label: "Project Controls → EVM",
    desc: "Enter a period snapshot (planned %, actual cost) — this is what populates SPI, CPI, and the health colors above.",
    href: null,
    step: 3,
  },
  {
    icon: FileBarChart2,
    label: "Program Dashboard",
    desc: "All metrics update automatically. Track your whole portfolio in one view.",
    href: "/program-dashboard",
    step: 4,
  },
];

function GettingStartedPanel({ hasAnyData }: { hasAnyData: boolean }) {
  const [collapsed, setCollapsed] = useState(hasAnyData);
  return (
    <div className={cn(
      "rounded-xl border p-4 transition-colors",
      hasAnyData
        ? "border-border bg-card/50"
        : "border-primary/30 bg-primary/5"
    )}>
      <button
        onClick={() => setCollapsed(c => !c)}
        className="w-full flex items-center justify-between text-left"
      >
        <div className="flex items-center gap-2">
          <Info className={cn("w-4 h-4", hasAnyData ? "text-muted-foreground" : "text-primary")} />
          <span className={cn("font-semibold text-sm", hasAnyData ? "text-muted-foreground" : "text-foreground")}>
            {hasAnyData ? "How the Dashboard Populates" : "Getting Started — How to Populate This Dashboard"}
          </span>
          {!hasAnyData && (
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-primary/20 border border-primary/40 text-primary uppercase">
              Start here
            </span>
          )}
        </div>
        {collapsed ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronUp className="w-4 h-4 text-muted-foreground" />}
      </button>

      {!collapsed && (
        <div className="mt-4">
          <p className="text-sm text-muted-foreground mb-4">
            The metrics above all read from live project data. Follow this pipeline to start seeing real numbers:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            {PIPELINE_STEPS.map((s, i) => {
              const Icon = s.icon;
              const isLast = i === PIPELINE_STEPS.length - 1;
              return (
                <div key={s.step} className="flex sm:flex-col items-start sm:items-center gap-3 sm:gap-2 sm:text-center">
                  <div className="flex items-center gap-2 sm:flex-col sm:gap-2">
                    <div className={cn(
                      "w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border shrink-0",
                      isLast
                        ? "bg-primary/20 border-primary/40 text-primary"
                        : "bg-muted/20 border-border text-muted-foreground"
                    )}>
                      {s.step}
                    </div>
                    {i < PIPELINE_STEPS.length - 1 && (
                      <ArrowRight className="w-3 h-3 text-muted-foreground shrink-0 hidden sm:block" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 sm:justify-center mb-0.5">
                      <Icon className="w-3.5 h-3.5 text-primary" />
                      {s.href ? (
                        <Link href={s.href} className="text-xs font-semibold text-primary hover:underline">
                          {s.label}
                        </Link>
                      ) : (
                        <span className="text-xs font-semibold text-foreground">{s.label}</span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-snug">{s.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-4 pt-3 border-t border-border/50 grid grid-cols-1 sm:grid-cols-4 gap-3 text-[11px] text-muted-foreground">
            <div><span className="font-semibold text-foreground">SPI / CPI</span> — calculated from EVM Snapshot (PV%, AC) vs. BOQ-derived EV and BAC</div>
            <div><span className="font-semibold text-foreground">FSS Units</span> — updated from the MARSSIM Surveys module when survey results are entered</div>
            <div><span className="font-semibold text-foreground">Pending Δ</span> — count of unapproved Change Log entries across all active projects</div>
            <div><span className="font-semibold text-foreground">SC Health</span> — aggregated from Supply Chain Intelligence when you track vendors and gaps per project</div>
          </div>
        </div>
      )}
    </div>
  );
}

interface DfpCoverage {
  coverageRatio: number; coveragePct: number; fvTotal: number;
  dceAtCompletion: number; netAtCompletion: number; capitalGains: number;
  facilityName: string; completionYear: string; updatedAt: string;
}
interface RiskEmvEntry {
  emv: number; totalCostExposure: number; totalScheduleExposure: number;
  openCount: number; highCount: number; updatedAt: string;
}
interface BdAnalytics {
  pipelineValue: number; wonRevenue: number;
  winRatePct: number | null; winValueRatePct: number | null; avgDealSize: number | null;
  winCount: number; lostCount: number; decidedCount: number; totalLeads: number;
  updatedAt: string;
}
interface ScEntry {
  healthScore: number | null; totalVendors: number; criticalCount: number;
  flaggedCount: number; openTodos: number; overdueTodos: number; gapCount: number;
  projectId: string; ts: string;
}
interface ScPortfolio {
  projectCount: number; totalVendors: number; totalCritical: number;
  totalFlagged: number; totalOverdue: number; totalGaps: number; avgHealth: number | null;
}

function readDfpCoverage(): DfpCoverage | null {
  try { return JSON.parse(localStorage.getItem("gqs-dfp-coverage") ?? "null"); } catch { return null; }
}
function readBdAnalytics(): BdAnalytics | null {
  try { return JSON.parse(localStorage.getItem("gqs-bd-analytics") ?? "null"); } catch { return null; }
}
function readPortfolioRisk(): { emv: number; costExposure: number; open: number; high: number } | null {
  try {
    const keys = Object.keys(localStorage).filter(k => k.startsWith("gqs-risk-emv-"));
    if (keys.length === 0) return null;
    return keys.reduce((acc, k) => {
      try {
        const v: RiskEmvEntry = JSON.parse(localStorage.getItem(k) ?? "{}");
        return { emv: acc.emv + (v.emv ?? 0), costExposure: acc.costExposure + (v.totalCostExposure ?? 0), open: acc.open + (v.openCount ?? 0), high: acc.high + (v.highCount ?? 0) };
      } catch { return acc; }
    }, { emv: 0, costExposure: 0, open: 0, high: 0 });
  } catch { return null; }
}
function readScPortfolio(): ScPortfolio | null {
  try {
    const keys = Object.keys(localStorage).filter(k => k.startsWith("gqs-sc-"));
    if (keys.length === 0) return null;
    let totalVendors = 0, totalCritical = 0, totalFlagged = 0, totalOverdue = 0, totalGaps = 0, healthSum = 0, healthCount = 0;
    for (const k of keys) {
      try {
        const v: ScEntry = JSON.parse(localStorage.getItem(k) ?? "{}");
        totalVendors  += v.totalVendors  ?? 0;
        totalCritical += v.criticalCount ?? 0;
        totalFlagged  += v.flaggedCount  ?? 0;
        totalOverdue  += v.overdueTodos  ?? 0;
        totalGaps     += v.gapCount      ?? 0;
        if (v.healthScore != null) { healthSum += v.healthScore; healthCount++; }
      } catch {}
    }
    return { projectCount: keys.length, totalVendors, totalCritical, totalFlagged, totalOverdue, totalGaps, avgHealth: healthCount > 0 ? Math.round(healthSum / healthCount) : null };
  } catch { return null; }
}

const BRIDGE_TTL_MS = 24 * 60 * 60 * 1000;
function loadBridgeItem<T extends object>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const data = JSON.parse(raw) as T & { _ts?: number };
    if (data._ts && Date.now() - data._ts > BRIDGE_TTL_MS) { localStorage.removeItem(key); return null; }
    return data;
  } catch { return null; }
}

interface MtbfBridge { availability_pct: number; mtbf_hr: number; mttr_hr: number; failureRate: number; }
interface SlaBridge  { slaPercent: number; downtimeYearMin: number; downtimeMonthMin: number; }

function readMtbfBridge(): MtbfBridge | null { return loadBridgeItem<MtbfBridge>("kojie_bridge_mtbf"); }
function readSlaBridge(): SlaBridge | null    { return loadBridgeItem<SlaBridge>("kojie_bridge_sla"); }

interface MotorBridge { totalMotors: number; running: number; down: number; standby: number; vfdCount: number; pmDueSoon: number; pmOverdue: number; }
interface ComplianceBridge { totalChecks: number; passCount: number; failCount: number; failedChecks: { checkId: string; label: string; standard: string; citation: string }[]; }

function readMotorBridge(): MotorBridge | null       { return loadBridgeItem<MotorBridge>("kojie_bridge_motors"); }
function readComplianceBridge(): ComplianceBridge | null { return loadBridgeItem<ComplianceBridge>("kojie_bridge_compliance"); }

export default function ProgramDashboard() {
  const [dfpCoverage, setDfpCoverage] = useState<DfpCoverage | null>(readDfpCoverage);
  const [portfolioRisk, setPortfolioRisk] = useState<{ emv: number; costExposure: number; open: number; high: number } | null>(readPortfolioRisk);
  const [bdAnalytics, setBdAnalytics] = useState<BdAnalytics | null>(readBdAnalytics);
  const [scPortfolio, setScPortfolio] = useState<ScPortfolio | null>(readScPortfolio);
  const [mtbfBridge, setMtbfBridge]         = useState<MtbfBridge | null>(readMtbfBridge);
  const [slaBridge, setSlaBridge]           = useState<SlaBridge | null>(readSlaBridge);
  const [motorBridge, setMotorBridge]       = useState<MotorBridge | null>(readMotorBridge);
  const [complianceBridge, setComplianceBridge] = useState<ComplianceBridge | null>(readComplianceBridge);

  // Refresh localStorage-backed data whenever the tab becomes visible (user may have updated the Risk Register or Funding Plan)
  useEffect(() => {
    const refresh = () => {
      setDfpCoverage(readDfpCoverage());
      setPortfolioRisk(readPortfolioRisk());
      setBdAnalytics(readBdAnalytics());
      setScPortfolio(readScPortfolio());
      setMtbfBridge(readMtbfBridge());
      setSlaBridge(readSlaBridge());
      setMotorBridge(readMotorBridge());
      setComplianceBridge(readComplianceBridge());
    };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);

  const summaryQ = useQuery<ProjectSummary[]>({
    queryKey: ["program-evm"],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/api/program/evm-summary`, { headers: apiHeaders() });
      return r.json();
    },
    refetchInterval: 60_000,
  });

  const summaries = summaryQ.data ?? [];

  const stats = useMemo(() => {
    const withData = summaries.filter(s => s.spi != null || s.cpi != null);
    const totalBac = summaries.reduce((s, p) => s + (p.bac ?? 0), 0);
    const totalEv  = summaries.reduce((s, p) => s + (p.ev  ?? 0), 0);
    const totalAc  = summaries.reduce((s, p) => s + (p.ac  ?? 0), 0);
    const totalPv  = summaries.reduce((s, p) => s + (p.pv  ?? 0), 0);
    const totalEac = summaries.reduce((s, p) => s + (p.eac ?? 0), 0);
    // Portfolio performance indexes
    const portfolioCPI = totalAc  > 0 ? totalEv / totalAc  : null;
    const portfolioSPI = totalPv  > 0 ? totalEv / totalPv  : null;
    // Return efficiency = % of budget earned (EV/BAC)
    const earnedPct    = totalBac > 0 ? (totalEv / totalBac) * 100 : null;
    // VAC at portfolio level (positive = under budget, negative = overrun)
    const portfolioVac    = totalEac > 0 && totalBac > 0 ? totalBac - totalEac : null;
    const portfolioVacPct = portfolioVac != null && totalBac > 0 ? (portfolioVac / totalBac) * 100 : null;
    return {
      total: summaries.length,
      onTrack: withData.filter(s => health(s.spi, s.cpi) === "green").length,
      watch:   withData.filter(s => health(s.spi, s.cpi) === "yellow").length,
      atRisk:  withData.filter(s => health(s.spi, s.cpi) === "red").length,
      noData:  summaries.filter(s => s.spi == null && s.cpi == null).length,
      totalBac, totalEv, totalAc, totalPv, totalEac,
      portfolioCPI, portfolioSPI, earnedPct, portfolioVac, portfolioVacPct,
      pendingChanges: summaries.reduce((s, p) => s + p.pendingChanges, 0),
      fssTotalUnits:   summaries.reduce((s, p) => s + (p.fssTotal   ?? 0), 0),
      fssPassingUnits: summaries.reduce((s, p) => s + (p.fssPassing ?? 0), 0),
      openRisksTotal:  summaries.reduce((s, p) => s + (p.openRisks  ?? 0), 0),
    };
  }, [summaries]);

  const hasAnyEvm = summaries.some(s => s.spi != null || s.cpi != null);

  return (
    <div className="p-6 space-y-6 max-w-7xl">

      {/* Header */}
      <div>
        <h1 className="text-2xl font-display font-black tracking-wide">
          Program <span className="text-primary">Dashboard</span>
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Portfolio-level EVM health across all active projects — auto-refreshes every 60 seconds
        </p>
      </div>

      {/* Getting Started / Pipeline Guide */}
      {!summaryQ.isLoading && (
        <GettingStartedPanel hasAnyData={hasAnyEvm} />
      )}

      {/* Portfolio KPI strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 xl:grid-cols-8 gap-4">
        <MetricTooltip metricKey="onTrack">
          <div className="bg-green-500/5 border border-green-500/20 rounded-xl p-4 pr-8">
            <div className="flex items-center gap-2 mb-1">
              <CheckCircle2 className="w-4 h-4 text-green-400" />
              <span className="text-xs font-mono text-green-400 uppercase tracking-wider">On Track</span>
            </div>
            <div className="text-3xl font-bold text-green-400">{stats.onTrack}</div>
            <div className="text-xs text-muted-foreground">SPI & CPI ≥ 1.0</div>
          </div>
        </MetricTooltip>
        <MetricTooltip metricKey="watch">
          <div className="bg-yellow-500/5 border border-yellow-500/20 rounded-xl p-4 pr-8">
            <div className="flex items-center gap-2 mb-1">
              <AlertCircle className="w-4 h-4 text-yellow-400" />
              <span className="text-xs font-mono text-yellow-400 uppercase tracking-wider">Watch</span>
            </div>
            <div className="text-3xl font-bold text-yellow-400">{stats.watch}</div>
            <div className="text-xs text-muted-foreground">SPI or CPI 0.85–1.0</div>
          </div>
        </MetricTooltip>
        <MetricTooltip metricKey="atRisk">
          <div className="bg-red-500/5 border border-red-500/20 rounded-xl p-4 pr-8">
            <div className="flex items-center gap-2 mb-1">
              <AlertTriangle className="w-4 h-4 text-red-400" />
              <span className="text-xs font-mono text-red-400 uppercase tracking-wider">At Risk</span>
            </div>
            <div className="text-3xl font-bold text-red-400">{stats.atRisk}</div>
            <div className="text-xs text-muted-foreground">SPI or CPI {'<'} 0.85</div>
          </div>
        </MetricTooltip>
        <MetricTooltip metricKey="pendingChanges">
          <div className="bg-card border border-border rounded-xl p-4 pr-8">
            <div className="flex items-center gap-2 mb-1">
              <AlertCircle className="w-4 h-4 text-yellow-400" />
              <span className="text-xs font-mono text-yellow-400 uppercase tracking-wider">Pending Δ</span>
            </div>
            <div className="text-3xl font-bold text-yellow-400">{stats.pendingChanges}</div>
            <div className="text-xs text-muted-foreground">Change orders</div>
          </div>
        </MetricTooltip>
        <MetricTooltip metricKey="fssUnits">
          <div className={cn("border rounded-xl p-4 pr-8", stats.fssPassingUnits > 0 && stats.fssPassingUnits === stats.fssTotalUnits ? "bg-primary/5 border-primary/20" : "bg-card border-border")}>
            <div className="flex items-center gap-2 mb-1">
              <Radiation className="w-4 h-4 text-primary" />
              <span className="text-xs font-mono text-primary uppercase tracking-wider">FSS Units</span>
            </div>
            <div className="text-3xl font-bold text-primary">
              {stats.fssPassingUnits}<span className="text-base text-muted-foreground">/{stats.fssTotalUnits}</span>
            </div>
            <div className="text-xs text-muted-foreground">Survey units passing</div>
          </div>
        </MetricTooltip>
        <MetricTooltip metricKey="openRisks">
          <div className={cn("border rounded-xl p-4 pr-8", stats.openRisksTotal > 0 ? "bg-red-500/5 border-red-500/20" : "bg-green-500/5 border-green-500/20")}>
            <div className="flex items-center gap-2 mb-1">
              <ShieldAlert className={cn("w-4 h-4", stats.openRisksTotal > 0 ? "text-red-400" : "text-green-400")} />
              <span className={cn("text-xs font-mono uppercase tracking-wider", stats.openRisksTotal > 0 ? "text-red-400" : "text-green-400")}>Open Risks</span>
            </div>
            <div className={cn("text-3xl font-bold", stats.openRisksTotal > 0 ? "text-red-400" : "text-green-400")}>{stats.openRisksTotal}</div>
            <div className="text-xs text-muted-foreground">Across portfolio</div>
          </div>
        </MetricTooltip>

        {/* Fund Coverage — from Funding Plan localStorage bridge */}
        <div className={cn("border rounded-xl p-4 relative", dfpCoverage
          ? dfpCoverage.coverageRatio >= 1
            ? "bg-green-500/5 border-green-500/20"
            : "bg-red-500/5 border-red-500/20"
          : "bg-card border-border")}>
          <div className="flex items-center gap-2 mb-1">
            <DollarSign className={cn("w-4 h-4", dfpCoverage ? dfpCoverage.coverageRatio >= 1 ? "text-green-400" : "text-red-400" : "text-muted-foreground")} />
            <span className={cn("text-xs font-mono uppercase tracking-wider", dfpCoverage ? dfpCoverage.coverageRatio >= 1 ? "text-green-400" : "text-red-400" : "text-muted-foreground")}>Fund Coverage</span>
          </div>
          <div className={cn("text-3xl font-bold font-mono", dfpCoverage ? dfpCoverage.coverageRatio >= 1 ? "text-green-400" : "text-red-400" : "text-muted-foreground")}>
            {dfpCoverage ? dfpCoverage.coveragePct.toFixed(0) + "%" : "—"}
          </div>
          <div className="text-xs text-muted-foreground">
            {dfpCoverage ? (dfpCoverage.coverageRatio >= 1 ? "Fully funded at " : "Shortfall by ") + dfpCoverage.completionYear : "Open Funding Plan to populate"}
          </div>
        </div>

        {/* Risk EMV — from Risk Register localStorage bridge */}
        <div className={cn("border rounded-xl p-4 relative", portfolioRisk && portfolioRisk.emv > 0 ? "bg-yellow-500/5 border-yellow-500/20" : "bg-card border-border")}>
          <div className="flex items-center gap-2 mb-1">
            <AlertTriangle className={cn("w-4 h-4", portfolioRisk && portfolioRisk.emv > 0 ? "text-yellow-400" : "text-muted-foreground")} />
            <span className={cn("text-xs font-mono uppercase tracking-wider", portfolioRisk && portfolioRisk.emv > 0 ? "text-yellow-400" : "text-muted-foreground")}>Risk EMV</span>
          </div>
          <div className={cn("text-xl font-bold font-mono mt-1", portfolioRisk && portfolioRisk.emv > 0 ? "text-yellow-400" : "text-muted-foreground")}>
            {portfolioRisk && portfolioRisk.emv > 0
              ? portfolioRisk.emv >= 1_000_000
                ? "$" + (portfolioRisk.emv / 1_000_000).toFixed(1) + "M"
                : portfolioRisk.emv >= 1_000 ? "$" + (portfolioRisk.emv / 1_000).toFixed(0) + "K" : "$" + portfolioRisk.emv.toFixed(0)
              : "—"}
          </div>
          <div className="text-xs text-muted-foreground">
            {portfolioRisk && portfolioRisk.emv > 0 ? `${portfolioRisk.open} open · ${portfolioRisk.high} high-score` : "Open Risk Register to populate"}
          </div>
        </div>
      </div>

      {/* Portfolio financials */}
      <div className="grid grid-cols-3 gap-4">
        {[
          {
            label: "Portfolio BAC", value: stats.totalBac, icon: DollarSign, cls: "text-primary",
            tip: "Budget At Completion — sum of all BOQ item values across active projects. Set per line item in Project Controls → Bill of Quantities.",
          },
          {
            label: "Cumulative EV", value: stats.totalEv, icon: TrendingUp, cls: "text-teal-400",
            tip: "Earned Value — what you've actually accomplished in dollar terms (completion % × BAC per item). Updates as you mark BOQ items complete.",
          },
          {
            label: "Cumulative AC", value: stats.totalAc, icon: DollarSign, cls: "text-violet-400",
            tip: "Actual Cost — money spent to date. Entered in the EVM Snapshot (period entry) under Project Controls. Enables CPI = EV / AC.",
          },
        ].map(k => (
          <div key={k.label} className="bg-card border border-border rounded-xl p-4 flex items-center gap-4 group relative">
            <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center bg-primary/5 shrink-0")}>
              <k.icon className={cn("w-5 h-5", k.cls)} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs text-muted-foreground font-mono uppercase tracking-wider">{k.label}</div>
              <div className="text-xl font-bold font-mono mt-0.5">{fmt$(k.value || null)}</div>
            </div>
            <div className="absolute bottom-full right-0 mb-2 w-56 bg-popover border border-border rounded-xl shadow-xl p-3 text-[11px] text-muted-foreground opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-10">
              {k.tip}
            </div>
          </div>
        ))}
      </div>

      {/* Portfolio Return Rate Panel */}
      {(stats.portfolioCPI != null || stats.earnedPct != null || stats.portfolioVacPct != null) && (
        <div className="border border-border/60 rounded-xl overflow-hidden">
          <div className="bg-muted/10 px-5 py-3 border-b border-border/40 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-primary" />
            <h2 className="font-semibold text-sm">Portfolio Return Rate & Cost Performance</h2>
            <span className="text-[10px] font-mono text-muted-foreground ml-auto">ANSI EIA-748 · EVM portfolio roll-up</span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 divide-x divide-border/40 bg-card/50">
            {[
              {
                label: "Portfolio CPI",
                value: stats.portfolioCPI != null ? stats.portfolioCPI.toFixed(3) : "—",
                sub: stats.portfolioCPI != null
                  ? stats.portfolioCPI >= 1 ? "Cost efficient — earning more than spending" : "Cost overrun — spending more than earned"
                  : "Enter AC snapshots in Controls",
                cls: stats.portfolioCPI == null ? "text-muted-foreground"
                  : stats.portfolioCPI >= 1 ? "text-green-400"
                  : stats.portfolioCPI >= 0.85 ? "text-yellow-400" : "text-red-400",
                tip: "Cost Performance Index (portfolio) = Σ EV / Σ AC. Values > 1.0 mean you are earning more work than dollars spent — positive return on cost.",
              },
              {
                label: "Portfolio SPI",
                value: stats.portfolioSPI != null ? stats.portfolioSPI.toFixed(3) : "—",
                sub: stats.portfolioSPI != null
                  ? stats.portfolioSPI >= 1 ? "Ahead of schedule" : "Behind schedule"
                  : "Enter PV baselines in Controls",
                cls: stats.portfolioSPI == null ? "text-muted-foreground"
                  : stats.portfolioSPI >= 1 ? "text-green-400"
                  : stats.portfolioSPI >= 0.85 ? "text-yellow-400" : "text-red-400",
                tip: "Schedule Performance Index (portfolio) = Σ EV / Σ PV. Values > 1.0 mean work is being completed faster than planned.",
              },
              {
                label: "Earned % of BAC",
                value: stats.earnedPct != null ? stats.earnedPct.toFixed(1) + "%" : "—",
                sub: stats.earnedPct != null ? `${fmt$(stats.totalEv)} earned of ${fmt$(stats.totalBac)} budgeted` : "Enter BOQ and EVM data",
                cls: stats.earnedPct == null ? "text-muted-foreground"
                  : stats.earnedPct >= 75 ? "text-green-400"
                  : stats.earnedPct >= 40 ? "text-yellow-400" : "text-primary",
                tip: "Return efficiency = Σ EV / Σ BAC × 100%. Shows what percentage of the total contracted budget has been earned (accomplished) across the portfolio.",
              },
              {
                label: "Portfolio VAC %",
                value: stats.portfolioVacPct != null ? (stats.portfolioVacPct >= 0 ? "+" : "") + stats.portfolioVacPct.toFixed(1) + "%" : "—",
                sub: stats.portfolioVacPct != null
                  ? stats.portfolioVacPct >= 0
                    ? `${fmt$(stats.portfolioVac ?? 0)} under budget at completion`
                    : `${fmt$(Math.abs(stats.portfolioVac ?? 0))} projected overrun`
                  : "Enter EAC in Controls to compute",
                cls: stats.portfolioVacPct == null ? "text-muted-foreground"
                  : stats.portfolioVacPct >= 0 ? "text-green-400" : "text-red-400",
                tip: "Variance At Completion % = (Σ BAC − Σ EAC) / Σ BAC × 100%. Positive = projected to finish under budget; negative = overrun expected. EAC updates from the three EAC methods in Project Controls.",
              },
            ].map(k => (
              <div key={k.label} className="p-4 text-center group relative">
                <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">{k.label}</p>
                <p className={cn("text-2xl font-bold font-mono", k.cls)}>{k.value}</p>
                <p className="text-[10px] text-muted-foreground mt-1 leading-tight">{k.sub}</p>
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-60 bg-popover border border-border rounded-xl shadow-xl p-3 text-[11px] text-muted-foreground opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-10 text-left">
                  {k.tip}
                </div>
              </div>
            ))}
          </div>
          {stats.portfolioCPI == null && stats.totalBac === 0 && (
            <div className="px-5 py-3 border-t border-border/30 text-[11px] text-muted-foreground">
              Enter EVM Snapshots in Project Controls to populate CPI, SPI, and VAC% — hover any metric for instructions.
            </div>
          )}
        </div>
      )}

      {/* Financial Assurance vs Risk Exposure Panel */}
      {(dfpCoverage != null || (portfolioRisk != null && portfolioRisk.emv > 0)) && (
        <div className="border border-border/60 rounded-xl overflow-hidden">
          <div className="bg-muted/10 px-5 py-3 border-b border-border/40 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-yellow-400" />
            <h2 className="font-semibold text-sm">Financial Assurance vs Risk Exposure</h2>
            <span className="text-[10px] font-mono text-muted-foreground ml-auto">10 CFR 50.75 · Funding Plan ↔ Risk Register</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-border/40 bg-card/50">
            {/* Fund Coverage */}
            <div className="p-5 group relative">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Fund Coverage @ Completion</p>
              {dfpCoverage ? (
                <>
                  <p className={cn("text-3xl font-bold font-mono", dfpCoverage.coverageRatio >= 1 ? "text-green-400" : "text-red-400")}>
                    {dfpCoverage.coveragePct.toFixed(1)}%
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {dfpCoverage.facilityName || "Facility"} · Target year {dfpCoverage.completionYear}
                  </p>
                  <p className="text-xs mt-1">
                    <span className="text-muted-foreground">Projected fund: </span>
                    <span className="font-mono font-semibold text-foreground">
                      ${(dfpCoverage.fvTotal / 1_000_000).toFixed(1)}M
                    </span>
                    {dfpCoverage.dceAtCompletion > 0 && (
                      <> <span className="text-muted-foreground">vs DCE: </span>
                      <span className="font-mono font-semibold text-foreground">
                        ${(dfpCoverage.dceAtCompletion / 1_000_000).toFixed(1)}M
                      </span></>
                    )}
                  </p>
                  <p className={cn("text-xs font-semibold mt-1", dfpCoverage.netAtCompletion >= 0 ? "text-green-400" : "text-red-400")}>
                    {dfpCoverage.netAtCompletion >= 0 ? "✓" : "⚠"} {dfpCoverage.netAtCompletion >= 0 ? "Surplus" : "Shortfall"}: ${(Math.abs(dfpCoverage.netAtCompletion) / 1_000_000).toFixed(1)}M
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-1">Capital gains: ${(dfpCoverage.capitalGains / 1_000_000).toFixed(1)}M earned from trust investment</p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground mt-2">
                  Open <Link href="/funding-plan" className="text-primary hover:underline">Funding Plan</Link> and enter trust fund balance + DCE to compute coverage.
                </p>
              )}
              <div className="absolute bottom-full left-0 mb-2 w-64 bg-popover border border-border rounded-xl shadow-xl p-3 text-[11px] text-muted-foreground opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-10">
                Fund Coverage = Projected Trust Fund at Completion ÷ Escalated DCE. Populated when you enter investment return rate, DCE, and projected completion year in the Funding Plan.
              </div>
            </div>

            {/* Risk EMV */}
            <div className="p-5 group relative">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Portfolio Risk EMV</p>
              {portfolioRisk && portfolioRisk.emv > 0 ? (
                <>
                  <p className="text-3xl font-bold font-mono text-yellow-400">
                    ${(portfolioRisk.emv / 1_000_000).toFixed(1)}M
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Expected monetary value · {portfolioRisk.open} open risks · {portfolioRisk.high} high-score
                  </p>
                  <p className="text-xs mt-1">
                    <span className="text-muted-foreground">Max cost exposure: </span>
                    <span className="font-mono font-semibold text-foreground">${(portfolioRisk.costExposure / 1_000_000).toFixed(1)}M</span>
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-1">EMV = Σ(probability × cost impact) for each open risk. Updated from Risk Register.</p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground mt-2">
                  Open a project → <span className="text-primary">Risk Register</span> and enter cost impacts to populate EMV.
                </p>
              )}
              <div className="absolute bottom-full left-0 mb-2 w-64 bg-popover border border-border rounded-xl shadow-xl p-3 text-[11px] text-muted-foreground opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-10">
                Risk EMV (Expected Monetary Value) = Σ(P(occurrence) × cost impact) across all open risks in all projects. Auto-synced when you visit the Risk Register.
              </div>
            </div>

            {/* Combined: EMV vs Coverage gap */}
            <div className="p-5 group relative">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Risk-Adjusted Adequacy</p>
              {dfpCoverage != null && portfolioRisk != null && portfolioRisk.emv > 0 ? (
                (() => {
                  const surplus = dfpCoverage.netAtCompletion;
                  const riskGap = surplus - portfolioRisk.emv;
                  const isOk = riskGap >= 0;
                  return (
                    <>
                      <p className={cn("text-3xl font-bold font-mono flex items-center gap-2", isOk ? "text-green-400" : "text-red-400")}>
                        {isOk ? <CheckCircle2 className="w-8 h-8" /> : <AlertTriangle className="w-8 h-8" />}
                      </p>
                      <p className={cn("text-sm font-semibold mt-1", isOk ? "text-green-400" : "text-red-400")}>
                        {isOk ? "Adequate after risk" : "Exposed after risk"}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Fund surplus ({surplus >= 0 ? "+" : ""}{(surplus / 1_000_000).toFixed(1)}M) minus Risk EMV ({(portfolioRisk.emv / 1_000_000).toFixed(1)}M)
                      </p>
                      <p className={cn("text-xs font-mono font-bold mt-1", isOk ? "text-green-400" : "text-red-400")}>
                        Net = {riskGap >= 0 ? "+" : ""}{(riskGap / 1_000_000).toFixed(1)}M
                      </p>
                      <p className="text-[10px] text-muted-foreground mt-1">
                        {isOk ? "Trust fund fully covers projected cost and risk exposure." : "Risk exposure exceeds fund surplus — consider contingency contribution or risk mitigation."}
                      </p>
                    </>
                  );
                })()
              ) : (
                <p className="text-sm text-muted-foreground mt-2">
                  Populate both the Funding Plan and a Risk Register to see risk-adjusted adequacy.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* BD Pipeline Health Panel */}
      {bdAnalytics != null && (
        <div className="border border-border/60 rounded-xl overflow-hidden">
          <div className="bg-muted/10 px-5 py-3 border-b border-border/40 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-primary" />
            <h2 className="font-semibold text-sm">Business Development Pipeline</h2>
            <span className="text-[10px] font-mono text-muted-foreground ml-auto">Live from BD Pipeline · {bdAnalytics.totalLeads} contacts</span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-border/40 bg-card/50">
            <div className="p-5">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Active Pipeline Value</p>
              <p className="text-2xl font-bold font-mono text-primary">
                {bdAnalytics.pipelineValue >= 1_000_000
                  ? `$${(bdAnalytics.pipelineValue / 1_000_000).toFixed(1)}M`
                  : bdAnalytics.pipelineValue >= 1_000
                  ? `$${(bdAnalytics.pipelineValue / 1_000).toFixed(0)}K`
                  : `$${bdAnalytics.pipelineValue.toLocaleString()}`}
              </p>
              <p className="text-xs text-muted-foreground mt-1">Across all active + won contacts</p>
            </div>
            <div className="p-5">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Win Rate</p>
              <p className={cn("text-2xl font-bold font-mono", bdAnalytics.winRatePct == null ? "text-muted-foreground" : bdAnalytics.winRatePct >= 50 ? "text-green-400" : "text-yellow-400")}>
                {bdAnalytics.winRatePct != null ? bdAnalytics.winRatePct.toFixed(0) + "%" : "—"}
              </p>
              <p className="text-xs text-muted-foreground mt-1">{bdAnalytics.winCount}W / {bdAnalytics.lostCount}L of {bdAnalytics.decidedCount} decided</p>
            </div>
            <div className="p-5">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Revenue Won</p>
              <p className="text-2xl font-bold font-mono text-green-400">
                {bdAnalytics.wonRevenue >= 1_000_000
                  ? `$${(bdAnalytics.wonRevenue / 1_000_000).toFixed(1)}M`
                  : bdAnalytics.wonRevenue >= 1_000
                  ? `$${(bdAnalytics.wonRevenue / 1_000).toFixed(0)}K`
                  : `$${bdAnalytics.wonRevenue.toLocaleString()}`}
              </p>
              <p className="text-xs text-muted-foreground mt-1">Closed-won contract value</p>
            </div>
            <div className="p-5">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Avg Deal Size</p>
              <p className="text-2xl font-bold font-mono text-foreground">
                {bdAnalytics.avgDealSize != null
                  ? bdAnalytics.avgDealSize >= 1_000_000
                    ? `$${(bdAnalytics.avgDealSize / 1_000_000).toFixed(1)}M`
                    : `$${(bdAnalytics.avgDealSize / 1_000).toFixed(0)}K`
                  : "—"}
              </p>
              <p className="text-xs text-muted-foreground mt-1">Per won contract · {bdAnalytics.winCount} closed</p>
            </div>
          </div>
          <div className="px-5 py-2.5 bg-muted/5 border-t border-border/30 flex items-center gap-3 text-xs text-muted-foreground">
            <Link href="/leads" className="text-primary hover:underline flex items-center gap-1">
              <ArrowRight className="w-3 h-3" /> Open BD Pipeline
            </Link>
            <span className="text-muted-foreground/40">·</span>
            <span>Value win rate: {bdAnalytics.winValueRatePct != null ? bdAnalytics.winValueRatePct.toFixed(0) + "%" : "—"} (won $ ÷ decided $)</span>
          </div>
        </div>
      )}

      {/* Supply Chain Risk Portfolio Panel */}
      {scPortfolio != null && (
        <div className="border border-border/60 rounded-xl overflow-hidden">
          <div className="bg-muted/10 px-5 py-3 border-b border-border/40 flex items-center gap-2">
            <Network className="w-4 h-4 text-cyan-400" />
            <h2 className="font-semibold text-sm">Supply Chain Risk Portfolio</h2>
            <span className="text-[10px] font-mono text-muted-foreground ml-auto">
              Live from Supply Chain Intelligence · {scPortfolio.projectCount} project{scPortfolio.projectCount !== 1 ? "s" : ""} tracked
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-border/40 bg-card/50">
            {/* Avg Health Score */}
            <div className="p-5">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Avg SC Health</p>
              <p className={cn("text-2xl font-bold font-mono",
                scPortfolio.avgHealth == null ? "text-muted-foreground"
                : scPortfolio.avgHealth >= 75 ? "text-green-400"
                : scPortfolio.avgHealth >= 50 ? "text-yellow-400"
                : "text-red-400"
              )}>
                {scPortfolio.avgHealth != null ? scPortfolio.avgHealth + "/100" : "—"}
              </p>
              <p className="text-xs text-muted-foreground mt-1">Portfolio average score</p>
            </div>
            {/* Total Vendors */}
            <div className="p-5">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Total Vendors</p>
              <p className="text-2xl font-bold font-mono text-foreground">{scPortfolio.totalVendors}</p>
              <p className="text-xs text-muted-foreground mt-1">Across {scPortfolio.projectCount} project{scPortfolio.projectCount !== 1 ? "s" : ""}</p>
            </div>
            {/* Critical Vendors */}
            <div className="p-5">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Critical Vendors</p>
              <p className={cn("text-2xl font-bold font-mono", scPortfolio.totalCritical > 0 ? "text-red-400" : "text-green-400")}>
                {scPortfolio.totalCritical}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {scPortfolio.totalCritical > 0 ? "Require immediate action" : "None — supply chain clear"}
              </p>
            </div>
            {/* Overdue Actions */}
            <div className="p-5">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Overdue Actions</p>
              <p className={cn("text-2xl font-bold font-mono", scPortfolio.totalOverdue > 0 ? "text-orange-400" : "text-green-400")}>
                {scPortfolio.totalOverdue}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {scPortfolio.totalOverdue > 0 ? "Past due — creates schedule risk" : "No overdue items"}
              </p>
            </div>
            {/* Open Gaps */}
            <div className="p-5">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Supply Gaps</p>
              <p className={cn("text-2xl font-bold font-mono", scPortfolio.totalGaps > 0 ? "text-purple-400" : "text-green-400")}>
                {scPortfolio.totalGaps}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {scPortfolio.totalGaps > 0 ? "Unresolved — procurement needed" : "No open gaps"}
              </p>
            </div>
          </div>
          <div className="px-5 py-2.5 bg-muted/5 border-t border-border/30 flex items-center gap-3 text-xs text-muted-foreground">
            <Truck className="w-3 h-3 text-cyan-400/60" />
            <span>
              {scPortfolio.totalCritical > 0 || scPortfolio.totalOverdue > 0
                ? `⚠ ${scPortfolio.totalCritical} critical vendor${scPortfolio.totalCritical !== 1 ? "s" : ""} + ${scPortfolio.totalOverdue} overdue action${scPortfolio.totalOverdue !== 1 ? "s" : ""} require attention — open a project's Supply Chain Intelligence to resolve.`
                : "Supply chain portfolio is healthy. Visit Supply Chain Intelligence on any project to maintain vendor qualifications."}
            </span>
          </div>
        </div>
      )}

      {/* Infrastructure Reliability Benchmark Panel */}
      {(mtbfBridge != null || slaBridge != null) && (
        <div className="border border-border/60 rounded-xl overflow-hidden">
          <div className="bg-muted/10 px-5 py-3 border-b border-border/40 flex items-center gap-2">
            <Activity className="w-4 h-4 text-orange-400" />
            <h2 className="font-semibold text-sm">Infrastructure Reliability Benchmark</h2>
            <span className="text-[10px] font-mono text-muted-foreground ml-auto">
              Live from Kojie Tools · updates on calculator run
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border/40 bg-card/50">
            {/* MTBF / System Reliability */}
            <div className="p-5">
              <div className="flex items-center gap-1.5 mb-3">
                <Activity className="w-3.5 h-3.5 text-orange-400" />
                <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Mechanical Reliability (MTBF)</span>
              </div>
              {mtbfBridge != null ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-0.5">Availability</p>
                    <p className={cn("text-xl font-bold font-mono",
                      mtbfBridge.availability_pct >= 99.99 ? "text-emerald-400" :
                      mtbfBridge.availability_pct >= 99.9  ? "text-lime-400" :
                      mtbfBridge.availability_pct >= 99    ? "text-yellow-400" : "text-red-400"
                    )}>{mtbfBridge.availability_pct.toFixed(3)}%</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      {mtbfBridge.availability_pct >= 99.99 ? "Five-nines — Fault Tolerant" :
                       mtbfBridge.availability_pct >= 99.9  ? "Four-nines — High Avail." :
                       mtbfBridge.availability_pct >= 99    ? "Two-nines — Carrier Grade" :
                       mtbfBridge.availability_pct >= 95    ? "One-nine — Commercial" : "< 95% — Needs Improvement"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-0.5">MTBF</p>
                    <p className="text-xl font-bold font-mono text-foreground">
                      {mtbfBridge.mtbf_hr >= 8760
                        ? `${(mtbfBridge.mtbf_hr / 8760).toFixed(1)} yr`
                        : mtbfBridge.mtbf_hr >= 168
                        ? `${(mtbfBridge.mtbf_hr / 168).toFixed(1)} wk`
                        : `${mtbfBridge.mtbf_hr.toFixed(1)} hr`}
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      MTTR {mtbfBridge.mttr_hr.toFixed(1)} hr · λ {mtbfBridge.failureRate.toExponential(2)}/hr
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground italic">
                  Run MTBF/MTTR Calculator in Kojie Tools — Mechanical tab to populate.
                </p>
              )}
            </div>
            {/* SLA Uptime Benchmark */}
            <div className="p-5">
              <div className="flex items-center gap-1.5 mb-3">
                <Wifi className="w-3.5 h-3.5 text-sky-400" />
                <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">System SLA Benchmark (Computer)</span>
              </div>
              {slaBridge != null ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-0.5">SLA Tier</p>
                    <p className={cn("text-xl font-bold font-mono",
                      slaBridge.slaPercent >= 99.999 ? "text-emerald-400" :
                      slaBridge.slaPercent >= 99.99  ? "text-lime-400" :
                      slaBridge.slaPercent >= 99.9   ? "text-yellow-400" : "text-orange-400"
                    )}>{slaBridge.slaPercent.toFixed(slaBridge.slaPercent >= 99.99 ? 3 : 1)}%</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      {slaBridge.slaPercent >= 99.999 ? "Five Nines (99.999%)" :
                       slaBridge.slaPercent >= 99.99  ? "Four Nines (99.99%)" :
                       slaBridge.slaPercent >= 99.9   ? "Three Nines (99.9%)" :
                       slaBridge.slaPercent >= 99     ? "Two Nines (99%)" : "< 99% SLA"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-0.5">Allowed Downtime</p>
                    <p className="text-xl font-bold font-mono text-foreground">
                      {slaBridge.downtimeYearMin < 60
                        ? `${slaBridge.downtimeYearMin.toFixed(1)} min/yr`
                        : slaBridge.downtimeYearMin < 1440
                        ? `${(slaBridge.downtimeYearMin / 60).toFixed(1)} hr/yr`
                        : `${(slaBridge.downtimeYearMin / 1440).toFixed(1)} d/yr`}
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      {slaBridge.downtimeMonthMin < 60
                        ? `${slaBridge.downtimeMonthMin.toFixed(1)} min/mo`
                        : `${(slaBridge.downtimeMonthMin / 60).toFixed(1)} hr/mo`}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground italic">
                  Run SLA &amp; Uptime Calculator in Kojie Tools — Computer tab to populate.
                </p>
              )}
            </div>
          </div>
          <div className="px-5 py-2 border-t border-border/30 bg-muted/5">
            <span className="text-[10px] font-mono text-muted-foreground">
              {mtbfBridge == null && slaBridge == null
                ? "Open Kojie Tools to populate reliability benchmarks."
                : "Benchmarks refresh automatically when this tab regains focus."}
            </span>
          </div>
        </div>
      )}

      {/* Operations Intelligence Panel */}
      {(motorBridge != null || complianceBridge != null) && (
        <div className="border border-border/60 rounded-xl overflow-hidden">
          <div className="bg-muted/10 px-5 py-3 border-b border-border/40 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-violet-400" />
            <h2 className="font-semibold text-sm">Operations Intelligence</h2>
            <span className="text-[10px] font-mono text-muted-foreground ml-auto">
              Live from Kojie Tools · updates on data entry
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border/40 bg-card/50">
            {/* Motor & Drive Fleet */}
            <div className="p-5">
              <div className="flex items-center gap-1.5 mb-3">
                <Activity className="w-3.5 h-3.5 text-orange-400" />
                <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Motor & Drive Fleet (Automation)</span>
              </div>
              {motorBridge != null ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-0.5">Total</p>
                      <p className="text-xl font-bold font-mono text-foreground">{motorBridge.totalMotors}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">{motorBridge.vfdCount} VFD-driven</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-0.5">Running</p>
                      <p className={cn("text-xl font-bold font-mono", motorBridge.down > 0 ? "text-yellow-400" : "text-emerald-400")}>{motorBridge.running}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">{motorBridge.standby} standby · {motorBridge.down} down</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-0.5">PM Status</p>
                      <p className={cn("text-xl font-bold font-mono",
                        motorBridge.pmOverdue > 0 ? "text-red-400" :
                        motorBridge.pmDueSoon > 0 ? "text-yellow-400" : "text-emerald-400"
                      )}>
                        {motorBridge.pmOverdue > 0 ? `${motorBridge.pmOverdue} late` :
                         motorBridge.pmDueSoon > 0 ? `${motorBridge.pmDueSoon} due` : "OK"}
                      </p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        {motorBridge.pmOverdue > 0 ? "Overdue PM — schedule immediately" :
                         motorBridge.pmDueSoon > 0 ? "PM due within 30 days" : "All PMs current"}
                      </p>
                    </div>
                  </div>
                  {(motorBridge.pmOverdue > 0 || motorBridge.down > 0) && (
                    <div className={cn("flex items-start gap-2 px-3 py-2 rounded-lg text-xs",
                      motorBridge.pmOverdue > 0 ? "bg-red-500/10 border border-red-500/20 text-red-300" : "bg-yellow-500/10 border border-yellow-500/20 text-yellow-300"
                    )}>
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        {motorBridge.pmOverdue > 0
                          ? `${motorBridge.pmOverdue} motor${motorBridge.pmOverdue > 1 ? "s" : ""} have overdue PMs — update in Kojie Tools Motor & Drive Assets.`
                          : `${motorBridge.down} motor${motorBridge.down > 1 ? "s" : ""} down — review in Kojie Tools Motor & Drive Assets.`}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground italic">
                  Add motors in Kojie Tools — Mechanical tab → Motor & Drive Assets to populate.
                </p>
              )}
            </div>
            {/* Regulatory Compliance Health */}
            <div className="p-5">
              <div className="flex items-center gap-1.5 mb-3">
                <CheckCircle2 className="w-3.5 h-3.5 text-violet-400" />
                <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Regulatory Compliance Health (Pro Tools)</span>
              </div>
              {complianceBridge != null ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-0.5">Checks Run</p>
                      <p className="text-xl font-bold font-mono text-foreground">{complianceBridge.totalChecks}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-0.5">Passing</p>
                      <p className="text-xl font-bold font-mono text-emerald-400">{complianceBridge.passCount}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-0.5">Failing</p>
                      <p className={cn("text-xl font-bold font-mono", complianceBridge.failCount > 0 ? "text-red-400" : "text-emerald-400")}>
                        {complianceBridge.failCount}
                      </p>
                    </div>
                  </div>
                  {complianceBridge.failCount > 0 && (
                    <div className="space-y-1">
                      <p className="text-[10px] font-mono text-red-400 uppercase tracking-wider">Failing checks — add to Risk Register:</p>
                      {complianceBridge.failedChecks.slice(0, 3).map(fc => (
                        <div key={fc.checkId} className="flex items-start gap-1.5 px-2 py-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-xs">
                          <AlertCircle className="w-3 h-3 text-red-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="text-red-300 font-medium">[{fc.standard}] </span>
                            <span className="text-foreground/80">{fc.label}</span>
                          </div>
                        </div>
                      ))}
                      {complianceBridge.failedChecks.length > 3 && (
                        <p className="text-[10px] text-muted-foreground italic pl-2">
                          +{complianceBridge.failedChecks.length - 3} more — open Compliance Checker in Kojie Pro Tools.
                        </p>
                      )}
                    </div>
                  )}
                  {complianceBridge.failCount === 0 && (
                    <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      All {complianceBridge.totalChecks} checked standards are passing.
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground italic">
                  Run checks in Kojie Pro Tools → Compliance Checker to populate.
                </p>
              )}
            </div>
          </div>
          <div className="px-5 py-2 border-t border-border/30 bg-muted/5">
            <span className="text-[10px] font-mono text-muted-foreground">
              Benchmarks refresh automatically when this tab regains focus. Motor data from Motor & Drive Assets · Compliance from Compliance Checker.
            </span>
          </div>
        </div>
      )}

      {/* Project table */}
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 className="font-semibold flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-primary" /> Project Portfolio
            <span className="text-xs font-mono text-muted-foreground">({stats.total} projects)</span>
          </h2>
          {summaryQ.isFetching && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
        </div>

        {summaryQ.isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : summaries.length === 0 ? (
          <div className="text-center py-16 space-y-3">
            <p className="text-muted-foreground text-sm">No projects yet. Create a project to start tracking EVM.</p>
            <Link href="/projects/new" className="inline-flex items-center gap-1.5 text-primary text-sm font-medium hover:underline">
              <ArrowRight className="w-3.5 h-3.5" /> Create your first project
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground font-mono uppercase bg-muted/5">
                  <th className="text-left px-5 py-3">Project</th>
                  <th className="text-center px-3 py-3">Health</th>
                  <th className="text-right px-3 py-3">% Done</th>
                  <th className="text-right px-3 py-3">BAC</th>
                  <th className="text-right px-3 py-3">EV</th>
                  <th className="text-right px-3 py-3">AC</th>
                  <th className="text-right px-3 py-3">SPI</th>
                  <th className="text-right px-3 py-3">CPI</th>
                  <th className="text-right px-3 py-3">EAC</th>
                  <th className="text-right px-3 py-3">VAC</th>
                  <th className="text-right px-3 py-3">Latest Period</th>
                  <th className="text-right px-3 py-3">Pending Δ</th>
                  <th className="text-right px-3 py-3">FSS Progress</th>
                  <th className="text-right px-3 py-3">Open Risks</th>
                  <th className="w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {summaries.map(p => {
                  const h = health(p.spi, p.cpi);
                  const hm = HEALTH_META[h];
                  const HIcon = hm.icon;
                  return (
                    <tr key={p.projectId} className="hover:bg-muted/10 transition-colors">
                      <td className="px-5 py-3">
                        <Link
                          href={`/projects/${p.projectId}`}
                          className="font-medium hover:text-primary transition-colors"
                        >
                          {p.projectName}
                        </Link>
                        <div className="text-[10px] text-muted-foreground capitalize">{p.status}</div>
                      </td>
                      <td className="px-3 py-3">
                        <div className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-mono font-bold", hm.cls)}>
                          <HIcon className="w-3 h-3" />
                          {hm.label}
                        </div>
                        {h === "no-data" && (
                          <div className="text-[9px] text-muted-foreground/60 mt-0.5 max-w-[120px] leading-tight">
                            Add an EVM Snapshot in Controls
                          </div>
                        )}
                      </td>
                      <td className="text-right px-3 py-3 font-mono text-xs">{p.overallCompletion}%</td>
                      <td className="text-right px-3 py-3 font-mono text-xs">{fmt$(p.bac)}</td>
                      <td className="text-right px-3 py-3 font-mono text-xs">{fmt$(p.ev)}</td>
                      <td className="text-right px-3 py-3 font-mono text-xs">{fmt$(p.ac)}</td>
                      <td className="text-right px-3 py-3"><IndexPill value={p.spi} /></td>
                      <td className="text-right px-3 py-3"><IndexPill value={p.cpi} /></td>
                      <td className="text-right px-3 py-3 font-mono text-xs">{fmt$(p.eac)}</td>
                      <td className={cn("text-right px-3 py-3 font-mono text-xs font-bold",
                        p.vac == null ? "text-muted-foreground"
                        : p.vac >= 0 ? "text-green-400"
                        : "text-red-400",
                      )}>
                        {p.vac == null ? "—" : (p.vac >= 0 ? "+" : "") + fmt$(p.vac)}
                      </td>
                      <td className="text-right px-3 py-3 text-xs text-muted-foreground">
                        {p.latestPeriod ? (
                          <span>{p.latestPeriod}<br /><span className="text-[10px]">{p.latestDate}</span></span>
                        ) : (
                          <Link
                            href={`/projects/${p.projectId}/controls`}
                            className="text-primary/70 hover:text-primary text-[10px] underline underline-offset-2 transition-colors"
                          >
                            + Add first snapshot
                          </Link>
                        )}
                      </td>
                      <td className="text-right px-3 py-3">
                        {p.pendingChanges > 0 ? (
                          <span className="bg-yellow-500/15 text-yellow-400 text-[10px] font-mono px-1.5 py-0.5 rounded-full border border-yellow-500/20">
                            {p.pendingChanges}
                          </span>
                        ) : (
                          <span className="text-muted-foreground text-xs">—</span>
                        )}
                      </td>
                      <td className="text-right px-3 py-3">
                        {p.fssTotal > 0 ? (
                          <span className={cn(
                            "text-[10px] font-mono px-1.5 py-0.5 rounded-full border",
                            p.fssFailing > 0
                              ? "bg-red-500/10 text-red-400 border-red-500/20"
                              : p.fssPassing === p.fssTotal
                              ? "bg-primary/10 text-primary border-primary/20"
                              : "bg-muted/10 text-muted-foreground border-muted/20"
                          )}>
                            {p.fssPassing}/{p.fssTotal} pass
                          </span>
                        ) : (
                          <Link
                            href={`/projects/${p.projectId}/marssim`}
                            className="text-muted-foreground/50 hover:text-primary text-[10px] transition-colors"
                            title="Go to MARSSIM Surveys"
                          >
                            no surveys
                          </Link>
                        )}
                      </td>
                      <td className="text-right px-3 py-3">
                        {p.openRisks > 0 ? (
                          <span className="bg-red-500/10 text-red-400 text-[10px] font-mono px-1.5 py-0.5 rounded-full border border-red-500/20">
                            {p.openRisks}
                          </span>
                        ) : (
                          <span className="text-muted-foreground text-xs">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <Link
                          href={`/projects/${p.projectId}/controls`}
                          className="text-muted-foreground hover:text-primary transition-colors"
                          title="Open Project Controls"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-green-500 inline-block" /> SPI & CPI ≥ 1.0 — On Schedule & Budget</div>
        <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-yellow-500 inline-block" /> Either index 0.85–1.0 — Watch & Monitor</div>
        <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-red-500 inline-block" /> Either index {'<'} 0.85 — Corrective Action Required</div>
        <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-muted inline-block" /> No EVM period snapshots entered yet — click "Add first snapshot" to begin</div>
      </div>
    </div>
  );
}
