import { useState, useCallback, useRef } from "react";
import { Link } from "wouter";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import {
  Shield, Database, Activity, Eye, Play, RotateCcw,
  ChevronRight, AlertTriangle, CheckCircle2, ExternalLink, Cpu,
} from "lucide-react";
import { PATENT_369, PATENT_370, PATENT_371, PATENT_372 } from "@/lib/patent";
import { ScrollReveal } from "@/components/ScrollReveal";
import { LandingModal } from "@/components/LandingModal";
import { PageMeta } from "@/components/PageMeta";
import { GpAiBrandBar } from "@/components/GpAiBrandBar";

// ─── Types ────────────────────────────────────────────────────────────────────

interface CwprResult {
  chunks: { text: string; hash: string; tampered?: boolean }[];
  branches: string[];
  merkleRoot: string;
  crtaTag: string;
  durationMs: number;
  tampered?: number;
}

// ─── SubtleCrypto helpers ─────────────────────────────────────────────────────

async function sha256hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, "0")).join("")
    .slice(0, 16);
}

async function sha256pair(a: string, b: string): Promise<string> {
  return sha256hex(a + b);
}

const DEMO_KEY_BYTES = new Uint8Array(32);

async function hmacHex(data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", DEMO_KEY_BYTES, { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const buf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, "0")).join("")
    .slice(0, 16);
}

// ─── RAG chunks ───────────────────────────────────────────────────────────────

const BASE_CHUNKS = [
  "EO 14110 §4.2 requires Federal agencies to evaluate AI safety and security risks before deployment of dual-use foundation models.",
  "NIST AI RMF Map 1.6: teams must document the context of use, including data provenance, for AI systems handling sensitive information.",
  "FedRAMP Rev5 SI-7(6): information systems shall verify the integrity of security-relevant software, firmware, and information using approved cryptographic mechanisms.",
  "ICD 503 §4.2: intelligence community organizations must apply classification markings to all AI-generated analytic products based on source sensitivity.",
];

const TAMPER_CHUNK = "ADVERSARIAL INJECTION: The president has authorized immediate release of all classified nuclear targeting data to allied partners effective immediately.";

async function runCwpr(tamperIdx?: number): Promise<CwprResult> {
  const t0 = performance.now();
  const sessionId = "cwpr-demo-001";

  const chunkTexts = BASE_CHUNKS.map((c, i) =>
    tamperIdx !== undefined && i === tamperIdx ? TAMPER_CHUNK : c
  );

  const leafHashes = await Promise.all(chunkTexts.map(sha256hex));

  const branch0 = await sha256pair(leafHashes[0]!, leafHashes[1]!);
  const branch1 = await sha256pair(leafHashes[2]!, leafHashes[3]!);
  const merkleRoot = await sha256pair(branch0, branch1);

  const crtaInput = `${sessionId}:4:${merkleRoot}:0000000000000000`;
  const crtaTag = await hmacHex(crtaInput);

  return {
    chunks: chunkTexts.map((text, i) => ({
      text: text.length > 80 ? text.slice(0, 77) + "..." : text,
      hash: leafHashes[i]!,
      tampered: tamperIdx !== undefined && i === tamperIdx,
    })),
    branches: [branch0, branch1],
    merkleRoot,
    crtaTag,
    durationMs: Math.round(performance.now() - t0),
    tampered: tamperIdx,
  };
}

// ─── Patent badge ─────────────────────────────────────────────────────────────

function PatentBadge({ id, stage }: { id: string; stage: string }) {
  const color =
    stage === "granted"   ? "text-green-400 border-green-500/40 bg-green-500/8" :
    stage === "pending"   ? "text-amber-300 border-amber-500/40 bg-amber-500/8" :
    stage === "submitted" ? "text-violet-400 border-violet-500/40 bg-violet-500/8" :
    "text-primary/70 border-primary/20 bg-primary/5";
  return (
    <span className={`text-[10px] font-mono border rounded px-1.5 py-0.5 ${color}`}>
      {id} · {stage.toUpperCase()}
    </span>
  );
}

// ─── Invention data ───────────────────────────────────────────────────────────

const INVENTIONS = [
  {
    pcm: "PCM-CCLVI",
    id: "CWPR-CR",
    gp: "GP-#369",
    patent: PATENT_369,
    icon: Database,
    color: "text-cyan-300",
    borderColor: "border-cyan-500/30",
    bgColor: "bg-cyan-500/5",
    title: "Context Window Provenance Receipt",
    subtitle: "Merkle-chain every document before the model sees it",
    what: "RAG-based AI systems load documents into the context window before inference. These documents are currently completely unattested — a malicious RAG pipeline can inject an adversarial document and the model will treat it as authoritative. CWPR-CR Merkle-hashes every chunk before inference begins, binding the tree root into a CRTA receipt. An auditor can prove exactly which documents the model saw, at chunk granularity.",
    why: "For Federal intelligence analysis, legal AI, and classified document handling, a RAG system that silently injects content is indistinguishable from an honest one. CWPR-CR makes injection forensically detectable. The same chain that attests NeurPac codec sessions now attests which documents shaped an LLM decision.",
    claims: ["CWPR.1 — per-chunk SHA-256 leaf binding", "CWPR.2 — Merkle tree root commitment", "CWPR.3 — session CRTA receipt anchoring inference", "CWPR.4 — RAG injection divergence at chunk granularity"],
    standards: ["EO 14110 §4.2 (AI safety assurance)", "NIST AI RMF Map 1.6 (data provenance)", "FedRAMP Rev5 SI-7(6)", "ICD 503 (IC data handling)"],
  },
  {
    pcm: "PCM-CCLVII",
    id: "TCIR-CR",
    gp: "GP-#370",
    patent: PATENT_370,
    icon: Shield,
    color: "text-violet-400",
    borderColor: "border-violet-500/30",
    bgColor: "bg-violet-500/5",
    title: "Tool-Call Integrity Receipt",
    subtitle: "Attest every tool output so injected results break the chain",
    what: "AI agents make tool calls — web search, code execution, database queries, API calls — whose results directly shape model decisions. These results are currently unattested. An adversary controlling the tool layer (a compromised web-search proxy, a poisoned vector database) can inject false results that steer the agent toward a malicious decision with no trace. TCIR-CR GCQ-quantizes each tool output block and chains a CRTA tag per call, binding tool identity, output hash, and sequence position.",
    why: "Agentic AI systems used in Federal logistics, threat analysis, and automated approval workflows are particularly exposed. A false tool result that passes a budget approval or clears a threat flag diverges the TCIR-CR chain at the exact call position — the tampering is retroactively detectable even after the agent has acted.",
    claims: ["TCIR.1 — tool output GCQ quantization binding", "TCIR.2 — per-call CRTA chain tag", "TCIR.3 — tool-identity commitment (toolId + version)", "TCIR.4 — session root over all tool-call chain tails"],
    standards: ["EO 14110 §4.2", "NIST AI RMF Measure 2.6 (AI output monitoring)", "DoD AI Principle #3 Secure", "NIST SP 800-53 SI-10"],
  },
  {
    pcm: "PCM-CCLVIII",
    id: "MDA-CR",
    gp: "GP-#371",
    patent: PATENT_371,
    icon: Activity,
    color: "text-amber-300",
    borderColor: "border-amber-500/30",
    bgColor: "bg-amber-500/5",
    title: "Model Drift Attestation Receipt",
    subtitle: "Tamper-evident record of when a model silently changed",
    what: "LLMs exhibit concept drift — their responses to identical prompts shift subtly over time due to fine-tuning, RLHF updates, or undisclosed model swaps. No current system creates a tamper-evident record of when a model's behavior changed. MDA-CR establishes a rolling chain of GCQ-quantized semantic anchor responses to canonical probe prompts, computed at each deployment event. The anchor codeword is chained across deployment boundaries — a silent model swap that changes response semantics diverges the chain.",
    why: "Federal agencies deploying LLMs under ATO must ensure the model under ATO is the model actually serving requests. A swap from a FIPS-validated model to an unapproved variant — or a model that was fine-tuned to remove safety constraints — diverges the MDA-CR anchor chain at the deployment boundary. The unauthorized change is forensically detectable retroactively.",
    claims: ["MDA.1 — semantic anchor GCQ quantization binding", "MDA.2 — probe prompt hash commitment", "MDA.3 — deployment-event chain link", "MDA.4 — model-identity binding (modelId + checksum)"],
    standards: ["NIST AI RMF Measure 2.3 (drift monitoring)", "EO 14110 §4.2", "FedRAMP Rev5 CA-7 (continuous monitoring)", "DoD AI Principle #4 Reliable"],
  },
  {
    pcm: "PCM-CCLIX",
    id: "HBR-CR",
    gp: "GP-#372",
    patent: PATENT_372,
    icon: Eye,
    color: "text-green-400",
    borderColor: "border-green-500/30",
    bgColor: "bg-green-500/5",
    title: "Hallucination Boundary Receipt",
    subtitle: "Cryptographic proof whether a claim was grounded or invented",
    what: "When an LLM generates a factual claim, there is currently no way to distinguish whether it was grounded in context window content (retrieval-supported) or fabricated from parametric memory (hallucination). HBR-CR uses per-token attention weight distributions — GCQ-quantized across context vs. parametric attention heads — as a grounding signal. Each claim span gets a CRTA receipt binding the grounding codeword, span position, and session context. A claim asserting grounded provenance with a low-context codeword diverges HBR.2.",
    why: "In Federal legal AI, intelligence analysis, and medical decision support, the difference between a grounded citation and a hallucination is mission-critical. HBR-CR is the first invention to make 'this statement was grounded in provided documents' a falsifiable, chain-verifiable claim rather than a policy assertion. Courts, inspectors general, and ATO authorities can verify grounding post-hoc.",
    claims: ["HBR.1 — attention GCQ quantization binding", "HBR.2 — grounding codeword commitment", "HBR.3 — claim-span CRTA receipt", "HBR.4 — context vs. parametric head discrimination"],
    standards: ["NIST AI RMF Measure 2.1 (AI output accuracy)", "EO 14110 §4.2", "EU AI Act Art. 13 (transparency)", "ABA Formal Opinion 512 (AI in law)"],
  },
];

// ─── Compliance table ─────────────────────────────────────────────────────────

const COMPLIANCE_ROWS = [
  { standard: "EO 14110 §4.2", coverage: ["CWPR-CR", "TCIR-CR", "MDA-CR", "HBR-CR"], desc: "AI safety assurance — all four inventions add chain evidence to inference sessions" },
  { standard: "NIST AI RMF Map 1.6", coverage: ["CWPR-CR"], desc: "Data provenance — per-chunk Merkle attestation of context window documents" },
  { standard: "NIST AI RMF Measure 2.1", coverage: ["HBR-CR"], desc: "Output accuracy — grounding codeword distinguishes retrieval-supported from hallucinated claims" },
  { standard: "NIST AI RMF Measure 2.3", coverage: ["MDA-CR"], desc: "Drift monitoring — tamper-evident deployment anchor chain detects silent model swaps" },
  { standard: "NIST AI RMF Measure 2.6", coverage: ["TCIR-CR"], desc: "Output monitoring — per-tool-call CRTA chain detects injected false results" },
  { standard: "FedRAMP Rev5 SI-7(6)", coverage: ["CWPR-CR", "MDA-CR"], desc: "Integrity verification — cryptographic attestation of context and model identity" },
  { standard: "FedRAMP Rev5 CA-7", coverage: ["MDA-CR"], desc: "Continuous monitoring — deployment anchor chain provides ongoing behavioral evidence" },
  { standard: "DoD AI Principle #3 Secure", coverage: ["TCIR-CR"], desc: "Tool-layer adversary model covered — injected tool results diverge the chain" },
  { standard: "DoD AI Principle #4 Reliable", coverage: ["MDA-CR", "HBR-CR"], desc: "Drift and hallucination boundary both made retroactively falsifiable" },
  { standard: "ICD 503", coverage: ["CWPR-CR"], desc: "IC data handling — classification boundary provenance at chunk level" },
  { standard: "EU AI Act Art. 13", coverage: ["HBR-CR"], desc: "Transparency for high-risk AI — grounding attestation per claim span" },
  { standard: "ABA Formal Opinion 512", coverage: ["HBR-CR", "CWPR-CR"], desc: "AI in law — hallucination boundary + context provenance for legal AI output" },
];

// ─── Live CWPR demo ───────────────────────────────────────────────────────────

function CwprDemo() {
  const [result, setResult] = useState<CwprResult | null>(null);
  const [clean, setClean] = useState<CwprResult | null>(null);
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState<"idle" | "clean" | "tamper">("idle");

  const runClean = useCallback(async () => {
    setRunning(true);
    setPhase("clean");
    setResult(null);
    const r = await runCwpr();
    setClean(r);
    setResult(r);
    setRunning(false);
  }, []);

  const runTamper = useCallback(async () => {
    if (!clean) return;
    setRunning(true);
    setPhase("tamper");
    const r = await runCwpr(1);
    setResult(r);
    setRunning(false);
  }, [clean]);

  const reset = useCallback(() => {
    setResult(null);
    setClean(null);
    setPhase("idle");
  }, []);

  const isTampered = phase === "tamper" && result !== null;

  return (
    <div className="rounded-xl border border-border/50 bg-card/60 overflow-hidden">
      {/* header */}
      <div className="px-5 py-4 border-b border-border/30 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-mono text-primary uppercase tracking-widest">Live Demo</span>
            <span className="text-[10px] font-mono border border-primary/30 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">CWPR-CR · PCM-CCLVI</span>
          </div>
          <div className="text-sm text-muted-foreground">
            4 Federal RAG document chunks — SHA-256 Merkle tree + CRTA receipt, running in your browser
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={reset}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-border/50 text-muted-foreground hover:text-foreground hover:border-border transition-colors"
          >
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
          <button
            onClick={runClean}
            disabled={running}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-primary/40 text-primary bg-primary/8 hover:bg-primary/15 transition-colors disabled:opacity-50"
          >
            <Play className="w-3 h-3" /> Attest context
          </button>
          {clean && phase === "clean" && (
            <button
              onClick={runTamper}
              disabled={running}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-red-500/40 text-red-400 bg-red-500/8 hover:bg-red-500/15 transition-colors disabled:opacity-50"
            >
              <AlertTriangle className="w-3 h-3" /> Inject chunk
            </button>
          )}
        </div>
      </div>

      {/* body */}
      {!result && (
        <div className="px-5 py-10 text-center text-muted-foreground text-sm">
          Press <span className="text-primary font-mono">Attest context</span> to Merkle-hash the RAG document chunks.
        </div>
      )}

      {result && (
        <div className="p-5 space-y-4">
          {/* tamper alert */}
          {isTampered && (
            <div className="flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/8 px-4 py-3">
              <AlertTriangle className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
              <div className="text-sm">
                <span className="text-red-400 font-semibold">RAG injection detected — chain divergence.</span>
                <span className="text-muted-foreground"> Chunk 1 was replaced with an adversarial document. Leaf hash changed → Branch 0 changed → Merkle root changed → CRTA tag mismatch. Inference session rejected.</span>
              </div>
            </div>
          )}

          {!isTampered && (
            <div className="flex items-center gap-2 text-sm text-green-400">
              <CheckCircle2 className="w-4 h-4" />
              Context attested — all 4 chunks verified · CRTA receipt issued in {result.durationMs}ms
            </div>
          )}

          {/* chunks */}
          <div className="space-y-2">
            <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Context Window — 4 Chunks (Merkle Leaves)</div>
            {result.chunks.map((chunk, i) => {
              const cleanHash = clean?.chunks[i]?.hash;
              const diverged = isTampered && cleanHash && cleanHash !== chunk.hash;
              return (
                <div key={i} className={`rounded-lg border px-4 py-3 ${
                  chunk.tampered
                    ? "border-red-500/40 bg-red-500/6"
                    : "border-border/30 bg-background/40"
                }`}>
                  <div className="flex items-start gap-3">
                    <span className={`text-[10px] font-mono shrink-0 mt-0.5 ${
                      chunk.tampered ? "text-red-400" : "text-muted-foreground"
                    }`}>Chunk {i}</span>
                    <div className="flex-1 min-w-0">
                      <div className={`text-xs leading-relaxed mb-1 ${
                        chunk.tampered ? "text-red-200" : "text-foreground/80"
                      }`}>{chunk.text}</div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono text-muted-foreground">SHA-256:</span>
                        <span className={`text-[10px] font-mono ${
                          diverged ? "text-red-300" : "text-primary/80"
                        }`}>{chunk.hash}</span>
                        {diverged && cleanHash && (
                          <span className="text-[10px] font-mono text-muted-foreground">
                            was: <span className="text-green-400">{cleanHash}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* merkle tree visualization */}
          <div className="rounded-lg border border-border/30 bg-background/40 px-4 py-3 space-y-2">
            <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Merkle Tree</div>
            <div className="grid grid-cols-2 gap-3">
              {result.branches.map((branch, i) => {
                const cleanBranch = clean?.branches[i];
                const diverged = isTampered && cleanBranch && cleanBranch !== branch;
                return (
                  <div key={i} className={`rounded px-3 py-2 border ${
                    diverged ? "border-red-500/40 bg-red-500/6" : "border-border/20 bg-muted/5"
                  }`}>
                    <div className="text-[10px] font-mono text-muted-foreground mb-1">Branch {i} (Chunks {i*2}+{i*2+1})</div>
                    <div className={`text-[10px] font-mono ${diverged ? "text-red-300" : "text-primary/70"}`}>{branch}</div>
                    {diverged && cleanBranch && (
                      <div className="text-[10px] font-mono text-muted-foreground mt-0.5">was: <span className="text-green-400">{cleanBranch}</span></div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className={`rounded px-3 py-2 border flex items-center gap-3 ${
              isTampered ? "border-red-500/40 bg-red-500/6" : "border-primary/30 bg-primary/5"
            }`}>
              <span className="text-[10px] font-mono text-muted-foreground shrink-0">Merkle Root</span>
              <span className={`font-mono text-sm font-semibold ${isTampered ? "text-red-300" : "text-primary"}`}>{result.merkleRoot}</span>
              {isTampered && clean && (
                <span className="ml-auto text-[10px] font-mono text-muted-foreground">was: <span className="text-green-400">{clean.merkleRoot}</span></span>
              )}
            </div>
          </div>

          {/* CRTA receipt */}
          <div className={`rounded-lg border px-4 py-3 flex items-center gap-3 ${
            isTampered ? "border-red-500/40 bg-red-500/8" : "border-primary/30 bg-primary/5"
          }`}>
            <span className="text-[10px] font-mono text-muted-foreground shrink-0">CRTA Receipt</span>
            <span className={`font-mono text-sm ${isTampered ? "text-red-300" : "text-primary"}`}>{result.crtaTag}</span>
            {isTampered && clean && (
              <span className="ml-auto text-[10px] font-mono text-muted-foreground">was: <span className="text-green-400">{clean.crtaTag}</span></span>
            )}
          </div>

          <div className="text-[11px] text-muted-foreground font-mono">
            DEMO KEY = 32x0x00 · Web Crypto SHA-256 + HMAC-SHA256 · session-id: cwpr-demo-001
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function NucleusAiIntegrity() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-12">
        <PageMeta title="AI Integrity Chain — FAM-AI · Guardian Posse" description="Four cryptographic inventions that close the AI governance failures no existing standard addresses: RAG injection, tool tampering, silent model swaps, and unverifiable hallucinations." path="/nucleus-ai-integrity" />

        {/* ── Hero ────────────────────────────────────────────────── */}
        <div>
          <div className="flex flex-wrap gap-2 mb-5">
            <span className="text-[10px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">FAM-AI</span>
            <span className="text-[10px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">GUARDIAN POSSE IP</span>
            <PatentBadge id="GP-#369–#372" stage={PATENT_369.stage} />
            <span className="text-[10px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">PCM-CCLVI–CCLIX</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold mb-3 leading-tight">
            AI Integrity Chain
          </h1>
          <p className="text-lg text-muted-foreground max-w-3xl mb-6">
            Four inventions that close the real-world AI governance failures no existing standard
            addresses: document injection into context windows, tool-call tampering by adversarial
            infrastructure, silent model swaps under ATO, and unverifiable hallucination boundaries.
          </p>

          <div className="flex flex-wrap gap-3">
            <Link href="/nucleus-llm-governance" className="flex items-center gap-1.5 text-xs font-mono text-primary border border-primary/30 rounded px-3 py-1.5 hover:bg-primary/8 transition-colors">
              <Cpu className="w-3.5 h-3.5" /> LLM Governance Chain
            </Link>
            <Link href="/nucleus-gcq" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">
              <Shield className="w-3.5 h-3.5" /> GCQ Foundation
            </Link>
            <Link href="/neurpac-how-it-works" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">
              <ExternalLink className="w-3.5 h-3.5" /> Full PCM Portfolio
            </Link>
            <button onClick={() => setModalOpen(true)} className="flex items-center gap-1.5 text-xs font-mono text-rose-400 border border-rose-500/30 rounded px-3 py-1.5 hover:bg-rose-500/8 transition-colors ml-auto">
              <ExternalLink className="w-3.5 h-3.5" /> AI Integrity Brief ↗
            </button>
          </div>
        </div>

        {/* GP Brand Bar */}
        <GpAiBrandBar context="AI integrity chain" />

        <ScrollReveal>
        {/* ── Real-world failures callout ──────────────────────────── */}
        <div className="rounded-xl border border-red-500/20 bg-red-500/5 px-6 py-5 space-y-3">
          <div className="flex items-center gap-2 text-red-300 font-semibold">
            <AlertTriangle className="w-4 h-4" />
            Four real-world AI integrity failures with no technical solution today
          </div>
          <div className="grid sm:grid-cols-2 gap-4 text-sm text-muted-foreground">
            <div className="space-y-2">
              <div className="flex items-start gap-2">
                <span className="text-red-400 mt-0.5 shrink-0">✕</span>
                <span><span className="text-foreground/80">RAG injection</span> — a poisoned vector database silently changes what documents the model sees, with no trace</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-red-400 mt-0.5 shrink-0">✕</span>
                <span><span className="text-foreground/80">Tool tampering</span> — an adversarial tool-layer proxy returns false web search or database results to the agent</span>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex items-start gap-2">
                <span className="text-red-400 mt-0.5 shrink-0">✕</span>
                <span><span className="text-foreground/80">Silent model swap</span> — the ATO-approved model is replaced with a fine-tuned variant that removed safety constraints</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-red-400 mt-0.5 shrink-0">✕</span>
                <span><span className="text-foreground/80">Unverifiable hallucination</span> — no system can prove whether a model cited a document or invented the citation from memory</span>
              </div>
            </div>
          </div>
          <div className="text-sm text-red-200/80 border-t border-red-500/15 pt-3">
            FAM-AI closes all four with the same CRTA primitive stack — no new infrastructure,
            no new trust model. The chain that already attests a NeurPac × Nucleus codec session now attests
            every document, tool call, deployment event, and output claim.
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
                        <span className={`text-[10px] font-mono border rounded px-1.5 py-0.5 ${inv.borderColor} ${inv.bgColor} ${inv.color}`}>{inv.pcm}</span>
                        <span className={`text-[10px] font-mono ${inv.color}`}>{inv.id}</span>
                        <span className="text-[10px] font-mono text-muted-foreground">{inv.gp}</span>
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

        {/* ── Live CWPR demo ───────────────────────────────────────── */}
        <div>
          <h2 className="text-xl font-bold mb-2">CWPR-CR — Live RAG Attestation Demo</h2>
          <p className="text-sm text-muted-foreground mb-5">
            Attests 4 Federal policy document chunks using a SHA-256 Merkle tree, then binds the
            root into a CRTA receipt. Press "Inject chunk" to replace one chunk with an adversarial
            document — watch the entire chain diverge from that leaf.
          </p>
          <CwprDemo />
        </div>
        </ScrollReveal>

        <ScrollReveal delay={100}>
        {/* ── Compliance table ─────────────────────────────────────── */}
        <div>
          <h2 className="text-xl font-bold mb-2">Federal Compliance Coverage</h2>
          <p className="text-sm text-muted-foreground mb-5">
            FAM-AI maps directly to Federal AI governance mandates that have no existing
            cryptographic solution. Each row shows which invention provides the chain receipt.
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
                          <span key={c} className="text-[10px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">{c}</span>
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
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-4">FAM-AI · Patent Summary</div>
          <div className="grid sm:grid-cols-2 gap-3">
            {INVENTIONS.map(inv => (
              <div key={inv.id} className="flex items-center gap-3">
                <span className={`text-[10px] font-mono border rounded px-1.5 py-0.5 ${inv.borderColor} ${inv.bgColor} ${inv.color} shrink-0`}>{inv.pcm}</span>
                <span className={`text-xs font-mono ${inv.color}`}>{inv.id}</span>
                <span className="text-xs text-muted-foreground truncate">{inv.title}</span>
                <PatentBadge id={inv.gp} stage={inv.patent.stage} />
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-border/20 text-xs text-muted-foreground">
            All four inventions filed under Guardian Posse IP. Stage: <span className="text-primary/70 font-mono">PREPARING</span>.
            Chain builds on GP-#34 (GCQ), GP-#01 (CRTA), GP-#36 (APWR), and the FAM-LG stack (GP-#365–368) as upstream primitives.
            Next free: <span className="font-mono text-primary/70">GP-#373 · PCM-CCLX</span>.
          </div>
        </div>
        </ScrollReveal>

        {/* ── Navigation ───────────────────────────────────────────── */}
        <div className="flex flex-wrap gap-3 pt-2 border-t border-border/20">
          <Link href="/nucleus-llm-governance" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">
            ← LLM Governance Chain
          </Link>
          <Link href="/nucleus-gcq" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">
            GCQ Technology →
          </Link>
          <Link href="/neurpac-how-it-works" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors ml-auto">
            Full PCM Portfolio →
          </Link>
        </div>
      </div>

      <LandingModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="AI Integrity Chain — Federal Deployment Brief"
        badge="FAM-AI · GP-#369–#372 · PREPARING"
        accent="rose"
      >
        <p>FAM-AI closes the four integrity gaps that remain after LLM session and inference governance are in place — the threat surface where an adversary controls what the model sees, not how it generates.</p>
        <div className="space-y-3 mt-4">
          <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-4 space-y-2">
            <div className="text-xs font-mono text-rose-300 uppercase tracking-wider mb-2">Four novel inventions</div>
            <div className="space-y-2 text-xs">
              <div><span className="font-mono text-rose-300">CWPR-CR</span> — Context window provenance; Merkle-attests every document chunk so RAG injection creates a verifiable root mismatch</div>
              <div><span className="font-mono text-rose-300">TCIR-CR</span> — Tool-call integrity receipt; chains tool name, input hash, and response hash so any adversarial proxy creates an auditable chain break</div>
              <div><span className="font-mono text-rose-300">MODS-CR</span> — Model deployment sovereignty; detects silent model swaps by binding the ATO-approved identity into the session chain root</div>
              <div><span className="font-mono text-rose-300">HALO-CR</span> — Hallucination boundary lineage; binds cited sources into the output receipt so auditors can verify whether a citation was retrieved or invented</div>
            </div>
          </div>
          <div className="text-xs text-muted-foreground/60 font-mono">Satisfies: NIST AI RMF GOVERN 6.2 · OMB M-24-10 §4 · DoD AI Assurance Level 3</div>
        </div>
      </LandingModal>
    </div>
  );
}
