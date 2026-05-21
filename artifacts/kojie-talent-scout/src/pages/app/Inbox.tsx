import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearch, useLocation } from "wouter";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import {
  Inbox as InboxIcon, Loader2, Send, AlertCircle, MessageSquare, CheckCircle2, RefreshCw, MailX, Sparkles,
  Mail, Linkedin, MapPin, Building2, Target, Tag, FileText, ExternalLink,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { listMessages, approveAndSend, revealSequenceEmails, getMessageBrief, triageMessage, type ScoutMessage, type ProspectBrief, type IntentLabel } from "@/lib/api";
import { InterviewPackDialog } from "@/components/InterviewPackDialog";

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
    // ExPerT must-gate verdict — candidate missed a hard requirement and was
    // filtered before LLM drafting. Distinct visual treatment from "failed"
    // (which is a delivery failure) and from "cancelled" (operator action).
    rejected:  { label: "Gated",     cls: "bg-rose-500/15 text-rose-300 border-rose-500/30" },
  };
  const c = cfg[status] ?? cfg.cancelled;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-mono uppercase tracking-wider ${c.cls}`}>
      {c.label}
    </span>
  );
}

// Visual treatment per intent — colours match the StatusPill family so the
// two badges read as part of the same vocabulary without conflicting.
const INTENT_PILL: Record<IntentLabel, { label: string; cls: string }> = {
  interested:     { label: "Interested",      cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
  not_interested: { label: "Not interested",  cls: "bg-rose-500/15 text-rose-300 border-rose-500/30" },
  out_of_office:  { label: "OOO",             cls: "bg-muted text-muted-foreground border-border" },
  referral:       { label: "Referral",        cls: "bg-sky-500/15 text-sky-300 border-sky-500/30" },
  question:       { label: "Question",        cls: "bg-amber-500/15 text-amber-300 border-amber-500/30" },
  other:          { label: "Other",           cls: "bg-muted text-muted-foreground border-border" },
};

function IntentPill({ label, confidence, rationale }: { label: IntentLabel; confidence: number | null | undefined; rationale: string | null | undefined }) {
  const c = INTENT_PILL[label] ?? INTENT_PILL.other;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-mono uppercase tracking-wider ${c.cls}`}
      title={rationale ?? "no rationale"}
    >
      {c.label}{typeof confidence === "number" ? <span className="opacity-70">·{confidence}%</span> : null}
    </span>
  );
}

function MessageCard({
  msg, onApprove, isApproving, highlighted, onSelect, onTriage, isTriaging,
}: {
  msg: ScoutMessage;
  onApprove?: () => void;
  isApproving?: boolean;
  highlighted?: boolean;
  onSelect?: (id: number) => void;
  onTriage?: (id: number) => void;
  isTriaging?: boolean;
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
  // Desired-hit preview: render only when the scout has Desired quals
  // with non-empty detectors (maxWeight > 0). Below 33% = rose; 33-66% =
  // amber; 67%+ = emerald — matches the urgency colour grammar used
  // elsewhere in the app.
  const preview = msg.previewDesired ?? null;
  const showPreview = preview && preview.maxWeight > 0;
  const previewCls = !showPreview
    ? ""
    : preview!.pct >= 67
      ? "text-emerald-300 border-emerald-500/30 bg-emerald-500/10"
      : preview!.pct >= 33
        ? "text-amber-300 border-amber-500/30 bg-amber-500/10"
        : "text-rose-300 border-rose-500/30 bg-rose-500/10";
  const isInbound = msg.status === "inbound";
  const [replyOpen, setReplyOpen] = useState(false);
  // When clickable, expose button semantics + Enter/Space keyboard activation
  // so screen-reader and keyboard users can open the prospect drawer the
  // same way mouse users can.
  const clickProps = onSelect ? {
    role: "button" as const,
    tabIndex: 0,
    onClick: () => onSelect(msg.id),
    onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSelect(msg.id);
      }
    },
    "aria-label": `Open prospect detail for ${candidate}`,
  } : {};
  return (
    <div
      data-message-id={msg.id}
      {...clickProps}
      className={`rounded-xl border bg-card p-4 transition-colors ${onSelect ? "cursor-pointer hover:border-primary/50 hover:bg-card/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50" : ""} ${highlighted ? "border-primary ring-2 ring-primary/30" : "border-border"}`}
    >
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="font-medium truncate">{candidate}</div>
            <StatusPill status={msg.status} />
            {/* Intent pill — inbound only. If triage hasn't completed yet
                or it failed, show an "Untriaged" pill so the operator
                knows a manual retry is possible. */}
            {isInbound && msg.intentLabel && (
              <IntentPill label={msg.intentLabel} confidence={msg.intentConfidence} rationale={msg.intentRationale} />
            )}
            {isInbound && !msg.intentLabel && (
              <span
                className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground"
                title="Reply hasn't been triaged yet — click Triage to classify intent and draft a response."
              >
                Untriaged
              </span>
            )}
            {msg.status === "rejected" && (msg.missingMustsJson?.length ?? 0) > 0 && (
              <span
                className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider text-rose-300"
                title={`Missing: ${msg.missingMustsJson!.map((m) => m.outputNoun).join("; ")}`}
              >
                <AlertCircle className="w-2.5 h-2.5" /> {msg.missingMustsJson!.length} must gap{msg.missingMustsJson!.length === 1 ? "" : "s"}
              </span>
            )}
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
        <div className="text-right shrink-0 space-y-0.5">
          <div className="text-[11px] text-muted-foreground/70 font-mono">BEM {score}</div>
          {showPreview && (
            <div
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wider ${previewCls}`}
              title={`Desired-qualification preview: ${preview!.hits.length} of ${preview!.hits.length + preview!.misses.length} signals hit (weight ${preview!.hitWeight.toFixed(1)} / ${preview!.maxWeight.toFixed(1)}).`}
            >
              {preview!.pct}% desired
            </div>
          )}
          <div className="text-[11px] text-muted-foreground/70">
            {formatRelative(msg.sentAt ?? msg.createdAt)}
          </div>
        </div>
      </div>
      <div className="text-sm font-medium mb-1.5 line-clamp-1">{msg.subject}</div>
      <div className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed mb-3">
        {bodyPreview}
      </div>

      {/* Suggested-reply preview — inbound only, collapsed by default so the
          inbox stays scannable. Toggle reveals the LLM draft with a clear
          "you must review before sending" affordance. */}
      {isInbound && msg.suggestedReplyMd !== null && msg.suggestedReplyMd !== undefined && msg.suggestedReplyMd.length > 0 && (
        <div className="mt-2 mb-2 rounded-md border border-primary/20 bg-primary/[0.04]">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setReplyOpen(!replyOpen); }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-[11px] font-mono uppercase tracking-wider text-primary hover:bg-primary/10"
          >
            <span className="inline-flex items-center gap-1.5"><Sparkles className="w-3 h-3" /> Suggested reply</span>
            <span className="text-muted-foreground">{replyOpen ? "hide" : "show"}</span>
          </button>
          {replyOpen && (
            <div className="px-3 pb-3 pt-1 text-sm text-foreground/90 whitespace-pre-wrap leading-relaxed border-t border-primary/10">
              {msg.suggestedReplyMd}
              <div className="mt-2 text-[11px] text-muted-foreground italic">
                Review before sending. Copy into your reply, edit, then send through Gmail.
              </div>
            </div>
          )}
        </div>
      )}

      {/* Inbound row footer: manual triage / retriage button. The scheduler
          fires triage automatically on inbound but operators may want to
          re-run it after editing the scout brief, or kick it off when the
          automatic call failed. */}
      {isInbound && onTriage && (
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60">
          {msg.triagedAt && (
            <span className="text-[11px] text-muted-foreground font-mono mr-auto">
              triaged {formatRelative(msg.triagedAt)}
            </span>
          )}
          <Button
            size="sm" variant="outline"
            onClick={(e) => { e.stopPropagation(); onTriage(msg.id); }}
            disabled={isTriaging}
            className="gap-1.5"
          >
            {isTriaging
              ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
              : <Sparkles className="w-3.5 h-3.5" />}
            {msg.triagedAt ? "Re-triage" : "Triage"}
          </Button>
        </div>
      )}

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
            onClick={(e) => { e.stopPropagation(); onApprove?.(); }}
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

// Prospect detail drawer — opens when a recruiter clicks a MessageCard.
// Shows the full contact card, the scout brief, and the "why chosen" tag
// breakdown (matched tags + learned weights) so the operator can sanity-check
// the agent's reasoning BEFORE approving outreach. Approve & Send is still
// available in the footer so the drawer is a strict superset of the card UI.
function ProspectDetailDialog({
  messageId, open, onClose, onApprove, isApproving,
}: {
  messageId: number | null;
  open: boolean;
  onClose: () => void;
  onApprove: (id: number) => void;
  isApproving: boolean;
}) {
  const briefQ = useQuery({
    queryKey: ["message-brief", messageId],
    queryFn: () => getMessageBrief(messageId!),
    enabled: open && messageId !== null,
  });
  const data = briefQ.data;
  // Local state for the ExPerT structured interview launcher. We keep it
  // nested in the prospect detail dialog so the launch context (scout,
  // contact, message) is always coherent with whichever card the recruiter
  // just opened.
  const [interviewOpen, setInterviewOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {data?.contact?.fullName ?? "Prospect detail"}
          </DialogTitle>
          <DialogDescription>
            {data?.contact?.title ?? "—"}{data?.contact?.companyName ? ` · ${data.contact.companyName}` : ""}
          </DialogDescription>
        </DialogHeader>

        {briefQ.isLoading && (
          <div className="py-12 text-center text-sm text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin inline mr-2" />Loading prospect…
          </div>
        )}

        {briefQ.error && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive flex gap-3">
            <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" />
            <div>
              <div className="font-medium">Could not load prospect</div>
              <div className="text-xs mt-1 font-mono">{(briefQ.error as Error).message}</div>
            </div>
          </div>
        )}

        {data && (
          <div className="space-y-5">
            {/* Contact info card */}
            <section className="rounded-lg border border-border bg-card/40 p-4 space-y-2">
              <h4 className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" /> Contact
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                {data.contact?.email ? (
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    <a href={`mailto:${data.contact.email}`} className="truncate hover:underline">{data.contact.email}</a>
                    {data.contact.emailConfidence !== null && (
                      <span className="text-[10px] font-mono text-muted-foreground">({data.contact.emailConfidence}%)</span>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-destructive text-xs">
                    <MailX className="w-3.5 h-3.5" /> no email on file
                  </div>
                )}
                {data.contact?.linkedinUrl && (
                  <div className="flex items-center gap-2">
                    <Linkedin className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    <a href={data.contact.linkedinUrl} target="_blank" rel="noopener noreferrer" className="truncate hover:underline inline-flex items-center gap-1">
                      LinkedIn <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
                {data.contact?.location && (
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    <span className="truncate">{data.contact.location}</span>
                  </div>
                )}
                {data.contact?.source && (
                  <div className="text-[11px] text-muted-foreground font-mono">
                    source: {data.contact.source}
                  </div>
                )}
              </div>
              {data.contact?.headline && (
                <p className="text-xs text-muted-foreground italic pt-2 border-t border-border/40">
                  "{data.contact.headline}"
                </p>
              )}
            </section>

            {/* Why-chosen / scoring breakdown */}
            <section className="rounded-lg border border-border bg-card/40 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5" /> Why this prospect was chosen
                </h4>
                <div className="text-[11px] font-mono text-muted-foreground">
                  BEM score <span className="text-foreground">{data.scoring.liveScore.toFixed(2)}</span>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                {data.scoring.matchedCount} of {data.scoring.scoutTagCount} scout signals matched against {data.scoring.candidateTagCount} candidate signals.
                {data.scoring.storedScore !== null && data.scoring.storedScore !== data.scoring.liveScore && (
                  <span className="ml-1 italic">(scored {data.scoring.storedScore.toFixed(2)} at draft time — weights have since been retrained)</span>
                )}
              </p>
              {data.scoring.matchedTags.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">No tag overlap — this draft was likely created by the deterministic fallback template.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {data.scoring.matchedTags.slice(0, 30).map((m) => (
                    <span
                      key={m.tag}
                      className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-mono"
                      title={`learned weight: ${m.weight.toFixed(2)}`}
                    >
                      <Tag className="w-2.5 h-2.5" />
                      {m.tag}
                      <span className="text-muted-foreground/80">{m.weight.toFixed(1)}</span>
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* Scout brief excerpt */}
            {data.scout && (
              <section className="rounded-lg border border-border bg-card/40 p-4 space-y-2">
                <h4 className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" /> Scout brief — {data.scout.name}
                </h4>
                <div className="text-xs text-muted-foreground font-medium">{data.scout.roleTitle}</div>
                <p className="text-sm whitespace-pre-wrap leading-relaxed line-clamp-6">{data.scout.brief}</p>
              </section>
            )}

            {/* Draft body */}
            <section className="rounded-lg border border-border bg-card/40 p-4 space-y-2">
              <h4 className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5" /> Draft outreach
              </h4>
              <div className="text-sm font-medium">{data.message.subject}</div>
              <div className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
                {data.message.bodyMd}
              </div>
            </section>

            {/* Footer CTA — always offer the structured interview launcher
                (it's the ExPerT scoring path for ANY prospect, including
                replied/sent ones); show approve-and-send only for live
                drafts with a deliverable address. */}
            <div className="flex items-center justify-end gap-2 pt-1 flex-wrap">
              {data.message.status === "draft" && !data.contact?.email && (
                <span className="text-[11px] text-destructive font-mono mr-auto inline-flex items-center gap-1">
                  <MailX className="w-3 h-3" /> reveal email before sending
                </span>
              )}
              <Button
                variant="outline" size="sm" className="gap-1.5"
                onClick={() => setInterviewOpen(true)}
              >
                <Sparkles className="w-3.5 h-3.5" /> Start interview
              </Button>
              <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
              {data.message.status === "draft" && (
                <Button
                  size="sm"
                  onClick={() => onApprove(data.message.id)}
                  disabled={isApproving || !data.contact?.email}
                  className="gap-1.5"
                >
                  {isApproving
                    ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    : <Send className="w-3.5 h-3.5" />}
                  Approve & Send
                </Button>
              )}
            </div>
          </div>
        )}

        {data && (
          <InterviewPackDialog
            open={interviewOpen}
            onClose={() => setInterviewOpen(false)}
            sequenceId={data.message.sequenceId}
            contactId={data.message.contactId}
            messageId={data.message.id}
            contactName={data.contact?.fullName ?? null}
          />
        )}
      </DialogContent>
    </Dialog>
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
  const [triagingId, setTriagingId] = useState<number | null>(null);
  const [selectedMessageId, setSelectedMessageId] = useState<number | null>(null);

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

  const { pending, sent, replies, scoutName, emaillessByScout } = useMemo(() => {
    const all = messagesQ.data ?? [];
    const filtered = scoutIdFilter !== null
      ? all.filter((m) => m.sequenceId === scoutIdFilter)
      : all;
    // Group emailless draft contacts by scout so we can offer per-scout
    // bulk reveal even in the unfiltered view. Dedupe by contactId — one
    // contact can have multiple drafts but counts as one Apollo credit.
    const byScout = new Map<number, { name: string; contactIds: Set<number> }>();
    for (const m of all) {
      if (m.status !== "draft" || m.contactEmail) continue;
      let entry = byScout.get(m.sequenceId);
      if (!entry) {
        entry = { name: m.scoutName ?? `Scout #${m.sequenceId}`, contactIds: new Set() };
        byScout.set(m.sequenceId, entry);
      }
      entry.contactIds.add(m.contactId);
    }
    return {
      pending: filtered.filter((m) => m.status === "draft"),
      sent: filtered.filter((m) => m.status === "sent" || m.status === "replied" || m.status === "bounced" || m.status === "failed"),
      replies: filtered.filter((m) => m.status === "inbound"),
      scoutName: scoutIdFilter !== null
        ? (filtered[0]?.scoutName ?? `Scout #${scoutIdFilter}`)
        : null,
      emaillessByScout: byScout,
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

  // Manual triage / retriage for inbound replies. The mail scheduler fires
  // triage automatically on inbound but operators may want to re-run it
  // after editing the scout brief, or kick it off when the automatic call
  // failed (rate limit / network). Successful triage updates intentLabel +
  // suggestedReplyMd inline via the cached query.
  const triage = useMutation({
    mutationFn: (id: number) => triageMessage(id),
    onMutate: (id) => setTriagingId(id),
    onSettled: () => setTriagingId(null),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["inbox"] });
      toast({ title: "Triage complete", description: `Intent: ${r.intent} (${r.confidence}% confidence).` });
    },
    onError: (err: Error) => {
      toast({ title: "Triage failed", description: err.message, variant: "destructive" });
    },
  });

  // Per-scout bulk email reveal. Apollo charges per successful reveal so we
  // confirm before firing and surface revealed/missing counts on completion.
  const reveal = useMutation({
    mutationFn: (sequenceId: number) => revealSequenceEmails(sequenceId),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["inbox"] });
      if (r.fatalError) {
        // Apollo auth failure — surface loudly; per-row errorSamples won't
        // help the operator and would be misleading as "candidate-level."
        toast({
          title: "Apollo authentication failed",
          description: `Check the APOLLO_API_KEY secret. Upstream said: ${r.fatalError}`,
          variant: "destructive",
        });
        return;
      }
      const more = r.remaining > 0 ? ` ${r.remaining} still missing — click again to reveal more.` : "";
      // Summarize per-row reasons so the operator knows WHY Apollo returned
      // nothing — most common is `apollo_returned_no_email` (profile has no
      // public/personal email on file). Not an error, just a data gap.
      const reasonCounts = (r.errorSamples ?? []).reduce<Record<string, number>>((acc, e) => {
        const key = e.reason.split(":")[0]; // strip HTTP body for apollo_http_*
        acc[key] = (acc[key] ?? 0) + 1;
        return acc;
      }, {});
      const reasonStr = Object.entries(reasonCounts)
        .map(([k, n]) => `${k}×${n}`)
        .join(", ");
      const hasUpstreamFailure = Object.keys(reasonCounts).some(k => k.startsWith("apollo_http_"));
      toast({
        title: `Revealed ${r.revealed} of ${r.checked} emails`,
        description: r.revealed > 0
          ? `${r.stillMissing} candidates had no public email on Apollo.${more}`
          : `Apollo had no email for any of the ${r.checked} candidates in this batch${reasonStr ? ` (${reasonStr})` : ""}.${more} Try Hunter as a fallback or check the contact's LinkedIn URL.`,
        // Only destructive when Apollo itself failed (HTTP error). "no email
        // on file" is an information signal, not an app error.
        variant: hasUpstreamFailure ? "destructive" : "default",
      });
    },
    onError: (err: Error) => {
      toast({ title: "Reveal failed", description: err.message, variant: "destructive" });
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
            {/* Reveal banner: surfaces every scout that has emailless drafts so
                the operator can opt-in to spending Apollo credits per batch.
                One row per scout (even in unfiltered view) so each costs are
                attributable to a specific brief. */}
            {emaillessByScout.size > 0 && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  <MailX className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                  <div className="text-sm">
                    <div className="font-medium text-amber-200">Some drafts are missing emails</div>
                    <div className="text-xs text-muted-foreground mt-1 max-w-2xl">
                      Apollo's people-search returns names but withholds personal emails until you ask
                      for them via the enrich endpoint. Each successful reveal consumes one Apollo
                      credit. Reveals run in batches of up to 25.
                    </div>
                  </div>
                </div>
                <div className="space-y-1.5">
                  {Array.from(emaillessByScout.entries())
                    .filter(([sid]) => scoutIdFilter === null || sid === scoutIdFilter)
                    .map(([sid, entry]) => {
                      const isPending = reveal.isPending && reveal.variables === sid;
                      return (
                        <div key={sid} className="flex items-center justify-between gap-3 rounded-lg bg-card/60 border border-border/60 px-3 py-2">
                          <div className="min-w-0">
                            <div className="text-sm font-medium truncate">{entry.name}</div>
                            <div className="text-[11px] text-muted-foreground font-mono">
                              {entry.contactIds.size} candidate{entry.contactIds.size === 1 ? "" : "s"} without email
                            </div>
                          </div>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => reveal.mutate(sid)}
                            disabled={reveal.isPending}
                            className="gap-1.5 shrink-0"
                          >
                            {isPending
                              ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              : <Sparkles className="w-3.5 h-3.5" />}
                            Reveal {Math.min(entry.contactIds.size, 25)} email{entry.contactIds.size === 1 ? "" : "s"}
                          </Button>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}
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
                  onSelect={setSelectedMessageId}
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
              sent.map((m) => <MessageCard key={m.id} msg={m} highlighted={highlightMessageId === String(m.id)} onSelect={setSelectedMessageId} />)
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
              replies.map((m) => (
                <MessageCard
                  key={m.id}
                  msg={m}
                  highlighted={highlightMessageId === String(m.id)}
                  onSelect={setSelectedMessageId}
                  onTriage={(id) => triage.mutate(id)}
                  isTriaging={triagingId === m.id}
                />
              ))
            )}
          </TabsContent>
        </Tabs>
      )}

      <ProspectDetailDialog
        messageId={selectedMessageId}
        open={selectedMessageId !== null}
        onClose={() => setSelectedMessageId(null)}
        onApprove={(id) => {
          approve.mutate(id, {
            onSuccess: () => setSelectedMessageId(null),
          });
        }}
        isApproving={approve.isPending}
      />
    </AppLayout>
  );
}
