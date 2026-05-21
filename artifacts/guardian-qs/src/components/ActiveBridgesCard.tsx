// ─────────────────────────────────────────────────────────────────────────────
// Active Bridges rollup card (R11)
//
// Single-glance status of every cross-app calculator bridge that the
// platform tracks. Each entry is one localStorage handoff (kojie writer →
// guardian / kojie reader). Status comes from `introspectBridges()` in
// src/lib/bridgeReaders.ts which reuses the SAME validators as the typed
// readers — so a "valid" dot here means the payload would actually survive
// a real consumer read.
//
// Three states:
//   • teal dot      — valid (payload present and passes every invariant)
//   • muted dot     — empty or expired (no payload, or older than 24h)
//   • danger dot    — corrupt (payload present but failed invariants;
//                     entry was just cleared so the source calc can re-save)
// ─────────────────────────────────────────────────────────────────────────────
import { useEffect, useMemo, useState } from "react";
import { Network, ArrowRight, Activity, RefreshCw, Info, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  introspectBridges, BRIDGE_REGISTRY_COUNT,
  type BridgeIntrospection, type BridgeStatus,
} from "@/lib/bridgeReaders";

// Cross-app sibling URLs. The bridges in this card are populated *only* by
// these apps writing to shared localStorage keys (kojie_bridge_*,
// autospec_bridge_*). Schedule Snapshots, EVM periods entered inside
// Guardian, project metadata, etc. all live in Guardian's own DB and feed
// the EVM / Schedule / Risk panels directly — they do NOT pass through this
// bridge mechanism, which is the most common point of operator confusion.
const KOJIE_BASE = typeof window !== "undefined" ? `${window.location.origin}/kojie-tools` : "/kojie-tools";
const AUTOSPEC_BASE = typeof window !== "undefined" ? `${window.location.origin}/autospec` : "/autospec";

function fmtAge(ms: number | null): string {
  if (ms == null) return "—";
  const s = Math.floor(ms / 1000);
  if (s < 60)        return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60)        return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24)        return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

const STATUS_META: Record<BridgeStatus, { dot: string; label: string; pill: string }> = {
  valid:             { dot: "bg-primary",         label: "Active",       pill: "bg-primary/10 text-primary border-primary/20" },
  empty:             { dot: "bg-muted-foreground/40", label: "No data", pill: "bg-muted/10 text-muted-foreground border-muted/20" },
  "corrupt-cleared": { dot: "bg-red-500",         label: "Reset",        pill: "bg-red-500/10 text-red-400 border-red-500/20" },
};

export default function ActiveBridgesCard() {
  const [rows, setRows] = useState<BridgeIntrospection[]>([]);
  const [tick, setTick] = useState(0);

  // Re-poll on focus + every 30s so timestamps stay fresh while the
  // dashboard is open. Polling is cheap (synchronous localStorage reads).
  useEffect(() => {
    const refresh = () => setRows(introspectBridges());
    refresh();
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    const id = window.setInterval(refresh, 30_000);
    return () => { window.removeEventListener("focus", onFocus); window.clearInterval(id); };
  }, [tick]);

  const stats = useMemo(() => {
    let valid = 0, empty = 0, corrupt = 0;
    for (const r of rows) {
      if (r.status === "valid") valid++;
      else if (r.status === "corrupt-cleared") corrupt++;
      else empty++;
    }
    return { valid, empty, corrupt };
  }, [rows]);

  return (
    <div className="bg-card border border-border rounded-lg p-5">
      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Network className="w-4 h-4 text-primary" />
            <h3 className="font-display text-base font-medium">Active Bridges</h3>
            <span className="text-xs font-mono text-muted-foreground">
              {stats.valid} / {BRIDGE_REGISTRY_COUNT}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Cross-app calculator handoffs. Each entry is validated against the writer-side invariants on every read.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setTick((t) => t + 1)}
          className="p-1.5 text-muted-foreground hover:text-primary transition-colors rounded border border-border"
          title="Re-poll bridge status now"
          aria-label="Refresh bridge status"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Summary pills */}
      <div className="flex flex-wrap gap-2 mb-4 text-[10px]">
        <span className={cn("px-2 py-0.5 rounded-full border font-mono uppercase tracking-wider", STATUS_META.valid.pill)}>
          {stats.valid} active
        </span>
        <span className={cn("px-2 py-0.5 rounded-full border font-mono uppercase tracking-wider", STATUS_META.empty.pill)}>
          {stats.empty} idle
        </span>
        {stats.corrupt > 0 && (
          <span className={cn("px-2 py-0.5 rounded-full border font-mono uppercase tracking-wider", STATUS_META["corrupt-cleared"].pill)}>
            {stats.corrupt} reset
          </span>
        )}
      </div>

      {/* Empty-state explainer — only shows when literally zero bridges are
          active. Common point of confusion: users upload a schedule (which
          lives in Guardian's own DB and drives the EVM/Schedule panels via
          API), then expect these tiles to flip to "Active". They won't —
          these tiles fire only when a Kojie Tools or AutoSpec *calculator*
          runs and writes its result. The banner explains that distinction
          and gives the user a one-click jump to the source apps. */}
      {stats.valid === 0 && (
        <div className="mb-4 p-3 rounded-md border border-amber-500/30 bg-amber-500/5 text-[11px] text-foreground/90 leading-relaxed">
          <div className="flex items-start gap-2">
            <Info className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
            <div className="space-y-2">
              <p>
                <span className="font-semibold text-amber-400">No bridges populated yet.</span>{" "}
                These tiles only fill when a calculator in <span className="font-mono">Kojie Tools</span>
                {" "}or <span className="font-mono">AutoSpec</span> runs and saves its result —
                schedule uploads, EVM periods, and project metadata entered inside Guardian
                feed the Program Dashboard EVM / Schedule / Risk panels directly and do not
                pass through this bridge layer.
              </p>
              <div className="flex flex-wrap gap-3 pt-0.5">
                <a
                  href={KOJIE_BASE}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-primary hover:underline font-mono"
                >
                  Open Kojie Tools <ExternalLink className="w-2.5 h-2.5" />
                </a>
                <a
                  href={AUTOSPEC_BASE}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-amber-400 hover:underline font-mono"
                >
                  Open AutoSpec <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Rows */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
        {rows.map((r) => {
          const meta = STATUS_META[r.status];
          return (
            <div
              key={r.key}
              className={cn(
                "flex items-center gap-2.5 px-2.5 py-2 rounded border border-border bg-background/40",
                r.status === "valid" && "border-primary/20",
                r.status === "corrupt-cleared" && "border-red-500/30",
              )}
              title={`${r.source} → ${r.target}`}
            >
              <span className={cn("w-2 h-2 rounded-full flex-shrink-0", meta.dot)} aria-hidden />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium truncate">{r.label}</div>
                <div className="text-[10px] text-muted-foreground/80 truncate flex items-center gap-1">
                  <span className="truncate">{r.source.replace(/^Kojie · /, "").replace(/^Guardian · /, "")}</span>
                  <ArrowRight className="w-2.5 h-2.5 flex-shrink-0" />
                  <span className="truncate">{r.target.replace(/^Kojie · /, "K · ").replace(/^Guardian · /, "G · ").replace(/^Kojie internal · /, "K · ")}</span>
                </div>
              </div>
              <div className="flex flex-col items-end flex-shrink-0">
                <span className={cn("text-[9px] font-mono px-1.5 py-0.5 rounded-full border uppercase tracking-wider", meta.pill)}>
                  {meta.label}
                </span>
                <span className="text-[9px] font-mono text-muted-foreground/70 mt-0.5">
                  {fmtAge(r.ageMs)}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footnote */}
      <div className="mt-4 pt-3 border-t border-border/50 flex items-center gap-2 text-[10px] text-muted-foreground/70">
        <Activity className="w-3 h-3" />
        <span>
          Validators mirror the writer side (kojie · calcDataBridge.ts) — a payload reports "active" only if it would survive a typed read by a downstream consumer. TTL 24h.
        </span>
      </div>
    </div>
  );
}
