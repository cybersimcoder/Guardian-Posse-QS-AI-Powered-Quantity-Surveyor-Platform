import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearch, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import {
  Inbox as InboxIcon, Loader2, Send, AlertCircle, MessageSquare, CheckCircle2, RefreshCw, MailX, Sparkles,
  Mail, Linkedin, MapPin, Building2, Target, Tag, FileText, ExternalLink, ClipboardCheck
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Pencil, Save, X, Trash2 } from "lucide-react";
import { listAllMessages, listScouts, listOutreachReviews, approveAndSend, sendReply, revealSequenceEmails, getMessageBrief, triageMessage, updateContact, deleteContact, type ScoutMessage, type ProspectBrief, type IntentLabel, type ContactPatch } from "@/lib/api";
import { InterviewPackDialog } from "@/components/InterviewPackDialog";
import { verticalLabel, compareVerticalGroups, UNCATEGORIZED_VERTICAL } from "@/lib/verticals";

// Scout metadata keyed by scout id. ScoutMessage carries sequenceId +
// scoutName but NOT the vertical, so the Inbox joins against the scouts list
// to learn each message's discipline. Built once per render from the cached
// scouts query; falls back to the message's own scoutName when a scout row
// is missing (archived mid-session, etc.).
type ScoutMeta = Map<number, { vertical: string; name: string }>;

// GroupedMessages renders a message list as vertical sections, each holding
// per-scout sub-groups — the same category grammar the Scouts page uses, so a
// recruiter reads the inbox and the scout list with one mental model. The
// caller supplies `renderCard` because each tab wires different handlers
// (approve on Pending, triage on Replies).
function GroupedMessages({
  messages,
  scoutMeta,
  renderCard,
}: {
  messages: ScoutMessage[];
  scoutMeta: ScoutMeta;
  renderCard: (m: ScoutMessage) => React.ReactNode;
}) {
  const groups = useMemo(() => {
    // vertical -> Map<scoutId, { name, msgs }>
    const byVertical = new Map<string, Map<number, { name: string; msgs: ScoutMessage[] }>>();
    for (const m of messages) {
      const meta = scoutMeta.get(m.sequenceId);
      // Never guess a discipline — bucket unresolved scouts as Uncategorized
      // rather than defaulting to a real vertical (STRICT-HONESTY).
      const vertical = meta?.vertical ?? UNCATEGORIZED_VERTICAL;
      const name = meta?.name ?? m.scoutName ?? `Scout #${m.sequenceId}`;
      if (!byVertical.has(vertical)) byVertical.set(vertical, new Map());
      const scoutMap = byVertical.get(vertical)!;
      if (!scoutMap.has(m.sequenceId)) scoutMap.set(m.sequenceId, { name, msgs: [] });
      scoutMap.get(m.sequenceId)!.msgs.push(m);
    }
    return Array.from(byVertical.entries())
      .map(([vertical, scoutMap]) => {
        const scouts = Array.from(scoutMap.entries())
          .map(([sid, e]) => ({ sid, name: e.name, msgs: e.msgs }))
          .sort((a, b) => b.msgs.length - a.msgs.length || a.name.localeCompare(b.name));
        const total = scouts.reduce((n, s) => n + s.msgs.length, 0);
        return { vertical, scouts, total };
      })
      .sort((a, b) => compareVerticalGroups([a.vertical, a.total], [b.vertical, b.total]));
  }, [messages, scoutMeta]);

  return (
    <div className="space-y-6">
      {groups.map((g) => (
        <div key={g.vertical} className="space-y-3">
          {/* Vertical band — gold rule mirrors the Scouts page section header
              so the two surfaces share one category grammar. */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#f2a900]">
              {verticalLabel(g.vertical)}
            </span>
            <span className="text-[10px] font-mono text-muted-foreground/55">{g.total}</span>
            <div className="flex-1 h-px bg-gradient-to-r from-[#f2a900]/25 to-transparent" />
          </div>
          {g.scouts.map((s) => (
            <div key={s.sid} className="space-y-2.5 pl-1">
              {/* Per-scout sub-header — the brief these messages belong to. */}
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <FileText className="w-3.5 h-3.5 shrink-0 opacity-70" />
                <span className="text-sm font-medium text-foreground/90 truncate">{s.name}</span>
                <span className="text-[10px] font-mono text-muted-foreground/55">{s.msgs.length}</span>
              </div>
              <div className="space-y-3">
                {s.msgs.map((m) => renderCard(m))}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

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
  msg, onApprove, isApproving, highlighted, onSelect, onTriage, isTriaging, onReply, isReplying,
  requiresReview, hasCurrentApproval,
}: {
  msg: ScoutMessage;
  onApprove?: () => void;
  isApproving?: boolean;
  highlighted?: boolean;
  onSelect?: (id: number) => void;
  onTriage?: (id: number) => void;
  isTriaging?: boolean;
  onReply?: (id: number, edits: { subject?: string; bodyMd?: string }) => void;
  isReplying?: boolean;
  requiresReview?: boolean;
  hasCurrentApproval?: boolean;
}) {
  const [, setLocation] = useLocation();
  const candidate = msg.contactFullName ?? "Unknown candidate";
  const company = msg.contactCompanyName ?? "—";
  const title = msg.contactTitle ?? "—";
  // Unified 0-100 fit (same scale as resume candidates). Color grammar matches
  // the rest of the app: <33 rose, 33-66 amber, 67+ emerald.
  const scoreNum = typeof msg.candidateScore === "number" ? Math.round(msg.candidateScore) : null;
  const scoreCls = scoreNum === null
    ? "text-muted-foreground/70"
    : scoreNum >= 67
      ? "text-emerald-300"
      : scoreNum >= 33
        ? "text-amber-300"
        : "text-rose-300";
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
  // Reply composer draft — seeded from the LLM suggestion. The effect re-seeds
  // only when suggestedReplyMd actually changes (e.g. a re-triage), so it never
  // clobbers the recruiter's edits on the 30s inbox refetch (identical string =
  // effect doesn't re-run).
  const [replyDraft, setReplyDraft] = useState(msg.suggestedReplyMd ?? "");
  useEffect(() => { setReplyDraft(msg.suggestedReplyMd ?? ""); }, [msg.suggestedReplyMd]);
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
          <div className={`text-[11px] font-mono ${scoreCls}`}>FIT {scoreNum === null ? "—" : `${scoreNum}%`}</div>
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

      {/* Reply composer — inbound only, collapsed by default so the inbox stays
          scannable. Seeded from the LLM `suggestedReplyMd` (when triage has
          run) but fully editable; "Send reply" dispatches in-app through Gmail,
          threaded into the same conversation. Once a reply has been sent
          (approvedAt stamped) we show a "Replied" confirmation instead. */}
      {isInbound && onReply && (() => {
        if (msg.approvedAt) {
          return (
            <div className="mt-2 mb-2 flex items-center gap-2 rounded-md border border-emerald-500/25 bg-emerald-500/[0.06] px-3 py-2 text-[11px] font-mono uppercase tracking-wider text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5" /> Replied · {formatRelative(msg.approvedAt)}
            </div>
          );
        }
        // Same channel-compliance gate as Approve & Send: only a 'valid',
        // non-suppressed email is sendable. Disabling here just avoids a
        // guaranteed server-side 409.
        const status = msg.contactEmailStatus ?? "unknown";
        const canSend = !!msg.contactEmail && status === "valid" && !msg.contactSuppressed;
        const tooltip = !msg.contactEmail
          ? "No email on file"
          : msg.contactSuppressed
            ? "Recipient unsubscribed or bounced — cannot send"
            : status !== "valid"
              ? `Email status: ${status} — re-validate before sending`
              : "";
        return (
          <div className="mt-2 mb-2 rounded-md border border-primary/20 bg-primary/[0.04]">
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setReplyOpen(!replyOpen); }}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 text-[11px] font-mono uppercase tracking-wider text-primary hover:bg-primary/10"
            >
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-3 h-3" /> {msg.suggestedReplyMd ? "AI-drafted reply" : "Write a reply"}
              </span>
              <span className="text-muted-foreground">{replyOpen ? "hide" : "open"}</span>
            </button>
            {replyOpen && (
              <div className="px-3 pb-3 pt-2 border-t border-primary/10 space-y-2" onClick={(e) => e.stopPropagation()}>
                <Textarea
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  rows={6}
                  placeholder="Write your reply…"
                  className="text-sm leading-relaxed"
                />
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] text-muted-foreground italic max-w-sm">
                    Sends from Casey Williams’s configured mailbox, threaded into this conversation. Replies return to Casey’s inbox. A CAN-SPAM footer is added automatically.
                  </span>
                  <Button
                    size="sm"
                    onClick={(e) => { e.stopPropagation(); onReply(msg.id, { bodyMd: replyDraft }); }}
                    disabled={isReplying || !canSend || !replyDraft.trim()}
                    className="gap-1.5"
                    title={tooltip || undefined}
                  >
                    {isReplying
                      ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      : <Send className="w-3.5 h-3.5" />}
                    Send reply
                  </Button>
                </div>
                {!canSend && tooltip && (
                  <div className="text-[11px] text-amber-300/90 font-mono">{tooltip}</div>
                )}
              </div>
            )}
          </div>
        );
      })()}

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

      {(onApprove || requiresReview) && (() => {
        // ── Channel-status panel (Phase 1 compliance) ─────────────────
        // Compact badges show, at a glance, whether the contact is
        // sendable. The Send button is hard-disabled when the email is
        // invalid or the contact is on the suppression list, with a
        // tooltip explaining why — recruiters never click a button that
        // would 409 server-side.
        const status = msg.contactEmailStatus ?? "unknown";
        // Strict: only 'valid' is sendable. 'unknown' is treated as
        // unsendable so the recruiter never ships to a legacy row that
        // pre-dates the validator. The server enforces the same rule —
        // disabling here just avoids a guaranteed 409.
        const emailOk = !!msg.contactEmail && status === "valid";
        const suppressed = !!msg.contactSuppressed;
        const canSend = emailOk && !suppressed;
        const tooltip = !msg.contactEmail
          ? "No email on file"
          : suppressed
            ? "Recipient unsubscribed or bounced — cannot send"
            : status !== "valid"
              ? `Email status: ${status} — re-validate before sending`
              : "";
        const emailBadgeClass =
          status === "valid" ? "bg-emerald-500/15 text-emerald-300"
          : status === "unknown" ? "bg-slate-500/15 text-slate-300"
          : "bg-rose-500/15 text-rose-300";
        return (
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60 flex-wrap">
            <div className="flex items-center gap-1.5 mr-auto flex-wrap">
              {msg.contactEmail ? (
                <span className="text-[11px] text-muted-foreground font-mono">{msg.contactEmail}</span>
              ) : (
                <span className="text-[11px] text-destructive font-mono inline-flex items-center gap-1">
                  <MailX className="w-3 h-3" /> no email
                </span>
              )}
              <span className={`text-[10px] px-1.5 py-0.5 rounded ${emailBadgeClass}`} title={`Email status: ${status}`}>
                email: {status}
              </span>
              {msg.contactPhoneE164 ? (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-500/15 text-slate-300">
                  phone: {msg.contactSmsConsentAt ? "sms-opted-in" : "no-sms-consent"}
                </span>
              ) : (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-500/10 text-muted-foreground">phone: —</span>
              )}
              {suppressed && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300" title="On suppression list">
                  suppressed
                </span>
              )}
            </div>
            {msg.status === "draft" && requiresReview && !hasCurrentApproval && (
              <Button
                size="sm"
                variant="outline"
                onClick={(e) => { e.stopPropagation(); setLocation(`/app/reviews?draft=${msg.id}`); }}
                className="gap-1.5"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                Request Human Review
              </Button>
            )}
            {onApprove && (
            <Button
              size="sm"
              onClick={(e) => { e.stopPropagation(); onApprove?.(); }}
              disabled={isApproving || !canSend || (requiresReview && !hasCurrentApproval)}
              className="gap-1.5"
              title={requiresReview && !hasCurrentApproval ? "Human approval of this exact draft is required before sending" : tooltip || undefined}
            >
              {isApproving
                ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                : <Send className="w-3.5 h-3.5" />}
              {requiresReview ? "Send Reviewed Draft" : "Approve & Send"}
            </Button>
            )}
          </div>
        );
      })()}
    </div>
  );
}

// Prospect detail drawer — opens when a recruiter clicks a MessageCard.
// Shows the full contact card, the scout brief, and the "why chosen" tag
// breakdown (matched tags + learned weights) so the operator can sanity-check
// the agent's reasoning BEFORE approving outreach. Approve & Send is still
// available in the footer so the drawer is a strict superset of the card UI.
function ProspectDetailDialog({
  messageId, open, onClose, onApprove, isApproving, requiresReview, hasCurrentApproval, onRequestReview,
}: {
  messageId: number | null;
  open: boolean;
  onClose: () => void;
  onApprove: (id: number, edits?: { subject?: string; bodyMd?: string }) => void;
  isApproving: boolean;
  requiresReview: boolean;
  hasCurrentApproval: boolean;
  onRequestReview: () => void;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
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

  // ── Editable contact card ────────────────────────────────────────────────
  // Toggled per-drawer-open. We initialise from server data inside an effect
  // so re-opening on a different prospect resets the form. Save calls the
  // /recruiting/contacts/:id PATCH route (owner-scoped) and refetches both
  // the brief (drawer) and the inbox list (so the MessageCard title /
  // company / email pill update without a manual refresh).
  const [editContact, setEditContact] = useState(false);
  const [contactForm, setContactForm] = useState<ContactPatch>({});
  useEffect(() => {
    if (!data?.contact) return;
    setContactForm({
      fullName: data.contact.fullName,
      title: data.contact.title,
      email: data.contact.email,
      linkedinUrl: data.contact.linkedinUrl,
      companyName: data.contact.companyName,
      location: data.contact.location,
      headline: data.contact.headline,
      selfReportedDemographicsJson: data.contact.selfReportedDemographicsJson ?? null,
    });
    setEditContact(false);
  }, [data?.contact?.id]);
  const saveContact = useMutation({
    mutationFn: () => updateContact(data!.contact!.id, contactForm),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["message-brief", messageId] });
      qc.invalidateQueries({ queryKey: ["inbox"] });
      qc.invalidateQueries({ queryKey: ["scout-prospects"] });
      toast({ title: "Contact updated" });
      setEditContact(false);
    },
    onError: (err: Error) => {
      toast({ title: "Could not update contact", description: err.message, variant: "destructive" });
    },
  });

  // Hard delete — used for ingestion litter (no-email or stale rows that
  // clutter the queue). Server rejects (409) if the contact has any
  // real outbound/inbound messages or call history; the toast surfaces
  // the server's message verbatim so the operator understands why.
  // On success we close the drawer (the row no longer exists) and
  // invalidate the inbox so the message cards drop out of view.
  const removeContact = useMutation({
    mutationFn: () => deleteContact(data!.contact!.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["inbox"] });
      qc.invalidateQueries({ queryKey: ["scout-prospects"] });
      qc.invalidateQueries({ queryKey: ["message-brief", messageId] });
      toast({ title: "Contact deleted" });
      onClose();
    },
    onError: (err: Error) => {
      toast({ title: "Could not delete contact", description: err.message, variant: "destructive" });
    },
  });

  // ── Editable draft email ─────────────────────────────────────────────────
  // Only drafts are editable — sent/replied/bounced messages render
  // read-only since they're historical record. Edits flow through
  // approveAndSend (already accepts {subject, bodyMd}); the server persists
  // them and dispatches via Gmail in a single transaction.
  const [editEmail, setEditEmail] = useState(false);
  const [subject, setSubject] = useState("");
  const [bodyMd, setBodyMd] = useState("");
  useEffect(() => {
    if (!data?.message) return;
    setSubject(data.message.subject);
    setBodyMd(data.message.bodyMd);
    setEditEmail(false);
  }, [data?.message?.id]);
  const isDraft = data?.message.status === "draft";
  const emailDirty = data
    ? subject !== data.message.subject || bodyMd !== data.message.bodyMd
    : false;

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
            {/* Contact info card — read mode + inline edit mode. Edit mode
                exposes every field a recruiter realistically corrects:
                name/title/company for stale data, email for typo fixes
                (Apollo and LinkedIn both occasionally return wrong
                addresses), location/LinkedIn for source-of-truth swaps,
                headline as freeform context. */}
            <section className="rounded-lg border border-border bg-card/40 p-4 space-y-2">
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5" /> Contact
                </h4>
                {data.contact && !editContact && (
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="ghost" className="h-6 px-2 gap-1 text-[11px]" onClick={() => setEditContact(true)}>
                      <Pencil className="w-3 h-3" /> Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 gap-1 text-[11px] text-destructive hover:text-destructive hover:bg-destructive/10"
                      disabled={removeContact.isPending}
                      onClick={() => {
                        // Plain confirm() is enough — we're not deleting
                        // something with live correspondence (the server
                        // 409s those), and the toast surfaces server
                        // rejections so a misclick is recoverable.
                        const name = data.contact?.fullName ?? "this contact";
                        if (window.confirm(`Delete ${name}? Drafts on this contact will also be removed. Sent/received history blocks deletion.`)) {
                          removeContact.mutate();
                        }
                      }}
                      title="Delete contact (refuses if there's sent/received mail or call history)"
                    >
                      {removeContact.isPending
                        ? <Loader2 className="w-3 h-3 animate-spin" />
                        : <Trash2 className="w-3 h-3" />} Delete
                    </Button>
                  </div>
                )}
              </div>

              {data.contact && editContact ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Full name</Label>
                      <Input
                        value={contactForm.fullName ?? ""}
                        onChange={(e) => setContactForm((f) => ({ ...f, fullName: e.target.value }))}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Title</Label>
                      <Input
                        value={contactForm.title ?? ""}
                        onChange={(e) => setContactForm((f) => ({ ...f, title: e.target.value || null }))}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Company</Label>
                      <Input
                        value={contactForm.companyName ?? ""}
                        onChange={(e) => setContactForm((f) => ({ ...f, companyName: e.target.value || null }))}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Email</Label>
                      <Input
                        type="email"
                        value={contactForm.email ?? ""}
                        onChange={(e) => setContactForm((f) => ({ ...f, email: e.target.value || null }))}
                        placeholder="name@company.com"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">LinkedIn URL</Label>
                      <Input
                        value={contactForm.linkedinUrl ?? ""}
                        onChange={(e) => setContactForm((f) => ({ ...f, linkedinUrl: e.target.value || null }))}
                        placeholder="https://linkedin.com/in/…"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Location</Label>
                      <Input
                        value={contactForm.location ?? ""}
                        onChange={(e) => setContactForm((f) => ({ ...f, location: e.target.value || null }))}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Headline</Label>
                    <Textarea
                      rows={2}
                      value={contactForm.headline ?? ""}
                      onChange={(e) => setContactForm((f) => ({ ...f, headline: e.target.value || null }))}
                    />
                  </div>
                  {/* ── Sovereign144 / LL144 Self-ID ─────────────────────────────────
                      Optional, candidate-self-reported demographics. We store
                      free-form strings so the deploying employer owns the
                      category vocabulary; defaults below follow EEO-1 short
                      codes for convenience. Marked clearly as voluntary —
                      LL144 §5-301 reporting and 4/5ths-rule adverse-impact
                      analysis both depend on this data, but recording it is
                      always the candidate's choice. */}
                  <div className="rounded-md border border-border/60 bg-background/40 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                        Self-ID (voluntary)
                      </div>
                      <label className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground cursor-pointer">
                        <input
                          type="checkbox"
                          className="rounded border-border"
                          checked={!!contactForm.selfReportedDemographicsJson?.prefer_not_to_say}
                          onChange={(e) => setContactForm((f) => ({
                            ...f,
                            selfReportedDemographicsJson: {
                              ...(f.selfReportedDemographicsJson || {}),
                              prefer_not_to_say: e.target.checked,
                              ...(e.target.checked ? { sex: null, race: null, ethnicity: null } : {}),
                            },
                          }))}
                        />
                        Prefer not to say
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="space-y-1">
                        <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Sex</Label>
                        <Input
                          disabled={!!contactForm.selfReportedDemographicsJson?.prefer_not_to_say}
                          placeholder="M / F / X"
                          value={contactForm.selfReportedDemographicsJson?.sex ?? ""}
                          onChange={(e) => setContactForm((f) => ({
                            ...f,
                            selfReportedDemographicsJson: {
                              ...(f.selfReportedDemographicsJson || {}),
                              sex: e.target.value || null,
                            },
                          }))}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Race</Label>
                        <Input
                          disabled={!!contactForm.selfReportedDemographicsJson?.prefer_not_to_say}
                          placeholder="EEO-1 code"
                          value={contactForm.selfReportedDemographicsJson?.race ?? ""}
                          onChange={(e) => setContactForm((f) => ({
                            ...f,
                            selfReportedDemographicsJson: {
                              ...(f.selfReportedDemographicsJson || {}),
                              race: e.target.value || null,
                            },
                          }))}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Ethnicity</Label>
                        <Input
                          disabled={!!contactForm.selfReportedDemographicsJson?.prefer_not_to_say}
                          placeholder="Hisp. / Non-Hisp."
                          value={contactForm.selfReportedDemographicsJson?.ethnicity ?? ""}
                          onChange={(e) => setContactForm((f) => ({
                            ...f,
                            selfReportedDemographicsJson: {
                              ...(f.selfReportedDemographicsJson || {}),
                              ethnicity: e.target.value || null,
                            },
                          }))}
                        />
                      </div>
                    </div>
                    <p className="text-[10px] text-muted-foreground italic leading-snug">
                      Used only for LL144 §5-301 reports and 4/5ths-rule adverse-impact analysis. Never sent to the candidate; never used in scoring.
                    </p>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <Button
                      size="sm" variant="ghost" className="gap-1.5"
                      onClick={() => {
                        // Discard local edits — reset the form to the
                        // currently-persisted server values before leaving
                        // edit mode so re-opening edit shows ground truth,
                        // not stale unsaved input.
                        if (data.contact) {
                          setContactForm({
                            fullName: data.contact.fullName,
                            title: data.contact.title,
                            email: data.contact.email,
                            linkedinUrl: data.contact.linkedinUrl,
                            companyName: data.contact.companyName,
                            location: data.contact.location,
                            headline: data.contact.headline,
                            selfReportedDemographicsJson: data.contact.selfReportedDemographicsJson ?? null,
                          });
                        }
                        setEditContact(false);
                      }}
                      disabled={saveContact.isPending}
                    >
                      <X className="w-3.5 h-3.5" /> Cancel
                    </Button>
                    <Button
                      size="sm" className="gap-1.5"
                      onClick={() => saveContact.mutate()}
                      disabled={saveContact.isPending}
                    >
                      {saveContact.isPending
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <Save className="w-3.5 h-3.5" />}
                      Save contact
                    </Button>
                  </div>
                </div>
              ) : (
                <>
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
                </>
              )}
            </section>

            {/* Why-chosen / scoring breakdown */}
            <section className="rounded-lg border border-border bg-card/40 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5" /> Why this prospect was chosen
                </h4>
                <div className="text-[11px] font-mono text-muted-foreground">
                  Fit <span className="text-foreground">{data.scoring.liveScore}%</span>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                {data.scoring.matchedCount} of {data.scoring.scoutTagCount} scout signals matched against {data.scoring.candidateTagCount} candidate signals.
                {data.scoring.storedScore !== null && data.scoring.storedScore !== data.scoring.liveScore && (
                  <span className="ml-1 italic">(scored {data.scoring.storedScore}% at draft time — weights have since been retrained)</span>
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

            {/* Draft email — editable for drafts, read-only for everything
                else (sent / replied / bounced are historical record). Edits
                are NOT auto-saved on toggle; they piggyback on Approve & Send
                so the recruiter sees exactly one network call and there's
                no half-edited state to recover from later. */}
            <section className="rounded-lg border border-border bg-card/40 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5" /> {isDraft ? "Draft outreach" : "Email"}
                </h4>
                {isDraft && !editEmail && (
                  <Button size="sm" variant="ghost" className="h-6 px-2 gap-1 text-[11px]" onClick={() => setEditEmail(true)}>
                    <Pencil className="w-3 h-3" /> Edit
                  </Button>
                )}
                {isDraft && editEmail && (
                  <Button
                    size="sm" variant="ghost" className="h-6 px-2 gap-1 text-[11px]"
                    onClick={() => {
                      setSubject(data.message.subject);
                      setBodyMd(data.message.bodyMd);
                      setEditEmail(false);
                    }}
                  >
                    <X className="w-3 h-3" /> Revert
                  </Button>
                )}
              </div>
              {isDraft && editEmail ? (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Subject</Label>
                    <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Body</Label>
                    <Textarea
                      rows={12}
                      value={bodyMd}
                      onChange={(e) => setBodyMd(e.target.value)}
                      className="font-mono text-xs leading-relaxed"
                    />
                  </div>
                  {emailDirty && (
                    <p className="text-[11px] text-amber-300 font-mono">
                      Unsaved edits — Approve &amp; Send will persist and dispatch in one step.
                    </p>
                  )}
                </div>
              ) : (
                <>
                  <div className="text-sm font-medium">{data.message.subject}</div>
                  <div className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
                    {data.message.bodyMd}
                  </div>
                </>
              )}
            </section>

            {(data.message.status === "draft" || data.message.status === "inbound") && (
              <p className="text-[11px] text-muted-foreground font-mono">
                Candidate email sender and reply inbox: casey.williams@brownfederalservices.com.
                Sending requires this mailbox to be configured and available.
              </p>
            )}
            {requiresReview && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-200">
                {hasCurrentApproval
                  ? "A human approved this exact draft. Any edits must be discarded before sending; changed content requires a new review."
                  : "Human review of this exact AI-found draft is required before it can be sent. Requesting or approving review does not send email."}
              </div>
            )}
            {/* Footer CTA — always offer the structured interview launcher
                (it's the ExPerT scoring path for ANY prospect, including
                replied/sent ones); show approve-and-send only for live
                drafts with a deliverable address. */}
            <div className="flex items-center justify-end gap-2 pt-1 flex-wrap">
              {data.message.status === "draft" && (() => {
                const c = data.contact as any;
                if (!c?.email) {
                  return (
                    <span className="text-[11px] text-destructive font-mono mr-auto inline-flex items-center gap-1">
                      <MailX className="w-3 h-3" /> reveal email before sending
                    </span>
                  );
                }
                if (c?.suppressed) {
                  return (
                    <span className="text-[11px] text-destructive font-mono mr-auto inline-flex items-center gap-1">
                      <MailX className="w-3 h-3" /> recipient unsubscribed
                    </span>
                  );
                }
                if (c?.emailStatus && c.emailStatus !== "valid") {
                  return (
                    <span className="text-[11px] text-destructive font-mono mr-auto inline-flex items-center gap-1">
                      <MailX className="w-3 h-3" /> email status: {c.emailStatus} — re-validate before sending
                    </span>
                  );
                }
                return null;
              })()}
              <Button
                variant="outline" size="sm" className="gap-1.5"
                onClick={() => setInterviewOpen(true)}
              >
                <Sparkles className="w-3.5 h-3.5" /> Start interview
              </Button>
              <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
              {data.message.status === "draft" && (
                requiresReview && !hasCurrentApproval ? (
                  <Button size="sm" variant="outline" onClick={onRequestReview} className="gap-1.5">
                    <ClipboardCheck className="w-3.5 h-3.5" /> Request Human Review
                  </Button>
                ) : (
                <Button
                  size="sm"
                  onClick={() => onApprove(
                    data.message.id,
                    emailDirty ? { subject, bodyMd } : undefined,
                  )}
                  disabled={
                    isApproving
                    || !data.contact?.email
                    || (data.contact as any)?.suppressed === true
                    || ((data.contact as any)?.emailStatus && (data.contact as any).emailStatus !== "valid")
                    || (requiresReview && (!hasCurrentApproval || emailDirty))
                  }
                  className="gap-1.5"
                >
                  {isApproving
                    ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    : <Send className="w-3.5 h-3.5" />}
                  {requiresReview ? "Send Reviewed Draft" : "Approve & Send"}
                </Button>
                )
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

export function InboxView() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [approvingId, setApprovingId] = useState<number | null>(null);
  const [triagingId, setTriagingId] = useState<number | null>(null);
  const [replyingId, setReplyingId] = useState<number | null>(null);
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
  const openedHighlight = useRef<string | null>(null);
  const [activeTab, setActiveTab] = useState("pending");
  useEffect(() => {
    setActiveTab(params.get("tab") === "found" || scoutIdFilter !== null ? "found" : "pending");
  }, [scoutIdFilter, search]);

  // Walk all pages in both global and scout views; neither older nor gated
  // candidates disappear behind a recent-messages window.
  const messagesQ = useQuery({
    queryKey: ["inbox", scoutIdFilter ?? "all"],
    queryFn: () => listAllMessages(scoutIdFilter ?? undefined),
    refetchInterval: 30_000,
  });
  const reviewsQ = useQuery({
    queryKey: ["outreach-reviews"],
    queryFn: listOutreachReviews,
    refetchInterval: 10_000,
  });
  const hasCurrentApproval = (messageId: number) =>
    reviewsQ.data?.reviews.some((review) =>
      review.message_id === messageId && review.status === "approved" && review.is_current,
    ) ?? false;
  const found = useMemo(() => {
    const rows = messagesQ.data ?? [];
    const byContact = new Map<number, ScoutMessage>();
    for (const message of rows) {
      if (!message.contactId) continue;
      // The endpoint sorts newest first. Keep one current row per person.
      if (!byContact.has(message.contactId)) byContact.set(message.contactId, message);
    }
    return [...byContact.values()];
  }, [messagesQ.data]);

  // Scouts list — joined client-side to learn each message's vertical (the
  // message row carries scoutName but not the discipline). Shares the
  // ["scouts"] cache key with the Scouts page so it's usually warm already.
  const scoutsQ = useQuery({
    queryKey: ["scouts"],
    queryFn: () => listScouts().then((r) => r.sequences),
  });
  const scoutMeta = useMemo<ScoutMeta>(() => {
    const m: ScoutMeta = new Map();
    for (const s of scoutsQ.data ?? []) {
      m.set(s.id, { vertical: (s.vertical ?? "nuclear").toLowerCase(), name: s.name });
    }
    return m;
  }, [scoutsQ.data]);

  // Scroll the highlighted message into view once it's rendered.
  useEffect(() => {
    if (!highlightMessageId) return;
    const el = document.querySelector(`[data-message-id="${highlightMessageId}"]`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlightMessageId, messagesQ.data]);
  useEffect(() => {
    if (!highlightMessageId || !/^\d+$/.test(highlightMessageId)) return;
    const highlightKey = `${scoutIdFilter ?? "all"}:${highlightMessageId}`;
    if (openedHighlight.current === highlightKey) return;
    if (messagesQ.data?.some((m) => m.id === Number(highlightMessageId))) {
      openedHighlight.current = highlightKey;
      setSelectedMessageId(Number(highlightMessageId));
    }
  }, [highlightMessageId, scoutIdFilter, messagesQ.data]);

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
      if (m.contactId != null) entry.contactIds.add(m.contactId);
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

  // approve accepts an optional `edits` payload so the prospect drawer can
  // send subject/body changes the recruiter made inline — the
  // approveAndSend backend already accepts and persists these edits before
  // dispatch via Gmail.
  const approve = useMutation({
    mutationFn: ({ id, edits }: { id: number; edits?: { subject?: string; bodyMd?: string } }) =>
      approveAndSend(id, edits),
    onMutate: ({ id }) => setApprovingId(id),
    onSettled: () => setApprovingId(null),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["inbox"] });
      qc.invalidateQueries({ queryKey: ["message-brief"] });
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

  // Send a reply to an inbound conversation, threaded into the same Gmail
  // thread. Closes the loop in-app so the recruiter no longer copy-pastes the
  // suggested reply into Gmail by hand. Invalidates ["inbox"] so the card flips
  // to its "Replied" state and the new outbound row appears under Sent.
  const sendReplyMut = useMutation({
    mutationFn: ({ id, edits }: { id: number; edits: { subject?: string; bodyMd?: string } }) =>
      sendReply(id, edits),
    onMutate: ({ id }) => setReplyingId(id),
    onSettled: () => setReplyingId(null),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["inbox"] });
      qc.invalidateQueries({ queryKey: ["message-brief"] });
      toast({ title: "Reply sent", description: "Threaded into the Gmail conversation. Pipeline stays at replied." });
    },
    onError: (err: Error) => {
      toast({ title: "Could not send reply", description: err.message, variant: "destructive" });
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
    <>
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-display font-bold">Email workflow: found, send, sent, replies</h2>
          <p className="text-muted-foreground mt-1 max-w-2xl">
            Drafts the agent wrote, outbound emails, and candidate replies. Sending an unreviewed draft requires Casey’s configured Gmail mailbox and advances the pipeline to <code className="text-xs font-mono">contacted</code>; tracked replies advance it to <code className="text-xs font-mono">replied</code>. A draft with review history cannot use this send action; approving a review never sends it.
          </p>
          {scoutIdFilter !== null && (
            <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-3 py-1 text-xs">
              <span className="text-muted-foreground">Filtered to scout:</span>
              <span className="font-mono">{scoutName}</span>
              <button
                type="button"
                onClick={() => navigate("/app/reviews?section=email")}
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
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList>
            <TabsTrigger value="found" className="gap-1.5">
              Found
              <span className="ml-1 text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-muted">{found.length}</span>
            </TabsTrigger>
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

          <TabsContent value="found" className="space-y-3">
            <>
                <p className="text-xs text-muted-foreground">
                  {found.length} distinct {found.length === 1 ? "candidate" : "candidates"}.
                  Open a person for their record, or move them in the pipeline. Gated candidates remain visible but cannot bypass outreach checks.
                </p>
                {found.length === 0 ? (
                  <EmptyState icon={InboxIcon} title="No candidates found yet" body="Run a scout to discover candidates. Gated results will appear here too." />
                ) : found.map((m) => (
                  <div key={m.contactId} className="rounded-xl border border-border bg-card p-4 flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <button type="button" className="font-medium text-left hover:text-primary focus-visible:outline-2 focus-visible:outline-primary" onClick={() => setSelectedMessageId(m.id)}>
                          {m.contactFullName ?? "Unnamed candidate"}
                        </button>
                        <StatusPill status={m.status} />
                        <span className="text-xs text-muted-foreground">{m.candidateScore == null ? "Not scored" : `${Math.round(m.candidateScore)}% fit`}</span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        {m.contactTitle ?? "Title unknown"}{m.contactCompanyName ? ` · ${m.contactCompanyName}` : ""}
                        {scoutIdFilter === null ? ` · ${m.scoutName ?? `Scout #${m.sequenceId}`}` : ""}
                      </p>
                      {m.status === "rejected" && (
                        <p className="text-xs text-rose-300 mt-2">
                          Needs review: {m.missingMustsJson?.length ? "Missing required qualifications" : m.failureReason?.replace(/_/g, " ") ?? "Not eligible for outreach"}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => setSelectedMessageId(m.id)}>Open candidate</Button>
                      {m.status === "inbound" && (
                        <Button size="sm" variant="outline" onClick={() => setActiveTab("replies")}>Open replies</Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => navigate(`/app/pipeline?contactId=${m.contactId}`)}>Pipeline</Button>
                    </div>
                  </div>
                ))}
            </>
          </TabsContent>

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
              <GroupedMessages
                messages={pending}
                scoutMeta={scoutMeta}
                renderCard={(m) => (
                  <MessageCard
                    key={m.id}
                    msg={m}
                    requiresReview={m.runId !== null || m.followupOfId !== null}
                    hasCurrentApproval={hasCurrentApproval(m.id)}
                    onApprove={m.runId !== null || m.followupOfId !== null
                      ? hasCurrentApproval(m.id) ? () => approve.mutate({ id: m.id }) : undefined
                      : () => approve.mutate({ id: m.id })}
                    isApproving={approvingId === m.id}
                    highlighted={highlightMessageId === String(m.id)}
                    onSelect={setSelectedMessageId}
                  />
                )}
              />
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
              <GroupedMessages
                messages={sent}
                scoutMeta={scoutMeta}
                renderCard={(m) => (
                  <MessageCard key={m.id} msg={m} highlighted={highlightMessageId === String(m.id)} onSelect={setSelectedMessageId} />
                )}
              />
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
              <GroupedMessages
                messages={replies}
                scoutMeta={scoutMeta}
                renderCard={(m) => (
                  <MessageCard
                    key={m.id}
                    msg={m}
                    highlighted={highlightMessageId === String(m.id)}
                    onSelect={setSelectedMessageId}
                    onTriage={(id) => triage.mutate(id)}
                    isTriaging={triagingId === m.id}
                    onReply={(id, edits) => sendReplyMut.mutate({ id, edits })}
                    isReplying={replyingId === m.id}
                  />
                )}
              />
            )}
          </TabsContent>
        </Tabs>
      )}

      <ProspectDetailDialog
        messageId={selectedMessageId}
        open={selectedMessageId !== null}
        onClose={() => setSelectedMessageId(null)}
        requiresReview={(() => {
          const message = messagesQ.data?.find((row) => row.id === selectedMessageId);
          return !!message && (message.runId !== null || message.followupOfId !== null);
        })()}
        hasCurrentApproval={selectedMessageId !== null && hasCurrentApproval(selectedMessageId)}
        onRequestReview={() => {
          if (selectedMessageId !== null) navigate(`/app/reviews?draft=${selectedMessageId}`);
        }}
        onApprove={(id, edits) => {
          approve.mutate({ id, edits }, {
            onSuccess: () => setSelectedMessageId(null),
          });
        }}
        isApproving={approve.isPending}
      />
    </>
  );
}
export default InboxView;
