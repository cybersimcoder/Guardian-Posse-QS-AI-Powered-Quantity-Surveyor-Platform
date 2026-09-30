import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSearch, useLocation } from "wouter";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { useSession } from "@/lib/auth";
import {
  Loader2, ClipboardCheck, AlertCircle, FileText,
} from "lucide-react";
import {
  listOutreachReviews, listOutreachReviewQueue, requestOutreachReview, decideOutreachReview,
  OutreachReview, OutreachDraft
} from "@/lib/api";

function formatRelative(iso: string | null): string {
  if (!iso) return "—";
  const t = new Date(iso).getTime();
  const diffSec = (Date.now() - t) / 1000;
  if (diffSec < 60) return "just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}

function StatusBadge({ status }: { status: string }) {
  if (status === 'pending') return <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-mono uppercase">Pending</span>;
  if (status === 'approved') return <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono uppercase">Approved · not sent</span>;
  if (status === 'rejected') return <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-mono uppercase">Rejected</span>;
  return <span className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground border border-border text-[10px] font-mono uppercase">{status}</span>;
}

function ReviewCard({ review, asAdmin, onDecide }: { review: OutreachReview; asAdmin?: boolean; onDecide?: () => void }) {
  return (
    <div className="p-4 rounded-xl border border-border bg-card transition-colors hover:border-primary/30">
      <div className="flex justify-between items-start mb-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <FileText className="w-4 h-4 text-muted-foreground" />
            <span className="font-medium text-sm text-foreground">{review.candidateName || "Unknown Candidate"}</span>
            {review.is_current ? <StatusBadge status={review.status} /> : (
              <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-mono uppercase">Stale draft</span>
            )}
          </div>
          <div className="text-xs text-muted-foreground font-mono">
            {asAdmin ? `Requested by ${review.requester_email}` : `Reviewer: ${review.reviewer_email}`}
          </div>
        </div>
        <div className="text-right text-xs text-muted-foreground space-y-1 font-mono">
          <div>REQ: {formatRelative(review.requested_at)}</div>
          {review.decided_at && <div>DEC: {formatRelative(review.decided_at)}</div>}
        </div>
      </div>
      <div className="text-sm font-medium mb-1.5 line-clamp-1">{review.subject}</div>
      <div className="text-sm text-muted-foreground line-clamp-2 leading-relaxed">{review.bodyMd}</div>
      {!review.is_current && (
        <div className="mt-3 text-xs text-rose-300">The draft changed after this review was requested or approved. This decision does not authorize sending the current draft.</div>
      )}
      {review.decision_note && (
        <div className="mt-4 p-3 rounded-lg bg-muted/40 border border-border/50 text-sm text-muted-foreground">
          <span className="font-medium text-foreground/80 block mb-1">Reviewer Note</span>
          {review.decision_note}
        </div>
      )}
      {asAdmin && review.status === 'pending' && review.is_current && (
        <div className="mt-4 flex justify-end pt-3 border-t border-border/50">
          <Button size="sm" onClick={onDecide} className="gap-2">
            <ClipboardCheck className="w-4 h-4" />
            Review Draft
          </Button>
        </div>
      )}
    </div>
  );
}

function DraftCard({ draft, onRequest, activeStatus }: { draft: OutreachDraft; onRequest: () => void; activeStatus?: "pending" | "approved" }) {
  return (
    <div className="p-4 rounded-xl border border-border bg-card flex justify-between items-center gap-4 transition-colors hover:border-primary/30">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <FileText className="w-4 h-4 text-muted-foreground" />
          <span className="font-medium text-sm text-foreground truncate">{draft.candidateName || "Unknown Candidate"}</span>
        </div>
        <div className="text-sm font-medium mb-1 truncate">{draft.subject}</div>
        <div className="text-sm text-muted-foreground line-clamp-1">{draft.bodyMd}</div>
      </div>
      {activeStatus
        ? <StatusBadge status={activeStatus} />
        : <Button size="sm" variant="outline" onClick={onRequest} className="shrink-0 gap-2">
            <ClipboardCheck className="w-3.5 h-3.5" />
            Request Review
          </Button>}
    </div>
  );
}

export default function OutreachReviews() {
  const session = useSession();
  const isAdmin = session?.isAdmin;
  const [tab, setTab] = useState<"mine" | "queue">("mine");
  const searchString = useSearch();
  const [, setLocation] = useLocation();
  const searchParams = new URLSearchParams(searchString);
  const draftIdParam = searchParams.get("draft");
  const draftId = draftIdParam ? parseInt(draftIdParam, 10) : null;

  const { data, isLoading, error } = useQuery({
    queryKey: ["outreach-reviews"],
    queryFn: listOutreachReviews
  });

  const { data: queueData, isLoading: isQueueLoading, error: queueError } = useQuery({
    queryKey: ["outreach-reviews-queue"],
    queryFn: listOutreachReviewQueue,
    enabled: !!isAdmin && tab === "queue"
  });

  const [selectedDraft, setSelectedDraft] = useState<OutreachDraft | null>(null);
  const [selectedReview, setSelectedReview] = useState<OutreachReview | null>(null);
  const [urlDraftHandled, setUrlDraftHandled] = useState(false);

  useEffect(() => {
    if (draftId && data?.drafts && !urlDraftHandled) {
      const d = data.drafts.find(x => x.messageId === draftId);
      if (d && !data.reviews.some((review) => review.message_id === d.messageId && review.is_current && (review.status === "pending" || review.status === "approved"))) {
        setSelectedDraft(d);
      }
      setUrlDraftHandled(true);
    }
  }, [draftId, data, urlDraftHandled]);

  const closeDraftDialog = () => {
    setSelectedDraft(null);
    if (draftId) setLocation("/app/reviews");
  };

  return (
    <AppLayout>
      <div className="max-w-4xl mx-auto space-y-6">
        <Tabs value={tab} onValueChange={(v: any) => setTab(v)}>
          <div className="flex items-center justify-between mb-8 pb-4 border-b border-border/50">
            <div>
              <h1 className="text-2xl font-serif font-semibold text-white flex items-center gap-3 mb-1">
                <ClipboardCheck className="w-7 h-7 text-[#00E5FF]" />
                Talent Scout Draft Reviews
              </h1>
              <p className="text-sm text-muted-foreground font-mono">
                AI-found outreach drafts are held for human review. Approval records a decision only; it does not send outreach.
              </p>
              <p className="text-xs text-amber-300 mt-2 max-w-xl">
                Approval leaves the draft unsent. Return to Inbox to send the exact approved version; edits require a new human review.
              </p>
            </div>
            <TabsList className="bg-muted/50 border border-border/50">
              <TabsTrigger value="mine">My Requests</TabsTrigger>
              {isAdmin && <TabsTrigger value="queue">Review Queue</TabsTrigger>}
            </TabsList>
          </div>

          <TabsContent value="mine" className="space-y-8 mt-0 focus:outline-none">
            {isLoading ? (
               <div className="py-12 text-center text-muted-foreground"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></div>
            ) : error ? (
               <div role="alert" className="p-4 rounded-lg border border-destructive text-destructive">Could not load your drafts or reviews: {(error as Error).message}</div>
            ) : (
               <>
                 <div className="space-y-4">
                    <h2 className="text-sm font-mono uppercase tracking-wider text-white/50">Review History</h2>
                    {(data?.reviews ?? []).length === 0 ? (
                     <div className="text-sm text-muted-foreground p-8 text-center border border-dashed border-border/50 rounded-xl bg-card/30">
                       No review requests yet.
                     </div>
                   ) : (
                     <div className="grid gap-3">
                        {(data?.reviews ?? []).map(review => (
                         <ReviewCard key={review.id} review={review} />
                       ))}
                     </div>
                   )}
                 </div>

                 <div className="space-y-4 pt-4">
                    <h2 className="text-sm font-mono uppercase tracking-wider text-white/50">Outreach Drafts · Human Review Required</h2>
                    <p className="text-xs text-muted-foreground -mt-2">
                      Talent Scout drafts remain drafts through review. Requesting or approving a review never sends them.
                    </p>
                    {(data?.drafts ?? []).length === 0 ? (
                     <div className="text-sm text-muted-foreground p-8 text-center border border-dashed border-border/50 rounded-xl bg-card/30">
                        No outreach drafts available to review.
                     </div>
                   ) : (
                     <div className="grid gap-3">
                        {(data?.drafts ?? []).map(draft => (
                          <DraftCard
                            key={draft.messageId}
                            draft={draft}
                            activeStatus={(data?.reviews ?? []).find((review) => review.message_id === draft.messageId && review.is_current && (review.status === "pending" || review.status === "approved"))?.status as "pending" | "approved" | undefined}
                            onRequest={() => setSelectedDraft(draft)}
                          />
                       ))}
                     </div>
                   )}
                 </div>
               </>
            )}
          </TabsContent>

          {isAdmin && (
            <TabsContent value="queue" className="space-y-8 mt-0 focus:outline-none">
               {isQueueLoading ? (
                 <div className="py-12 text-center text-muted-foreground"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></div>
               ) : queueError ? (
                  <div role="alert" className="p-4 rounded-lg border border-destructive text-destructive">Could not load your review queue: {(queueError as Error).message}</div>
              ) : (
                 <div className="space-y-4">
                   <h2 className="text-sm font-mono uppercase tracking-wider text-white/50">Pending Approvals</h2>
                   {queueData?.reviews.length === 0 ? (
                     <div className="text-sm text-muted-foreground p-8 text-center border border-dashed border-border/50 rounded-xl bg-card/30">
                       Your queue is clear.
                     </div>
                   ) : (
                     <div className="grid gap-3">
                       {queueData?.reviews.map(review => (
                         <ReviewCard key={review.id} review={review} asAdmin onDecide={() => setSelectedReview(review)} />
                       ))}
                     </div>
                   )}
                 </div>
              )}
            </TabsContent>
          )}
        </Tabs>

        <RequestReviewDialog draft={selectedDraft} open={!!selectedDraft} onClose={closeDraftDialog} />
        <DecideReviewDialog review={selectedReview} open={!!selectedReview} onClose={() => setSelectedReview(null)} />
      </div>
    </AppLayout>
  );
}

function RequestReviewDialog({ draft, open, onClose }: { draft: OutreachDraft | null; open: boolean; onClose: () => void; }) {
  const [reviewerEmail, setReviewerEmail] = useState("");
  const qc = useQueryClient();
  const { toast } = useToast();

  const reqMutation = useMutation({
    mutationFn: () => requestOutreachReview(draft!.messageId, reviewerEmail),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["outreach-reviews"] });
      toast({ title: "Review requested" });
      onClose();
    },
    onError: (err: Error) => {
      toast({ title: "Failed to request review", description: err.message, variant: "destructive" });
    }
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Request Human Review</DialogTitle>
          <DialogDescription>
            Ask a designated administrator to review this exact draft. A decision will not send it.
          </DialogDescription>
        </DialogHeader>
        {draft && (
          <div className="space-y-5 pt-2">
            <div className="rounded-lg bg-card border border-border p-4 text-sm font-mono text-muted-foreground shadow-sm">
              <div className="text-foreground font-semibold mb-2 line-clamp-1">Subj: {draft.subject}</div>
              <div className="line-clamp-4 whitespace-pre-wrap leading-relaxed">{draft.bodyMd}</div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Reviewer Email</label>
              <Input
                type="email"
                placeholder="admin@guardianposse.com"
                value={reviewerEmail}
                onChange={(e) => setReviewerEmail(e.target.value)}
                className="font-mono bg-background"
              />
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                Enter the administrator's sign-in email. It is not verified at submission; only that designated account, when signed in as an administrator, can decide.
              </p>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" onClick={onClose}>Cancel</Button>
              <Button
                disabled={!reviewerEmail.trim() || reqMutation.isPending}
                onClick={() => reqMutation.mutate()}
                className="gap-2"
              >
                {reqMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                Request Review
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function DecideReviewDialog({ review, open, onClose }: { review: OutreachReview | null; open: boolean; onClose: () => void; }) {
  const [note, setNote] = useState("");
  const qc = useQueryClient();
  const { toast } = useToast();

  const decideMutation = useMutation({
    mutationFn: (decision: "approve" | "reject") => decideOutreachReview(review!.id, decision, note),
    onSuccess: (_, decision) => {
      qc.invalidateQueries({ queryKey: ["outreach-reviews-queue"] });
      qc.invalidateQueries({ queryKey: ["outreach-reviews"] });
      toast({ title: `Review ${decision}d` });
      onClose();
    },
    onError: (err: Error) => {
      toast({ title: "Failed to submit decision", description: err.message, variant: "destructive" });
    }
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Review Draft</DialogTitle>
          <DialogDescription>
            Requested by {review?.requester_email} {review ? `(${formatRelative(review.requested_at)})` : ""}
          </DialogDescription>
        </DialogHeader>
        {review && (
          <div className="space-y-6 pt-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Candidate</div>
                <div className="text-sm font-medium">{review.candidateName || "Unknown"}</div>
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Subject</div>
                <div className="text-sm font-medium">{review.subject}</div>
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Message Body</div>
              <div className="rounded-lg bg-card border border-border p-4 text-sm whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">
                {review.bodyMd}
              </div>
            </div>
            <div className="space-y-2 pt-2 border-t border-border/50">
              <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Feedback Note (Optional)</label>
              <Textarea
                placeholder="Looks good, or please revise..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="resize-none h-20"
              />
            </div>
            <div className="flex justify-between items-end pt-2">
              <div className="text-xs text-muted-foreground max-w-sm leading-relaxed border-l-2 border-emerald-500/50 pl-2 py-0.5">
                 <span className="font-semibold text-emerald-400">Note:</span> Approval records your decision only. Sending reviewed drafts is not yet available; this action does not send email.
              </div>
              <div className="flex gap-2 shrink-0">
                <Button
                  variant="destructive"
                  disabled={decideMutation.isPending}
                  onClick={() => decideMutation.mutate("reject")}
                >
                  Reject
                </Button>
                <Button
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  disabled={decideMutation.isPending}
                  onClick={() => decideMutation.mutate("approve")}
                >
                  Approve
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
