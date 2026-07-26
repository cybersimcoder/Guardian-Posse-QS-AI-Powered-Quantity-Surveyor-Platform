// SpiderClawWorkModal.tsx
// Animated step-by-step receipt chain trace modal for SpiderClaw invention cards.
// Wire to any card: setModalCode(inv.code) → opens animated "show work" overlay.

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Lock, CheckCircle2, ChevronRight } from 'lucide-react';

interface WorkStep {
  op: string;
  detail: string;
  output: string;
}

export interface WorkModalConfig {
  code: string;
  gp: string;
  pcm: string;
  title: string;
  color: string;
  summary: string;
  claims: string[];
  standards: string;
}

// ── Per-receipt animated step sequences ──────────────────────────────────────

const STEPS: Record<string, WorkStep[]> = {
  'SCSL-CR': [
    { op: 'CRAWL environment', detail: 'SpiderClaw traverses RTOS nodes, OT endpoints, AI inference hosts, and network segments', output: '6 nodes · 3 OT segments · topo_hash: 4b2c…' },
    { op: 'HASH topology', detail: 'Node-adjacency map committed as content-addressed structure', output: 'topo_root = sha256(node_map) = 3a9f8d…' },
    { op: 'SEAL SCSL-CR', detail: 'SCSL-CR[1] = H(prev_root ‖ topology_hash ‖ node_set)', output: 'SCSL-CR: e7d4a2…c31b · discovery sealed' },
    { op: 'GATE anchors', detail: 'Anchor gate armed — no SCAW-CR may issue for a node absent from SCSL-CR', output: 'Shadow-node prevention active · anchor gate ready' },
  ],
  'SCAW-CR': [
    { op: 'READ RTOS profile', detail: 'Scheduler type, task count, memory map, policy version captured per node', output: 'VxWorks 7.0 · 48 tasks · 256 MB · policy_ver=3.1' },
    { op: 'BIND lace root', detail: 'SCSL-CR topology root embedded in anchor input — prevents topology swap', output: 'chain_head = SCSL-CR[1].root = 4b2c…' },
    { op: 'SEAL SCAW-CR', detail: 'SCAW-CR[node] = H(lace_root ‖ rtos_profile ‖ policy_ver)', output: 'SCAW-CR[vxworks-01]: 9f3c7a… · anchor issued' },
    { op: 'ADMIT to web', detail: 'Node receives membership token — broken anchor is immediately detectable', output: 'Web membership proof issued · web_size = 6 nodes' },
  ],
  'SCWV-CR': [
    { op: 'ISSUE nonce', detail: 'Per-cycle freshness nonce generated from CSPRNG(32) — defeats replay', output: 'freshness_nonce: d7a93f… · cycle: 7' },
    { op: 'CHALLENGE node', detail: 'Node must sign the nonce under its SCAW-CR key within 5s', output: '→ node.verify(nonce) · timeout_budget: 5s' },
    { op: 'RECEIVE response', detail: 'Signature verified against anchor key; latency and cycle recorded', output: 'sig_ok: true · latency: 12ms · 3/7 RTOS nodes pass' },
    { op: 'SEAL SCWV-CR', detail: 'SCWV-CR[pass|fail] = H(prev_SCWV ‖ nonce ‖ response_sig)', output: 'SCWV-CR: b8e1d4…2a7f · web_health: 100%' },
  ],
  'SCGN-CR': [
    { op: 'COLLECT anchors', detail: 'All live SCAW-CR receipts gathered — one per node in the web', output: '6 SCAW-CR receipts · all nodes present' },
    { op: 'MERKLE fold', detail: 'Receipts hashed into balanced binary Merkle tree', output: 'merkle_root = MerkleRoot([SCAW[n1]…SCAW[n6]]) = 7c4e…' },
    { op: 'BIND lace root', detail: 'SCSL-CR topology root embedded in genesis — prevents topology substitution', output: 'genesis_input = SCSL-CR.root ‖ merkle_root' },
    { op: 'SEAL SCGN-CR', detail: 'SCGN-CR = H(genesis_input) → AIGoverner^RTOS bridge ready', output: 'SCGN-CR: f2b9e1…d043 · deployment attestation sealed' },
  ],
  'SCBT-CR': [
    { op: 'COLLECT batch', detail: 'CRTA receipts accumulated from 6 field nodes over a 30s window', output: '6 CRTA receipts · window: 30s · naive_calls would be: 6' },
    { op: 'COMPUTE Merkle root', detail: 'All receipts folded into single authenticated root', output: 'SCBT-CR.root = MerkleRoot(CRTA[1..6]) = a3d7…' },
    { op: 'PUSH 1 call', detail: 'Single SCBT-CR sent to Nucleus with window timestamps bound', output: 'Nucleus calls: 1 (was 6) · 6:1 compression ratio' },
    { op: 'GENERATE paths', detail: 'Each leaf CRTA receives a Merkle path proving batch membership — offline-verifiable', output: '6 inclusion proofs · O(log N) each · auditable without Nucleus' },
  ],
  'SCHB-CR': [
    { op: 'DIFF node states', detail: 'Current snapshot compared to last pushed state per node', output: 'Δ: 2 of 6 nodes changed · 4 nodes stable → zero bytes' },
    { op: 'PACK envelope', detail: 'Changed fields sent in full; stable nodes contribute only nodeId token', output: 'payload: {diffs: 2, stable_tokens: 4} · ~94% smaller' },
    { op: 'ADAPT cadence', detail: 'Anomalous nodes get sub-5s polling; healthy nodes back off to 300s', output: 'anom_nodes → 3s · stable_nodes → 300s poll interval' },
    { op: 'SEAL SCHB-CR', detail: 'SCHB-CR = H(envelope ‖ cadence_map ‖ epoch)', output: 'SCHB-CR: c1f4a8… · O(1 + changed_fields) per window proven' },
  ],
  'SCRL-CR': [
    { op: 'DETECT delta', detail: 'Topology diff detected: Zone-A gained a new OT segment and 2 adjacency changes', output: 'Δ: 1 new segment · 2 node adjacency changes' },
    { op: 'SIGN gossip', detail: 'SCRL-CR = H(delta ‖ originator_id ‖ seq) — signed by originating SpiderClaw', output: 'SCRL-CR[seq=47]: 9a2e… · signed by SpiderClaw-A' },
    { op: 'PROPAGATE laterally', detail: 'Delta pushed to peer SpiderClaw-B directly — no Nucleus hop', output: '→ SpiderClaw-B received · latency: 4ms · Nucleus not involved' },
    { op: 'ROUTE compliance', detail: 'Compliance receipts still flow to Nucleus; liveness diffs gossip peer-to-peer', output: 'Nucleus = compliance ledger only · not a coordination hub' },
  ],
  'SCCH-CR': [
    { op: 'SNAPSHOT state', detail: 'Topology + chain state captured atomically at T=now()', output: '48 nodes · chain_depth: 1,204 receipts · snapshot_id: s-0047' },
    { op: 'BIND timestamp', detail: 'Snapshot epoch and staleness window committed as governance parameters', output: 'epoch: 2026-07-21T06:00:00Z · staleness_window: 60s' },
    { op: 'SEAL SCCH-CR', detail: 'SCCH-CR = H(content_hash ‖ epoch ‖ staleness_window)', output: 'SCCH-CR: d5c3b1… · staleness bound is auditable, not implied' },
    { op: 'RESPOND with header', detail: 'Local queries answered from cache — Nucleus not contacted for reads', output: 'X-SCCH-CR: d5c3b1… · Nucleus: writes only · reads: local' },
  ],
  'SCPV-CR': [
    { op: 'RECEIVE request', detail: 'New auto-scale node calls SpiderClaw provisioning endpoint on boot', output: 'node_id: vps-07 · zone: B · platform: linux-arm64' },
    { op: 'BIND genesis root', detail: 'Credential input binds to SCGN-CR root — prevents cross-zone confusion', output: 'cred_input = SCGN-CR.root ‖ node_id ‖ zone ‖ platform_id' },
    { op: 'ISSUE SCPV-CR', detail: 'SCPV-CR[vps-07] = Sign(cred_input) · TTL: 24h cryptographically bound', output: 'SCPV-CR: f8a2d1… · no Nucleus round-trip needed at boot' },
    { op: 'VERIFY on receipt', detail: 'Nucleus verifies signature on node\'s first compliance receipt submission', output: 'sig_ok: true · provisioning throughput: O(SpiderClaw capacity)' },
  ],
  'SC-DOC-CR': [
    { op: 'INTROSPECT web', detail: 'SpiderClaw reads SCGN-CR, all SCAW receipts, policy versions, topology', output: '6 nodes · 3 zones · policy_ver=3.1 · chain_depth=1204' },
    { op: 'GENERATE SSP', detail: 'SSP §AC, §CM, §SI, §SC auto-populated from live receipt state — no manual step', output: '42 controls auto-populated · SSP §AC·CM·SI·SC complete' },
    { op: 'HASH document', detail: 'Generated document content-addressed before sealing — stale docs impossible', output: 'doc_hash = sha256(ssp_content) = 9b3f…' },
    { op: 'SEAL SC-DOC-CR', detail: 'SC-DOC-CR = H(doc_hash ‖ receipt_chain_root ‖ epoch)', output: 'SC-DOC-CR: a7c2e4… · document is a receipt derivative' },
  ],
  'SC-RPT-CR': [
    { op: 'CAPTURE output', detail: 'Calculator run completes — input and output hashed immediately on exit', output: 'input_hash=7f3a… · output_hash=c2b9… · calc: AutoSpec v2.1.4' },
    { op: 'BIND versions', detail: 'Calculator version hash bound alongside I/O hashes — reproducibility enforced', output: 'calc_ver_hash=d4e1… · engine pinned in receipt' },
    { op: 'SEAL SC-RPT-CR', detail: 'SC-RPT-CR = H(calc_ver ‖ input_hash ‖ output_hash)', output: 'SC-RPT-CR: 3b8c7f… · same inputs → same receipt, provable' },
    { op: 'ENFORCE replay', detail: 'Auditor re-runs same inputs — receipt must match or calculation is disputed', output: 'Reproducibility is a chain property, not a convention' },
  ],
  'SC-ART-CR': [
    { op: 'REGISTER artifact', detail: 'Artifact content-addressed on ingestion into governed registry', output: 'oscal-profile.xml → sha256: b4f2c1… · type: OSCAL Export' },
    { op: 'ANCHOR to chain', detail: 'SC-ART-CR[1] = H(prev_root ‖ content_hash ‖ artifact_id)', output: 'SC-ART-CR: e3d7a9… · artifact_id: oscal-profile-q3' },
    { op: 'DETECT divergence', detail: 'Content re-hashed on each access — receipt comparison runs automatically', output: 'Δ: content_hash mismatch detected → MODIFIED flag raised' },
    { op: 'RAISE finding', detail: 'Divergence sealed as a governance finding — feeds SC-POAM-CR queue', output: '→ SC-POAM-CR ingestion · finding: SC-ART-CR content divergence' },
  ],
  'SC-POAM-CR': [
    { op: 'INGEST findings', detail: 'Broken threads, artifact tampering, and ZTA gaps all ingested from queue', output: '4 governance findings · SCWV-CR + ZC-GAP-CR + SCSL-CR + SC-ART-CR' },
    { op: 'DERIVE POAM items', detail: 'Risk rating derived from receipt metadata — no manual triage step', output: 'Critical=30d · High=60d · Medium=90d · milestones = receipt types' },
    { op: 'SEAL SC-POAM-CR', detail: 'SC-POAM-CR = H(findings_merkle ‖ generation_epoch)', output: 'SC-POAM-CR: 7f4b2e… · NIST SP 800-53 CA-5 compliant' },
    { op: 'BIND milestones', detail: 'Each POAM milestone is a specific receipt type — completion is cryptographic', output: '4 POAM items · milestones receipt-bound · status: Open' },
  ],
  'ZC-GAP-CR': [
    { op: 'SCAN ZTA-SR epochs', detail: 'SpiderClaw reads all micro-segmentation attestation epochs for the target zone', output: 'Zone B: 4 nodes · 2 missing ZTA-SR hop attestations' },
    { op: 'CLASSIFY severity', detail: 'SC-7 boundary protection gap · risk derived from node criticality metadata', output: 'risk=Critical · control=SC-7 · affected: node-07, node-09' },
    { op: 'SEAL ZC-GAP-CR', detail: 'ZC-GAP-CR = H(finding_detail ‖ scan_epoch ‖ zone ‖ affected_nodes)', output: 'ZC-GAP-CR: 4a9d7c… · finding sealed · epoch: 2026-07-21' },
    { op: 'FEED POAM queue', detail: 'Gap finding forwarded to SC-POAM-CR ingestion — no unsigned gap possible', output: '→ SC-POAM-CR queue · remediation: ZTA-SR renewal for 2 nodes' },
  ],
  'ZC-PLAN-CR': [
    { op: 'MAP findings', detail: 'Each ZC-GAP-CR receipt mapped to a POAM line — risk derived from receipt', output: '3 gaps → 3 POAM lines · Critical × 1, High × 1, Medium × 1' },
    { op: 'DERIVE timeline', detail: 'Remediation deadline derived from receipt metadata — no manual assignment', output: 'Critical: 30d · poc=ISSO/Owner · resources: 40h engineering' },
    { op: 'DEFINE milestones', detail: 'Milestones are specific receipt types — completion is provable, not reported', output: 'M1: ZTA-SR renewal · M2: re-attestation · M3: ZC-CLR-CR closure' },
    { op: 'SEAL ZC-PLAN-CR', detail: 'ZC-PLAN-CR = H(poam_lines ‖ milestone_receipts ‖ epoch)', output: 'ZC-PLAN-CR: b2f8a1… · NIST CA-5 + NIST 800-30 compliant' },
  ],
  'ZC-AUT-CR': [
    { op: 'COLLECT epochs', detail: 'Full C2P/ZCR/TIA/RoE/ZTA/GPC audit trail epochs assembled', output: '6 chain families · 847 receipts · epoch range: 2026-07-20' },
    { op: 'PACKAGE bundle', detail: 'Human-readable report + machine-verifiable chain → single archive', output: 'audit_bundle.tar: 2.1 MB · report + chain receipts + Merkle paths' },
    { op: 'SIGN ZC-AUT-CR', detail: 'ZC-AUT-CR = Sign(bundle_root ‖ epoch_range ‖ chain_depth)', output: 'ZC-AUT-CR: d9c4f3… · bundle_root: 7e2a…' },
    { op: 'EXPORT offline', detail: 'Bundle is self-contained — auditor verifies without any Nucleus access', output: 'No cloud dependency · offline verification complete · FISMA § 3544' },
  ],
};

// ── Component ─────────────────────────────────────────────────────────────────

interface SpiderClawWorkModalProps {
  open: boolean;
  onClose: () => void;
  code: string | null;
  config: WorkModalConfig | null;
}

export function SpiderClawWorkModal({ open, onClose, code, config }: SpiderClawWorkModalProps) {
  const [visibleSteps, setVisibleSteps] = useState(0);
  const [done, setDone] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!open || !code) {
      setVisibleSteps(0);
      setDone(false);
      return;
    }
    setVisibleSteps(0);
    setDone(false);
    const steps = STEPS[code] ?? [];
    let i = 0;
    const tick = () => {
      i++;
      setVisibleSteps(i);
      if (i < steps.length) {
        timerRef.current = setTimeout(tick, 520);
      } else {
        timerRef.current = setTimeout(() => setDone(true), 280);
      }
    };
    timerRef.current = setTimeout(tick, 180);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [open, code]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open || !code || !config) return null;

  const steps = STEPS[code] ?? [];
  const color  = config.color;
  const hexA   = (a: number) => `${color}${Math.round(a * 255).toString(16).padStart(2, '0')}`;

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(4,8,20,0.90)', backdropFilter: 'blur(14px)' }}
          onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border bg-[#050d1a]"
            style={{
              borderColor: hexA(0.35),
              boxShadow: `0 0 80px ${hexA(0.14)}, 0 0 0 1px ${hexA(0.12)}`,
            }}
          >
            {/* Glow strip at top */}
            <div className="absolute top-0 left-0 right-0 h-px rounded-t-2xl"
              style={{ background: `linear-gradient(90deg, transparent, ${hexA(0.6)}, transparent)` }} />

            {/* Header */}
            <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-5 border-b border-white/5">
              <div>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="text-[13px] font-mono font-black border rounded px-2 py-0.5 uppercase tracking-widest"
                    style={{ color, borderColor: hexA(0.4), background: hexA(0.12) }}>
                    {config.code}
                  </span>
                  <span className="text-[13px] font-mono text-white/25">{config.gp}</span>
                  <span className="text-[13px] font-mono text-white/20">{config.pcm}</span>
                </div>
                <h2 className="text-lg font-bold text-white/90 leading-snug">{config.title}</h2>
                <p className="text-xs text-white/40 leading-relaxed mt-1 max-w-lg">{config.summary}</p>
              </div>
              <button
                onClick={onClose}
                className="shrink-0 mt-0.5 p-1.5 rounded-lg hover:bg-white/8 transition-colors text-white/30 hover:text-white/70"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 pb-6 pt-5 space-y-6">
              {/* ── Animated receipt chain trace ── */}
              <div>
                <p className="text-[13px] font-mono uppercase tracking-[0.18em] text-white/25 mb-3">
                  Receipt Chain · How It Works
                </p>
                <div className="rounded-xl border border-white/5 bg-black/50 p-4 space-y-4 font-mono">
                  {steps.map((step, i) => {
                    const isVisible = i < visibleSteps;
                    const isActive  = i === visibleSteps - 1;
                    const isPast    = i < visibleSteps - 1;

                    return (
                      <AnimatePresence key={i}>
                        {isVisible && (
                          <motion.div
                            initial={{ opacity: 0, x: -14 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ type: 'spring', stiffness: 300, damping: 22 }}
                            className="space-y-1.5"
                          >
                            {/* Step header */}
                            <div className="flex items-center gap-2">
                              <span className="text-[13px] font-black tracking-widest"
                                style={{ color: isPast ? '#4ade80' : color }}>
                                {String(i + 1).padStart(2, '0')}
                              </span>
                              <span className="text-[13px] font-bold tracking-wider"
                                style={{ color: isPast ? 'rgba(255,255,255,0.5)' : color }}>
                                {step.op}
                              </span>
                              {isPast && (
                                <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}
                                  transition={{ type: 'spring', stiffness: 500, damping: 20 }}>
                                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                </motion.span>
                              )}
                              {isActive && !done && (
                                <motion.span
                                  className="inline-block w-1.5 h-3.5 rounded-sm"
                                  style={{ background: color }}
                                  animate={{ opacity: [1, 0.2, 1] }}
                                  transition={{ duration: 0.55, repeat: Infinity }}
                                />
                              )}
                            </div>

                            {/* Step detail */}
                            <p className="text-[13px] text-white/35 leading-relaxed pl-6">{step.detail}</p>

                            {/* Step output — appears after step is past */}
                            {isPast && (
                              <motion.div
                                initial={{ opacity: 0, y: 4 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.12 }}
                                className="flex items-start gap-1.5 pl-6"
                              >
                                <ChevronRight className="w-3 h-3 shrink-0 mt-px" style={{ color }} />
                                <span className="text-[13px] font-mono leading-relaxed" style={{ color }}>
                                  {step.output}
                                </span>
                              </motion.div>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    );
                  })}

                  {/* Sealed banner */}
                  <AnimatePresence>
                    {done && (
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ type: 'spring', stiffness: 260, damping: 22 }}
                        className="flex items-center gap-2 pt-3 mt-2 border-t border-white/5"
                      >
                        <Lock className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="text-[13px] font-mono text-emerald-400 font-bold">
                          {config.code} sealed · receipt chained · tamper-evident
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* ── Patent claims ── */}
              {config.claims.length > 0 && <div>
                <p className="text-[13px] font-mono uppercase tracking-[0.18em] text-white/25 mb-3">
                  Patent Claims
                </p>
                <div className="space-y-2">
                  {config.claims.map((c, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.05 + i * 0.06, type: 'spring', stiffness: 260, damping: 22 }}
                      className="flex items-start gap-2"
                    >
                      <span className="mt-0.5 text-[13px] font-mono shrink-0 font-bold" style={{ color }}>›</span>
                      <span className="text-xs text-white/55 leading-relaxed">{c}</span>
                    </motion.div>
                  ))}
                </div>
              </div>}

              {/* ── Standards ── */}
              <div className="pt-4 border-t border-white/5">
                <p className="text-[13px] font-mono uppercase tracking-[0.18em] text-white/20 mb-1.5">
                  Regulatory Standards
                </p>
                <p className="text-[13px] font-mono text-white/30 leading-relaxed">{config.standards}</p>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
