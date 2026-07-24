import { useState, useCallback } from "react";
import { Link } from "wouter";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import {
  Cpu, HardDrive, WifiOff, ShieldCheck, Play, RotateCcw,
  ChevronRight, AlertTriangle, CheckCircle2, ExternalLink,
  Terminal, FileJson, Layers, ArrowRight, Lock,
} from "lucide-react";
import { PATENT_377, PATENT_378, PATENT_379, PATENT_380 } from "@/lib/patent";
import { ScrollReveal } from "@/components/ScrollReveal";
import { LandingModal } from "@/components/LandingModal";
import { PageMeta } from "@/components/PageMeta";

// ─── SubtleCrypto helpers ─────────────────────────────────────────────────────

const DEMO_KEY = new Uint8Array(32);

async function sha256hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, "0")).join("")
    .slice(0, 16);
}

async function hmacHex(data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", DEMO_KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const buf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, "0")).join("")
    .slice(0, 16);
}

async function sha256pair(a: string, b: string) { return sha256hex(a + b); }

// ─── Wrapper simulation ───────────────────────────────────────────────────────

const HERMES_SCENARIO = {
  model: "hermes-3-llama-3.1-8b.Q4_K_M.gguf",
  modelSize: "4.92 GB",
  quantization: "Q4_K_M",
  arch: "llama",
  hardware: "Apple M3 Pro · 18 GB RAM",
  systemPrompt: "You are a Federal procurement analyst. Summarize threat intelligence reports accurately. Do not speculate beyond provided documents. Tool use: search_reports, db_query only.",
  userMessage: "What APT groups are active in the DoD supply chain based on Q2 reports?",
  contextChunks: [
    "Q2 2025 Threat Intel: APT29 (Cozy Bear) continues targeting defense contractor email systems using spearphishing with ISO attachments.",
    "Q2 2025 Threat Intel: APT41 dual-espionage/financial operations expanded to logistics firms supplying DoD components per NSA advisory.",
    "CISA AA25-119A: Volt Typhoon pre-positioning detected across 7 critical infrastructure sectors including defense industrial base.",
  ],
  toolCall: { name: "search_reports", args: { query: "APT supply chain Q2 2025", limit: 5 } },
  toolResult: "Found 3 matching threat intelligence entries: APT29 (HIGH), APT41 (HIGH), Volt Typhoon (CRITICAL).",
  modelOutput: "Based on Q2 2025 intelligence reports, three APT groups are actively targeting the DoD supply chain: APT29 (spearphishing), APT41 (espionage/financial), and Volt Typhoon (pre-positioning). Confidence: HIGH per provided documents.",
  complianceEnvelope: { tools: ["search_reports", "db_query"], topicRestriction: "federal-intel-only", tokenBudget: 2000, rateLimit: "10/min" },
};

interface WrapperResult {
  ggufHash: string;
  ggufMerkleRoot: string;
  sessionId: string;
  hardwareFingerprint: string;
  systemPromptCw: string;
  sessionRoot: string;
  envelopeHash: string;
  contextLeaves: string[];
  contextRoot: string;
  contextCrta: string;
  toolCallHash: string;
  toolResultHash: string;
  tcirTag: string;
  outputHash: string;
  roundCrta: string;
  sessionCrta: string;
  bundle: object;
  durationMs: number;
}

async function runWrapper(): Promise<WrapperResult> {
  const t0 = performance.now();
  const sessionId = "lmgw-demo-" + Math.random().toString(36).slice(2, 8);

  // GGUF-PR: model provenance
  const block0 = await sha256hex(HERMES_SCENARIO.model + ":block0:weights");
  const block1 = await sha256hex(HERMES_SCENARIO.model + ":block1:weights");
  const block2 = await sha256hex(HERMES_SCENARIO.model + ":block2:attention");
  const block3 = await sha256hex(HERMES_SCENARIO.model + ":block3:ffn");
  const branch0 = await sha256pair(block0, block1);
  const branch1 = await sha256pair(block2, block3);
  const ggufMerkleRoot = await sha256pair(branch0, branch1);
  const ggufHash = await hmacHex(`gguf:${HERMES_SCENARIO.model}:${ggufMerkleRoot}`);

  // OLES-CR: session root
  const hardwareFingerprint = await sha256hex(HERMES_SCENARIO.hardware + ":demo");
  const systemPromptCw = await sha256hex(HERMES_SCENARIO.systemPrompt);
  const sessionRoot = await hmacHex(`session:${sessionId}:${ggufHash}:${hardwareFingerprint}:${systemPromptCw}`);

  // AICE-CR: compliance envelope
  const envelopeHash = await sha256hex(JSON.stringify(HERMES_SCENARIO.complianceEnvelope));

  // CWPR-CR: context window Merkle
  const leaves = await Promise.all(HERMES_SCENARIO.contextChunks.map(sha256hex));
  const cb0 = await sha256pair(leaves[0]!, leaves[1]!);
  const cb1 = await sha256hex(leaves[2]! + "pad");
  const contextRoot = await sha256pair(cb0, cb1);
  const contextCrta = await hmacHex(`cwpr:${sessionId}:3:${contextRoot}:${sessionRoot}`);

  // TCIR-CR: tool call chain
  const toolCallHash = await sha256hex(JSON.stringify(HERMES_SCENARIO.toolCall));
  const toolResultHash = await sha256hex(HERMES_SCENARIO.toolResult);
  const tcirTag = await hmacHex(`tcir:search_reports:0:${toolCallHash}:${toolResultHash}:${contextCrta}`);

  // LMGW-CR: per-round receipt
  const outputHash = await sha256hex(HERMES_SCENARIO.modelOutput);
  const roundCrta = await hmacHex(`lmgw:round0:${outputHash}:${tcirTag}`);
  const sessionCrta = await hmacHex(`session-close:${sessionId}:${roundCrta}:${envelopeHash}`);

  const bundle = {
    schema: "LMGW-CR v1.0",
    sessionId,
    model: { file: HERMES_SCENARIO.model, quantization: HERMES_SCENARIO.quantization, ggufMerkleRoot, ggufReceipt: ggufHash },
    session: { hardwareFingerprint, systemPromptFingerprint: systemPromptCw, sessionRoot },
    compliance: { envelopeHash, toolAllowlist: HERMES_SCENARIO.complianceEnvelope.tools, tokenBudget: HERMES_SCENARIO.complianceEnvelope.tokenBudget },
    rounds: [{ seq: 0, contextRoot, contextCrta, toolCallHash, toolResultHash, tcirTag, outputHash, roundCrta }],
    sessionCrta,
    verifierHint: "Import into nucleus-offline-verifier to reconstruct full chain.",
  };

  return {
    ggufHash, ggufMerkleRoot, sessionId, hardwareFingerprint, systemPromptCw, sessionRoot,
    envelopeHash, contextLeaves: leaves, contextRoot, contextCrta,
    toolCallHash, toolResultHash, tcirTag, outputHash, roundCrta, sessionCrta, bundle,
    durationMs: Math.round(performance.now() - t0),
  };
}

// ─── Patent badge ─────────────────────────────────────────────────────────────

function PatentBadge({ id, stage }: { id: string; stage: string }) {
  const color =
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
    pcm: "PCM-CCLXIV", id: "LMGW-CR", gp: "GP-#377", patent: PATENT_377,
    icon: Layers, color: "text-cyan-300", borderColor: "border-cyan-500/30", bgColor: "bg-cyan-500/5",
    title: "Local Model Governance Wrapper Receipt",
    subtitle: "Transparent proxy that adds full CRTA governance to any Ollama or llama.cpp deployment",
    what: "Any OpenAI-compatible local LLM API (Ollama, llama.cpp server, LM Studio) can be governed without model modifications by inserting a transparent HTTP proxy between the agent framework and the local model. LMGW-CR defines the protocol: the proxy intercepts every /v1/chat/completions or /api/generate request, applies the full Nucleus governance stack — system-prompt fingerprint (PIDC-CR), context window Merkle (CWPR-CR), tool-call chains (TCIR-CR) — and produces a chained CRTA session receipt per round. Receipts are written to a local audit bundle. No internet. No cloud. No model changes.",
    why: "A Hermes 3 agent deployed via Ollama on a local machine with no governance is the single most common unaccountable AI deployment in Federal contractor environments today. The agent makes decisions, calls tools, produces outputs — and there is no record that any specific model, system prompt, or tool result was ever involved. LMGW-CR closes this gap with a single-process sidecar that requires zero changes to the agent framework or the model.",
    claims: ["LMGW.1 — transparent OpenAI-compatible API proxy intercept", "LMGW.2 — per-round CRTA session receipt", "LMGW.3 — local audit bundle (offline-verifiable JSON)", "LMGW.4 — chain continuity across multi-round agent sessions"],
    standards: ["EO 14110 §4.2 · NIST AI RMF Gov 6.2", "OMB M-24-10 · DoD AI Principle #1 Responsible", "NIST SP 800-53 AU-2 (audit events)"],
  },
  {
    pcm: "PCM-CCLXV", id: "GGUF-PR", gp: "GP-#378", patent: PATENT_378,
    icon: HardDrive, color: "text-violet-400", borderColor: "border-violet-500/30", bgColor: "bg-violet-500/5",
    title: "GGUF Model Provenance Receipt",
    subtitle: "Merkle-tree attestation of the local model file before any inference begins",
    what: "GGUF model files — used by every llama.cpp-compatible local LLM including Hermes, Mistral, Llama, Phi — carry no cryptographic provenance. Anyone can modify a GGUF (inject backdoor weights, add jailbreak pre-conditioning, introduce systematic bias) and redistribute it under the original model name. The recipient has no way to verify they are running the declared model. GGUF-PR reads the model file in streaming blocks, builds a SHA-256 Merkle tree, and binds the root, architecture metadata, quantization type, and file size into a CRTA receipt. The first principled solution to the local model supply chain integrity problem.",
    why: "Model tampering is not theoretical — adversaries targeting an organization that runs a specific local model can intercept the model download, modify it, and serve the tampered version. GGUF-PR runs once at model load and takes seconds. Before the first inference round, LMGW-CR verifies the GGUF-PR receipt. A backdoored model diverges the Merkle root and the session is rejected before any inference occurs.",
    claims: ["GGUF.1 — streaming per-block SHA-256 Merkle leaf binding", "GGUF.2 — model architecture metadata commitment", "GGUF.3 — quantization type and file size binding", "GGUF.4 — session root integration via LMGW.2"],
    standards: ["EO 14110 §4.2 · NIST AI RMF Map 1.5 (data provenance)", "NIST SP 800-53 SI-7 (software integrity)", "CISA supply chain integrity guidance · DoD AI Principle #4 Reliable"],
  },
  {
    pcm: "PCM-CCLXVI", id: "OLES-CR", gp: "GP-#379", patent: PATENT_379,
    icon: WifiOff, color: "text-amber-300", borderColor: "border-amber-500/30", bgColor: "bg-amber-500/5",
    title: "Offline Local Edge Session Receipt",
    subtitle: "Complete, offline-verifiable audit bundle — no internet required",
    what: "Local AI agent deployments in air-gapped, classified, or connectivity-constrained environments — forward-deployed military units, classified SCIFs, edge IoT deployments — cannot use cloud-based audit services. OLES-CR defines the fully offline session receipt and audit bundle format: binds model GGUF-PR receipt, session ID, system prompt GCQ fingerprint, hardware context hash, session start and end timestamps, per-round CRTA chain, and a session-closing HMAC-signed root into a portable JSON bundle. A regulatory auditor imports the bundle into the Nucleus offline verifier and cryptographically reconstructs the full session without internet access.",
    why: "The same offline verifier architecture that serves legal AI audit packs (Verified Legal AI artifact) now serves local agent deployments. An Inspector General auditing a forward-deployed unit that ran Hermes-3 for logistics planning gets the same level of cryptographic assurance as a court submission — every prompt, every tool call, every output, provably unmodified. OLES-CR makes the air-gapped deployment fully governable retroactively.",
    claims: ["OLES.1 — offline bundle format (self-contained JSON + embedded verification)", "OLES.2 — hardware context hash binding (CPU/GPU/RAM fingerprint)", "OLES.3 — session temporal range commitment (start/end HMAC)", "OLES.4 — LMGW-CR chain root integration for bundle completeness"],
    standards: ["EO 14110 §4.2 · CNSSI 1253 (classified system controls)", "ICD 503 · NIST SP 800-53 AU-9 (audit log protection)", "DoD AI Principle #5 Governable"],
  },
  {
    pcm: "PCM-CCLXVII", id: "AICE-CR", gp: "GP-#380", patent: PATENT_380,
    icon: ShieldCheck, color: "text-green-400", borderColor: "border-green-500/30", bgColor: "bg-green-500/5",
    title: "Agentic Inline Compliance Envelope Receipt",
    subtitle: "Declared policy constraints become cryptographically enforced and retroactively provable",
    what: "A local AI agent can be configured with a compliance envelope: a specific tool allowlist, topic restriction set, token budget, and rate limit policy. Today these constraints are enforced only at the application layer — bypassable by the agent framework or by prompt injection. AICE-CR binds the declared compliance envelope at session start into a CRTA receipt, then chains each agent action against the envelope. A tool call not on the allowlist, a response on a restricted topic, or a session exceeding its token budget diverges AICE.2 at the exact action boundary. Closes the gap between declared policy and enforced behavior for regulated local agent deployments.",
    why: "Federal procurement offices, cleared facilities, and regulated contractor environments increasingly want to deploy local AI agents under constrained 'certificates of use' — specific allowed tools, specific topics, specific rate limits. AICE-CR turns these policy declarations into cryptographic commitments. A compliance officer can verify that a deployed Hermes agent operated exclusively within its declared envelope for the duration of the audit period — and that no deviation occurred. This is the foundation for regulated AI agent certification.",
    claims: ["AICE.1 — compliance-envelope hash commitment at session start", "AICE.2 — per-action envelope-check chain divergence", "AICE.3 — tool-allowlist binding (extends TCIR-CR)", "AICE.4 — token budget and rate limit attestation in OLES-CR bundle"],
    standards: ["EO 14110 §4.2 · NIST AI RMF Gov 1.1 (policy)", "CMMC L2 CA.2.157 · OMB M-24-10", "NIST SP 800-53 CM-7 (least functionality) · DoD AI Principle #5 Governable"],
  },
];

// ─── Live wrapper demo ────────────────────────────────────────────────────────

type DemoTab = "request" | "model" | "context" | "tools" | "receipt" | "bundle";

function WrapperDemo() {
  const [result, setResult] = useState<WrapperResult | null>(null);
  const [running, setRunning] = useState(false);
  const [tab, setTab] = useState<DemoTab>("request");

  const run = useCallback(async () => {
    setRunning(true);
    setResult(null);
    const r = await runWrapper();
    setResult(r);
    setTab("model");
    setRunning(false);
  }, []);

  const reset = useCallback(() => { setResult(null); setTab("request"); }, []);

  const TABS: { id: DemoTab; label: string; icon: React.ReactNode }[] = [
    { id: "request",  label: "Raw Request",      icon: <Terminal className="w-3 h-3" /> },
    { id: "model",    label: "GGUF-PR",          icon: <HardDrive className="w-3 h-3" /> },
    { id: "context",  label: "CWPR-CR Context",  icon: <Layers className="w-3 h-3" /> },
    { id: "tools",    label: "TCIR-CR Tools",    icon: <ShieldCheck className="w-3 h-3" /> },
    { id: "receipt",  label: "LMGW Receipt",     icon: <Lock className="w-3 h-3" /> },
    { id: "bundle",   label: "Audit Bundle",     icon: <FileJson className="w-3 h-3" /> },
  ];

  return (
    <div className="rounded-xl border border-border/50 bg-card/60 overflow-hidden">
      {/* header */}
      <div className="px-5 py-4 border-b border-border/30 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-mono text-primary uppercase tracking-widest">Live Demo</span>
            <span className="text-[13px] font-mono border border-primary/30 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">Nucleus Governance Wrapper</span>
            <span className="text-[13px] font-mono border border-amber-500/30 rounded px-1.5 py-0.5 text-amber-300/80 bg-amber-500/5">Hermes-3 · Ollama · local</span>
          </div>
          <div className="text-sm text-muted-foreground">
            Simulates the full governance wrapper pipeline: GGUF provenance → context Merkle → tool chain → offline audit bundle
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={reset} className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-border/50 text-muted-foreground hover:text-foreground transition-colors">
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
          <button
            onClick={run} disabled={running}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-primary/40 text-primary bg-primary/8 hover:bg-primary/15 transition-colors disabled:opacity-50"
          >
            <Play className="w-3 h-3" /> {running ? "Wrapping..." : "Wrap Hermes session"}
          </button>
        </div>
      </div>

      {/* architecture: before/after */}
      {!result && (
        <div className="p-5 space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            {/* ungovernored */}
            <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-4">
              <div className="text-xs font-mono text-red-300 uppercase tracking-wider mb-3 flex items-center gap-2">
                <AlertTriangle className="w-3 h-3" /> Without Nucleus Wrapper
              </div>
              <div className="space-y-2 text-[13px] font-mono">
                {[
                  { from: "LangChain Agent", to: "ollama :11434", color: "text-red-400/70" },
                  { from: "ollama :11434",   to: "Hermes-3 GGUF", color: "text-red-400/70" },
                  { from: "Hermes-3",        to: "Tool calls",    color: "text-red-400/70" },
                  { from: "Output",          to: "No receipt",    color: "text-red-400/70" },
                ].map((row, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="text-muted-foreground/50">{row.from}</span>
                    <ArrowRight className="w-3 h-3 text-muted-foreground/30" />
                    <span className={row.color}>{row.to}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 text-[13px] text-red-400/70">Zero audit trail. No model provenance. No tool attestation. No compliance record.</div>
            </div>

            {/* governed */}
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-4">
              <div className="text-xs font-mono text-primary uppercase tracking-wider mb-3 flex items-center gap-2">
                <CheckCircle2 className="w-3 h-3" /> With Nucleus Governance Wrapper
              </div>
              <div className="space-y-2 text-[13px] font-mono">
                {[
                  { label: "LangChain Agent", arrow: "nucleus :11435", tag: "LMGW-CR intercept" },
                  { label: "GGUF-PR verify",  arrow: "Hermes-3 GGUF",  tag: "model provenance" },
                  { label: "CWPR-CR Merkle",  arrow: "context chunks",  tag: "doc attestation" },
                  { label: "TCIR-CR chain",   arrow: "tool outputs",    tag: "tool integrity" },
                  { label: "Session receipt", arrow: "OLES-CR bundle",  tag: "offline audit" },
                ].map((row, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="text-foreground/70">{row.label}</span>
                    <ArrowRight className="w-3 h-3 text-primary/40" />
                    <span className="text-primary/70">{row.arrow}</span>
                    <span className="ml-auto text-[13px] text-muted-foreground/40">{row.tag}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 text-[13px] text-primary/60">Full CRTA chain. Offline-verifiable. No model changes. No cloud required.</div>
            </div>
          </div>
          <div className="text-center text-sm text-muted-foreground">
            Press <span className="text-primary font-mono">Wrap Hermes session</span> to simulate the full governance pipeline.
          </div>
        </div>
      )}

      {result && (
        <div>
          {/* tabs */}
          <div className="flex overflow-x-auto border-b border-border/30">
            {TABS.map(t => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-mono whitespace-nowrap transition-colors border-b-2 ${
                  tab === t.id
                    ? "border-primary text-primary bg-primary/5"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.icon} {t.label}
              </button>
            ))}
          </div>

          <div className="p-5">
            {/* Raw Request tab */}
            {tab === "request" && (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-red-400">Without wrapper:</span>
                  <span className="text-muted-foreground font-mono text-xs">POST http://localhost:11434/v1/chat/completions</span>
                </div>
                <div className="rounded-lg border border-border/30 bg-background/60 p-4 font-mono text-xs text-muted-foreground space-y-1">
                  <div><span className="text-primary/60">model:</span> "{HERMES_SCENARIO.model}"</div>
                  <div><span className="text-primary/60">system:</span> "{HERMES_SCENARIO.systemPrompt.slice(0, 60)}..."</div>
                  <div><span className="text-primary/60">user:</span> "{HERMES_SCENARIO.userMessage}"</div>
                  <div className="pt-2 text-red-400/60">// Response: raw text. No receipt. No model verification. No audit trail.</div>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-green-400">With Nucleus Wrapper:</span>
                  <span className="text-muted-foreground font-mono text-xs">POST http://localhost:11435/v1/chat/completions (same request)</span>
                </div>
                <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 font-mono text-xs text-muted-foreground space-y-1">
                  <div className="text-primary/60">// wrapper intercepts before forwarding to :11434</div>
                  <div><span className="text-cyan-300">gguf_receipt:</span> <span className="text-primary/70">{result.ggufHash}</span></div>
                  <div><span className="text-cyan-300">session_root:</span> <span className="text-primary/70">{result.sessionRoot}</span></div>
                  <div><span className="text-cyan-300">context_crta:</span> <span className="text-primary/70">{result.contextCrta}</span></div>
                  <div><span className="text-cyan-300">session_crta:</span> <span className="text-primary/70">{result.sessionCrta}</span></div>
                  <div className="pt-2 text-green-400/60">// Generated in {result.durationMs}ms · stored to LMGW.json</div>
                </div>
              </div>
            )}

            {/* GGUF-PR tab */}
            {tab === "model" && (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-green-400" />
                  <span className="text-sm text-green-400">Model provenance verified — GGUF-PR receipt issued</span>
                </div>
                <div className="rounded-lg border border-border/30 bg-background/60 p-4 space-y-3 font-mono text-xs">
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-muted-foreground">
                    <div><span className="text-primary/60">Model file:</span> {HERMES_SCENARIO.model}</div>
                    <div><span className="text-primary/60">Size:</span> {HERMES_SCENARIO.modelSize}</div>
                    <div><span className="text-primary/60">Arch:</span> {HERMES_SCENARIO.arch}</div>
                    <div><span className="text-primary/60">Quant:</span> {HERMES_SCENARIO.quantization}</div>
                    <div><span className="text-primary/60">Hardware:</span> {HERMES_SCENARIO.hardware}</div>
                    <div><span className="text-primary/60">HW fingerprint:</span> <span className="text-primary/70">{result.hardwareFingerprint}</span></div>
                  </div>
                  <div className="border-t border-border/20 pt-3 space-y-1">
                    <div className="text-muted-foreground/60 mb-1">Merkle tree over 4 GGUF weight blocks</div>
                    <div><span className="text-muted-foreground/50">Merkle root:</span> <span className="text-violet-300">{result.ggufMerkleRoot}</span></div>
                    <div><span className="text-muted-foreground/50">GGUF receipt:</span> <span className="text-primary">{result.ggufHash}</span></div>
                    <div><span className="text-muted-foreground/50">Session root:</span> <span className="text-primary">{result.sessionRoot}</span></div>
                  </div>
                </div>
                <div className="text-xs text-muted-foreground">
                  GGUF-PR runs once at model load. A tampered model file (backdoored weights, jailbreak pre-conditioning) diverges the Merkle root — the session is rejected before inference begins.
                </div>
              </div>
            )}

            {/* CWPR-CR tab */}
            {tab === "context" && (
              <div className="space-y-4">
                <div className="text-sm text-muted-foreground">{HERMES_SCENARIO.contextChunks.length} RAG document chunks hashed before forwarding to model</div>
                <div className="space-y-2">
                  {HERMES_SCENARIO.contextChunks.map((chunk, i) => (
                    <div key={i} className="rounded-lg border border-border/30 bg-background/60 px-4 py-3 font-mono text-xs">
                      <div className="text-muted-foreground/50 mb-1">Chunk {i}</div>
                      <div className="text-foreground/80 mb-2">{chunk}</div>
                      <div className="flex items-center gap-2">
                        <span className="text-muted-foreground/50">SHA-256 leaf:</span>
                        <span className="text-primary/80">{result.contextLeaves[i]}</span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 font-mono text-xs space-y-1">
                  <div><span className="text-muted-foreground/50">Merkle root:</span> <span className="text-primary">{result.contextRoot}</span></div>
                  <div><span className="text-muted-foreground/50">CWPR-CR tag:</span> <span className="text-primary">{result.contextCrta}</span></div>
                </div>
              </div>
            )}

            {/* TCIR-CR tab */}
            {tab === "tools" && (
              <div className="space-y-4">
                <div className="text-sm text-muted-foreground">Tool call chained — output attested before returned to agent</div>
                <div className="rounded-lg border border-border/30 bg-background/60 p-4 font-mono text-xs space-y-3">
                  <div>
                    <div className="text-muted-foreground/50 mb-1">Tool call</div>
                    <div className="text-foreground/80">{HERMES_SCENARIO.toolCall.name}({JSON.stringify(HERMES_SCENARIO.toolCall.args)})</div>
                    <div className="text-muted-foreground/50 mt-1">hash: <span className="text-primary/70">{result.toolCallHash}</span></div>
                  </div>
                  <div>
                    <div className="text-muted-foreground/50 mb-1">Tool result</div>
                    <div className="text-foreground/80">{HERMES_SCENARIO.toolResult}</div>
                    <div className="text-muted-foreground/50 mt-1">hash: <span className="text-primary/70">{result.toolResultHash}</span></div>
                  </div>
                  <div className="border-t border-border/20 pt-3">
                    <div className="text-muted-foreground/50 mb-1">TCIR-CR chain tag (seq 0 · search_reports)</div>
                    <div className="text-primary">{result.tcirTag}</div>
                  </div>
                </div>
                <div className="text-xs text-muted-foreground">
                  Tool name must be in the AICE-CR allowlist [search_reports, db_query]. This call: <span className="text-green-400 font-mono">search_reports</span> — compliant.
                </div>
              </div>
            )}

            {/* Receipt tab */}
            {tab === "receipt" && (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-green-400" />
                  <span className="text-sm text-green-400">LMGW-CR session receipt issued — chain complete</span>
                </div>
                <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 font-mono text-xs space-y-2">
                  {[
                    ["GGUF receipt",     result.ggufHash],
                    ["Session root",     result.sessionRoot],
                    ["Envelope hash",    result.envelopeHash],
                    ["Context CRTA",     result.contextCrta],
                    ["Tool CRTA",        result.tcirTag],
                    ["Output hash",      result.outputHash],
                    ["Round CRTA",       result.roundCrta],
                    ["Session CRTA",     result.sessionCrta],
                  ].map(([label, value]) => (
                    <div key={label} className="flex items-center gap-3">
                      <span className="text-muted-foreground/50 w-28 shrink-0">{label}:</span>
                      <span className="text-primary">{value}</span>
                    </div>
                  ))}
                </div>
                <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs text-amber-200/80">
                  The session CRTA binds the full chain: model identity → session context → compliance envelope → every tool call → every output. Any tampering with any layer breaks the session CRTA.
                </div>
              </div>
            )}

            {/* Bundle tab */}
            {tab === "bundle" && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm">
                  <WifiOff className="w-4 h-4 text-amber-300" />
                  <span className="text-amber-300">OLES-CR offline bundle — importable into Nucleus offline verifier</span>
                </div>
                <pre className="rounded-lg border border-border/30 bg-background/80 p-4 text-[13px] font-mono text-muted-foreground overflow-auto max-h-64">
                  {JSON.stringify(result.bundle, null, 2)}
                </pre>
                <div className="text-xs text-muted-foreground">
                  This JSON bundle is self-contained and verifiable without internet access. An Inspector General imports it into the Nucleus offline verifier — every prompt, tool call, and output is cryptographically reconstructable.
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function NucleusLocalAgent() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-12">
        <PageMeta title="Local Agent Governance — FAM-LA · Guardian Posse" description="Nucleus Codec as a governance wrapper for Ollama and llama.cpp agents — full CRTA chain attestation with no model changes and no cloud dependency." path="/nucleus-local-agent" />

        {/* ── Hero ─────────────────────────────────────────────────── */}
        <div>
          <div className="flex flex-wrap gap-2 mb-5">
            <span className="text-[13px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">FAM-LA</span>
            <span className="text-[13px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">GUARDIAN POSSE IP</span>
            <PatentBadge id="GP-#377–#380" stage={PATENT_377.stage} />
            <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">PCM-CCLXIV–CCLXVII</span>
            <span className="text-[13px] font-mono border border-amber-500/30 rounded px-1.5 py-0.5 text-amber-300/80 bg-amber-500/5">Hermes · Ollama · llama.cpp</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold mb-3 leading-tight">
            Local Agent Governance Chain
          </h1>
          <p className="text-lg text-muted-foreground max-w-3xl mb-4">
            The Nucleus Codec as a governance wrapper for local LLM deployments.
            A transparent proxy that adds full CRTA chain attestation to any Ollama or
            llama.cpp agent — no model changes, no cloud dependency, offline-verifiable.
          </p>
          <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-200/80 mb-6 max-w-3xl">
            <span className="font-semibold text-amber-300">Quick-win target:</span> Hermes 3 running via Ollama on a local machine — the most common ungoverned Federal AI deployment today. One sidecar process converts it to a fully auditable, compliance-evidenced system.
          </div>

          <div className="flex flex-wrap gap-3">
            <Link href="/nucleus-multi-agent" className="flex items-center gap-1.5 text-xs font-mono text-primary border border-primary/30 rounded px-3 py-1.5 hover:bg-primary/8 transition-colors">
              <Cpu className="w-3.5 h-3.5" /> Multi-Cognitive Chain
            </Link>
            <Link href="/nucleus-ai-integrity" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">
              <Cpu className="w-3.5 h-3.5" /> AI Integrity Chain
            </Link>
            <Link href="/neurpac-how-it-works" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">
              <ExternalLink className="w-3.5 h-3.5" /> Full PCM Portfolio
            </Link>
            <button onClick={() => setModalOpen(true)} className="flex items-center gap-1.5 text-xs font-mono text-cyan-400 border border-cyan-500/30 rounded px-3 py-1.5 hover:bg-cyan-500/8 transition-colors ml-auto">
              <ExternalLink className="w-3.5 h-3.5" /> Local Agent Brief ↗
            </button>
          </div>
        </div>

        <ScrollReveal>
        {/* ── The deployment problem ───────────────────────────────── */}
        <div className="rounded-xl border border-red-500/20 bg-red-500/5 px-6 py-5 space-y-3">
          <div className="flex items-center gap-2 text-red-300 font-semibold">
            <AlertTriangle className="w-4 h-4" />
            The ungoverned local agent deployment — the most common AI risk in Federal environments
          </div>
          <div className="font-mono text-xs bg-background/60 rounded-lg border border-border/30 p-4 space-y-1 text-muted-foreground">
            <div className="text-muted-foreground/50 mb-2"># Typical Federal contractor setup — zero governance</div>
            <div className="text-green-400">$ ollama run hermes3</div>
            <div className="text-green-400">$ python agent.py --model ollama/hermes3 --tools search,db</div>
            <div className="text-muted-foreground/40 mt-2"># No model provenance check. No system prompt attestation.</div>
            <div className="text-muted-foreground/40"># No tool call receipts. No session audit trail. No offline bundle.</div>
            <div className="text-muted-foreground/40"># An IG audit finds: nothing.</div>
          </div>
          <div className="text-sm text-muted-foreground">
            FAM-LA answers this with a single command — run the Nucleus governance proxy alongside Ollama. Agent framework connects to <span className="font-mono text-primary">localhost:11435</span> instead of <span className="font-mono text-muted-foreground">:11434</span>. Everything else is unchanged.
          </div>
          <div className="font-mono text-xs bg-background/60 rounded-lg border border-primary/20 p-4 space-y-1 text-muted-foreground">
            <div className="text-muted-foreground/50 mb-2"># With Nucleus governance wrapper — full CRTA chain</div>
            <div className="text-green-400">$ ollama serve  <span className="text-muted-foreground/50"># unchanged — stays on :11434</span></div>
            <div className="text-primary">$ nucleus-wrap --upstream localhost:11434 --port 11435 --key ./session.key</div>
            <div className="text-green-400">$ python agent.py --model ollama/hermes3 --base-url localhost:11435 --tools search,db</div>
            <div className="text-cyan-300 mt-2">[LMGW] GGUF-PR: hermes-3-llama-3.1-8b.Q4_K_M.gguf verified ✓</div>
            <div className="text-cyan-300">[LMGW] Session root: a4f2e1... · envelope hash: 9c3d88...</div>
            <div className="text-cyan-300">[LMGW] Round 0: context-crta=b7a... tool-crta=c2f... output-crta=d1e...</div>
            <div className="text-cyan-300">[LMGW] Bundle written: ./audit/lmgw-2025-07-16.json ✓</div>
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
                        <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Why it matters</div>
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
                          <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Standards</div>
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

        {/* ── Live wrapper demo ────────────────────────────────────── */}
        <div>
          <h2 className="text-xl font-bold mb-2">Live Governance Wrapper Simulation</h2>
          <p className="text-sm text-muted-foreground mb-5">
            Simulates wrapping a Hermes-3 Federal procurement analyst session: GGUF provenance
            check, RAG context Merkle, tool-call integrity chain, per-round receipt, and full
            offline audit bundle — all computed in your browser with Web Crypto.
          </p>
          <WrapperDemo />
        </div>
        </ScrollReveal>

        <ScrollReveal delay={100}>
        {/* ── Back propagation summary ─────────────────────────────── */}
        <div className="rounded-xl border border-border/40 bg-card/40 px-6 py-5 space-y-4">
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest">End-to-end AI governance — full platform propagation</div>
          <div className="grid sm:grid-cols-2 gap-4 text-sm">
            {[
              { label: "OLES-CR bundles", via: "Offline Verifier", desc: "Local agent audit packs import into the same Nucleus offline verifier used by Verified Legal AI — one verifier for all deployment types." },
              { label: "GGUF-PR + TCIR-CR", via: "VeriGate Chain", desc: "Model provenance and tool-call integrity receipts integrate into the VeriGate CRTA root — the same chain that attests video/image anchors now attests local agent sessions." },
              { label: "AICE-CR envelope", via: "Guardian Posse QS", desc: "Compliance envelope assertions map directly to CMMC L2 and FedRAMP controls tracked in the Guardian Posse compliance tools." },
              { label: "LMGW-CR + MAOR-CR", via: "Full Chain Audit", desc: "A multi-agent Hermes deployment (orchestrator + specialists) chains LMGW-CR per agent into the MAOR-CR delegation chain — one session root for the entire agentic workflow." },
            ].map(row => (
              <div key={row.label} className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-primary/70">{row.label}</span>
                  <ArrowRight className="w-3 h-3 text-muted-foreground/40" />
                  <span className="font-mono text-xs text-cyan-300">{row.via}</span>
                </div>
                <div className="text-xs text-muted-foreground">{row.desc}</div>
              </div>
            ))}
          </div>
        </div>
        </ScrollReveal>

        <ScrollReveal delay={120}>
        {/* ── Family summary ───────────────────────────────────────── */}
        <div className="rounded-xl border border-border/40 bg-card/40 px-6 py-5">
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-4">FAM-LA · Patent Summary</div>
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
            Stage: <span className="text-primary/70 font-mono">PREPARING</span>. Next free: <span className="font-mono text-primary/70">GP-#381 · PCM-CCLXVIII</span>.
            FAM-LA integrates with FAM-AI (CWPR/TCIR), FAM-MC (MAOR/PIDC), FAM-LG (KVAC/FAIR), and the Nucleus core (GCQ/CRTA/APWR).
          </div>
        </div>
        </ScrollReveal>

        {/* ── Navigation ───────────────────────────────────────────── */}
        <div className="flex flex-wrap gap-3 pt-2 border-t border-border/20">
          <Link href="/nucleus-multi-agent" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">
            ← Multi-Cognitive Chain
          </Link>
          <Link href="/nucleus-codec" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">
            Nucleus Codec Demo →
          </Link>
          <Link href="/neurpac-how-it-works" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors ml-auto">
            Full PCM Portfolio →
          </Link>
        </div>
      </div>

      <LandingModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Local Agent Governance — Federal Deployment Brief"
        badge="FAM-LA · GP-#377–#380 · PREPARING"
        accent="cyan"
      >
        <p>FAM-LA converts any Ollama or llama.cpp agent into a fully governed, offline-verifiable, compliance-evidenced system — with one sidecar process and zero model changes.</p>
        <div className="space-y-3 mt-4">
          <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-4 space-y-2">
            <div className="text-xs font-mono text-cyan-300 uppercase tracking-wider mb-2">Four novel inventions</div>
            <div className="space-y-2 text-xs">
              <div><span className="font-mono text-cyan-300">LMGW-CR</span> — Local model governance wrapper; transparent proxy that adds full CRTA chain attestation per inference round</div>
              <div><span className="font-mono text-cyan-300">GGUF-PR</span> — GGUF provenance receipt; verifies model file identity via Merkle hash before any session starts</div>
              <div><span className="font-mono text-cyan-300">AICE-CR</span> — AI compliance envelope; binds CMMC L2 and FedRAMP control assertions into the session chain root</div>
              <div><span className="font-mono text-cyan-300">OLES-CR</span> — Offline evidence spine; generates a tamper-evident JSON audit bundle compatible with the Nucleus offline verifier</div>
            </div>
          </div>
          <div className="text-xs text-muted-foreground/60 font-mono">Satisfies: CMMC L2 AC.3.012 · FedRAMP AU-2 · OMB M-24-10 §3.b</div>
        </div>
      </LandingModal>
    </div>
  );
}
