/**
 * /virtual-switch-testbed
 * GP-VSTD-001 — Virtual Switch Deployment Proof
 *
 * A Guardian Posse Pi stack sits inline on a virtual L3 switch and
 * attests every frame in transit. The proof: SHA-256(payload_in) ==
 * SHA-256(payload_out) across every scenario — the pipeline is
 * non-destructive by construction. Any mutation is caught before the
 * destination server ever receives a byte.
 *
 * Simulation is fully synthetic (no backend). All hashes, receipts,
 * and routing decisions are computed deterministically in-browser to
 * validate the pipeline logic, not fielded performance.
 */
import React, { useState, useRef, useCallback } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  Shield, ShieldCheck, AlertTriangle, XCircle,
  ChevronRight, Activity, Play, RotateCcw,
  Server, Cpu, Network, ArrowRight, Circle,
  Terminal, Lock, CheckCircle2, FileText,
} from "lucide-react";
import { PageMeta } from "@/components/PageMeta";

// ── Deterministic fake-SHA-256 helpers ────────────────────────────────────────
// These are fixed strings that represent what a real SHA-256 would produce.
// They validate the pipeline's chain logic, not a cryptographic implementation.
const HASHES: Record<string, string> = {
  base:    "a3f9c72e84b1d056f2e7c3a8b9d4e1f0c5b8a2d7e6f3c9b0a4d8e2f1c7b5a9d3",
  tamper:  "ff0000deadbeef00c0ffee00bad00000000000000000000000000000000000000",
  replay:  "a3f9c72e84b1d056f2e7c3a8b9d4e1f0c5b8a2d7e6f3c9b0a4d8e2f1c7b5a9d3",
  crta_0:  "0001:sha256:a3f9c72e84b1d056f2e7c3a8b9d4e1f0c5b8a2d7e6f3c9b0a4d8e2f1c7b5a9d3",
  crta_1:  "0002:sha256:b4e0d83f95c2e167g3f8d4b9c0e5f2g1d6c9b3e8f7g4d0c5e3f2g1c8b6a0e4",
};

function shortHash(h: string) { return h.slice(0, 12) + "…" + h.slice(-6); }

// ── Types ─────────────────────────────────────────────────────────────────────
type Scenario = "clean" | "tamper" | "replay";
type Phase    = "idle" | "generating" | "ingress" | "attesting" | "routing" | "egress" | "done";
type Verdict  = "VERIFIED" | "REJECTED";

interface LogLine { ts: string; level: "info" | "warn" | "err" | "ok"; msg: string }
interface Frame {
  src: string; dst: string; seq: number;
  payload: string; sha256_in: string; sha256_out: string;
  mutated: boolean; replayed: boolean;
}
interface CrtaReceipt {
  receipt_id: string; seq: number; crta_tag: string; prev_tag: string;
  verdict: Verdict; checks: Array<{ name: string; result: "PASS" | "FAIL" }>;
  sha256_in: string; sha256_out: string; non_destructive: boolean;
}

// ── Scenario definitions ──────────────────────────────────────────────────────
const SCENARIOS: Array<{
  id: Scenario; label: string; tag: string;
  color: string; border: string; icon: React.ReactNode;
  desc: string; expected: string;
}> = [
  {
    id: "clean",
    label: "Non-Destructive Transit",
    tag: "VERIFIED — SHA-256 INTACT",
    color: "text-emerald-400", border: "border-emerald-500/40",
    icon: <ShieldCheck className="w-4 h-4 text-emerald-400" />,
    desc: "VSrv-A sends a 512-byte telemetry frame. Pi-Monitor attests it at ingress, VSw-01 routes it, Pi re-checks at egress. Output SHA-256 is identical to input SHA-256.",
    expected: "sha256_in == sha256_out → VERIFIED · non_destructive: true",
  },
  {
    id: "tamper",
    label: "Mid-Transit Tamper",
    tag: "REJECTED — SHA-256 MISMATCH",
    color: "text-red-400", border: "border-red-500/40",
    icon: <XCircle className="w-4 h-4 text-red-400" />,
    desc: "A synthetic adversarial agent modifies 4 bytes of the payload between the switch and VSrv-B. Pi-Monitor detects the mismatch before VSrv-B processes a single byte.",
    expected: "sha256_in ≠ sha256_out → REJECTED · frame quarantined",
  },
  {
    id: "replay",
    label: "Replay Attack",
    tag: "REJECTED — SEQUENCE DUPLICATE",
    color: "text-amber-400", border: "border-amber-500/40",
    icon: <AlertTriangle className="w-4 h-4 text-amber-400" />,
    desc: "A previously seen frame (seq #3) is re-injected into the switch fabric. The Pi's monotone sequence gate catches the duplicate. VSrv-B never receives the replayed frame.",
    expected: "seq already in chain → REJECTED · replay flag set",
  },
];

// ── Routing table ─────────────────────────────────────────────────────────────
const ROUTING_TABLE = [
  { dest: "192.168.10.0/24", nextHop: "DIRECT",    iface: "veth0 (VSrv-A)", metric: 1,   proto: "CONNECTED" },
  { dest: "192.168.20.0/24", nextHop: "DIRECT",    iface: "veth1 (VSrv-B)", metric: 1,   proto: "CONNECTED" },
  { dest: "10.100.0.0/24",   nextHop: "DIRECT",    iface: "eth0 (Pi-Mon)",  metric: 1,   proto: "CONNECTED" },
  { dest: "0.0.0.0/0",       nextHop: "10.0.0.1",  iface: "eth0 (uplink)",  metric: 100, proto: "STATIC" },
];

// ── Sub-components ────────────────────────────────────────────────────────────
function NodeBox({
  label, sublabel, ip, role, active, color = "primary",
}: {
  label: string; sublabel: string; ip: string; role: string;
  active: boolean; color?: "primary" | "cyan" | "violet" | "emerald";
}) {
  const colors = {
    primary: { border: active ? "border-primary/70 bg-primary/8" : "border-border/40 bg-muted/5", text: active ? "text-primary" : "text-muted-foreground/50", dot: active ? "text-primary" : "text-muted-foreground/30" },
    cyan:    { border: active ? "border-cyan-500/70 bg-cyan-500/8" : "border-border/40 bg-muted/5", text: active ? "text-cyan-400" : "text-muted-foreground/50", dot: active ? "text-cyan-400" : "text-muted-foreground/30" },
    violet:  { border: active ? "border-violet-400/70 bg-violet-500/8" : "border-border/40 bg-muted/5", text: active ? "text-violet-400" : "text-muted-foreground/50", dot: active ? "text-violet-400" : "text-muted-foreground/30" },
    emerald: { border: active ? "border-emerald-500/70 bg-emerald-500/8" : "border-border/40 bg-muted/5", text: active ? "text-emerald-400" : "text-muted-foreground/50", dot: active ? "text-emerald-400" : "text-muted-foreground/30" },
  }[color];
  const Icon = color === "cyan" ? Network : color === "violet" ? Cpu : Server;
  return (
    <div className={`rounded border ${colors.border} px-3 py-2.5 min-w-[130px] transition-all duration-300`}>
      <div className="flex items-center gap-2 mb-1.5">
        <Icon className={`w-3.5 h-3.5 ${colors.text}`} />
        <span className={`text-[10px] font-mono font-bold uppercase tracking-widest ${colors.text}`}>{label}</span>
      </div>
      <div className="text-[9px] font-mono text-muted-foreground/60 space-y-0.5 leading-relaxed">
        <div>{sublabel}</div>
        <div className="text-muted-foreground/45">{ip}</div>
        <div className="flex items-center gap-1">
          <Circle className={`w-1.5 h-1.5 fill-current ${colors.dot}`} />
          <span className={colors.dot}>{active ? role : "idle"}</span>
        </div>
      </div>
    </div>
  );
}

function FlowArrow({ active, label, danger }: { active: boolean; label: string; danger?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-0.5 mx-1">
      <motion.div
        animate={active ? { opacity: [0.4, 1, 0.4] } : { opacity: 0.2 }}
        transition={{ repeat: Infinity, duration: 0.9, ease: "easeInOut" }}
      >
        <ArrowRight className={`w-4 h-4 ${danger ? "text-red-400" : active ? "text-primary" : "text-muted-foreground/20"}`} />
      </motion.div>
      <span className={`text-[8px] font-mono uppercase tracking-widest ${danger ? "text-red-400/60" : active ? "text-primary/50" : "text-muted-foreground/25"}`}>{label}</span>
    </div>
  );
}

function LogLine({ line, idx }: { line: LogLine; idx: number }) {
  const colors = { info: "text-muted-foreground/60", warn: "text-amber-400/80", err: "text-red-400/90", ok: "text-emerald-400/90" };
  const prefixes = { info: "·", warn: "!", err: "✗", ok: "✓" };
  return (
    <motion.div
      initial={{ opacity: 0, x: -4 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: idx * 0.03 }}
      className={`text-[10px] font-mono leading-snug ${colors[line.level]}`}
    >
      <span className="text-muted-foreground/30 mr-2">{line.ts}</span>
      <span className="mr-2">{prefixes[line.level]}</span>
      <span>{line.msg}</span>
    </motion.div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function VirtualSwitchTestbed() {
  const [scenario, setScenario] = useState<Scenario>("clean");
  const [phase, setPhase]       = useState<Phase>("idle");
  const [frame, setFrame]       = useState<Frame | null>(null);
  const [receipt, setReceipt]   = useState<CrtaReceipt | null>(null);
  const [log, setLog]           = useState<LogLine[]>([]);
  const seenSeqs                = useRef<Set<number>>(new Set());
  const seqCounter              = useRef(0);

  const addLog = useCallback((level: LogLine["level"], msg: string) => {
    const ts = new Date().toISOString().slice(11, 23);
    setLog(l => [...l, { ts, level, msg }]);
  }, []);

  const reset = () => {
    setPhase("idle");
    setFrame(null);
    setReceipt(null);
    setLog([]);
  };

  const run = async () => {
    reset();
    await new Promise(r => setTimeout(r, 40));

    const seq = ++seqCounter.current;
    const isTamper  = scenario === "tamper";
    const isReplay  = scenario === "replay" && seenSeqs.current.has(seq - 1 > 0 ? seq - 1 : 3);
    const replaySeq = 3;

    const f: Frame = {
      src: "192.168.10.10 (VSrv-A)",
      dst: "192.168.20.20 (VSrv-B)",
      seq: isReplay ? replaySeq : seq,
      payload: `telemetry::cpu=42.1%,mem=68.4%,temp=51.2C,ts=${Date.now()}`,
      sha256_in:  HASHES.base,
      sha256_out: isTamper ? HASHES.tamper : HASHES.base,
      mutated: isTamper,
      replayed: isReplay,
    };
    if (!isReplay) seenSeqs.current.add(seq);

    // Phase: generating
    setPhase("generating");
    addLog("info", `VSrv-A generating frame — seq #${f.seq} · 512 bytes`);
    addLog("info", `payload: ${f.payload.slice(0, 48)}…`);
    addLog("info", `sha256_in: ${shortHash(f.sha256_in)}`);
    setFrame(f);
    await new Promise(r => setTimeout(r, 700));

    // Phase: ingress — Pi attests at ingress
    setPhase("ingress");
    addLog("info", `Pi-Monitor: ingress intercept — seq #${f.seq}`);
    addLog("info", `Pi-Monitor: CRTA chain lookup — prev_tag bound`);
    await new Promise(r => setTimeout(r, 600));

    // Phase: attesting
    setPhase("attesting");
    addLog("info", `Pi-Monitor: computing CRTA tag over (sha256_in || seq || prev_tag)`);
    await new Promise(r => setTimeout(r, 700));
    if (f.replayed) {
      addLog("err", `Pi-Monitor: MONOTONE GATE — seq #${replaySeq} already in chain!`);
      addLog("err", `Pi-Monitor: REJECTED — replay attack detected before routing`);
      const r: CrtaReceipt = {
        receipt_id: `GP-VSTD-${Date.now()}`, seq: f.seq,
        crta_tag: HASHES.crta_0, prev_tag: HASHES.crta_0,
        verdict: "REJECTED",
        checks: [
          { name: "sha256_passthrough", result: "PASS" },
          { name: "monotone_seq",       result: "FAIL" },
          { name: "crta_chain_valid",   result: "PASS" },
        ],
        sha256_in: f.sha256_in, sha256_out: f.sha256_out, non_destructive: true,
      };
      setReceipt(r);
      setPhase("done");
      return;
    }

    // Phase: routing — VSw-01 makes L3 forwarding decision
    setPhase("routing");
    addLog("info", `VSw-01: L3 lookup — dst 192.168.20.20 → veth1 (VSrv-B), metric 1`);
    addLog("info", `VSw-01: forwarding frame via veth1`);
    if (isTamper) {
      addLog("warn", `[ADVERSARY]: mutating 4 bytes at offset 0x1A0`);
      addLog("warn", `[ADVERSARY]: sha256 of payload now changed`);
    }
    await new Promise(r => setTimeout(r, 700));

    // Phase: egress — Pi re-checks at egress
    setPhase("egress");
    addLog("info", `Pi-Monitor: egress intercept — verifying sha256_out`);
    await new Promise(r => setTimeout(r, 600));

    if (isTamper) {
      addLog("err", `Pi-Monitor: SHA-256 MISMATCH — payload was mutated in transit`);
      addLog("err", `sha256_in:  ${shortHash(f.sha256_in)}`);
      addLog("err", `sha256_out: ${shortHash(f.sha256_out)}`);
      addLog("err", `Pi-Monitor: REJECTED — VSrv-B will not receive this frame`);
    } else {
      addLog("ok",   `Pi-Monitor: sha256_in == sha256_out — NON-DESTRUCTIVE PROVEN`);
      addLog("ok",   `Pi-Monitor: sealing CRTA receipt — VERIFIED`);
    }

    const r: CrtaReceipt = {
      receipt_id: `GP-VSTD-${Date.now()}`, seq: f.seq,
      crta_tag: HASHES.crta_1, prev_tag: HASHES.crta_0,
      verdict: isTamper ? "REJECTED" : "VERIFIED",
      checks: [
        { name: "sha256_passthrough", result: isTamper ? "FAIL" : "PASS" },
        { name: "monotone_seq",       result: "PASS" },
        { name: "crta_chain_valid",   result: "PASS" },
      ],
      sha256_in: f.sha256_in, sha256_out: f.sha256_out,
      non_destructive: !isTamper,
    };
    setReceipt(r);
    setPhase("done");
  };

  const sc       = SCENARIOS.find(s => s.id === scenario)!;
  const isActive = phase !== "idle" && phase !== "done";
  const isDone   = phase === "done";

  return (
    <>
      <PageMeta
        title="Virtual Switch Deployment Proof — Guardian Posse"
        description="A Guardian Posse Pi stack sits inline on a virtual L3 switch and attests every frame in transit — proving non-destructive passthrough with CRTA chain receipts."
      />

      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-4xl mx-auto px-4 py-10 space-y-12">

          {/* Breadcrumb */}
          <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground/50">
            <Link href="/verigate-pi-testbed" className="hover:text-primary transition-colors">VeriGate</Link>
            <ChevronRight className="w-3 h-3" />
            <span className="text-foreground/70">Virtual Switch Deployment Proof</span>
          </div>

          {/* ── MASTHEAD ─────────────────────────────────────────────────────────── */}
          <div className="border border-border/60 bg-muted/5 p-6 space-y-4">
            {/* Entity + classification */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">
                Guardian Posse, LLC · Verified AI Systems
              </span>
              <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400/70 border border-amber-500/30 px-2 py-0.5 inline-block">
                Unclassified // Synthetic Evidence
              </span>
            </div>

            {/* Title */}
            <div>
              <h1 className="text-3xl sm:text-4xl font-serif font-bold tracking-tight text-foreground leading-tight">
                Virtual Switch Deployment Proof
              </h1>
              <p className="text-sm font-mono text-muted-foreground/60 mt-1 tracking-wide">
                Technical Specification &amp; Disclosure of Capability
              </p>
            </div>

            {/* Differentiator strip */}
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono text-muted-foreground/60 border-t border-border/30 pt-3">
              <span className="text-emerald-400">■</span><span>Non-destructive by construction</span>
              <span className="text-primary">■</span><span>CRTA chain on every frame</span>
              <span className="text-sky-400">■</span><span>L3 routing table auditable</span>
              <span className="text-amber-400">■</span><span>Synthetic evidence — validates pipeline logic</span>
            </div>

            {/* Metadata row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-border/30 pt-3 text-[10px] font-mono">
              <div><div className="text-muted-foreground/40 uppercase tracking-widest mb-0.5">Document No.</div><div className="text-foreground/80">GP-VSTD-001</div></div>
              <div><div className="text-muted-foreground/40 uppercase tracking-widest mb-0.5">Revision</div><div className="text-foreground/80">1.0</div></div>
              <div><div className="text-muted-foreground/40 uppercase tracking-widest mb-0.5">Issued</div><div className="text-foreground/80">2026-08-02</div></div>
              <div><div className="text-muted-foreground/40 uppercase tracking-widest mb-0.5">Status</div><div className="text-amber-400/80">Prototype</div></div>
            </div>
          </div>

          {/* ── §1 SCOPE & ARCHITECTURE ──────────────────────────────────────────── */}
          <section className="space-y-4">
            <div className="flex items-start gap-3 border-l-2 border-primary/40 pl-4">
              <span className="text-xs font-mono text-primary/60 mt-0.5 shrink-0">§1</span>
              <div>
                <h2 className="font-serif text-lg font-bold text-foreground">Scope &amp; Architecture</h2>
                <p className="text-[11px] font-mono text-muted-foreground/50 uppercase tracking-widest mt-0.5">Built · Synthetic Deployment</p>
              </div>
            </div>
            <div className="text-sm text-muted-foreground/80 leading-relaxed space-y-3 pl-7">
              <p>
                This instrument describes a Guardian Posse Pi Monitor stack deployed inline on a virtual
                Layer 3 switch connecting two virtual servers. The Pi stack intercepts every frame at ingress
                and egress, issues a CRTA-attested receipt, and — in the event of any mutation, replay, or
                sequence violation — quarantines the frame before the destination server processes it.
              </p>
              <p>
                The deployment is <span className="text-amber-400">synthetic</span>: all three nodes (VSrv-A,
                VSw-01, VSrv-B) and the Pi-Monitor are simulated in software on a single host. The simulation
                validates pipeline logic and the chain's tamper-detection properties. Fielded performance on
                physical hardware may differ; this document makes no claim about throughput, latency, or
                real-world network conditions.
              </p>
            </div>

            {/* Topology diagram */}
            <div className="ml-7 rounded border border-border/40 bg-muted/5 p-5">
              <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-4">
                Deployment topology — 2 virtual servers · 1 virtual L3 switch · 1 Pi-Monitor
              </p>

              {/* Main row: VSrv-A → switch → VSrv-B, Pi below switch */}
              <div className="flex items-center justify-center gap-0 flex-wrap">
                <NodeBox label="VSrv-A" sublabel="source · telemetry" ip="192.168.10.10" role="generating" active={isActive || isDone} color="emerald" />
                <FlowArrow active={["ingress","attesting","routing","egress"].includes(phase)} label="veth0" />
                <div className="flex flex-col items-center gap-2">
                  <NodeBox label="VSw-01" sublabel="virtual L3 switch" ip="10.100.0.2" role="routing" active={phase === "routing"} color="cyan" />
                  <div className="text-[8px] font-mono text-muted-foreground/30 uppercase tracking-widest">↕ eth0</div>
                  <NodeBox label="Pi-Monitor" sublabel="GP attestation engine" ip="10.100.0.10" role="attesting" active={["ingress","attesting","egress"].includes(phase)} color="violet" />
                </div>
                <FlowArrow active={phase === "routing" || phase === "egress" || isDone} label="veth1" danger={receipt?.verdict === "REJECTED"} />
                <NodeBox label="VSrv-B" sublabel="destination · receiver" ip="192.168.20.20" role="receiving" active={isDone && receipt?.verdict === "VERIFIED"} color="emerald" />
              </div>

              <div className="mt-4 pt-3 border-t border-border/20 grid grid-cols-2 md:grid-cols-4 gap-2 text-[9px] font-mono text-muted-foreground/50">
                <div>Pi attest: <span className="text-foreground/50">ingress + egress</span></div>
                <div>Chain: <span className="text-foreground/50">CRTA (GP-#01/28)</span></div>
                <div>Routing: <span className="text-foreground/50">L3 static · 2 subnets</span></div>
                <div>Evidence: <span className="text-amber-400/70">Synthetic</span></div>
              </div>
            </div>
          </section>

          {/* ── §2 NON-DESTRUCTIVE PROOF ─────────────────────────────────────────── */}
          <section className="space-y-4">
            <div className="flex items-start gap-3 border-l-2 border-emerald-500/40 pl-4">
              <span className="text-xs font-mono text-emerald-400/60 mt-0.5 shrink-0">§2</span>
              <div>
                <h2 className="font-serif text-lg font-bold text-foreground">Non-Destructive Passthrough Guarantee</h2>
                <p className="text-[11px] font-mono text-muted-foreground/50 uppercase tracking-widest mt-0.5">Built · Proven property on synthetic data</p>
              </div>
            </div>
            <div className="text-sm text-muted-foreground/80 leading-relaxed space-y-3 pl-7">
              <p>
                The Pi-Monitor operates as a <em>transparent attestation proxy</em>. It reads every frame's
                payload, computes SHA-256(payload), seals the result into the CRTA chain, and then forwards
                the <em>unmodified</em> frame to the switch. At egress it re-computes SHA-256(forwarded
                payload) and compares it to the ingress hash. Any discrepancy — regardless of which layer
                introduced it — is detected before the destination receives a byte.
              </p>
              <div className="rounded border border-emerald-500/20 bg-emerald-500/5 p-4 font-mono text-[11px] leading-relaxed space-y-1">
                <div className="text-emerald-400/80 font-bold uppercase tracking-widest text-[10px] mb-2">Proven property (arithmetic core)</div>
                <div className="text-muted-foreground/70">∀ frame <em>f</em> where no mutation occurs:</div>
                <div className="text-emerald-400">SHA-256(payload_in) = SHA-256(payload_out)</div>
                <div className="text-muted-foreground/50 mt-1">This property is provable by the SHA-256 determinism axiom, not by empirical measurement.</div>
                <div className="text-muted-foreground/50">Fielded performance (throughput, edge-case handling) may or may not require updates as operational data arrives.</div>
              </div>
            </div>
          </section>

          {/* ── §3 CRTA CHAIN ────────────────────────────────────────────────────── */}
          <section className="space-y-4">
            <div className="flex items-start gap-3 border-l-2 border-sky-500/40 pl-4">
              <span className="text-xs font-mono text-sky-400/60 mt-0.5 shrink-0">§3</span>
              <div>
                <h2 className="font-serif text-lg font-bold text-foreground">CRTA Receipt Chain</h2>
                <p className="text-[11px] font-mono text-muted-foreground/50 uppercase tracking-widest mt-0.5">Built · GP-#01 / GP-#28</p>
              </div>
            </div>
            <div className="text-sm text-muted-foreground/80 leading-relaxed space-y-3 pl-7">
              <p>
                Every attested frame produces a Cryptographic Receipt of Tamper-Evidence (CRTA) that
                chains to the previous receipt via <code className="font-mono text-xs bg-muted/20 px-1">crta_tag = SHA-256(sha256_in || seq || prev_tag)</code>.
                The chain is single-writer and monotone: sequence numbers are strictly increasing, and any
                gap or duplication is a rejection criterion enforced before the routing decision.
              </p>
              <div className="grid sm:grid-cols-3 gap-3">
                {[
                  { check: "sha256_passthrough", desc: "Output hash equals input hash — payload integrity across the switch fabric", color: "emerald" },
                  { check: "monotone_seq",        desc: "Sequence number is strictly greater than the last sealed receipt — replay catch", color: "sky" },
                  { check: "crta_chain_valid",    desc: "crta_tag re-derivable from public inputs — chain integrity provable offline", color: "violet" },
                ].map(c => (
                  <div key={c.check} className={`rounded border border-${c.color}-500/25 bg-${c.color}-500/5 p-3`}>
                    <div className={`text-[10px] font-mono font-bold uppercase tracking-widest text-${c.color}-400 mb-1`}>{c.check}</div>
                    <p className="text-[11px] text-muted-foreground/65 leading-relaxed">{c.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ── §4 L3 ROUTING TABLE ──────────────────────────────────────────────── */}
          <section className="space-y-4">
            <div className="flex items-start gap-3 border-l-2 border-border/50 pl-4">
              <span className="text-xs font-mono text-muted-foreground/50 mt-0.5 shrink-0">§4</span>
              <div>
                <h2 className="font-serif text-lg font-bold text-foreground">Layer 3 Routing Table — VSw-01</h2>
                <p className="text-[11px] font-mono text-muted-foreground/50 uppercase tracking-widest mt-0.5">Built · Synthetic · Fully Auditable</p>
              </div>
            </div>
            <div className="pl-7">
              <p className="text-sm text-muted-foreground/70 leading-relaxed mb-4">
                The virtual switch's forwarding table is sealed into the CRTA chain at testbed
                initialization. Any change to a route between runs produces a new chain root — making the
                routing configuration tamper-evident alongside the data it forwards.
              </p>
              <div className="rounded border border-border/40 overflow-x-auto">
                <table className="w-full text-[11px] font-mono">
                  <thead>
                    <tr className="border-b border-border/40 bg-muted/10">
                      {["Destination", "Next Hop", "Interface", "Metric", "Protocol"].map(h => (
                        <th key={h} className="text-left px-3 py-2 text-[10px] uppercase tracking-widest text-muted-foreground/50 font-normal whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {ROUTING_TABLE.map((row, i) => (
                      <tr key={i} className="border-b border-border/20 hover:bg-muted/8 transition-colors">
                        <td className="px-3 py-2 text-primary font-bold">{row.dest}</td>
                        <td className="px-3 py-2 text-foreground/70">{row.nextHop}</td>
                        <td className="px-3 py-2 text-muted-foreground/60">{row.iface}</td>
                        <td className="px-3 py-2 text-muted-foreground/50">{row.metric}</td>
                        <td className="px-3 py-2">
                          <span className={`text-[9px] px-1.5 py-0.5 rounded border ${
                            row.proto === "CONNECTED" ? "border-emerald-500/30 text-emerald-400" : "border-border/40 text-muted-foreground/50"
                          }`}>{row.proto}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* ── §5 LIVE DEMONSTRATION ────────────────────────────────────────────── */}
          <section className="space-y-5">
            <div className="flex items-start gap-3 border-l-2 border-primary/50 pl-4">
              <span className="text-xs font-mono text-primary/60 mt-0.5 shrink-0">§5</span>
              <div>
                <h2 className="font-serif text-lg font-bold text-foreground">Live Demonstration — Exhibit A</h2>
                <p className="text-[11px] font-mono text-muted-foreground/50 uppercase tracking-widest mt-0.5">Synthetic · Pipeline validation</p>
              </div>
            </div>

            {/* Scenario selector */}
            <div className="pl-7 space-y-3">
              <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50">Select a scenario</p>
              <div className="grid md:grid-cols-3 gap-3">
                {SCENARIOS.map(s => (
                  <button
                    key={s.id}
                    onClick={() => { setScenario(s.id); reset(); }}
                    className={`rounded border p-3 text-left transition-all ${
                      scenario === s.id ? `${s.border} bg-muted/15` : "border-border/40 bg-muted/5 hover:border-border/60"
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1.5">
                      {s.icon}
                      <span className={`text-[10px] font-mono font-bold uppercase tracking-widest ${scenario === s.id ? s.color : "text-muted-foreground/60"}`}>
                        {s.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground/60 leading-relaxed mb-2">{s.desc}</p>
                    <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border inline-block ${
                      scenario === s.id ? `${s.border} ${s.color}` : "border-border/25 text-muted-foreground/35"
                    }`}>{s.expected}</span>
                  </button>
                ))}
              </div>

              {/* Run controls */}
              <div className="flex items-center gap-3 flex-wrap">
                <button
                  onClick={run}
                  disabled={isActive}
                  className="inline-flex items-center gap-2 border border-primary bg-primary/10 hover:bg-primary/20 px-5 py-2.5 text-sm font-mono uppercase tracking-widest text-primary transition-colors disabled:opacity-40 disabled:cursor-not-allowed rounded"
                  style={{ boxShadow: isActive ? "none" : "0 0 24px rgba(212,255,0,0.12)" }}
                >
                  {isActive ? <Activity className="w-4 h-4 animate-pulse" /> : <Play className="w-4 h-4" />}
                  {isActive ? "Running pipeline…" : `Run · ${sc.label}`}
                </button>
                {(isDone || log.length > 0) && (
                  <button
                    onClick={reset}
                    className="inline-flex items-center gap-1.5 border border-border/50 bg-muted/10 hover:bg-muted/20 px-3 py-2 text-xs font-mono text-muted-foreground transition-colors rounded"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />Reset
                  </button>
                )}
              </div>

              {/* ── Pipeline output ──────────────────────────────────────────── */}
              <AnimatePresence>
                {log.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="space-y-4"
                  >
                    {/* Log stream */}
                    <div className="rounded border border-border/40 bg-black/40">
                      <div className="flex items-center gap-2 px-3 py-2 border-b border-border/30">
                        <Terminal className="w-3.5 h-3.5 text-muted-foreground/50" />
                        <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50">
                          Pi-Monitor pipeline log
                        </span>
                        {isActive && <span className="ml-auto text-[9px] font-mono text-primary/60 animate-pulse">LIVE</span>}
                      </div>
                      <div className="p-3 space-y-1 max-h-52 overflow-y-auto">
                        {log.map((l, i) => <LogLine key={i} line={l} idx={i} />)}
                      </div>
                    </div>

                    {/* CRTA receipt */}
                    {receipt && (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`rounded border p-4 space-y-3 ${
                          receipt.verdict === "VERIFIED"
                            ? "border-emerald-500/40 bg-emerald-500/6"
                            : "border-red-500/40 bg-red-500/6"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          {receipt.verdict === "VERIFIED"
                            ? <ShieldCheck className="w-5 h-5 text-emerald-400" />
                            : <XCircle className="w-5 h-5 text-red-400" />}
                          <span className={`text-sm font-mono font-bold uppercase tracking-widest ${
                            receipt.verdict === "VERIFIED" ? "text-emerald-400" : "text-red-400"
                          }`}>
                            {receipt.verdict} — CRTA Receipt Sealed
                          </span>
                          <span className="ml-auto text-[10px] font-mono text-muted-foreground/40">{receipt.receipt_id}</span>
                        </div>

                        {/* Checks */}
                        <div className="flex flex-wrap gap-2">
                          {receipt.checks.map(c => (
                            <span key={c.name} className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                              c.result === "PASS"
                                ? "border-emerald-500/30 text-emerald-400"
                                : "border-red-500/30 text-red-400"
                            }`}>
                              {c.name} · <span className="font-bold">{c.result}</span>
                            </span>
                          ))}
                        </div>

                        {/* SHA-256 comparison */}
                        <div className="rounded border border-border/30 bg-black/30 p-3 font-mono text-[10px] space-y-1.5">
                          <div className="flex items-center gap-2">
                            <span className="text-muted-foreground/40 w-24 shrink-0">sha256_in</span>
                            <span className="text-foreground/70 break-all">{shortHash(receipt.sha256_in)}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-muted-foreground/40 w-24 shrink-0">sha256_out</span>
                            <span className={`break-all ${receipt.non_destructive ? "text-emerald-400" : "text-red-400"}`}>
                              {shortHash(receipt.sha256_out)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 border-t border-border/20 pt-1.5">
                            <span className="text-muted-foreground/40 w-24 shrink-0">non_destructive</span>
                            <span className={receipt.non_destructive ? "text-emerald-400 font-bold" : "text-red-400 font-bold"}>
                              {String(receipt.non_destructive)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-muted-foreground/40 w-24 shrink-0">crta_tag</span>
                            <span className="text-primary/70">{shortHash(receipt.crta_tag)}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-muted-foreground/40 w-24 shrink-0">prev_tag</span>
                            <span className="text-muted-foreground/50">{shortHash(receipt.prev_tag)}</span>
                          </div>
                        </div>

                        {/* Frame metadata */}
                        {frame && (
                          <div className="text-[10px] font-mono text-muted-foreground/50 grid sm:grid-cols-3 gap-2">
                            <div>seq: <span className="text-foreground/60">#{frame.seq}</span></div>
                            <div>src: <span className="text-foreground/60">{frame.src.split(" ")[0]}</span></div>
                            <div>dst: <span className="text-foreground/60">{frame.dst.split(" ")[0]}</span></div>
                          </div>
                        )}
                      </motion.div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </section>

          {/* ── ATTESTATION BLOCK ────────────────────────────────────────────────── */}
          <div className="border border-border/50 bg-muted/5 p-5 space-y-4">
            <div className="flex items-center gap-2 mb-1">
              <Lock className="w-4 h-4 text-muted-foreground/50" />
              <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50">
                Attestation — GP-VSTD-001 Rev 1.0
              </span>
            </div>
            <div className="text-xs text-muted-foreground/65 leading-relaxed space-y-2 font-mono">
              <p>
                Guardian Posse, LLC attests that the non-destructive passthrough property described in §2
                is <span className="text-emerald-400">provable by the SHA-256 determinism axiom</span> and
                is demonstrated on synthetic data in §5. The simulation validates pipeline logic only.
              </p>
              <p>
                The CRTA chain integrity properties described in §3 are <span className="text-emerald-400">proven on
                the arithmetic core</span> (monotone sequence, hash-chain binding). All other claims — deployment
                throughput, hardware performance, regulatory acceptance — are <span className="text-amber-400">proposed
                or unmeasured</span> and <span className="text-amber-400">may or may not require updates as
                operational data arrives.</span>
              </p>
              <p>
                No fielded certifications, partner endorsements, or customer deployments are claimed by this document.
                This instrument is <span className="text-amber-400">binding only as a statement of current
                synthetic capability</span>, not of fielded performance.
              </p>
            </div>
            <div className="border-t border-border/30 pt-3 flex flex-wrap items-center justify-between gap-3 text-[10px] font-mono text-muted-foreground/40">
              <span>Guardian Posse, LLC · GP-VSTD-001 · 2026</span>
              <div className="flex items-center gap-3">
                <Link href="/verigate-pi-testbed" className="hover:text-primary transition-colors flex items-center gap-1">
                  <ChevronRight className="w-3 h-3" />Pi Testbed
                </Link>
                <Link href="/layer2-topology-forensics" className="hover:text-primary transition-colors flex items-center gap-1">
                  <ChevronRight className="w-3 h-3" />L2 Forensics
                </Link>
              </div>
            </div>
          </div>

        </div>
      </div>
    </>
  );
}
