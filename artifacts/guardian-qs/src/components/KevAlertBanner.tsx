import { useQuery } from "@tanstack/react-query";
import { getApiBase } from "@/lib/api";
import { Shield, AlertTriangle, TrendingUp, ExternalLink } from "lucide-react";
import { Link } from "wouter";

const API_BASE = getApiBase();

interface KevStats {
  total: number;
  recent_7d: number;
  ransomware: number;
  critical_controls: number;
}

export default function KevAlertBanner() {
  const { data, isLoading, isError } = useQuery<KevStats>({
    queryKey: ["kev-stats"],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/api/kev/stats`);
      if (!res.ok) throw new Error("KEV stats unavailable");
      return res.json();
    },
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-border/40 bg-card/60 px-5 py-3 animate-pulse h-14" />
    );
  }
  if (isError || !data) return null;

  return (
    <Link href="/kev-catalog">
      <div className="group block rounded-2xl border border-[#FFB800]/25 bg-gradient-to-r from-[#FFB800]/5 via-transparent to-red-500/5 px-5 py-3 hover:border-[#FFB800]/50 transition-all cursor-pointer">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-[#FFB800]" />
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-[#FFB800]">
                gpcybersecurity.com · KEV Relay
              </span>
            </div>
            <div className="flex items-center gap-4 text-sm font-mono">
              <span className="text-foreground font-bold">{data.total.toLocaleString()}</span>
              <span className="text-muted-foreground text-xs">exploits cataloged</span>
              {data.recent_7d > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/15 text-red-400 text-[11px] font-bold border border-red-500/25">
                  <TrendingUp className="w-3 h-3" />
                  +{data.recent_7d} this week
                </span>
              )}
              {data.ransomware > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-500/12 text-orange-400 text-[11px] font-bold border border-orange-500/20">
                  <AlertTriangle className="w-3 h-3" />
                  {data.ransomware} ransomware-linked
                </span>
              )}
              {data.critical_controls > 0 && (
                <span className="hidden sm:inline text-xs text-muted-foreground">
                  {data.critical_controls} critical control gaps mapped
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1 text-xs font-mono text-primary group-hover:translate-x-0.5 transition-transform">
            View catalog <ExternalLink className="w-3 h-3" />
          </div>
        </div>
      </div>
    </Link>
  );
}
