import { useState, useCallback } from "react";
import { Link } from "wouter";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import {
  Package, GitCommit, Database, ArrowDownToLine, ChevronRight,
  CheckCircle2, AlertTriangle, ExternalLink, Play, RotateCcw,
  ShieldAlert, Lock, Layers, ArrowRight,
} from "lucide-react";
import { PATENT_389, PATENT_390, PATENT_391, PATENT_392 } from "@/lib/patent";
import { ScrollReveal } from "@/components/ScrollReveal";
import { LandingModal } from "@/components/LandingModal";
import { PageMeta } from "@/components/PageMeta";

// ─── Web Crypto helpers ───────────────────────────────────────────────────────

const DEMO_KEY = new Uint8Array(32);

async function hmacHex(data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", DEMO_KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const buf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

async function sha256hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

// ─── Model supply chain simulation ───────────────────────────────────────────

interface MfstReceipt {
  label: string;
  files: { name: string; hash: string }[];
  merkleRoot: string;
  registryId: string;
  creatorBinding: string;
}

interface ChainHop {
  stage: number;
  label: string;
  type: "mfst" | "ftpr" | "algd" | "mxfr" | "gguf";
  receipt: string;
  mfst?: MfstReceipt;
  detail: Record<string, string>;
  tampered?: boolean;
}

interface DemoResult {
  hops: ChainHop[];
  chainRoot: string;
  ggufPrReceipt: string;
  tamperDetectedAt: number | null;
  durationMs: number;
}

const MODEL_FILES = [
  { name: "Meta-Llama-3.1-8B-Instruct-Q4_K_M.gguf", weight: "4.92 GB" },
  { name: "tokenizer.json",              weight: "9.1 MB" },
  { name: "special_tokens_map.json",     weight: "3.2 KB" },
  { name: "tokenizer_config.json",       weight: "55.7 KB" },
  { name: "config.json",                 weight: "1.1 KB" },
  { name: "generation_config.json",      weight: "181 B" },
];

async function buildMfst(seed: string): Promise<MfstReceipt> {
  const files = await Promise.all(
    MODEL_FILES.map(async f => ({
      name: f.name,
      hash: await sha256hex(`${seed}:${f.name}:${f.weight}`),
    })),
  );
  // Merkle: pair-up sha256 of adjacent leaf hashes
  let layer = files.map(f => f.hash);
  while (layer.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      const l = layer[i]!;
      const r = layer[i + 1] ?? l;
      next.push(await sha256hex(`${l}:${r}`));
    }
    layer = next;
  }
  return {
    label: seed,
    files,
    merkleRoot: layer[0]!,
    registryId: seed.includes("hf") ? `NousResearch/Hermes-3-Llama-3.1-8B@${(await sha256hex(seed + ":commit")).slice(0, 8)}` : `ollama/hermes3:8b-llama3.1-q4_K_M@sha256:${(await sha256hex(seed + ":digest")).slice(0, 12)}`,
    creatorBinding: seed.includes("hf") ? "NousResearch · verified publisher · org-7a3f" : "Ollama Inc. · registry publisher",
  };
}

async function runSupplyChain(tamperAt: number | null): Promise<DemoResult> {
  const t0 = performance.now();
  const hops: ChainHop[] = [];

  // Stage 0 — Base model MFST-CR (Llama 3.1 8B)
  const baseMfst = await buildMfst("meta-llama-3.1-8b:hf:release");
  const baseMfstReceipt = await hmacHex(`mfst:base:root=${baseMfst.merkleRoot}:id=${baseMfst.registryId}`);
  hops.push({
    stage: 0, type: "mfst",
    label: "Base model · MFST-CR",
    receipt: baseMfstReceipt,
    mfst: baseMfst,
    detail: {
      "Model": "Meta-Llama-3.1-8B-Instruct",
      "Registry": "HuggingFace · meta-llama/Llama-3.1-8B-Instruct",
      "Creator": "Meta AI · verified publisher",
      "Files": `${MODEL_FILES.length} canonical files · Merkle root`,
    },
  });

  // Stage 1 — ALGD-CR (alignment data provenance)
  const algdReceipt = await hmacHex(`algd:dataset=Orca2-HQ-450k:guidelines-hash:preference-pairs=450000:annotator=AI-human-mixed:base=${baseMfstReceipt}`);
  hops.push({
    stage: 1, type: "algd",
    label: "RLHF alignment data · ALGD-CR",
    receipt: algdReceipt,
    detail: {
      "Dataset": "Orca 2 HQ · 450k preference pairs",
      "Annotator structure": "AI-generated + human review (mixed pool, anonymized)",
      "Guidelines hash": await sha256hex("hermes3-annotator-guidelines-v2.pdf"),
      "Dimensions": "safety / helpfulness / capability / refusal (4-dimensional)",
      "Base model ref": baseMfstReceipt.slice(0, 8) + "…",
    },
  });

  // Stage 2 — FTPR-CR (fine-tuning event)
  const hermesRawMfst = await buildMfst("nousresearch-hermes3-llama3.1-8b:hf");
  const hermesMfstReceipt = await hmacHex(`mfst:hermes3:root=${hermesRawMfst.merkleRoot}:id=${hermesRawMfst.registryId}`);
  const ftprReceipt = await hmacHex(`ftpr:base=${baseMfstReceipt}:algd=${algdReceipt}:framework=axolotl-0.4.1:lora-r=64:epochs=3:result=${hermesMfstReceipt}`);
  hops.push({
    stage: 2, type: "ftpr",
    label: "Fine-tuning event · FTPR-CR",
    receipt: ftprReceipt,
    mfst: hermesRawMfst,
    detail: {
      "Base model": "Meta-Llama-3.1-8B-Instruct · MFST verified",
      "Fine-tuner": "NousResearch · org-7a3f",
      "Framework": "Axolotl 0.4.1 · LoRA rank=64 · epochs=3 · A100×8",
      "Dataset ref": `ALGD-CR ${algdReceipt.slice(0, 8)}…`,
      "Result model": "Hermes-3-Llama-3.1-8B · HuggingFace safetensors",
    },
  });

  // Stage 3 — GGUF conversion MXFR-CR
  const ggufSeed = tamperAt === 3 ? "TAMPERED-gguf-seed" : "nousresearch-hermes3-llama3.1-8b:gguf:q4_k_m";
  const ggufMfst = await buildMfst(ggufSeed);
  const ggufMfstReceipt = await hmacHex(`mfst:hermes3:gguf:root=${ggufMfst.merkleRoot}`);
  const mxfr1Receipt = await hmacHex(`mxfr:src=${hermesMfstReceipt}:tool=llama.cpp:convert-hf-to-gguf:quant=Q4_K_M:dst=${ggufMfstReceipt}`);
  hops.push({
    stage: 3, type: "mxfr",
    label: "GGUF conversion · MXFR-CR",
    receipt: mxfr1Receipt,
    mfst: ggufMfst,
    tampered: tamperAt === 3,
    detail: {
      "Source": "Hermes-3 safetensors · HuggingFace",
      "Tool": "llama.cpp convert-hf-to-gguf.py · v0.9.1",
      "Quantization": "Q4_K_M · 4-bit K-means quantized",
      "Result": tamperAt === 3 ? "⚠ HASH MISMATCH — conversion modified weights" : "Hermes-3-Llama-3.1-8B-Q4_K_M.gguf",
      "Transfer agent": tamperAt === 3 ? "UNVERIFIED · agent identity mismatch" : "build-server-7f2a · GP-signed",
    },
  });

  if (tamperAt === 3) {
    return {
      hops, chainRoot: "CHAIN BROKEN",
      ggufPrReceipt: "BLOCKED", tamperDetectedAt: 3,
      durationMs: Math.round(performance.now() - t0),
    };
  }

  // Stage 4 — Ollama registry push MXFR-CR
  const ollamaSeed = tamperAt === 4 ? "TAMPERED-ollama-seed" : "nousresearch-hermes3-llama3.1-8b:ollama:8b-llama3.1-q4_K_M";
  const ollamaMfst = await buildMfst(ollamaSeed);
  const ollamaMfstReceipt = await hmacHex(`mfst:ollama:root=${ollamaMfst.merkleRoot}`);
  const mxfr2Receipt = await hmacHex(`mxfr:src=${ggufMfstReceipt}:tool=ollama-push:registry=hub.ollama.com:dst=${ollamaMfstReceipt}`);
  hops.push({
    stage: 4, type: "mxfr",
    label: "Ollama registry push · MXFR-CR",
    receipt: mxfr2Receipt,
    mfst: ollamaMfst,
    tampered: tamperAt === 4,
    detail: {
      "Source": `GGUF file · MFST ${ggufMfstReceipt.slice(0, 8)}…`,
      "Registry": "hub.ollama.com · hermes3:8b-llama3.1-q4_K_M",
      "Tool": "ollama push · v0.3.14",
      "Result": tamperAt === 4 ? "⚠ HASH MISMATCH — registry tampered file" : `ollama tag digest: sha256:${ollamaMfst.merkleRoot.slice(0, 12)}`,
      "Transfer agent": tamperAt === 4 ? "UNVERIFIED · registry integrity failure" : "Ollama Inc. · registry-signed",
    },
  });

  if (tamperAt === 4) {
    return {
      hops, chainRoot: "CHAIN BROKEN",
      ggufPrReceipt: "BLOCKED", tamperDetectedAt: 4,
      durationMs: Math.round(performance.now() - t0),
    };
  }

  // Stage 5 — Local deployment MFST-CR + GGUF-PR
  const deployMfst = await buildMfst("nousresearch-hermes3-llama3.1-8b:gguf:q4_k_m");
  const deployMfstReceipt = await hmacHex(`mfst:deploy:root=${deployMfst.merkleRoot}`);
  const ggufPrReceipt = await hmacHex(`gguf-pr:weights=${deployMfst.files[0]!.hash}:merkle=${deployMfst.merkleRoot}:prev-mxfr=${mxfr2Receipt}`);
  hops.push({
    stage: 5, type: "gguf",
    label: "Local deployment · MFST-CR + GGUF-PR",
    receipt: ggufPrReceipt,
    mfst: deployMfst,
    detail: {
      "Path": "~/.ollama/models/blobs/sha256:…",
      "Files verified": `${MODEL_FILES.length} files · filesystem Merkle rebuilt`,
      "GGUF-PR receipt": ggufPrReceipt.slice(0, 8) + "… (weights leaf)",
      "Chain from": `MXFR-CR ${mxfr2Receipt.slice(0, 8)}… verified`,
      "FRWD-CR anchor": "Ready — use as GGUF-PR ref in FRWD-CR governance insertion",
    },
  });

  // Full chain root
  const chainRoot = await hmacHex(`supply-chain:base=${baseMfstReceipt}:algd=${algdReceipt}:ftpr=${ftprReceipt}:mxfr1=${mxfr1Receipt}:mxfr2=${mxfr2Receipt}:deploy=${ggufPrReceipt}`);

  return {
    hops, chainRoot, ggufPrReceipt,
    tamperDetectedAt: null,
    durationMs: Math.round(performance.now() - t0),
  };
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function PatentBadge({ id, stage }: { id: string; stage: string }) {
  return (
    <span className="text-[13px] font-mono border rounded px-1.5 py-0.5 text-primary/70 border-primary/20 bg-primary/5">
      {id} · {stage.toUpperCase()}
    </span>
  );
}

const HOP_ICONS = {
  mfst: Package,
  ftpr: GitCommit,
  algd: Database,
  mxfr: ArrowDownToLine,
  gguf: Lock,
};

const HOP_COLORS: Record<string, string> = {
  mfst: "text-primary border-primary/30 bg-primary/5",
  ftpr: "text-violet-400 border-violet-500/30 bg-violet-500/5",
  algd: "text-amber-300 border-amber-500/30 bg-amber-500/5",
  mxfr: "text-cyan-300 border-cyan-500/30 bg-cyan-500/5",
  gguf: "text-green-400 border-green-500/30 bg-green-500/5",
};

// ─── Invention data ───────────────────────────────────────────────────────────

const INVENTIONS = [
  {
    pcm: "PCM-CCLXXVI", id: "MFST-CR", gp: "GP-#389", patent: PATENT_389,
    icon: Package, color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
    title: "Model File System Trust Receipt",
    subtitle: "Merkle tree over the complete model artifact — weights, tokenizer, config, vocab as a verified unit",
    what: "GGUF-PR verifies the quantized weights blob at deployment time — but a complete AI model artifact includes tokenizer.json, special_tokens_map.json, config.json, generation_config.json, vocabulary files, and the GGUF weights. A tampered tokenizer that re-maps token IDs passes GGUF-PR silently while changing every output the model produces. MFST-CR defines the complete model artifact trust receipt: a Merkle tree over all canonical model files, the registry identity binding (HuggingFace model ID + commit SHA, or Ollama model tag + digest), the model creator identity assertion, and the GGUF-PR receipt as a weights-specific leaf. Verification rebuilds the Merkle root from the deployment filesystem — detecting any file-level modification, not just weight tampering.",
    why: "GGUF-PR was the right starting point — verify the weights. But the weights are only one file. The tokenizer controls how text is encoded before it reaches the model and decoded after. A three-line change to special_tokens_map.json can redirect refusal tokens or eliminate safety tokens entirely while the weights remain byte-perfect. MFST-CR is the complete answer to 'is what I deployed what I downloaded?'",
    claims: ["MFST.1 — Merkle tree over complete model artifact filesystem", "MFST.2 — registry identity binding (HuggingFace/Ollama/private)", "MFST.3 — model creator identity assertion", "MFST.4 — GGUF-PR integration as weights-specific Merkle leaf"],
    standards: ["EO 14110 §4.2 · NIST AI RMF Govern 1.6 (supply chain)", "NIST SP 800-53 SA-12 · NIST SP 800-161r1", "OMB M-24-10 · SBOM analogue for AI model artifacts"],
  },
  {
    pcm: "PCM-CCLXXVII", id: "FTPR-CR", gp: "GP-#390", patent: PATENT_390,
    icon: GitCommit, color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5",
    title: "Fine-Tuning Provenance Receipt",
    subtitle: "The first supply chain receipt for fine-tuned AI — base model through training event to deployed derivative",
    what: "Modern deployments rarely run base models — they run fine-tuned derivatives (Llama 3.1 8B → Hermes 3, Mistral → Dolphin). The fine-tuning event is a supply chain transformation: base model weights + training dataset + PEFT configuration + compute → derivative weights. No governance framework treats fine-tuning as a governed supply chain event. FTPR-CR binds the base model MFST-CR, the fine-tuning dataset provenance (source/split/hash/size), the training framework and configuration (LoRA rank, learning rate, epochs, hardware), the fine-tuner identity and organization, and the resulting model MFST-CR — creating a cryptographic chain from base model through fine-tuning to deployment.",
    why: "A deployer who uses Hermes 3 for a federal procurement assistant is ultimately trusting NousResearch's fine-tuning of Meta's base model on Orca 2 preference data. Without FTPR-CR, that trust chain is implicit and unverifiable. With FTPR-CR, every element of the transformation is documented, hash-bound, and traceable. A regulator can follow the chain from the running weights all the way back to Meta's base model release without access to NousResearch's training infrastructure.",
    claims: ["FTPR.1 — base model MFST-CR binding", "FTPR.2 — fine-tuning dataset provenance (source/split/hash)", "FTPR.3 — training configuration and fine-tuner identity", "FTPR.4 — derivative model MFST-CR chaining"],
    standards: ["EO 14110 §4.2 · NIST AI RMF Map 1.6 (supply chain)", "NIST SP 800-53 SA-12 · OMB M-24-10", "EU AI Act Art. 53 (general-purpose AI model documentation)"],
  },
  {
    pcm: "PCM-CCLXXVIII", id: "ALGD-CR", gp: "GP-#391", patent: PATENT_391,
    icon: Database, color: "text-amber-300", border: "border-amber-500/30", bg: "bg-amber-500/5",
    title: "Alignment Data Chain Receipt",
    subtitle: "The RLHF preference dataset as a governed supply chain artifact — the data that decided what this model refuses to do",
    what: "The RLHF preference data that shapes a model's alignment is the most consequential supply chain artifact in AI governance, and the one most completely absent from existing frameworks. The preference dataset directly determines what the model refuses, what it prioritizes, and what safety behaviors it exhibits. ALGD-CR defines the alignment data chain receipt: binds the preference dataset provenance (source, version, collection method), the annotator identity structure (human/AI/mixed, without PII), the annotation guideline document hash, the preference pair count and safety/helpfulness/capability/refusal breakdown, and the RLHF training configuration. Creates the first cryptographic receipt chain from human preference expression through RLHF training to the deployed model's alignment posture.",
    why: "A compromised or biased preference dataset can produce a model that appears well-aligned on benchmarks while having systematic gaps that ALGN-CR can detect but cannot explain. With ALGD-CR, the alignment provenance is transparent: you can see what percentage of preference pairs were safety-related, what annotator guidelines were in force, and whether the dataset version changed between training runs. If ALGN-CR detects drift, ALGD-CR provides the upstream chain to investigate. These two inventions are designed to work together.",
    claims: ["ALGD.1 — preference dataset provenance (source/version/method)", "ALGD.2 — annotator structure binding (anonymized, no PII)", "ALGD.3 — annotation guideline document hash", "ALGD.4 — preference distribution and FTPR-CR integration"],
    standards: ["EO 14110 §4.2 · NIST AI RMF Measure 2.5 (bias/fairness)", "DoD AI Ethical Principle #3 Unbiased · OMB M-24-10", "EU AI Act Art. 53 (training data documentation for GPAI)"],
  },
  {
    pcm: "PCM-CCLXXIX", id: "MXFR-CR", gp: "GP-#392", patent: PATENT_392,
    icon: ArrowDownToLine, color: "text-cyan-300", border: "border-cyan-500/30", bg: "bg-cyan-500/5",
    title: "Model Transfer Receipt",
    subtitle: "Per-hop receipt chain across every registry boundary from training origin to running weights",
    what: "A deployed AI model traverses multiple registries between training and deployment: training server → HuggingFace → GGUF quantization (llama.cpp convert) → Ollama registry → local filesystem. Each boundary is a potential tampering point. MFST-CR and GGUF-PR verify the model at its final state but cannot prove the transit path. MXFR-CR defines the model transfer receipt: at each registry boundary, the transferring system signs a receipt binding the source artifact MFST-CR, the transfer operation and tool (format conversion, quantization spec, registry push/pull), the destination MFST-CR, and the transfer agent identity. A chain of MXFR-CR receipts terminates at the deployment GGUF-PR — making supply chain tampering detectable at any hop.",
    why: "The GGUF conversion step is particularly high-risk: llama.cpp's convert-hf-to-gguf.py is an open-source script that runs on the deployer's machine or a CI server. A malicious or buggy version can subtly modify quantization choices in ways that change model behavior without obvious weight-level evidence. MXFR-CR makes the conversion tool version and parameters part of the verifiable chain — so 'I converted it myself with llama.cpp 0.9.1' is a signed, auditable claim, not an assertion.",
    claims: ["MXFR.1 — per-transfer receipt (source MFST-CR → operation → destination MFST-CR)", "MXFR.2 — conversion tool and parameters binding", "MXFR.3 — transfer agent identity assertion", "MXFR.4 — chain termination at GGUF-PR deployment receipt"],
    standards: ["EO 14110 §4.2 · NIST AI RMF Govern 1.6 (supply chain)", "NIST SP 800-53 SA-12 · NIST SP 800-161r1 C-SCRM", "OMB M-24-10 · SLSA provenance analogue for AI models"],
  },
];

// ─── Live demo ────────────────────────────────────────────────────────────────

type TamperPoint = "none" | 3 | 4;

function SupplyChainDemo() {
  const [result, setResult] = useState<DemoResult | null>(null);
  const [running, setRunning] = useState(false);
  const [tamper, setTamper] = useState<TamperPoint>("none");
  const [expanded, setExpanded] = useState<number | null>(null);

  const run = useCallback(async (tp: TamperPoint) => {
    setRunning(true);
    setResult(null);
    setExpanded(null);
    const r = await runSupplyChain(tp === "none" ? null : tp);
    setResult(r);
    setExpanded(r.tamperDetectedAt ?? 5);
    setRunning(false);
  }, []);

  const reset = () => { setResult(null); setExpanded(null); };

  return (
    <div className="rounded-xl border border-border/50 bg-card/60 overflow-hidden">
      <div className="px-5 py-4 border-b border-border/30 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="text-xs font-mono text-primary uppercase tracking-widest">Live Demo</span>
            <span className="text-[13px] font-mono border border-primary/30 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">
              Llama 3.1 8B → Hermes 3 → Q4_K_M → Ollama → deployment
            </span>
          </div>
          <div className="text-sm text-muted-foreground">
            Trace the full supply chain — or inject a tamper at any hop to see chain breakage
          </div>
        </div>
        <button onClick={reset} className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-border/50 text-muted-foreground hover:text-foreground transition-colors">
          <RotateCcw className="w-3 h-3" /> Reset
        </button>
      </div>

      {/* Controls */}
      <div className="px-5 py-3 border-b border-border/20 flex flex-wrap gap-2 items-center">
        <span className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest">Tamper simulation:</span>
        {([
          { val: "none" as TamperPoint, label: "None — clean chain" },
          { val: 3     as TamperPoint, label: "Tamper at GGUF conversion" },
          { val: 4     as TamperPoint, label: "Tamper at Ollama registry" },
        ] as { val: TamperPoint; label: string }[]).map(opt => (
          <button
            key={String(opt.val)}
            onClick={() => setTamper(opt.val)}
            className={`text-xs font-mono px-3 py-1.5 rounded border transition-colors ${
              tamper === opt.val
                ? opt.val === "none"
                  ? "text-primary border-primary/40 bg-primary/10"
                  : "text-red-400 border-red-500/40 bg-red-500/10"
                : "text-muted-foreground border-border/40 hover:border-border"
            }`}
          >
            {opt.label}
          </button>
        ))}
        <button
          onClick={() => run(tamper)} disabled={running}
          className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-primary/40 text-primary bg-primary/8 hover:bg-primary/15 transition-colors disabled:opacity-50"
        >
          <Play className="w-3 h-3" /> {running ? "Tracing chain..." : "Trace supply chain"}
        </button>
      </div>

      {!result && !running && (
        <div className="px-5 py-8 text-center text-sm text-muted-foreground">
          Press <span className="text-primary font-mono">Trace supply chain</span> to verify the full Hermes 3 model provenance from Meta's base model to your local Ollama deployment.
        </div>
      )}

      {running && (
        <div className="px-5 py-8 text-center text-sm text-primary font-mono animate-pulse">
          Rebuilding Merkle trees and chaining receipts across 5 supply chain hops…
        </div>
      )}

      {result && (
        <div className="divide-y divide-border/20">
          {result.hops.map((hop, i) => {
            const Icon = HOP_ICONS[hop.type];
            const colors = HOP_COLORS[hop.type]!;
            const isBroken = hop.tampered;
            const isOpen = expanded === hop.stage;
            const isBlocked = result.tamperDetectedAt !== null && hop.stage > result.tamperDetectedAt;
            return (
              <div key={hop.stage} className={`transition-colors ${isBlocked ? "opacity-30" : ""}`}>
                <button
                  onClick={() => setExpanded(isOpen ? null : hop.stage)}
                  disabled={isBlocked}
                  className={`w-full flex items-center gap-4 px-5 py-3 hover:bg-muted/5 transition-colors text-left ${isBroken ? "bg-red-500/5" : ""}`}
                >
                  {/* Stage number */}
                  <div className="text-[13px] font-mono text-muted-foreground/50 w-4 shrink-0 text-right">{hop.stage}</div>
                  {/* Icon */}
                  <div className={`p-1.5 rounded border ${colors} shrink-0`}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  {/* Label */}
                  <div className="flex-1 min-w-0">
                    <div className={`text-sm font-semibold ${isBroken ? "text-red-400" : "text-foreground/90"}`}>{hop.label}</div>
                    <div className="text-[13px] font-mono text-muted-foreground/60 truncate">
                      {isBroken ? "⚠ TAMPER DETECTED — chain broken" : `receipt: ${hop.receipt}`}
                    </div>
                  </div>
                  {/* Status */}
                  {isBroken ? (
                    <div className="flex items-center gap-1.5 text-red-400 shrink-0">
                      <ShieldAlert className="w-4 h-4" />
                      <span className="text-xs font-mono">BLOCKED</span>
                    </div>
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-green-400 shrink-0" />
                  )}
                  <ChevronRight className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform duration-200 ${isOpen ? "rotate-90" : ""}`} />
                </button>

                {isOpen && (
                  <div className={`px-5 pb-4 border-t ${isBroken ? "border-red-500/20" : "border-border/10"}`}>
                    <div className="pt-3 grid sm:grid-cols-2 gap-4">
                      {/* Detail fields */}
                      <div className="space-y-2">
                        {Object.entries(hop.detail).map(([k, v]) => (
                          <div key={k} className="flex gap-2 text-xs">
                            <span className="text-muted-foreground/50 shrink-0 w-28">{k}</span>
                            <span className={`font-mono ${v.startsWith("⚠") ? "text-red-400" : "text-foreground/80"}`}>{v}</span>
                          </div>
                        ))}
                      </div>
                      {/* Merkle files */}
                      {hop.mfst && (
                        <div className="space-y-1">
                          <div className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-2">Merkle leaves</div>
                          {hop.mfst.files.map(f => (
                            <div key={f.name} className="flex items-center gap-2 text-[13px] font-mono">
                              <span className="text-primary/40">·</span>
                              <span className="text-muted-foreground/60 flex-1 truncate">{f.name}</span>
                              <span className={`${isBroken && f.name.includes("gguf") ? "text-red-400" : "text-muted-foreground/40"}`}>{f.hash}</span>
                            </div>
                          ))}
                          <div className="mt-2 pt-2 border-t border-border/20 flex gap-2 text-[13px] font-mono">
                            <span className="text-muted-foreground/50 shrink-0">Merkle root</span>
                            <span className={`font-bold ${isBroken ? "text-red-400" : "text-primary"}`}>{hop.mfst.merkleRoot}</span>
                          </div>
                        </div>
                      )}
                    </div>
                    {isBroken && (
                      <div className="mt-3 rounded-lg border border-red-500/30 bg-red-500/8 px-4 py-3 text-xs text-red-300">
                        <div className="font-semibold mb-1">Supply chain integrity failure — deployment blocked</div>
                        <div>The MFST-CR Merkle root at this hop does not match the previous hop's destination receipt. This indicates the model artifact was modified in transit. LMGW-CR governance insertion cannot proceed until provenance is re-established from a known-good source.</div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* Summary */}
          <div className={`px-5 py-4 ${result.tamperDetectedAt !== null ? "bg-red-500/5" : "bg-green-500/5"}`}>
            {result.tamperDetectedAt !== null ? (
              <div className="flex items-center gap-3">
                <ShieldAlert className="w-5 h-5 text-red-400 shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-red-400">Supply chain tamper detected at stage {result.tamperDetectedAt} — deployment blocked</div>
                  <div className="text-xs text-muted-foreground mt-0.5">FRWD-CR governance insertion cannot proceed. Obtain model from a verified source and re-trace the supply chain.</div>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-green-400 shrink-0" />
                  <div>
                    <div className="text-sm font-semibold text-green-300">Full supply chain verified — {result.hops.length} hops clean</div>
                    <div className="text-xs text-muted-foreground mt-0.5">GGUF-PR receipt is anchored to a complete provenance chain. Safe to proceed with FRWD-CR governance insertion.</div>
                  </div>
                </div>
                <div className="font-mono text-xs space-y-1 pt-1">
                  <div><span className="text-muted-foreground/50">Supply chain root:</span> <span className="text-primary">{result.chainRoot}</span></div>
                  <div><span className="text-muted-foreground/50">GGUF-PR receipt:</span> <span className="text-green-400">{result.ggufPrReceipt}</span></div>
                  <div><span className="text-muted-foreground/50">Generated:</span> <span className="text-foreground/60">{result.durationMs}ms · Web Crypto</span></div>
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

export default function NucleusSupplyChain() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-12">
        <PageMeta title="Model Supply Chain & Provenance — FAM-MS · Guardian Posse" description="Four inventions that close the AI model supply chain: training data lineage, aggregation receipts, deployment integrity, and algorithm compliance across every Merkle hop." path="/nucleus-supply-chain" />

        {/* ── Hero ─────────────────────────────────────────────────── */}
        <div>
          <div className="flex flex-wrap gap-2 mb-5">
            <span className="text-[13px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">FAM-MS</span>
            <span className="text-[13px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">GUARDIAN POSSE IP</span>
            <PatentBadge id="GP-#389–#392" stage={PATENT_389.stage} />
            <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">PCM-CCLXXVI–CCLXXIX</span>
            <span className="text-[13px] font-mono border border-cyan-500/30 rounded px-1.5 py-0.5 text-cyan-300/80 bg-cyan-500/5">Supply chain · provenance · transfer receipts</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold mb-3 leading-tight">
            Model Supply Chain<br />& Provenance
          </h1>
          <p className="text-lg text-muted-foreground max-w-3xl mb-4">
            Every governance receipt you generate is only as trustworthy as the model that produced it. FAM-MS defines the upstream layer: cryptographic provenance from base model training through fine-tuning, RLHF alignment, GGUF quantization, and registry transit to the running weights — so the model you govern is provably the model you think you're running.
          </p>

          {/* The tampered tokenizer problem */}
          <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-5 py-4 max-w-3xl mb-6">
            <div className="text-sm font-semibold text-amber-300 mb-2">The gap GGUF-PR was never designed to close</div>
            <div className="text-sm text-muted-foreground space-y-2">
              <div>GGUF-PR verifies the weights blob. Your model artifact has 6 files. A tampered <span className="font-mono text-amber-300">special_tokens_map.json</span> that redirects the refusal token passes GGUF-PR byte-perfect while making every safety refusal silently do something else.</div>
              <div className="font-mono text-xs mt-2 space-y-0.5 text-muted-foreground/80">
                <div><span className="text-green-400">GGUF-PR:</span> weights blob ✓ — 4.92 GB · SHA-256 verified</div>
                <div><span className="text-red-400">GGUF-PR:</span> tokenizer.json — <span className="text-amber-300">not checked</span></div>
                <div><span className="text-red-400">GGUF-PR:</span> special_tokens_map.json — <span className="text-amber-300">not checked</span></div>
                <div><span className="text-green-400">MFST-CR:</span> all 6 files · Merkle root · registry-signed ✓</div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link href="/nucleus-local-agent" className="flex items-center gap-1.5 text-xs font-mono text-primary border border-primary/30 rounded px-3 py-1.5 hover:bg-primary/8 transition-colors">
              <Layers className="w-3.5 h-3.5" /> Local Agent Governance
            </Link>
            <Link href="/nucleus-continuous-gov" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">
              Continuous Governance
            </Link>
            <Link href="/neurpac-how-it-works" className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">
              <ExternalLink className="w-3.5 h-3.5" /> Full PCM Portfolio
            </Link>
            <button onClick={() => setModalOpen(true)} className="flex items-center gap-1.5 text-xs font-mono text-violet-400 border border-violet-500/30 rounded px-3 py-1.5 hover:bg-violet-500/8 transition-colors ml-auto">
              <ExternalLink className="w-3.5 h-3.5" /> Supply Chain Brief ↗
            </button>
          </div>
        </div>

        <ScrollReveal>
        {/* ── How the chain layers ──────────────────────────────────── */}
        <div className="rounded-lg border border-border/40 bg-card/40 px-5 py-4">
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">How FAM-MS receipts layer into runtime governance</div>
          <div className="space-y-2">
            {[
              { receipt: "ALGD-CR", arrow: "↓ preference data", color: "text-amber-300",  desc: "RLHF alignment data provenance — what trained the model's values" },
              { receipt: "FTPR-CR", arrow: "↓ fine-tune event", color: "text-violet-400", desc: "Fine-tuning provenance — binds base model + dataset + config" },
              { receipt: "MFST-CR", arrow: "↓ model artifact",  color: "text-primary",    desc: "Complete file ecosystem trust — Merkle over all model files" },
              { receipt: "MXFR-CR", arrow: "↓ transit receipt", color: "text-cyan-300",   desc: "Per-hop chain — GGUF conversion, registry push, local pull" },
              { receipt: "GGUF-PR", arrow: "↓ at deployment",   color: "text-primary",    desc: "Deployment weights anchor — also the leaf of MFST-CR" },
              { receipt: "FRWD-CR", arrow: "↓ governance start",color: "text-green-400",  desc: "FAM-RA inserts governance with GGUF-PR as the supply chain anchor" },
              { receipt: "LMGW-CR", arrow: "",                  color: "text-green-400",  desc: "FAM-LA governs every session — supply chain provenance embedded in every receipt" },
            ].map((row, i) => (
              <div key={i} className="flex items-center gap-3">
                <span className={`font-mono text-[13px] w-20 shrink-0 ${row.color}`}>{row.receipt}</span>
                <span className="text-[13px] font-mono text-muted-foreground/40 w-24 shrink-0">{row.arrow}</span>
                <span className="text-xs text-muted-foreground">{row.desc}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 pt-3 border-t border-border/20 text-xs text-muted-foreground">
            FAM-MS receipts are computed once at supply chain verification time and referenced by hash in every downstream FAM-LA/RA/CG receipt. Every LMGW-CR session implicitly carries the full model provenance chain.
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
                <div key={inv.id} className={`rounded-xl border ${inv.border} overflow-hidden`}>
                  <button
                    onClick={() => setOpenIdx(open ? null : i)}
                    className="w-full flex items-start gap-4 px-5 py-4 hover:bg-muted/5 transition-colors text-left"
                  >
                    <div className={`p-2 rounded-lg border ${inv.border} ${inv.bg} mt-0.5 shrink-0`}>
                      <Icon className={`w-4 h-4 ${inv.color}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${inv.border} ${inv.bg} ${inv.color}`}>{inv.pcm}</span>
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
                    <div className="px-5 pb-5 border-t border-border/20 space-y-4">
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
                              <li key={c} className={`text-xs font-mono text-foreground/80 flex items-start gap-2`}>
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

        {/* ── Live demo ────────────────────────────────────────────── */}
        <div>
          <h2 className="text-xl font-bold mb-2">Live Supply Chain Verification</h2>
          <p className="text-sm text-muted-foreground mb-5">
            Traces the full Hermes 3 model supply chain: Meta base model → NousResearch fine-tune on Orca 2 → GGUF conversion → Ollama registry → local deployment. Rebuilds Merkle trees at each hop. Includes a tamper injection mode to demonstrate chain breakage detection.
          </p>
          <SupplyChainDemo />
        </div>

        </ScrollReveal>

        <ScrollReveal delay={100}>
        {/* ── ALGD+ALGN connection ──────────────────────────────────── */}
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-6 py-5 space-y-3">
          <div className="flex items-center gap-2 text-amber-300 font-semibold text-sm">
            <AlertTriangle className="w-4 h-4" />
            ALGD-CR (FAM-MS) + ALGN-CR (FAM-CG) — the alignment provenance loop
          </div>
          <div className="text-sm text-muted-foreground space-y-2">
            <div>These two inventions are designed to work together across the supply chain and runtime layers:</div>
            <div className="grid sm:grid-cols-2 gap-4 text-xs font-mono">
              <div className="rounded border border-amber-500/20 bg-background/60 p-3 space-y-1">
                <div className="text-amber-300 font-semibold">ALGD-CR (supply chain)</div>
                <div className="text-muted-foreground">"Here is what preference data trained this model to prefer — here is the annotation guideline hash that defined 'safety' for the annotators."</div>
              </div>
              <div className="rounded border border-violet-500/20 bg-background/60 p-3 space-y-1">
                <div className="text-violet-300 font-semibold">ALGN-CR (runtime)</div>
                <div className="text-muted-foreground">"Here is what preference ordering the model actually exhibits at session boundary — here is how far it has drifted from the enrolled baseline."</div>
              </div>
            </div>
            <div>If ALGN-CR detects a significant alignment drift, the first question is: did the preference data change? ALGD-CR provides the upstream chain to answer that. If the ALGD-CR hasn't changed but ALGN-CR shows drift, the drift is runtime-induced — an ALGN.2 event. If ALGD-CR changed (new fine-tune), expect enrollment baseline to shift.</div>
          </div>
        </div>

        </ScrollReveal>

        <ScrollReveal delay={120}>
        {/* ── Patent summary ────────────────────────────────────────── */}
        <div className="rounded-xl border border-border/40 bg-card/40 px-6 py-5">
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-4">FAM-MS · Patent Summary</div>
          <div className="grid sm:grid-cols-2 gap-3">
            {INVENTIONS.map(inv => (
              <div key={inv.id} className="flex items-center gap-3">
                <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${inv.border} ${inv.bg} ${inv.color} shrink-0`}>{inv.pcm}</span>
                <span className={`text-xs font-mono ${inv.color}`}>{inv.id}</span>
                <span className="text-xs text-muted-foreground truncate">{inv.title}</span>
                <PatentBadge id={inv.gp} stage={inv.patent.stage} />
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-border/20 text-xs text-muted-foreground">
            Stage: <span className="text-primary/70 font-mono">PREPARING</span>. Next free: <span className="font-mono text-primary/70">GP-#393 · PCM-CCLXXX</span>.
            FAM-MS is the foundation layer — every FAM-LA/RA/CG receipt gains supply chain provenance by reference.
          </div>
        </div>

        </ScrollReveal>

        {/* ── Navigation ───────────────────────────────────────────── */}
        <div className="flex flex-wrap gap-3 pt-2 border-t border-border/20">
          <Link href="/nucleus-continuous-gov" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">
            ← Continuous Governance
          </Link>
          <Link href="/nucleus-codec" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">
            Nucleus Codec Demo →
          </Link>
          <Link href="/neurpac-how-it-works" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors ml-auto">
            Full PCM Portfolio →
          </Link>
        </div>

        <LandingModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Model Supply Chain & Provenance"
          subtitle="FAM-MS · GP-#389–#392 · Nucleus AI Governance Chain"
          accent="violet"
          items={[
            { label: "TDLR-CR", desc: "Training Data Lineage Receipt — cryptographic provenance chain over every training data source, transformation, and aggregation step from raw data to model checkpoint." },
            { label: "AGGR-CR", desc: "Aggregation Receipt — Merkle-roots model checkpoint lineage across distributed training nodes with tamper-evident binding to the final deployed binary." },
            { label: "DEPL-CR", desc: "Deployment Integrity Receipt — proves the deployed model binary matches its authorized training lineage without binary disclosure; verifiable by a DoD IG." },
            { label: "ALGO-CR", desc: "Algorithm Compliance Receipt — certifies algorithm selection and hyperparameter choices against declared compliance constraints; closes the ALGD-CR into ALGN-CR feedback loop." },
          ]}
        />
      </div>
    </div>
  );
}
