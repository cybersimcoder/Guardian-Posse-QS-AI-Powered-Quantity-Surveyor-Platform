import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { AppLayout } from "@/components/layout/AppLayout";
import { Brain, ThumbsUp, ThumbsDown, ChevronDown, ChevronUp, Circle, Reply, MinusCircle } from "lucide-react";
import { fetchActivePrompt, fetchRecentFeedback, type ActivePrompt, type FeedbackEvent } from "@/lib/api";

export default function Feedback() {
  const [prompt, setPrompt] = useState<ActivePrompt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showRaw, setShowRaw] = useState(false);

  const [events, setEvents] = useState<FeedbackEvent[] | null>(null);
  const [eventsError, setEventsError] = useState<string | null>(null);
  const [eventsLoading, setEventsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchActivePrompt()
      .then((p) => { if (!cancelled) setPrompt(p); })
      .catch((e: Error) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchRecentFeedback(30)
      .then((rows) => { if (!cancelled) setEvents(rows); })
      .catch((e: Error) => { if (!cancelled) setEventsError(e.message); })
      .finally(() => { if (!cancelled) setEventsLoading(false); });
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

          {/* Learning ledger — the per-event accept/reject/skip/reply trail,
              read back from the same rows the feedback POST writes. */}
          <div className="glass-panel rounded-xl border border-border overflow-hidden">
            <div className="flex items-center justify-between gap-3 p-5 border-b border-border">
              <h3 className="text-lg font-medium flex items-center gap-2">
                <Brain className="w-5 h-5 text-primary" />
                Learning ledger
              </h3>
              <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70">
                {events ? `${events.length} recent ${events.length === 1 ? "event" : "events"}` : "—"}
              </span>
            </div>

            {eventsLoading && (
              <div className="divide-y divide-border">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="p-4 flex items-center gap-4">
                    <div className="w-9 h-9 rounded-full bg-muted animate-pulse shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 w-1/3 rounded bg-muted animate-pulse" />
                      <div className="h-2.5 w-1/2 rounded bg-muted/70 animate-pulse" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {!eventsLoading && eventsError && (
              <div className="p-5 font-mono text-sm text-destructive">Failed to load ledger: {eventsError}</div>
            )}

            {!eventsLoading && !eventsError && events && events.length === 0 && (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <div className="flex gap-4 mb-6">
                  <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
                    <ThumbsUp className="w-5 h-5 text-muted-foreground" />
                  </div>
                  <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
                    <ThumbsDown className="w-5 h-5 text-muted-foreground" />
                  </div>
                </div>
                <h3 className="text-lg font-display font-bold mb-2">No feedback yet</h3>
                <p className="text-muted-foreground text-sm max-w-md mx-auto">
                  Accept or reject candidates from a Scout&apos;s run and each decision lands here — with the tag
                  weights it shifted — so the agent&apos;s learning is auditable end to end.
                </p>
              </div>
            )}

            {!eventsLoading && !eventsError && events && events.length > 0 && (
              <motion.ul
                initial="hidden"
                animate="show"
                variants={{ hidden: {}, show: { transition: { staggerChildren: 0.045 } } }}
                className="divide-y divide-border"
              >
                {events.map((ev) => (
                  <LedgerRow key={ev.id} ev={ev} />
                ))}
              </motion.ul>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="glass-panel p-6 rounded-xl border border-border">
            <h3 className="font-medium mb-2">What this page does</h3>
            <p className="text-sm text-muted-foreground leading-relaxed mb-4">
              Shows the prompt the agent is using right now, the weights it has learned from your feedback, and a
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
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                <span><span className="text-foreground">Per-event feedback log</span> — shipped; the Learning ledger renders your own decisions and the weight deltas they applied</span>
              </li>
            </ul>
            <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70 mt-4">
              Prompt live · ledger live
            </p>
          </div>

          <div className="glass-panel p-6 rounded-xl border border-border">
            <h3 className="font-medium mb-2">How a weight moves</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Each decision nudges the tags on that candidate&apos;s profile — an
              <span className="text-emerald-300"> accept</span> raises them, a
              <span className="text-rose-300"> reject</span> lowers them. The ledger shows the top deltas per
              event; the full per-scout weight map lives on each Scout&apos;s detail page.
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

const SIGNAL_META: Record<
  FeedbackEvent["signal"],
  { label: string; icon: typeof ThumbsUp; tone: string; ring: string }
> = {
  accept: { label: "Accepted", icon: ThumbsUp, tone: "text-emerald-400", ring: "bg-emerald-400/10" },
  reject: { label: "Rejected", icon: ThumbsDown, tone: "text-rose-400", ring: "bg-rose-400/10" },
  skip: { label: "Skipped", icon: MinusCircle, tone: "text-muted-foreground", ring: "bg-muted" },
  reply: { label: "Replied", icon: Reply, tone: "gold-text", ring: "bg-gold/10" },
};

function topDeltas(delta: Record<string, number>, n = 3): [string, number][] {
  return Object.entries(delta || {})
    .filter(([, w]) => typeof w === "number" && w !== 0)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, n);
}

function relTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const s = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}

function LedgerRow({ ev }: { ev: FeedbackEvent }) {
  const meta = SIGNAL_META[ev.signal] ?? SIGNAL_META.skip;
  const Icon = meta.icon;
  const deltas = topDeltas(ev.weightDeltaJson);
  const name = ev.contactName || "Unknown contact";
  const sub = [ev.contactTitle, ev.contactCompany].filter(Boolean).join(" · ");
  return (
    <motion.li
      variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }}
      className="p-4 flex items-start gap-4 hover:bg-muted/40 transition-colors"
    >
      <div className={`shrink-0 w-9 h-9 rounded-full ${meta.ring} ${meta.tone} flex items-center justify-center mt-0.5`}>
        <Icon className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className={`text-[11px] font-mono uppercase tracking-widest ${meta.tone}`}>{meta.label}</span>
          <span className="font-medium truncate">{name}</span>
          {ev.scoutName && <span className="text-[11px] text-muted-foreground">→ {ev.scoutName}</span>}
        </div>
        {sub && <div className="text-[13px] text-muted-foreground truncate">{sub}</div>}
        {ev.reason && <div className="text-[12px] text-muted-foreground/80 italic mt-0.5">“{ev.reason}”</div>}
        {deltas.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-2">
            {deltas.map(([tag, w]) => {
              const up = w >= 0;
              return (
                <span
                  key={tag}
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                    up
                      ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                      : "border-rose-400/30 bg-rose-400/10 text-rose-300"
                  }`}
                  title={`${tag} ${up ? "+" : ""}${w.toFixed(2)}`}
                >
                  {up ? "+" : ""}{w.toFixed(2)} {tag}
                </span>
              );
            })}
          </div>
        )}
      </div>
      <div className="shrink-0 text-[11px] font-mono text-muted-foreground/70 mt-0.5">{relTime(ev.createdAt)}</div>
    </motion.li>
  );
}
