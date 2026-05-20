import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearch, useLocation } from "wouter";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import {
  Inbox as InboxIcon, Loader2, Send, AlertCircle, MessageSquare, CheckCircle2, RefreshCw, MailX,
} from "lucide-react";
import { listMessages, approveAndSend, type ScoutMessage } from "@/lib/api";

// Inbox model:
//   • Pending — drafts the agent wrote that need recruiter approval.
//   • Sent     — outbound emails (status=sent | replied | bounced | failed).
//   • Replies  — inbound rows captured by recruiterMailScheduler.ts.
//
// We fetch every status family in one shot (the /recruiter/messages endpoint
// is paginated to 200 rows, which is comfortably above current volume). Auto-
// refresh on a 30s cadence so newly-arrived replies surface without a
// manual refresh — when a recruiter is actively triaging, this is the
// minimum signal-to-effort ratio.

function formatRelative(iso: string | null): string {
  if (!iso) return "—";
  const t = new Date(iso).getTime();
  const diffSec = (Date.now() - t) / 1000;
  if (diffSec < 60) return "just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}

function StatusPill({ status }: { status: ScoutMessage["status"] }) {
  const cfg: Record<ScoutMessage["status"], { label: string; cls: string }> = {
    draft:     { label: "Draft",     cls: "bg-amber-500/15 text-amber-300 border-amber-500/30" },
    approved:  { label: "Approved",  cls: "bg-sky-500/15 text-sky-300 border-sky-500/30" },
    sent:      { label: "Sent",      cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
    replied:   { label: "Replied",   cls: "bg-violet-500/15 text-violet-300 border-violet-500/30" },
    inbound:   { label: "Inbound",   cls: "bg-violet-500/15 text-violet-300 border-violet-500/30" },
    failed:    { label: "Failed",    cls: "bg-destructive/15 text-destructive border-destructive/30" },
    bounced:   { label: "Bounced",   cls: "bg-destructive/15 text-destructive border-destructive/30" },
    cancelled: { label: "Cancelled", cls: "bg-muted text-muted-foreground border-border" },
  };
  const c = cfg[status] ?? cfg.cancelled;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-mono uppercase tracking-wider ${c.cls}`}>
      {c.label}
    </span>
  );
}

function MessageCard({
  msg, onApprove, isApproving, highlighted,
}: {
  msg: ScoutMessage;
  onApprove?: () => void;
  isApproving?: boolean;
  highlighted?: boolean;
}) {
  const candidate = msg.contactFullName ?? "Unknown candidate";
  const company = msg.contactCompanyName ?? "—";
  const title = msg.contactTitle ?? "—";
  const score = typeof msg.candidateScore === "number"
    ? (msg.candidateScore / 100).toFixed(2)
    : "—";
  const bodyPreview = msg.bodyMd.length > 360
    ? msg.bodyMd.slice(0, 360) + "…"
    : msg.bodyMd;
  return (
    <div
      data-message-id={msg.id}
      className={`rounded-xl border bg-card p-4 transition-colors ${highlighted ? "border-primary ring-2 ring-primary/30" : "border-border"}`}
    >
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="font-medium truncate">{candidate}</div>
            <StatusPill status={msg.status} />
          </div>
          <div className="text-xs text-muted-foreground mt-0.5 truncate">
            {title} · {company}
          </div>
          {msg.scoutName && (
            <div className="text-[11px] text-muted-foreground/70 font-mono uppercase tracking-wider mt-1 truncate">
              {msg.scoutName}
            </div>
          )}
        </div>
        <div className="text-right shrink-0">
          <div className="text-[11px] text-muted-foreground/70 font-mono">BEM {score}</div>
          <div className="text-[11px] text-muted-foreground/70 mt-0.5">
            {formatRelative(msg.sentAt ?? msg.createdAt)}
          </div>
        </div>
      </div>
      <div className="text-sm font-medium mb-1.5 line-clamp-1">{msg.subject}</div>
      <div className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed mb-3">
        {bodyPreview}
      </div>
      {onApprove && (
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60">
          {msg.contactEmail ? (
            <span className="text-[11px] text-muted-foreground font-mono mr-auto">{msg.contactEmail}</span>
          ) : (
            <span className="text-[11px] text-destructive font-mono mr-auto inline-flex items-center gap-1">
              <MailX className="w-3 h-3" /> no email on file
            </span>
          )}
          <Button
            size="sm"
            onClick={onApprove}
            disabled={isApproving || !msg.contactEmail}
            className="gap-1.5"
          >
            {isApproving
              ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
              : <Send className="w-3.5 h-3.5" />}
            Approve & Send
          </Button>
        </div>
      )}
    </div>
  );
}

function EmptyState({ icon: Icon, title, body }: { icon: typeof InboxIcon; title: string; body: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center border border-border border-dashed rounded-xl bg-card/30">
      <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center mb-4">
        <Icon className="w-7 h-7 text-muted-foreground" />
      </div>
      <h3 className="text-lg font-display font-bold mb-1">{title}</h3>
      <p className="text-sm text-muted-foreground max-w-md mx-auto">{body}</p>
    </div>
  );
}

export default function Inbox() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [approvingId, setApprovingId] = useState<number | null>(null);

  // Deep-link support: /app/inbox?scoutId=N&messageId=M — Scouts page links
  // here with the scout filter pre-applied so recruiters land directly on
  // the drafts they were just looking at instead of the global queue.
  const search = useSearch();
  const [, navigate] = useLocation();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const scoutIdParam = params.get("scoutId");
  const scoutIdFilter = scoutIdParam !== null && /^\d+$/.test(scoutIdParam)
    ? Number(scoutIdParam) : null;
  const highlightMessageId = params.get("messageId");

  // Single query, all statuses. Auto-refresh every 30s so the Replies column
  // surfaces inbound mail without a manual refresh (poller runs every 5min).
  // When scoutId is supplied we still fetch all (200 cap is plenty) and
  // filter client-side — keeps the auto-refresh cache shared across views.
  const messagesQ = useQuery({
    queryKey: ["inbox", "all"],
    queryFn: () => listMessages().then((r) => r.messages),
    refetchInterval: 30_000,
  });

  // Scroll the highlighted message into view once it's rendered.
  useEffect(() => {
    if (!highlightMessageId) return;
    const el = document.querySelector(`[data-message-id="${highlightMessageId}"]`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlightMessageId, messagesQ.data]);

  const { pending, sent, replies, scoutName } = useMemo(() => {
    const all = messagesQ.data ?? [];
    const filtered = scoutIdFilter !== null
      ? all.filter((m) => m.sequenceId === scoutIdFilter)
      : all;
    return {
      pending: filtered.filter((m) => m.status === "draft"),
      sent: filtered.filter((m) => m.status === "sent" || m.status === "replied" || m.status === "bounced" || m.status === "failed"),
      replies: filtered.filter((m) => m.status === "inbound"),
      scoutName: scoutIdFilter !== null
        ? (filtered[0]?.scoutName ?? `Scout #${scoutIdFilter}`)
        : null,
    };
  }, [messagesQ.data, scoutIdFilter]);

  const approve = useMutation({
    mutationFn: (id: number) => approveAndSend(id),
    onMutate: (id) => setApprovingId(id),
    onSettled: () => setApprovingId(null),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["inbox"] });
      toast({ title: "Email sent", description: "Pipeline stage advanced to contacted." });
    },
    onError: (err: Error) => {
      toast({ title: "Could not send", description: err.message, variant: "destructive" });
    },
  });

  return (
    <AppLayout>
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold">Inbox</h1>
          <p className="text-muted-foreground mt-1 max-w-2xl">
            Drafts the agent wrote, outbound emails, and candidate replies. Approving a draft sends a real email via Gmail and advances the pipeline to <code className="text-xs font-mono">contacted</code>; replies advance it to <code className="text-xs font-mono">replied</code>.
          </p>
          {scoutIdFilter !== null && (
            <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-3 py-1 text-xs">
              <span className="text-muted-foreground">Filtered to scout:</span>
              <span className="font-mono">{scoutName}</span>
              <button
                type="button"
                onClick={() => navigate("/app/inbox")}
                className="text-muted-foreground hover:text-foreground"
                aria-label="Clear scout filter"
              >
                ×
              </button>
            </div>
          )}
        </div>
        <Button
          variant="outline" size="sm"
          onClick={() => messagesQ.refetch()}
          disabled={messagesQ.isFetching}
          className="gap-1.5"
        >
          {messagesQ.isFetching
            ? <Loader2 className="w-4 h-4 animate-spin" />
            : <RefreshCw className="w-4 h-4" />}
          Refresh
        </Button>
      </div>

      {messagesQ.isLoading ? (
        <div className="py-24 text-center text-sm text-muted-foreground">
          <Loader2 className="w-5 h-5 animate-spin inline mr-2" />Loading inbox…
        </div>
      ) : messagesQ.error ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-6 text-sm text-destructive flex gap-3">
          <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" />
          <div>
            <div className="font-medium">Could not load inbox</div>
            <div className="text-xs mt-1 font-mono">{(messagesQ.error as Error).message}</div>
          </div>
        </div>
      ) : (
        <Tabs defaultValue="pending" className="space-y-4">
          <TabsList>
            <TabsTrigger value="pending" className="gap-1.5">
              Pending Approval
              <span className="ml-1 text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-muted">{pending.length}</span>
            </TabsTrigger>
            <TabsTrigger value="sent" className="gap-1.5">
              Sent
              <span className="ml-1 text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-muted">{sent.length}</span>
            </TabsTrigger>
            <TabsTrigger value="replies" className="gap-1.5">
              Replies
              <span className="ml-1 text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-muted">{replies.length}</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="pending" className="space-y-3">
            {pending.length === 0 ? (
              <EmptyState
                icon={InboxIcon}
                title="No drafts awaiting approval"
                body="Run a scout from the Scouts page to generate outreach drafts. They'll appear here for review before any email leaves your inbox."
              />
            ) : (
              pending.map((m) => (
                <MessageCard
                  key={m.id}
                  msg={m}
                  onApprove={() => approve.mutate(m.id)}
                  isApproving={approvingId === m.id}
                  highlighted={highlightMessageId === String(m.id)}
                />
              ))
            )}
          </TabsContent>

          <TabsContent value="sent" className="space-y-3">
            {sent.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="Nothing sent yet"
                body="Approve a draft to send it. Outbound emails appear here with delivery status and reply state."
              />
            ) : (
              sent.map((m) => <MessageCard key={m.id} msg={m} highlighted={highlightMessageId === String(m.id)} />)
            )}
          </TabsContent>

          <TabsContent value="replies" className="space-y-3">
            {replies.length === 0 ? (
              <EmptyState
                icon={MessageSquare}
                title="No replies yet"
                body="When a candidate replies to an outbound email, the Gmail inbox poller picks it up within 5 minutes and surfaces it here — and advances the pipeline stage to 'replied'."
              />
            ) : (
              replies.map((m) => <MessageCard key={m.id} msg={m} highlighted={highlightMessageId === String(m.id)} />)
            )}
          </TabsContent>
        </Tabs>
      )}
    </AppLayout>
  );
}
