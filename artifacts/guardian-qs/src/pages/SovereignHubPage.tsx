import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Activity, Zap, Database, RefreshCw, XCircle } from "lucide-react";
import { getApiBase, apiHeaders } from "@/lib/api";

interface ConvergenceSummary {
  generatedAt?: string;
  signals?: {
    id: string;
    label: string;
    state: "live" | "local-evidence" | "curated-reference" | "stale" | "unavailable";
    source: string;
    observedAt: string | null;
    detail: string | null;
  }[];
  packages?: {
    component: string;
    identity: { id: string; version: string };
    deliveryMode: string;
    targetSupport: { platforms: string[]; architectures: string[] };
    state: string;
    gaps: string[];
  }[];
  regulations?: {
    pack: string;
    framework: string;
    version: string;
    mappedIntent: string[];
    provenance: string;
    source: string;
    observedAt: string | null;
    freshness: string;
    exclusions: string[];
  }[];
  events?: {
    eventId: string;
    eventType: string;
    receipt: string | null;
    hash: string | null;
    source: string;
    time: string | null;
  }[];
  agents?: {
    agentId: string;
    eventId: string | number;
    eventType: string;
    receipt: string;
    source: string;
    observedAt: string | null;
  }[];
}

const AGENT_ROLES = [
  { id: "GPGV-01", code: "ILC-CR", label: "Intake Correlation" },
  { id: "GPGV-02", code: "PSW-CR", label: "Sovereign Weighting" },
  { id: "GPGV-03", code: "STA-BR", label: "Threat Analytics" },
  { id: "GPGV-04", code: "SVC-BR", label: "Vuln Posture" },
  { id: "GPGV-05", code: "SCM-BR", label: "Config Drift" },
  { id: "GPGV-06", code: "GGAV", label: "Peer Vetting" },
  { id: "GPGV-07", code: "GGAM", label: "Memory Integrity" },
  { id: "GPGV-08", code: "GGAW", label: "Watchdog" },
  { id: "GPGV-09", code: "GGAC", label: "Council Verdict" },
  { id: "GPGV-10", code: "GGAP", label: "Platform Attest" },
  { id: "GPGV-11", code: "GGAH", label: "Handoff Receipt" },
  { id: "GPGV-12", code: "GGASD", label: "Service Declare" },
];

function EmptyState({ msg }: { msg: string }) {
  return (
    <div className="flex flex-1 items-center justify-center p-8">
      <span className="text-[10px] font-mono text-muted-foreground/40 uppercase tracking-widest border border-dashed border-border/50 bg-card/20 px-3 py-1.5 rounded">
        {msg}
      </span>
    </div>
  );
}

function SectionBlock({
  title,
  titleColor = "text-muted-foreground",
  children,
  isEmpty,
  emptyMsg,
}: {
  title: string;
  titleColor?: string;
  children: React.ReactNode;
  isEmpty?: boolean;
  emptyMsg?: string;
}) {
  return (
    <div className="bg-card/10 border border-border rounded-lg flex flex-col h-full overflow-hidden shadow-sm">
      <div className="border-b border-border/50 bg-card/30 px-4 py-2.5 flex items-center justify-between">
        <span className={`text-[10px] font-mono tracking-widest uppercase ${titleColor}`}>
          {title}
        </span>
      </div>
      <div className="flex-1 flex flex-col overflow-hidden">
        {isEmpty ? <EmptyState msg={emptyMsg || "No evidence"} /> : children}
      </div>
    </div>
  );
}

function AgentTile({
  def,
  agentData,
}: {
  def: typeof AGENT_ROLES[0];
  agentData?: NonNullable<ConvergenceSummary["agents"]>[number];
}) {
  const hasData = !!agentData;
  return (
    <div
      className={`p-3 rounded-md flex flex-col gap-2 transition-all duration-300 ${
        hasData
          ? "bg-primary/5 border border-primary/30 hover:border-primary/60 shadow-[inset_0_0_20px_rgba(0,229,255,0.02)]"
          : "bg-card/30 border border-border/50 opacity-80"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-[10px] font-mono font-bold tracking-wider ${
            hasData ? "text-primary" : "text-muted-foreground"
          }`}
        >
          {def.code}
        </span>
        {hasData ? (
          <span
            className="w-1.5 h-1.5 rounded-full bg-primary shrink-0"
            style={{ boxShadow: "0 0 8px var(--primary)" }}
          />
        ) : (
          <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/30 shrink-0" />
        )}
      </div>
      <span
        className={`text-[11px] font-medium leading-tight ${
          hasData ? "text-foreground" : "text-muted-foreground/70"
        }`}
      >
        {def.label}
      </span>
      <div className="mt-auto pt-3">
        {hasData ? (
          <div className="flex flex-col gap-0.5 text-[10px] font-mono">
            <span className="text-primary/90 uppercase tracking-widest truncate">
              RECEIPT OBSERVED
            </span>
            <span
              className="text-muted-foreground truncate opacity-80"
              title={agentData.eventType}
            >
              {agentData.eventType}
            </span>
          </div>
        ) : (
          <div className="text-[9px] font-mono text-muted-foreground/40 uppercase tracking-widest border-t border-border/30 pt-1.5 mt-1">
            Awaiting Evidence
          </div>
        )}
      </div>
    </div>
  );
}

function SignalStateBadge({ state }: { state: string }) {
  const styles =
    {
      live: "text-primary border-primary/30 bg-primary/10",
      "local-evidence": "text-accent border-accent/30 bg-accent/10",
      "curated-reference": "text-[#a855f7] border-[#a855f7]/30 bg-[#a855f7]/10",
      stale: "text-secondary border-secondary/30 bg-secondary/10",
      unavailable: "text-muted-foreground border-border bg-muted",
    }[state] || "text-muted-foreground border-border bg-muted";

  return (
    <span
      className={`px-1.5 py-0.5 border rounded text-[9px] uppercase tracking-wider ${styles}`}
    >
      {state}
    </span>
  );
}

function SignalsPanel({ signals }: { signals?: ConvergenceSummary["signals"] }) {
  return (
    <div className="overflow-x-auto flex-1">
      <table className="w-full text-xs font-mono text-left whitespace-nowrap">
        <thead className="sticky top-0 bg-card/80 backdrop-blur z-10">
          <tr className="border-b border-border text-muted-foreground">
            <th className="font-normal py-2.5 px-4">ID</th>
            <th className="font-normal py-2.5 px-4">Label</th>
            <th className="font-normal py-2.5 px-4">State</th>
            <th className="font-normal py-2.5 px-4">Source</th>
            <th className="font-normal py-2.5 px-4">Observed At</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/30">
          {signals?.map((s) => (
            <tr key={s.id} className="hover:bg-card/40 transition-colors">
              <td className="py-2.5 px-4 text-accent font-bold">{s.id}</td>
              <td
                className="py-2.5 px-4 text-foreground truncate max-w-[150px]"
                title={s.detail || s.label}
              >
                {s.label}
              </td>
              <td className="py-2.5 px-4">
                <SignalStateBadge state={s.state} />
              </td>
              <td className="py-2.5 px-4 text-muted-foreground truncate max-w-[100px]">
                {s.source}
              </td>
              <td className="py-2.5 px-4 text-muted-foreground/60">{s.observedAt ?? "Not observed"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RegulationsPanel({
  regulations,
}: {
  regulations?: ConvergenceSummary["regulations"];
}) {
  return (
    <div className="overflow-x-auto flex-1">
      <table className="w-full text-xs font-mono text-left whitespace-nowrap">
        <thead className="sticky top-0 bg-card/80 backdrop-blur z-10">
          <tr className="border-b border-border text-muted-foreground">
            <th className="font-normal py-2.5 px-4">Framework</th>
            <th className="font-normal py-2.5 px-4">Intent</th>
            <th className="font-normal py-2.5 px-4">Freshness</th>
            <th className="font-normal py-2.5 px-4">Gaps</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/30">
          {regulations?.map((r, i) => (
            <tr key={i} className="hover:bg-card/40 transition-colors">
              <td className="py-2.5 px-4">
                <div className="text-foreground">{r.framework}</div>
                <div className="text-[9px] text-muted-foreground">
                  {r.version} · {r.pack}
                </div>
              </td>
              <td
                className="py-2.5 px-4 text-primary truncate max-w-[150px]"
                title={r.mappedIntent.join(" · ")}
              >
                {r.mappedIntent.length ? r.mappedIntent.join(" · ") : "No mapped discipline"}
              </td>
              <td className="py-2.5 px-4 text-muted-foreground">{r.freshness}</td>
              <td className="py-2.5 px-4">
                {r.exclusions && r.exclusions.length > 0 ? (
                  <span className="text-secondary">{r.exclusions.length} Exclusions</span>
                ) : (
                  <span className="text-primary/70">None</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PackagesPanel({
  packages,
}: {
  packages?: ConvergenceSummary["packages"];
}) {
  return (
    <div className="flex flex-col gap-px bg-border/30 flex-1 overflow-y-auto max-h-[300px]">
      {packages?.map((p) => (
        <div key={p.identity.id} className="p-4 bg-card/30 flex flex-col gap-2">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="text-xs font-bold text-foreground font-mono truncate">
                {p.component}
              </div>
              <div className="text-[10px] text-primary font-mono truncate">
                {p.identity.id} · v{p.identity.version}
              </div>
            </div>
            <div className="text-[9px] uppercase tracking-widest px-1.5 py-0.5 rounded border border-border bg-background text-muted-foreground shrink-0">
              {p.state}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[10px] font-mono mt-1">
            <div className="truncate">
              <span className="text-muted-foreground/60 mr-1">DLV:</span>
              <span className="text-muted-foreground">{p.deliveryMode}</span>
            </div>
            <div className="truncate">
              <span className="text-muted-foreground/60 mr-1">TGT:</span>
               <span className="text-muted-foreground">
                 {p.targetSupport.platforms.join("/")} · {p.targetSupport.architectures.join("/")}
               </span>
            </div>
          </div>
          {p.gaps && p.gaps.length > 0 && (
            <div className="mt-2 pt-2 border-t border-border/30 flex gap-1.5 overflow-x-auto">
              <span className="text-[9px] text-secondary uppercase tracking-widest shrink-0 mt-0.5 font-bold">
                GAPS
              </span>
              {p.gaps.map((g, i) => (
                <span
                  key={i}
                  className="text-[9px] bg-secondary/10 border border-secondary/20 text-secondary px-1.5 py-0.5 rounded whitespace-nowrap"
                >
                  {g}
                </span>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function EventsPanel({ events }: { events?: ConvergenceSummary["events"] }) {
  return (
    <div className="flex flex-col flex-1 divide-y divide-border/30 bg-card/10 overflow-y-auto max-h-[300px]">
      {events?.map((e, idx) => (
        <div
          key={idx}
          className="py-3 px-4 flex flex-col gap-1.5 hover:bg-card/50 transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono text-primary font-bold truncate">
              {e.eventId}
            </span>
            <span className="text-[9px] font-mono text-muted-foreground/60 shrink-0">
              {e.time ?? "Not observed"}
            </span>
          </div>
          <div className="flex flex-col gap-1 min-w-0">
            <span className="text-xs font-mono text-foreground truncate">
              {e.eventType} · {e.receipt ?? "UNLINKED RECEIPT"}
            </span>
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-[9px] font-mono text-accent truncate opacity-80"
                title={e.hash ?? "No stored receipt hash"}
              >
                {e.hash ? `SHA·${e.hash.substring(0, 16)}` : "NO STORED HASH"}
              </span>
              <span className="text-[9px] font-mono text-muted-foreground truncate max-w-[80px] text-right">
                {e.source}
              </span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

import { GovernedEvidenceSection } from "@/components/sovereign-hub/GovernedEvidenceSection";

export default function SovereignHubPage() {
  const { data, isLoading, isError, isFetching } = useQuery({
    queryKey: ["operational-convergence-summary"],
    queryFn: async () => {
      const res = await fetch(
        `${getApiBase()}/api/operational-convergence/summary`,
        { headers: apiHeaders() }
      );
      if (!res.ok) {
        if (res.status === 404 || res.status === 401 || res.status === 403) {
          return null;
        }
        throw new Error("Failed to fetch convergence summary");
      }
      return res.json() as Promise<ConvergenceSummary>;
    },
    refetchInterval: 15000,
    staleTime: 5000,
  });

  const connState = isError
    ? "ERROR"
    : isLoading
    ? "CONNECTING"
    : data
    ? isFetching
      ? "REFRESHING"
      : "CONNECTED"
    : "NO EVIDENCE";

  const stateColors = {
    CONNECTED: "bg-primary/10 border-primary/30 text-primary",
    CONNECTING: "bg-accent/10 border-accent/30 text-accent",
    REFRESHING: "bg-secondary/10 border-secondary/30 text-secondary",
    ERROR: "bg-destructive/10 border-destructive/30 text-destructive",
    "NO EVIDENCE": "bg-muted/30 border-border/60 text-muted-foreground",
  }[connState];

  let observedAt = "—";
  if (data?.generatedAt) {
    try {
      observedAt = new Date(data.generatedAt)
        .toISOString()
        .replace("T", " ")
        .replace("Z", " UTC");
    } catch {
      observedAt = data.generatedAt;
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground p-4 md:p-6 font-sans">
      <div className="max-w-[1400px] mx-auto flex flex-col">
        {/* Command Bar */}
        <div className="flex flex-wrap items-center justify-between gap-6 mb-6 border-b border-border/60 pb-5">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-center text-primary shadow-[0_0_20px_rgba(0,229,255,0.15)]">
              <Zap className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-display font-semibold tracking-wide text-foreground leading-tight">
                Sovereign Hub
              </h1>
              <div className="text-[11px] font-mono text-primary uppercase tracking-widest mt-0.5">
                Operational Convergence View
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <Link
              href="/sovereign-package-install"
              className="whitespace-nowrap px-3 py-1.5 text-xs font-mono rounded bg-card/50 border border-border text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors"
            >
              Pkg Installer
            </Link>
            <Link
              href="/log-agg"
              className="whitespace-nowrap px-3 py-1.5 text-xs font-mono rounded bg-card/50 border border-border text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors"
            >
              Log Aggregation
            </Link>
            <Link
              href="/govrnd-hive-mind"
              className="whitespace-nowrap px-3 py-1.5 text-xs font-mono rounded bg-card/50 border border-border text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors"
            >
              Hive Mind
            </Link>
            <Link
              href="/continuous-compliance-monitor"
              className="whitespace-nowrap px-3 py-1.5 text-xs font-mono rounded bg-card/50 border border-border text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors"
            >
              Compliance
            </Link>
          </div>
        </div>

        {/* State Banner */}
        <div
          className={`mb-8 px-5 py-3.5 rounded-lg border flex flex-wrap items-center justify-between gap-4 transition-colors duration-500 shadow-sm ${stateColors}`}
        >
          <div className="flex items-center gap-3">
            {connState === "ERROR" ? (
              <XCircle className="w-4 h-4" />
            ) : connState === "CONNECTED" ? (
              <Activity className="w-4 h-4 animate-pulse" />
            ) : connState === "CONNECTING" || connState === "REFRESHING" ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Database className="w-4 h-4 opacity-70" />
            )}
            <span className="text-sm font-mono font-bold tracking-widest uppercase">
              {connState}
            </span>
          </div>
          <div className="flex items-center gap-8">
            <div className="flex items-center gap-2 text-[11px] font-mono">
              <span className="opacity-70 tracking-widest uppercase">Observed</span>
              <span className="font-bold">{observedAt}</span>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono">
              <span className="opacity-70 tracking-widest uppercase">
                 Receipt-backed Agents
              </span>
                <span className="font-bold">
                  {new Set(data?.agents?.map((agent) => agent.agentId) ?? []).size} / 12 evidenced
                </span>
            </div>
          </div>
        </div>

        {/* Bounded Agents */}
        <div className="mb-8">
          <SectionBlock title="Operational Bounded Agents">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3 p-4 bg-background/50">
              {AGENT_ROLES.map((def) => {
                const agentData = data?.agents?.find((a) => a.agentId === def.id);
                return (
                  <AgentTile key={def.id} def={def} agentData={agentData} />
                );
              })}
            </div>
          </SectionBlock>
        </div>

        {/* Main 3-column layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 flex flex-col gap-6">
            <div className="flex-1 min-h-[300px]">
              <SectionBlock
                title="Signals Convergence"
                isEmpty={!data?.signals?.length}
                emptyMsg="NO SIGNAL EVIDENCE OBSERVED"
              >
                <SignalsPanel signals={data?.signals} />
              </SectionBlock>
            </div>
            <div className="flex-1 min-h-[250px]">
              <SectionBlock
                title="Regulatory Mapping"
                isEmpty={!data?.regulations?.length}
                emptyMsg="NO COMPLIANCE EVIDENCE"
              >
                <RegulationsPanel regulations={data?.regulations} />
              </SectionBlock>
            </div>
          </div>
          <div className="flex flex-col gap-6">
            <div className="min-h-[250px]">
              <SectionBlock
                title="Sovereign Packages"
                isEmpty={!data?.packages?.length}
                emptyMsg="NO PACKAGE EVIDENCE"
              >
                <PackagesPanel packages={data?.packages} />
              </SectionBlock>
            </div>
            <div className="flex-1 min-h-[300px]">
              <SectionBlock
                title="Event Ledger"
                isEmpty={!data?.events?.length}
                emptyMsg="NO EVENT RECEIPTS OBSERVED"
              >
                <EventsPanel events={data?.events} />
              </SectionBlock>
            </div>
          </div>
        </div>

        <GovernedEvidenceSection />
      </div>
    </div>
  );
}
