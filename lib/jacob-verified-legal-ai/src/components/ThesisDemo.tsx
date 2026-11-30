import { motion, AnimatePresence } from "framer-motion";
import {
  ShieldCheck,
  Scale,
  FileSearch,
  PenLine,
  Lock,
  Check,
  Database,
  FileText,
  ArrowRight,
} from "lucide-react";
import { useLoop, Caption, stageClass, DemoDialog } from "@/components/demo/demo-kit";

export type ThesisKey = "zero-trust" | "primary-authority" | "math-certainty";

const META: Record<
  ThesisKey,
  { title: string; icon: React.ReactNode; blurb: string }
> = {
  "zero-trust": {
    title: "Zero Trust Drafting",
    icon: <ShieldCheck className="w-5 h-5" />,
    blurb:
      "The agent that writes the brief is never allowed to bless its own work. A separate, adversarial system has to independently approve every claim.",
  },
  "primary-authority": {
    title: "Primary Authority",
    icon: <Scale className="w-5 h-5" />,
    blurb:
      "Nothing rests on the model's memory. Answers are grounded in statutes, case law, and regulations pulled from a full-text and vector index.",
  },
  "math-certainty": {
    title: "Mathematical Certainty for Law",
    icon: <FileSearch className="w-5 h-5" />,
    blurb:
      "A legal proposition is treated like an engineering calculation: it is not accepted until each step is derived from authority and proved out.",
  },
};

// ── Zero Trust — drafter tries to self-approve, is blocked, verifier signs off ─
function ZeroTrustDemo() {
  const captions = [
    "The drafting agent writes the brief.",
    "It tries to approve its own citations…",
    "Denied — an author can't grade its own work.",
    "An independent verifier signs off instead.",
  ];
  const step = useLoop(captions.length);
  return (
    <div>
      <div className={stageClass}>
        <div className="flex w-full max-w-md items-center justify-between gap-4">
          <div className="flex-1 rounded-lg border border-border bg-background p-3 shadow-sm">
            <div className="mb-2 flex items-center gap-1.5 text-primary">
              <PenLine className="w-4 h-4" />
              <span className="text-[11px] font-medium text-foreground">
                Drafting agent
              </span>
            </div>
            <div className="space-y-1.5">
              <div className="h-1.5 rounded bg-border" />
              <div className="h-1.5 rounded bg-border w-5/6" />
              <div className="h-1.5 rounded bg-border w-2/3" />
            </div>
            <AnimatePresence>
              {step === 2 && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  className="mt-3 inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-medium text-red-700"
                >
                  <Lock className="w-3 h-3" /> Self-approval blocked
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          <motion.div
            animate={{ opacity: step >= 1 ? 1 : 0.3 }}
            className="text-muted-foreground"
          >
            <ArrowRight className="w-4 h-4" />
          </motion.div>

          <div
            className={`flex-1 rounded-lg border p-3 transition-colors ${
              step >= 3
                ? "border-emerald-300 bg-emerald-50/60"
                : "border-border bg-background shadow-sm"
            }`}
          >
            <div className="mb-2 flex items-center gap-1.5">
              <ShieldCheck
                className={`w-4 h-4 ${step >= 3 ? "text-emerald-600" : "text-primary"}`}
              />
              <span className="text-[11px] font-medium text-foreground">
                Independent verifier
              </span>
            </div>
            <div className="min-h-[2.5rem]">
              <AnimatePresence>
                {step >= 3 ? (
                  <motion.span
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700"
                  >
                    <Check className="w-3 h-3" /> Approved
                  </motion.span>
                ) : (
                  <span className="text-[10px] text-muted-foreground">
                    Awaiting review…
                  </span>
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

// ── Primary Authority — query hits the index, grounded sources come back ──────
function PrimaryAuthorityDemo() {
  const sources = [
    { label: "Statute", ref: "Cal. Bus. & Prof. § 16600" },
    { label: "Case law", ref: "Edwards v. Arthur Andersen" },
    { label: "Regulation", ref: "16 C.F.R. § 910" },
  ];
  const captions = [
    "A legal question enters the engine.",
    "It is matched against the authority index…",
    "…full-text and vector retrieval run together.",
    "Grounded primary sources come back to anchor the answer.",
  ];
  const step = useLoop(captions.length);
  const shown = step >= 3 ? 3 : step >= 2 ? 2 : step >= 1 ? 1 : 0;
  return (
    <div>
      <div className={stageClass}>
        <div className="w-full max-w-md">
          <div className="mb-4 flex items-center justify-center gap-2">
            <div className="rounded-md border border-border bg-background px-2.5 py-1 text-[11px] text-foreground shadow-sm">
              "Is this clause enforceable?"
            </div>
            <ArrowRight className="w-4 h-4 text-muted-foreground" />
            <div className="flex items-center gap-1.5 rounded-md border border-primary/30 bg-primary/[0.06] px-2.5 py-1 text-[11px] font-medium text-primary">
              <Database className="w-3.5 h-3.5" /> Authority index
            </div>
          </div>
          <div className="space-y-2">
            {sources.map((s, i) => (
              <motion.div
                key={s.ref}
                initial={false}
                animate={{
                  opacity: i < shown ? 1 : 0.25,
                  x: i < shown ? 0 : -8,
                }}
                transition={{ type: "spring", stiffness: 220, damping: 20 }}
                className="flex items-center gap-2 rounded-md border border-border bg-background px-3 py-1.5 shadow-sm"
              >
                <FileText className="w-3.5 h-3.5 text-primary shrink-0" />
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground w-20 shrink-0">
                  {s.label}
                </span>
                <span className="text-[11px] text-foreground truncate">
                  {s.ref}
                </span>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
      <Caption step={step} captions={captions} />
    </div>
  );
}

// ── Math Certainty — a proposition is proved step-by-step to a QED ────────────
function MathCertaintyDemo() {
  const lines = [
    "Claim: the clause is void.",
    "∵ § 16600 voids restraints on trade.",
    "∵ Edwards rejects the narrow exception.",
  ];
  const captions = [
    "A legal proposition is asserted.",
    "Each step must derive from authority…",
    "…no leaps, no guessed holdings.",
    "Only when the chain closes is it proved.",
  ];
  const step = useLoop(captions.length);
  const shown = step >= 2 ? 3 : step + 1;
  const proved = step >= 3;
  return (
    <div>
      <div className={stageClass}>
        <div className="w-full max-w-sm rounded-lg border border-border bg-background p-4 font-mono shadow-sm">
          <div className="space-y-1.5">
            {lines.map((l, i) => (
              <motion.div
                key={i}
                initial={false}
                animate={{ opacity: i < shown ? 1 : 0.2 }}
                transition={{ duration: 0.3 }}
                className={`text-[11px] ${
                  i === 0 ? "text-foreground" : "text-muted-foreground"
                }`}
              >
                {l}
              </motion.div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-end">
            <AnimatePresence>
              {proved && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.6 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ type: "spring", stiffness: 240, damping: 14 }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700"
                >
                  <Check className="w-3 h-3" /> Proved ∎
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
      <Caption step={step} captions={captions} />
    </div>
  );
}

function DemoBody({ k }: { k: ThesisKey }) {
  switch (k) {
    case "zero-trust":
      return <ZeroTrustDemo />;
    case "primary-authority":
      return <PrimaryAuthorityDemo />;
    case "math-certainty":
      return <MathCertaintyDemo />;
  }
}

export default function ThesisDemo({
  thesisKey,
  onOpenChange,
}: {
  thesisKey: ThesisKey | null;
  onOpenChange: (open: boolean) => void;
}) {
  if (!thesisKey) return null;
  return (
    <DemoDialog
      open={thesisKey !== null}
      onOpenChange={onOpenChange}
      icon={META[thesisKey].icon}
      title={META[thesisKey].title}
      blurb={META[thesisKey].blurb}
    >
      <DemoBody k={thesisKey} />
    </DemoDialog>
  );
}
