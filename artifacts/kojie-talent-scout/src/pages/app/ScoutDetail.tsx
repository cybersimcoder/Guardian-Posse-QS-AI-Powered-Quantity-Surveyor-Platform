import { useEffect, useMemo, useState } from "react";
import { flagAndRedact, type DcraFlag } from "@workspace/nucleus-pcm";
import { Link } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/layout/AppLayout";
import { ScoutPresentationActions } from "@/components/ScoutPresentationActions";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft, Loader2, Plus, Save, Trash2, ShieldCheck, Sparkles, ListChecks, ExternalLink,
  MessageSquare, Scale, AlertCircle, CheckCircle2, FileUp, FileText, Mail, Phone,
} from "lucide-react";
import {
  getScout,
  listAccomplishments, createAccomplishment, deleteAccomplishment,
  listQualifications, createQualification, updateQualification, deleteQualification,
  updatePerformanceDescription, EMPTY_PERF_DESC,
  getQualPairs, applyForcedChoice,
  listQuestions, createQuestion, deleteQuestion,
  autoProposePerfDesc,
  autoProposeQualifications, autoProposeQuestions,
  uploadScoutResume, listScoutResumes, regenerateScoutResume,
  matchScoutResumes, listScoutResumeJobMatches,
  type PerformanceDescription, type Qualification, type QualKind,
  type AutoPerfDescProposal, type AutoQuestionProposal,
  type AutoQualProposal,
  type ResumeRecord,
  type ScoutResumeMatch,
  type CandidateJobMatch,
} from "@/lib/api";
import { Users, RefreshCw } from "lucide-react";
import { Wand2 } from "lucide-react";

// ScoutDetail — the ExPerT selection workbench for a single scout.
// Three tabs:
//   1. Performance Description — work relationships + conditions textareas +
//      Accomplishments list (the "outputs" the role produces).
//   2. Qualifications + Weights — Must (hard-gate) and Desired criteria,
//      forced-choice matrix dialog to set weights pairwise.
//   3. Interview Bank — per-qualification question editor with 1..5 rating
//      anchors. Drives the InterviewPackDialog used from the inbox.
//
// All data lives in `recruiter_*` tables; mutations invalidate the matching
// react-query keys so the UI is always coherent without manual refreshes.

export default function ScoutDetail({ id }: { id: number }) {
  const scoutQ = useQuery({ queryKey: ["scout", id], queryFn: () => getScout(id), enabled: Number.isFinite(id) });
  const scout = scoutQ.data?.sequence ?? null;

  if (!Number.isFinite(id)) {
    return <AppLayout><div className="p-8 text-sm text-destructive">Invalid scout id.</div></AppLayout>;
  }
  return (
    <AppLayout>
      <div className="mb-4">
        <Link href="/app/scouts" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to scouts
        </Link>
      </div>

      {scoutQ.isLoading && (
        <div className="py-16 text-center text-sm text-muted-foreground">
          <Loader2 className="w-5 h-5 animate-spin inline mr-2" />Loading scout…
        </div>
      )}
      {scoutQ.error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
          {(scoutQ.error as Error).message}
        </div>
      )}

      {scout && (
        <>
          <div className="mb-6">
            <h1 className="text-2xl font-display font-bold">{scout.name}</h1>
            <p className="text-sm text-muted-foreground font-mono uppercase tracking-wider">{scout.roleTitle}</p>
          </div>

          <ScoutPresentationActions scoutId={id} />

          <ResumeIntelCard sequenceId={id} roleTitle={scout.roleTitle ?? scout.name} />

          <MatchSavedResumesCard sequenceId={id} />

          <Tabs defaultValue="perf-desc" className="w-full">
            <TabsList>
              <TabsTrigger value="perf-desc" className="gap-1.5"><Sparkles className="w-3.5 h-3.5" /> Performance Description</TabsTrigger>
              <TabsTrigger value="quals" className="gap-1.5"><ListChecks className="w-3.5 h-3.5" /> Qualifications + Weights</TabsTrigger>
              <TabsTrigger value="interview" className="gap-1.5"><MessageSquare className="w-3.5 h-3.5" /> Interview Bank</TabsTrigger>
            </TabsList>

            <TabsContent value="perf-desc" className="mt-4">
              <PerfDescTab sequenceId={id} initial={(scout as any).performanceDescriptionJson ?? null} />
            </TabsContent>
            <TabsContent value="quals" className="mt-4">
              <QualificationsTab sequenceId={id} />
            </TabsContent>
            <TabsContent value="interview" className="mt-4">
              <InterviewBankTab sequenceId={id} />
            </TabsContent>
          </Tabs>
        </>
      )}
    </AppLayout>
  );
}

// ── Tab 1: Performance Description ──────────────────────────────────────────
// Older sequences were saved before workRelationships/conditions existed,
// so the stored JSON may be missing whole sub-objects. Merge with EMPTY_PERF_DESC
// so every field the form binds to is guaranteed to exist.
function normalizePd(initial: PerformanceDescription | null): PerformanceDescription {
  if (!initial) return EMPTY_PERF_DESC;
  return {
    workRelationships: { ...EMPTY_PERF_DESC.workRelationships, ...(initial.workRelationships ?? {}) },
    conditions: { ...EMPTY_PERF_DESC.conditions, ...(initial.conditions ?? {}) },
  };
}

function PerfDescTab({ sequenceId, initial }: { sequenceId: number; initial: PerformanceDescription | null }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [pd, setPd] = useState<PerformanceDescription>(() => normalizePd(initial));

  const accQ = useQuery({
    queryKey: ["scout-accomplishments", sequenceId],
    queryFn: () => listAccomplishments(sequenceId),
  });
  const accs = accQ.data?.accomplishments ?? [];

  const saveMut = useMutation({
    mutationFn: () => updatePerformanceDescription(sequenceId, pd),
    onSuccess: () => {
      toast({ title: "Saved", description: "Performance description updated." });
      qc.invalidateQueries({ queryKey: ["scout", sequenceId] });
    },
    onError: (e) => toast({ title: "Save failed", description: (e as Error).message, variant: "destructive" }),
  });

  const [newName, setNewName] = useState("");
  const [newPct, setNewPct] = useState("");
  const addAccMut = useMutation({
    mutationFn: () => createAccomplishment(sequenceId, {
      name: newName.trim(),
      timePct: newPct ? Math.max(0, Math.min(100, Number(newPct))) : null,
    }),
    onSuccess: () => {
      setNewName(""); setNewPct("");
      qc.invalidateQueries({ queryKey: ["scout-accomplishments", sequenceId] });
    },
    onError: (e) => toast({ title: "Add failed", description: (e as Error).message, variant: "destructive" }),
  });
  const delAccMut = useMutation({
    mutationFn: (id: number) => deleteAccomplishment(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["scout-accomplishments", sequenceId] }),
  });

  const totalPct = accs.reduce((s, a) => s + (a.timePct ?? 0), 0);

  const [autoOpen, setAutoOpen] = useState(false);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {/* Auto-fill banner — single CTA at the top of the perf-desc tab.
          Opens a dialog that asks the LLM to PROPOSE a Gilbert-grounded
          shape (accomplishments + WR/conditions + Must/Desired qualifications)
          from the scout's existing brief; nothing is persisted until the
          operator ticks the items they want and clicks Apply. */}
      <section className="rounded-lg border border-primary/30 bg-primary/5 p-4 lg:col-span-2 flex items-start gap-3">
        <Wand2 className="w-5 h-5 text-primary shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <div className="font-display font-semibold text-sm">Auto-fill from job description</div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Draft accomplishments, work relationships, conditions and starter qualifications from the brief. You review every item before anything is saved.
          </p>
        </div>
        <Button size="sm" onClick={() => setAutoOpen(true)} className="gap-1.5 shrink-0">
          <Wand2 className="w-3.5 h-3.5" /> Auto-fill
        </Button>
      </section>

      <AutoFillDialog
        sequenceId={sequenceId}
        open={autoOpen}
        onClose={() => setAutoOpen(false)}
        currentPd={pd}
        onApplyPd={(next) => setPd(next)}
      />

      {/* Accomplishments */}
      <section className="rounded-lg border border-border bg-card p-4 space-y-3 lg:col-span-2">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-semibold flex items-center gap-2"><Sparkles className="w-4 h-4 text-primary" />Accomplishments</h3>
          <span className={`text-[11px] font-mono ${totalPct > 100 ? "text-destructive" : "text-muted-foreground"}`}>
            total: {totalPct}% time
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          The discrete outputs ("nouns") this role produces. Per ExPerT, each accomplishment is a tangible deliverable — not an activity. Percentages should sum to ~100%.
        </p>
        <div className="space-y-2">
          {accs.length === 0 && <div className="text-xs italic text-muted-foreground">No accomplishments captured yet.</div>}
          {accs.map((a) => (
            <div key={a.id} className="flex items-center gap-2 rounded-md border border-border bg-background/50 p-2">
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm truncate">{a.name}</div>
                <div className="text-[11px] font-mono text-muted-foreground">{a.timePct ?? "—"}% time</div>
              </div>
              <Button size="icon" variant="ghost" onClick={() => delAccMut.mutate(a.id)} disabled={delAccMut.isPending}>
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          ))}
        </div>
        <div className="flex gap-2 pt-2 border-t border-border">
          <input
            value={newName} onChange={(e) => setNewName(e.target.value)}
            placeholder="Accomplishment (e.g. 'Validated EVMS baseline')"
            className="flex-1 rounded-md border border-border bg-background px-3 py-1.5 text-sm"
          />
          <input
            value={newPct} onChange={(e) => setNewPct(e.target.value)}
            placeholder="% time" type="number" min={0} max={100}
            className="w-24 rounded-md border border-border bg-background px-3 py-1.5 text-sm"
          />
          <Button onClick={() => addAccMut.mutate()} disabled={!newName.trim() || addAccMut.isPending} size="sm" className="gap-1.5">
            <Plus className="w-3.5 h-3.5" /> Add
          </Button>
        </div>
      </section>

      {/* Work relationships */}
      <section className="rounded-lg border border-border bg-card p-4 space-y-3">
        <h3 className="font-display font-semibold">Work relationships</h3>
        {([
          ["supervisors", "Supervisors / reports to"],
          ["subordinates", "Subordinates / direct reports"],
          ["customers", "Customers / stakeholders"],
        ] as const).map(([k, label]) => (
          <div key={k}>
            <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">{label}</label>
            <textarea
              value={pd.workRelationships[k]}
              onChange={(e) => setPd({ ...pd, workRelationships: { ...pd.workRelationships, [k]: e.target.value } })}
              rows={2}
              className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            />
          </div>
        ))}
      </section>

      {/* Conditions */}
      <section className="rounded-lg border border-border bg-card p-4 space-y-3">
        <h3 className="font-display font-semibold">Performance conditions</h3>
        {([
          ["careerPath", "Career path"],
          ["workNature", "Nature of work"],
          ["schedule", "Schedule / travel"],
          ["tools", "Tools / systems"],
          ["environment", "Work environment"],
          ["security", "Security clearance"],
          ["salary", "Salary range"],
          ["benefits", "Benefits"],
        ] as const).map(([k, label]) => (
          <div key={k}>
            <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">{label}</label>
            <textarea
              value={pd.conditions[k]}
              onChange={(e) => setPd({ ...pd, conditions: { ...pd.conditions, [k]: e.target.value } })}
              rows={2}
              className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            />
          </div>
        ))}
      </section>

      <div className="lg:col-span-2 flex justify-end">
        <Button onClick={() => saveMut.mutate()} disabled={saveMut.isPending} className="gap-1.5">
          {saveMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save performance description
        </Button>
      </div>
    </div>
  );
}

// ── Auto-fill dialog ─────────────────────────────────────────────────────────
// Fetches an LLM proposal once on first open. Renders three sections with
// per-row checkboxes (default = checked) so the operator can deselect items
// they don't want. WR/conditions are applied as a single block via the
// parent `onApplyPd` callback — they replace whatever's in the form
// (the operator can hand-edit afterwards before clicking Save in the
// outer PerfDescTab). Accomplishments + qualifications are applied via
// the existing POST endpoints, batched in parallel with Promise.allSettled
// so a single bad row doesn't roll back the others — partial application
// is the honest UX here.
function AutoFillDialog({
  sequenceId, open, onClose, currentPd, onApplyPd,
}: {
  sequenceId: number;
  open: boolean;
  onClose: () => void;
  currentPd: PerformanceDescription;
  onApplyPd: (pd: PerformanceDescription) => void;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  // Only fetch when the dialog opens; refetch is manual so we don't burn
  // LLM credits when the operator re-opens the dialog to look at the same
  // proposal again.
  const proposalQ = useQuery({
    queryKey: ["auto-perf-desc", sequenceId],
    queryFn: () => autoProposePerfDesc(sequenceId).then((r) => r.proposal),
    enabled: open,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const proposal: AutoPerfDescProposal | null = proposalQ.data ?? null;

  // Per-row selection. Default everything checked when a new proposal
  // arrives — the operator deselects what they don't want.
  const [accSel, setAccSel] = useState<Set<number>>(new Set());
  const [qualSel, setQualSel] = useState<Set<number>>(new Set());
  const [applyPd, setApplyPd] = useState(true);
  // Initialise selection state when proposal first lands. useEffect (not
  // useMemo) because we're triggering side effects — under StrictMode
  // useMemo can re-run without applying state, leaving the dialog empty.
  const proposalKey = proposal ? `${proposal.accomplishments.length}:${proposal.qualifications.length}` : "";
  useEffect(() => {
    if (!proposal) return;
    setAccSel(new Set(proposal.accomplishments.map((_, i) => i)));
    setQualSel(new Set(proposal.qualifications.map((_, i) => i)));
    setApplyPd(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proposalKey]);

  const [applying, setApplying] = useState(false);

  async function handleApply() {
    if (!proposal) return;
    setApplying(true);
    try {
      // 1. WR + conditions → push into the parent form state (operator saves it).
      if (applyPd) {
        onApplyPd({
          workRelationships: proposal.workRelationships,
          conditions: proposal.conditions,
        });
      }
      // 2. Accomplishments + 3. Qualifications — POST in parallel. We
      // track per-index success so a Retry doesn't re-submit anything
      // we've already persisted (the existing create endpoints have no
      // dedupe key, so a naive retry would double-write the successes).
      const accIdx = [...accSel];
      const qualIdx = [...qualSel];
      const accPromises = accIdx.map((i) => {
        const a = proposal.accomplishments[i];
        return createAccomplishment(sequenceId, { name: a.name, timePct: a.timePct });
      });
      const qualPromises = qualIdx.map((i) => {
        const q = proposal.qualifications[i];
        return createQualification(sequenceId, {
          kind: q.kind, outputNoun: q.outputNoun,
          signalPattern: q.signalPattern, proficiency: q.proficiency,
        });
      });
      const [accResults, qualResults] = await Promise.all([
        Promise.allSettled(accPromises),
        Promise.allSettled(qualPromises),
      ]);
      const accOk = accResults.filter((r) => r.status === "fulfilled").length;
      const qualOk = qualResults.filter((r) => r.status === "fulfilled").length;
      const accFail = accResults.length - accOk;
      const qualFail = qualResults.length - qualOk;
      qc.invalidateQueries({ queryKey: ["scout-accomplishments", sequenceId] });
      qc.invalidateQueries({ queryKey: ["scout-qualifications", sequenceId] });

      // Idempotent retry: deselect the rows we successfully created so a
      // second Apply only retries the failures. PD is a single overwrite
      // and there's nothing to retry there.
      const accFailSet = new Set<number>();
      accResults.forEach((r, k) => { if (r.status === "rejected") accFailSet.add(accIdx[k]); });
      const qualFailSet = new Set<number>();
      qualResults.forEach((r, k) => { if (r.status === "rejected") qualFailSet.add(qualIdx[k]); });
      setAccSel(accFailSet);
      setQualSel(qualFailSet);

      if (accFail === 0 && qualFail === 0) {
        toast({
          title: "Applied",
          description: `Added ${accOk} accomplishments and ${qualOk} qualifications. ${applyPd ? "Don't forget to Save the perf description below." : ""}`,
        });
        onClose();
      } else {
        toast({
          title: "Partially applied",
          description: `${accOk}/${accResults.length} accomplishments and ${qualOk}/${qualResults.length} qualifications saved. The remaining failures are still checked — click Apply to retry just those.`,
          variant: "destructive",
        });
      }
    } finally {
      setApplying(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Wand2 className="w-4 h-4 text-primary" />Auto-fill from job description</DialogTitle>
          <DialogDescription>
            Generated from this scout's brief. Tick what you want to apply; nothing is saved until you click Apply selected.
          </DialogDescription>
        </DialogHeader>

        {proposalQ.isLoading && (
          <div className="py-16 text-center text-sm text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin inline mr-2" />Drafting proposal — this takes 20-40 seconds…
          </div>
        )}
        {proposalQ.error && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive flex gap-3">
            <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="font-medium">Could not generate proposal</div>
              <div className="text-xs mt-1 font-mono break-all">{(proposalQ.error as Error).message}</div>
              <Button size="sm" variant="outline" className="mt-3" onClick={() => proposalQ.refetch()}>
                Retry
              </Button>
            </div>
          </div>
        )}

        {proposal && (
          <div className="space-y-5">
            {/* Accomplishments */}
            <section className="rounded-lg border border-border bg-card/40 p-4">
              <h4 className="font-display font-semibold mb-2 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-primary" />
                Accomplishments
                <span className="text-[11px] font-mono text-muted-foreground ml-auto">{accSel.size}/{proposal.accomplishments.length} selected</span>
              </h4>
              {proposal.accomplishments.length === 0 && <div className="text-xs italic text-muted-foreground">None proposed.</div>}
              <div className="space-y-2">
                {proposal.accomplishments.map((a, i) => (
                  <label key={i} className="flex items-start gap-2 rounded-md border border-border bg-background/50 p-2 cursor-pointer hover:border-primary/40">
                    <input
                      type="checkbox" checked={accSel.has(i)}
                      onChange={(e) => {
                        const next = new Set(accSel);
                        if (e.target.checked) next.add(i); else next.delete(i);
                        setAccSel(next);
                      }}
                      className="mt-1"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm">{a.name} <span className="text-[11px] font-mono text-muted-foreground">· {a.timePct}% time</span></div>
                      {a.rationale && <div className="text-xs text-muted-foreground italic mt-0.5">{a.rationale}</div>}
                    </div>
                  </label>
                ))}
              </div>
            </section>

            {/* Qualifications */}
            <section className="rounded-lg border border-border bg-card/40 p-4">
              <h4 className="font-display font-semibold mb-2 flex items-center gap-2">
                <ListChecks className="w-4 h-4 text-primary" />
                Qualifications
                <span className="text-[11px] font-mono text-muted-foreground ml-auto">{qualSel.size}/{proposal.qualifications.length} selected</span>
              </h4>
              {proposal.qualifications.length === 0 && <div className="text-xs italic text-muted-foreground">None proposed.</div>}
              <div className="space-y-2">
                {proposal.qualifications.map((q, i) => (
                  <label key={i} className="flex items-start gap-2 rounded-md border border-border bg-background/50 p-2 cursor-pointer hover:border-primary/40">
                    <input
                      type="checkbox" checked={qualSel.has(i)}
                      onChange={(e) => {
                        const next = new Set(qualSel);
                        if (e.target.checked) next.add(i); else next.delete(i);
                        setQualSel(next);
                      }}
                      className="mt-1"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`inline-block text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border ${q.kind === "must" ? "bg-rose-500/15 text-rose-300 border-rose-500/30" : "bg-primary/15 text-primary border-primary/30"}`}>
                          {q.kind}
                        </span>
                        <span className="font-medium text-sm">{q.outputNoun}</span>
                        {q.proficiency && <span className="text-[11px] font-mono text-muted-foreground">· {q.proficiency}</span>}
                      </div>
                      {q.signalPattern && (
                        <div className="text-[11px] font-mono text-muted-foreground mt-1">
                          signals: <span className="text-foreground/80">{q.signalPattern}</span>
                        </div>
                      )}
                      {q.rationale && <div className="text-xs text-muted-foreground italic mt-0.5">{q.rationale}</div>}
                    </div>
                  </label>
                ))}
              </div>
            </section>

            {/* WR + conditions — single toggle (it's a block, not items) */}
            <section className="rounded-lg border border-border bg-card/40 p-4">
              <label className="flex items-start gap-2 cursor-pointer">
                <input type="checkbox" checked={applyPd} onChange={(e) => setApplyPd(e.target.checked)} className="mt-1" />
                <div className="flex-1 min-w-0">
                  <div className="font-display font-semibold text-sm">Replace work-relationships + conditions form</div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Overwrites the textareas in the form below. You'll still need to click <b>Save performance description</b> after the dialog closes.
                  </p>
                  {applyPd && (
                    <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                      {Object.entries(proposal.workRelationships).map(([k, v]) => (
                        <div key={k} className="rounded border border-border/60 bg-background/40 p-2">
                          <div className="font-mono uppercase tracking-wider text-muted-foreground">{k}</div>
                          <div className="text-foreground/80 line-clamp-3">{v || "—"}</div>
                        </div>
                      ))}
                      {Object.entries(proposal.conditions).map(([k, v]) => (
                        <div key={k} className="rounded border border-border/60 bg-background/40 p-2">
                          <div className="font-mono uppercase tracking-wider text-muted-foreground">{k}</div>
                          <div className="text-foreground/80 line-clamp-3">{v || "—"}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </label>
            </section>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            onClick={handleApply}
            disabled={!proposal || applying || (accSel.size === 0 && qualSel.size === 0 && !applyPd)}
            className="gap-1.5"
          >
            {applying ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            Apply selected
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Tab 2: Qualifications + Weights ─────────────────────────────────────────
function QualificationsTab({ sequenceId }: { sequenceId: number }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const qualsQ = useQuery({
    queryKey: ["scout-qualifications", sequenceId],
    queryFn: () => listQualifications(sequenceId),
  });
  const quals = qualsQ.data?.qualifications ?? [];
  const musts = quals.filter((q) => q.kind === "must");
  const desireds = quals.filter((q) => q.kind === "desired");

  const [newKind, setNewKind] = useState<QualKind>("desired");
  const [newNoun, setNewNoun] = useState("");
  const [newProf, setNewProf] = useState("");
  const [newSignal, setNewSignal] = useState("");

  const addMut = useMutation({
    mutationFn: () => createQualification(sequenceId, {
      kind: newKind, outputNoun: newNoun.trim(),
      proficiency: newProf.trim() || null,
      signalPattern: newSignal.trim() || null,
    }),
    onSuccess: () => {
      setNewNoun(""); setNewProf(""); setNewSignal("");
      qc.invalidateQueries({ queryKey: ["scout-qualifications", sequenceId] });
    },
    onError: (e) => toast({ title: "Add failed", description: (e as Error).message, variant: "destructive" }),
  });
  const delMut = useMutation({
    mutationFn: (id: number) => deleteQualification(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["scout-qualifications", sequenceId] }),
  });
  const patchSignalMut = useMutation({
    mutationFn: ({ id, signalPattern }: { id: number; signalPattern: string }) =>
      updateQualification(id, { signalPattern }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["scout-qualifications", sequenceId] }),
  });

  const [fcOpen, setFcOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);

  return (
    <div className="space-y-4">
      {/* AI suggest banner — grounds proposals in the current Performance
          Description and skips anything that overlaps existing quals. */}
      <div className="rounded-lg border border-primary/40 bg-primary/5 p-3 flex items-center justify-between gap-3">
        <div className="flex items-start gap-2 min-w-0">
          <Wand2 className="w-4 h-4 text-primary mt-0.5 shrink-0" />
          <div className="text-xs text-muted-foreground">
            <span className="text-foreground font-medium">Suggest with AI</span> — reads this scout's Performance Description and proposes additional Must / Desired qualifications you may have missed.
          </div>
        </div>
        <Button size="sm" variant="outline" className="gap-1.5 shrink-0" onClick={() => setAiOpen(true)}>
          <Sparkles className="w-3.5 h-3.5" /> Suggest qualifications
        </Button>
      </div>

      <section className="rounded-lg border border-border bg-card p-4 space-y-3">
        <h3 className="font-display font-semibold flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-destructive" />Must qualifications (hard gate)</h3>
        <p className="text-xs text-muted-foreground">
          Candidates missing <em>any</em> Must qualification's signal tokens get filtered before LLM drafting. Signal tokens are comma-separated lowercase keywords compared against the candidate's profile-tag set.
        </p>
        <QualList
          items={musts} emptyText="No Must qualifications — every candidate passes the gate."
          onDelete={(id) => delMut.mutate(id)}
          onPatchSignal={(id, signalPattern) => patchSignalMut.mutate({ id, signalPattern })}
        />
      </section>

      <section className="rounded-lg border border-border bg-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-semibold flex items-center gap-2"><Scale className="w-4 h-4 text-primary" />Desired qualifications (weighted)</h3>
          <Button size="sm" variant="outline" onClick={() => setFcOpen(true)} disabled={desireds.length < 2}>
            Run forced-choice
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Weights drive the deterministic interview score: <code className="font-mono">Σ weight × rating ÷ Σ weight × 5</code>. Run the forced-choice matrix to derive weights from pairwise picks.
        </p>
        <QualList
          items={desireds} emptyText="Add at least 2 Desired qualifications to enable forced-choice weighting."
          onDelete={(id) => delMut.mutate(id)}
          onPatchSignal={(id, signalPattern) => patchSignalMut.mutate({ id, signalPattern })}
          showWeight
        />
      </section>

      {/* Add row */}
      <section className="rounded-lg border border-dashed border-border p-3 grid grid-cols-12 gap-2 items-end">
        <div className="col-span-2">
          <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">Kind</label>
          <select value={newKind} onChange={(e) => setNewKind(e.target.value as QualKind)}
            className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm">
            <option value="must">Must</option>
            <option value="desired">Desired</option>
          </select>
        </div>
        <div className="col-span-3">
          <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">Output noun</label>
          <input value={newNoun} onChange={(e) => setNewNoun(e.target.value)} placeholder="EVMS baseline validation"
            className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm" />
        </div>
        <div className="col-span-3">
          <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">Proficiency</label>
          <input value={newProf} onChange={(e) => setNewProf(e.target.value)} placeholder="Expert / Working / Aware"
            className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm" />
        </div>
        <div className="col-span-3">
          <label className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">Signal tokens (comma-sep)</label>
          <input value={newSignal} onChange={(e) => setNewSignal(e.target.value)} placeholder="evms, earned value"
            className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm" />
        </div>
        <div className="col-span-1">
          <Button onClick={() => addMut.mutate()} disabled={!newNoun.trim() || addMut.isPending} size="sm" className="w-full gap-1">
            <Plus className="w-3.5 h-3.5" />
          </Button>
        </div>
      </section>

      <ForcedChoiceDialog
        sequenceId={sequenceId} open={fcOpen} onClose={() => setFcOpen(false)}
        onApplied={() => qc.invalidateQueries({ queryKey: ["scout-qualifications", sequenceId] })}
      />

      <SuggestQualsDialog
        sequenceId={sequenceId} open={aiOpen} onClose={() => setAiOpen(false)}
        onApplied={() => qc.invalidateQueries({ queryKey: ["scout-qualifications", sequenceId] })}
      />
    </div>
  );
}

// ── Suggest qualifications dialog ───────────────────────────────────────────
// Same proposal-then-checkbox pattern as AutoFillDialog: fetch once on open,
// let the operator tick what they want, apply selected via createQualification
// in parallel. Empty-proposal is a legit response ("nothing missing"), shown
// as a benign empty state instead of an error.
function SuggestQualsDialog({
  sequenceId, open, onClose, onApplied,
}: { sequenceId: number; open: boolean; onClose: () => void; onApplied: () => void }) {
  const { toast } = useToast();
  const proposalQ = useQuery({
    queryKey: ["auto-quals", sequenceId, open],
    queryFn: () => autoProposeQualifications(sequenceId).then((r) => r.proposal),
    enabled: open,
    staleTime: 5 * 60_000, gcTime: 5 * 60_000, retry: false,
    refetchOnWindowFocus: false, refetchOnMount: false,
  });
  const proposal = proposalQ.data;

  const [sel, setSel] = useState<Set<number>>(new Set());
  const proposalKey = proposal ? String(proposal.qualifications.length) : "";
  useEffect(() => {
    if (!proposal) return;
    setSel(new Set(proposal.qualifications.map((_, i) => i)));
  }, [proposalKey]);

  const applyMut = useMutation({
    mutationFn: async () => {
      if (!proposal) return { applied: 0, failed: 0, firstError: null as string | null };
      const picks = Array.from(sel).map((i) => proposal.qualifications[i]).filter(Boolean);
      // allSettled — a single bad row (e.g. unique-constraint clash) should
      // not torch the entire batch. Surface per-item failure count to the
      // operator so they can decide whether to retry or hand-edit.
      const results = await Promise.allSettled(picks.map((q) => createQualification(sequenceId, {
        kind: q.kind, outputNoun: q.outputNoun,
        proficiency: q.proficiency || null,
        signalPattern: q.signalPattern || null,
      })));
      const applied = results.filter((r) => r.status === "fulfilled").length;
      const failed = results.length - applied;
      const firstError = results.find((r): r is PromiseRejectedResult => r.status === "rejected")?.reason;
      return { applied, failed, firstError: firstError ? (firstError as Error).message ?? String(firstError) : null };
    },
    onSettled: () => {
      // Always refresh — even on partial failure, some rows may have
      // landed and the list MUST reflect reality.
      onApplied();
    },
    onSuccess: ({ applied, failed, firstError }) => {
      if (failed === 0) {
        toast({ title: "Qualifications added", description: `${applied} new qualification${applied === 1 ? "" : "s"} applied.` });
        onClose(); setSel(new Set());
      } else if (applied > 0) {
        toast({ title: `Applied ${applied}, ${failed} failed`, description: firstError ?? "Some rows did not save.", variant: "destructive" });
      } else {
        toast({ title: "Apply failed", description: firstError ?? "No rows saved.", variant: "destructive" });
      }
    },
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { onClose(); setSel(new Set()); } }}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Wand2 className="w-4 h-4 text-primary" />AI-suggested qualifications</DialogTitle>
          <DialogDescription>
            Grounded in this scout's Performance Description; already-listed qualifications are excluded.
          </DialogDescription>
        </DialogHeader>

        {proposalQ.isLoading && (
          <div className="py-10 text-center text-sm text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin inline mr-2" />Drafting proposal — this takes 20-40 seconds…
          </div>
        )}
        {proposalQ.error && (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm">
            <div className="font-medium">Could not generate proposal</div>
            <div className="text-xs mt-1 font-mono break-all">{(proposalQ.error as Error).message}</div>
            <Button size="sm" variant="outline" className="mt-3" onClick={() => proposalQ.refetch()}>Retry</Button>
          </div>
        )}
        {proposal && proposal.qualifications.length === 0 && (
          <div className="py-8 text-center text-sm text-muted-foreground italic">
            Nothing missing — your current set already covers everything the AI would suggest.
          </div>
        )}
        {proposal && proposal.qualifications.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-mono text-muted-foreground">
              {sel.size}/{proposal.qualifications.length} selected
            </div>
            {proposal.qualifications.map((q: AutoQualProposal, i: number) => {
              const checked = sel.has(i);
              return (
                <label key={i} className="flex items-start gap-3 rounded-md border border-border bg-background/50 p-3 cursor-pointer hover:bg-background">
                  <input
                    type="checkbox" checked={checked}
                    onChange={(e) => {
                      const next = new Set(sel);
                      if (e.target.checked) next.add(i); else next.delete(i);
                      setSel(next);
                    }}
                    className="mt-1"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded ${q.kind === "must" ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}>{q.kind}</span>
                      <span className="font-medium text-sm">{q.outputNoun}</span>
                      {q.proficiency && <span className="text-[11px] font-mono text-muted-foreground">{q.proficiency}</span>}
                    </div>
                    {q.signalPattern && (
                      <div className="text-[11px] font-mono text-muted-foreground mt-1">tokens: {q.signalPattern}</div>
                    )}
                    {q.rationale && (
                      <div className="text-xs text-muted-foreground mt-1 italic">{q.rationale}</div>
                    )}
                  </div>
                </label>
              );
            })}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            onClick={() => applyMut.mutate()}
            disabled={!proposal || sel.size === 0 || applyMut.isPending}
            className="gap-1.5"
          >
            {applyMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            Apply {sel.size} selected
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function QualList({
  items, emptyText, showWeight, onDelete, onPatchSignal,
}: {
  items: Qualification[];
  emptyText: string;
  showWeight?: boolean;
  onDelete: (id: number) => void;
  onPatchSignal: (id: number, signalPattern: string) => void;
}) {
  if (items.length === 0) return <div className="text-xs italic text-muted-foreground py-2">{emptyText}</div>;
  return (
    <div className="space-y-2">
      {items.map((q) => (
        <div key={q.id} className="rounded-md border border-border bg-background/50 p-3 grid grid-cols-12 gap-2 items-center">
          <div className="col-span-4 min-w-0">
            <div className="font-medium text-sm truncate">{q.outputNoun}</div>
            <div className="text-[11px] font-mono text-muted-foreground">{q.proficiency ?? "—"}</div>
          </div>
          <div className="col-span-6">
            <input
              defaultValue={q.signalPattern ?? ""}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v !== (q.signalPattern ?? "")) onPatchSignal(q.id, v);
              }}
              placeholder="signal tokens (comma-sep)"
              className="w-full rounded-md border border-border bg-background px-2 py-1 text-xs font-mono"
            />
          </div>
          {showWeight ? (
            <div className="col-span-1 text-center text-xs font-mono">
              w={q.weight}
            </div>
          ) : <div className="col-span-1" />}
          <div className="col-span-1 flex justify-end">
            <Button size="icon" variant="ghost" onClick={() => onDelete(q.id)}>
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

function ForcedChoiceDialog({ sequenceId, open, onClose, onApplied }: { sequenceId: number; open: boolean; onClose: () => void; onApplied: () => void }) {
  const { toast } = useToast();
  const pairsQ = useQuery({
    queryKey: ["scout-pairs", sequenceId],
    queryFn: () => getQualPairs(sequenceId),
    enabled: open,
  });
  const data = pairsQ.data;

  // picks: pairKey "a-b" → winner id. Only "decided" pairs are submitted;
  // missing pairs simply don't accrue a win for either side.
  const [picks, setPicks] = useState<Record<string, number>>({});
  const qualName = useMemo(() => {
    const m = new Map<number, string>();
    (data?.qualifications ?? []).forEach((q) => m.set(q.id, q.outputNoun));
    return (id: number) => m.get(id) ?? `#${id}`;
  }, [data]);

  const applyMut = useMutation({
    mutationFn: () => {
      const payload = (data?.pairs ?? [])
        .filter((p) => picks[`${p.a}-${p.b}`] !== undefined)
        .map((p) => ({ a: p.a, b: p.b, winner: picks[`${p.a}-${p.b}`] }));
      return applyForcedChoice(sequenceId, payload);
    },
    onSuccess: () => {
      toast({ title: "Weights applied", description: "Desired qualifications re-weighted from your picks." });
      onApplied(); onClose(); setPicks({});
    },
    onError: (e) => toast({ title: "Apply failed", description: (e as Error).message, variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { onClose(); setPicks({}); } }}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Forced-choice weighting</DialogTitle>
          <DialogDescription>
            For each pair, pick the qualification more important to success. Weight = wins + 1.
          </DialogDescription>
        </DialogHeader>
        {pairsQ.isLoading && <div className="py-8 text-center text-sm text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin inline mr-2" />Loading pairs…</div>}
        {data && data.pairs.length === 0 && (
          <div className="py-6 text-sm text-muted-foreground italic">Need at least 2 Desired qualifications to generate pairs.</div>
        )}
        {data && data.pairs.length > 0 && (
          <div className="space-y-2">
            {data.pairs.map((p) => {
              const key = `${p.a}-${p.b}`;
              const winner = picks[key];
              return (
                <div key={key} className="grid grid-cols-2 gap-2">
                  <Button variant={winner === p.a ? "default" : "outline"} size="sm" className="justify-start" onClick={() => setPicks({ ...picks, [key]: p.a })}>
                    {qualName(p.a)}
                  </Button>
                  <Button variant={winner === p.b ? "default" : "outline"} size="sm" className="justify-start" onClick={() => setPicks({ ...picks, [key]: p.b })}>
                    {qualName(p.b)}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => applyMut.mutate()} disabled={Object.keys(picks).length === 0 || applyMut.isPending} className="gap-1.5">
            {applyMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            Apply weights
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Tab 3: Interview Bank ───────────────────────────────────────────────────
function InterviewBankTab({ sequenceId }: { sequenceId: number }) {
  const qualsQ = useQuery({
    queryKey: ["scout-qualifications", sequenceId],
    queryFn: () => listQualifications(sequenceId),
  });
  const desireds = (qualsQ.data?.qualifications ?? []).filter((q) => q.kind === "desired");

  if (qualsQ.isLoading) return <div className="py-8 text-center text-sm text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin inline mr-2" />Loading…</div>;
  if (desireds.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        <AlertCircle className="w-5 h-5 inline mr-2" />
        Add Desired qualifications first — questions are written per qualification.
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {desireds.map((q) => <QualQuestionEditor key={q.id} qual={q} />)}
    </div>
  );
}

function QualQuestionEditor({ qual }: { qual: Qualification }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const questionsQ = useQuery({
    queryKey: ["qual-questions", qual.id],
    queryFn: () => listQuestions(qual.id),
  });
  const questions = questionsQ.data?.questions ?? [];

  const [prompt, setPrompt] = useState("");
  const [a1, setA1] = useState(""); const [a3, setA3] = useState(""); const [a5, setA5] = useState("");

  const addMut = useMutation({
    mutationFn: () => {
      const anchors = [
        a1 && { score: 1, anchor: a1.trim() },
        a3 && { score: 3, anchor: a3.trim() },
        a5 && { score: 5, anchor: a5.trim() },
      ].filter(Boolean) as { score: number; anchor: string }[];
      return createQuestion(qual.id, { prompt: prompt.trim(), ratingAnchors: anchors });
    },
    onSuccess: () => {
      setPrompt(""); setA1(""); setA3(""); setA5("");
      qc.invalidateQueries({ queryKey: ["qual-questions", qual.id] });
    },
    onError: (e) => toast({ title: "Add failed", description: (e as Error).message, variant: "destructive" }),
  });
  const delMut = useMutation({
    mutationFn: (id: number) => deleteQuestion(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["qual-questions", qual.id] }),
  });

  const [aiOpen, setAiOpen] = useState(false);

  return (
    <section className="rounded-lg border border-border bg-card p-4 space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-display font-semibold">{qual.outputNoun}</h3>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-mono text-muted-foreground">weight {qual.weight} · {qual.proficiency ?? "—"}</span>
          <Button size="sm" variant="outline" className="gap-1.5 h-7 px-2" onClick={() => setAiOpen(true)}>
            <Sparkles className="w-3.5 h-3.5" /> Suggest questions
          </Button>
        </div>
      </div>
      <SuggestQuestionsDialog
        qual={qual} open={aiOpen} onClose={() => setAiOpen(false)}
        onApplied={() => qc.invalidateQueries({ queryKey: ["qual-questions", qual.id] })}
      />
      <div className="space-y-2">
        {questions.length === 0 && <div className="text-xs italic text-muted-foreground">No questions yet.</div>}
        {questions.map((q) => (
          <div key={q.id} className="rounded-md border border-border bg-background/40 p-3 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <div className="text-sm leading-snug">{q.prompt}</div>
              <Button size="icon" variant="ghost" onClick={() => delMut.mutate(q.id)}>
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
            {q.ratingAnchorsJson.length > 0 && (
              <div className="grid grid-cols-3 gap-2 text-[11px] font-mono text-muted-foreground pt-1">
                {[1, 3, 5].map((s) => {
                  const a = q.ratingAnchorsJson.find((x) => x.score === s);
                  return <div key={s}><span className="text-foreground">{s}:</span> {a?.anchor ?? "—"}</div>;
                })}
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="space-y-2 pt-2 border-t border-border">
        <input value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Question prompt"
          className="w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm" />
        <div className="grid grid-cols-3 gap-2">
          <input value={a1} onChange={(e) => setA1(e.target.value)} placeholder="Anchor at 1 (weak)"
            className="rounded-md border border-border bg-background px-2 py-1 text-xs" />
          <input value={a3} onChange={(e) => setA3(e.target.value)} placeholder="Anchor at 3 (solid)"
            className="rounded-md border border-border bg-background px-2 py-1 text-xs" />
          <input value={a5} onChange={(e) => setA5(e.target.value)} placeholder="Anchor at 5 (exceptional)"
            className="rounded-md border border-border bg-background px-2 py-1 text-xs" />
        </div>
        <Button onClick={() => addMut.mutate()} disabled={!prompt.trim() || addMut.isPending} size="sm" className="gap-1.5">
          {addMut.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
          Add question
        </Button>
      </div>
    </section>
  );
}

// ── Suggest interview questions dialog ──────────────────────────────────────
// Per-qualification proposal surface. Fetches once on open, applies selected
// questions in parallel via createQuestion. Anchors that the LLM omitted are
// dropped (server already coerced shape) — operator can hand-edit later.
function SuggestQuestionsDialog({
  qual, open, onClose, onApplied,
}: { qual: Qualification; open: boolean; onClose: () => void; onApplied: () => void }) {
  const { toast } = useToast();
  const proposalQ = useQuery({
    queryKey: ["auto-questions", qual.id, open],
    queryFn: () => autoProposeQuestions(qual.id).then((r) => r.proposal),
    enabled: open,
    staleTime: 5 * 60_000, gcTime: 5 * 60_000, retry: false,
    refetchOnWindowFocus: false, refetchOnMount: false,
  });
  const proposal = proposalQ.data;

  const [sel, setSel] = useState<Set<number>>(new Set());
  const proposalKey = proposal ? String(proposal.questions.length) : "";
  useEffect(() => {
    if (!proposal) return;
    setSel(new Set(proposal.questions.map((_, i) => i)));
  }, [proposalKey]);

  const applyMut = useMutation({
    mutationFn: async () => {
      if (!proposal) return { applied: 0, failed: 0, firstError: null as string | null };
      const picks = Array.from(sel).map((i) => proposal.questions[i]).filter(Boolean);
      const results = await Promise.allSettled(picks.map((q: AutoQuestionProposal) => createQuestion(qual.id, {
        prompt: q.prompt,
        ratingAnchors: q.ratingAnchors.map((a) => ({ score: a.score, anchor: a.anchor })),
      })));
      const applied = results.filter((r) => r.status === "fulfilled").length;
      const failed = results.length - applied;
      const firstError = results.find((r): r is PromiseRejectedResult => r.status === "rejected")?.reason;
      return { applied, failed, firstError: firstError ? (firstError as Error).message ?? String(firstError) : null };
    },
    onSettled: () => { onApplied(); },
    onSuccess: ({ applied, failed, firstError }) => {
      if (failed === 0) {
        toast({ title: "Questions added", description: `${applied} new question${applied === 1 ? "" : "s"} applied to "${qual.outputNoun}".` });
        onClose(); setSel(new Set());
      } else if (applied > 0) {
        toast({ title: `Applied ${applied}, ${failed} failed`, description: firstError ?? "Some prompts did not save.", variant: "destructive" });
      } else {
        toast({ title: "Apply failed", description: firstError ?? "No prompts saved.", variant: "destructive" });
      }
    },
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { onClose(); setSel(new Set()); } }}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Wand2 className="w-4 h-4 text-primary" />AI-suggested questions</DialogTitle>
          <DialogDescription>
            BARS-style behavioral prompts for <span className="font-medium text-foreground">{qual.outputNoun}</span>, with 1/3/5 anchors. Already-saved prompts are excluded.
          </DialogDescription>
        </DialogHeader>

        {proposalQ.isLoading && (
          <div className="py-10 text-center text-sm text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin inline mr-2" />Drafting proposal — this takes 20-40 seconds…
          </div>
        )}
        {proposalQ.error && (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm">
            <div className="font-medium">Could not generate proposal</div>
            <div className="text-xs mt-1 font-mono break-all">{(proposalQ.error as Error).message}</div>
            <Button size="sm" variant="outline" className="mt-3" onClick={() => proposalQ.refetch()}>Retry</Button>
          </div>
        )}
        {proposal && proposal.questions.length === 0 && (
          <div className="py-8 text-center text-sm text-muted-foreground italic">
            Nothing new — your current question set already covers what the AI would suggest.
          </div>
        )}
        {proposal && proposal.questions.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-mono text-muted-foreground">
              {sel.size}/{proposal.questions.length} selected
            </div>
            {proposal.questions.map((q: AutoQuestionProposal, i: number) => {
              const checked = sel.has(i);
              return (
                <label key={i} className="flex items-start gap-3 rounded-md border border-border bg-background/50 p-3 cursor-pointer hover:bg-background">
                  <input
                    type="checkbox" checked={checked}
                    onChange={(e) => {
                      const next = new Set(sel);
                      if (e.target.checked) next.add(i); else next.delete(i);
                      setSel(next);
                    }}
                    className="mt-1"
                  />
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="text-sm leading-snug">{q.prompt}</div>
                    {q.ratingAnchors.length > 0 && (
                      <div className="grid grid-cols-3 gap-2 text-[11px] font-mono text-muted-foreground">
                        {([1, 3, 5] as const).map((s) => {
                          const a = q.ratingAnchors.find((x) => x.score === s);
                          return (
                            <div key={s} className="rounded border border-border/60 bg-background/60 p-1.5">
                              <div className="text-foreground">{s}</div>
                              <div className="text-[10px] leading-snug">{a?.anchor ?? "—"}</div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {q.rationale && (
                      <div className="text-xs text-muted-foreground italic">{q.rationale}</div>
                    )}
                  </div>
                </label>
              );
            })}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            onClick={() => applyMut.mutate()}
            disabled={!proposal || sel.size === 0 || applyMut.isPending}
            className="gap-1.5"
          >
            {applyMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            Apply {sel.size} selected
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Resume Intelligence card ────────────────────────────────────────────────
// Upload a candidate's resume → backend parses with Gemini, scores fit vs
// scout tags, upserts a recruiting contact, and drafts an outbound email +
// call opener. Sits above the workbench tabs so a resume can ground every
// downstream decision (perf description, qualifications, interview prep).
// MatchSavedResumesCard — recruiter-side bulk fit ranking. Given this
// scout, scans every candidate resume the owner has uploaded against any
// scout and re-scores them live with the current matching engine
// (synonym expansion + title-derived tags). Lets a recruiter who just
// created a new scout instantly see who in their saved pool already
// fits, without uploading anything new.
//
// Visibility & dedup are server-side (see /recruiting/scouts/:id/match-resumes).
function MatchSavedResumesCard({ sequenceId }: { sequenceId: number }) {
  const matchQ = useQuery({
    queryKey: ["scout-match-resumes", sequenceId],
    queryFn: () => matchScoutResumes(sequenceId),
    enabled: Number.isFinite(sequenceId),
    // Stale immediately — recruiters expect the panel to reflect newly
    // uploaded resumes the moment they switch back to this tab.
    staleTime: 0,
  });
  const qc = useQueryClient();
  const data = matchQ.data;

  return (
    <section className="rounded-lg border border-border bg-card p-4 mb-6 space-y-3" data-testid="match-saved-resumes-card">
      <div className="flex items-center justify-between">
        <h3 className="font-display font-semibold flex items-center gap-2">
          <Users className="w-4 h-4 text-primary" />
          Saved candidates ranked against this scout
        </h3>
        <Button
          size="sm"
          variant="outline"
          onClick={() => qc.invalidateQueries({ queryKey: ["scout-match-resumes", sequenceId] })}
          disabled={matchQ.isFetching}
          className="gap-1.5"
          data-testid="rerun-match-saved"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${matchQ.isFetching ? "animate-spin" : ""}`} />
          Re-score
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Every resume you've uploaded to any scout, re-scored against this
        scout's tags using the current matching engine (synonym-aware,
        bidirectional). No re-upload needed — just shows who already fits.
      </p>

      {matchQ.isLoading && (
        <div className="py-4 text-center text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin inline mr-2" /> Scoring saved resumes…
        </div>
      )}
      {matchQ.error && (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
          {(matchQ.error as Error).message}
        </div>
      )}

      {data && data.matches.length === 0 && (
        <div className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground text-center">
          No saved candidate resumes in your pool yet. Upload one via the
          card above, or via any scout's resume tab — anything you upload
          here will be re-scored against every scout you create.
        </div>
      )}

      {data && data.matches.length > 0 && (
        <>
          <div className="text-[11px] font-mono text-muted-foreground">
            {data.uniqueCandidates} unique {data.uniqueCandidates === 1 ? "candidate" : "candidates"}
            {data.totalResumes !== data.uniqueCandidates ? ` (from ${data.totalResumes} resume rows)` : ""}
            {data.truncated ? " · scan truncated at 500" : ""}
            {" · "}{data.scout.tags.length} effective tags
          </div>
          <div className="space-y-2">
            {data.matches.slice(0, 25).map((m, i) => (
              <SavedResumeRow key={m.resumeId} rank={i + 1} match={m} />
            ))}
            {data.matches.length > 25 && (
              <div className="text-xs text-muted-foreground text-center pt-1">
                +{data.matches.length - 25} more lower-ranked candidates hidden
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function SavedResumeRow({ rank, match }: { rank: number; match: ScoutResumeMatch }) {
  const [open, setOpen] = useState(false);
  const denom = (match.fit.matched.length + match.fit.missing.length) || 1;
  const band =
    match.fit.score >= 50 ? "text-green-500 border-green-500/40 bg-green-500/10" :
    match.fit.score >= 25 ? "text-amber-400 border-amber-400/40 bg-amber-400/10" :
    "text-muted-foreground border-border bg-muted";
  const c = match.candidate;

  return (
    <div className="rounded-md border border-border overflow-hidden" data-testid={`saved-match-row-${rank}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full p-3 flex items-center gap-3 text-left hover:bg-muted/30 transition-colors"
      >
        <div className="text-[11px] font-mono text-muted-foreground w-5 text-right">{rank}</div>
        <div className={`px-2 py-0.5 rounded border text-xs font-semibold tabular-nums ${band}`} data-testid={`saved-match-score-${rank}`}>
          {match.fit.score}%
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium truncate flex items-center gap-1.5">
            <span className="truncate">{c.fullName ?? match.filename}</span>
            {match.isSelfApply && (
              <span
                className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/40"
                title={
                  match.appliedAt
                    ? `Candidate self-applied on ${new Date(match.appliedAt).toLocaleDateString()}`
                    : "Candidate self-applied"
                }
                data-testid={`saved-match-applied-${rank}`}
              >
                ⚡ Applied
              </span>
            )}
            {(match.fit.boost ?? 0) > 0 && (
              <span
                className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-mono bg-amber-500/15 text-amber-300 border border-amber-500/30"
                title={`Depth boost +${match.fit.boost} from: ${(match.fit.signals ?? []).join(", ")} (keyword base ${match.fit.baseScore ?? match.fit.score}%)`}
              >
                +{match.fit.boost} depth
              </span>
            )}
          </div>
          <div className="text-xs text-muted-foreground truncate">
            {[c.currentTitle, c.currentCompany, c.totalYears ? `${c.totalYears}y` : null]
              .filter(Boolean).join(" · ") || match.filename}
            {" · "}{match.fit.matched.length}/{denom} tags
          </div>
        </div>
      </button>
      {open && (
        <div className="border-t border-border p-3 bg-muted/20 space-y-2 text-xs" data-testid={`saved-match-detail-${rank}`}>
          {match.fit.matched.length > 0 && (
            <div>
              <div className="uppercase tracking-wider text-muted-foreground mb-1">Matched</div>
              <div className="flex flex-wrap gap-1">
                {match.fit.matched.map((t) => (
                  <span key={t} className="px-1.5 py-0.5 rounded-full bg-green-500/10 text-green-400 border border-green-500/30">{t}</span>
                ))}
              </div>
            </div>
          )}
          {match.fit.missing.length > 0 && (
            <div>
              <div className="uppercase tracking-wider text-muted-foreground mb-1">Gaps</div>
              <div className="flex flex-wrap gap-1">
                {match.fit.missing.slice(0, 24).map((t) => (
                  <span key={t} className="px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground border border-border">{t}</span>
                ))}
                {match.fit.missing.length > 24 && (
                  <span className="text-muted-foreground">+{match.fit.missing.length - 24}</span>
                )}
              </div>
            </div>
          )}
          {c.topSkills.length > 0 && (
            <div>
              <div className="uppercase tracking-wider text-muted-foreground mb-1">Top skills</div>
              <div className="flex flex-wrap gap-1">
                {c.topSkills.map((s) => (
                  <span key={s} className="px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground border border-border">{s}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ResumeIntelCard({ sequenceId, roleTitle }: { sequenceId: number; roleTitle: string }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const listQ = useQuery({
    queryKey: ["scout-resumes", sequenceId],
    queryFn: () => listScoutResumes(sequenceId),
  });
  const resumes = listQ.data?.resumes ?? [];
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const active: ResumeRecord | null =
    resumes.find((r) => r.id === selectedId) ?? resumes[0] ?? null;

  const uploadMut = useMutation({
    mutationFn: (file: File) => uploadScoutResume(sequenceId, file),
    onSuccess: (data) => {
      toast({ title: "Resume parsed", description: `${data.resume.parsed?.fullName ?? data.resume.filename} — fit ${data.resume.fitScore ?? 0}%` });
      setSelectedId(data.resume.id);
      qc.invalidateQueries({ queryKey: ["scout-resumes", sequenceId] });
      qc.invalidateQueries({ queryKey: ["recruiting-contacts"] });
    },
    onError: (e) => toast({ title: "Upload failed", description: (e as Error).message, variant: "destructive" }),
  });

  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingFlags, setPendingFlags] = useState<DcraFlag[] | null>(null);

  function proceedUpload(f: File) {
    uploadMut.mutate(f);
    setPendingFile(null);
    setPendingFlags(null);
  }

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 20 * 1024 * 1024) {
      toast({ title: "Too large", description: "Max 20 MB.", variant: "destructive" });
      return;
    }
    const isPlainText = /\.(txt|md)$/i.test(f.name);
    if (!isPlainText) {
      // PDF/DOCX text extraction happens server-side (pdf-parse) — no client-readable
      // text to scan here, so this preview only covers plaintext uploads (DCRA, GP-#58).
      proceedUpload(f);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      const { flags, totalFlagged } = flagAndRedact(text);
      if (totalFlagged === 0) {
        proceedUpload(f);
        return;
      }
      setPendingFile(f);
      setPendingFlags(flags);
    };
    reader.onerror = () => proceedUpload(f);
    reader.readAsText(f);
  }

  return (
    <div className="mb-6 rounded-lg border bg-card">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <FileUp className="w-4 h-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold">Resume intelligence</h2>
          <span className="text-xs text-muted-foreground">— parse → score → draft outreach</span>
        </div>
        <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-md border bg-background px-3 py-1.5 text-xs font-medium hover:bg-accent">
          {uploadMut.isPending ? (<><Loader2 className="w-3.5 h-3.5 animate-spin" /> Parsing…</>) : (<><Plus className="w-3.5 h-3.5" /> Upload resume</>)}
          <input type="file" accept=".pdf,.docx,.txt,.md,application/pdf" className="hidden" onChange={onPick} disabled={uploadMut.isPending} />
        </label>
      </div>

      <div className="p-4">
        {listQ.isLoading && (
          <div className="text-xs text-muted-foreground"><Loader2 className="w-3.5 h-3.5 animate-spin inline mr-1.5" />Loading…</div>
        )}
        {!listQ.isLoading && resumes.length === 0 && !uploadMut.isPending && (
          <div className="text-sm text-muted-foreground">
            No resumes yet. Upload a PDF, DOCX, TXT, or Markdown file (up to 20 MB) to extract candidate data, score fit against this scout's tags, and draft outbound email + call opener.
          </div>
        )}

        {resumes.length > 1 && (
          <div className="mb-3 flex flex-wrap gap-1.5">
            {resumes.map((r) => {
              const isActive = (active?.id ?? null) === r.id;
              return (
                <button
                  key={r.id}
                  onClick={() => setSelectedId(r.id)}
                  className={`text-[11px] px-2 py-1 rounded border ${isActive ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-accent"}`}
                  title={r.filename}
                >
                  {r.parsed?.fullName ?? r.filename.slice(0, 24)} · {r.fitScore ?? 0}%
                </button>
              );
            })}
          </div>
        )}

        {active && (
          <ResumeDetail resume={active} roleTitle={roleTitle} />
        )}
      </div>

      <Dialog open={!!pendingFile} onOpenChange={(open) => { if (!open) { setPendingFile(null); setPendingFlags(null); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Possible PII/CUI detected in this file</DialogTitle>
            <DialogDescription>
              A quick in-browser scan (DCRA, GP-#58) found patterns that look like personal or sensitive data before
              this file is sent for parsing. This is an informational, regex-based first pass — not a certified DLP
              scan — and it does not change what gets uploaded; the full resume text is still needed server-side to
              extract and score the candidate.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-1.5 py-2">
            {pendingFlags?.map((f) => (
              <span key={f.category} className="text-xs px-2 py-1 rounded-full border bg-muted text-muted-foreground">
                {f.category.replace(/_/g, " ")} × {f.count}
              </span>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setPendingFile(null); setPendingFlags(null); }}>Cancel</Button>
            <Button onClick={() => pendingFile && proceedUpload(pendingFile)}>Upload anyway</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ResumeDetail({ resume, roleTitle }: { resume: ResumeRecord; roleTitle: string }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const p = resume.parsed;
  const fit = resume.fitBreakdown;
  const score = resume.fitScore ?? 0;
  const scoreColor = score >= 70 ? "text-emerald-600" : score >= 40 ? "text-amber-600" : "text-rose-600";
  const jobMatchesQ = useQuery({
    queryKey: ["scout-resume-job-matches", resume.scoutId, resume.id],
    queryFn: () => listScoutResumeJobMatches(resume.scoutId, resume.id),
    staleTime: 0,
  });

  const regenMut = useMutation({
    mutationFn: () => regenerateScoutResume(resume.scoutId, resume.id),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["scout-resumes", resume.scoutId] });
      toast(
        data.draftGenerated
          ? { title: "Draft regenerated", description: `Fit ${data.resume.fitScore ?? 0}% · outbound refreshed.` }
          : { title: "Gemini unavailable", description: "Fit re-scored, but the draft couldn't be generated right now. Try again shortly.", variant: "destructive" },
      );
    },
    onError: (e) => toast({ title: "Regenerate failed", description: (e as Error).message, variant: "destructive" }),
  });

  function copy(label: string, text: string) {
    navigator.clipboard.writeText(text).then(
      () => toast({ title: `${label} copied` }),
      () => toast({ title: "Copy failed", variant: "destructive" }),
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        {/* Candidate card */}
        <div className="md:col-span-1 rounded-md border bg-background p-3 text-xs space-y-1.5">
        <div className="flex items-center gap-1.5 text-muted-foreground"><FileText className="w-3.5 h-3.5" /><span className="truncate" title={resume.filename}>{resume.filename}</span></div>
        <div className="text-sm font-semibold text-foreground">{p?.fullName ?? "(name not parsed)"}</div>
        {p?.currentTitle || p?.currentCompany ? (
          <div className="text-muted-foreground">{[p?.currentTitle, p?.currentCompany].filter(Boolean).join(" @ ")}</div>
        ) : null}
        {p?.email && <div className="flex items-center gap-1"><Mail className="w-3 h-3" />{p.email}</div>}
        {p?.phone && <div className="flex items-center gap-1"><Phone className="w-3 h-3" />{p.phone}</div>}
        {p?.location && <div className="text-muted-foreground">{p.location}</div>}
        {p?.totalYears != null && <div className="text-muted-foreground">{p.totalYears} yrs experience</div>}
        {p?.summary && <div className="pt-1.5 text-muted-foreground italic border-t mt-1.5">{p.summary}</div>}
        </div>

        {/* Fit */}
        <div className="md:col-span-1 rounded-md border bg-background p-3 text-xs space-y-2">
        <div className="flex items-baseline justify-between">
          <div className="font-semibold text-foreground">Fit vs scout</div>
          <div className={`text-2xl font-display font-bold ${scoreColor}`}>{score}%</div>
        </div>
        {fit && (fit.boost ?? 0) > 0 && (
          <div className="text-[10px] text-amber-300/90 border border-amber-500/30 bg-amber-500/10 rounded px-2 py-1">
            Keyword base {fit.baseScore ?? score}% · depth boost +{fit.boost}
            {fit.signals && fit.signals.length > 0 && (
              <span className="text-muted-foreground"> · {fit.signals.join(" · ")}</span>
            )}
          </div>
        )}
        {fit && (
          <>
            {fit.matched.length > 0 && (
              <div>
                <div className="text-[10px] uppercase tracking-wider text-emerald-700 mb-1 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />Matched</div>
                <div className="flex flex-wrap gap-1">
                  {fit.matched.map((t) => <span key={t} className="rounded bg-emerald-500/15 text-emerald-300 px-1.5 py-0.5">{t}</span>)}
                </div>
              </div>
            )}
            {fit.missing.length > 0 && (
              <div>
                <div className="text-[10px] uppercase tracking-wider text-rose-700 mb-1 flex items-center gap-1"><AlertCircle className="w-3 h-3" />Gaps</div>
                <div className="flex flex-wrap gap-1">
                  {fit.missing.map((t) => <span key={t} className="rounded bg-rose-500/15 text-rose-300 px-1.5 py-0.5">{t}</span>)}
                </div>
              </div>
            )}
            {fit.extra.length > 0 && (
              <div>
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Extra skills</div>
                <div className="flex flex-wrap gap-1">
                  {fit.extra.slice(0, 8).map((t) => <span key={t} className="rounded bg-muted px-1.5 py-0.5">{t}</span>)}
                </div>
              </div>
            )}
          </>
        )}
        </div>

        {/* Outbound */}
        <div className="md:col-span-1 rounded-md border bg-background p-3 text-xs space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="font-semibold text-foreground">Outbound draft <span className="text-muted-foreground font-normal">for {roleTitle}</span></div>
          <button
            onClick={() => regenMut.mutate()}
            disabled={regenMut.isPending}
            className="inline-flex items-center gap-1 text-[10px] rounded border px-1.5 py-0.5 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50"
            title="Re-score this resume and regenerate the outbound draft"
          >
            {regenMut.isPending
              ? <Loader2 className="w-3 h-3 animate-spin" />
              : <RefreshCw className="w-3 h-3" />}
            Regenerate
          </button>
        </div>
        {resume.outboundDraft?.candidateInterest?.fastTrack && (
          <div className="rounded-md border border-amber-400/40 bg-amber-50 dark:bg-amber-400/10 p-2 text-[11px] text-amber-900 dark:text-amber-200">
            <div className="font-semibold">⚡ Candidate-initiated apply · fast-track requested</div>
            <div className="opacity-80">
              This candidate self-applied to this scout
              {resume.outboundDraft.candidateInterest.at && (
                <> on {new Date(resume.outboundDraft.candidateInterest.at).toLocaleDateString()}</>
              )}
              {" "}and tagged themselves available to talk this week.
            </div>
          </div>
        )}
        {!resume.outboundDraft && <div className="text-muted-foreground">No draft generated. (Gemini may be unavailable.)</div>}
        {resume.outboundDraft?.email && (
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Email</div>
              <button
                className="text-[10px] underline text-muted-foreground hover:text-foreground"
                onClick={() => copy("Email", `Subject: ${resume.outboundDraft!.email!.subject}\n\n${resume.outboundDraft!.email!.body}`)}
              >copy</button>
            </div>
            <div className="font-medium text-foreground">{resume.outboundDraft.email.subject}</div>
            <div className="text-muted-foreground whitespace-pre-wrap leading-relaxed">{resume.outboundDraft.email.body}</div>
          </div>
        )}
        {resume.outboundDraft?.callOpener && (
          <div className="space-y-1 pt-2 border-t">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Call opener</div>
              <button
                className="text-[10px] underline text-muted-foreground hover:text-foreground"
                onClick={() => copy("Call opener", resume.outboundDraft!.callOpener!)}
              >copy</button>
            </div>
            <div className="text-muted-foreground italic">{resume.outboundDraft.callOpener}</div>
          </div>
        )}
        {resume.contactId && (
          <div className="pt-2 border-t text-[10px] text-muted-foreground">
            ✓ Contact #{resume.contactId} created/updated in your CRM.
          </div>
        )}
        </div>
      </div>

      <section className="rounded-md border bg-background p-3 space-y-3" data-testid="candidate-job-matches">
        <div className="flex items-center justify-between gap-3">
          <div className="font-semibold text-sm">Open jobs matching this candidate</div>
          {jobMatchesQ.data && (
            <div className="text-[10px] text-muted-foreground font-mono">
              {jobMatchesQ.data.scannedJobs} postings scanned{jobMatchesQ.data.truncated ? " · scan capped" : ""}
            </div>
          )}
        </div>
        <p className="text-[11px] text-muted-foreground">
          Ranked by shared job/resume keywords using the existing job-match scorer. A match is a review signal, not a qualification decision or application.
        </p>
        {jobMatchesQ.isLoading && (
          <div className="text-xs text-muted-foreground"><Loader2 className="w-3.5 h-3.5 animate-spin inline mr-1.5" />Checking open postings…</div>
        )}
        {jobMatchesQ.error && (
          <div className="text-xs text-destructive" role="alert">
            Could not load job matches: {(jobMatchesQ.error as Error).message}
          </div>
        )}
        {jobMatchesQ.data && jobMatchesQ.data.matches.length === 0 && (
          <div className="text-xs text-muted-foreground">No open owned or approved public postings shared a recognized job signal with this resume.</div>
        )}
        {jobMatchesQ.data && jobMatchesQ.data.matches.length > 0 && (
          <ul className="divide-y divide-border">
            {jobMatchesQ.data.matches.map((job: CandidateJobMatch) => (
              <li key={job.jobId} className="py-2 flex flex-col sm:flex-row sm:items-start gap-2">
                <div className="px-2 py-0.5 rounded border border-primary/30 bg-primary/10 text-primary text-xs font-semibold tabular-nums shrink-0">
                  {job.score}%
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium">{job.title}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {[job.companyName, job.location, job.visibility === "owned" ? "Your posting" : "Public posting"].filter(Boolean).join(" · ")}
                  </div>
                  <div className="text-[11px] mt-1">
                    <span className="text-emerald-400">Matched: {job.matched.join(", ")}</span>
                    {job.missing.length > 0 && <span className="text-muted-foreground"> · Not found: {job.missing.slice(0, 8).join(", ")}</span>}
                  </div>
                </div>
                {job.applyUrl ? (
                  <a href={job.applyUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline inline-flex items-center gap-1 shrink-0">
                    <ExternalLink className="w-3 h-3" /> View posting
                  </a>
                ) : (
                  <span className="text-[10px] text-muted-foreground shrink-0">No posting URL provided</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
