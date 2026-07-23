/**
 * /pcm-authority-continuity — FAM-AC: Authority Continuity Family
 * Guardian Posse, LLC · GP-#214–#217
 *
 * Presents the full governance stack:
 *   Hardware/execution (PCMrtos)  →  PAC-CR  →  DSB-CR  →  EEB-CR  →  ACM-BR  →  external governance layer
 */

import { useState } from "react";
import { Link } from "wouter";
import { ShieldCheck, GitMerge, Clock, Link2, ChevronDown, ChevronRight, CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import {
  issuePacReceipt, issueDsbReceipt, issueEebReceipt, issueAcmBridge,
  type PacReceipt, type DsbReceipt, type EebReceipt, type AcmReceipt,
} from "@/lib/pcmAuthorityChain";

const BASE = import.meta.env.BASE_URL;

// ─── Theorem badge ─────────────────────────────────────────────────────────

function TheoremBadge({ id, verdict, note }: { id: string; verdict: "PASS" | "FAIL"; note: string }) {
  return (
    <div className={`flex items-start gap-2 py-1 px-2 rounded text-[10px] font-mono ${verdict === "PASS" ? "bg-primary/10 text-primary" : "bg-red-500/10 text-red-400"}`}>
      {verdict === "PASS"
        ? <CheckCircle2 className="w-3 h-3 mt-0.5 shrink-0" />
        : <XCircle className="w-3 h-3 mt-0.5 shrink-0" />}
      <span><span className="font-bold">{id}</span> — {note}</span>
    </div>
  );
}

// ─── Receipt card ──────────────────────────────────────────────────────────

function ReceiptCard({ label, tag, children }: { label: string; tag: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-border rounded bg-background/60">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-primary/5 transition-colors"
      >
        <div className="flex items-center gap-3">
          <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
          <span className="text-sm font-mono uppercase tracking-widest text-foreground">{label}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[10px] font-mono text-primary truncate max-w-[160px]">{tag}</span>
          {open ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
        </div>
      </button>
      {open && <div className="px-4 pb-4 space-y-1.5 border-t border-border/60 pt-3">{children}</div>}
    </div>
  );
}

// ─── Live stack demo ────────────────────────────────────────────────────────

interface StackResult {
  pac: PacReceipt;
  dsb: DsbReceipt;
  eeb: EebReceipt;
  acm: AcmReceipt;
  totalMs: number;
}

function LiveDemo() {
  const [result, setResult] = useState<StackResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<"clean" | "drift" | "shrink" | "expired">("clean");

  const run = async () => {
    if (running) return;
    setRunning(true);
    const t0 = performance.now();
    const key = "fam-ac-demo-key-2026";

    // Simulate a PCMrtos tick receipt head (would come from RTCR in production)
    const pcmTickHead = await (async () => {
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`tick|42|${Date.now()}`));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
    })();

    // ── Scenario variants ──────────────────────────────────────────────────
    const policyHash = scenario === "drift"
      ? "policy-hash-NEW-DRIFTED"  // simulates a policy that changed after authorization
      : "policy-hash-v2.1.3-stable";

    const currentScope = scenario === "shrink"
      ? ["read:sensors", "read:telemetry"]           // delegator lost write/command authority
      : ["read:sensors", "read:telemetry", "write:actuators", "command:navigation"];

    const evidenceExpiry = scenario === "expired"
      ? new Date(Date.now() - 5 * 86_400_000).toISOString()   // 5 days ago
      : new Date(Date.now() + 180 * 86_400_000).toISOString(); // 6 months out

    // ── PAC-CR ────────────────────────────────────────────────────────────
    const pac = await issuePacReceipt(key, {
      taskId: "RTOS-TASK-NAV-003",
      tickSeq: 42,
      activePolicyHash: policyHash,
      policyVersion: "v2.1.3",
      prevPacTag: "0000000000000000",
    });

    // ── DSB-CR ────────────────────────────────────────────────────────────
    const dsb = await issueDsbReceipt(key, {
      delegatorId: "AUTHORITY-NODE-ALPHA",
      delegateeId: "RTOS-TASK-NAV-003",
      grantedScope: ["read:sensors", "read:telemetry", "write:actuators", "command:navigation"],
      currentScope,
      prevDsbTag: pac.pacTag,
    });

    // ── EEB-CR ────────────────────────────────────────────────────────────
    const eeb = await issueEebReceipt(key, {
      evidenceId: "CERT-CMMC-L2-2025",
      evidenceType: "CMMC Level 2 Certification",
      issuedAt: "2025-01-15T00:00:00Z",
      expiresAt: evidenceExpiry,
      warnDays: 30,
      prevEebTag: dsb.dsbTag,
    });

    // ── ACM-BR ────────────────────────────────────────────────────────────
    const acm = await issueAcmBridge(key, {
      pcmTickChainHead: pcmTickHead,
      pacChainHead: pac.pacTag,
      dsbChainHead: dsb.dsbTag,
      eebChainHead: eeb.eebTag,
      externalGovernanceChainHead: "da5f3b...external-governance-layer-head",
      governanceLayerId: "DecisionAssure-compatible-governance-layer",
      bindingProtocol: "ACM-BR-v1",
      prevAcmTag: "0000000000000000",
    });

    setResult({ pac, dsb, eeb, acm, totalMs: Math.round(performance.now() - t0) });
    setRunning(false);
  };

  const scenarioLabels: Record<typeof scenario, { label: string; color: string; desc: string }> = {
    clean:   { label: "All clear",         color: "border-primary/40 text-primary",     desc: "Policy stable · delegation intact · evidence fresh" },
    drift:   { label: "Policy drift",      color: "border-yellow-500/40 text-yellow-400", desc: "Policy hash changed after authorization was granted" },
    shrink:  { label: "Scope shrinkage",   color: "border-orange-500/40 text-orange-400", desc: "Delegator lost write/command authority after granting it" },
    expired: { label: "Evidence expired",  color: "border-red-500/40 text-red-400",      desc: "Supporting certification expired mid-mission" },
  };

  return (
    <div className="space-y-5">
      {/* Scenario selector */}
      <div>
        <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Select scenario</p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {(Object.entries(scenarioLabels) as [typeof scenario, typeof scenarioLabels[typeof scenario]][]).map(([key, s]) => (
            <button
              key={key}
              onClick={() => { setScenario(key); setResult(null); }}
              className={`border rounded px-3 py-2 text-left transition-all ${scenario === key ? s.color + " bg-primary/10" : "border-border/40 text-muted-foreground hover:border-border"}`}
            >
              <div className="text-[10px] font-mono uppercase tracking-widest font-bold">{s.label}</div>
              <div className="text-[9px] font-mono text-muted-foreground mt-0.5 leading-snug">{s.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Run button */}
      <button
        onClick={run}
        disabled={running}
        className="w-full border border-primary text-primary font-mono uppercase tracking-widest text-sm px-6 py-3 rounded hover:bg-primary/10 transition-colors disabled:opacity-50"
      >
        {running ? "Running authority chain…" : "▶ Run Full Governance Stack"}
      </button>

      {/* Results */}
      {result && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
            <span>STACK COMPLETE — {result.totalMs}ms · 4 receipts issued</span>
            <span className="text-primary">WebCrypto HMAC-SHA-256</span>
          </div>

          {/* PAC */}
          <ReceiptCard label="PAC-CR · Policy Authority Continuity" tag={result.pac.pacTag}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Task: <span className="text-foreground">{result.pac.taskId}</span> · Tick: <span className="text-foreground">#{result.pac.tickSeq}</span></div>
              <div>Policy: <span className="text-foreground">{result.pac.activePolicyHash}</span></div>
              <div>Version: <span className="text-foreground">{result.pac.policyVersion}</span></div>
            </div>
            {result.pac.theorems.map(t => <TheoremBadge key={t.id} {...t} />)}
          </ReceiptCard>

          {/* DSB */}
          <ReceiptCard label="DSB-CR · Delegation Shrinkage Binding" tag={result.dsb.dsbTag}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Delegator: <span className="text-foreground">{result.dsb.delegatorId}</span></div>
              <div>Grantee: <span className="text-foreground">{result.dsb.delegateeId}</span></div>
              <div>Granted: <span className="text-foreground">{result.dsb.grantedScope.join(", ")}</span></div>
              <div>Current: <span className={result.dsb.shrinkageDetected ? "text-orange-400" : "text-foreground"}>{result.dsb.currentScope.join(", ")}</span></div>
              {result.dsb.shrinkageDetected && (
                <div className="flex items-center gap-1 text-orange-400">
                  <AlertTriangle className="w-3 h-3" />
                  <span>Shrinkage: {result.dsb.removedCapabilities.join(", ")} removed — chained</span>
                </div>
              )}
            </div>
            {result.dsb.theorems.map(t => <TheoremBadge key={t.id} {...t} />)}
          </ReceiptCard>

          {/* EEB */}
          <ReceiptCard label="EEB-CR · Evidence Expiry Binding" tag={result.eeb.eebTag}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Evidence: <span className="text-foreground">{result.eeb.evidenceId}</span></div>
              <div>Type: <span className="text-foreground">{result.eeb.evidenceType}</span></div>
              <div>Expires: <span className="text-foreground">{result.eeb.expiresAt.slice(0, 10)}</span></div>
              <div>Days remaining: <span className={result.eeb.verdict === "EXPIRED" ? "text-red-400" : result.eeb.verdict === "EXPIRING_SOON" ? "text-yellow-400" : "text-primary"}>{result.eeb.daysRemaining}</span></div>
              <div className="flex items-center gap-1">
                {result.eeb.verdict === "EXPIRED" && <><XCircle className="w-3 h-3 text-red-400" /><span className="text-red-400">EXPIRED — chain marks this tick</span></>}
                {result.eeb.verdict === "EXPIRING_SOON" && <><AlertTriangle className="w-3 h-3 text-yellow-400" /><span className="text-yellow-400">EXPIRING_SOON — warning chained</span></>}
                {result.eeb.verdict === "VALID" && <><CheckCircle2 className="w-3 h-3 text-primary" /><span className="text-primary">VALID — evidence fresh</span></>}
              </div>
            </div>
            {result.eeb.theorems.map(t => <TheoremBadge key={t.id} {...t} />)}
          </ReceiptCard>

          {/* ACM */}
          <ReceiptCard label="ACM-BR · Authority Continuity Merkle Bridge" tag={result.acm.acmTag}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>PCMrtos tick head: <span className="text-foreground">{result.acm.pcmTickChainHead}</span></div>
              <div>PAC chain head: <span className="text-foreground">{result.acm.pacChainHead}</span></div>
              <div>DSB chain head: <span className="text-foreground">{result.acm.dsbChainHead}</span></div>
              <div>EEB chain head: <span className="text-foreground">{result.acm.eebChainHead}</span></div>
              <div className="border-t border-border/40 pt-1 mt-1">
                Bridge hash: <span className="text-primary font-bold">{result.acm.bridgeHash}</span>
              </div>
              <div>External governance head: <span className="text-foreground">{result.acm.externalGovernanceChainHead.slice(0, 24)}…</span></div>
              <div>Governance layer: <span className="text-foreground">{result.acm.governanceLayerId}</span></div>
              <div>Protocol: <span className="text-foreground">{result.acm.bindingProtocol}</span></div>
            </div>
            {result.acm.theorems.map(t => <TheoremBadge key={t.id} {...t} />)}
          </ReceiptCard>
        </div>
      )}
    </div>
  );
}

// ─── Stack diagram ─────────────────────────────────────────────────────────

function StackDiagram() {
  const layers = [
    {
      label: "Hardware / Execution",
      owner: "PCMrtos · RTCR",
      question: "Was the execution environment physically intact at tick T?",
      detail: "HMAC-chained receipt at every RTOS task tick, wear-epoch physics rooted",
      color: "border-primary/60 bg-primary/5 text-primary",
      dot: "bg-primary",
    },
    {
      label: "Policy Authority",
      owner: "PAC-CR · GP-#214",
      question: "Was the authorizing policy still active at tick T?",
      detail: "activePolicyHash bound into tick HMAC — silent policy drift diverges the chain",
      color: "border-cyan-500/60 bg-cyan-500/5 text-cyan-400",
      dot: "bg-cyan-400",
    },
    {
      label: "Delegation Continuity",
      owner: "DSB-CR · GP-#215",
      question: "Had the delegator's authority shrunk below what was granted?",
      detail: "Granted scope vs current scope sealed — shrinkage detected and chained",
      color: "border-violet-500/60 bg-violet-500/5 text-violet-400",
      dot: "bg-violet-400",
    },
    {
      label: "Evidence Freshness",
      owner: "EEB-CR · GP-#216",
      question: "Had any supporting credential or certification expired?",
      detail: "Evidence expiry window bound — exact tick of lapse chained permanently",
      color: "border-amber-500/60 bg-amber-500/5 text-amber-400",
      dot: "bg-amber-400",
    },
    {
      label: "Cross-Layer Bridge",
      owner: "ACM-BR · GP-#217",
      question: "Can an external governance layer bind to the full PCMrtos chain?",
      detail: "bridgeHash = sha256(tick ∥ PAC ∥ DSB ∥ EEB) — external SHA-256 chain binds here without protocol changes",
      color: "border-green-500/60 bg-green-500/5 text-green-400",
      dot: "bg-green-400",
    },
    {
      label: "Audit",
      owner: "External governance layer",
      question: "Was every action authorized, executed, and evidenced correctly?",
      detail: "Binds externalGovernanceChainHead into ACM-BR tag — complete end-to-end receipt",
      color: "border-border/40 bg-background/40 text-muted-foreground",
      dot: "bg-muted-foreground",
    },
  ];

  return (
    <div className="space-y-0">
      {layers.map((l, i) => (
        <div key={i} className="flex gap-4 items-stretch">
          {/* connector line */}
          <div className="flex flex-col items-center w-6 shrink-0">
            <div className={`w-3 h-3 rounded-full mt-3.5 shrink-0 ${l.dot}`} />
            {i < layers.length - 1 && <div className="w-px flex-1 bg-border/40 mt-1" />}
          </div>
          {/* card */}
          <div className={`flex-1 border rounded p-3 mb-2 ${l.color}`}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-mono uppercase tracking-widest font-bold">{l.label}</span>
              <span className="text-[9px] font-mono opacity-70">{l.owner}</span>
            </div>
            <p className="text-xs font-medium leading-snug mb-1">{l.question}</p>
            <p className="text-[10px] font-mono opacity-70 leading-snug">{l.detail}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Innovations table ─────────────────────────────────────────────────────

const INNOVATIONS = [
  {
    pcm: "PAC-CR", roman: "PCM-XCVII", gp: "#214",
    title: "Policy Authority Continuity Receipt",
    math: "pacTag = HMAC(key, taskId ∥ tickSeq ∥ activePolicyHash ∥ policyVersion ∥ issuedAt ∥ prevPacTag)",
    standards: ["EU AI Act Art. 9", "NIST AI RMF GOVERN 1.7", "ISO 42001 §6.1"],
    theorems: ["PAC.1 policy binding", "PAC.2 chain integrity", "PAC.3 rollback detection", "PAC.4 version binding"],
  },
  {
    pcm: "DSB-CR", roman: "PCM-XCVIII", gp: "#215",
    title: "Delegation Shrinkage Binding Receipt",
    math: "dsbTag = HMAC(key, delegatorId ∥ delegateeId ∥ grantedScope ∥ currentScope ∥ scopeHash ∥ shrinkageDetected ∥ issuedAt ∥ prevDsbTag)",
    standards: ["NIST SP 800-207 ZTA §4.3", "EU AI Act Art. 22", "ISO 42001 §6.2"],
    theorems: ["DSB.1 scope binding", "DSB.2 shrinkage detection", "DSB.3 chain integrity", "DSB.4 delegatee identity"],
  },
  {
    pcm: "EEB-CR", roman: "PCM-XCIX", gp: "#216",
    title: "Evidence Expiry Binding Receipt",
    math: "eebTag = HMAC(key, evidenceId ∥ evidenceType ∥ expiresAt ∥ checkAt ∥ daysRemaining ∥ verdict ∥ prevEebTag)",
    standards: ["CMMC 2.0 IA.3.083", "NIST AI RMF MAP 3.5", "EU AI Act Art. 10 §3", "ISO 42001 §9.1"],
    theorems: ["EEB.1 expiry binding", "EEB.2 verdict tamper-evidence", "EEB.3 chain integrity", "EEB.4 timing honesty"],
  },
  {
    pcm: "ACM-BR", roman: "PCM-C", gp: "#217",
    title: "Authority Continuity Merkle Bridge",
    math: "bridgeHash = sha256(pcmTickHead ∥ pacHead ∥ dsbHead ∥ eebHead)\nacmTag = HMAC(key, bridgeHash ∥ extGovernanceHead ∥ governanceLayerId ∥ protocol ∥ issuedAt ∥ prevAcmTag)",
    standards: ["NIST SP 800-207 ZTA §4.4", "NIST AI RMF GOVERN 6.2", "EU AI Act Art. 53"],
    theorems: ["ACM.1 bridge binding", "ACM.2 external chain binding", "ACM.3 governance identity", "ACM.4 protocol binding"],
  },
];

// ─── Page ──────────────────────────────────────────────────────────────────

export default function AuthorityContinuity() {
  const [openInv, setOpenInv] = useState<string | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header bar */}
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            UNCLASSIFIED // PROTOTYPE · GUARDIAN POSSE, LLC · FAM-AC
          </span>
          <Link href="/neurpac-testbed"
            className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">
            ← PCM Testbed
          </Link>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-5xl">

        {/* Hero */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <GitMerge className="w-6 h-6 text-primary" />
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground">FAM-AC · GP-#214–#217 · Proposed</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight mb-4">
            Authority<br />
            <span className="text-primary">Continuity</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed italic font-serif">
            Proving that the authorization was intact — not just the execution environment.
          </p>
        </div>

        {/* The seam */}
        <section className="mb-14">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">The governance seam</p>
          <div className="border border-border/60 rounded-lg p-6 bg-background/40 mb-6">
            <p className="text-base leading-relaxed text-foreground mb-4">
              PCMrtos tick receipts prove the <strong>execution environment</strong> was physically intact at every task tick —
              HMAC-chained through wear-epoch physics. That is the foundation.
            </p>
            <p className="text-base leading-relaxed text-foreground mb-4">
              But execution environment integrity is not the same as <strong>authority continuity</strong>.
              Between the moment an action is authorized and the moment it executes, three independent
              failure modes can invalidate the authorization silently:
            </p>
            <div className="grid md:grid-cols-3 gap-4 mt-4">
              {[
                { icon: <ShieldCheck className="w-4 h-4" />, label: "Policy drift", desc: "The governance predicate that authorized the action has changed since authorization was granted." },
                { icon: <GitMerge className="w-4 h-4" />, label: "Delegation shrinkage", desc: "The delegator's own authority was reduced after they sub-delegated — the grantee now holds more than the grantor." },
                { icon: <Clock className="w-4 h-4" />, label: "Evidence expiry", desc: "A credential, certification, or accreditation supporting the ongoing authorization has lapsed mid-mission." },
              ].map(item => (
                <div key={item.label} className="border border-border/40 rounded p-3">
                  <div className="flex items-center gap-2 text-primary mb-1.5">{item.icon}<span className="text-xs font-mono uppercase tracking-widest font-bold">{item.label}</span></div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed">
            FAM-AC adds four HMAC-chained receipts that close all three gaps — and provides a formal
            bridge receipt (ACM-BR) that any external policy governance layer can bind to without
            requiring protocol changes on either side.
          </p>
        </section>

        {/* Full stack diagram */}
        <section className="mb-14">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">Full governance stack</p>
          <StackDiagram />
        </section>

        {/* Live demo */}
        <section className="mb-14">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Live browser demo — WebCrypto HMAC-SHA-256</p>
          <p className="text-xs text-muted-foreground mb-5 leading-relaxed">
            All four receipts run in your browser using the WebCrypto API. Keys are ephemeral — nothing leaves the page.
            Select a scenario to see how each failure mode is detected and chained, then run the full stack.
          </p>
          <LiveDemo />
        </section>

        {/* Innovations */}
        <section className="mb-14">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">Innovations — FAM-AC</p>
          <div className="space-y-3">
            {INNOVATIONS.map(inv => (
              <div key={inv.pcm} className="border border-border/60 rounded-lg overflow-hidden">
                <button
                  onClick={() => setOpenInv(openInv === inv.pcm ? null : inv.pcm)}
                  className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-primary/5 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <span className="text-[10px] font-mono text-muted-foreground">{inv.roman}</span>
                    <span className="text-sm font-mono uppercase tracking-widest text-primary font-bold">{inv.pcm}</span>
                    <span className="text-sm text-foreground">{inv.title}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-mono text-muted-foreground">GP-{inv.gp} · Proposed</span>
                    {openInv === inv.pcm ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                  </div>
                </button>
                {openInv === inv.pcm && (
                  <div className="px-5 pb-5 border-t border-border/60 pt-4 space-y-4">
                    <div>
                      <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">HMAC construction</p>
                      <pre className="bg-background/60 border border-border/40 rounded p-3 text-[11px] font-mono text-primary whitespace-pre-wrap leading-relaxed">{inv.math}</pre>
                    </div>
                    <div className="grid md:grid-cols-2 gap-4">
                      <div>
                        <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Theorems</p>
                        <div className="space-y-1">
                          {inv.theorems.map(t => (
                            <div key={t} className="flex items-center gap-2 text-[10px] font-mono text-primary">
                              <CheckCircle2 className="w-3 h-3 shrink-0" />{t}
                            </div>
                          ))}
                        </div>
                      </div>
                      <div>
                        <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Standards mapping</p>
                        <div className="space-y-1">
                          {inv.standards.map(s => (
                            <div key={s} className="text-[10px] font-mono text-muted-foreground">{s}</div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Integration seam */}
        <section className="mb-14">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">
            <Link2 className="w-3 h-3 inline-block mr-1 -mt-0.5" />
            External governance layer integration seam (ACM-BR)
          </p>
          <div className="border border-green-500/30 bg-green-500/5 rounded-lg p-6">
            <p className="text-sm leading-relaxed text-foreground mb-4">
              ACM-BR is designed as a <strong>zero-protocol-change integration point</strong> for any external
              authority continuity or policy governance layer. The external layer receives a single
              <code className="text-primary font-mono text-xs mx-1">bridgeHash</code> it can bind its own
              SHA-256 chain to — no changes to PCMrtos, no changes to the external chain format.
            </p>
            <pre className="bg-background/80 border border-green-500/20 rounded p-4 text-[11px] font-mono text-green-400 leading-relaxed overflow-x-auto">{`// What PCMrtos publishes (ACM-BR output):
{
  "bridgeHash": "<sha256(pcmTickHead|pacHead|dsbHead|eebHead)>",
  "acmTag": "<HMAC(key, bridgeHash|extHead|layerId|protocol|issuedAt|prevTag)>",
  "issuedAt": "<ISO-8601>",
  "bindingProtocol": "ACM-BR-v1"
}

// What an external governance layer does:
extChainEntry.prevHash = acmBridgeReceipt.bridgeHash;
// The external chain is now cryptographically bound to the
// PCMrtos execution + authority continuity receipt chain.`}</pre>
            <p className="text-xs text-muted-foreground mt-4 leading-relaxed">
              The bridgeHash commits to all four receipt chain heads simultaneously.
              Any mutation in the PCMrtos execution record, the policy state, the delegation scope,
              or the evidence freshness state propagates into the bridgeHash — and therefore
              into any external chain that bound to it.
            </p>
          </div>
        </section>

        {/* CTA */}
        <section className="border-t border-border/60 pt-8 flex flex-wrap gap-4">
          <a href={`${BASE}rtospcm`}
            className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors">
            rtosPCM Testbed →
          </a>
          <Link href="/neurpac-testbed"
            className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">
            PCM Testbed →
          </Link>
          <Link href="/pcm-bot"
            className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">
            PCM^bot Hub →
          </Link>
          <Link href="/ai-governance-kernel"
            className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">
            AI Governance Kernel →
          </Link>
        </section>
      </div>
    </div>
  );
}
