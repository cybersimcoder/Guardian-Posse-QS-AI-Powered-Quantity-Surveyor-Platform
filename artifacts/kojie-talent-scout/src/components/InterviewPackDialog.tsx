import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle2, AlertCircle, Sparkles } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  createInterview, getInterview, saveInterviewResponses, finalizeInterview,
  type InterviewPack, type InterviewQuestion, type Qualification,
} from "@/lib/api";

// InterviewPackDialog — launched from the inbox detail dialog when a recruiter
// runs a structured interview. Flow:
//   1. POST /recruiter/interviews to create-or-resume a session
//   2. GET the pack (Desired quals + their questions + any prior responses)
//   3. Operator gives 1..5 ratings + notes per question
//   4. Save → bulk upsert responses → finalize → server returns deterministic
//      final score + recommendation bucket (top / possible / reject).
// All scoring math runs server-side in selectionScoring.ts so the displayed
// score matches what the audit log records.

interface Props {
  open: boolean;
  onClose: () => void;
  sequenceId: number | null;
  contactId: number | null;
  messageId: number | null;
  contactName?: string | null;
}

export function InterviewPackDialog({ open, onClose, sequenceId, contactId, messageId, contactName }: Props) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [ratings, setRatings] = useState<Record<number, number>>({});
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [finalScore, setFinalScore] = useState<{ normalized: number; recommendation: string } | null>(null);

  // Reset state whenever the dialog re-opens for a different prospect.
  useEffect(() => {
    if (open) {
      setSessionId(null);
      setRatings({});
      setNotes({});
      setFinalScore(null);
    }
  }, [open, contactId, sequenceId]);

  // Step 1: create/resume a session. Server is idempotent for in-progress
  // sessions, so re-opening the dialog reuses the same row.
  const createMut = useMutation({
    mutationFn: () => createInterview({ sequenceId: sequenceId!, contactId: contactId!, messageId }),
    onSuccess: (r) => setSessionId(r.session.id),
    onError: (e) => toast({ title: "Could not start interview", description: (e as Error).message, variant: "destructive" }),
  });
  useEffect(() => {
    if (open && sequenceId && contactId && !sessionId && !createMut.isPending) {
      createMut.mutate();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sequenceId, contactId]);

  // Step 2: load the pack (qualifications + questions + prior responses).
  const packQ = useQuery({
    queryKey: ["interview-pack", sessionId],
    queryFn: () => getInterview(sessionId!),
    enabled: open && sessionId !== null,
  });
  const pack: InterviewPack | undefined = packQ.data;

  // Hydrate ratings/notes from any pre-existing responses (resume flow).
  useEffect(() => {
    if (pack && pack.responses.length > 0) {
      const r: Record<number, number> = {};
      const n: Record<number, string> = {};
      for (const resp of pack.responses) {
        r[resp.questionId] = resp.rating;
        if (resp.notes) n[resp.questionId] = resp.notes;
      }
      setRatings((prev) => ({ ...r, ...prev }));
      setNotes((prev) => ({ ...n, ...prev }));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pack?.session.id]);

  // Group questions by qualification so the UI shows the "why we're asking
  // this" header (the output noun + weight) above each block.
  const grouped = useMemo(() => {
    if (!pack) return [] as { qual: Qualification; qs: InterviewQuestion[] }[];
    const byId = new Map<number, InterviewQuestion[]>();
    for (const q of pack.questions) {
      const arr = byId.get(q.qualificationId) ?? [];
      arr.push(q); byId.set(q.qualificationId, arr);
    }
    return pack.qualifications.map((qual) => ({ qual, qs: byId.get(qual.id) ?? [] }));
  }, [pack]);

  const totalQuestions = pack?.questions.length ?? 0;
  const answered = pack?.questions.filter((q) => ratings[q.id]).length ?? 0;

  const saveAndFinalizeMut = useMutation({
    mutationFn: async () => {
      if (!sessionId) throw new Error("No session");
      const responses = Object.entries(ratings).map(([qid, r]) => ({
        questionId: Number(qid), rating: r, notes: notes[Number(qid)] ?? undefined,
      }));
      if (responses.length > 0) await saveInterviewResponses(sessionId, responses);
      return finalizeInterview(sessionId, {});
    },
    onSuccess: (r) => {
      // r.score.normalized is already 0..100 (see selectionScoring.ts).
      // Display verbatim — multiplying again would produce 0..10000.
      setFinalScore({ normalized: r.score.normalized, recommendation: r.session.recommendation ?? "—" });
      qc.invalidateQueries({ queryKey: ["interview-pack", sessionId] });
      qc.invalidateQueries({ queryKey: ["contact-interviews", contactId] });
      toast({ title: "Interview scored", description: `Final ${Math.round(r.score.normalized)} / 100 → ${r.session.recommendation ?? "—"}` });
    },
    onError: (e) => toast({ title: "Finalize failed", description: (e as Error).message, variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            Structured interview {contactName ? `— ${contactName}` : ""}
          </DialogTitle>
          <DialogDescription>
            Rate each prompt 1..5 against the anchors. Final score = Σ(qualification weight × average rating) ÷ Σ(weight × 5), normalized to 0..1.
          </DialogDescription>
        </DialogHeader>

        {(createMut.isPending || packQ.isLoading) && (
          <div className="py-10 text-center text-sm text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin inline mr-2" />Preparing interview pack…
          </div>
        )}

        {packQ.error && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
            <AlertCircle className="w-4 h-4 inline mr-2" />{(packQ.error as Error).message}
          </div>
        )}

        {pack && pack.questions.length === 0 && (
          <div className="py-8 text-sm text-muted-foreground italic">
            This scout has no interview questions yet. Add questions on the scout's <strong>Interview Bank</strong> tab first.
          </div>
        )}

        {pack && grouped.map(({ qual, qs }) => qs.length > 0 && (
          <section key={qual.id} className="rounded-lg border border-border bg-card/40 p-3 mt-3 space-y-3">
            <div className="flex items-baseline justify-between">
              <h4 className="font-display font-semibold text-sm">{qual.outputNoun}</h4>
              <span className="text-[11px] font-mono text-muted-foreground">weight {qual.weight}</span>
            </div>
            {qs.map((q) => (
              <div key={q.id} className="space-y-1.5">
                <div className="text-sm">{q.prompt}</div>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((s) => {
                    const anchor = q.ratingAnchorsJson.find((a) => a.score === s)?.anchor;
                    return (
                      <Button
                        key={s} size="sm"
                        variant={ratings[q.id] === s ? "default" : "outline"}
                        onClick={() => setRatings({ ...ratings, [q.id]: s })}
                        title={anchor ?? `rating ${s}`}
                        className="w-10 h-8 p-0 font-mono"
                      >
                        {s}
                      </Button>
                    );
                  })}
                </div>
                <input
                  value={notes[q.id] ?? ""}
                  onChange={(e) => setNotes({ ...notes, [q.id]: e.target.value })}
                  placeholder="Notes / evidence (optional)"
                  className="w-full rounded-md border border-border bg-background px-2 py-1 text-xs"
                />
              </div>
            ))}
          </section>
        ))}

        {finalScore && (
          <div className="mt-4 rounded-lg border border-primary/40 bg-primary/5 p-4">
            <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Final deterministic score</div>
            <div className="text-3xl font-display font-bold mt-1">{Math.round(finalScore.normalized)}<span className="text-base text-muted-foreground">/100</span></div>
            <div className="mt-1 text-sm">
              Recommendation: <span className="font-semibold uppercase tracking-wider">{finalScore.recommendation}</span>
            </div>
          </div>
        )}

        <DialogFooter className="mt-4">
          <div className="text-xs text-muted-foreground mr-auto">
            {answered}/{totalQuestions} answered
          </div>
          <Button variant="outline" onClick={onClose}>Close</Button>
          {!finalScore && (
            <Button
              onClick={() => saveAndFinalizeMut.mutate()}
              disabled={!sessionId || answered === 0 || saveAndFinalizeMut.isPending}
              className="gap-1.5"
            >
              {saveAndFinalizeMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              Save & score
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
