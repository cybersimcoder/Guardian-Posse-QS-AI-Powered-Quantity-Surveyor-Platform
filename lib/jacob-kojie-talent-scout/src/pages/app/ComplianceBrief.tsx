import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  ShieldCheck, ChevronRight, ChevronDown, Loader2, AlertCircle,
  Copy, Check, FileText, CheckCircle2, ArrowRight, Star, Layers,
} from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import {
  listComplianceTargets,
  generateComplianceBrief,
  createScout,
  type ComplianceTarget,
  type ComplianceBrief,
} from "@/lib/api";
import { DISCIPLINES } from "@/ontology/disciplines";
import { useLocation } from "wouter";

// ── Depth tier colours shared with candidate scoring ─────────────────────────
const DEPTH_COLOR: Record<string, string> = {
  none:         "text-muted-foreground border-border",
  surface:      "text-yellow-400 border-yellow-400/40",
  practitioner: "text-cyan-400 border-cyan-400/40",
  expert:       "text-emerald-400 border-emerald-400/40",
  authority:    "text-violet-400 border-violet-400/40",
};

// ── Step pill ─────────────────────────────────────────────────────────────────
function StepPill({ n, label, active, done }: { n: number; label: string; active: boolean; done: boolean }) {
  return (
    <div className={`flex items-center gap-2 text-sm font-medium transition-colors ${
      done ? "text-emerald-400" : active ? "text-foreground" : "text-muted-foreground"
    }`}>
      <span className={`w-7 h-7 rounded-full flex items-center justify-center border text-xs font-bold transition-colors ${
        done
          ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-400"
          : active
            ? "bg-primary/10 border-primary/40 text-primary"
            : "bg-muted border-border"
      }`}>
        {done ? <CheckCircle2 className="w-3.5 h-3.5" /> : n}
      </span>
      {label}
    </div>
  );
}

// ── Copy button ───────────────────────────────────────────────────────────────
function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  function handleCopy() {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  return (
    <button
      type="button"
      onClick={handleCopy}
      className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
    >
      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
      {copied ? "Copied" : label}
    </button>
  );
}

// ── Standards coverage bar ────────────────────────────────────────────────────
function StandardsBar({ standards }: { standards: Array<{ id: string; label: string; weight: number }> }) {
  if (standards.length === 0) return null;
  const maxW = Math.max(...standards.map((s) => s.weight));
  return (
    <div className="space-y-2">
      {standards.map((s) => (
        <div key={s.id} className="flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-primary/60 shrink-0" />
          <span className="text-sm text-foreground flex-1">{s.label}</span>
          <div className="w-24 h-1.5 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-primary/60 rounded-full"
              style={{ width: `${(s.weight / maxW) * 100}%` }}
            />
          </div>
          <span className="text-xs text-muted-foreground w-8 text-right">×{s.weight}</span>
        </div>
      ))}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function ComplianceBrief() {
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  // Step 1: pick discipline
  const [disciplineId, setDisciplineId] = useState<string | null>(null);
  // Step 2: pick compliance target
  const [targetId, setTargetId] = useState<string | null>(null);
  // Step 3: generated brief
  const [brief, setBrief] = useState<ComplianceBrief | null>(null);
  // Expanded brief text
  const [briefExpanded, setBriefExpanded] = useState(false);
  const [reqExpanded, setReqExpanded] = useState(false);

  const step = !disciplineId ? 1 : !targetId ? 2 : !brief ? 2 : 3;

  // Load compliance targets when discipline is chosen
  const targetsQ = useQuery({
    queryKey: ["compliance-targets", disciplineId],
    queryFn: () => listComplianceTargets(disciplineId ?? undefined),
    enabled: !!disciplineId,
  });

  // Generate brief
  const briefMut = useMutation({
    mutationFn: async (tid: string) => {
      const result = await generateComplianceBrief(tid, disciplineId ?? undefined);
      return result;
    },
    onSuccess: (data) => {
      setBrief(data);
      setTargetId(data.complianceTargetId);
    },
    onError: (err: Error) => {
      toast({ title: "Could not generate brief", description: err.message, variant: "destructive" });
    },
  });

  // Create scout from generated brief
  const createMut = useMutation({
    mutationFn: () => {
      if (!brief) throw new Error("No brief generated");
      const disc = DISCIPLINES.find((d) => d.id === brief.disciplineId);
      return createScout({
        name: `${brief.shortName} — ${brief.typicalRoles[0] ?? "Role"}`,
        roleTitle: brief.typicalRoles[0] ?? brief.shortName,
        brief: brief.brief,
        requirements: brief.requirements,
        vertical: disc?.id ?? brief.disciplineId,
      });
    },
    onSuccess: (data) => {
      toast({ title: "Scout created", description: "Opening your new scout…" });
      setLocation(`/app/scouts/${data.sequence.id}`);
    },
    onError: (err: Error) => {
      toast({ title: "Could not create scout", description: err.message, variant: "destructive" });
    },
  });

  return (
    <AppLayout>
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-1">
          <ShieldCheck className="w-6 h-6 text-primary" />
          <h1 className="text-3xl font-display font-bold">Compliance Brief Generator</h1>
        </div>
        <p className="text-muted-foreground mt-1 max-w-2xl">
          Pick a regulatory framework and we'll generate a ready-to-use scout brief — keywords, job description, requirements, and BEM weight hints — targeted at candidates who can actually implement the standard, not just list it on a resume.
        </p>
      </div>

      {/* Step indicator */}
      <div className="flex items-center gap-4 mb-8">
        <StepPill n={1} label="Discipline" active={step === 1} done={step > 1} />
        <ChevronRight className="w-4 h-4 text-muted-foreground" />
        <StepPill n={2} label="Compliance target" active={step === 2} done={step > 2} />
        <ChevronRight className="w-4 h-4 text-muted-foreground" />
        <StepPill n={3} label="Generated brief" active={step === 3} done={false} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Left: Step 1 + 2 selection */}
        <div className="space-y-6 lg:col-span-1">

          {/* Step 1 — Discipline */}
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="text-xs uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-primary/10 border border-primary/30 text-primary text-[10px] font-bold flex items-center justify-center">1</span>
              Discipline
            </div>
            <div className="grid grid-cols-1 gap-2">
              {DISCIPLINES.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setDisciplineId(d.id);
                    setTargetId(null);
                    setBrief(null);
                  }}
                  className={`text-left px-3 py-2.5 rounded-lg border text-sm transition-colors ${
                    disciplineId === d.id
                      ? "border-primary/60 bg-primary/10 text-primary"
                      : "border-border hover:bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <div className="font-medium">{d.label}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Step 2 — Compliance target */}
          <AnimatePresence>
            {disciplineId && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="rounded-xl border border-border bg-card p-5"
              >
                <div className="text-xs uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-primary/10 border border-primary/30 text-primary text-[10px] font-bold flex items-center justify-center">2</span>
                  Compliance target
                </div>
                {targetsQ.isLoading ? (
                  <div className="py-6 text-center text-sm text-muted-foreground">
                    <Loader2 className="w-4 h-4 animate-spin inline mr-2" />Loading…
                  </div>
                ) : targetsQ.error ? (
                  <div className="text-sm text-destructive flex gap-2">
                    <AlertCircle className="w-4 h-4 mt-0.5" />{(targetsQ.error as Error).message}
                  </div>
                ) : !targetsQ.data?.targets.length ? (
                  <p className="text-sm text-muted-foreground">No compliance targets defined for this discipline yet.</p>
                ) : (
                  <div className="space-y-2">
                    {targetsQ.data.targets.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        disabled={briefMut.isPending}
                        onClick={() => briefMut.mutate(t.id)}
                        className={`w-full text-left px-3 py-3 rounded-lg border text-sm transition-colors ${
                          targetId === t.id
                            ? "border-primary/60 bg-primary/10 text-primary"
                            : "border-border hover:bg-muted text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <div className="font-semibold">{t.shortName}</div>
                        <div className="text-xs mt-0.5 opacity-70 line-clamp-2">{t.description}</div>
                        {briefMut.isPending && targetId === null && (
                          <Loader2 className="w-3 h-3 animate-spin inline mt-1" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right: Step 3 — Generated brief */}
        <div className="lg:col-span-2">
          <AnimatePresence mode="wait">
            {briefMut.isPending ? (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="rounded-xl border border-border bg-card p-12 flex flex-col items-center justify-center text-center gap-4"
              >
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
                <p className="text-muted-foreground text-sm">Generating compliance brief…</p>
              </motion.div>
            ) : brief ? (
              <motion.div
                key="brief"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="space-y-5"
              >
                {/* Header card */}
                <div className="rounded-xl border border-primary/30 bg-primary/5 p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <ShieldCheck className="w-5 h-5 text-primary" />
                        <span className="font-display font-bold text-lg">{brief.label}</span>
                      </div>
                      <p className="text-sm text-muted-foreground max-w-xl">{brief.description}</p>
                    </div>
                    <Button
                      onClick={() => createMut.mutate()}
                      disabled={createMut.isPending}
                      className="shrink-0"
                    >
                      {createMut.isPending ? (
                        <><Loader2 className="w-4 h-4 animate-spin mr-2" />Creating…</>
                      ) : (
                        <><ArrowRight className="w-4 h-4 mr-2" />Create Scout</>
                      )}
                    </Button>
                  </div>
                  {/* Typical roles */}
                  <div className="flex flex-wrap gap-2 mt-4">
                    {brief.typicalRoles.map((r) => (
                      <Badge key={r} variant="outline" className="text-xs">
                        <Star className="w-2.5 h-2.5 mr-1 opacity-50" />{r}
                      </Badge>
                    ))}
                  </div>
                </div>

                {/* Required standards */}
                {brief.requiredStandards.length > 0 && (
                  <div className="rounded-xl border border-border bg-card p-5">
                    <div className="flex items-center gap-2 mb-4">
                      <Layers className="w-4 h-4 text-primary" />
                      <span className="font-semibold text-sm">Required regulatory coverage</span>
                    </div>
                    <StandardsBar standards={brief.requiredStandards} />
                    <p className="text-xs text-muted-foreground mt-4 border-t border-border pt-3">
                      {brief.gapAnalysis}
                    </p>
                  </div>
                )}

                {/* Job description */}
                <div className="rounded-xl border border-border bg-card">
                  <button
                    type="button"
                    className="w-full flex items-center justify-between px-5 py-4 text-sm font-semibold"
                    onClick={() => setBriefExpanded((v) => !v)}
                  >
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-primary" />
                      Job description
                    </div>
                    <div className="flex items-center gap-2">
                      <CopyButton text={brief.brief} label="Copy text" />
                      {briefExpanded
                        ? <ChevronDown className="w-4 h-4 text-muted-foreground" />
                        : <ChevronRight className="w-4 h-4 text-muted-foreground" />
                      }
                    </div>
                  </button>
                  <AnimatePresence>
                    {briefExpanded && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="px-5 pb-5 text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap border-t border-border pt-4">
                          {brief.brief}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {!briefExpanded && (
                    <div className="px-5 pb-4 text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                      {brief.brief}
                    </div>
                  )}
                </div>

                {/* Requirements */}
                <div className="rounded-xl border border-border bg-card">
                  <button
                    type="button"
                    className="w-full flex items-center justify-between px-5 py-4 text-sm font-semibold"
                    onClick={() => setReqExpanded((v) => !v)}
                  >
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-primary" />
                      Requirements
                    </div>
                    <div className="flex items-center gap-2">
                      <CopyButton text={brief.requirements} label="Copy text" />
                      {reqExpanded
                        ? <ChevronDown className="w-4 h-4 text-muted-foreground" />
                        : <ChevronRight className="w-4 h-4 text-muted-foreground" />
                      }
                    </div>
                  </button>
                  <AnimatePresence>
                    {reqExpanded && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="px-5 pb-5 text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap border-t border-border pt-4">
                          {brief.requirements}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {!reqExpanded && (
                    <div className="px-5 pb-4 text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                      {brief.requirements.split("\n")[0]}…
                    </div>
                  )}
                </div>

                {/* Keywords seed */}
                <div className="rounded-xl border border-border bg-card p-5">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-semibold flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-primary" />
                      Keyword seed ({brief.keywords.length})
                    </span>
                    <CopyButton text={brief.keywords.join(", ")} label="Copy all" />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {brief.keywords.map((kw) => (
                      <Badge key={kw} variant="outline" className="text-xs font-mono">
                        {kw}
                      </Badge>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground mt-3">
                    These keywords seed the BEM classifier. The scout's Learned Weights will refine them
                    after the first run based on candidate response rates.
                  </p>
                </div>

                {/* BEM hints */}
                {Object.keys(brief.bemHints).length > 0 && (
                  <div className="rounded-xl border border-border bg-card p-5">
                    <div className="text-sm font-semibold mb-3">BEM weight hints</div>
                    <div className="grid grid-cols-3 gap-3">
                      {Object.entries(brief.bemHints).map(([cell, hint]) => (
                        <div key={cell} className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2">
                          <span className="text-xs text-muted-foreground font-mono">{cell}</span>
                          <span className="text-sm font-semibold text-cyan-400">+{hint.toFixed(1)}</span>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground mt-3">
                      Suggested additive boosts to BEM cell weights for this compliance profile.
                      Applied automatically when you create this scout.
                    </p>
                  </div>
                )}

                {/* CTA at bottom */}
                <div className="flex justify-end">
                  <Button
                    onClick={() => createMut.mutate()}
                    disabled={createMut.isPending}
                    size="lg"
                  >
                    {createMut.isPending ? (
                      <><Loader2 className="w-4 h-4 animate-spin mr-2" />Creating scout…</>
                    ) : (
                      <><ArrowRight className="w-4 h-4 mr-2" />Create Scout from this brief</>
                    )}
                  </Button>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="rounded-xl border border-border border-dashed bg-card/30 p-16 flex flex-col items-center justify-center text-center gap-4"
              >
                <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center">
                  <ShieldCheck className="w-7 h-7 text-muted-foreground" />
                </div>
                <div>
                  <h3 className="font-display font-bold mb-1">Select a compliance target</h3>
                  <p className="text-sm text-muted-foreground max-w-xs">
                    Pick a discipline on the left, then choose a regulatory framework. We'll generate the
                    exact scout configuration for candidates who can implement it.
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </AppLayout>
  );
}
