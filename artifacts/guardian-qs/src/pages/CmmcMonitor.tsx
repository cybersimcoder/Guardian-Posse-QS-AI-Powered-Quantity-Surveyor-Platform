import { useQuery } from "@tanstack/react-query";
import { getApiBase, apiHeaders } from "@/lib/api";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  MinusCircle,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Wifi,
  XCircle,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

// ── Types ────────────────────────────────────────────────────────────────────

type DomainHealth =
  | "healthy"
  | "warning"
  | "stale"
  | "dormant"
  | "active"
  | "partial"
  | "gap"
  | "inherited";

type DomainType = "live" | "static" | "gap";

interface DomainStatus {
  health: DomainHealth;
  type: DomainType;
  practices: number;
  note: string;
  lastActivityAt: string | null;
  recordCount?: number;
  openAlerts?: number;
}

interface HeartbeatResponse {
  generatedAt: string;
  refreshIntervalSeconds: number;
  overallGrade: "critical" | "warning" | "fair" | "good";
  healthCounts: Record<string, number>;
  auditCount: number;
  lastAuditAt: string | null;
  openDriftAlerts: number;
  domains: Record<string, DomainStatus>;
  quantumPosture: {
    eo14413: string;
    eo14412: string;
    status: string;
    mechanism: string;
  };
}

// ── Domain display metadata ──────────────────────────────────────────────────

const DOMAIN_NAMES: Record<string, string> = {
  AC: "Access Control",
  AT: "Awareness & Training",
  AU: "Audit & Accountability",
  CA: "Security Assessment",
  CM: "Configuration Mgmt",
  IA: "Identification & Auth",
  IR: "Incident Response",
  MA: "Maintenance",
  MP: "Media Protection",
  PE: "Physical Protection",
  PS: "Personnel Security",
  RA: "Risk Assessment",
  SC: "System & Comms",
  SI: "System Integrity",
};

// ── Health display config ────────────────────────────────────────────────────

type HealthConfig = {
  label: string;
  cls: string;
  ring: string;
  dot: string;
  Icon: React.ElementType;
};

const HEALTH_CONFIG: Record<DomainHealth, HealthConfig> = {
  healthy:   { label: "HEALTHY",   cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300", ring: "ring-emerald-500/30", dot: "bg-emerald-400 animate-pulse", Icon: CheckCircle2 },
  active:    { label: "ACTIVE",    cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300", ring: "ring-emerald-500/30", dot: "bg-emerald-400",               Icon: ShieldCheck  },
  warning:   { label: "WARNING",   cls: "border-amber-500/40  bg-amber-500/10  text-amber-300",   ring: "ring-amber-500/30",   dot: "bg-amber-400 animate-pulse",   Icon: AlertTriangle },
  partial:   { label: "PARTIAL",   cls: "border-amber-500/40  bg-amber-500/10  text-amber-300",   ring: "ring-amber-500/30",   dot: "bg-amber-400",                 Icon: AlertTriangle },
  stale:     { label: "STALE",     cls: "border-red-500/40    bg-red-500/10    text-red-300",     ring: "ring-red-500/30",     dot: "bg-red-500 animate-pulse",     Icon: XCircle      },
  gap:       { label: "GAP",       cls: "border-red-500/40    bg-red-500/10    text-red-300",     ring: "ring-red-500/30",     dot: "bg-red-400",                   Icon: ShieldAlert  },
  dormant:   { label: "DORMANT",   cls: "border-zinc-500/40   bg-zinc-500/10   text-zinc-400",   ring: "ring-zinc-500/20",    dot: "bg-zinc-500",                  Icon: MinusCircle  },
  inherited: { label: "INHERITED", cls: "border-sky-500/40    bg-sky-500/10    text-sky-300",     ring: "ring-sky-500/20",     dot: "bg-sky-400",                   Icon: Shield       },
};

const GRADE_CONFIG = {
  good:     { label: "GOOD",     cls: "text-emerald-400", bg: "from-emerald-500/20 to-transparent", Icon: ShieldCheck, pct: 92 },
  fair:     { label: "FAIR",     cls: "text-amber-400",   bg: "from-amber-500/20 to-transparent",   Icon: Shield,      pct: 68 },
  warning:  { label: "WARNING",  cls: "text-amber-400",   bg: "from-amber-500/20 to-transparent",   Icon: ShieldAlert, pct: 52 },
  critical: { label: "CRITICAL", cls: "text-red-400",     bg: "from-red-500/20 to-transparent",     Icon: ShieldAlert, pct: 30 },
};

// ── Helpers ──────────────────────────────────────────────────────────────────

function relativeTime(iso: string | null): string {
  if (!iso) return "no data";
  const ms = Date.now() - new Date(iso).getTime();
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// ── Sub-components ───────────────────────────────────────────────────────────

function DomainCard({ code, status }: { code: string; status: DomainStatus }) {
  const cfg = HEALTH_CONFIG[status.health];
  const { Icon } = cfg;

  return (
    <div className={`rounded-xl border bg-card/50 p-4 ring-1 ${cfg.ring} flex flex-col gap-2 hover:bg-card/80 transition-colors`}>
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className={`inline-block h-2 w-2 rounded-full flex-shrink-0 ${cfg.dot}`} />
            <span className="text-xs font-bold tracking-widest text-muted-foreground">{code}</span>
          </div>
          <p className="mt-0.5 text-sm font-semibold text-foreground leading-tight">
            {DOMAIN_NAMES[code] ?? code}
          </p>
        </div>
        <Badge variant="outline" className={`shrink-0 gap-1 text-[10px] font-bold tracking-wide ${cfg.cls}`}>
          <Icon className="h-3 w-3" />
          {cfg.label}
        </Badge>
      </div>

      {/* Note */}
      <p className="text-xs text-muted-foreground leading-snug">{status.note}</p>

      {/* Footer */}
      <div className="flex items-center justify-between mt-auto pt-1 border-t border-white/5">
        <span className="text-[10px] text-zinc-500">{status.practices} practices</span>
        {status.type === "live" ? (
          <span className="text-[10px] text-zinc-400 flex items-center gap-1">
            <Wifi className="h-2.5 w-2.5" />
            {status.lastActivityAt ? relativeTime(status.lastActivityAt) : "no data"}
          </span>
        ) : (
          <span className="text-[10px] text-zinc-500 uppercase tracking-wide">{status.type}</span>
        )}
      </div>

      {/* Record count / alerts */}
      {status.recordCount !== undefined && (
        <div className="text-[10px] text-zinc-400">
          {status.recordCount.toLocaleString()} records logged
        </div>
      )}
      {(status.openAlerts ?? 0) > 0 && (
        <div className="text-[10px] text-amber-400 flex items-center gap-1">
          <AlertTriangle className="h-3 w-3" />
          {status.openAlerts} open drift alert{status.openAlerts! > 1 ? "s" : ""}
        </div>
      )}
    </div>
  );
}

function GaugeArc({ pct, grade }: { pct: number; grade: keyof typeof GRADE_CONFIG }) {
  const cfg = GRADE_CONFIG[grade];
  const r = 54;
  const circ = Math.PI * r;
  const dash = (pct / 100) * circ;
  const color =
    grade === "good" ? "#10b981" :
    grade === "fair" || grade === "warning" ? "#f59e0b" : "#ef4444";

  return (
    <svg viewBox="0 0 140 80" className="w-36 h-auto">
      {/* Track */}
      <path
        d="M 14 72 A 54 54 0 0 1 126 72"
        fill="none" stroke="#1f2937" strokeWidth="10" strokeLinecap="round"
      />
      {/* Fill */}
      <path
        d="M 14 72 A 54 54 0 0 1 126 72"
        fill="none"
        stroke={color}
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={`${dash} ${circ}`}
        style={{ transition: "stroke-dasharray 0.8s ease" }}
      />
      {/* Label */}
      <text x="70" y="65" textAnchor="middle" fontSize="22" fontWeight="bold" fill={color}>
        {pct}
      </text>
      <text x="70" y="75" textAnchor="middle" fontSize="9" fill="#6b7280">
        POSTURE SCORE
      </text>
    </svg>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function CmmcMonitor() {
  const { data, isLoading, isError, dataUpdatedAt, refetch, isFetching } = useQuery<HeartbeatResponse>({
    queryKey: ["cmmc-heartbeat"],
    queryFn: async () => {
      const r = await fetch(`${getApiBase()}/api/cmmc/heartbeat`, {
        headers: apiHeaders(),
      });
      if (!r.ok) throw new Error("heartbeat_unavailable");
      return r.json();
    },
    refetchInterval: 30_000,
    staleTime: 25_000,
  });

  const grade = data?.overallGrade ?? "warning";
  const gradeCfg = GRADE_CONFIG[grade];
  const GradeIcon = gradeCfg.Icon;

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* ── Hero header ─────────────────────────────────────────────────────── */}
      <div className={`relative overflow-hidden border-b border-white/8 bg-gradient-to-br ${gradeCfg.bg} px-6 py-8`}>
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <Activity className="h-6 w-6 text-primary" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight">Continuous CMMC L2 Monitor</h1>
                <p className="text-sm text-muted-foreground">Real-time posture · 14 domains · 110 practices · auto-refresh 30 s</p>
              </div>
            </div>

            {/* Overall grade badge */}
            <div className="flex items-center gap-4">
              <div className="text-center">
                <GaugeArc pct={gradeCfg.pct} grade={grade} />
                <div className={`text-xs font-bold tracking-widest mt-0.5 ${gradeCfg.cls}`}>
                  POSTURE {gradeCfg.label}
                </div>
              </div>
            </div>
          </div>

          {/* Stats strip */}
          {data && (
            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Audit Records",    value: data.auditCount.toLocaleString(), Icon: Activity,     cls: "text-emerald-400" },
                { label: "Last Audit Event", value: relativeTime(data.lastAuditAt),   Icon: Clock,        cls: "text-sky-400" },
                { label: "Open Drift Alerts",value: String(data.openDriftAlerts),     Icon: AlertTriangle,cls: data.openDriftAlerts > 0 ? "text-amber-400" : "text-emerald-400" },
                { label: "Domains Monitored",value: "14",                             Icon: TrendingUp,   cls: "text-violet-400" },
              ].map(({ label, value, Icon: I, cls }) => (
                <div key={label} className="rounded-lg border border-white/8 bg-white/5 px-4 py-3">
                  <div className="flex items-center gap-2 text-muted-foreground mb-1">
                    <I className="h-3.5 w-3.5" />
                    <span className="text-xs">{label}</span>
                  </div>
                  <div className={`text-lg font-bold ${cls}`}>{value}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Refresh indicator */}
        <div className="absolute top-4 right-4 flex items-center gap-2 text-xs text-zinc-500">
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin text-primary" : ""}`} />
          {dataUpdatedAt ? `Updated ${relativeTime(new Date(dataUpdatedAt).toISOString())}` : "Loading…"}
          <button
            onClick={() => refetch()}
            className="ml-1 rounded px-2 py-0.5 border border-white/10 bg-white/5 hover:bg-white/10 transition-colors text-xs"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* ── Body ──────────────────────────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-6 py-8 space-y-8">

        {/* Loading state */}
        {isLoading && (
          <div className="flex items-center justify-center py-24 text-muted-foreground gap-3">
            <RefreshCw className="h-5 w-5 animate-spin" />
            <span>Loading posture data…</span>
          </div>
        )}

        {isError && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-red-400 text-sm">
            <div className="flex items-center gap-2 font-semibold mb-1">
              <ShieldAlert className="h-4 w-4" /> Heartbeat endpoint unavailable
            </div>
            <p className="text-xs text-red-300/70">Sign in and retry. If the problem persists the API server may be restarting.</p>
          </div>
        )}

        {data && (
          <>
            {/* ── Domain grid ─────────────────────────────────────────────── */}
            <section>
              <h2 className="text-sm font-semibold tracking-widest text-muted-foreground uppercase mb-4">
                Domain Heartbeat — 14 CMMC L2 Domains
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {Object.entries(data.domains).map(([code, status]) => (
                  <DomainCard key={code} code={code} status={status} />
                ))}
              </div>
            </section>

            {/* ── Drift alerts ────────────────────────────────────────────── */}
            <section>
              <h2 className="text-sm font-semibold tracking-widest text-muted-foreground uppercase mb-4">
                Drift & Gap Alerts
              </h2>
              {data.openDriftAlerts > 0 ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-5">
                  <div className="flex items-center gap-2 text-amber-300 font-semibold mb-2">
                    <AlertTriangle className="h-4 w-4" />
                    {data.openDriftAlerts} unacknowledged drift alert{data.openDriftAlerts > 1 ? "s" : ""}
                  </div>
                  <p className="text-xs text-amber-200/70">
                    Use POST /api/drift/:id/acknowledge (admin) to bind a Monitoring Review Receipt (MRR)
                    proving the alert was reviewed — not silently discarded.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-5">
                  <div className="flex items-center gap-2 text-emerald-400 font-semibold mb-1">
                    <CheckCircle2 className="h-4 w-4" />
                    No open drift alerts
                  </div>
                  <p className="text-xs text-muted-foreground">
                    All recorded drift measurements are acknowledged. Use POST /api/drift to record a new KL-divergence or PSI measurement.
                  </p>
                </div>
              )}

              {/* POA&M gaps summary */}
              <div className="mt-4 rounded-xl border border-white/8 bg-card/50 p-5 space-y-3">
                <h3 className="text-xs font-bold tracking-widest text-muted-foreground uppercase">Known POA&amp;M Gaps</h3>
                {[
                  { domain: "AT", gap: "No role-based awareness training program" },
                  { domain: "IR", gap: "No tabletop exercise on record" },
                  { domain: "MP", gap: "No CUI output marking capability" },
                  { domain: "PS", gap: "No formal personnel screening program" },
                  { domain: "SI", gap: "No malware scanning (cloud workload boundary)" },
                  { domain: "SC", gap: "FIPS 140-3 CMVP-validated module not in use (honest disclosure)" },
                ].map(({ domain, gap }) => (
                  <div key={domain} className="flex items-start gap-3 text-xs">
                    <Badge variant="outline" className="border-red-500/30 bg-red-500/10 text-red-300 shrink-0 text-[9px]">
                      {domain}
                    </Badge>
                    <span className="text-muted-foreground">{gap}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* ── Quantum posture ─────────────────────────────────────────── */}
            <section>
              <h2 className="text-sm font-semibold tracking-widest text-muted-foreground uppercase mb-4">
                Quantum Readiness — EO 14412 / EO 14413
              </h2>
              <div className="rounded-xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 to-transparent p-6">
                <div className="flex items-start gap-4">
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 shrink-0">
                    <Zap className="h-5 w-5 text-emerald-400" />
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/20 text-emerald-300 font-bold">
                        COMPLIANT
                      </Badge>
                      <span className="text-sm font-semibold">Trump's Twin Quantum Directives</span>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-4 text-xs text-muted-foreground">
                      <div className="rounded-lg border border-white/8 bg-white/5 p-3">
                        <p className="font-semibold text-foreground mb-1">EO 14413</p>
                        <p>National Quantum Initiative Reauthorization — updates domestic quantum research, commercialization, and workforce strategy.</p>
                      </div>
                      <div className="rounded-lg border border-white/8 bg-white/5 p-3">
                        <p className="font-semibold text-foreground mb-1">EO 14412</p>
                        <p>Securing Against Advanced Cryptographic Attacks — mandates federal + DIB migration to post-quantum (quantum-resistant) encryption.</p>
                      </div>
                    </div>
                    <p className="text-xs text-emerald-300/80 font-medium">
                      {data.quantumPosture.mechanism}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* ── Option A teaser ─────────────────────────────────────────── */}
            <section>
              <div className="rounded-xl border border-violet-500/20 bg-gradient-to-br from-violet-500/5 to-transparent p-6">
                <div className="flex items-center gap-3 mb-3">
                  <div className="rounded-lg border border-violet-500/30 bg-violet-500/10 p-2 shrink-0">
                    <Activity className="h-4 w-4 text-violet-400" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Next: SIEM Receipt Bridge</p>
                    <p className="text-xs text-muted-foreground">Option A — Push governance receipts into Splunk / Sentinel / Elastic</p>
                  </div>
                  <Badge variant="outline" className="ml-auto border-violet-500/30 bg-violet-500/10 text-violet-300 text-[10px] shrink-0">
                    ROADMAP
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Every PCM^RTOS governance receipt will become a structured CEF/JSON event in the SOC's existing SIEM —
                  queryable, alertable, and correlatable against threat intel without rip-and-replace.
                  Receipts already exist; only the adapter needs to be built.
                </p>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
