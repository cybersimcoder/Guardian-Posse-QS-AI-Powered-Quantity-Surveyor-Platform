import { useState, useEffect, useMemo } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Shield, AlertTriangle, CheckCircle2, XCircle, FileSearch,
  ScrollText, Loader2, Info,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { apiHeaders, getApiBase } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";

const API_BASE = getApiBase();

// 10 CFR 50.59 / NEI 96-07 Rev.1 — applicability screening
const SCREENING_QUESTIONS = [
  { id: "sq1", text: "Does the activity involve a change to a procedure as described in the FSAR/UFSAR?" },
  { id: "sq2", text: "Does the activity involve a change to a structure, system, or component (SSC) as described in the FSAR/UFSAR?" },
  { id: "sq3", text: "Does the activity involve a test or experiment not described in the FSAR/UFSAR?" },
] as const;

// 10 CFR 50.59(c)(2) — the eight evaluation criteria
const EVALUATION_QUESTIONS = [
  { id: "eq1", text: "Result in more than a minimal increase in the frequency of occurrence of an accident previously evaluated in the FSAR?" },
  { id: "eq2", text: "Result in more than a minimal increase in the likelihood of occurrence of a malfunction of an SSC important to safety previously evaluated in the FSAR?" },
  { id: "eq3", text: "Result in more than a minimal increase in the consequences of an accident previously evaluated in the FSAR?" },
  { id: "eq4", text: "Result in more than a minimal increase in the consequences of a malfunction of an SSC important to safety previously evaluated in the FSAR?" },
  { id: "eq5", text: "Create a possibility for an accident of a different type than any previously evaluated in the FSAR?" },
  { id: "eq6", text: "Create a possibility for a malfunction of an SSC important to safety with a different result than any previously evaluated in the FSAR?" },
  { id: "eq7", text: "Result in a design basis limit for a fission product barrier as described in the FSAR being exceeded or altered?" },
  { id: "eq8", text: "Result in a departure from a method of evaluation described in the FSAR used in establishing the design bases or in the safety analyses?" },
] as const;

type Answer = "yes" | "no" | "";

export interface ScreeningAnswers {
  sq1?: Answer; sq2?: Answer; sq3?: Answer;
  eq1?: Answer; eq2?: Answer; eq3?: Answer; eq4?: Answer;
  eq5?: Answer; eq6?: Answer; eq7?: Answer; eq8?: Answer;
  notes?: string;
  completedBy?: string;
}

export type ScreeningStatus =
  | "not-required" | "required" | "in-progress"
  | "screened-out" | "proceed-under-50.59" | "requires-license-amendment";

interface Props {
  open: boolean;
  onClose: () => void;
  projectId: string | number;
  changeId: number;
  changeRef: string;
  changeTitle: string;
  initialAnswers?: ScreeningAnswers | null;
  initialStatus?: ScreeningStatus;
}

export default function Section5059ScreeningModal({
  open, onClose, projectId, changeId, changeRef, changeTitle,
  initialAnswers, initialStatus,
}: Props) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [answers, setAnswers] = useState<ScreeningAnswers>({});

  useEffect(() => {
    if (open) setAnswers(initialAnswers ?? {});
  }, [open, initialAnswers]);

  const setA = (id: string, v: Answer) =>
    setAnswers(a => ({ ...a, [id]: v }));

  // ── Derive screening status ──────────────────────────────────────────────
  const derived = useMemo<{ status: ScreeningStatus; reason: string }>(() => {
    const sqAnswered = SCREENING_QUESTIONS.every(q => answers[q.id as keyof ScreeningAnswers]);
    if (!sqAnswered) return { status: "in-progress", reason: "Answer all 3 screening questions to proceed." };

    const anySqYes = SCREENING_QUESTIONS.some(q => answers[q.id as keyof ScreeningAnswers] === "yes");
    if (!anySqYes) {
      return {
        status: "screened-out",
        reason: "No FSAR/UFSAR-described element changed. 50.59 evaluation not required. Document and proceed.",
      };
    }

    const eqAnswered = EVALUATION_QUESTIONS.every(q => answers[q.id as keyof ScreeningAnswers]);
    if (!eqAnswered) return { status: "in-progress", reason: "Screening triggered evaluation — answer all 8 criteria." };

    const anyEqYes = EVALUATION_QUESTIONS.some(q => answers[q.id as keyof ScreeningAnswers] === "yes");
    if (anyEqYes) {
      return {
        status: "requires-license-amendment",
        reason: "One or more 50.59(c)(2) criteria answered YES. Per 10 CFR 50.90, NRC license amendment is required before implementation.",
      };
    }
    return {
      status: "proceed-under-50.59",
      reason: "All eight 50.59(c)(2) criteria answered NO. Change may proceed under 50.59 with documented evaluation retained per 50.59(d)(3).",
    };
  }, [answers]);

  const showEvaluation =
    SCREENING_QUESTIONS.every(q => answers[q.id as keyof ScreeningAnswers]) &&
    SCREENING_QUESTIONS.some(q => answers[q.id as keyof ScreeningAnswers] === "yes");

  // ── Save mutation ────────────────────────────────────────────────────────
  const saveMut = useMutation({
    mutationFn: async () => {
      const r = await fetch(
        `${API_BASE}/api/projects/${projectId}/change-log/${changeId}/screening`,
        {
          method: "POST",
          headers: apiHeaders(),
          body: JSON.stringify({ answers, status: derived.status }),
        },
      );
      if (!r.ok) throw new Error(await r.text());
      return r.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["change-log-summary", String(projectId)] });
      qc.invalidateQueries({ queryKey: ["change-log", projectId] });
      toast({ title: "50.59 screening saved", description: derived.reason });
      onClose();
    },
    onError: (e: any) => toast({ title: "Save failed", description: e?.message, variant: "destructive" }),
  });

  // ── Status visual config ─────────────────────────────────────────────────
  const STATUS_CFG: Record<ScreeningStatus, { label: string; cls: string; icon: typeof CheckCircle2; desc: string }> = {
    "not-required":               { label: "Not Required",                    cls: "border-zinc-500/30 bg-zinc-500/10 text-zinc-400",   icon: Info,           desc: "Change does not affect FSAR-described items." },
    "required":                   { label: "Screening Required",              cls: "border-yellow-500/30 bg-yellow-500/10 text-yellow-400", icon: AlertTriangle, desc: "50.59 screening must be completed." },
    "in-progress":                { label: "In Progress",                     cls: "border-blue-500/30 bg-blue-500/10 text-blue-400",   icon: FileSearch,     desc: "Answer remaining questions to derive a determination." },
    "screened-out":               { label: "Screened Out",                    cls: "border-zinc-500/30 bg-zinc-500/10 text-zinc-300",   icon: CheckCircle2,   desc: "No 50.59 evaluation required." },
    "proceed-under-50.59":        { label: "Proceed Under 50.59",             cls: "border-green-500/30 bg-green-500/10 text-green-400", icon: CheckCircle2,   desc: "Eligible per 50.59(c)(2). Document and proceed." },
    "requires-license-amendment": { label: "License Amendment Required",      cls: "border-red-500/30 bg-red-500/10 text-red-400",      icon: XCircle,        desc: "Submit license amendment per 10 CFR 50.90 prior to implementation." },
  };
  const cfg = STATUS_CFG[derived.status];
  const StatusIcon = cfg.icon;

  // ── Render ──────────────────────────────────────────────────────────────
  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-3xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-primary" />
            10 CFR 50.59 Screening &amp; Evaluation
          </DialogTitle>
          <p className="text-xs text-muted-foreground mt-1">
            <span className="font-mono font-bold text-primary">{changeRef}</span> — {changeTitle}
          </p>
        </DialogHeader>

        {/* Reference banner */}
        <div className="rounded-lg border border-border/50 bg-muted/20 p-3 text-[11px] text-muted-foreground leading-relaxed flex gap-2">
          <ScrollText className="w-4 h-4 flex-shrink-0 mt-0.5 text-primary" />
          <div>
            <span className="font-bold text-foreground">10 CFR 50.59 / NEI 96-07 Rev.1.</span> Determines whether a proposed
            change to an SSC, procedure, or test/experiment described in the FSAR may be made under licensee authority,
            or whether prior NRC approval (license amendment per <span className="font-mono">10 CFR 50.90</span>) is required.
            Status is derived from your answers.
          </div>
        </div>

        {/* Section A — Applicability Screening */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono font-bold text-primary uppercase tracking-wider">A · Applicability Screening</span>
            <div className="flex-1 h-px bg-border/40" />
          </div>
          {SCREENING_QUESTIONS.map((q, i) => (
            <QuestionRow
              key={q.id}
              num={i + 1}
              text={q.text}
              value={answers[q.id as keyof ScreeningAnswers] as Answer ?? ""}
              onChange={v => setA(q.id, v)}
            />
          ))}
        </div>

        {/* Section B — Evaluation (conditional) */}
        {showEvaluation && (
          <div className="space-y-3 mt-4">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono font-bold text-orange-400 uppercase tracking-wider">B · 50.59(c)(2) Evaluation — Eight Criteria</span>
              <div className="flex-1 h-px bg-border/40" />
            </div>
            <p className="text-[11px] text-muted-foreground italic">
              "Would the proposed activity…" Any single YES answer requires NRC license amendment.
            </p>
            {EVALUATION_QUESTIONS.map((q, i) => (
              <QuestionRow
                key={q.id}
                num={i + 1}
                text={q.text}
                value={answers[q.id as keyof ScreeningAnswers] as Answer ?? ""}
                onChange={v => setA(q.id, v)}
                accent="orange"
              />
            ))}
          </div>
        )}

        {/* Notes */}
        <div className="space-y-1 mt-4">
          <Label className="text-xs">Reviewer Notes / Justification</Label>
          <Textarea
            rows={3}
            value={answers.notes ?? ""}
            onChange={e => setAnswers(a => ({ ...a, notes: e.target.value }))}
            placeholder="Reference FSAR sections reviewed, technical rationale, supporting calculations…"
            className="resize-none text-xs"
          />
        </div>

        {/* Reviewer */}
        <div className="space-y-1 mt-2">
          <Label className="text-xs">Completed By (Reviewer Name / Title)</Label>
          <input
            value={answers.completedBy ?? ""}
            onChange={e => setAnswers(a => ({ ...a, completedBy: e.target.value }))}
            placeholder="e.g. J. Collins — Lead D&D Engineer"
            className="w-full mt-1 h-8 px-2 text-xs bg-background border border-border rounded"
          />
        </div>

        {/* Derived status */}
        <div className={cn("mt-4 rounded-lg border p-3 flex items-start gap-3", cfg.cls)}>
          <StatusIcon className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-bold uppercase tracking-wider">{cfg.label}</p>
            <p className="text-[11px] mt-1 leading-relaxed">{derived.reason}</p>
          </div>
        </div>

        <DialogFooter className="mt-4">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            onClick={() => saveMut.mutate()}
            disabled={saveMut.isPending}
            className="bg-primary text-background"
          >
            {saveMut.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : null}
            Save Screening
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function QuestionRow({
  num, text, value, onChange, accent = "primary",
}: {
  num: number; text: string; value: Answer;
  onChange: (v: Answer) => void;
  accent?: "primary" | "orange";
}) {
  const accentCls = accent === "orange" ? "text-orange-400" : "text-primary";
  return (
    <div className="rounded-lg border border-border/50 bg-card/40 p-3">
      <div className="flex items-start gap-2 mb-2">
        <span className={cn("text-[10px] font-mono font-bold mt-0.5", accentCls)}>Q{num}.</span>
        <p className="text-xs leading-relaxed text-foreground flex-1">{text}</p>
      </div>
      <div className="flex gap-2 ml-6">
        {(["yes", "no"] as const).map(opt => (
          <button
            key={opt}
            type="button"
            onClick={() => onChange(opt)}
            className={cn(
              "px-3 py-1 rounded text-[10px] font-mono font-bold border transition-colors uppercase",
              value === opt
                ? opt === "yes"
                  ? "border-red-500/50 bg-red-500/20 text-red-300"
                  : "border-green-500/50 bg-green-500/20 text-green-300"
                : "border-border text-muted-foreground hover:border-foreground/40",
            )}
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}
