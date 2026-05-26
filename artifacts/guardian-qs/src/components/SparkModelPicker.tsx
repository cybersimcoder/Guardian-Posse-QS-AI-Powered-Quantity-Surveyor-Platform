/**
 * Inline (non-floating) Spark model picker for Settings / configuration
 * pages. Same data source as the floating badge — selection is global
 * and persists across sessions via localStorage.
 *
 * No-ops entirely in the SaaS build.
 */
import { Cpu, RefreshCw, Check } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { isDesktopBuild, useSparkModel, useSparkStatus } from "@/lib/sparkAI";

export function SparkModelPicker() {
  const { status, loading, refresh } = useSparkStatus();
  const { model, setModel, available } = useSparkModel();

  if (!isDesktopBuild) return null;

  return (
    <Card className="bg-card border-border" data-testid="spark-model-picker-card">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 font-display">
            <Cpu className="w-5 h-5 text-primary" /> Local AI (NVIDIA Spark / Ollama)
          </CardTitle>
          <div className="flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                loading
                  ? "bg-amber-400 animate-pulse"
                  : status.available
                    ? "bg-emerald-400"
                    : "bg-muted-foreground/40"
              }`}
              aria-hidden
            />
            <span className="text-xs font-mono text-muted-foreground">
              {loading ? "detecting…" : status.available ? `${available.length} model(s)` : "offline"}
            </span>
            <button
              type="button"
              onClick={refresh}
              className="p-1.5 rounded hover:bg-muted/50 transition-colors"
              aria-label="Re-detect Spark"
              data-testid="button-spark-rescan-settings"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>
        <CardDescription>
          {status.available ? (
            <>Detected at <span className="font-mono">{status.endpoint}</span>. Pick the model AI-Assist panels and the AI Console will use by default.</>
          ) : (
            <>No Ollama-compatible endpoint responded. Start <span className="font-mono">ollama serve</span> on this machine or on a reachable NVIDIA Spark, then click rescan.</>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {status.error && !status.available && (
          <p className="text-xs text-muted-foreground font-mono mb-3" data-testid="spark-picker-error">
            Probed: <span>{status.error}</span>
          </p>
        )}

        {status.available && available.length > 0 && (
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {available.map((m) => {
              const selected = m === model;
              return (
                <li key={m}>
                  <button
                    type="button"
                    onClick={() => setModel(m)}
                    className={`w-full text-left px-3 py-2 rounded-md border flex items-center justify-between gap-2 transition-colors ${
                      selected
                        ? "border-[#00c8a0] bg-[#00c8a0]/10 text-[#00c8a0]"
                        : "border-border bg-background/60 hover:border-[#00c8a0]/60"
                    }`}
                    aria-pressed={selected}
                    data-testid={`spark-picker-model-${m.replace(/[^a-z0-9]/gi, "-")}`}
                  >
                    <span className="font-mono text-sm truncate">{m}</span>
                    {selected && <Check className="w-4 h-4 flex-shrink-0" />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {status.available && available.length === 0 && (
          <p className="text-xs text-muted-foreground">
            The endpoint responded but reports zero installed models. Run{" "}
            <span className="font-mono">ollama pull llama3.1:70b</span> (or any other model) on the Spark, then rescan.
          </p>
        )}

        <p className="text-[10px] font-mono text-muted-foreground/70 mt-4 leading-snug">
          Endpoint resolution: <span className="text-muted-foreground">KOJIE_AI_ENDPOINT</span> → 127.0.0.1:11434 → spark.local:11434.
          Set <span className="text-muted-foreground">KOJIE_AI_ENDPOINT=http://127.0.0.1:11434</span> before launch to disable LAN discovery.
        </p>
      </CardContent>
    </Card>
  );
}
