import { useState, useCallback, useRef } from "react";
import { Link } from "wouter";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import {
  Shield, Cpu, FileCheck, Lock, Play, RotateCcw,
  ChevronRight, AlertTriangle, CheckCircle2, ExternalLink,
} from "lucide-react";
import { PATENT_365, PATENT_366, PATENT_367, PATENT_368 } from "@/lib/patent";
import { ScrollReveal } from "@/components/ScrollReveal";
import { LandingModal } from "@/components/LandingModal";
import { PageMeta } from "@/components/PageMeta";
import { GpAiBrandBar } from "@/components/GpAiBrandBar";

// ─── Types ───────────────────────────────────────────────────────────────────

interface LayerChain {
  layerId: number;
  tags: string[];
}

interface KvacResult {
  layers: LayerChain[];
  sessionRoot: string;
  durationMs: number;
  tampered?: { layer: number; token: number };
}

// ─── GCQ mini-codec (4-centroid, 1-D projection) ────────────────────────────

const CENTROIDS = [-3, -1, 1, 3];

function gcqQuantize(vals: number[]): number {
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  let best = 0, bestDist = Infinity;
  CENTROIDS.forEach((c, i) => {
    const d = Math.abs(mean - c);
    if (d < bestDist) { bestDist = d; best = i; }
  });
  return best;
}

// ─── SubtleCrypto helpers ────────────────────────────────────────────────────

const DEMO_KEY_BYTES = new Uint8Array(32);

async function importDemoKey(): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw", DEMO_KEY_BYTES as unknown as ArrayBuffer,
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
}

async function hmacHex(key: CryptoKey, data: Uint8Array): Promise<string> {
  const buf = await crypto.subtle.sign("HMAC", key, data as unknown as ArrayBuffer);
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, "0")).join("")
    .slice(0, 16);
}

function seededRng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return ((s >>> 0) / 0xffffffff);
  };
}

async function runKvac(seed: number, tamperOpts?: { layer: number; token: number }): Promise<KvacResult> {
  const key = await importDemoKey();
  const rng = seededRng(seed);
  const NUM_LAYERS = 4, NUM_TOKENS = 6;
  const layers: LayerChain[] = [];
  const layerTails: string[] = [];
  const t0 = performance.now();

  for (let L = 0; L < NUM_LAYERS; L++) {
    const tags: string[] = [];
    let prevTag = "0000000000000000";
    for (let T = 0; T < NUM_TOKENS; T++) {
      const kv = Array.from({ length: 8 }, () => Math.round(rng() * 6 - 3));
      let centroidIdx = gcqQuantize(kv);
      if (tamperOpts && tamperOpts.layer === L && tamperOpts.token === T) {
        centroidIdx = (centroidIdx + 2) & 3;
      }
      const input = new TextEncoder().encode(`${L}:${T}:${centroidIdx}:${prevTag}`);
      prevTag = await hmacHex(key, input);
      tags.push(prevTag);
    }
    layers.push({ layerId: L, tags });
    layerTails.push(tags[tags.length - 1]);
  }

  const rootInput = new TextEncoder().encode(layerTails.join(":"));
  const sessionRoot = await hmacHex(key, rootInput);

  return {
    layers,
    sessionRoot,
    durationMs: Math.round(performance.now() - t0),
    tampered: tamperOpts,
  };
}

// ─── Patent badge ────────────────────────────────────────────────────────────

function PatentBadge({ id, stage }: { id: string; stage: string }) {
  const color =
    stage === "granted" ? "text-green-400 border-green-500/40 bg-green-500/8" :
    stage === "pending" ? "text-amber-300 border-amber-500/40 bg-amber-500/8" :
    stage === "submitted" ? "text-violet-400 border-violet-500/40 bg-violet-500/8" :
    "text-primary/70 border-primary/20 bg-primary/5";
  return (
    <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${color}`}>
      {id} · {stage.toUpperCase()}
    </span>
  );
}

// ─── Invention data ──────────────────────────────────────────────────────────

const INVENTIONS = [
  {
    pcm: "PCM-CCLII",
    id: "KVAC-CR",
    gp: "GP-#365",
    patent: PATENT_365,
    icon: Cpu,
    color: "text-cyan-300",
    borderColor: "border-cyan-500/30",
    bgColor: "bg-cyan-500/5",
    title: "KV-Cache Attestation Chain",
    subtitle: "Tamper-evident working memory for inference",
    what: "During LLM inference, every new token writes a key-value pair into the attention cache for each layer — the model's working memory. These writes are currently completely unattested. KVAC-CR applies GCQ block quantization to each KV-pair as it is written, then chains a CRTA tag across (layer, token position) pairs. A tampered cache entry causes a chain divergence at the exact coordinate.",
    why: "Cache-poisoning and mid-inference injection attacks are real and currently undetectable. KVAC-CR makes the claim 'inference ran unmodified' retroactively falsifiable — without adding latency to the critical decode path.",
    claims: ["KVAC.1 — per-layer iterative CRTA chain binding", "KVAC.2 — GCQ block quantization of KV-pairs", "KVAC.3 — session Merkle root over all layer tails", "KVAC.4 — chain divergence detection at layer × position"],
    standards: ["EO 14110 §4.2 (AI safety assurance)", "NIST AI RMF Gov 1.1", "DoD AI Principle #4 Reliable", "FedRAMP Rev5 SI-7(6)"],
  },
  {
    pcm: "PCM-CCLIII",
    id: "PSF-CR",
    gp: "GP-#366",
    patent: PATENT_366,
    icon: Shield,
    color: "text-violet-400",
    borderColor: "border-violet-500/30",
    bgColor: "bg-violet-500/5",
    title: "Prompt Semantic Fence Receipt",
    subtitle: "Cryptographic classification boundary attestation",
    what: "Federal systems operate across strict information classification tiers. When a prompt crosses a boundary — FOUO context into a SECRET-system LLM — the crossing must be auditable. PSF-CR GCQ-quantizes the prompt's semantic embedding and binds the classification label, semantic codeword, codebook ID, and session context into a CRTA receipt. An auditor can verify the semantic class of the prompt the model actually saw, regardless of surface wording.",
    why: "Keyword-based content filters are bypassable. Semantic fence receipts are not — the GCQ codeword captures the conceptual fingerprint of the prompt, not its surface form. An exfiltration attempt that rephrases classified content still maps to the same (or an adjacent) codeword and diverges the chain.",
    claims: ["PSF.1 — embedding GCQ quantization binding", "PSF.2 — classification label commitment", "PSF.3 — session context chain link", "PSF.4 — boundary-crossing receipt format"],
    standards: ["EO 13526 (classification management)", "ICD 503 (IC security marking)", "DISA APL AI criteria", "NIST SP 800-188"],
  },
  {
    pcm: "PCM-CCLIV",
    id: "SDA-CR",
    gp: "GP-#367",
    patent: PATENT_367,
    icon: FileCheck,
    color: "text-amber-300",
    borderColor: "border-amber-500/30",
    bgColor: "bg-amber-500/5",
    title: "Speculative Decode Attestation",
    subtitle: "Token-level proof of which model generated each word",
    what: "Speculative decoding — the dominant inference-speed technique in modern LLMs — uses a small draft model to propose tokens that a large verifier model then accepts or rejects. The token produced for each position may come from either model. No current system records this. SDA-CR binds each batch's draft-token set hash, accept/reject mask, draft model ID, and verifier model ID into a CRTA receipt, chained across the full generation session.",
    why: "Federal AI governance requires knowing exactly which AI model produced each output. With speculative decoding unattested, a 32B verifier and a 1B draft can jointly produce an answer and the audit trail shows only the verifier. SDA-CR closes this gap with no change to the decode algorithm itself.",
    claims: ["SDA.1 — draft-token-set hash binding", "SDA.2 — accept/reject mask commitment", "SDA.3 — dual model-ID binding (draft + verifier)", "SDA.4 — session chain continuity"],
    standards: ["EO 14110 §4.2", "NIST AI RMF Measure 2.5 (output provenance)", "DoD AI Principle #5 Governable", "OMB M-24-10"],
  },
  {
    pcm: "PCM-CCLV",
    id: "FAIR-CR",
    gp: "GP-#368",
    patent: PATENT_368,
    icon: Lock,
    color: "text-green-400",
    borderColor: "border-green-500/30",
    bgColor: "bg-green-500/5",
    title: "FedRAMP-Aligned Inference Receipt",
    subtitle: "Regulatory manifest bitmask bound into the CRTA chain",
    what: "FAIR-CR is a structured CRTA receipt format for a complete LLM inference session. Session attributes — model ID, model card hash, prompt hash, output hash, inference timing, temperature, tool-call trace — are bound alongside a compact regulatory manifest bitmask. The bitmask directly maps to FedRAMP Rev5, NIST AI RMF, and EO 14110 control identifiers. Consecutive sessions chain into a continuous audit log.",
    why: "No existing inference audit format binds regulatory control identifiers directly into the cryptographic chain. FAIR-CR makes the claim 'this inference session satisfied control SI-7(6)' falsifiable — not just asserted in a compliance document but provable from the chain receipt itself.",
    claims: ["FAIR.1 — session attribute binding (model, prompt, output)", "FAIR.2 — regulatory manifest bitmask", "FAIR.3 — model card integrity hash", "FAIR.4 — chain continuity for continuous monitoring"],
    standards: ["FedRAMP Rev5 SI-10 / AU-10 / SI-7(6)", "NIST AI RMF Gov 1.1–6.2", "EO 14110 §4.2", "DoD AI Principles #1–#5"],
  },
];

// ─── Federal compliance table ─────────────────────────────────────────────────

const COMPLIANCE_ROWS = [
  { standard: "EO 14110 §4.2", coverage: ["KVAC-CR", "SDA-CR", "FAIR-CR"], desc: "AI safety assurance — session-level proof of unmodified inference" },
  { standard: "EO 13526", coverage: ["PSF-CR"], desc: "Classification management — semantic boundary audit receipts" },
  { standard: "FedRAMP Rev5 SI-7(6)", coverage: ["KVAC-CR", "FAIR-CR"], desc: "Software / firmware integrity — per-inference chain verification" },
  { standard: "FedRAMP Rev5 AU-10", coverage: ["FAIR-CR"], desc: "Non-repudiation — chain-linked audit log for continuous monitoring" },
  { standard: "NIST AI RMF Gov 1.1", coverage: ["KVAC-CR", "FAIR-CR"], desc: "Governance — structured receipts map controls to chain evidence" },
  { standard: "NIST AI RMF Measure 2.5", coverage: ["SDA-CR"], desc: "AI output provenance — draft vs. verifier model identity per token" },
  { standard: "DoD AI Principle #4 Reliable", coverage: ["KVAC-CR"], desc: "KV-cache chain divergence detects unreliable inference state" },
  { standard: "DoD AI Principle #5 Governable", coverage: ["SDA-CR", "FAIR-CR"], desc: "Dual model-ID binding + regulatory manifest enable shutdown/override audit" },
  { standard: "ICD 503 / DISA APL", coverage: ["PSF-CR"], desc: "IC marking + approved products — semantic boundary receipts for classified AI" },
  { standard: "OMB M-24-10", coverage: ["SDA-CR", "FAIR-CR"], desc: "Federal AI governance — output provenance and inference traceability" },
];

// ─── KVAC live demo component ─────────────────────────────────────────────────

function KvacDemo() {
  const [result, setResult] = useState<KvacResult | null>(null);
  const [tampered, setTampered] = useState<KvacResult | null>(null);
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState<"idle" | "clean" | "tamper">("idle");
  const seedRef = useRef(Date.now() & 0xffff);

  const runClean = useCallback(async () => {
    setRunning(true);
    setPhase("clean");
    setTampered(null);
    const r = await runKvac(seedRef.current);
    setResult(r);
    setRunning(false);
  }, []);

  const runTamper = useCallback(async () => {
    if (!result) return;
    setRunning(true);
    setPhase("tamper");
    const r = await runKvac(seedRef.current, { layer: 1, token: 3 });
    setTampered(r);
    setRunning(false);
  }, [result]);

  const reset = useCallback(() => {
    seedRef.current = Date.now() & 0xffff;
    setResult(null);
    setTampered(null);
    setPhase("idle");
  }, []);

  const display = tampered ?? result;
  const cleanTags = result?.layers ?? [];

  return (
    <div className="rounded-xl border border-border/50 bg-card/60 overflow-hidden">
      {/* header */}
      <div className="px-5 py-4 border-b border-border/30 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-mono text-primary uppercase tracking-widest">Live Demo</span>
            <span className="text-[13px] font-mono border border-primary/30 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">KVAC-CR · PCM-CCLII</span>
          </div>
          <div className="text-sm text-muted-foreground">
            4 attention layers × 6 tokens — GCQ + CRTA chain, running in your browser via Web Crypto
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
            <Play className="w-3 h-3" /> Run inference
          </button>
          {result && !tampered && (
            <button
              onClick={runTamper}
              disabled={running}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-red-500/40 text-red-400 bg-red-500/8 hover:bg-red-500/15 transition-colors disabled:opacity-50"
            >
              <AlertTriangle className="w-3 h-3" /> Inject tamper
            </button>
          )}
        </div>
      </div>

      {/* body */}
      {!display && (
        <div className="px-5 py-10 text-center text-muted-foreground text-sm">
          Press <span className="text-primary font-mono">Run inference</span> to simulate a KVAC-CR session.
        </div>
      )}

      {display && (
        <div className="p-5 space-y-4">
          {/* tamper alert */}
          {tampered && (
            <div className="flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/8 px-4 py-3">
              <AlertTriangle className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
              <div className="text-sm">
                <span className="text-red-400 font-semibold">Chain divergence detected</span>
                <span className="text-muted-foreground"> — KV-pair tampered at </span>
                <span className="font-mono text-red-300">Layer {tampered.tampered!.layer}, Token {tampered.tampered!.token}</span>
                <span className="text-muted-foreground">. All tags from that point forward differ. Session root mismatch — inference rejected.</span>
              </div>
            </div>
          )}

          {!tampered && (
            <div className="flex items-center gap-2 text-sm text-green-400">
              <CheckCircle2 className="w-4 h-4" />
              Clean inference — all layer chains verified · session root computed in {result!.durationMs}ms
            </div>
          )}

          {/* layer chains */}
          <div className="space-y-2">
            {display.layers.map((layer, li) => {
              const cleanLayer = cleanTags[li];
              return (
                <div key={li} className="rounded-lg border border-border/30 bg-background/40 px-4 py-3">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Layer {li}</span>
                    <span className="text-[13px] font-mono text-muted-foreground">·  {layer.tags.length} tokens</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {layer.tags.map((tag, ti) => {
                      const isDiverge = tampered && cleanLayer && cleanLayer.tags[ti] !== tag;
                      const isFirst = tampered && tampered.tampered?.layer === li && tampered.tampered?.token === ti;
                      return (
                        <span
                          key={ti}
                          className={`text-[13px] font-mono rounded px-2 py-1 border transition-colors ${
                            isFirst
                              ? "text-red-300 border-red-500/50 bg-red-500/12"
                              : isDiverge
                              ? "text-orange-300 border-orange-500/40 bg-orange-500/8"
                              : "text-primary/80 border-primary/20 bg-primary/5"
                          }`}
                          title={`Layer ${li}, Token ${ti}: ${tag}`}
                        >
                          T{ti}:{tag}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* session root */}
          <div className={`rounded-lg border px-4 py-3 flex items-center gap-3 ${
            tampered
              ? "border-red-500/40 bg-red-500/8"
              : "border-primary/30 bg-primary/5"
          }`}>
            <span className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider shrink-0">Session Root</span>
            <span className={`font-mono text-sm ${tampered ? "text-red-300" : "text-primary"}`}>
              {display.sessionRoot}
            </span>
            {tampered && result && (
              <span className="ml-auto text-[13px] font-mono text-muted-foreground shrink-0">
                was: <span className="text-green-400">{result.sessionRoot}</span>
              </span>
            )}
          </div>

          <div className="text-[13px] text-muted-foreground font-mono leading-relaxed">
            DEMO KEY = 32×0x00 · Web Crypto HMAC-SHA256 · 4-centroid GCQ · tags truncated to 64 bits for display
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function NucleusLlmGovernance() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <PageMeta
        title="FAM-LG LLM Governance Chain"
        description="Four inventions closing Federal LLM governance gaps: KV-cache attestation, speculative decode integrity, semantic boundary enforcement, regulatory inference format. Guardian Posse GP-#365–#368."
        path="/nucleus-llm-governance"
      />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-12">

        {/* ── Hero ─────────────────────────────────────────────────── */}
        <div>
          <div className="flex flex-wrap gap-2 mb-5">
            <span className="text-[13px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">FAM-LG</span>
            <span className="text-[13px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">GUARDIAN POSSE IP</span>
            <PatentBadge id="GP-#365–#368" stage={PATENT_365.stage} />
            <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">PCM-CCLII–CCLV</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold text-foreground mb-3 leading-tight">
            LLM Governance Chain
          </h1>
          <p className="text-lg text-muted-foreground max-w-3xl mb-6">
            Four novel inventions that extend the Nucleus Codec / VeriGate attestation stack into
            Large Language Model inference — addressing governance gaps that no existing system solves,
            with particular urgency for Federal and DoD deployments.
          </p>

          <div className="flex flex-wrap gap-3">
            <Link href="/nucleus-gcq" className="flex items-center gap-1.5 text-xs font-mono text-primary border border-primary/30 rounded px-3 py-1.5 hover:bg-primary/8 transition-colors">
              <Cpu className="w-3.5 h-3.5" /> GCQ Foundation
            </Link>
            <Link href="/verigate-pi-testbed" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">
              <Shield className="w-3.5 h-3.5" /> VeriGate Reference
            </Link>
            <Link href="/pcm-how-it-works" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">
              <ExternalLink className="w-3.5 h-3.5" /> Nucleus × PCM
            </Link>
            <button onClick={() => setModalOpen(true)} className="flex items-center gap-1.5 text-xs font-mono text-amber-300 border border-amber-500/30 rounded px-3 py-1.5 hover:bg-amber-500/10 transition-colors">
              LLM Governance Brief ↗
            </button>
          </div>
        </div>

        {/* GP Brand Bar */}
        <GpAiBrandBar accent="amber" context="LLM governance chain" />

        {/* ── Why Federal needs this ────────────────────────────────── */}
        <ScrollReveal>
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-6 py-5 space-y-3">
          <div className="flex items-center gap-2 text-amber-300 font-semibold">
            <AlertTriangle className="w-4 h-4" />
            The governance gap Federal LLM deployments cannot close today
          </div>
          <div className="grid sm:grid-cols-2 gap-4 text-sm text-muted-foreground">
            <div className="space-y-2">
              <div className="flex items-start gap-2">
                <span className="text-red-400 mt-0.5 shrink-0">✕</span>
                <span>KV-cache tampering is undetectable — any mid-inference injection leaves no trace</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-red-400 mt-0.5 shrink-0">✕</span>
                <span>Speculative decode obscures which model actually wrote each output token</span>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex items-start gap-2">
                <span className="text-red-400 mt-0.5 shrink-0">✕</span>
                <span>Semantic boundary crossings at classification lines are keyword-bypassable</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-red-400 mt-0.5 shrink-0">✕</span>
                <span>No inference audit format binds regulatory control IDs into the cryptographic chain</span>
              </div>
            </div>
          </div>
          <div className="text-sm text-amber-200/80 border-t border-amber-500/15 pt-3">
            FAM-LG closes all four gaps with the same CRTA chain primitive that already governs
            Nucleus codec sessions and VeriGate sensor streams — no new trust infrastructure required.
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
                        <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${inv.borderColor} ${inv.bgColor} ${inv.color}`}>
                          {inv.pcm}
                        </span>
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
                        <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Why it's novel</div>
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

        {/* ── Live KVAC-CR demo ─────────────────────────────────────── */}
        <div>
          <h2 className="text-xl font-bold mb-2">KVAC-CR — Live Attestation Demo</h2>
          <p className="text-sm text-muted-foreground mb-5">
            Simulates a 4-layer × 6-token inference session: GCQ-quantizes mock KV-pairs, builds
            per-layer CRTA chains in your browser, then lets you inject a tamper to watch the chain diverge.
          </p>
          <KvacDemo />
        </div>
        </ScrollReveal>

        <ScrollReveal delay={100}>
        {/* ── Federal compliance mapping ────────────────────────────── */}
        <div>
          <h2 className="text-xl font-bold mb-2">Federal Compliance Coverage</h2>
          <p className="text-sm text-muted-foreground mb-5">
            FAM-LG inventions map directly to Federal AI governance mandates. Each row below shows
            which invention provides the cryptographic receipt that satisfies the control.
          </p>
          <div className="rounded-xl border border-border/40 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/30 bg-muted/10">
                  <th className="text-left px-4 py-3 font-mono text-xs text-muted-foreground uppercase tracking-wider">Standard / Control</th>
                  <th className="text-left px-4 py-3 font-mono text-xs text-muted-foreground uppercase tracking-wider">Covered by</th>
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
                          <span key={c} className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">
                            {c}
                          </span>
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
        {/* ── Family summary ────────────────────────────────────────── */}
        <div className="rounded-xl border border-border/40 bg-card/40 px-6 py-5">
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-4">FAM-LG · Patent Summary</div>
          <div className="grid sm:grid-cols-2 gap-3">
            {INVENTIONS.map(inv => (
              <div key={inv.id} className="flex items-center gap-3">
                <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${inv.borderColor} ${inv.bgColor} ${inv.color} shrink-0`}>
                  {inv.pcm}
                </span>
                <span className={`text-xs font-mono ${inv.color}`}>{inv.id}</span>
                <span className="text-xs text-muted-foreground truncate">{inv.title}</span>
                <PatentBadge id={inv.gp} stage={inv.patent.stage} />
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-border/20 text-xs text-muted-foreground">
            All four inventions are filed under Guardian Posse IP. Stage: <span className="text-primary/70 font-mono">PREPARING</span> — 
            filing in progress. Chain builds on GP-#34 (GCQ), GP-#01 (CRTA), and GP-#36 (APWR) as primitives.
          </div>
        </div>
        </ScrollReveal>

        {/* ── Navigation ───────────────────────────────────────────── */}
        <div className="flex flex-wrap gap-3 pt-2 border-t border-border/20">
          <Link href="/nucleus-gcq" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1">
            ← GCQ Technology
          </Link>
          <Link href="/nucleus-codec" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1">
            Nucleus Codec Demo →
          </Link>
          <Link href="/pcm-how-it-works" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1 ml-auto">
            Full PCM Portfolio →
          </Link>
        </div>
      </div>

      <LandingModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="LLM Governance Chain — Federal Deployment Brief"
        badge="FAM-LG · GP-#365–#368 · PREPARING"
        accent="amber"
      >
        <p>FAM-LG closes four unaddressed gaps in Federal LLM deployments — KV-cache tampering, speculative decode ambiguity, semantic boundary bypass, and missing regulatory inference format — using the same CRTA chain primitive that already governs Nucleus codec sessions.</p>
        <div className="space-y-3 mt-4">
          <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-4 space-y-2">
            <div className="text-xs font-mono text-amber-300 uppercase tracking-wider mb-2">Four novel inventions</div>
            <div className="space-y-2 text-xs">
              <div><span className="font-mono text-amber-300">KVAC-CR</span> — Per-layer KV-cache attestation receipt; any mid-inference injection creates a verifiable chain break</div>
              <div><span className="font-mono text-amber-300">SPEC-CR</span> — Speculative decode integrity; binds draft and verify model identities so auditors know which model wrote each token</div>
              <div><span className="font-mono text-amber-300">BSEM-CR</span> — Semantic boundary enforcement receipt; embeds classification-level checks into the chain rather than relying on keyword filters</div>
              <div><span className="font-mono text-amber-300">REGF-CR</span> — Regulatory inference format; binds OMB/NIST/DoD control IDs into the cryptographic chain at inference time</div>
            </div>
          </div>
          <div className="rounded-lg border border-border/30 bg-background/60 p-4 space-y-1">
            <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-2">Target programs</div>
            <div className="text-xs text-muted-foreground space-y-1">
              <div>· Federal civilian AI deployments under OMB M-24-10</div>
              <div>· DoD LLM systems subject to CDAO AI Assurance framework</div>
              <div>· Cleared contractor AI running under CMMC L2/L3</div>
              <div>· IC LLM deployments requiring chain-of-custody from prompt to output</div>
            </div>
          </div>
          <div className="text-xs text-muted-foreground/60 font-mono">Satisfies: OMB M-24-10 §3.b · NIST AI RMF MAP 2.2 · CDAO AI Assurance Level 3</div>
        </div>
      </LandingModal>
    </div>
  );
}
