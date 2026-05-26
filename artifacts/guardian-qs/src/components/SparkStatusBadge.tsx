/**
 * Floating status badge + model picker for the desktop toolkit.
 *
 * Three states:
 *   - loading: amber pulse, "Detecting Spark…"
 *   - connected: green dot, "Spark · <model>" — click to pick a different model
 *   - unavailable: muted dot, "AI offline" with a retry button
 *
 * No-ops entirely in the SaaS build (gated on VITE_DESKTOP_OFFLINE via
 * sparkAI.ts).
 */
import { useEffect, useRef, useState } from "react";
import { Cpu, RefreshCw, Check, ChevronDown } from "lucide-react";
import { isDesktopBuild, useSparkModel, useSparkStatus } from "@/lib/sparkAI";

export function SparkStatusBadge() {
  const { status, loading, refresh } = useSparkStatus();
  const { model, setModel, available } = useSparkModel();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  // Close picker on outside click / escape.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!isDesktopBuild) return null;

  const dotColor = loading
    ? "bg-amber-400 animate-pulse"
    : status.available
      ? "bg-emerald-400"
      : "bg-muted-foreground/40";

  const headline = loading
    ? "Detecting Spark…"
    : status.available
      ? `Spark · ${model ?? "ready"}`
      : "AI offline";

  const canOpenPicker = status.available && available.length > 0;

  return (
    <div
      ref={ref}
      data-testid="spark-status-badge"
      className="fixed bottom-4 right-4 z-50 text-xs"
    >
      <button
        type="button"
        onClick={() => canOpenPicker && setOpen((o) => !o)}
        disabled={!canOpenPicker}
        className="flex items-center gap-2 rounded-full border border-border bg-card/95 backdrop-blur px-3 py-1.5 shadow-lg hover:border-[#00c8a0]/60 transition-colors disabled:cursor-default disabled:hover:border-border"
        title={status.endpoint ?? status.error ?? ""}
        aria-expanded={open}
        data-testid="button-spark-badge"
      >
        <Cpu className="w-3.5 h-3.5 text-muted-foreground" aria-hidden />
        <span className={`w-2 h-2 rounded-full ${dotColor}`} aria-hidden />
        <span className="font-mono tracking-wide">{headline}</span>
        {canOpenPicker && (
          <ChevronDown
            className={`w-3 h-3 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
            aria-hidden
          />
        )}
        {!loading && !status.available && (
          <span
            role="button"
            tabIndex={0}
            onClick={(e) => { e.stopPropagation(); refresh(); }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); refresh(); } }}
            className="ml-1 p-1 rounded hover:bg-muted/50 transition-colors"
            aria-label="Retry Spark detection"
            data-testid="button-spark-retry"
          >
            <RefreshCw className="w-3 h-3" />
          </span>
        )}
      </button>

      {open && canOpenPicker && (
        <div
          className="absolute bottom-full right-0 mb-2 w-64 rounded-lg border border-border bg-card shadow-xl overflow-hidden"
          role="listbox"
          data-testid="spark-model-picker"
        >
          <div className="px-3 py-2 border-b border-border flex items-center justify-between">
            <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
              Model · {available.length} available
            </p>
            <button
              type="button"
              onClick={() => { refresh(); }}
              className="p-1 rounded hover:bg-muted/50 transition-colors"
              aria-label="Re-detect Spark"
              data-testid="button-spark-rescan"
            >
              <RefreshCw className="w-3 h-3" />
            </button>
          </div>
          <ul className="max-h-72 overflow-auto">
            {available.map((m) => {
              const selected = m === model;
              return (
                <li key={m}>
                  <button
                    type="button"
                    onClick={() => { setModel(m); setOpen(false); }}
                    className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 hover:bg-muted/50 transition-colors ${
                      selected ? "bg-[#00c8a0]/10 text-[#00c8a0]" : ""
                    }`}
                    role="option"
                    aria-selected={selected}
                    data-testid={`spark-model-${m.replace(/[^a-z0-9]/gi, "-")}`}
                  >
                    <span className="font-mono text-xs truncate">{m}</span>
                    {selected && <Check className="w-3.5 h-3.5 flex-shrink-0" />}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="px-3 py-2 border-t border-border text-[10px] text-muted-foreground leading-snug">
            Selection persists across sessions. Calculators that override the model with their own prop will ignore this pick.
          </p>
        </div>
      )}
    </div>
  );
}
