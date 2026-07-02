/**
 * Drop-in AI-assist panel for any calculator in the field toolkit.
 *
 * Usage:
 *   <SparkAssist
 *     title="Narrative justification"
 *     systemPrompt="You are a NRC-licensed health physicist..."
 *     inputs={{ dcgl: 0.12, mda: 0.04, decision: "PASS" }}
 *     prompt="Write a 3-paragraph procurement-grade justification..."
 *   />
 *
 * Renders nothing in the SaaS build. In the desktop build it shows a
 * collapsible panel with a "Generate" button that streams a response
 * from Spark via the toolkit's localhost proxy.
 */
import { useRef, useState } from "react";
import { Sparkles, StopCircle, Copy, Check } from "lucide-react";
import { isDesktopBuild, sparkChat, useSparkModel, useSparkStatus } from "@/lib/sparkAI";
import { AI_SLOW_MODEL_NOTICE } from "@/lib/aiConfig";

export interface SparkAssistProps {
  title?: string;
  systemPrompt?: string;
  prompt: string;
  /** Structured context auto-serialized into the user prompt as JSON. */
  inputs?: Record<string, unknown>;
  /** Override the model. Defaults to the first model Spark reports. */
  model?: string;
}

export function SparkAssist({
  title = "AI assist",
  systemPrompt,
  prompt,
  inputs,
  model,
}: SparkAssistProps) {
  const { status } = useSparkStatus();
  const { model: globalModel } = useSparkModel();
  const [output, setOutput] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  if (!isDesktopBuild) return null;

  // Resolution order: explicit prop > global picker > first available.
  const effectiveModel = model ?? globalModel ?? status.models[0];
  const canRun = status.available && !!effectiveModel && !running;

  async function run() {
    if (!canRun) return;
    setOutput("");
    setError(null);
    setRunning(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const userMsg = inputs
      ? `${prompt}\n\nContext (JSON):\n${JSON.stringify(inputs, null, 2)}`
      : prompt;
    try {
      const messages = [
        ...(systemPrompt ? [{ role: "system" as const, content: systemPrompt }] : []),
        { role: "user" as const, content: userMsg },
      ];
      for await (const chunk of sparkChat(effectiveModel!, messages, { signal: ctrl.signal })) {
        setOutput((prev) => prev + chunk);
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        setError((e as Error).message);
      }
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  }

  function stop() {
    abortRef.current?.abort();
  }

  async function copyOutput() {
    await navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="rounded-lg border border-border bg-card p-4 mt-4" data-testid="spark-assist">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#00E5FF]" aria-hidden />
          <p className="text-sm font-bold">{title}</p>
          {status.available && (
            <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
              · local · {effectiveModel}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {running ? (
            <button
              type="button"
              onClick={stop}
              className="text-[10px] font-mono uppercase tracking-wider px-2 py-1 rounded border border-border hover:border-red-400 hover:text-red-400 flex items-center gap-1"
              data-testid="button-spark-stop"
            >
              <StopCircle className="w-3 h-3" /> Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={run}
              disabled={!canRun}
              className="text-[10px] font-mono uppercase tracking-wider px-2 py-1 rounded border border-border hover:border-[#00E5FF] hover:text-[#00E5FF] disabled:opacity-40 disabled:cursor-not-allowed"
              data-testid="button-spark-generate"
            >
              Generate
            </button>
          )}
        </div>
      </div>

      {!status.available && (
        <p className="text-xs text-muted-foreground">
          No local AI endpoint detected. Start Ollama on this machine or on a
          reachable NVIDIA Spark, then use the badge in the corner to retry.
        </p>
      )}

      {running && (
        <p
          className="text-xs text-muted-foreground flex items-center gap-1.5 mb-2"
          data-testid="spark-slow-notice"
        >
          <Sparkles className="w-3 h-3 animate-pulse text-[#00E5FF]" aria-hidden />
          {AI_SLOW_MODEL_NOTICE}
        </p>
      )}

      {error && (
        <p className="text-xs text-red-400 font-mono" data-testid="spark-error">{error}</p>
      )}

      {output && (
        <div className="relative">
          <pre className="text-xs whitespace-pre-wrap leading-relaxed bg-muted/30 rounded p-3 max-h-96 overflow-auto" data-testid="spark-output">
            {output}
          </pre>
          <button
            type="button"
            onClick={copyOutput}
            className="absolute top-2 right-2 p-1 rounded hover:bg-muted transition-colors"
            aria-label="Copy output"
            data-testid="button-spark-copy"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          </button>
        </div>
      )}
    </div>
  );
}
