import { motion, AnimatePresence } from "framer-motion";
import {
  Database,
  BrainCircuit,
  FileSignature,
  ShieldAlert,
  CheckCircle2,
  FileText,
  ArrowRight,
  MapPin,
  Briefcase,
  HelpCircle,
  Check,
  X,
  Flag,
} from "lucide-react";
import { useLoop, Caption, stageClass, DemoDialog } from "@/components/demo/demo-kit";

export type PipelineKey =
  | "corpus"
  | "legal-query"
  | "orchestrator"
  | "drafting"
  | "gate"
  | "verified-answer";

const META: Record<
  PipelineKey,
  { title: string; icon: React.ReactNode; blurb: string }
> = {
  corpus: {
    title: "Primary Authority Corpus",
    icon: <Database className="w-5 h-5" />,
    blurb:
      "The grounding layer: statutes, case law, regulations, and secondary sources, searchable by both full-text and vector similarity.",
  },
  "legal-query": {
    title: "Legal Query",
    icon: <FileSignature className="w-5 h-5" />,
    blurb:
      "The intake. A question is captured together with its jurisdiction and matter context so everything downstream is scoped correctly.",
  },
  orchestrator: {
    title: "Frontier LLM Orchestrator",
    icon: <BrainCircuit className="w-5 h-5" />,
    blurb:
      "Decomposes the issue into sub-questions and routes each one to the right retrieval against the authority corpus.",
  },
  drafting: {
    title: "Drafting Agent",
    icon: <FileSignature className="w-5 h-5" />,
    blurb:
      "Composes the argument and attaches candidate citations drawn only from retrieved authority — never invented.",
  },
  gate: {
    title: "Verification Gate",
    icon: <ShieldAlert className="w-5 h-5" />,
    blurb:
      "The checkpoint. Nothing ships unverified — every claim is passed, flagged for review, or blocked outright.",
  },
  "verified-answer": {
    title: "Verified Answer",
    icon: <CheckCircle2 className="w-5 h-5" />,
    blurb:
      "The output: a reasoned answer with verified citations, a confidence score, and a full provenance trail.",
  },
};

// ── Corpus — query fans into full-text + vector lanes, sources return ─────────
function CorpusDemo() {
  const captions = [
    "A query reaches the corpus.",
    "Two lanes run in parallel: full-text and vector.",
    "Both lanes score candidate passages…",
    "The strongest primary sources are returned.",
  ];
  const step = useLoop(captions.length);
  return (
    <div>
      <div className={stageClass}>
        <div className="w-full max-w-md">
          <div className="mb-4 grid grid-cols-2 gap-3">
            {["FULL-TEXT", "VECTOR"].map((lane, i) => (
              <motion.div
                key={lane}
                initial={false}
                animate={{ opacity: step >= 1 ? 1 : 0.5 }}
                className={`rounded-lg border bg-background p-2 text-center shadow-sm transition-colors ${
                  step >= 1 ? "border-primary/40" : "border-border"
                }`}
              >
                <span className="font-mono text-[10px] tracking-wide text-primary">
                  {lane}
                </span>
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded bg-border">
                  <motion.div
                    initial={false}
                    animate={{ width: step >= 2 ? `${70 + i * 20}%` : "0%" }}
                    transition={{ duration: 0.6 }}
                    className="h-full rounded bg-primary/60"
                  />
                </div>
              </motion.div>
            ))}
          </div>
          <div className="space-y-1.5">
            {["Statute § 16600", "Edwards v. Arthur Andersen"].map((s, i) => (
              <motion.div
                key={s}
                initial={false}
                animate={{ opacity: step >= 3 ? 1 : 0.2, y: step >= 3 ? 0 : 4 }}
                transition={{ delay: i * 0.1 }}
                className="flex items-center gap-2 rounded-md border border-border bg-background px-3 py-1.5 text-[11px] text-foreground shadow-sm"
              >
                <FileText className="w-3.5 h-3.5 text-primary" /> {s}
              </motion.div>
            ))}
          </div>
        </div>
      </div>
      <Caption step={step} captions={captions} />
    </div>
  );
}

// ── Legal Query — three inputs converge into one scoped query ─────────────────
function LegalQueryDemo() {
  const captions = [
    "A question arrives.",
    "Jurisdiction is attached.",
    "Matter context is added.",
    "One fully-scoped query moves downstream.",
  ];
  const step = useLoop(captions.length);
  const inputs = [
    { icon: <HelpCircle className="w-3.5 h-3.5" />, label: "Question" },
    { icon: <MapPin className="w-3.5 h-3.5" />, label: "Jurisdiction" },
    { icon: <Briefcase className="w-3.5 h-3.5" />, label: "Matter context" },
  ];
  return (
    <div>
      <div className={stageClass}>
        <div className="flex w-full max-w-md items-center justify-between gap-4">
          <div className="space-y-2">
            {inputs.map((inp, i) => (
              <motion.div
                key={inp.label}
                initial={false}
                animate={{
                  opacity: i < step + 1 ? 1 : 0.25,
                  x: i < step + 1 ? 0 : -6,
                }}
                transition={{ type: "spring", stiffness: 240, damping: 20 }}
                className="flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 text-[11px] text-foreground shadow-sm"
              >
                <span className="text-primary">{inp.icon}</span>
                {inp.label}
              </motion.div>
            ))}
          </div>
          <ArrowRight className="w-4 h-4 text-muted-foreground" />
          <motion.div
            initial={false}
            animate={{
              scale: step >= 3 ? 1 : 0.9,
              opacity: step >= 3 ? 1 : 0.4,
            }}
            transition={{ type: "spring", stiffness: 220, damping: 16 }}
            className="rounded-lg border border-primary/30 bg-primary/[0.06] px-3 py-2 text-[11px] font-medium text-primary"
          >
            Scoped query
          </motion.div>
        </div>
      </div>
      <Caption step={step} captions={captions} />
    </div>
  );
}

// ── Orchestrator — one issue splits into routed sub-questions ─────────────────
function OrchestratorDemo() {
  const captions = [
    "A single complex issue comes in.",
    "The orchestrator decomposes it…",
    "…into targeted sub-questions.",
    "Each is routed to its own retrieval.",
  ];
  const step = useLoop(captions.length);
  const subs = ["Enforceability?", "Jurisdiction?", "Exceptions?"];
  return (
    <div>
      <div className={stageClass}>
        <div className="flex w-full max-w-md items-center justify-between gap-4">
          <motion.div
            animate={{ scale: step >= 1 ? 0.95 : 1 }}
            className="flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-[11px] text-foreground shadow-sm"
          >
            <BrainCircuit className="w-4 h-4 text-primary" /> Issue
          </motion.div>
          <ArrowRight className="w-4 h-4 text-muted-foreground" />
          <div className="space-y-1.5">
            {subs.map((s, i) => (
              <motion.div
                key={s}
                initial={false}
                animate={{
                  opacity: step >= 2 ? 1 : 0.2,
                  x: step >= 2 ? 0 : 8,
                }}
                transition={{ delay: i * 0.08 }}
                className="flex items-center justify-between gap-2 rounded-md border border-border bg-background px-2.5 py-1 text-[11px] text-foreground shadow-sm"
              >
                {s}
                <motion.span
                  animate={{ opacity: step >= 3 ? 1 : 0.2 }}
                  className="text-primary"
                >
                  <ArrowRight className="w-3 h-3" />
                </motion.span>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
      <Caption step={step} captions={captions} />
    </div>
  );
}

// ── Drafting — argument forms, candidate citations attach ─────────────────────
function DraftingDemo() {
  const captions = [
    "The drafting agent composes the argument.",
    "It pulls candidate citations from retrieval…",
    "…attaching each to the claim it supports.",
    "A cited draft — ready for verification.",
  ];
  const step = useLoop(captions.length);
  return (
    <div>
      <div className={stageClass}>
        <div className="w-full max-w-sm rounded-lg border border-border bg-background p-4 shadow-sm">
          <div className="space-y-1.5">
            <div className="h-1.5 rounded bg-border" />
            <div className="h-1.5 rounded bg-border w-5/6" />
            <div className="h-1.5 rounded bg-border w-3/4" />
          </div>
          <div className="mt-3 space-y-1.5">
            {["Cal. Bus. & Prof. § 16600", "Edwards v. Arthur Andersen"].map(
              (c, i) => (
                <motion.div
                  key={c}
                  initial={false}
                  animate={{
                    opacity: step >= 1 + i ? 1 : 0.15,
                    x: step >= 1 + i ? 0 : 10,
                  }}
                  transition={{ type: "spring", stiffness: 220, damping: 20 }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-primary/30 bg-primary/[0.05] px-2 py-0.5 text-[10px] font-medium text-primary mr-1.5"
                >
                  <FileText className="w-3 h-3" /> {c}
                </motion.div>
              ),
            )}
          </div>
          <AnimatePresence>
            {step >= 3 && (
              <motion.span
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-3 inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary/80"
              >
                Cited draft
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>
      <Caption step={step} captions={captions} />
    </div>
  );
}

// ── Gate — a claim is routed to pass / flag / block ──────────────────────────
function GateDemo() {
  const captions = [
    "Every claim arrives at the gate.",
    "Verified support → pass.",
    "Uncertain → flag for human review.",
    "Unsupported → block. Nothing ships unverified.",
  ];
  const step = useLoop(captions.length);
  const lanes = [
    { icon: <Check className="w-3.5 h-3.5" />, label: "Pass", cls: "emerald", at: 1 },
    { icon: <Flag className="w-3.5 h-3.5" />, label: "Flag", cls: "amber", at: 2 },
    { icon: <X className="w-3.5 h-3.5" />, label: "Block", cls: "red", at: 3 },
  ];
  const color: Record<string, string> = {
    emerald: "border-emerald-500/40 bg-emerald-500/10 text-emerald-400",
    amber: "border-amber-400/40 bg-amber-400/10 text-amber-300",
    red: "border-red-500/40 bg-red-500/10 text-red-400",
  };
  return (
    <div>
      <div className={stageClass}>
        <div className="flex w-full max-w-md items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 text-[11px] text-foreground shadow-sm">
            <ShieldAlert className="w-4 h-4 text-primary" /> Claim
          </div>
          <ArrowRight className="w-4 h-4 text-muted-foreground" />
          <div className="space-y-2">
            {lanes.map((l) => (
              <motion.div
                key={l.label}
                initial={false}
                animate={{
                  opacity: step >= l.at ? 1 : 0.25,
                  scale: step === l.at ? 1.04 : 1,
                }}
                transition={{ type: "spring", stiffness: 240, damping: 18 }}
                className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                  step >= l.at ? color[l.cls] : "border-border bg-background text-muted-foreground"
                }`}
              >
                {l.icon} {l.label}
              </motion.div>
            ))}
          </div>
        </div>
      </div>
      <Caption step={step} captions={captions} />
    </div>
  );
}

// ── Verified Answer — final answer assembles its guarantees ───────────────────
function VerifiedAnswerDemo() {
  const captions = [
    "The verified answer is assembled.",
    "Each citation is marked verified…",
    "…a confidence score is attached…",
    "…with a full provenance trail. Ready to ship.",
  ];
  const step = useLoop(captions.length);
  const badges = [
    { icon: <Check className="w-3 h-3" />, label: "Verified citations", at: 1 },
    { icon: <CheckCircle2 className="w-3 h-3" />, label: "Confidence 0.94", at: 2 },
    { icon: <FileText className="w-3 h-3" />, label: "Provenance trail", at: 3 },
  ];
  return (
    <div>
      <div className={stageClass}>
        <div className="w-full max-w-sm rounded-lg border border-emerald-200 bg-emerald-50/40 p-4 shadow-sm">
          <div className="mb-3 flex items-center gap-1.5 text-emerald-700">
            <CheckCircle2 className="w-4 h-4" />
            <span className="text-[11px] font-medium">Verified answer</span>
          </div>
          <div className="space-y-1.5">
            <div className="h-1.5 rounded bg-emerald-200/70" />
            <div className="h-1.5 rounded bg-emerald-200/70 w-4/5" />
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {badges.map((b) => (
              <motion.span
                key={b.label}
                initial={false}
                animate={{
                  opacity: step >= b.at ? 1 : 0.2,
                  y: step >= b.at ? 0 : 4,
                }}
                transition={{ type: "spring", stiffness: 220, damping: 18 }}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2 py-0.5 text-[10px] font-medium text-foreground"
              >
                <span className="text-primary">{b.icon}</span> {b.label}
              </motion.span>
            ))}
          </div>
        </div>
      </div>
      <Caption step={step} captions={captions} />
    </div>
  );
}

function DemoBody({ k }: { k: PipelineKey }) {
  switch (k) {
    case "corpus":
      return <CorpusDemo />;
    case "legal-query":
      return <LegalQueryDemo />;
    case "orchestrator":
      return <OrchestratorDemo />;
    case "drafting":
      return <DraftingDemo />;
    case "gate":
      return <GateDemo />;
    case "verified-answer":
      return <VerifiedAnswerDemo />;
  }
}

export default function PipelineDemo({
  pipelineKey,
  onOpenChange,
}: {
  pipelineKey: PipelineKey | null;
  onOpenChange: (open: boolean) => void;
}) {
  if (!pipelineKey) return null;
  return (
    <DemoDialog
      open={pipelineKey !== null}
      onOpenChange={onOpenChange}
      icon={META[pipelineKey].icon}
      title={META[pipelineKey].title}
      blurb={META[pipelineKey].blurb}
    >
      <DemoBody k={pipelineKey} />
    </DemoDialog>
  );
}
