/**
 * LiveVerifyModal — verified-legal-ai
 *
 * Displays a live verification run in a modal on the landing page.
 * Two tiers:
 *   Tier 1 (always / no auth): verifier file hashes + gate contract — proves
 *     the chain is anchored and the thresholds are publicly auditable.
 *   Tier 2 (signed-in users): run a curated scenario, show the full receipt
 *     with verdict, confidence, agents, citations, audit bundle root.
 */

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, ShieldCheck, CheckCircle2, AlertTriangle, RefreshCw,
  Lock, Scale, FileText, ChevronDown, ChevronUp, Zap,
} from "lucide-react";
import {
  fetchVerifierHashes, fetchGateContract, fetchScenarios,
  runVerification,
  type VerificationResult, type VerifierHashes, type GateMathSummary, type SeedScenario,
} from "@/lib/api";

// ── Palette ───────────────────────────────────────────────────────────────────
const CYN = "#00E5FF";

// ── Verifier anchor panel ─────────────────────────────────────────────────────
function VerifierPanel({ hashes }: { hashes: VerifierHashes }) {
  const signed = !!hashes.signature;
  return (
    <div className="rounded-xl border border-[var(--color-legal-green)]/20 bg-accent/10 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 text-[color:var(--color-legal-green)]" />
          <span className="text-xs font-mono font-bold uppercase tracking-widest text-[color:var(--color-legal-green)]">
            Verifier Chain Anchors
          </span>
        </div>
        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded uppercase tracking-widest ${
          signed ? "text-emerald-400 border-emerald-600/40 bg-emerald-500/8"
                 : "text-slate-500 border-slate-700 bg-slate-800/40"
        }`}>
          {signed ? `ed25519 signed · ${hashes.signature!.keyId.slice(0,12)}…` : "no signature"}
        </span>
      </div>
      <div className="space-y-2">
        {hashes.verifiers.map(v => (
          <div key={v.file} className="rounded-lg border border-border/40 bg-background/40 px-3 py-2">
            <div className="flex items-start justify-between gap-2">
              <span className="text-[10px] font-mono text-slate-400 font-semibold shrink-0">{v.file}</span>
              <span className="text-[9px] font-mono text-slate-600">{(v.bytes / 1024).toFixed(1)} KB</span>
            </div>
            <div className="font-mono text-[9px] text-[color:var(--color-legal-green)]/70 mt-1 break-all leading-relaxed">{v.sha256}</div>
          </div>
        ))}
      </div>
      <p className="text-[10px] text-slate-600 font-mono leading-relaxed">
        These SHA-256 hashes are the tamper-evident anchors for offline audit verification.
        {signed && ` The hash list is signed with Ed25519 key ${hashes.signature!.keyId.slice(0,12)}… so any modification to the verifier files is detectable without internet access.`}
      </p>
    </div>
  );
}

// ── Gate contract panel ───────────────────────────────────────────────────────
function ContractPanel({ contract }: { contract: GateMathSummary }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-border/40 bg-card/40 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-white/3 transition-colors"
      >
        <div className="flex items-center gap-2">
          <Scale className="w-3.5 h-3.5 text-primary" />
          <span className="text-xs font-mono font-bold uppercase tracking-widest text-primary/80">Gate Contract · Live</span>
          <span className="text-[9px] font-mono text-slate-600 border border-slate-700 px-1.5 py-0.5 rounded">{contract.engineVersion}</span>
        </div>
        {open ? <ChevronUp className="w-3.5 h-3.5 text-slate-500" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-500" />}
      </button>
      {open && (
        <div className="border-t border-border/40 px-4 pb-4 pt-3 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "Abstain below",    value: `${(contract.thresholds.abstainBelow * 100).toFixed(0)}%`  },
              { label: "Caveat below",     value: `${(contract.thresholds.caveatBelow * 100).toFixed(0)}%`   },
              { label: "Replay tolerance", value: `±${(contract.replayTolerance * 100).toFixed(0)}%`         },
              { label: "Agents required",  value: contract.requiredAgents.length.toString()                   },
            ].map(s => (
              <div key={s.label} className="rounded-lg border border-border/40 bg-background/40 px-3 py-2.5">
                <div className="text-[9px] font-mono text-slate-600 uppercase tracking-widest">{s.label}</div>
                <div className="text-lg font-mono font-bold text-primary mt-0.5">{s.value}</div>
              </div>
            ))}
          </div>
          <div className="space-y-1.5">
            {contract.stages.slice(0, 4).map(s => (
              <div key={s.id} className="text-[10px] font-mono text-slate-500 leading-relaxed">
                <span className="text-primary font-bold">{s.id}</span>
                <span className="text-slate-600 mx-1">·</span>
                {s.intent}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Run result display ────────────────────────────────────────────────────────
function RunResult({ result }: { result: VerificationResult }) {
  const verdictColor = result.verdict === "verified"
    ? "text-emerald-400 border-emerald-600/40 bg-emerald-500/8"
    : result.verdict === "caveated"
    ? "text-amber-400 border-amber-600/40 bg-amber-500/8"
    : "text-slate-400 border-slate-600/40 bg-slate-500/8";
  const pct = Math.round(result.confidence * 100);

  return (
    <div className="space-y-4">
      {/* Verdict + confidence */}
      <div className="rounded-xl border border-border/60 bg-card/60 p-4 space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <span className={`text-xs font-mono font-bold border px-2.5 py-1 rounded uppercase tracking-widest ${verdictColor}`}>
            {result.verdict === "verified" ? "✓ VERIFIED" : result.verdict === "caveated" ? "⚠ CAVEATED" : "— ABSTAINED"}
          </span>
          <div className="flex items-center gap-2">
            <div className="h-1.5 w-24 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full rounded-full transition-all"
                style={{ width: `${pct}%`, background: pct >= 85 ? CYN : pct >= 65 ? "#f59e0b" : "#6b7280" }} />
            </div>
            <span className="text-xs font-mono text-slate-300 font-bold">{pct}%</span>
            <span className="text-[9px] font-mono text-slate-600">confidence</span>
          </div>
        </div>
        <p className="text-sm text-slate-300 leading-relaxed">{result.verifiedAnswer}</p>
      </div>

      {/* Agents */}
      <div className="grid grid-cols-2 gap-2">
        {result.agents.map(a => (
          <div key={a.id} className={`rounded-lg border px-3 py-2 ${
            a.status === "pass" ? "border-emerald-700/30 bg-emerald-900/8"
            : a.status === "flag" ? "border-amber-700/30 bg-amber-900/8"
            : "border-red-700/30 bg-red-900/8"
          }`}>
            <div className="flex items-center gap-1.5">
              {a.status === "pass"
                ? <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                : <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />}
              <span className="text-[10px] font-mono font-bold text-slate-300 truncate">{a.name}</span>
            </div>
            <p className="text-[9px] font-mono text-slate-600 mt-1 leading-relaxed line-clamp-2">{a.summary}</p>
          </div>
        ))}
      </div>

      {/* Citations */}
      {result.citations.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[9px] font-mono uppercase tracking-widest text-slate-600">Citations · {result.citations.length} checked</div>
          {result.citations.slice(0, 3).map((c, i) => (
            <div key={i} className="flex items-start gap-2 text-[10px] font-mono">
              <span className={`shrink-0 mt-0.5 font-bold ${c.treatment === "cited" ? "text-primary/70" : "text-amber-400/70"}`}>
                {c.treatment === "cited" ? "✓" : "⚠"}
              </span>
              <span className="text-slate-400 truncate">{c.authority}</span>
              <span className={`shrink-0 text-[9px] ${c.grounded ? "text-emerald-400" : "text-slate-600"}`}>
                {c.grounded ? "grounded" : ""}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Audit receipt */}
      {result.audit && (
        <div className="rounded-xl border border-[var(--color-legal-green)]/15 bg-accent/10 p-3 space-y-2">
          <div className="flex items-center gap-1.5 mb-1">
            <ShieldCheck className="w-3 h-3 text-[color:var(--color-legal-green)]" />
            <span className="text-[9px] font-mono uppercase tracking-widest text-[color:var(--color-legal-green)] font-bold">Sealed Audit Receipt</span>
          </div>
          {[
            ["Run ID",      result.audit.runId],
            ["Input hash",  result.audit.inputHash.slice(0,24) + "…"],
            ["Bundle root", result.audit.bundle?.root ? result.audit.bundle.root.slice(0,24) + "…" : "—"],
            ["Engine",      result.audit.engineVersion],
            ["Latency",     `${result.audit.latencyMs} ms`],
          ].map(([k, v]) => (
            <div key={k} className="flex items-center gap-3 text-[10px] font-mono">
              <span className="text-slate-600 w-20 shrink-0">{k}</span>
              <span className="text-[color:var(--color-legal-green)]/80 truncate">{v}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Main modal ────────────────────────────────────────────────────────────────
interface Props { onClose: () => void; }

export function LiveVerifyModal({ onClose }: Props) {
  const [hashes,   setHashes]   = useState<VerifierHashes | null>(null);
  const [contract, setContract] = useState<GateMathSummary | null>(null);
  const [scenarios, setScenarios] = useState<SeedScenario[]>([]);
  const [selected,  setSelected]  = useState<SeedScenario | null>(null);
  const [running,   setRunning]   = useState(false);
  const [result,    setResult]    = useState<VerificationResult | null>(null);
  const [error,     setError]     = useState<string | null>(null);
  const [tab,       setTab]       = useState<"run" | "chain">("run");

  // Load public data immediately
  useEffect(() => {
    fetchVerifierHashes().then(setHashes).catch(() => {});
    fetchGateContract().then(setContract).catch(() => {});
    fetchScenarios().then(ss => {
      setScenarios(ss);
      if (ss.length > 0) setSelected(ss[0]);
    }).catch(() => {});
  }, []);

  async function handleRun() {
    if (!selected) return;
    setRunning(true);
    setResult(null);
    setError(null);
    try {
      const r = await runVerification(selected.label, selected.jurisdiction, true);
      setResult(r);
      setTab("run");
    } catch (e: any) {
      setError(e?.message ?? "Verification failed");
    } finally {
      setRunning(false);
    }
  }

  const tabs = [
    { id: "run" as const, label: "Live Run" },
    { id: "chain" as const, label: "Chain Proof" },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/80 backdrop-blur-md"
        onClick={onClose}
      />
      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.98 }}
        transition={{ type: "spring", damping: 28, stiffness: 340 }}
        className="relative z-10 w-full max-w-2xl rounded-t-2xl sm:rounded-2xl border border-[var(--color-legal-green)]/20 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[88vh]"
        style={{ background: "hsl(var(--background))" }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/8 shrink-0"
          style={{ background: "hsl(var(--legal-green) / 0.04)" }}>
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg border flex items-center justify-center"
              style={{ background: "hsl(var(--legal-green) / 0.08)", borderColor: "hsl(var(--legal-green) / 0.25)" }}>
              <Zap className="w-4 h-4 text-[color:var(--color-legal-green)]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-[color:var(--color-legal-green)]">Live Verification</span>
                <motion.span className="inline-block w-1.5 h-1.5 rounded-full bg-[var(--color-legal-green)]"
                  animate={{ opacity: [1, 0.3, 1] }}
                  transition={{ duration: 0.9, repeat: Infinity }} />
              </div>
              <div className="text-[10px] font-mono text-white/40">
                Chain of Custody for the Law · GP-#1296–#1297 CIEDFD · FAM-SLI
              </div>
            </div>
          </div>
          <button onClick={onClose} className="text-white/30 hover:text-white/70 transition-colors p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-white/8 shrink-0">
          {tabs.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`px-5 py-2.5 text-xs font-mono uppercase tracking-widest transition-colors ${
                tab === t.id ? "text-[color:var(--color-legal-green)] border-b-2 border-[var(--color-legal-green)]" : "text-slate-500 hover:text-slate-300"
              }`}>
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="overflow-y-auto flex-1">
          <AnimatePresence mode="wait">
            {tab === "run" && (
              <motion.div key="run" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-5 space-y-4">

                {/* Scenario picker */}
                {!result && (
                  <div className="space-y-3">
                    <div className="text-xs font-mono uppercase tracking-widest text-white/40">Select a curated scenario</div>
                    {scenarios.length > 0 ? (
                      <div className="grid gap-2">
                        {scenarios.map(s => (
                          <button key={s.key} type="button"
                            onClick={() => { setSelected(s); setResult(null); setError(null); }}
                            className={`text-left rounded-lg border px-4 py-3 transition-all ${
                              selected?.key === s.key
                                ? "border-[var(--color-legal-green)]/40 bg-[var(--color-legal-green)]/8 text-white"
                                : "border-white/8 bg-white/3 text-white/60 hover:border-white/15 hover:text-white/80"
                            }`}>
                            <div className="text-xs font-medium">{s.label}</div>
                            <div className="text-[10px] font-mono text-white/30 mt-0.5">{s.jurisdiction}</div>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="flex gap-2 flex-wrap">
                        {[
                          { key:"ex1", label:"Can an employer monitor remote worker keystrokes without notice?", jurisdiction:"Federal · NLRA · ECPA" },
                          { key:"ex2", label:"Is it legal to record a phone call without the other party's consent?", jurisdiction:"Federal · Federal Wiretap Act" },
                        ].map(s => (
                          <button key={s.key} type="button"
                            onClick={() => { setSelected(s as SeedScenario); setResult(null); setError(null); }}
                            className={`text-left rounded-lg border px-4 py-3 transition-all w-full ${
                              selected?.key === s.key
                                ? "border-[var(--color-legal-green)]/40 bg-[var(--color-legal-green)]/8 text-white"
                                : "border-white/8 bg-white/3 text-white/60 hover:border-white/15 hover:text-white/80"
                            }`}>
                            <div className="text-xs font-medium">{s.label}</div>
                            <div className="text-[10px] font-mono text-white/30 mt-0.5">{s.jurisdiction}</div>
                          </button>
                        ))}
                      </div>
                    )}

                    <button type="button" onClick={handleRun}
                      disabled={running || !selected}
                      className="w-full py-3 rounded-xl font-mono font-bold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                      style={{
                        background: "hsl(var(--legal-green) / 0.1)",
                        border: "1px solid hsl(var(--legal-green) / 0.30)",
                        color: "#67e8f9"
                      }}>
                      {running
                        ? <><RefreshCw className="w-4 h-4 animate-spin" /> Running four-agent verification…</>
                        : <><Zap className="w-4 h-4" /> Run Live Verification →</>}
                    </button>

                    {error && (
                      <div className="rounded-lg border border-amber-500/30 bg-amber-500/8 px-4 py-3">
                        <div className="flex items-center gap-2 text-amber-400 text-xs font-mono">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          {error.includes("sign in") || error.includes("401")
                            ? <span>Sign in to run a live verification — <a href={`${import.meta.env.BASE_URL}demo`} className="underline hover:text-amber-300">try the demo →</a></span>
                            : error}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Result */}
                {result && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        <span className="text-sm font-bold text-emerald-400">Verification Complete</span>
                      </div>
                      <button onClick={() => { setResult(null); setError(null); }}
                        className="text-xs font-mono text-white/30 hover:text-white/60 transition-colors underline">
                        run another
                      </button>
                    </div>
                    <RunResult result={result} />
                  </div>
                )}
              </motion.div>
            )}

            {tab === "chain" && (
              <motion.div key="chain" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-5 space-y-4">
                <p className="text-xs text-slate-400 leading-relaxed">
                  The offline verifier files are the chain anchors — anyone can download them and verify any run
                  without internet access. These SHA-256 hashes are published live from the running server
                  and signed with Ed25519 so the values cannot be altered without detection.
                </p>
                {hashes
                  ? <VerifierPanel hashes={hashes} />
                  : <div className="text-xs font-mono text-slate-600 animate-pulse">Loading verifier hashes…</div>}

                {contract
                  ? <ContractPanel contract={contract} />
                  : <div className="text-xs font-mono text-slate-600 animate-pulse">Loading gate contract…</div>}

                <div className="rounded-lg border border-border/30 bg-card/20 px-4 py-3">
                  <p className="text-[10px] font-mono text-slate-600 leading-relaxed">
                    The same chain-of-custody architecture that governs legal research runs now underlies
                    GP-#1288–#1317 — 30 medical device security inventions across pacemaker (FAM-CIED),
                    closed-loop insulin (FAM-CGM), and neural implant (FAM-BCI) chains.
                    BCIAI-CR (GP-#1312) is the AI Medical Decision Receipt where Verified Legal AI
                    attestation meets implantable device inference — every stimulation command derived
                    from AI must carry both a BCISC-CR and a BCIAI-CR.
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer */}
        <div className="border-t border-white/6 px-5 py-3 flex items-center justify-between gap-3 shrink-0"
          style={{ background: "rgba(0,0,0,0.3)" }}>
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-3 h-3 text-[color:var(--color-legal-green)]/60" />
            <span className="text-[9px] font-mono text-slate-600">
              {hashes?.signature ? "Ed25519 signed · tamper-evident" : "tamper-evident audit record"}
              {contract ? ` · engine ${contract.engineVersion}` : ""}
            </span>
          </div>
          <a href={`${import.meta.env.BASE_URL}demo`}
            className="text-[10px] font-mono text-[color:var(--color-legal-green)]/60 hover:text-[color:var(--color-legal-green)] transition-colors underline">
            Full demo workspace →
          </a>
        </div>
      </motion.div>
    </div>
  );
}
