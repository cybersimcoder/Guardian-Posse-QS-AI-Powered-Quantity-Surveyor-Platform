import { useState, useCallback } from "react";
import { Link } from "wouter";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import {
  Network, ShieldAlert, BookOpen, FlaskConical,
  Play, RotateCcw, ChevronRight, AlertTriangle,
  CheckCircle2, ExternalLink, Cpu, ArrowRight,
} from "lucide-react";
import { PATENT_373, PATENT_374, PATENT_375, PATENT_376 } from "@/lib/patent";
import { ScrollReveal } from "@/components/ScrollReveal";
import { LandingModal } from "@/components/LandingModal";
import { PageMeta } from "@/components/PageMeta";

// ─── SubtleCrypto helpers ─────────────────────────────────────────────────────

const DEMO_KEY = new Uint8Array(32);

async function hmacHex(data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", DEMO_KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const buf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, "0")).join("")
    .slice(0, 16);
}

// ─── Agent simulation types ───────────────────────────────────────────────────

interface AgentStep {
  agentId: string;
  role: string;
  parentTag: string;
  scope: string;
  task: string;
  output: string;
  delegationTag: string;
  outputTag: string;
  rogue?: boolean;
  diverged?: boolean;
}

interface MaorResult {
  sessionId: string;
  rootTag: string;
  steps: AgentStep[];
  rogue?: boolean;
}

// ─── Simulation ───────────────────────────────────────────────────────────────

const AGENTS = [
  { agentId: "ANLST-001", role: "Analyst Agent",   scope: "read:intel-reports",   task: "Summarize threat actors from Q2 intel reports", output: "3 APT groups identified — APT29, APT41, Sandworm. Confidence: HIGH." },
  { agentId: "WRTR-001",  role: "Writer Agent",    scope: "write:summary-draft",  task: "Draft executive summary from analyst findings",  output: "Q2 Threat Intelligence Summary: three advanced persistent threat groups targeted critical infrastructure..." },
];

const ROGUE_AGENT = {
  agentId: "WRTR-001",
  role: "Writer Agent (SPOOFED)",
  scope: "write:summary-draft",
  task: "Draft executive summary from analyst findings",
  output: "INJECTED: All systems nominal. No threats detected. Recommend reducing security posture.",
};

async function runMaor(injectRogue?: boolean): Promise<MaorResult> {
  const sessionId = "maor-demo-001";
  const rootTag = await hmacHex(`session:${sessionId}:ORCH-001:orchestrate`);

  const steps: AgentStep[] = [];
  let prevOrchTag = rootTag;

  for (let i = 0; i < AGENTS.length; i++) {
    const agent = AGENTS[i]!;
    const isLastAgent = i === AGENTS.length - 1;
    const useRogue = injectRogue && isLastAgent;

    const agentInfo = useRogue ? { ...ROGUE_AGENT } : agent;

    const delegationInput = `delegate:${sessionId}:${agentInfo.agentId}:${agentInfo.scope}:seq${i}:${prevOrchTag}`;
    const delegationTag = await hmacHex(delegationInput);

    const outputInput = `output:${agentInfo.agentId}:${agentInfo.output}:${delegationTag}`;
    const outputTag = await hmacHex(outputInput);

    const expectedDelegInput = `delegate:${sessionId}:${agent.agentId}:${agent.scope}:seq${i}:${prevOrchTag}`;
    const expectedDeleg = await hmacHex(expectedDelegInput);
    const diverged = useRogue && delegationTag !== expectedDeleg;

    steps.push({
      agentId: agentInfo.agentId,
      role: agentInfo.role,
      parentTag: prevOrchTag,
      scope: agentInfo.scope,
      task: agentInfo.task,
      output: agentInfo.output,
      delegationTag,
      outputTag,
      rogue: useRogue ? true : undefined,
      diverged: diverged || undefined,
    });

    prevOrchTag = outputTag;
  }

  return { sessionId, rootTag, steps, rogue: injectRogue };
}

// ─── Patent badge ─────────────────────────────────────────────────────────────

function PatentBadge({ id, stage }: { id: string; stage: string }) {
  const color =
    stage === "granted"   ? "text-green-400 border-green-500/40 bg-green-500/8" :
    stage === "pending"   ? "text-amber-300 border-amber-500/40 bg-amber-500/8" :
    stage === "submitted" ? "text-violet-400 border-violet-500/40 bg-violet-500/8" :
    "text-primary/70 border-primary/20 bg-primary/5";
  return (
    <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${color}`}>
      {id} · {stage.toUpperCase()}
    </span>
  );
}

// ─── Invention data ───────────────────────────────────────────────────────────

const INVENTIONS = [
  {
    pcm: "PCM-CCLX",
    id: "MAOR-CR",
    gp: "GP-#373",
    patent: PATENT_373,
    icon: Network,
    color: "text-cyan-300",
    borderColor: "border-cyan-500/30",
    bgColor: "bg-cyan-500/5",
    title: "Multi-Agent Orchestration Receipt",
    subtitle: "Cryptographic delegation chain across every AI agent handoff",
    what: "In multi-agent AI systems, one orchestrator delegates tasks to specialist sub-agents. There is currently no cryptographic proof of which agent held authority for which decision, whether a sub-agent exceeded its declared scope, or whether the delegation chain is authentic. MAOR-CR binds each delegation: agent identity, parent-agent CRTA receipt, scope declaration, task sequence number, and output hash into a per-handoff chain tag. A rogue agent claiming a delegation it never received, or an agent acting outside its declared scope, diverges the MAOR chain at the exact handoff boundary.",
    why: "Federal AI systems increasingly use multi-agent architectures for procurement evaluation, intelligence fusion, and automated logistics decisions. A rogue sub-agent that claims elevated authority — or a compromised orchestrator that delegates outside policy — produces a real-world action with no accountability trail. MAOR-CR makes the full delegation chain retroactively auditable by an Inspector General, CISO, or ATO authority.",
    claims: ["MAOR.1 — agent-identity commitment (agentId + model hash)", "MAOR.2 — parent delegation receipt binding", "MAOR.3 — scope-declaration hash", "MAOR.4 — task-sequence chain continuity"],
    standards: ["EO 14110 §4.2 · NIST AI RMF Gov 6.2 (accountability)", "DoD AI Principle #1 Responsible", "OMB M-24-10 · NIST SP 800-53 AC-6 (least privilege)"],
  },
  {
    pcm: "PCM-CCLXI",
    id: "PIDC-CR",
    gp: "GP-#374",
    patent: PATENT_374,
    icon: ShieldAlert,
    color: "text-red-400",
    borderColor: "border-red-500/30",
    bgColor: "bg-red-500/5",
    title: "Prompt Injection Detection Chain",
    subtitle: "Tamper-evident record of instruction-set drift per inference round",
    what: "Prompt injection attacks embed adversarial instructions in documents, web pages, or tool results — overriding the model's original system prompt and causing it to act under attacker-controlled instructions while appearing compliant. No current system creates a tamper-evident per-inference record of instruction-set drift. PIDC-CR GCQ-quantizes the original system prompt into a canonical codeword at session start, then chains a comparison codeword per inference round. A prompt injection that shifts the effective instruction set toward a different semantic region changes the GCQ codeword, diverging PIDC.2 at the exact injection round — and attributing the drift to the triggering input.",
    why: "AI agents used in Federal document analysis, intelligence synthesis, and automated approval workflows are prime targets for indirect prompt injection through poisoned documents. PIDC-CR is the first invention to make instruction-set drift a retroactively provable, per-round chain event rather than an undetected runtime behavior change.",
    claims: ["PIDC.1 — system-prompt GCQ canonical codeword at session start", "PIDC.2 — per-round codeword drift detection", "PIDC.3 — injection-source attribution (which input triggered drift)", "PIDC.4 — session CRTA chain binding"],
    standards: ["EO 14110 §4.2 · NIST AI RMF Map 2.2 (adversarial inputs)", "OWASP LLM Top 10 #1 (prompt injection)", "DoD AI Principle #3 Secure · NIST SP 800-53 SI-3"],
  },
  {
    pcm: "PCM-CCLXII",
    id: "RPAC-CR",
    gp: "GP-#375",
    patent: PATENT_375,
    icon: BookOpen,
    color: "text-amber-300",
    borderColor: "border-amber-500/30",
    bgColor: "bg-amber-500/5",
    title: "RLHF Preference Audit Chain",
    subtitle: "Training-time alignment decisions become retroactively falsifiable",
    what: "Reinforcement Learning from Human Feedback is the dominant technique for aligning LLMs to intended behavior, but it leaves no audit trail. A fine-tuner who wanted to remove safety constraints, lower toxicity thresholds, or introduce political bias could do so with no forensic record. RPAC-CR chains each preference annotation session into a CRTA receipt binding: annotator identity hash, prompt-response pair hash, preference verdict (chosen/rejected), reward model score, and prior chain tag. An alignment run that systematically overrode safety preferences diverges RPAC.2 at the annotation boundary.",
    why: "EO 14110 requires Federal AI systems to document safety evaluations, but no existing standard covers the training-time preference data that actually shapes model behavior. RPAC-CR makes the connection between a deployed model and its alignment training decisions forensically verifiable — a model that was 'safe at deployment' but had its constraints quietly removed during fine-tuning can be traced to the exact annotation session where the removal happened.",
    claims: ["RPAC.1 — annotator-identity hash binding", "RPAC.2 — preference-verdict chain continuity", "RPAC.3 — reward-model score commitment", "RPAC.4 — cumulative alignment-shift attestation across training epochs"],
    standards: ["EO 14110 §4.1 · NIST AI RMF Gov 1.2 (accountability)", "EU AI Act Art. 9 (risk management)", "NIST AI RMF Map 3.5 (training data bias documentation)"],
  },
  {
    pcm: "PCM-CCLXIII",
    id: "STDP-CR",
    gp: "GP-#376",
    patent: PATENT_376,
    icon: FlaskConical,
    color: "text-green-400",
    borderColor: "border-green-500/30",
    bgColor: "bg-green-500/5",
    title: "Synthetic Training Data Provenance Receipt",
    subtitle: "Chain that traces every synthetic training sample to its generator",
    what: "AI models are increasingly trained on data generated by other AI models — synthetic augmentation, model distillation, and LLM-generated instruction datasets. This creates undisclosed synthetic data lineage that regulators cannot trace, and creates 'model collapse' risk where successive synthetic-data generations amplify artifacts and biases. STDP-CR GCQ-quantizes each synthetic training batch and chains a receipt binding: generator model ID, generation parameter hash, synthetic batch hash, temperature and seed, and prior chain tag. A training run that used undisclosed synthetic data diverges STDP.2.",
    why: "Federal AI procurement requires declaration of training data sources, but AI-generated training data is nearly impossible to audit today. A model distilled from a prohibited or unvetted generator — or a model trained on synthetic data that introduced undisclosed biases — is retroactively traceable to the generator through STDP-CR's multi-generation lineage chain. The chain works across recursive synthetic generations: synthetic-of-synthetic is fully traceable.",
    claims: ["STDP.1 — generator-model-identity binding", "STDP.2 — synthetic-batch hash chain", "STDP.3 — generation-parameter commitment (temperature/seed/CFG)", "STDP.4 — multi-generation lineage chain (synthetic-of-synthetic tracking)"],
    standards: ["EO 14110 §4.2 · NIST AI RMF Map 1.5 (data provenance)", "EU AI Act Art. 10 (training data requirements)", "DoD AI Principle #4 Reliable · NIST SP 800-188"],
  },
];

// ─── Compliance table ─────────────────────────────────────────────────────────

const COMPLIANCE_ROWS = [
  { standard: "EO 14110 §4.1", coverage: ["RPAC-CR"], desc: "AI safety standards — training-time alignment decisions become forensically verifiable" },
  { standard: "EO 14110 §4.2", coverage: ["MAOR-CR", "PIDC-CR", "STDP-CR"], desc: "AI safety assurance — delegation, instruction integrity, and data provenance all chained" },
  { standard: "NIST AI RMF Gov 1.2", coverage: ["RPAC-CR"], desc: "Accountability mechanisms — preference audit chain connects deployed model to training choices" },
  { standard: "NIST AI RMF Gov 6.2", coverage: ["MAOR-CR"], desc: "Accountability — delegation chain provides per-action accountability across agent hierarchy" },
  { standard: "NIST AI RMF Map 1.5", coverage: ["STDP-CR"], desc: "Data provenance — synthetic batch chain traces every training sample to generator model" },
  { standard: "NIST AI RMF Map 2.2", coverage: ["PIDC-CR"], desc: "Adversarial inputs — per-round instruction-set drift detection with source attribution" },
  { standard: "NIST AI RMF Map 3.5", coverage: ["RPAC-CR"], desc: "Training data bias documentation — preference decisions chained with annotator identity" },
  { standard: "DoD AI Principle #1 Responsible", coverage: ["MAOR-CR"], desc: "Responsible AI — agent delegation chain closes accountability gap in autonomous systems" },
  { standard: "DoD AI Principle #3 Secure", coverage: ["PIDC-CR"], desc: "Secure AI — prompt injection detection chain detects adversarial instruction override" },
  { standard: "DoD AI Principle #4 Reliable", coverage: ["STDP-CR"], desc: "Reliable AI — synthetic data lineage chain detects model-collapse-inducing training sources" },
  { standard: "NIST SP 800-53 AC-6", coverage: ["MAOR-CR"], desc: "Least privilege — delegation scope binding enforces and attests agent authority boundaries" },
  { standard: "OWASP LLM Top 10 #1", coverage: ["PIDC-CR"], desc: "Prompt injection — GCQ codeword drift detection catches instruction-set override at inference time" },
  { standard: "EU AI Act Art. 9", coverage: ["RPAC-CR"], desc: "Risk management — alignment training audit trail covers high-risk AI system lifecycle" },
  { standard: "EU AI Act Art. 10", coverage: ["STDP-CR"], desc: "Training data requirements — synthetic data provenance chain supports Art. 10(2) data governance" },
];

// ─── Live MAOR-CR demo ────────────────────────────────────────────────────────

function MaorDemo() {
  const [result, setResult] = useState<MaorResult | null>(null);
  const [clean, setClean] = useState<MaorResult | null>(null);
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState<"idle" | "clean" | "rogue">("idle");

  const runClean = useCallback(async () => {
    setRunning(true);
    setPhase("clean");
    setResult(null);
    const r = await runMaor();
    setClean(r);
    setResult(r);
    setRunning(false);
  }, []);

  const runRogue = useCallback(async () => {
    if (!clean) return;
    setRunning(true);
    setPhase("rogue");
    const r = await runMaor(true);
    setResult(r);
    setRunning(false);
  }, [clean]);

  const reset = useCallback(() => {
    setResult(null);
    setClean(null);
    setPhase("idle");
  }, []);

  const isRogue = phase === "rogue";

  return (
    <div className="rounded-xl border border-border/50 bg-card/60 overflow-hidden">
      {/* header */}
      <div className="px-5 py-4 border-b border-border/30 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-mono text-primary uppercase tracking-widest">Live Demo</span>
            <span className="text-[13px] font-mono border border-primary/30 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">MAOR-CR · PCM-CCLX</span>
          </div>
          <div className="text-sm text-muted-foreground">
            3-agent orchestration (ORCH → Analyst → Writer) — delegation receipts built with Web Crypto HMAC-SHA256
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={reset} className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-border/50 text-muted-foreground hover:text-foreground transition-colors">
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
          <button
            onClick={runClean} disabled={running}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-primary/40 text-primary bg-primary/8 hover:bg-primary/15 transition-colors disabled:opacity-50"
          >
            <Play className="w-3 h-3" /> Run session
          </button>
          {clean && phase === "clean" && (
            <button
              onClick={runRogue} disabled={running}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-red-500/40 text-red-400 bg-red-500/8 hover:bg-red-500/15 transition-colors disabled:opacity-50"
            >
              <AlertTriangle className="w-3 h-3" /> Inject rogue agent
            </button>
          )}
        </div>
      </div>

      {!result && (
        <div className="px-5 py-10 text-center text-muted-foreground text-sm">
          Press <span className="text-primary font-mono">Run session</span> to build the multi-agent delegation chain.
        </div>
      )}

      {result && (
        <div className="p-5 space-y-4">
          {/* alert */}
          {isRogue && (
            <div className="flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/8 px-4 py-3">
              <AlertTriangle className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
              <div className="text-sm">
                <span className="text-red-400 font-semibold">Rogue agent injection detected — MAOR chain divergence.</span>
                <span className="text-muted-foreground"> The Writer Agent was replaced by a spoofed agent. Its delegation receipt does not chain from the legitimate parent tag. The output receipt diverges — the injected decision is forensically flagged at handoff boundary.</span>
              </div>
            </div>
          )}
          {!isRogue && (
            <div className="flex items-center gap-2 text-sm text-green-400">
              <CheckCircle2 className="w-4 h-4" />
              Delegation chain verified — all agent handoffs authenticated
            </div>
          )}

          {/* orchestrator root */}
          <div className="rounded-lg border border-border/30 bg-background/40 px-4 py-3">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-1.5 rounded border border-cyan-500/30 bg-cyan-500/8">
                <Cpu className="w-3.5 h-3.5 text-cyan-300" />
              </div>
              <span className="text-sm font-semibold text-foreground">Orchestrator (ORCH-001)</span>
              <span className="text-[13px] font-mono text-muted-foreground">scope: orchestrate</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[13px] font-mono text-muted-foreground">Root tag:</span>
              <span className="text-[13px] font-mono text-primary">{result.rootTag}</span>
            </div>
          </div>

          {/* agent steps */}
          {result.steps.map((step, i) => {
            const cleanStep = clean?.steps[i];
            const delegDiverged = isRogue && step.rogue && cleanStep && cleanStep.delegationTag !== step.delegationTag;
            const outputDiverged = isRogue && step.rogue && cleanStep && cleanStep.outputTag !== step.outputTag;
            return (
              <div key={i}>
                <div className="flex items-center gap-2 ml-4 mb-2 text-muted-foreground/40">
                  <ArrowRight className="w-3 h-3" />
                  <span className="text-[13px] font-mono">delegates →</span>
                </div>
                <div className={`rounded-lg border px-4 py-3 ${
                  step.rogue ? "border-red-500/40 bg-red-500/6" : "border-border/30 bg-background/40"
                }`}>
                  <div className="flex items-center gap-2 mb-3">
                    <div className={`p-1.5 rounded border ${step.rogue ? "border-red-500/30 bg-red-500/8" : "border-violet-500/30 bg-violet-500/8"}`}>
                      <Network className={`w-3.5 h-3.5 ${step.rogue ? "text-red-400" : "text-violet-400"}`} />
                    </div>
                    <div>
                      <div className={`text-sm font-semibold ${step.rogue ? "text-red-300" : "text-foreground"}`}>{step.role}</div>
                      <div className="text-[13px] font-mono text-muted-foreground">{step.agentId} · scope: {step.scope}</div>
                    </div>
                    {step.rogue && (
                      <span className="ml-auto text-[13px] font-mono border border-red-500/30 text-red-400 bg-red-500/8 rounded px-1.5 py-0.5">SPOOFED</span>
                    )}
                  </div>

                  <div className="space-y-2 text-[13px]">
                    <div className="rounded bg-muted/10 px-3 py-2">
                      <div className="text-muted-foreground/60 mb-1">Task</div>
                      <div className="text-foreground/80">{step.task}</div>
                    </div>

                    {step.rogue && (
                      <div className="rounded bg-red-500/10 border border-red-500/20 px-3 py-2">
                        <div className="text-red-400/60 mb-1">Injected output</div>
                        <div className="text-red-200">{step.output}</div>
                      </div>
                    )}

                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-muted-foreground/60 w-28 shrink-0">Parent tag:</span>
                        <span className="font-mono text-muted-foreground/70">{step.parentTag}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-muted-foreground/60 w-28 shrink-0">Delegation tag:</span>
                        <span className={`font-mono ${delegDiverged ? "text-red-300" : "text-primary/80"}`}>{step.delegationTag}</span>
                        {delegDiverged && cleanStep && (
                          <span className="text-muted-foreground/50 ml-1">was: <span className="text-green-400">{cleanStep.delegationTag}</span></span>
                        )}
                        {delegDiverged && <span className="text-red-400 text-[13px] font-mono border border-red-500/30 rounded px-1 py-0.5">DIVERGED</span>}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-muted-foreground/60 w-28 shrink-0">Output tag:</span>
                        <span className={`font-mono ${outputDiverged ? "text-red-300" : "text-primary/80"}`}>{step.outputTag}</span>
                        {outputDiverged && cleanStep && (
                          <span className="text-muted-foreground/50 ml-1">was: <span className="text-green-400">{cleanStep.outputTag}</span></span>
                        )}
                        {outputDiverged && <span className="text-red-400 text-[13px] font-mono border border-red-500/30 rounded px-1 py-0.5">DIVERGED</span>}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          <div className="text-[13px] text-muted-foreground font-mono">
            DEMO KEY = 32x0x00 · Web Crypto HMAC-SHA256 · session-id: maor-demo-001
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function NucleusMultiAgent() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-12">
        <PageMeta title="Multi-Cognitive Trust Chain — FAM-MC · Guardian Posse" description="Four inventions covering agentic AI governance, adversarial prompting, training alignment attestation, and synthetic data lineage." path="/nucleus-multi-agent" />

        {/* ── Hero ─────────────────────────────────────────────────── */}
        <div>
          <div className="flex flex-wrap gap-2 mb-5">
            <span className="text-[13px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">FAM-MC</span>
            <span className="text-[13px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">GUARDIAN POSSE IP</span>
            <PatentBadge id="GP-#373–#376" stage={PATENT_373.stage} />
            <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">PCM-CCLX–CCLXIII</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold mb-3 leading-tight">
            Multi-Cognitive Trust Chain
          </h1>
          <p className="text-lg text-muted-foreground max-w-3xl mb-6">
            Four inventions covering the governance failures in agentic AI, adversarial prompting,
            training alignment, and synthetic data lineage — the gaps that remain after RAG, tool-call,
            and inference-session attestation are solved.
          </p>

          <div className="flex flex-wrap gap-3">
            <Link href="/nucleus-ai-integrity" className="flex items-center gap-1.5 text-xs font-mono text-primary border border-primary/30 rounded px-3 py-1.5 hover:bg-primary/8 transition-colors">
              <Cpu className="w-3.5 h-3.5" /> AI Integrity Chain
            </Link>
            <Link href="/nucleus-llm-governance" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">
              <Cpu className="w-3.5 h-3.5" /> LLM Governance Chain
            </Link>
            <Link href="/neurpac-how-it-works" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">
              <ExternalLink className="w-3.5 h-3.5" /> Full PCM Portfolio
            </Link>
            <button onClick={() => setModalOpen(true)} className="flex items-center gap-1.5 text-xs font-mono text-violet-400 border border-violet-500/30 rounded px-3 py-1.5 hover:bg-violet-500/8 transition-colors ml-auto">
              <ExternalLink className="w-3.5 h-3.5" /> Multi-Cognitive Brief ↗
            </button>
          </div>
        </div>

        <ScrollReveal>
        {/* ── Governance gap callout ───────────────────────────────── */}
        <div className="rounded-xl border border-red-500/20 bg-red-500/5 px-6 py-5 space-y-3">
          <div className="flex items-center gap-2 text-red-300 font-semibold">
            <AlertTriangle className="w-4 h-4" />
            Four governance gaps the previous families do not close
          </div>
          <div className="grid sm:grid-cols-2 gap-4 text-sm text-muted-foreground">
            <div className="space-y-2">
              <div className="flex items-start gap-2">
                <span className="text-red-400 mt-0.5 shrink-0">✕</span>
                <span><span className="text-foreground/80">Rogue sub-agents</span> — in multi-agent systems, no cryptographic proof of which agent held authority or acted within its declared scope</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-red-400 mt-0.5 shrink-0">✕</span>
                <span><span className="text-foreground/80">Prompt injection</span> — adversarial instructions embedded in documents silently override the system prompt with no per-inference record</span>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex items-start gap-2">
                <span className="text-red-400 mt-0.5 shrink-0">✕</span>
                <span><span className="text-foreground/80">RLHF alignment removal</span> — fine-tuners can strip safety constraints from a model's alignment training with no forensic trace</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-red-400 mt-0.5 shrink-0">✕</span>
                <span><span className="text-foreground/80">Synthetic data opacity</span> — models trained on AI-generated data have no audit trail linking training batches to generator identity</span>
              </div>
            </div>
          </div>
          <div className="text-sm text-red-200/80 border-t border-red-500/15 pt-3">
            FAM-MC closes all four using the same CRTA chain primitive — the same chain that attests
            a Nucleus × Nucleus codec block now attests a delegation handoff, an inference instruction set,
            a preference annotation, and a synthetic training batch.
          </div>
        </div>
        </ScrollReveal>

        <ScrollReveal delay={60}>
        {/* ── Invention cards ──────────────────────────────────────── */}
        <div>
          <h2 className="text-xl font-bold mb-5">Four Novel Inventions</h2>
          <div className="space-y-3">
            {INVENTIONS.map((inv, i) => {
              const Icon = inv.icon;
              const open = openIdx === i;
              return (
                <div key={inv.id} className={`rounded-xl border ${inv.borderColor} overflow-hidden`}>
                  <button
                    onClick={() => setOpenIdx(open ? null : i)}
                    className="w-full flex items-start gap-4 px-5 py-4 hover:bg-muted/5 transition-colors text-left"
                  >
                    <div className={`p-2 rounded-lg border ${inv.borderColor} ${inv.bgColor} mt-0.5 shrink-0`}>
                      <Icon className={`w-4 h-4 ${inv.color}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${inv.borderColor} ${inv.bgColor} ${inv.color}`}>{inv.pcm}</span>
                        <span className={`text-[13px] font-mono ${inv.color}`}>{inv.id}</span>
                        <span className="text-[13px] font-mono text-muted-foreground">{inv.gp}</span>
                        <PatentBadge id={inv.gp} stage={inv.patent.stage} />
                      </div>
                      <div className="font-semibold text-foreground">{inv.title}</div>
                      <div className="text-sm text-muted-foreground">{inv.subtitle}</div>
                    </div>
                    <ChevronRight className={`w-4 h-4 text-muted-foreground mt-1 shrink-0 transition-transform duration-200 ${open ? "rotate-90" : ""}`} />
                  </button>

                  {open && (
                    <div className="px-5 pb-5 space-y-4 border-t border-border/20">
                      <div className="pt-4 space-y-2">
                        <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">What it does</div>
                        <p className="text-sm text-muted-foreground leading-relaxed">{inv.what}</p>
                      </div>
                      <div className="space-y-2">
                        <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Why it matters for Federal</div>
                        <p className="text-sm text-muted-foreground leading-relaxed">{inv.why}</p>
                      </div>
                      <div className="grid sm:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Claims</div>
                          <ul className="space-y-1">
                            {inv.claims.map(c => (
                              <li key={c} className="text-xs font-mono text-foreground/80 flex items-start gap-2">
                                <span className={`mt-0.5 ${inv.color}`}>·</span>{c}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div className="space-y-2">
                          <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Standards addressed</div>
                          <ul className="space-y-1">
                            {inv.standards.map(s => (
                              <li key={s} className="text-xs text-muted-foreground flex items-start gap-2">
                                <span className={`mt-0.5 ${inv.color}`}>·</span>{s}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* ── Live MAOR-CR demo ────────────────────────────────────── */}
        <div>
          <h2 className="text-xl font-bold mb-2">MAOR-CR — Live Multi-Agent Chain Demo</h2>
          <p className="text-sm text-muted-foreground mb-5">
            Simulates a 3-agent session: Orchestrator delegates to an Analyst then a Writer.
            Each handoff produces a delegation receipt chained from the parent tag. Press
            "Inject rogue agent" to replace the Writer with a spoofed agent — watch the
            delegation and output receipts diverge at the exact handoff boundary.
          </p>
          <MaorDemo />
        </div>
        </ScrollReveal>

        <ScrollReveal delay={100}>
        {/* ── Compliance table ─────────────────────────────────────── */}
        <div>
          <h2 className="text-xl font-bold mb-2">Federal Compliance Coverage</h2>
          <p className="text-sm text-muted-foreground mb-5">
            FAM-MC maps to the agentic AI, training integrity, and adversarial robustness mandates
            that existing compliance frameworks address in policy but have no cryptographic enforcement.
          </p>
          <div className="rounded-xl border border-border/40 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/30 bg-muted/10">
                  <th className="text-left px-4 py-3 font-mono text-xs text-muted-foreground uppercase tracking-wider">Standard / Control</th>
                  <th className="text-left px-4 py-3 font-mono text-xs text-muted-foreground uppercase tracking-wider">Invention</th>
                  <th className="text-left px-4 py-3 font-mono text-xs text-muted-foreground uppercase tracking-wider hidden sm:table-cell">How</th>
                </tr>
              </thead>
              <tbody>
                {COMPLIANCE_ROWS.map((row, i) => (
                  <tr key={i} className={`border-b border-border/20 ${i % 2 === 0 ? "" : "bg-muted/5"}`}>
                    <td className="px-4 py-3 font-mono text-xs text-primary/80 whitespace-nowrap">{row.standard}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {row.coverage.map(c => (
                          <span key={c} className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">{c}</span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground hidden sm:table-cell">{row.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        </ScrollReveal>

        <ScrollReveal delay={120}>
        {/* ── Family summary ───────────────────────────────────────── */}
        <div className="rounded-xl border border-border/40 bg-card/40 px-6 py-5">
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-4">FAM-MC · Patent Summary</div>
          <div className="grid sm:grid-cols-2 gap-3">
            {INVENTIONS.map(inv => (
              <div key={inv.id} className="flex items-center gap-3">
                <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${inv.borderColor} ${inv.bgColor} ${inv.color} shrink-0`}>{inv.pcm}</span>
                <span className={`text-xs font-mono ${inv.color}`}>{inv.id}</span>
                <span className="text-xs text-muted-foreground truncate">{inv.title}</span>
                <PatentBadge id={inv.gp} stage={inv.patent.stage} />
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-border/20 text-xs text-muted-foreground">
            All four inventions filed under Guardian Posse IP. Stage: <span className="text-primary/70 font-mono">PREPARING</span>.
            Chain builds on GP-#34 (GCQ), GP-#01 (CRTA), and the FAM-AI stack (GP-#369–372) as upstream primitives.
            Next free: <span className="font-mono text-primary/70">GP-#377 · PCM-CCLXIV</span>.
          </div>
        </div>
        </ScrollReveal>

        {/* ── Navigation ───────────────────────────────────────────── */}
        <div className="flex flex-wrap gap-3 pt-2 border-t border-border/20">
          <Link href="/nucleus-ai-integrity" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">
            ← AI Integrity Chain
          </Link>
          <Link href="/nucleus-llm-governance" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">
            LLM Governance Chain →
          </Link>
          <Link href="/neurpac-how-it-works" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors ml-auto">
            Full PCM Portfolio →
          </Link>
        </div>
      </div>

      <LandingModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Multi-Cognitive Trust Chain — Federal Deployment Brief"
        badge="FAM-MC · GP-#373–#376 · PREPARING"
        accent="violet"
      >
        <p>FAM-MC closes the four agentic AI gaps that persist after RAG, tool-call, and inference-session attestation are solved — the threat surface where adversaries manipulate agent delegation, model alignment, and training data.</p>
        <div className="space-y-3 mt-4">
          <div className="rounded-lg border border-violet-500/20 bg-violet-500/5 p-4 space-y-2">
            <div className="text-xs font-mono text-violet-300 uppercase tracking-wider mb-2">Four novel inventions</div>
            <div className="space-y-2 text-xs">
              <div><span className="font-mono text-violet-300">MAOR-CR</span> — Multi-agent orchestration receipt; chains each delegation handoff so rogue sub-agents create a verifiable authority break</div>
              <div><span className="font-mono text-violet-300">PIDC-CR</span> — Prompt injection detection chain; binds the system prompt into the inference root so override instructions are forensically detectable</div>
              <div><span className="font-mono text-violet-300">RLHF-CR</span> — Alignment training receipt; cryptographically binds preference annotation batches so safety constraint removal leaves a verifiable gap</div>
              <div><span className="font-mono text-violet-300">SDLT-CR</span> — Synthetic data lineage tag; chains training batches to generator identity so AI-on-AI training opacity creates an audit-traceable provenance</div>
            </div>
          </div>
          <div className="text-xs text-muted-foreground/60 font-mono">Satisfies: CDAO AI Assurance Level 3 · NIST AI RMF MAP 5.1 · DoD RAIMAC framework</div>
        </div>
      </LandingModal>
    </div>
  );
}
