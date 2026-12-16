import { useState, useEffect, useRef } from 'react';
import { Link } from 'wouter';
import { SpiderClawPaywallGate } from '@/components/SpiderClawPaywallGate';
import {
  Monitor, Server, Cpu, Lock, Shield, CheckCheck, ArrowRight,
  Download, Terminal, Wifi, WifiOff, Package, Layers, Globe,
  ChevronDown, ChevronRight, ExternalLink, Zap, RefreshCw,
} from 'lucide-react';
import {
  PATENT_597, PATENT_598, PATENT_599, PATENT_600,
  PATENT_746, PATENT_747,
  PATENT_1085, PATENT_1086,
  PATENT_1095, PATENT_1096,
  PATENT_1105, PATENT_1106, PATENT_1107,
  PATENT_1115, PATENT_1116,
} from '@/lib/patent';

const BASE = import.meta.env.BASE_URL;

// ── OS compatibility data ──────────────────────────────────────────────────────
const OS_PLATFORMS = [
  {
    os: 'Linux',
    icon: Server,
    color: 'text-emerald-400',
    bg: 'bg-emerald-400/10',
    border: 'border-emerald-400/30',
    arches: ['x86-64', 'ARM64', 'RISC-V'],
    distros: ['Ubuntu 22.04+', 'RHEL / Rocky 8+', 'Debian 12+', 'Alpine 3.18+'],
    status: 'Full support',
    statusColor: 'text-emerald-400',
    note: 'Native binary — no WSL2 required',
  },
  {
    os: 'macOS',
    icon: Monitor,
    color: 'text-primary',
    bg: 'bg-primary/10',
    border: 'border-primary/30',
    arches: ['Apple Silicon (M1/M2/M3)', 'Intel x86-64'],
    distros: ['macOS 13 Ventura+', 'macOS 14 Sonoma', 'macOS 15 Sequoia'],
    status: 'Full support',
    statusColor: 'text-primary',
    note: 'Universal binary — one installer for both chips',
  },
  {
    os: 'Windows',
    icon: Cpu,
    color: 'text-blue-400',
    bg: 'bg-blue-400/10',
    border: 'border-blue-400/30',
    arches: ['x86-64', 'ARM64 (preview)'],
    distros: ['Windows 11', 'Windows 10 22H2+', 'Windows Server 2022'],
    status: 'Supported',
    statusColor: 'text-blue-400',
    note: 'Native binary or WSL2 — receipt chain identical',
  },
  {
    os: 'Air-Gap',
    icon: WifiOff,
    color: 'text-amber-400',
    bg: 'bg-amber-400/10',
    border: 'border-amber-400/30',
    arches: ['Any of the above'],
    distros: ['SCADA / OT networks', 'Classified environments', 'Nuclear facility nets'],
    status: 'Chain-native',
    statusColor: 'text-amber-400',
    note: 'Local epoch store — Merkle sync bundle on reconnect',
  },
];

// ── Offline model backends ─────────────────────────────────────────────────────
const MODEL_BACKENDS = [
  {
    name: 'Ollama', href: 'https://ollama.com', status: 'Certified',
    models: ['llama3.3:70b', 'mistral-nemo', 'phi-4', 'qwen2.5-coder'],
    desc: 'One-command local inference. SpiderClaw auto-discovers running Ollama instances on localhost.',
    color: 'text-primary', dot: 'bg-primary',
  },
  {
    name: 'llama.cpp', href: 'https://github.com/ggerganov/llama.cpp', status: 'Certified',
    models: ['Any GGUF model', 'Q4_K_M / Q8_0 / F16', 'Custom fine-tunes'],
    desc: 'GGUF model hash is captured in the OPMC-CR receipt — proves the exact model quantization used for every inference.',
    color: 'text-violet-400', dot: 'bg-violet-400',
  },
  {
    name: 'LM Studio', href: 'https://lmstudio.ai', status: 'Supported',
    models: ['OpenAI-compatible API', 'Local server mode', 'Model library'],
    desc: 'OpenAI-compatible local server. SpiderClaw connects via the local REST endpoint — no config changes needed.',
    color: 'text-emerald-400', dot: 'bg-emerald-400',
  },
  {
    name: 'vLLM (local)', href: 'https://github.com/vllm-project/vllm', status: 'Supported',
    models: ['Llama', 'Mistral', 'Qwen', 'Custom HF checkpoints'],
    desc: 'High-throughput local inference server. Ideal for team deployments where multiple users share one on-prem GPU node.',
    color: 'text-cyan-400', dot: 'bg-cyan-400',
  },
  {
    name: 'HF Transformers', href: 'https://huggingface.co/docs/transformers', status: 'Supported',
    models: ['Any HF checkpoint', 'Safetensors format', 'GGUF via llama-cpp-python'],
    desc: 'Python-based local inference. SpiderClaw wraps the generate() call and issues OPMC-CR receipts per invocation.',
    color: 'text-yellow-400', dot: 'bg-yellow-400',
  },
  {
    name: 'Custom / Air-Gap', href: '#', status: 'Custom',
    models: ['Any REST endpoint', 'Direct process pipe', 'gRPC'],
    desc: 'Bring your own inference backend. SpiderClaw governance wraps any function that takes a prompt and returns text.',
    color: 'text-muted-foreground', dot: 'bg-muted-foreground',
  },
];

// ── Live terminal demo ─────────────────────────────────────────────────────────
const INSTALL_LINES = [
  { text: '$ curl -fsSL https://install.guardianposse.com/spiderclaw | bash', delay: 0, type: 'cmd' },
  { text: '[SpiderClaw] Detecting platform... Linux x86_64 ✓', delay: 600, type: 'ok' },
  { text: '[SpiderClaw] Verifying installer sha256...', delay: 900, type: 'info' },
  { text: '[SpiderClaw] sha256: a3f8c2d19e74b501f6d7a09c3b5e8f2d ✓', delay: 1200, type: 'ok' },
  { text: '[SpiderClaw] Installing v2.4.1 → /usr/local/bin/spiderclaw', delay: 1600, type: 'info' },
  { text: '[SpiderClaw] SpiderClaw companion: installing...', delay: 2000, type: 'info' },
  { text: '[OPLS-CR] Chain-of-custody receipt sealed ✓', delay: 2400, type: 'receipt' },
  { text: '[SpiderClaw] Scanning for offline model backends...', delay: 2800, type: 'info' },
  { text: '[SpiderClaw] Found: Ollama (llama3.3:70b) on localhost:11434 ✓', delay: 3200, type: 'ok' },
  { text: '[OPMC-CR] Offline model chain initialized ✓', delay: 3600, type: 'receipt' },
  { text: '[SpiderClaw] Air-gap mode: enabled (no outbound required)', delay: 4000, type: 'info' },
  { text: '[OPAG-CR] Air-gap provenance receipt ready ✓', delay: 4400, type: 'receipt' },
  { text: '', delay: 4800, type: 'blank' },
  { text: '✓ SpiderClaw ready. Run: spiderclaw start --offline', delay: 5200, type: 'done' },
];

function TerminalDemo() {
  const [lines, setLines] = useState<typeof INSTALL_LINES[0][]>([]);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const timeoutsRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  function start() {
    timeoutsRef.current.forEach(clearTimeout);
    setLines([]);
    setDone(false);
    setRunning(true);
    INSTALL_LINES.forEach((line, i) => {
      const t = setTimeout(() => {
        setLines(prev => [...prev, line]);
        if (i === INSTALL_LINES.length - 1) {
          setRunning(false);
          setDone(true);
        }
      }, line.delay);
      timeoutsRef.current.push(t);
    });
  }

  useEffect(() => () => timeoutsRef.current.forEach(clearTimeout), []);

  const colorMap: Record<string, string> = {
    cmd: 'text-primary',
    ok: 'text-emerald-400',
    info: 'text-muted-foreground',
    receipt: 'text-violet-400 font-semibold',
    done: 'text-emerald-400 font-bold',
    blank: '',
  };

  return (
    <div className="rounded-xl border border-border overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 bg-foreground/5 border-b border-border">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            <div className="w-3 h-3 rounded-full bg-red-500/50" />
            <div className="w-3 h-3 rounded-full bg-yellow-500/50" />
            <div className="w-3 h-3 rounded-full bg-emerald-500/50" />
          </div>
          <span className="text-xs font-mono text-muted-foreground ml-2">spiderclaw-install.sh</span>
        </div>
        <button
          onClick={start}
          disabled={running}
          className="inline-flex items-center gap-1.5 text-xs font-mono text-primary border border-primary/30 bg-primary/5 px-3 py-1 rounded hover:bg-primary/15 transition-all disabled:opacity-50"
        >
          {running ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Terminal className="w-3 h-3" />}
          {running ? 'Installing...' : done ? 'Run Again' : 'Run Install'}
        </button>
      </div>
      <div className="bg-background/60 px-5 py-4 min-h-[280px] font-mono text-xs space-y-1">
        {lines.length === 0 && !running && (
          <p className="text-muted-foreground/40 italic">Click "Run Install" to see the live installation sequence →</p>
        )}
        {lines.map((l, i) => (
          <div key={i} className={`${colorMap[l.type] ?? 'text-foreground'} leading-relaxed`}>
            {l.text}
          </div>
        ))}
        {running && <span className="inline-block w-2 h-3.5 bg-primary/80 animate-pulse" />}
      </div>
      {done && (
        <div className="border-t border-border px-5 py-3 bg-violet-500/5">
          <p className="text-xs font-mono text-violet-400">
            OPLS-CR · OPMC-CR · OPAG-CR receipts sealed — compliance export available via{' '}
            <code className="text-violet-300">spiderclaw export --cmmc-l2</code>
          </p>
        </div>
      )}
    </div>
  );
}

// ── Invention cards ────────────────────────────────────────────────────────────
const INVENTIONS = [
  {
    id: 'OPLS-CR', gp: 'GP-#597', pcm: 'PCM-CCCCLXXXIV', status: PATENT_597,
    title: 'On-Prem Launcher Seal',
    body: 'Cross-platform installer binary that generates a chain-of-custody receipt for the install event itself — capturing installer hash, platform fingerprint, OS version, and component hashes — before any governance chain begins.',
    claims: ['Platform binding', 'Component attestation', 'Chain anchor', 'Cross-OS portability'],
    color: 'text-emerald-400', border: 'border-emerald-400/20', bg: 'bg-emerald-400/5',
  },
  {
    id: 'OPMC-CR', gp: 'GP-#598', pcm: 'PCM-CCCCLXXXV', status: PATENT_598,
    title: 'Offline Model Chain',
    body: 'Governance wrapper for local AI model inference. Every Ollama, llama.cpp, or vLLM response is evaluated against QuadRadisic policy slots, then receipted with the model identity, quantization hash, input hash, and policy result — before passing to application logic.',
    claims: ['Model identity binding', 'Policy evaluation', 'Receipt compatibility', 'Multi-backend abstraction'],
    color: 'text-violet-400', border: 'border-violet-400/20', bg: 'bg-violet-400/5',
  },
  {
    id: 'OPAG-CR', gp: 'GP-#599', pcm: 'PCM-CCCCLXXXVI', status: PATENT_599,
    title: 'Air-Gap Provenance',
    body: 'Receipt chain continuity in no-network environments. Receipts accumulate in local epoch stores sealed by OPAG-CR. On reconnect, a compact Merkle epoch bundle syncs to Nucleus — without retransmitting raw receipts — preserving chain continuity across air-gap periods.',
    claims: ['Epoch accumulation', 'Connectivity-agnostic chain', 'Compact sync bundle', 'Audit transparency'],
    color: 'text-amber-400', border: 'border-amber-400/20', bg: 'bg-amber-400/5',
  },
  {
    id: 'OPCE-CR', gp: 'GP-#600', pcm: 'PCM-CCCCLXXXVII', status: PATENT_600,
    title: 'On-Prem Compliance Export',
    body: 'Offline compliance export engine that generates a complete CMMC L2 / NIST 800-53 / FedRAMP evidence bundle directly from the local receipt chain. Includes an offline HTML verifier so auditors can independently verify every compliance claim without system access.',
    claims: ['Offline generation', 'Framework mapping', 'Self-contained verifier', 'Export receipt'],
    color: 'text-primary', border: 'border-primary/20', bg: 'bg-primary/5',
  },
  {
    id: 'OPHC-CR', gp: 'GP-#746', pcm: 'PCM-DCXXXIII', status: PATENT_746,
    title: 'On-Prem Hardware Chain Receipt',
    body: 'Seals the physical hardware identity of the deployment host at install time — CPU model, microarchitecture, TPM 2.0 attestation quote (if present), memory configuration, and storage device identifier — before any software governance chain begins. OPLS-CR install receipts reference ophcTag. A VM clone or cloud instance hosting the same software stack cannot reproduce the same OPHC-CR as the original air-gapped physical platform, making unauthorized hardware migration chain-detectable.',
    claims: ['CPU + microarch binding', 'TPM attestation quote', 'OPLS-CR reference', 'Migration detection'],
    color: 'text-sky-400', border: 'border-sky-400/20', bg: 'bg-sky-400/5',
  },
  {
    id: 'OPCR-CR', gp: 'GP-#747', pcm: 'PCM-DCXXXIV', status: PATENT_747,
    title: 'On-Prem Certificate Rotation Receipt',
    body: 'Seals each local PKI certificate rotation event in air-gapped environments — rotating and new certificate fingerprints, issuing authority, expiry boundary, and rotation timestamp — as a chain event. OPAG-CR epoch accumulation includes OPCR-CR events, providing certificate transparency without a CT log server. An expired certificate with no OPCR-CR rotation receipt in the OPAG-CR epoch chain is detectable without external CT infrastructure.',
    claims: ['Fingerprint-binding', 'Expiry-lock', 'OPAG-CR inclusion', 'Air-gap CT substitute'],
    color: 'text-rose-400', border: 'border-rose-400/20', bg: 'bg-rose-400/5',
  },
  // ── FAM-AEQ: Skill Pack Ingestor (GP-#1085–#1086) ─────────────────────────
  {
    id: 'AEQI-CR', gp: 'GP-#1085', pcm: 'PCM-CLVIII', status: PATENT_1085,
    title: 'Offline Skill Pack Ingestor',
    body: 'Governed ingestion pipeline for on-device AI skill packs. Each skill pack (tool definitions, RAG corpus, policy slots) is hashed at ingest time and sealed in an AEQI-CR receipt before being registered with the local SpiderClaw runtime. A skill pack that has been tampered with after ingest produces a hash mismatch — detectable before the pack is executed — without any cloud verification call.',
    claims: ['Pack hash binding', 'Pre-exec attestation', 'Air-gap capable', 'OPMC-CR compatible'],
    color: 'text-cyan-400', border: 'border-cyan-400/20', bg: 'bg-cyan-400/5',
  },
  {
    id: 'AEQR-CR', gp: 'GP-#1086', pcm: 'PCM-CLIX', status: PATENT_1086,
    title: 'Skill Pack Registry Chain',
    body: 'Maintains a tamper-evident local registry of all skill packs installed on an on-prem or air-gapped node. Registry state is accumulated in a Merkle chain that can be compactly synced to Nucleus on reconnect — providing a complete audit trail of which capabilities were available on the node at any point in time, without transmitting pack contents.',
    claims: ['Merkle registry', 'Compact sync', 'Capability audit trail', 'Version binding'],
    color: 'text-teal-400', border: 'border-teal-400/20', bg: 'bg-teal-400/5',
  },
  // ── FAM-DOB: Distributed Offline Beacon (GP-#1105–#1107) ──────────────────
  {
    id: 'DOBF-CR', gp: 'GP-#1105', pcm: 'PCM-CLXXVIII', status: PATENT_1105,
    title: 'Offline Beacon Fingerprint',
    body: 'Periodic heartbeat receipt emitted by an air-gapped SpiderClaw node into its local epoch store. Each beacon captures elapsed time, local entropy, hardware fingerprint, and the current OPAG-CR epoch head — proving the node was alive and governed during gap periods even without outbound connectivity. Beacon receipts close the "silent gap" problem: a node that was off or compromised cannot produce a continuous beacon chain.',
    claims: ['Liveness proof', 'Epoch anchoring', 'Hardware fingerprint', 'Silent-gap detection'],
    color: 'text-fuchsia-400', border: 'border-fuchsia-400/20', bg: 'bg-fuchsia-400/5',
  },
  {
    id: 'DOBV-CR', gp: 'GP-#1106', pcm: 'PCM-CLXXIX', status: PATENT_1106,
    title: 'Distributed Beacon Verification',
    body: 'Cross-node beacon verification protocol for multi-Pi or multi-node on-prem clusters. Each node\'s beacon chain is cross-referenced against peer beacon timestamps using compact bloom-filter gossip — without sharing receipt contents. A node whose beacon timestamps are inconsistent with its peers is flagged for governance review without any centralised coordinator.',
    claims: ['P2P verification', 'Bloom-filter gossip', 'Coordinator-free', 'Cluster-scale'],
    color: 'text-purple-400', border: 'border-purple-400/20', bg: 'bg-purple-400/5',
  },
  {
    id: 'DOBS-CR', gp: 'GP-#1107', pcm: 'PCM-CLXXX', status: PATENT_1107,
    title: 'Beacon Sync Bundle',
    body: 'Compact representation of accumulated offline beacon chain that syncs to Nucleus on reconnect. Uses a two-level Merkle structure: leaf-level beacon receipts hashed into epoch roots, epoch roots combined into a sync bundle. Nucleus verifies the bundle root against the local OPAG-CR epoch head — reconstructing beacon continuity without retransmitting individual receipts.',
    claims: ['Two-level Merkle', 'Compact reconnect sync', 'OPAG-CR integration', 'Receipt-free verification'],
    color: 'text-indigo-400', border: 'border-indigo-400/20', bg: 'bg-indigo-400/5',
  },
  // ── FAM-SCA: Security Compliance Automation (GP-#1095–#1096) ──────────────
  {
    id: 'SCAL-CR', gp: 'GP-#1095', pcm: 'PCM-CLXVIII', status: PATENT_1095,
    title: 'On-Prem Compliance Automation Layer',
    body: 'Automated evidence collection engine running locally on the deployment host. Continuously maps running process state, network configuration snapshots, and file integrity measurements against CMMC L2 / NIST 800-53 control families — emitting SCAL-CR receipts for each passing control check. Auditors receive a time-stamped, chain-anchored evidence stream without manual log extraction.',
    claims: ['Continuous evidence', 'CMMC L2 mapping', 'NIST 800-53 mapping', 'No manual extraction'],
    color: 'text-lime-400', border: 'border-lime-400/20', bg: 'bg-lime-400/5',
  },
  {
    id: 'SCAX-CR', gp: 'GP-#1096', pcm: 'PCM-CLXIX', status: PATENT_1096,
    title: 'Compliance Export with Verifier',
    body: 'Extends OPCE-CR with a self-contained offline verifier binary that bundles the SCAL-CR evidence stream alongside the compliance export. The verifier runs on any machine without a SpiderClaw installation — allowing third-party auditors (C3PAOs, DCSA) to independently verify every control check receipt without accessing the production system.',
    claims: ['Self-contained verifier', 'Third-party audit', 'C3PAO compatible', 'Chain-anchored export'],
    color: 'text-green-400', border: 'border-green-400/20', bg: 'bg-green-400/5',
  },
  // ── FAM-MGV: Multi-Gate Verification (GP-#1115–#1116) ─────────────────────
  {
    id: 'MGVG-CR', gp: 'GP-#1115', pcm: 'PCM-CLXXXVIII', status: PATENT_1115,
    title: 'Multi-Gate Verification Chain',
    body: 'Governance receipt chain that enforces sequential, multi-party verification gates before a governed action (model inference, compliance export, key rotation) is permitted. Each gate produces a MGVG-CR sub-receipt; the final action receipt references all gate receipts as prerequisites. On an air-gapped node, gates are satisfied by local policy evaluation rather than remote approval calls.',
    claims: ['Sequential gate enforcement', 'Multi-party compatible', 'Local policy fallback', 'Prerequisite linking'],
    color: 'text-orange-400', border: 'border-orange-400/20', bg: 'bg-orange-400/5',
  },
  {
    id: 'MGVR-CR', gp: 'GP-#1116', pcm: 'PCM-CLXXXIX', status: PATENT_1116,
    title: 'Gate Result Archive Receipt',
    body: 'Long-term archival receipt for multi-gate verification outcomes. MGVR-CR seals the complete gate result set — including skipped, passed, and failed gates — into a tamper-evident archive suitable for multi-year regulatory retention. Archive receipts are OPAG-CR epoch-included so they survive air-gap periods and can be independently reconstructed from the beacon chain.',
    claims: ['Full result archival', 'OPAG-CR epoch inclusion', 'Multi-year retention', 'Reconstruction-safe'],
    color: 'text-yellow-400', border: 'border-yellow-400/20', bg: 'bg-yellow-400/5',
  },
];

export default function OnPremDeploy() {
  const [activeOS, setActiveOS] = useState(0);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* ── Hero ── */}
      <section className="relative overflow-hidden border-b border-border py-20 md:py-28">
        <div className="absolute inset-0 bg-grid opacity-10" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-amber-500/8 via-transparent to-transparent" />
        <div className="relative mx-auto max-w-5xl px-6 text-center">
          <div className="inline-flex items-center gap-2 mb-4 px-3 py-1.5 rounded-full border border-border bg-background/50 text-xs font-mono uppercase tracking-widest text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            FAM-OG · FAM-AEQ · FAM-DOB · FAM-SCA · FAM-MGV · GP-#597–#600 · #746–#747 · #1085–#1086 · #1095–#1096 · #1105–#1107 · #1115–#1116
          </div>
          <h1 className="text-4xl md:text-6xl font-bold mb-4 leading-tight">
            Deploy Offline.
            <br />
            <span className="text-amber-400">Govern Everywhere.</span>
          </h1>
          <p className="text-lg md:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed mb-4">
            SpiderClaw and SpiderClaw run fully air-gapped — on Linux, macOS, or Windows — with
            local AI models. The governance receipt chain is identical to the cloud stack.
            No internet required. No cloud dependency. Same compliance artifacts.
          </p>
          <p className="text-sm text-muted-foreground/70 max-w-2xl mx-auto mb-8">
            Designed for nuclear facility networks, SCADA/OT environments, classified programs,
            and any deployment where cloud connectivity is a non-starter.
          </p>

          {/* Stats row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-border border border-border mb-8 max-w-3xl mx-auto">
            {[
              { v: '3', label: 'OS families' },
              { v: '6+', label: 'Offline model backends' },
              { v: '100%', label: 'Air-gap capable' },
              { v: 'CMMC L2', label: 'Offline compliance export' },
            ].map(s => (
              <div key={s.label} className="bg-background px-4 py-4 text-center">
                <div className="text-2xl font-bold text-foreground">{s.v}</div>
                <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 mb-4">
            <a href="#install" className="inline-flex items-center gap-2 px-6 py-3 bg-amber-500 text-black font-bold rounded hover:bg-amber-400 transition-all text-sm uppercase tracking-wide shadow-[0_0_30px_rgba(245,158,11,0.25)]">
              <Terminal className="w-4 h-4" />
              See the Install
            </a>
            <Link href={`${BASE}spiderclaw`} className="inline-flex items-center gap-2 px-6 py-3 border border-border bg-background/50 text-foreground font-bold rounded hover:bg-background transition-all text-sm uppercase tracking-wide">
              SpiderClaw Platform <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* ── In-page navigation ── */}
          <nav className="flex flex-wrap items-center justify-center gap-2 text-xs font-mono">
            {[
              { href: '#os-compat',     label: 'OS Support' },
              { href: '#model-backends', label: 'Model Backends' },
              { href: '#install',        label: 'Install Demo' },
              { href: '#inventions',     label: 'Inventions' },
              { href: '#isabelle',       label: 'Formal Proofs' },
            ].map(({ href, label }) => (
              <a key={href} href={href}
                className="px-3 py-1 rounded-full border border-border/50 text-muted-foreground hover:text-foreground hover:border-border transition-colors"
              >
                {label}
              </a>
            ))}
          </nav>
        </div>
      </section>

      {/* ── OS Compatibility ── */}
      <section id="os-compat" className="py-16 border-b border-border">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mb-8">
            <div className="inline-flex items-center gap-2 mb-4 px-3 py-1.5 rounded-full border border-border bg-background/50 text-xs font-mono uppercase tracking-widest text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              Operating System Support
            </div>
            <h2 className="text-2xl md:text-3xl font-bold">All major platforms. One installer. Same receipt chain.</h2>
          </div>

          {/* OS tab selector */}
          <div className="flex gap-2 mb-6 flex-wrap">
            {OS_PLATFORMS.map((p, i) => {
              const Icon = p.icon;
              return (
                <button
                  key={p.os}
                  onClick={() => setActiveOS(i)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium transition-all ${
                    activeOS === i
                      ? `${p.border} ${p.bg} ${p.color}`
                      : 'border-border bg-background/30 text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {p.os}
                </button>
              );
            })}
          </div>

          {/* OS detail panel */}
          {(() => {
            const p = OS_PLATFORMS[activeOS];
            const Icon = p.icon;
            return (
              <div className={`rounded-xl border ${p.border} ${p.bg} p-6 md:p-8`}>
                <div className="flex items-start gap-4 mb-5">
                  <div className={`rounded-xl p-3 bg-background/30`}>
                    <Icon className={`h-7 w-7 ${p.color}`} />
                  </div>
                  <div>
                    <h3 className={`text-xl font-bold ${p.color}`}>{p.os}</h3>
                    <span className={`text-xs font-mono ${p.statusColor} border ${p.border} rounded px-2 py-0.5 inline-block mt-1`}>{p.status}</span>
                  </div>
                </div>
                <div className="grid md:grid-cols-2 gap-6">
                  <div>
                    <h4 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">Architectures</h4>
                    <ul className="space-y-1.5">
                      {p.arches.map(a => (
                        <li key={a} className="flex items-center gap-2 text-sm">
                          <CheckCheck className={`w-4 h-4 ${p.color} shrink-0`} />
                          {a}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h4 className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">Tested Distributions / Versions</h4>
                    <ul className="space-y-1.5">
                      {p.distros.map(d => (
                        <li key={d} className="flex items-center gap-2 text-sm">
                          <CheckCheck className={`w-4 h-4 ${p.color} shrink-0`} />
                          {d}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                <p className={`mt-5 text-xs font-mono ${p.color} bg-background/30 rounded px-3 py-2 inline-flex items-center gap-2`}>
                  <Package className="w-3.5 h-3.5" />
                  {p.note}
                </p>
              </div>
            );
          })()}
        </div>
      </section>

      {/* ── Offline Model Backends ── */}
      <section id="model-backends" className="py-16 border-b border-border">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mb-8">
            <div className="inline-flex items-center gap-2 mb-4 px-3 py-1.5 rounded-full border border-border bg-background/50 text-xs font-mono uppercase tracking-widest text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
              Offline AI Model Backends · OPMC-CR receipted
            </div>
            <h2 className="text-2xl md:text-3xl font-bold">
              Bring your own model. <span className="text-violet-400">Every call is receipted.</span>
            </h2>
            <p className="mt-3 text-muted-foreground max-w-2xl">
              SpiderClaw wraps any local inference backend. The OPMC-CR receipt captures model identity,
              quantization hash, and policy evaluation result — making the specific model provable in any compliance audit.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {MODEL_BACKENDS.map(b => (
              <div key={b.name} className="rounded-xl border border-border bg-foreground/[0.02] p-5">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${b.dot}`} />
                    <h3 className={`font-bold text-sm ${b.color}`}>{b.name}</h3>
                  </div>
                  <span className="text-[13px] font-mono uppercase tracking-wider border border-border rounded px-1.5 py-0.5 text-muted-foreground">
                    {b.status}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed mb-3">{b.desc}</p>
                <div className="flex flex-wrap gap-1.5">
                  {b.models.map(m => (
                    <span key={m} className="text-[13px] px-2 py-0.5 rounded bg-foreground/5 border border-border/50 text-foreground/55">
                      {m}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Live Terminal Demo ── */}
      <section id="install" className="py-16 border-b border-border bg-gradient-to-br from-amber-500/3 via-transparent to-transparent">
        <div className="mx-auto max-w-5xl px-6">
          <div className="mb-8">
            <div className="inline-flex items-center gap-2 mb-4 px-3 py-1.5 rounded-full border border-border bg-background/50 text-xs font-mono uppercase tracking-widest text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
              Live Install Walkthrough
            </div>
            <h2 className="text-2xl md:text-3xl font-bold">One command. Three receipts. Compliance-ready.</h2>
            <p className="mt-2 text-muted-foreground max-w-xl">
              The installer detects your platform, verifies itself (OPLS-CR), discovers local AI models (OPMC-CR),
              and enables air-gap mode (OPAG-CR) automatically.
            </p>
          </div>
          <SpiderClawPaywallGate label="SpiderClaw install terminal" showInstallToken>
            <TerminalDemo />
          </SpiderClawPaywallGate>

          {/* How it works — 3 steps */}
          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                step: '01', title: 'Install', color: 'text-amber-400', bg: 'bg-amber-400/10',
                desc: 'One curl command installs the native binary for your platform. OPLS-CR seals the install event — proving the agent is genuine before governance begins.',
              },
              {
                step: '02', title: 'Connect Models', color: 'text-violet-400', bg: 'bg-violet-400/10',
                desc: 'SpiderClaw auto-discovers Ollama, llama.cpp, LM Studio, or vLLM on localhost. Every inference call is wrapped and OPMC-CR receipted before reaching your app.',
              },
              {
                step: '03', title: 'Export Compliance', color: 'text-primary', bg: 'bg-primary/10',
                desc: 'Run `spiderclaw export --cmmc-l2` to generate a self-contained CMMC / NIST / FedRAMP evidence bundle from the local receipt chain. No Nucleus connection needed.',
              },
            ].map(s => (
              <div key={s.step} className="rounded-xl border border-border p-5">
                <div className={`inline-flex items-center justify-center w-9 h-9 rounded-lg ${s.bg} ${s.color} font-mono font-bold text-sm mb-3`}>
                  {s.step}
                </div>
                <h3 className={`font-bold mb-2 ${s.color}`}>{s.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Invention cards ── */}
      <section id="inventions" className="py-16 border-b border-border">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mb-8">
            <div className="inline-flex items-center gap-2 mb-4 px-3 py-1.5 rounded-full border border-border bg-background/50 text-xs font-mono uppercase tracking-widest text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              FAM-OG · FAM-AEQ · FAM-DOB · FAM-SCA · FAM-MGV · 17 Patent-Pending Inventions
            </div>
            <h2 className="text-2xl md:text-3xl font-bold">The IP behind offline governance</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {INVENTIONS.map((inv) => (
              <div key={inv.id} className={`rounded-xl border ${inv.border} ${inv.bg} p-6`}>
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <div className={`text-xs font-mono font-bold ${inv.color} mb-1`}>{inv.id}</div>
                    <div className="text-[13px] font-mono text-muted-foreground/60">{inv.gp} · {inv.pcm}</div>
                  </div>
                  <span className="text-[13px] font-mono uppercase tracking-wider border border-border rounded px-2 py-0.5 text-muted-foreground">
                    {inv.status.stage}
                  </span>
                </div>
                <h3 className="text-base font-bold text-foreground mb-2">{inv.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed mb-4">{inv.body}</p>
                <div className="flex flex-wrap gap-2">
                  {inv.claims.map(c => (
                    <span key={c} className={`text-[13px] px-2 py-0.5 rounded border ${inv.border} ${inv.color} bg-background/30`}>
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Isabelle Formal Proofs ── */}
      <section id="isabelle" className="py-16 border-b border-border bg-gradient-to-br from-violet-500/3 via-transparent to-transparent">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mb-8">
            <div className="inline-flex items-center gap-2 mb-4 px-3 py-1.5 rounded-full border border-border bg-background/50 text-xs font-mono uppercase tracking-widest text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
              FAM-DOB · Isabelle2024 Evaluation Harness · GP-#1105–#1114
            </div>
            <h2 className="text-2xl md:text-3xl font-bold">Run the proof gates. Retain the evidence.</h2>
            <p className="mt-3 text-muted-foreground max-w-2xl">
              Use a complete, pre-staged Isabelle2024 toolchain and cached proof dependencies.
              Full evaluation builds the LegalVerify, VeriGate, GP RTOS and PCM sessions.
              Its unsigned evaluation record binds source hashes, process results and fresh logs.
              Source audit alone is partial evidence, not a kernel proof, signed certificate,
              native Mac activation or target-device RTOS qualification.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
            {[
              { step: '01', color: 'text-violet-400 bg-violet-400/10 border-violet-400/20',
                title: 'Pre-stage trusted dependencies',
                desc: 'Use the official Mac ARM64-compatible or Linux distribution. Explicit acquisition requires a trusted SHA-256; audit-only mode never downloads. No automatic JDK or package installation.' },
              { step: '02', color: 'text-sky-400 bg-sky-400/10 border-sky-400/20',
                title: 'Require successful proof exits',
                desc: 'Audit the sources, build GPRTOS_Properties and PCM_Compositions alongside the existing product sessions, then run both SMT checks. Failed required processes fail the evaluation.' },
              { step: '03', color: 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20',
                title: 'Retain unsigned evaluation evidence',
                desc: 'Each run receives a private, fresh log directory and a hash-bound evaluation record. Signing, compliance acceptance, governed execution authority and service activation are separate steps.' },
            ].map(s => (
              <div key={s.step} className={`rounded-xl border ${s.color} p-5`}>
                <div className={`inline-flex items-center justify-center w-9 h-9 rounded-lg ${s.color} font-mono font-bold text-sm mb-3`}>
                  {s.step}
                </div>
                <h3 className="font-bold mb-2 text-foreground">{s.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-border bg-foreground/[0.02] p-6 space-y-4">
            <div className="text-sm font-semibold text-foreground">Evaluate reviewed source without activating services</div>
            <div className="bg-background/60 rounded-lg border border-border px-5 py-4 font-mono text-xs space-y-2">
              <div className="text-muted-foreground"># Download harness from your SpiderClaw deployment</div>
              <div className="text-primary">curl -fsSL https://&lt;your-host&gt;/api/spiderclaw/pi-deploy/isabelle-harness -o install-isabelle-harness.sh</div>
              <div className="text-muted-foreground mt-2"># From your reviewed checkout, with ISABELLE_HOME and cached dependencies configured</div>
              <div className="text-emerald-400">bash install-isabelle-harness.sh --source-root "$PWD" --offline</div>
              <div className="text-muted-foreground mt-2"># Source-audit mode — no Isabelle download (faster, for air-gap environments)</div>
              <div className="text-amber-400">bash install-isabelle-harness.sh --source-root "$PWD" --skip-proofs --offline</div>
              <div className="text-muted-foreground mt-2"># Read-only full-mode dependency preflight; no download, proof run or receipt</div>
              <div className="text-cyan-400">bash install-isabelle-harness.sh --source-root "$PWD" --offline --dry-run</div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 pt-2">
              {[
                { id: 'GATE-01', label: 'Declared theory source audit', mode: 'source-audit' },
                { id: 'GATE-02', label: 'Four Isabelle sessions',        mode: 'kernel build required' },
                { id: 'GATE-03', label: 'SMT arithmetic core',           mode: 'process exit required' },
                { id: 'GATE-04', label: 'SMT bundle',                    mode: 'process exit required' },
              ].map(g => (
                <div key={g.id} className="flex items-center gap-2 rounded-lg bg-foreground/[0.03] border border-border/50 px-3 py-2">
                  <span className="text-xs font-mono text-violet-400 shrink-0 w-16">{g.id}</span>
                  <span className="text-xs text-muted-foreground flex-1 leading-tight">{g.label}</span>
                  <span className="text-[10px] font-mono text-emerald-400 border border-emerald-700/40 bg-emerald-400/5 px-1.5 py-0.5 rounded-full shrink-0">
                    {g.mode}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Bridge bar ── */}
      <section className="py-10 border-b border-border">
        <div className="mx-auto max-w-5xl px-6">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">Related platforms</div>
          <div className="flex flex-wrap gap-3">
            {[
              { label: 'SpiderClaw™ Platform', href: '/spiderclaw',        color: 'text-orange-400 border-orange-400/30 bg-orange-400/5' },
              { label: 'SpiderClaw™ PQC Chain', href: '/zeroclaw',           color: 'text-primary border-primary/30 bg-primary/5' },
              { label: 'AIGoverner™ RTOS',    href: '/aigoverner-rtos',    color: 'text-cyan-400 border-cyan-400/30 bg-cyan-400/5' },
              { label: 'CMMC C3PAO Evidence', href: '/cmmc-c3pao',         color: 'text-violet-400 border-violet-400/30 bg-violet-400/5' },
              { label: 'Continuous ATO',      href: '/continuous-ato',     color: 'text-emerald-400 border-emerald-400/30 bg-emerald-400/5' },
              { label: 'OT Network Defense',  href: '/ot-network-defense', color: 'text-amber-400 border-amber-400/30 bg-amber-400/5' },
              { label: 'OTComply SDK Bridge', href: '/nucleus-otcomply-bridge', color: 'text-orange-400 border-orange-400/30 bg-orange-400/5' },
            ].map(l => (
              <Link key={l.href} href={l.href}
                className={`inline-flex items-center gap-1.5 text-xs font-medium border rounded-full px-4 py-2 ${l.color} hover:opacity-80 transition-opacity`}
              >
                {l.label} <ChevronRight className="w-3 h-3" />
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
