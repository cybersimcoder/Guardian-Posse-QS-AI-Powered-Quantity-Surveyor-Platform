import { useEffect, useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Brain, ThumbsUp, ThumbsDown, ChevronDown, ChevronUp, Circle } from "lucide-react";
import { fetchActivePrompt, type ActivePrompt } from "@/lib/api";

export default function Feedback() {
  const [prompt, setPrompt] = useState<ActivePrompt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showRaw, setShowRaw] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchActivePrompt()
      .then((p) => { if (!cancelled) setPrompt(p); })
      .catch((e: Error) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  return (
    <AppLayout>
      <div className="mb-8">
        <h1 className="text-3xl font-display font-bold">Learning</h1>
        <p className="text-muted-foreground mt-1">
          The agent that drafts outreach is governed by the prompt below. As you accept and reject candidates,
          per-scout tag weights shift — and the next batch&apos;s drafts cite the up-weighted tags first.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-8">
        <div className="md:col-span-2 space-y-6">
          <div className="glass-panel p-6 rounded-xl border border-border">
            <div className="flex items-start justify-between gap-3 mb-4">
              <h3 className="text-lg font-medium flex items-center gap-2">
                <Brain className="w-5 h-5 violet-text" />
                Active prompt
              </h3>
              {prompt && (
                <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-emerald-400/90">
                  <Circle className="w-2 h-2 fill-current" />
                  Live
                </div>
              )}
            </div>

            {loading && (
              <div className="bg-background rounded-md p-4 font-mono text-sm text-muted-foreground border border-border">
                Loading active prompt…
              </div>
            )}

            {error && (
              <div className="bg-background rounded-md p-4 font-mono text-sm text-destructive border border-destructive/40">
                Failed to load active prompt: {error}
              </div>
            )}

            {prompt && (
              <div className="space-y-5">
                <p className="text-sm text-muted-foreground leading-relaxed">{prompt.statusMessage}</p>

                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70 mb-2">
                    Seven rules the drafter is bound to
                  </div>
                  <ol className="space-y-2.5">
                    {prompt.rules.map((r) => (
                      <li key={r.n} className="flex gap-3 text-sm">
                        <div className="shrink-0 w-6 h-6 rounded-full bg-primary/15 text-primary font-mono text-xs flex items-center justify-center mt-0.5">
                          {r.n}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="font-medium">{r.title}</span>
                            <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70">
                              {r.source}
                            </span>
                          </div>
                          <div className="text-muted-foreground text-[13px] leading-relaxed">{r.oneLiner}</div>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="grid sm:grid-cols-3 gap-3 pt-2 border-t border-border">
                  <PromptStat label="Model — primary" value={prompt.modelCascade.find(m => m.role === "primary")?.provider ?? "—"} />
                  <PromptStat label="Fallback" value={prompt.modelCascade.find(m => m.role === "fallback")?.provider ?? "—"} />
                  <PromptStat label="LLM drafts per run" value={`top ${prompt.draftCapPerRun} by score`} />
                </div>

                <p className="text-xs text-muted-foreground leading-relaxed pt-1">{prompt.note}</p>

                <button
                  type="button"
                  onClick={() => setShowRaw((v) => !v)}
                  className="flex items-center gap-1.5 text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
                >
                  {showRaw ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  {showRaw ? "Hide" : "Show"} raw system prompt
                </button>

                {showRaw && (
                  <pre className="bg-background rounded-md p-4 font-mono text-[11px] leading-relaxed text-muted-foreground whitespace-pre-wrap border border-border overflow-x-auto">
                    {prompt.systemPrompt}
                  </pre>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col items-center justify-center py-16 text-center border border-border border-dashed rounded-xl bg-card/30">
            <div className="flex gap-4 mb-6">
              <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
                <ThumbsUp className="w-5 h-5 text-muted-foreground" />
              </div>
              <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
                <ThumbsDown className="w-5 h-5 text-muted-foreground" />
              </div>
            </div>
            <h3 className="text-lg font-display font-bold mb-2">Feedback log not yet on this page</h3>
            <p className="text-muted-foreground text-sm max-w-md mx-auto">
              Feedback is captured server-side and reshapes each Scout&apos;s tag weights immediately — but the
              per-event log is not yet surfaced here. Per-scout learned weights are visible on each Scout&apos;s
              detail page today.
            </p>
          </div>
        </div>

        <div className="space-y-6">
          <div className="glass-panel p-6 rounded-xl border border-border">
            <h3 className="font-medium mb-2">What this page will do</h3>
            <p className="text-sm text-muted-foreground leading-relaxed mb-4">
              Show the prompt the agent is using right now, the weights it has learned from your feedback, and a
              running log of every accept/reject decision so the reasoning is auditable.
            </p>
            <ul className="text-sm space-y-3 text-muted-foreground">
              <li className="flex items-start gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                <span><span className="text-foreground">Live prompt</span> — shipped (above)</span>
              </li>
              <li className="flex items-start gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                <span><span className="text-foreground">Re-rank next batch from feedback</span> — shipped; per-scout weights drive prompt context</span>
              </li>
              <li className="flex items-start gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 shrink-0" />
                <span><span className="text-foreground">Per-event feedback log</span> — captured server-side, not yet rendered here</span>
              </li>
            </ul>
            <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70 mt-4">
              Prompt live · log surface in progress
            </p>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}

function PromptStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-background/50 rounded-md p-3 border border-border">
      <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70 mb-1">{label}</div>
      <div className="text-sm font-medium truncate">{value}</div>
    </div>
  );
}
