import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, Sparkles, Globe, AlertCircle, RefreshCw, ExternalLink, Check, X, Circle } from "lucide-react";
import { synthesizeMoodBoard, type MoodBoardResponse } from "@/lib/api";

// MoodBoardDialog — fast AI candidate synthesis card.
//
// Two paths in one card:
//   • Initial open / "Refresh" button → Gemini over Apollo enrichmentRaw (~2s).
//   • "Refresh from web" button       → Gemini + Google Search grounding (~10s),
//     surfaces cited sources[] for operator audit.
//
// React Query holds the result for the session keyed by (contactId, scoutId).
// We deliberately separate the two flavours so a fresh open of the dialog
// doesn't burn a web call — the operator opts in to web with the explicit
// button. Errors are shown inline rather than toasted away: a 502 from the
// upstream LLM is a real failure, not noise.

interface Props {
  open: boolean;
  onClose: () => void;
  contactId: number | null;
  contactName?: string | null;
  scoutId?: number | null;
}

export function MoodBoardDialog({ open, onClose, contactId, contactName, scoutId }: Props) {
  const qc = useQueryClient();
  const [showWeb, setShowWeb] = useState(false);  // toggle between apollo+web cached results

  // Reset toggle when re-opening for a different contact.
  useEffect(() => { if (open) setShowWeb(false); }, [open, contactId]);

  // Apollo (no-web) — auto-fired on open. Stays cached for the session.
  const apolloKey = ["moodBoard", contactId, scoutId ?? null, "apollo"] as const;
  const apolloQ = useQuery<MoodBoardResponse>({
    queryKey: apolloKey,
    enabled: !!(open && contactId),
    queryFn: () => synthesizeMoodBoard(contactId!, { web: false, scoutId: scoutId ?? null }),
    staleTime: 1000 * 60 * 30,
    gcTime:    1000 * 60 * 60,
    retry: false,
  });

  // Web — manual refresh only. Cached separately so toggling back to Apollo
  // is instant. Slower (~10s), counted to the operator's GEMINI_API_KEY quota.
  const webKey = ["moodBoard", contactId, scoutId ?? null, "web"] as const;
  const webQ = useQuery<MoodBoardResponse>({
    queryKey: webKey,
    enabled: false,                // never auto-fire
    queryFn: () => synthesizeMoodBoard(contactId!, { web: true, scoutId: scoutId ?? null }),
    staleTime: 1000 * 60 * 30,
    gcTime:    1000 * 60 * 60,
    retry: false,
  });

  const refreshApollo = useMutation({
    mutationFn: () => synthesizeMoodBoard(contactId!, { web: false, scoutId: scoutId ?? null }),
    onSuccess: (data) => { qc.setQueryData(apolloKey, data); },
  });
  const refreshWeb = useMutation({
    mutationFn: () => synthesizeMoodBoard(contactId!, { web: true, scoutId: scoutId ?? null }),
    // Switch to the web pane the moment the call starts — so the spinner and
    // any subsequent error are rendered in the active view (the error block
    // is keyed off `showWeb`/`active`). Without this, a failed web refresh
    // would be silent for an operator still looking at the Apollo pane.
    onMutate:   ()    => { setShowWeb(true); },
    onSuccess:  (data) => { qc.setQueryData(webKey, data); },
  });

  const active = showWeb ? webQ.data : apolloQ.data;
  const isLoading =
    (showWeb ? (webQ.isFetching || refreshWeb.isPending) : (apolloQ.isFetching || refreshApollo.isPending));
  const error: unknown = showWeb
    ? (webQ.error ?? refreshWeb.error)
    : (apolloQ.error ?? refreshApollo.error);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            Mood board — {contactName || "Candidate"}
          </DialogTitle>
          <DialogDescription>
            Fast AI synthesis of who this person is and how to open a conversation.
            {scoutId ? " Fit flags scored against the active scout's qualifications." : ""}
          </DialogDescription>
        </DialogHeader>

        {/* Source toggle */}
        <div className="flex items-center gap-2 text-xs">
          <Button
            type="button" size="sm" variant={!showWeb ? "default" : "outline"}
            onClick={() => setShowWeb(false)}
          >
            <Sparkles className="w-3 h-3 mr-1" /> Apollo synthesis
          </Button>
          <Button
            type="button" size="sm" variant={showWeb ? "default" : "outline"}
            onClick={() => {
              if (webQ.data) setShowWeb(true);
              else refreshWeb.mutate();
            }}
            disabled={refreshWeb.isPending}
          >
            {refreshWeb.isPending
              ? <><Loader2 className="w-3 h-3 mr-1 animate-spin" /> Searching web…</>
              : <><Globe className="w-3 h-3 mr-1" /> {webQ.data ? "Web-grounded" : "Refresh from web"}</>}
          </Button>
          <div className="flex-1" />
          {active && (
            <Button
              type="button" size="sm" variant="ghost"
              onClick={() => (showWeb ? refreshWeb.mutate() : refreshApollo.mutate())}
              disabled={isLoading}
              title="Regenerate this card"
            >
              <RefreshCw className={`w-3 h-3 ${isLoading ? "animate-spin" : ""}`} />
            </Button>
          )}
        </div>

        {/* Body */}
        {isLoading && !active && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground py-8 justify-center">
            <Loader2 className="w-4 h-4 animate-spin" />
            {showWeb ? "Searching the web for fresh signal (≈10s)…" : "Synthesising from Apollo data (≈2s)…"}
          </div>
        )}

        {!!error && !isLoading && (
          <div className="flex items-start gap-2 text-sm text-destructive border border-destructive/30 rounded p-3 bg-destructive/5">
            <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <div className="space-y-1">
              <div className="font-medium">Synthesis failed</div>
              <div className="text-xs opacity-80">{(error instanceof Error ? error.message : String(error))}</div>
              {showWeb && error instanceof Error && error.message.includes("gemini_web_unavailable") && (
                <div className="text-xs opacity-70">
                  GEMINI_API_KEY is required for the web-grounded variant.
                  The Apollo synthesis path uses Replit&apos;s AI proxy and works without one.
                </div>
              )}
            </div>
          </div>
        )}

        {active && (
          <div className="space-y-4">
            {/* Headline */}
            <div className="text-base font-semibold leading-snug">{active.card.headline || "—"}</div>
            {active.card.workingStyle && (
              <div className="text-sm text-muted-foreground italic leading-relaxed">{active.card.workingStyle}</div>
            )}

            {/* Signal headlines */}
            {active.card.signalHeadlines?.length > 0 && (
              <Section title="Signal">
                <ul className="space-y-1.5 text-sm">
                  {active.card.signalHeadlines.map((s, i) => (
                    <li key={i} className="flex gap-2"><span className="text-amber-500">▸</span><span>{s}</span></li>
                  ))}
                </ul>
              </Section>
            )}

            {/* Recent themes — chips */}
            {active.card.recentThemes?.length > 0 && (
              <Section title="Recent themes">
                <div className="flex flex-wrap gap-1.5">
                  {active.card.recentThemes.map((t, i) => (
                    <span key={i} className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground border">{t}</span>
                  ))}
                </div>
              </Section>
            )}

            {/* Fit flags — coloured rows */}
            {active.card.fitFlags?.length > 0 && (
              <Section title={scoutId ? "Fit vs scout" : "Profile flags"}>
                <ul className="space-y-1.5 text-sm">
                  {active.card.fitFlags.map((f, i) => (
                    <li key={i} className="flex gap-2 items-start">
                      <FlagIcon dir={f.direction} />
                      <div>
                        <span className="font-medium">{f.label}</span>
                        <span className="text-muted-foreground"> — {f.note}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {/* Conversation starters */}
            {active.card.conversationStarters?.length > 0 && (
              <Section title="Opener ideas (copy-paste)">
                <div className="space-y-2">
                  {active.card.conversationStarters.map((s, i) => (
                    <div key={i} className="text-sm border rounded p-2 bg-muted/30 flex items-start gap-2 group">
                      <span className="flex-1">{s}</span>
                      <Button
                        type="button" size="sm" variant="ghost"
                        className="opacity-0 group-hover:opacity-100 transition-opacity text-xs h-6 px-2"
                        onClick={() => navigator.clipboard.writeText(s).catch(() => {})}
                      >Copy</Button>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* Sources (web variant only) */}
            {active.source === "web" && active.card.sources && active.card.sources.length > 0 && (
              <Section title={`Sources (${active.card.sources.length})`}>
                <ul className="space-y-1 text-xs">
                  {active.card.sources.map((s, i) => (
                    <li key={i}>
                      <a href={s.url} target="_blank" rel="noreferrer"
                         className="text-primary hover:underline inline-flex items-center gap-1">
                        <ExternalLink className="w-3 h-3" />
                        <span className="truncate max-w-md inline-block align-bottom">{s.title || s.url}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {/* Footer meta */}
            <div className="text-[10px] text-muted-foreground font-mono pt-2 border-t flex justify-between">
              <span>{active.source === "web" ? "gemini-2.5-flash + googleSearch" : "gemini-2.5-flash (apollo only)"}</span>
              <span>{active.durationMs}ms · {new Date(active.generatedAt).toLocaleTimeString()}</span>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-mono">{title}</div>
      {children}
    </div>
  );
}

function FlagIcon({ dir }: { dir: "match" | "gap" | "neutral" }) {
  if (dir === "match")   return <Check  className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />;
  if (dir === "gap")     return <X      className="w-4 h-4 text-rose-500    flex-shrink-0 mt-0.5" />;
  return                        <Circle className="w-4 h-4 text-muted-foreground flex-shrink-0 mt-0.5" />;
}
