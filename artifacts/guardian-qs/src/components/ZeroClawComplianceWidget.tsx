import { useState, useEffect } from "react";
import { ShieldCheck, Activity, ExternalLink, Wifi, WifiOff } from "lucide-react";
import { getApiBase } from "@/lib/api";
import { resolveHubUrl } from "@/lib/hubUrl";

interface Chain {
  acronym: string;
  name: string;
  gp: string;
  desc: string;
  color: string;
  status: "active" | "sealed";
  tag: string;
}

interface ZeroClawStatus {
  ok: boolean;
  relay: { online: boolean; relayId: string | null; registered: boolean };
  chains: Chain[];
  chainHead: string;
  ts: string;
}

function useZeroClawStatus() {
  const [data, setData]     = useState<ZeroClawStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = () =>
      fetch(`${getApiBase()}/api/zeroclaw/compliance`)
        .then(r => r.json())
        .then(setData)
        .catch(() => {});

    load().finally(() => setLoading(false));
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, []);

  return { data, loading };
}

export function ZeroClawComplianceWidget({ compact = false }: { compact?: boolean }) {
  const { data, loading } = useZeroClawStatus();

  if (loading) return <WidgetSkeleton />;
  if (!data?.ok) return null;

  const online = data.relay.online;

  return (
    <div className="rounded-xl border border-cyan-500/20 bg-card/60 backdrop-blur-sm overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-border/40 bg-cyan-950/20">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-cyan-400">
            SpiderClaw
          </span>
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${online ? "bg-emerald-400 animate-pulse" : "bg-amber-400"}`} />
          {online
            ? <Wifi className="w-3 h-3 text-emerald-400/60" />
            : <WifiOff className="w-3 h-3 text-amber-400/60" />}
        </div>
        <a
          href={resolveHubUrl("/guardianposse-grid/zeroclaw")}
          className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground hover:text-cyan-400 transition-colors whitespace-nowrap"
        >
          <ExternalLink className="w-3 h-3" />
          Full Chain
        </a>
      </div>

      <div className="divide-y divide-border/25">
        {data.chains.map(chain => (
          <div key={chain.acronym} className="flex items-center gap-3 px-4 py-2">
            <span
              className="shrink-0 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border leading-none"
              style={{ color: chain.color, borderColor: `${chain.color}40`, background: `${chain.color}08` }}
            >
              {chain.acronym}
            </span>
            <div className="flex-1 min-w-0">
              <div className="text-[11px] text-foreground/80 font-medium leading-none truncate">{chain.name}</div>
              {!compact && (
                <div className="text-[9px] text-muted-foreground/50 mt-0.5 truncate">{chain.desc}</div>
              )}
            </div>
            <span className="shrink-0 text-[9px] font-mono text-muted-foreground/40 hidden sm:block">{chain.tag}</span>
            <Activity className="shrink-0 w-3 h-3 text-emerald-400" />
          </div>
        ))}
      </div>

      <div className="px-4 py-2 border-t border-border/30 bg-background/30 flex items-center justify-between">
        <span className="text-[9px] font-mono text-muted-foreground/40">
          head: {data.chainHead.slice(0, 12)}…
        </span>
        <span className="text-[9px] font-mono text-muted-foreground/40">GP-#138–#143</span>
      </div>
    </div>
  );
}

function WidgetSkeleton() {
  return (
    <div className="rounded-xl border border-cyan-500/10 bg-card/40 overflow-hidden animate-pulse">
      <div className="h-9 bg-cyan-950/20 border-b border-border/30" />
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-9 border-t border-border/20 bg-muted/5" />
      ))}
      <div className="h-7 border-t border-border/20 bg-background/20" />
    </div>
  );
}
