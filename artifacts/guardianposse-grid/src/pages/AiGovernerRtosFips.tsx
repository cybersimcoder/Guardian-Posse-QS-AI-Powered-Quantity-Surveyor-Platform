/**
 * /aigoverner-rtos-fips — FAM-FB: FIPS Boundary Closure for AIGoverner^RTOS
 * Guardian Posse, LLC
 *
 * 4 inventions that close or formally compensate for every open FIPS 140-3
 * gap in the AIGoverner^RTOS key system.
 * GP-#556–#559 · PCM-CCCCXLIII–CCCCXLVI · 2026-07-20
 */
import { useState, useRef } from "react";
import { Link } from "wouter";
import { Shield, Key, Lock, CheckCircle2, AlertTriangle, ChevronRight, ArrowRight, Cpu, Play, FileText, Layers } from "lucide-react";
import { motion } from "framer-motion";

const VIOLET = "#7c3aed";
const AMBER  = "#f59e0b";
const CYAN   = "#22d3ee";
const EMERALD = "#10b981";
const RED    = "#ef4444";

// ── Gap/closure matrix ────────────────────────────────────────────────────────
const GAPS = [
  { id: "MODULE",   label: "Cryptographic module validation", sev: "CRITICAL", closedBy: ["FKRD-CR", "FCMP-CR"], method: "Routing enforcement + compensating controls manifest" },
  { id: "BOUNDARY", label: "Physical / logical security boundary", sev: "CRITICAL", closedBy: ["FLBR-CR", "FVMS-CR"], method: "Logical boundary receipt + POA&M migration seal" },
  { id: "KEYSTORE", label: "Cryptographic key storage",       sev: "HIGH",     closedBy: ["FKRD-CR", "FCMP-CR"], method: "Key handle delegation + SP 800-57 attestation" },
  { id: "ATO",      label: "System authorization (ATO)",      sev: "HIGH",     closedBy: ["FLBR-CR", "FVMS-CR"], method: "Formal boundary posture + RMF migration evidence" },
  { id: "CDS",      label: "Cross-domain solution (CDS)",     sev: "MEDIUM",   closedBy: ["FVMS-CR"], method: "Migration seal documents CDS requirement + upgrade path" },
];

const RECEIPTS = [
  {
    id: "FKRD-CR",
    gp: "GP-#556",
    pcm: "PCM-CCCCXLIII",
    name: "FIPS Key Routing Delegation Receipt",
    color: VIOLET,
    closes: ["MODULE", "KEYSTORE"],
    summary: "Routes every AIGoverner^RTOS key operation through a declared CMVP-validated module and issues a signed receipt binding the RTOS task identity to the HSM operation. Extends TSOV-CR (task sovereignty) into the cryptographic boundary.",
    claims: [
      { id: "FKRD.1", text: "Per-operation CMVP module binding: task ID → HSM cert # → operation hash in every receipt tag" },
      { id: "FKRD.2", text: "Routing enforcement gate: RTOS scheduler rejects task continuation if key operation receipt is absent or HSM delegation failed" },
      { id: "FKRD.3", text: "PKCS#11 proxy interface: any CMVP-listed module satisfies the routing contract (plug-in without logic change)" },
      { id: "FKRD.4", text: "Receipt binds: RTOS monotonic timestamp, task priority, algorithm ID (FIPS 186-5 / SP 800-56C), key handle hash" },
    ],
    standards: ["FIPS 140-3 IG D.K", "NIST SP 800-53r5 SC-13", "NIST SP 800-57 Part 1 §8", "PKCS#11 v2.40", "CNSA 2.0 §3"],
    sample: {
      type: "FKRD-CR", version: "1.0",
      rtosTaskId: "AI_INFERENCE_TASK_003",
      taskPriority: 8,
      cmvpModuleCert: "#4282",
      cmvpModuleName: "OpenSSL FIPS Provider (FIPS 140-3)",
      operation: "HMAC-SHA-384",
      algorithmId: "FIPS 198-1 §4 · CNSA 2.0 §3",
      keyHandleHash: "9b4f2a…e7c1d3",
      tsovChainHead: "5e3a9f…b82c14",
      rtosClockTicks: 4294967295,
      timestamp: "2026-07-20T07:55:47Z",
      tag: "a7d2b4…f3e981",
    },
  },
  {
    id: "FLBR-CR",
    gp: "GP-#557",
    pcm: "PCM-CCCCXLIV",
    name: "FIPS Logical Boundary Receipt",
    color: AMBER,
    closes: ["BOUNDARY", "ATO"],
    summary: "A tamper-evident logical security perimeter declaration receipted at every AIGoverner^RTOS task invocation. Replaces the static 'process gap — not closeable in code' verdict with a formal, chain-bound boundary posture that enables a POA&M-based ATO pathway for non-SCIF RTOS deployments.",
    claims: [
      { id: "FLBR.1", text: "Per-invocation boundary assertion bound to the RTOS task receipt chain (not just at boot)" },
      { id: "FLBR.2", text: "Compensating controls enumeration: TEE attestation, hypervisor isolation, memory encryption, secure boot measurement, audit log integrity" },
      { id: "FLBR.3", text: "POA&M commitment: hash of the upgrade commitment document cryptographically bound to the receipt" },
      { id: "FLBR.4", text: "Escalation gate: if boundary posture drops below declared floor, RTOS scheduler halts the high-assurance task class" },
    ],
    standards: ["DoD 5205.07 Vol 1 §2.1", "DoDI 5200.01", "NIST SP 800-53r5 PE-3 / PE-17", "NIST SP 800-53r5 CA-6 (POA&M)", "IEC 62443-3-3 SR 1.1"],
    sample: {
      type: "FLBR-CR", version: "1.0",
      executionContext: "RTOS_BARE_METAL",
      boundaryPosture: "COMPENSATING_CONTROLS",
      logicalControls: {
        secureBootMeasured: true,
        memoryMpuPartitioned: true,
        teeAttestation: "NOT_AVAILABLE",
        hypervisorIsolation: "NOT_AVAILABLE",
        auditLogIntegrity: true,
      },
      compensatingControls: ["FCMP-CR active", "Secure Boot TPM measurement", "Memory MPU §3 partitioning"],
      poanmHash: "3c7f8a…d94e12",
      tprfChainHead: "8b2e4d…c53a71",
      tag: "f1a9c2…e7b043",
    },
  },
  {
    id: "FCMP-CR",
    gp: "GP-#558",
    pcm: "PCM-CCCCXLV",
    name: "FIPS Compensating Controls Manifest Receipt",
    color: CYAN,
    closes: ["MODULE", "KEYSTORE"],
    summary: "When a CMVP-validated module is unavailable (edge RTOS, CI/CD, development), generates a NIST SP 800-53B §3.2-compliant compensating controls manifest bound to specific AIGoverner^RTOS task receipts. Creates a traceable evidence path from high-level control to runtime execution satisfying FIPS 140-3 IG A.5.",
    claims: [
      { id: "FCMP.1", text: "Per-task compensating controls manifest: FIPS algorithm proof, key length attestation (≥256-bit), entropy source declaration (NIST SP 800-90B)" },
      { id: "FCMP.2", text: "Separation-of-duties enforcement log: HSM operator identity vs. AI task operator identity cryptographically separated" },
      { id: "FCMP.3", text: "Audit trail completeness: FCMP-CR chain integrity verified against RTOS monotonic clock; gap detection raises KEYSTORE alert" },
      { id: "FCMP.4", text: "SP 800-53B §3.2 justification fields: equivalent protection claim, compensating control basis, residual risk quantification" },
    ],
    standards: ["NIST SP 800-53B rev 5 §3.2", "FIPS 140-3 IG A.5", "SP 800-57 Part 1 §8", "IEC 62443-3-3 SR 3.3", "NIST SP 800-90B"],
    sample: {
      type: "FCMP-CR", version: "1.0",
      rtosTaskId: "AI_INFERENCE_TASK_003",
      cmvpAvailable: false,
      fipsAlgorithmProof: { algorithm: "HMAC-SHA-384", fipsRef: "FIPS 198-1 §4", approvedListRef: "NIST CAVP" },
      keyLengthAttestation: { bits: 384, meets800_57: true },
      entropySrc: { type: "RTOS_HWRNG", sp800_90b: "COMPLIANT" },
      separationOfDuties: { hsmOperatorHash: "4e2d1a…", aiTaskOperatorHash: "9c7b3f…" },
      residualRisk: "LOW — algorithm + key length + entropy meet FIPS 140-3 §4.9",
      sp80053bBasis: "SP 800-53B §3.2: equivalent protection via approved algorithm + entropy + audit",
      msovChainHead: "2f4a8c…e1b765",
      tag: "c9e3a7…f2d048",
    },
  },
  {
    id: "FVMS-CR",
    gp: "GP-#559",
    pcm: "PCM-CCCCXLVI",
    name: "FIPS Validation Migration Seal",
    color: EMERALD,
    closes: ["BOUNDARY", "ATO", "CDS"],
    summary: "Aggregate root over the FAM-FB family. Seals the migration pathway from pre-CMVP posture through CMVP module deployment and boundary hardening to full DoD 5205.07 operational posture. Each milestone is cryptographically committed — forming an immutable upgrade audit trail that bridges into QGOV-CR.",
    claims: [
      { id: "FVMS.1", text: "Chain-of-custody migration receipt: FCMP-CR → FKRD-CR → FLBR-CR → QGOV-CR (immutable upgrade audit trail)" },
      { id: "FVMS.2", text: "Committed target state: target CMVP module cert # and migration timeline cryptographically bound at first FVMS-CR issuance — cannot be revised without breaking the chain" },
      { id: "FVMS.3", text: "Milestone gate: each re-validation narrows the compensating controls scope; FVMS-CR chain proves monotonic FIPS posture improvement" },
      { id: "FVMS.4", text: "QGOV-CR bridge: FVMS-CR is the designated FAM-FB → FAM-QD link, embedding FIPS posture in the AIGoverner^RTOS sovereignty root" },
    ],
    standards: ["FIPS 140-3 IG G.6 (migration plan)", "NIST SP 800-53r5 SA-22", "DoD 8500.01 §3 (RMF integration)", "CNSSI 1253F (NS system categorization)"],
    sample: {
      type: "FVMS-CR", version: "1.0",
      migrationPhase: "PHASE_1_COMPENSATING_CONTROLS",
      currentPosture: "FCMP-CR active (compensating controls — pre-CMVP)",
      targetCmvpCert: "#4282 (OpenSSL FIPS Provider 3.0)",
      migrationTimelineHash: "7a1c5e…b83d02",
      milestoneReceipts: {
        "M1_FCMP": "c9e3a7…f2d048",
        "M2_FKRD": "pending — target Q4-2026",
        "M3_FLBR": "pending — target Q4-2026",
        "M4_QGOV": "pending — post-CMVP",
      },
      qgovChainHead: "pending",
      fvmsChainHead: "FVMS-GENESIS",
      tag: "b8f4d2…a7c319",
    },
  },
];

// ── Sub-components ────────────────────────────────────────────────────────────
function SevBadge({ sev }: { sev: string }) {
  const cls = sev === "CRITICAL" ? "bg-red-500/15 text-red-400 border-red-500/30"
    : sev === "HIGH" ? "bg-orange-500/15 text-orange-400 border-orange-500/30"
    : "bg-amber-500/15 text-amber-400 border-amber-500/30";
  return <span className={`text-[13px] font-mono font-bold uppercase tracking-widest px-1.5 py-0.5 rounded border ${cls}`}>{sev}</span>;
}

function ReceiptBlock({ sample }: { sample: object }) {
  return (
    <pre className="overflow-x-auto text-[13px] font-mono leading-relaxed bg-zinc-950/80 border border-zinc-800 rounded-lg p-4 text-emerald-300">
      {JSON.stringify(sample, null, 2)}
    </pre>
  );
}

function ReceiptCard({ r }: { r: typeof RECEIPTS[0] }) {
  const [showSample, setShowSample] = useState(false);
  const closedGaps = GAPS.filter(g => r.closes.includes(g.id));
  return (
    <div className="border border-zinc-800 rounded-xl overflow-hidden">
      <div className="flex items-center gap-3 px-5 py-4 border-b border-zinc-800" style={{ background: `${r.color}08` }}>
        <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: `${r.color}20`, border: `1px solid ${r.color}40` }}>
          <Key className="w-4 h-4" style={{ color: r.color }} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[13px] font-mono font-bold" style={{ color: r.color }}>{r.id}</span>
            <span className="text-[13px] font-mono text-muted-foreground">{r.gp} · {r.pcm}</span>
          </div>
          <p className="text-sm font-semibold text-foreground mt-0.5">{r.name}</p>
        </div>
      </div>

      <div className="px-5 py-4 space-y-4">
        <p className="text-sm text-muted-foreground leading-relaxed">{r.summary}</p>

        <div>
          <p className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-2">Closes gaps</p>
          <div className="flex flex-wrap gap-2">
            {closedGaps.map(g => (
              <span key={g.id} className="flex items-center gap-1 text-[13px] font-mono px-2 py-1 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <CheckCircle2 className="w-3 h-3" /> {g.label}
              </span>
            ))}
          </div>
        </div>

        <div>
          <p className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-2">Patent claims</p>
          <div className="space-y-1.5">
            {r.claims.map(c => (
              <div key={c.id} className="flex gap-2.5 text-xs">
                <span className="font-mono font-bold shrink-0 mt-0.5" style={{ color: r.color }}>{c.id}</span>
                <span className="text-muted-foreground">{c.text}</span>
              </div>
            ))}
          </div>
        </div>

        <div>
          <p className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-2">Standards basis</p>
          <div className="flex flex-wrap gap-1.5">
            {r.standards.map(s => (
              <span key={s} className="text-[13px] font-mono px-2 py-0.5 rounded bg-zinc-800 text-zinc-400 border border-zinc-700">{s}</span>
            ))}
          </div>
        </div>

        <button
          onClick={() => setShowSample(p => !p)}
          className="flex items-center gap-1.5 text-[13px] font-mono uppercase tracking-widest hover:opacity-80 transition-opacity"
          style={{ color: r.color }}
        >
          <Play className="w-3 h-3" />
          {showSample ? "Hide" : "Show"} sample receipt
        </button>
        {showSample && <ReceiptBlock sample={r.sample} />}
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function AiGovernerRtosFips() {
  const criticalClosed = RECEIPTS.flatMap(r => r.closes).filter(id => GAPS.find(g => g.id === id && g.sev === "CRITICAL")).length > 0;

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* Hero */}
      <section className="py-20 border-b border-border relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(ellipse 80% 50% at 50% -10%, ${VIOLET}18, transparent)` }} />
        <div className="container mx-auto px-6 max-w-7xl relative">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <div className="flex items-center gap-2 mb-4">
              <span className="text-[13px] font-mono uppercase tracking-[0.3em] text-muted-foreground">FAM-FB · GP-#556–#559 · PCM-CCCCXLIII–CCCCXLVI</span>
            </div>
            <h1 className="text-4xl md:text-5xl font-extrabold mb-4 leading-tight">
              AIGoverner^RTOS
              <br />
              <span style={{ color: VIOLET }}>× FIPS 140-3 Closure</span>
            </h1>
            <p className="text-muted-foreground text-lg max-w-2xl mb-6 leading-relaxed">
              Four inventions that close or formally compensate for every open FIPS gap in the
              AIGoverner^RTOS key system — turning static hardware requirements into
              receipted, chain-bound evidence.
            </p>
            <div className="flex items-center gap-3 flex-wrap mb-8">
              {[
                { label: "FKRD-CR", desc: "Key Routing", color: VIOLET },
                { label: "FLBR-CR", desc: "Logical Boundary", color: AMBER },
                { label: "FCMP-CR", desc: "Compensating Controls", color: CYAN },
                { label: "FVMS-CR", desc: "Migration Seal", color: EMERALD },
              ].map(r => (
                <span key={r.label} className="text-[13px] font-mono px-3 py-1.5 rounded-full border font-bold"
                  style={{ color: r.color, borderColor: `${r.color}40`, background: `${r.color}10` }}>
                  {r.label} — {r.desc}
                </span>
              ))}
            </div>
            <div className="flex gap-3 flex-wrap">
              <Link href="/fips-readiness" className="inline-flex items-center gap-2 px-5 py-2.5 rounded border text-sm font-mono uppercase tracking-widest hover:bg-muted transition-colors" style={{ borderColor: `${VIOLET}40`, color: VIOLET }}>
                ← FIPS Gap Analysis
              </Link>
              <Link href="/aigoverner-rtos" className="inline-flex items-center gap-2 px-5 py-2.5 rounded border text-sm font-mono uppercase tracking-widest text-muted-foreground hover:border-primary hover:text-primary transition-colors">
                AIGoverner^RTOS Hub
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Gap Closure Matrix */}
      <section className="py-16 border-b border-border">
        <div className="container mx-auto px-6 max-w-7xl">
          <h2 className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-6">Gap closure matrix</h2>
          <div className="border border-zinc-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-zinc-800 text-[13px] font-mono uppercase tracking-widest text-muted-foreground">
                    <th className="text-left px-4 py-3 min-w-[220px]">Gap</th>
                    <th className="px-3 py-3 text-center">Severity</th>
                    <th className="px-3 py-3 text-center min-w-[100px]">FKRD-CR</th>
                    <th className="px-3 py-3 text-center min-w-[100px]">FLBR-CR</th>
                    <th className="px-3 py-3 text-center min-w-[100px]">FCMP-CR</th>
                    <th className="px-3 py-3 text-center min-w-[100px]">FVMS-CR</th>
                    <th className="text-left px-4 py-3">Closure method</th>
                  </tr>
                </thead>
                <tbody>
                  {GAPS.map(g => (
                    <tr key={g.id} className="border-b border-zinc-800/50 hover:bg-zinc-900/30 transition-colors">
                      <td className="px-4 py-3 font-mono text-foreground/90">{g.label}</td>
                      <td className="px-3 py-3 text-center"><SevBadge sev={g.sev} /></td>
                      {(["FKRD-CR","FLBR-CR","FCMP-CR","FVMS-CR"] as const).map(r => (
                        <td key={r} className="px-3 py-3 text-center">
                          {g.closedBy.includes(r)
                            ? <CheckCircle2 className="w-4 h-4 text-emerald-400 mx-auto" />
                            : <span className="text-zinc-700 font-mono text-sm">—</span>}
                        </td>
                      ))}
                      <td className="px-4 py-3 text-muted-foreground">{g.method}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-4 text-[13px] font-mono text-muted-foreground">
            <span className="flex items-center gap-1.5"><CheckCircle2 className="w-3 h-3 text-emerald-400" /> Receipt closes or formally compensates for gap</span>
            <span>Critical gaps addressed: 2/2 · High gaps addressed: 2/2 · All 5 gaps covered</span>
          </div>
        </div>
      </section>

      {/* Key system architecture */}
      <section className="py-16 border-b border-border bg-zinc-950/40">
        <div className="container mx-auto px-6 max-w-7xl">
          <h2 className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-6">How FAM-FB extends the AIGoverner^RTOS key system</h2>
          <div className="grid md:grid-cols-3 gap-4">
            {[
              {
                label: "Before FAM-FB",
                color: RED,
                items: [
                  "WebCrypto API (non-CMVP) ✗",
                  "No physical boundary ✗",
                  "In-memory key storage ✗",
                  "Static gap verdict ✗",
                  "No upgrade audit trail ✗",
                ],
              },
              {
                label: "FAM-FB layer (software receipts)",
                color: VIOLET,
                items: [
                  "FKRD-CR: HSM routing receipt ✓",
                  "FLBR-CR: Boundary declaration ✓",
                  "FCMP-CR: Compensating controls ✓",
                  "FVMS-CR: Migration audit trail ✓",
                  "All bound to TSOV/MSOV/TPRF chain ✓",
                ],
              },
              {
                label: "Full operational posture",
                color: EMERALD,
                items: [
                  "+ YubiHSM 2 FIPS (#3978) or Luna 7",
                  "+ PKCS#11 → FKRD-CR routing gate",
                  "+ SCIF workstation (any)",
                  "+ FLBR-CR boundary receipted at task",
                  "+ FVMS-CR bridges to QGOV-CR",
                ],
              },
            ].map(col => (
              <div key={col.label} className="border border-zinc-800 rounded-xl p-5" style={{ borderLeftColor: col.color, borderLeftWidth: 3 }}>
                <div className="text-[13px] font-mono uppercase tracking-widest mb-3" style={{ color: col.color }}>{col.label}</div>
                {col.items.map(item => (
                  <div key={item} className={`text-xs font-mono mb-1.5 ${item.endsWith("✓") ? "text-emerald-400" : item.endsWith("✗") ? "text-red-400/80" : item.startsWith("+") ? "text-primary" : "text-muted-foreground"}`}>
                    {item}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4 inventions */}
      <section className="py-16 border-b border-border">
        <div className="container mx-auto px-6 max-w-7xl">
          <h2 className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-8">FAM-FB inventions — 4 receipts</h2>
          <div className="grid lg:grid-cols-2 gap-5">
            {RECEIPTS.map(r => <ReceiptCard key={r.id} r={r} />)}
          </div>
        </div>
      </section>

      {/* Chain binding diagram */}
      <section className="py-16 border-b border-border bg-zinc-950/40">
        <div className="container mx-auto px-6 max-w-7xl">
          <h2 className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-6">FAM-FB chain binding — FVMS-CR aggregate root</h2>
          <div className="border border-zinc-800 rounded-xl p-6 font-mono text-xs">
            <div className="flex flex-col items-center gap-0">
              {[
                { label: "QGOV-CR", desc: "AIGoverner^RTOS Sovereignty Root (FAM-QD)", color: VIOLET },
                { label: "↑  FVMS.4: FAM-FB → FAM-QD bridge", color: "text-muted-foreground", arrow: true },
                { label: "FVMS-CR", desc: "FIPS Validation Migration Seal (aggregate root)", color: EMERALD },
                { label: "↑  FVMS.1: chain-of-custody", color: "text-muted-foreground", arrow: true },
                { label: "FKRD-CR + FLBR-CR + FCMP-CR", desc: "3 closure receipts (parallel, per-task)", color: VIOLET },
                { label: "↑  TSOV-CR / MSOV-CR / TPRF-CR", color: "text-muted-foreground", arrow: true },
                { label: "AIGoverner^RTOS Task Scheduler", desc: "FAM-QD foundation chain", color: "#6b7280" },
              ].map((row, i) => (
                <div key={i} className={`${row.arrow ? "text-muted-foreground text-[13px] py-1" : "w-full max-w-lg border border-zinc-700 rounded-lg px-4 py-2.5 text-center bg-zinc-900/60"}`}>
                  {row.arrow ? row.label : (
                    <>
                      <div className="font-bold" style={{ color: row.color }}>{row.label}</div>
                      {row.desc && <div className="text-[13px] text-muted-foreground mt-0.5">{row.desc}</div>}
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Standards compliance summary */}
      <section className="py-16 border-b border-border">
        <div className="container mx-auto px-6 max-w-7xl">
          <h2 className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-6">Standards basis</h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { std: "FIPS 140-3 IG D.K", coverage: "CMVP module delegation (FKRD-CR)", receipt: "FKRD-CR" },
              { std: "FIPS 140-3 IG A.5", coverage: "Compensating controls acceptance", receipt: "FCMP-CR" },
              { std: "FIPS 140-3 IG G.6", coverage: "CMVP migration plan documentation", receipt: "FVMS-CR" },
              { std: "NIST SP 800-53r5 SC-13", coverage: "Cryptographic protection enforcement", receipt: "FKRD-CR" },
              { std: "NIST SP 800-53r5 PE-3/PE-17", coverage: "Physical access control & SCIF boundary", receipt: "FLBR-CR" },
              { std: "NIST SP 800-53r5 CA-6", coverage: "Plan of Action & Milestones (POA&M)", receipt: "FLBR-CR" },
              { std: "NIST SP 800-53B §3.2", coverage: "Compensating controls justification", receipt: "FCMP-CR" },
              { std: "NIST SP 800-57 Part 1 §8", coverage: "Key management per security strength", receipt: "FKRD-CR + FCMP-CR" },
              { std: "NIST SP 800-90B", coverage: "Entropy source declaration", receipt: "FCMP-CR" },
              { std: "DoD 5205.07 Vol 1 §2.1", coverage: "SAP physical boundary requirement", receipt: "FLBR-CR" },
              { std: "CNSSI 1253F", coverage: "NS system categorization & ATO", receipt: "FVMS-CR" },
              { std: "IEC 62443-3-3 SR 1.1 / 3.3", coverage: "OT system boundary & key management", receipt: "FLBR-CR + FCMP-CR" },
            ].map(row => (
              <div key={row.std} className="border border-zinc-800 rounded-lg p-4">
                <div className="text-[13px] font-mono font-bold text-foreground/90 mb-1">{row.std}</div>
                <div className="text-[13px] font-mono text-muted-foreground mb-2">{row.coverage}</div>
                <div className="text-[13px] font-mono px-1.5 py-0.5 rounded bg-violet-500/10 text-violet-400 border border-violet-500/20 inline-block">{row.receipt}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Nav */}
      <section className="py-12">
        <div className="container mx-auto px-6 max-w-7xl">
          <div className="flex flex-wrap gap-4">
            <Link href="/aigoverner-rtos" className="inline-flex items-center gap-2 px-6 py-3 rounded font-bold text-sm uppercase tracking-wide transition-all" style={{ background: VIOLET, color: "#fff" }}>
              AIGoverner^RTOS Hub <ArrowRight className="w-4 h-4" />
            </Link>
            <Link href="/fips-readiness" className="inline-flex items-center gap-2 px-6 py-3 rounded border font-bold text-sm uppercase tracking-wide transition-all hover:bg-muted" style={{ borderColor: `${VIOLET}40`, color: VIOLET }}>
              ← FIPS 140-3 Gap Analysis
            </Link>
            <Link href="/nucleus-aigoverner-rtos" className="inline-flex items-center gap-2 px-6 py-3 text-muted-foreground hover:text-foreground font-bold text-sm uppercase tracking-wide underline decoration-border underline-offset-4">
              Nucleus Bridge
            </Link>
            <Link href="/aigoverner-rtos-maritime" className="inline-flex items-center gap-2 px-6 py-3 text-muted-foreground hover:text-foreground font-bold text-sm uppercase tracking-wide underline decoration-border underline-offset-4">
              Maritime Extension
            </Link>
          </div>
        </div>
      </section>

    </div>
  );
}
