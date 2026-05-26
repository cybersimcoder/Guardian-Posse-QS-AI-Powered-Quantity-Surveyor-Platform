/**
 * Floating status badge shown in the desktop toolkit only.
 *
 * Three states:
 *   - loading: small dot, "Detecting Spark…"
 *   - connected: green dot, "Spark · <model>"
 *   - unavailable: muted dot, "AI offline" with a retry button
 *
 * No-ops entirely in the SaaS build (gated on VITE_DESKTOP_OFFLINE via
 * sparkAI.ts).
 */
import { Cpu, RefreshCw } from "lucide-react";
import { isDesktopBuild, useSparkStatus } from "@/lib/sparkAI";

export function SparkStatusBadge() {
  const { status, loading, refresh } = useSparkStatus();
  if (!isDesktopBuild) return null;

  const dotColor = loading
    ? "bg-amber-400 animate-pulse"
    : status.available
      ? "bg-emerald-400"
      : "bg-muted-foreground/40";

  const headline = loading
    ? "Detecting Spark…"
    : status.available
      ? `Spark · ${status.models[0] ?? "ready"}`
      : "AI offline";

  return (
    <div
      data-testid="spark-status-badge"
      className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-full border border-border bg-card/95 backdrop-blur px-3 py-1.5 shadow-lg text-xs"
      title={status.endpoint ?? status.error ?? ""}
    >
      <Cpu className="w-3.5 h-3.5 text-muted-foreground" aria-hidden />
      <span className={`w-2 h-2 rounded-full ${dotColor}`} aria-hidden />
      <span className="font-mono tracking-wide">{headline}</span>
      {!loading && !status.available && (
        <button
          type="button"
          onClick={refresh}
          className="ml-1 p-1 rounded hover:bg-muted/50 transition-colors"
          aria-label="Retry Spark detection"
          data-testid="button-spark-retry"
        >
          <RefreshCw className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}
