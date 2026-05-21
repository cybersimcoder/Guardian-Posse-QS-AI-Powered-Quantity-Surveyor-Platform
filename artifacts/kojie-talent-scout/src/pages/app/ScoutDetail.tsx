import { useMemo, useState } from "react";
import { Link } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft, Loader2, Plus, Save, Trash2, ShieldCheck, Sparkles, ListChecks,
  MessageSquare, Scale, AlertCircle, CheckCircle2,
} from "lucide-react";
import {
  getScout,
  listAccomplishments, createAccomplishment, deleteAccomplishment,
  listQualifications, createQualification, updateQualification, deleteQualification,
  updatePerformanceDescription, EMPTY_PERF_DESC,
  getQualPairs, applyForcedChoice,
  listQuestions, createQuestion, deleteQuestion,
  type PerformanceDescription, type Qualification, type QualKind,
} from "@/lib/api";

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
function PerfDescTab({ sequenceId, initial }: { sequenceId: number; initial: PerformanceDescription | null }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [pd, setPd] = useState<PerformanceDescription>(initial ?? EMPTY_PERF_DESC);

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

  return (
    <div className="grid gap-4 lg:grid-cols-2">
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

  return (
    <div className="space-y-4">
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
    </div>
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

  return (
    <section className="rounded-lg border border-border bg-card p-4 space-y-3">
      <div className="flex items-baseline justify-between">
        <h3 className="font-display font-semibold">{qual.outputNoun}</h3>
        <span className="text-[11px] font-mono text-muted-foreground">weight {qual.weight} · {qual.proficiency ?? "—"}</span>
      </div>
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
