import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  History,
  GitCompare,
  Fingerprint,
  Check,
  X,
  FileText,
  ShieldAlert,
  UserRound,
  ArrowRight,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

export type SubsystemKey =
  | "citation-verifier"
  | "good-law"
  | "adversarial"
  | "provenance";

const META: Record<
  SubsystemKey,
  { title: string; icon: React.ReactNode; blurb: string }
> = {
  "citation-verifier": {
    title: "Citation-Verifier Agent",
    icon: <Search className="w-5 h-5" />,
    blurb:
      "Every cite is resolved to a real source and checked against the proposition it is offered for. Invented or misquoted authority never makes it through.",
  },
  "good-law": {
    title: "Citator / Good-Law Check",
    icon: <History className="w-5 h-5" />,
    blurb:
      "Each authority is run through its subsequent history. Anything overruled, reversed, or superseded is flagged before it can be relied on.",
  },
  adversarial: {
    title: "Adversarial Reviewer",
    icon: <GitCompare className="w-5 h-5" />,
    blurb:
      "A red-team agent attacks the reasoning — jurisdiction fit, holding versus dicta — and actively hunts for the counter-authority you missed.",
  },
  provenance: {
    title: "Provenance & Confidence",
    icon: <Fingerprint className="w-5 h-5" />,
    blurb:
      "Every finding carries an explicit source trail and a confidence score. Anything below threshold is escalated to a human, not shipped.",
  },
};

// Loops through `steps` stages on a fixed cadence, restarting whenever the demo
// is (re)mounted so each open of the dialog plays from the top.
function useLoop(steps: number, interval = 1700) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((p) => (p + 1) % steps), interval);
    return () => clearInterval(t);
  }, [steps, interval]);
  return i;
}

function Caption({ step, captions }: { step: number; captions: string[] }) {
  return (
    <div className="mt-6 min-h-[3rem] flex flex-col items-center gap-3">
      <AnimatePresence mode="wait">
        <motion.p
          key={step}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.35 }}
          className="text-sm text-muted-foreground text-center max-w-md"
        >
          {captions[step]}
        </motion.p>
      </AnimatePresence>
      <div className="flex items-center gap-1.5">
        {captions.map((_, i) => (
          <span
            key={i}
            className={`h-1.5 rounded-full transition-all duration-300 ${
              i === step ? "w-5 bg-primary" : "w-1.5 bg-border"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

const stageClass =
  "relative h-[220px] rounded-xl border border-border bg-secondary/30 overflow-hidden flex items-center justify-center px-6";

// ── 1. Citation-Verifier — a fabricated cite travels to the source and fails ──
function CitationDemo() {
  const captions = [
    "A draft answer cites an authority.",
    "The agent resolves the citation to a real source…",
    "…and checks whether the source actually says it.",
    "No such holding. The fabricated cite is rejected.",
  ];
  const step = useLoop(captions.length);
  const left = ["6%", "30%", "52%", "52%"][step];
  const failed = step >= 3;
  return (
    <div>
      <div className={stageClass}>
        <div className="absolute left-6 top-1/2 -translate-y-1/2 w-32 rounded-lg border border-border bg-background p-3 shadow-sm">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">
            Draft claim
          </p>
          <p className="text-xs text-foreground leading-snug">
            "Settled by the Court."
          </p>
        </div>

        <div className="absolute right-6 top-1/2 -translate-y-1/2 w-32 rounded-lg border border-border bg-background p-3 shadow-sm">
          <div className="flex items-center gap-1.5 mb-1 text-muted-foreground">
            <FileText className="w-3 h-3" />
            <span className="text-[10px] uppercase tracking-wide">Source</span>
          </div>
          <div className="space-y-1">
            <div className="h-1.5 rounded bg-border" />
            <div className="h-1.5 rounded bg-border w-3/4" />
            <div className="h-1.5 rounded bg-border w-1/2" />
          </div>
        </div>

        <motion.div
          className={`absolute top-1/2 z-10 -translate-y-1/2 rounded-md border px-2.5 py-1.5 text-[11px] font-medium shadow-sm ${
            failed
              ? "border-red-300 bg-red-50 text-red-700"
              : "border-primary/40 bg-background text-foreground"
          }`}
          animate={{ left }}
          transition={{ type: "spring", stiffness: 120, damping: 18 }}
        >
          Smith v. Jones, 999 U.S. 1
        </motion.div>

        <AnimatePresence>
          {failed && (
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 16 }}
              className="absolute right-10 top-8 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-red-600 text-white shadow-md"
            >
              <X className="w-4 h-4" />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <Caption step={step} captions={captions} />
    </div>
  );
}

// ── 2. Good-Law Check — a once-good case is stamped overruled ──────────────────
function GoodLawDemo() {
  const captions = [
    "An authority is offered as settled law.",
    "The citator walks its full subsequent history…",
    "A later decision overruled it.",
    "Flagged as no-longer-good-law before it is relied on.",
  ];
  const step = useLoop(captions.length);
  const overruled = step >= 2;
  return (
    <div>
      <div className={stageClass}>
        <div className="relative w-64 rounded-lg border border-border bg-background p-4 shadow-sm">
          <p className="text-sm font-serif font-medium text-foreground">
            Hollis v. Carter
          </p>
          <p className="text-xs text-muted-foreground mb-3">410 U.S. 113</p>

          <AnimatePresence mode="wait">
            <motion.span
              key={overruled ? "bad" : "good"}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.3 }}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                overruled
                  ? "bg-red-50 text-red-700 border border-red-200"
                  : "bg-emerald-50 text-emerald-700 border border-emerald-200"
              }`}
            >
              {overruled ? (
                <>
                  <ShieldAlert className="w-3 h-3" /> No longer good law
                </>
              ) : step === 1 ? (
                <>
                  <History className="w-3 h-3" /> Checking history…
                </>
              ) : (
                <>
                  <Check className="w-3 h-3" /> Good law
                </>
              )}
            </motion.span>
          </AnimatePresence>

          <AnimatePresence>
            {overruled && (
              <motion.div
                initial={{ scale: 1.6, opacity: 0, rotate: -18 }}
                animate={{ scale: 1, opacity: 1, rotate: -12 }}
                exit={{ opacity: 0 }}
                transition={{ type: "spring", stiffness: 200, damping: 14 }}
                className="absolute -right-3 top-2 rounded border-2 border-red-500 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-red-600"
              >
                Overruled
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      <Caption step={step} captions={captions} />
    </div>
  );
}

// ── 3. Adversarial Reviewer — red-team probes until counter-authority surfaces ─
function AdversarialDemo() {
  const captions = [
    "The reasoning is handed to a red-team agent.",
    "It probes the weak points: jurisdiction fit.",
    "Then holding versus dicta.",
    "Counter-authority found — the argument is flagged.",
  ];
  const step = useLoop(captions.length);
  const probes = ["Jurisdiction fit?", "Holding vs dicta?"];
  return (
    <div>
      <div className={stageClass}>
        <div className="flex w-full max-w-md items-stretch justify-between gap-4">
          <div className="flex-1 rounded-lg border border-border bg-background p-3 shadow-sm">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-2">
              Argument
            </p>
            <div className="space-y-1.5">
              <div className="h-1.5 rounded bg-border" />
              <div className="h-1.5 rounded bg-border w-5/6" />
              <div className="h-1.5 rounded bg-border w-2/3" />
            </div>
            <AnimatePresence>
              {step >= 3 && (
                <motion.span
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-3 inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700"
                >
                  <ShieldAlert className="w-3 h-3" /> Flagged
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          <div className="flex items-center text-muted-foreground">
            <ArrowRight className="w-4 h-4" />
          </div>

          <div className="flex-1 rounded-lg border border-primary/30 bg-primary/[0.04] p-3">
            <p className="text-[10px] uppercase tracking-wide text-primary mb-2">
              Red team
            </p>
            <div className="min-h-[3.5rem]">
              <AnimatePresence mode="wait">
                {step >= 1 && step <= 2 && (
                  <motion.div
                    key={step}
                    initial={{ opacity: 0, x: 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -8 }}
                    transition={{ duration: 0.3 }}
                    className="rounded-md border border-border bg-background px-2 py-1 text-[11px] text-foreground"
                  >
                    {probes[step - 1]}
                  </motion.div>
                )}
                {step >= 3 && (
                  <motion.div
                    key="counter"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ type: "spring", stiffness: 220, damping: 16 }}
                    className="rounded-md border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-medium text-red-700"
                  >
                    Counter-authority found
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
      <Caption step={step} captions={captions} />
    </div>
  );
}

// ── 4. Provenance & Confidence — trail builds, low score escalates to a human ──
function ProvenanceDemo() {
  const captions = [
    "Each finding is pinned to its sources.",
    "The source trail is assembled, node by node.",
    "A confidence score is computed from the evidence.",
    "Below threshold — escalated to a human reviewer.",
  ];
  const step = useLoop(captions.length);
  const nodes = step + 1 > 3 ? 3 : step + 1;
  const confidence = [0, 0, 62, 62][step];
  const escalate = step >= 3;
  return (
    <div>
      <div className={stageClass}>
        <div className="w-full max-w-sm">
          <div className="mb-5 flex items-center justify-between">
            {[0, 1, 2].map((n) => (
              <div key={n} className="flex flex-1 items-center">
                <motion.div
                  initial={false}
                  animate={{
                    scale: n < nodes ? 1 : 0.7,
                    opacity: n < nodes ? 1 : 0.3,
                  }}
                  transition={{ type: "spring", stiffness: 240, damping: 16 }}
                  className={`flex h-8 w-8 items-center justify-center rounded-full border text-[10px] ${
                    n < nodes
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-border bg-background text-muted-foreground"
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                </motion.div>
                {n < 2 && (
                  <div className="relative mx-1 h-0.5 flex-1 rounded bg-border">
                    <motion.div
                      initial={false}
                      animate={{ scaleX: n < nodes - 1 ? 1 : 0 }}
                      transition={{ duration: 0.4 }}
                      style={{ originX: 0 }}
                      className="absolute inset-0 rounded bg-primary/50"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="text-muted-foreground">Confidence</span>
            <span className="font-medium text-foreground">{confidence}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-border">
            <motion.div
              initial={false}
              animate={{ width: `${confidence}%` }}
              transition={{ duration: 0.6 }}
              className={`h-full rounded-full ${
                escalate ? "bg-amber-500" : "bg-primary"
              }`}
            />
          </div>

          <AnimatePresence>
            {escalate && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-700"
              >
                <UserRound className="w-3 h-3" /> Escalated to human reviewer
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      <Caption step={step} captions={captions} />
    </div>
  );
}

function DemoBody({ agentKey }: { agentKey: SubsystemKey }) {
  switch (agentKey) {
    case "citation-verifier":
      return <CitationDemo />;
    case "good-law":
      return <GoodLawDemo />;
    case "adversarial":
      return <AdversarialDemo />;
    case "provenance":
      return <ProvenanceDemo />;
  }
}

export default function SubsystemDemo({
  agentKey,
  onOpenChange,
}: {
  agentKey: SubsystemKey | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={agentKey !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        {agentKey && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2.5 font-serif">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  {META[agentKey].icon}
                </span>
                {META[agentKey].title}
              </DialogTitle>
              <DialogDescription className="text-left">
                {META[agentKey].blurb}
              </DialogDescription>
            </DialogHeader>
            <div className="mt-2">
              <DemoBody agentKey={agentKey} />
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
