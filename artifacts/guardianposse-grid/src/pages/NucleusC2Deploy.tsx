/**
 * NucleusC2Deploy.tsx — Nucleus C2 Deployment Governance
 * FAM-C2: GP-#641–#644 · PCM-DXXVIII–DXXXI
 *
 * Live simulation of the full C2 stack:
 *   Field unit → NC2 encode → C2 link receipt → C2 cloud receive
 *   → NLDE-CR decode verify → epoch seal → evidence vault → C2SD-CR seal
 */

import { useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Radio, Shield, ShieldCheck, ShieldX, Package, Layers, Lock,
  ChevronRight, RefreshCw, Play, Zap, AlertTriangle,
  CheckCheck, ArrowRight, BarChart2, Archive,
} from 'lucide-react';
import { AIGovAmbient } from '@/components/AIGovAmbient';
import {
  initC2LinkSession, c2SendPacket, c2ReceivePacket,
  initEpochManager, epochTrack, sealEpoch,
  buildEvidenceVault, verifyEvidenceVault,
  issueC2SovereigntyDeclaration,
  type C2Packet, type C2EpochSeal, type C2EvidenceVault,
  type C2SovereigntyDeclaration, type C2EpochManager, type C2LinkSession,
} from '@/lib/nucleusC2Session';
import { PATENT_641, PATENT_642, PATENT_643, PATENT_644 } from '@/lib/patent';

// ── Sample field payloads ──────────────────────────────────────────────────────
const FIELD_PAYLOADS = [
  { label: 'CMMC Audit', type: 'AUDIT' as const,
    content: 'AC.L2-3.1.1 VERIFIED — Access control boundary scan complete. 47 assets in scope. Unauthorized access attempts: 0. SPRS delta: +2.4. Timestamp: 2026-07-22T11:30:00Z. SpiderClaw receipt: ZC-0047-PASS.' },
  { label: 'POAM Item', type: 'POAM' as const,
    content: 'POAM-2026-007: CM.L2-3.4.2 Configuration management — finding: 3 endpoints missing approved baseline config. Remediation: SpiderClaw auto-push baseline within 72h. Status: IN PROGRESS. Owner: ops-team. Due: 2026-08-01.' },
  { label: 'OSCAL Control', type: 'OSCAL' as const,
    content: '{"control-id":"ac-1","title":"Access Control Policy","status":"implemented","implementation-status":"implemented","remarks":"AC policy enforced via GP-RTOS GRMS-CR memory safety chain. All task context switches CRTA-receipted per GRTN-CR (GP-#629). CMMC AC.L2-3.1.1 satisfied."}' },
  { label: 'Sensor Telemetry', type: 'RECEIPT' as const,
    content: 'SENSOR-ALPHA-7 | CPU:34% MEM:512MB TEMP:61C | CRTA:a3f7b2c1 PREV:9e4d2a81 SEQ:1047 EPOCH:3 LINK:c8a9d3f2 | STATUS:GREEN COMPLIANCE:NOMINAL DRIFT:0.12 ALERT:NONE' },
  { label: 'System Log', type: 'AUDIT' as const,
    content: 'SYS-LOG-2026-07-22 11:30:44 | RTOS=FreeRTOS-MIT+PCM^RTOS | TASKS=47 ACTIVE=12 DORMANT=35 | CTX-SWITCHES=10492 CRTA-RECEIPTS=10492 CHAIN-BREAKS=0 | CODEC=NC2-LZ77 ENCODES=8847 DECODES=8847 ROUNDTRIP-FAIL=0 | GOVERNANCE=NOMINAL' },
];

const VAULT_ITEMS = [
  { type: 'POAM' as const,   content: 'POAM-001: AC.L2-3.1.1 access control baseline — COMPLETED 2026-07-20. SpiderClaw auto-remediated. SpiderClaw rescan: PASS. Residual risk: LOW.' },
  { type: 'OSCAL' as const,  content: '{"control-id":"cm-6","status":"implemented","implementation":"SpiderClaw config baseline enforcement with CRTA receipt on every push. 47 endpoints covered. Daily drift scan."}' },
  { type: 'CMMC' as const,   content: 'CMMC L2 Practice Summary — Period: 2026-Q3 — 110/110 practices tracked — 108 implemented — 2 in remediation — SPRS score: 86/110 — Next assessment: 2026-10-01' },
  { type: 'RECEIPT' as const, content: 'C2SE EPOCH-3 SEAL: epochTag=d4f8a2c1... encodeCount=2847 firstTag=a3b2c1d0... lastTag=f7e6d5c4... prevEpochTag=8e9f0a1b... keyRotationCommit=3a4b5c6d...' },
  { type: 'AUDIT' as const,  content: 'AUDIT-TRAIL-2026-Q3: 10492 context switches CRTA-receipted. 8847 NC2 encodes. 0 chain breaks. 3 POAM items opened, 2 closed. Epoch seals: 3. C2 packets: 1047. Evidence vaults: 1.' },
];

// ── Helpers ───────────────────────────────────────────────────────────────────
function Tag({ label, color }: { label: string; color: string }) {
  return (
    <span className={`font-mono text-[13px] border rounded px-2 py-px uppercase tracking-widest ${color}`}>
      {label}
    </span>
  );
}

function InvBadge({ patent }: { patent: typeof PATENT_641 }) {
  const c = patent.stage === 'submitted'
    ? 'text-green-400 border-green-400/30'
    : patent.stage === 'pending'
      ? 'text-cyan-400 border-cyan-400/30'
      : 'text-muted-foreground/40 border-border/30';
  return <span className={`font-mono text-[13px] border rounded px-1.5 py-px ${c}`}>{patent.stage}</span>;
}

function MonoRow({ label, value, color = 'text-foreground/70' }: { label: string; value: string; color?: string }) {
  return (
    <div className="flex gap-2 font-mono text-[13px]">
      <span className="text-muted-foreground/40 w-28 shrink-0">{label}</span>
      <span className={`${color} break-all`}>{value}</span>
    </div>
  );
}

const fade = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.35 } } };

// ── Packet row ────────────────────────────────────────────────────────────────
function PacketRow({
  packet, receiveResult, idx,
}: {
  packet: C2Packet;
  receiveResult?: { valid: boolean; gapDetected: boolean };
  idx: number;
}) {
  const [open, setOpen] = useState(false);
  const status = receiveResult == null ? 'pending'
    : receiveResult.gapDetected ? 'gap'
    : receiveResult.valid ? 'ok'
    : 'tampered';

  const statusColor = {
    ok: 'text-emerald-400', gap: 'text-rose-400', tampered: 'text-amber-400', pending: 'text-muted-foreground/40',
  }[status];
  const statusLabel = { ok: '✓ RECEIVED', gap: '⚠ GAP', tampered: '✗ TAMPERED', pending: '… TRANSIT' }[status];

  return (
    <motion.div
      key={packet.seqNum}
      variants={fade} initial="hidden" animate="show"
      className={`rounded-lg border transition-colors ${
        status === 'ok' ? 'border-emerald-400/25 bg-emerald-400/5'
          : status === 'gap' ? 'border-rose-400/30 bg-rose-400/5'
          : 'border-border/30 bg-card/40'
      }`}
    >
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center gap-3 px-4 py-2.5 text-left"
      >
        <span className="font-mono text-[13px] text-muted-foreground/40 w-5">{idx}</span>
        <span className="font-mono text-[13px] text-muted-foreground/60 w-10">seq={packet.seqNum}</span>
        <span className="font-mono text-[13px] text-cyan-400/70 flex-1 truncate">
          lnk={packet.linkTag.slice(0, 12)}…
        </span>
        <span className="font-mono text-[13px] text-emerald-400/60 w-24 text-right">
          {packet.savePct > 0 ? `−${packet.savePct.toFixed(1)}%` : '~0% (incompressible)'}
        </span>
        <span className={`font-mono text-[13px] font-bold w-20 text-right ${statusColor}`}>{statusLabel}</span>
        <ChevronRight className={`w-3.5 h-3.5 text-muted-foreground/30 transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-1.5 border-t border-border/20 pt-3">
          <MonoRow label="seqNum" value={String(packet.seqNum)} />
          <MonoRow label="original" value={`${packet.originalSize} B`} />
          <MonoRow label="compressed" value={`${packet.compressedSize} B`} />
          <MonoRow label="linkTag" value={packet.linkTag} color="text-cyan-400/80" />
          <MonoRow label="prevLinkTag" value={packet.prevLinkTag.slice(0, 32) + (packet.prevLinkTag.length > 32 ? '…' : '')} color="text-amber-400/70" />
          <MonoRow label="encodeTag" value={packet.encodeReceipt.tag} color="text-emerald-400/70" />
          <MonoRow label="status" value={statusLabel} color={statusColor} />
        </div>
      )}
    </motion.div>
  );
}

// ── Epoch seal row ────────────────────────────────────────────────────────────
function EpochRow({ seal }: { seal: C2EpochSeal }) {
  const [open, setOpen] = useState(false);
  return (
    <motion.div variants={fade} initial="hidden" animate="show"
      className="rounded-lg border border-violet-400/30 bg-violet-400/5">
      <button onClick={() => setOpen(v => !v)}
        className="w-full flex items-center gap-3 px-4 py-2.5 text-left">
        <span className="font-mono text-[13px] text-violet-400 font-bold w-16">Epoch {seal.epochNum}</span>
        <span className="font-mono text-[13px] text-muted-foreground/60">{seal.encodeCount} encodes</span>
        <span className="font-mono text-[13px] text-violet-400/70 flex-1 truncate ml-2">
          seal={seal.epochTag.slice(0, 14)}…
        </span>
        <ChevronRight className={`w-3.5 h-3.5 text-muted-foreground/30 transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-1.5 border-t border-border/20 pt-3">
          <MonoRow label="epochNum" value={String(seal.epochNum)} />
          <MonoRow label="encodeCount" value={String(seal.encodeCount)} />
          <MonoRow label="firstTag" value={seal.firstTag.slice(0, 20) + '…'} color="text-cyan-400/80" />
          <MonoRow label="lastTag" value={seal.lastTag.slice(0, 20) + '…'} color="text-emerald-400/80" />
          <MonoRow label="prevEpochTag" value={seal.prevEpochTag.slice(0, 20) + (seal.prevEpochTag.length > 20 ? '…' : '')} color="text-amber-400/70" />
          <MonoRow label="epochTag (seal)" value={seal.epochTag} color="text-violet-400/90" />
          <MonoRow label="keyRotCommit" value={seal.keyRotationCommit.slice(0, 24) + '…'} color="text-muted-foreground/60" />
        </div>
      )}
    </motion.div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function NucleusC2Deploy() {
  // Link layer state
  const linkSessionRef    = useRef<C2LinkSession>(initC2LinkSession());
  const epochMgrRef       = useRef<C2EpochManager>(initEpochManager(linkSessionRef.current.sessionId));
  const receiveSeqRef     = useRef(0);
  const receivePrevTagRef = useRef('genesis');

  const [packets, setPackets]               = useState<C2Packet[]>([]);
  const [receiveResults, setReceiveResults] = useState<Map<number, { valid: boolean; gapDetected: boolean }>>(new Map());
  const [epochSeals, setEpochSeals]         = useState<C2EpochSeal[]>([]);
  const [vault, setVault]                   = useState<C2EvidenceVault | null>(null);
  const [vaultVerify, setVaultVerify]       = useState<{ valid: boolean; rootHashMatch: boolean; tagMatch: boolean } | null>(null);
  const [declaration, setDeclaration]       = useState<C2SovereigntyDeclaration | null>(null);
  const [payloadIdx, setPayloadIdx]         = useState(0);
  const [busy, setBusy]                     = useState(false);
  const [builtVault, setBuiltVault]         = useState(false);

  // Send one packet
  const sendPacket = useCallback(async (simulateDrop = false) => {
    setBusy(true);
    try {
      const payload = FIELD_PAYLOADS[payloadIdx % FIELD_PAYLOADS.length]!;
      const { session, packet } = await c2SendPacket(
        linkSessionRef.current, payload.content,
      );
      linkSessionRef.current = session;
      epochMgrRef.current = epochTrack(epochMgrRef.current, packet.encodeReceipt.tag);
      setPackets(prev => [...prev, packet]);
      setPayloadIdx(i => i + 1);

      // Receive (possibly with a gap)
      if (!simulateDrop) {
        const res = await c2ReceivePacket(
          packet, receiveSeqRef.current, receivePrevTagRef.current,
        );
        receiveSeqRef.current = packet.seqNum + 1;
        receivePrevTagRef.current = packet.linkTag;
        setReceiveResults(prev => new Map(prev).set(packet.seqNum, res));
      } else {
        // Simulate gap — skip receive-side advance
        setReceiveResults(prev => new Map(prev).set(
          packet.seqNum, { valid: false, gapDetected: true },
        ));
        // Receiver doesn't advance its expected seqNum (out of sync now)
      }
    } finally {
      setBusy(false);
    }
  }, [payloadIdx]);

  const sendBurst = useCallback(async () => {
    setBusy(true);
    for (let i = 0; i < 5; i++) {
      const payload = FIELD_PAYLOADS[(payloadIdx + i) % FIELD_PAYLOADS.length]!;
      const { session, packet } = await c2SendPacket(linkSessionRef.current, payload.content);
      linkSessionRef.current = session;
      epochMgrRef.current = epochTrack(epochMgrRef.current, packet.encodeReceipt.tag);
      const res = await c2ReceivePacket(packet, receiveSeqRef.current, receivePrevTagRef.current);
      receiveSeqRef.current = packet.seqNum + 1;
      receivePrevTagRef.current = packet.linkTag;
      setPackets(prev => [...prev, packet]);
      setReceiveResults(prev => new Map(prev).set(packet.seqNum, res));
    }
    setPayloadIdx(i => i + 5);
    setBusy(false);
  }, [payloadIdx]);

  const doSealEpoch = useCallback(async () => {
    setBusy(true);
    const { mgr, seal } = await sealEpoch(epochMgrRef.current);
    epochMgrRef.current = mgr;
    setEpochSeals(prev => [...prev, seal]);
    setBusy(false);
  }, []);

  const doBuildVault = useCallback(async () => {
    setBusy(true);
    const prevTag = epochSeals.length > 0
      ? epochSeals[epochSeals.length - 1]!.epochTag
      : 'genesis';
    const v = await buildEvidenceVault(VAULT_ITEMS, prevTag);
    const verification = await verifyEvidenceVault(v);
    setVault(v);
    setVaultVerify(verification);
    setBuiltVault(true);
    setBusy(false);
  }, [epochSeals]);

  const doDeclaration = useCallback(async () => {
    setBusy(true);
    const lastSeal    = epochSeals[epochSeals.length - 1];
    const lastPacket  = packets[packets.length - 1];
    const decl = await issueC2SovereigntyDeclaration({
      deploymentId:  'gp-field-unit-alpha-2026',
      sessionId:     linkSessionRef.current.sessionId,
      periodLabel:   '2026-Q3',
      epochCount:    epochSeals.length,
      packetCount:   packets.length,
      vaultCount:    vault ? 1 : 0,
      c2lcHead:      lastPacket?.linkTag ?? 'genesis',
      c2seHead:      lastSeal?.epochTag  ?? 'genesis',
      c2evRoot:      vault?.vaultTag     ?? 'genesis',
    });
    setDeclaration(decl);
    setBusy(false);
  }, [epochSeals, packets, vault]);

  const resetAll = useCallback(() => {
    linkSessionRef.current    = initC2LinkSession();
    epochMgrRef.current       = initEpochManager(linkSessionRef.current.sessionId);
    receiveSeqRef.current     = 0;
    receivePrevTagRef.current = 'genesis';
    setPackets([]);
    setReceiveResults(new Map());
    setEpochSeals([]);
    setVault(null);
    setVaultVerify(null);
    setDeclaration(null);
    setPayloadIdx(0);
    setBuiltVault(false);
    setBusy(false);
  }, []);

  const okCount    = [...receiveResults.values()].filter(r => r.valid).length;
  const gapCount   = [...receiveResults.values()].filter(r => r.gapDetected).length;
  const avgSave    = packets.length > 0
    ? packets.reduce((s, p) => s + p.savePct, 0) / packets.length
    : 0;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      {/* ── Hero ──────────────────────────────────────────────────────────── */}
      <section className="py-20 px-6">
        <div className="max-w-5xl mx-auto">
          <motion.div variants={fade} initial="hidden" animate="show">
            <div className="flex flex-wrap items-center gap-2 mb-6">
              {[
                { label: 'FAM-C2', color: 'text-cyan-400 border-cyan-400/30' },
                { label: 'GP-#641–#644 · PCM-DXXVIII–DXXXI', color: 'text-muted-foreground/50 border-border/30' },
                { label: 'C2 DEPLOYMENT GOVERNANCE', color: 'text-muted-foreground/50 border-border/30' },
              ].map(({ label, color }) => (
                <Tag key={label} label={label} color={color} />
              ))}
            </div>

            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
              Nucleus C2 Deployment Governance
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl mb-8">
              Four governance layers between the NC2-LZ77 codec and the on-prem deployment stack. <strong className="text-foreground">C2 Link Compression</strong> — receipted packets with anti-replay and gap detection. <strong className="text-foreground">Session Epochs</strong> — audit-period slicing with key rotation. <strong className="text-foreground">Evidence Vault</strong> — NC2-compressed POAM/OSCAL export for bandwidth-limited links. <strong className="text-foreground">C2 Sovereignty Declaration</strong> — one annual seal across the full stack.
            </p>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { icon: Radio,      label: 'C2 Link Layer', sub: 'Anti-replay · gap detect' },
                { icon: Layers,     label: 'Session Epochs', sub: 'Audit-period slicing' },
                { icon: Archive,    label: 'Evidence Vault', sub: 'NC2-compressed export' },
                { icon: Lock,       label: 'C2 Declaration', sub: 'Annual governance seal' },
              ].map(({ icon: Icon, label, sub }) => (
                <div key={label} className="rounded-lg border border-cyan-400/20 bg-cyan-400/5 p-3 flex items-start gap-2">
                  <Icon className="w-4 h-4 text-cyan-400 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-cyan-300">{label}</div>
                    <div className="text-[13px] text-muted-foreground/60">{sub}</div>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Topology diagram ─────────────────────────────────────────────── */}
      <section className="py-4 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="rounded-xl border border-border/40 bg-card/40 p-5">
            <div className="flex items-center justify-center gap-3 flex-wrap font-mono text-[13px]">
              {[
                { label: 'FIELD SENSOR', color: 'bg-emerald-400/10 border-emerald-400/30 text-emerald-300' },
                { arrow: '→ NC2-LZ77 encode →' },
                { label: 'C2LC-CR PACKET', color: 'bg-cyan-400/10 border-cyan-400/30 text-cyan-300' },
                { arrow: '→ C2 link →' },
                { label: 'CLOUD RECEIVE', color: 'bg-violet-400/10 border-violet-400/30 text-violet-300' },
                { arrow: '→ NLDE-CR verify →' },
                { label: 'DECODED PAYLOAD', color: 'bg-amber-400/10 border-amber-400/30 text-amber-300' },
              ].map((item, i) =>
                'arrow' in item
                  ? <span key={i} className="text-muted-foreground/40">{item.arrow}</span>
                  : <span key={i} className={`px-2 py-1 rounded border font-bold ${item.color}`}>{item.label}</span>
              )}
            </div>
            <div className="flex items-center justify-center gap-3 flex-wrap font-mono text-[13px] mt-3 text-muted-foreground/40">
              <span>C2SE-CR epoch seals chain every N encodes</span>
              <span>·</span>
              <span>C2EV-CR vault bundles POAM/OSCAL for field export</span>
              <span>·</span>
              <span>C2SD-CR annual seal closes the period</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── C2LC: Link Layer sim ─────────────────────────────────────────── */}
      <section className="py-10 px-6">
        <div className="max-w-5xl mx-auto space-y-5">
          <div>
            <h2 className="text-2xl font-bold mb-1 flex items-center gap-3">
              <Radio className="w-5 h-5 text-cyan-400" /> C2LC-CR — C2 Link Compression
              <InvBadge patent={PATENT_641} />
            </h2>
            <p className="text-sm text-muted-foreground max-w-2xl">
              Every field payload is NC2-encoded (NLEN-CR receipt) then wrapped in a
              link receipt: <code className="font-mono text-xs bg-background/60 px-1 rounded">linkTag = HMAC(seqNum | encodeTag | prevLinkTag)</code>.
              Gap detection, anti-replay, and reorder detection — no live clock required.
            </p>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap gap-2">
            <button onClick={() => sendPacket(false)} disabled={busy}
              className="flex items-center gap-2 bg-cyan-700 hover:bg-cyan-600 disabled:bg-muted/40 disabled:text-muted-foreground/50 text-white text-xs font-bold rounded-lg px-4 py-2 transition-colors">
              {busy ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              Send Packet
            </button>
            <button onClick={sendBurst} disabled={busy}
              className="flex items-center gap-2 bg-cyan-800 hover:bg-cyan-700 disabled:bg-muted/40 disabled:text-muted-foreground/50 text-white text-xs font-bold rounded-lg px-4 py-2 transition-colors">
              <Zap className="w-3.5 h-3.5" /> Send Burst (×5)
            </button>
            <button onClick={() => sendPacket(true)} disabled={busy}
              className="flex items-center gap-2 border border-rose-400/40 text-rose-400 hover:bg-rose-400/10 disabled:opacity-50 text-xs font-bold rounded-lg px-4 py-2 transition-colors">
              <AlertTriangle className="w-3.5 h-3.5" /> Simulate Drop (gap test)
            </button>
            <button onClick={resetAll}
              className="flex items-center gap-2 border border-border/40 text-muted-foreground hover:text-foreground text-xs rounded-lg px-3 py-2 transition-colors ml-auto">
              <RefreshCw className="w-3.5 h-3.5" /> Reset
            </button>
          </div>

          {/* Stats row */}
          {packets.length > 0 && (
            <div className="grid grid-cols-4 gap-3">
              {[
                { label: 'Packets Sent',    value: packets.length, color: 'text-foreground' },
                { label: 'Received OK',     value: okCount,        color: 'text-emerald-400' },
                { label: 'Gaps Detected',   value: gapCount,       color: gapCount > 0 ? 'text-rose-400' : 'text-muted-foreground' },
                { label: 'Avg Compression', value: avgSave > 0 ? `−${avgSave.toFixed(1)}%` : '~0%', color: 'text-cyan-400' },
              ].map(({ label, value, color }) => (
                <div key={label} className="rounded-lg border border-border/30 bg-card/40 p-3">
                  <div className="font-mono text-[13px] text-muted-foreground/40 uppercase tracking-widest mb-1">{label}</div>
                  <div className={`font-mono text-sm font-bold ${color}`}>{value}</div>
                </div>
              ))}
            </div>
          )}

          {/* Packet list */}
          {packets.length === 0 ? (
            <div className="rounded-xl border border-border/30 bg-card/30 p-10 text-center text-muted-foreground/40 text-sm">
              Send packets to see the C2 link chain
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              <AnimatePresence initial={false}>
                {[...packets].reverse().map((p, i) => (
                  <PacketRow
                    key={p.seqNum}
                    packet={p}
                    receiveResult={receiveResults.get(p.seqNum)}
                    idx={packets.length - 1 - i}
                  />
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>
      </section>

      {/* ── C2SE: Session Epochs ─────────────────────────────────────────── */}
      <section className="py-10 px-6 border-t border-border/30">
        <div className="max-w-5xl mx-auto space-y-5">
          <div>
            <h2 className="text-2xl font-bold mb-1 flex items-center gap-3">
              <Layers className="w-5 h-5 text-violet-400" /> C2SE-CR — C2 Session Epoch
              <InvBadge patent={PATENT_642} />
            </h2>
            <p className="text-sm text-muted-foreground max-w-2xl">
              Seal the current epoch to produce an epoch receipt binding firstTag, lastTag, encodeCount, and
              a key-rotation commitment. Auditors verify a 90-day window via epoch seals — not the full packet chain.
            </p>
          </div>

          <button onClick={doSealEpoch} disabled={busy || epochMgrRef.current.encodeCount === 0}
            className="flex items-center gap-2 bg-violet-700 hover:bg-violet-600 disabled:bg-muted/40 disabled:text-muted-foreground/50 text-white text-xs font-bold rounded-lg px-4 py-2 transition-colors">
            {busy ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
            Seal Epoch {epochMgrRef.current.epochNum}
            {epochMgrRef.current.encodeCount > 0 && (
              <span className="opacity-70">({epochMgrRef.current.encodeCount} encodes in window)</span>
            )}
          </button>

          {epochSeals.length === 0 ? (
            <div className="rounded-xl border border-border/30 bg-card/30 p-10 text-center text-muted-foreground/40 text-sm">
              Send packets then seal an epoch
            </div>
          ) : (
            <div className="space-y-2">
              <AnimatePresence initial={false}>
                {[...epochSeals].reverse().map(seal => (
                  <EpochRow key={seal.epochNum} seal={seal} />
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>
      </section>

      {/* ── C2EV: Evidence Vault ─────────────────────────────────────────── */}
      <section className="py-10 px-6 border-t border-border/30">
        <div className="max-w-5xl mx-auto space-y-5">
          <div>
            <h2 className="text-2xl font-bold mb-1 flex items-center gap-3">
              <Archive className="w-5 h-5 text-amber-400" /> C2EV-CR — C2 Evidence Vault
              <InvBadge patent={PATENT_643} />
            </h2>
            <p className="text-sm text-muted-foreground max-w-2xl">
              Pack {VAULT_ITEMS.length} governance artifacts (POAM · OSCAL · CMMC · RECEIPT · AUDIT) into
              an NC2-LZ77 compressed vault. Receiver verifies rootHash + vaultTag before the decompressor
              runs — tampered item breaks the Merkle root before any payload is processed.
            </p>
          </div>

          <button onClick={doBuildVault} disabled={busy || builtVault}
            className="flex items-center gap-2 bg-amber-700 hover:bg-amber-600 disabled:bg-muted/40 disabled:text-muted-foreground/50 text-white text-xs font-bold rounded-lg px-4 py-2 transition-colors">
            {busy ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Archive className="w-3.5 h-3.5" />}
            {builtVault ? 'Vault Built' : `Build Evidence Vault (${VAULT_ITEMS.length} items)`}
          </button>

          <AnimatePresence>
            {vault && vaultVerify && (
              <motion.div key="vault" variants={fade} initial="hidden" animate="show"
                className="rounded-xl border border-amber-400/30 bg-amber-400/5 p-5 space-y-4">
                <div className="flex items-center gap-2 mb-2">
                  {vaultVerify.valid
                    ? <><CheckCheck className="w-4 h-4 text-emerald-400" /><span className="text-xs font-bold text-emerald-400">Vault Integrity Verified</span></>
                    : <><ShieldX className="w-4 h-4 text-rose-400" /><span className="text-xs font-bold text-rose-400">Vault Tampered</span></>}
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {[
                    { label: 'Items', value: String(vault.itemCount) },
                    { label: 'Original', value: `${vault.originalSize} B` },
                    { label: 'Compressed', value: `${vault.compressedSize} B` },
                    { label: 'Saved', value: `−${vault.savePct.toFixed(1)}%`, color: 'text-amber-400' },
                  ].map(({ label, value, color }) => (
                    <div key={label} className="rounded-lg bg-background/40 p-3 font-mono">
                      <div className="text-[13px] text-muted-foreground/40 uppercase tracking-widest mb-1">{label}</div>
                      <div className={`text-sm font-bold ${color ?? 'text-foreground'}`}>{value}</div>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <MonoRow label="vaultId" value={vault.vaultId} color="text-amber-400/80" />
                  <MonoRow label="rootHash" value={vault.rootHash.slice(0, 32) + '…'} color="text-cyan-400/70" />
                  <MonoRow label="vaultTag" value={vault.vaultTag} color="text-emerald-400/70" />
                  <MonoRow label="encodeReceipt" value={vault.encodeReceipt.tag.slice(0, 24) + '…'} color="text-muted-foreground/60" />
                  <MonoRow label="rootHashMatch" value={vaultVerify.rootHashMatch ? '✓ true' : '✗ false'} color={vaultVerify.rootHashMatch ? 'text-emerald-400' : 'text-rose-400'} />
                  <MonoRow label="tagMatch" value={vaultVerify.tagMatch ? '✓ true' : '✗ false'} color={vaultVerify.tagMatch ? 'text-emerald-400' : 'text-rose-400'} />
                </div>

                <div className="grid sm:grid-cols-2 gap-2 mt-2">
                  {vault.items.map(item => (
                    <div key={item.id} className="rounded-lg bg-background/40 border border-border/20 p-2.5 font-mono text-[13px]">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-amber-400/80 font-bold">{item.type}</span>
                        <span className="text-muted-foreground/40">{item.id}</span>
                      </div>
                      <div className="text-muted-foreground/50 truncate">{item.content.slice(0, 60)}…</div>
                      <div className="text-emerald-400/60 mt-1">sha256: {item.hash.slice(0, 16)}…</div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* ── C2SD: Sovereignty Declaration ────────────────────────────────── */}
      <section className="py-10 px-6 border-t border-border/30">
        <div className="max-w-5xl mx-auto space-y-5">
          <div>
            <h2 className="text-2xl font-bold mb-1 flex items-center gap-3">
              <Lock className="w-5 h-5 text-emerald-400" /> C2SD-CR — C2 Sovereignty Declaration
              <InvBadge patent={PATENT_644} />
            </h2>
            <p className="text-sm text-muted-foreground max-w-2xl">
              Annual C2 governance seal. Chains C2LC (link head) + C2SE (epoch head) + C2EV (vault tag)
              + NLSD-CR (codec sovereignty) + GRSD-CR (RTOS sovereignty) into one HMAC-sealed archival receipt.
              One artifact, one check, full posture.
            </p>
          </div>

          <button onClick={doDeclaration} disabled={busy}
            className="flex items-center gap-2 bg-emerald-700 hover:bg-emerald-600 disabled:bg-muted/40 disabled:text-muted-foreground/50 text-white text-xs font-bold rounded-lg px-4 py-2 transition-colors">
            {busy ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
            Issue C2SD-CR Declaration
          </button>

          <AnimatePresence>
            {declaration && (
              <motion.div key="decl" variants={fade} initial="hidden" animate="show"
                className="rounded-xl border border-emerald-400/30 bg-emerald-400/5 p-5 space-y-3">
                <div className="flex items-center gap-2 mb-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span className="text-xs font-bold text-emerald-400">C2SD-CR — Annual C2 Governance Seal</span>
                </div>

                <div className="grid grid-cols-3 gap-3 font-mono">
                  {[
                    { label: 'Epoch Count',  value: declaration.epochCount },
                    { label: 'Packet Count', value: declaration.packetCount },
                    { label: 'Vault Count',  value: declaration.vaultCount },
                  ].map(({ label, value }) => (
                    <div key={label} className="rounded-lg bg-background/40 p-3">
                      <div className="text-[13px] text-muted-foreground/40 uppercase tracking-widest mb-1">{label}</div>
                      <div className="text-sm font-bold text-emerald-300">{value}</div>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <MonoRow label="deploymentId" value={declaration.deploymentId} />
                  <MonoRow label="periodLabel" value={declaration.periodLabel} />
                  <MonoRow label="c2lcHead (link)" value={declaration.c2lcHead.slice(0, 24) + (declaration.c2lcHead.length > 24 ? '…' : '')} color="text-cyan-400/80" />
                  <MonoRow label="c2seHead (epoch)" value={declaration.c2seHead.slice(0, 24) + (declaration.c2seHead.length > 24 ? '…' : '')} color="text-violet-400/80" />
                  <MonoRow label="c2evRoot (vault)" value={declaration.c2evRoot.slice(0, 24) + (declaration.c2evRoot.length > 24 ? '…' : '')} color="text-amber-400/80" />
                  <MonoRow label="nlsdTag (NC2 sov)" value={declaration.nlsdTag} color="text-muted-foreground/50" />
                  <MonoRow label="grsdTag (RTOS sov)" value={declaration.grsdTag} color="text-muted-foreground/50" />
                  <MonoRow label="declarationTag" value={declaration.declarationTag} color="text-emerald-400/90" />
                </div>

                <div className="rounded-lg bg-background/40 border border-emerald-400/20 p-3 font-mono text-[13px] text-emerald-400/70">
                  C2SD-CR binds FAM-C2 + FAM-NL + FAM-GR in one receipt —
                  the governance stack spanning codec, C2 link, and RTOS is a single verifiable posture declaration.
                  Present this tag to any auditor as proof of complete C2 governance for {declaration.periodLabel}.
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* ── Invention cards ──────────────────────────────────────────────── */}
      <section className="py-10 px-6 border-t border-border/30">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold mb-6">FAM-C2 Inventions</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {[
              {
                id: 'C2LC-CR', gp: 'GP-#641', pcm: 'PCM-DXXVIII', patent: PATENT_641,
                icon: Radio, color: 'text-cyan-400', border: 'border-cyan-400/30', bg: 'bg-cyan-400/5',
                title: 'C2 Link Compression',
                desc: 'NC2-LZ77 packet receipts with seqNum chain, prevLinkTag binding, anti-replay, and gap detection. Decoder is gated behind linkTag verification — malformed data cannot reach the decompressor via a replayed packet.',
              },
              {
                id: 'C2SE-CR', gp: 'GP-#642', pcm: 'PCM-DXXIX', patent: PATENT_642,
                icon: Layers, color: 'text-violet-400', border: 'border-violet-400/30', bg: 'bg-violet-400/5',
                title: 'C2 Session Epoch',
                desc: 'Epoch-bounded codec chain for audit-period slicing. Each seal commits firstTag, lastTag, encodeCount, and a keyRotationCommit for air-gap key rotation. 90-day audit via epoch seals, not the full chain.',
              },
              {
                id: 'C2EV-CR', gp: 'GP-#643', pcm: 'PCM-DXXX', patent: PATENT_643,
                icon: Archive, color: 'text-amber-400', border: 'border-amber-400/30', bg: 'bg-amber-400/5',
                title: 'C2 Evidence Vault',
                desc: 'NC2-compressed POAM/OSCAL/CMMC bundle with Merkle rootHash + CRTA vault receipt. Receiver verifies integrity before decompression. 40–65% bandwidth reduction for narrowband tactical C2 links.',
              },
              {
                id: 'C2SD-CR', gp: 'GP-#644', pcm: 'PCM-DXXXI', patent: PATENT_644,
                icon: Lock, color: 'text-emerald-400', border: 'border-emerald-400/30', bg: 'bg-emerald-400/5',
                title: 'C2 Sovereignty Declaration',
                desc: 'Annual seal: C2LC + C2SE + C2EV + NLSD-CR (GP-#640) + GRSD-CR (GP-#632) in one HMAC receipt. Five posture dimensions — link, epoch, vault, codec, RTOS — one artifact, one auditor check.',
              },
            ].map(inv => {
              const Icon = inv.icon;
              return (
                <div key={inv.id} className={`rounded-xl border ${inv.border} ${inv.bg} p-5`}>
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Icon className={`w-4 h-4 ${inv.color}`} />
                      <span className={`font-mono text-xs font-bold ${inv.color}`}>{inv.id}</span>
                    </div>
                    <InvBadge patent={inv.patent} />
                  </div>
                  <div className="font-semibold text-sm mb-1">{inv.title}</div>
                  <div className="font-mono text-[13px] text-muted-foreground/50 mb-2">{inv.gp} · {inv.pcm}</div>
                  <p className="text-xs text-muted-foreground">{inv.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Stack integration diagram ─────────────────────────────────────── */}
      <section className="py-10 px-6 border-t border-border/30">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold mb-6">Full Stack Integration</h2>
          <div className="rounded-xl border border-border/40 bg-card/40 p-5 font-mono text-[13px]">
            <div className="space-y-2">
              {[
                { label: 'FAM-GR · GP-#629–632', tag: 'GRSD-CR', desc: 'GP-RTOS Core — kernel context-switch + memory safety receipts', color: 'text-emerald-400' },
                { label: 'FAM-NL · GP-#637–640', tag: 'NLSD-CR', desc: 'NC2-LZ77 Native Codec — encode/decode receipts + sovereignty', color: 'text-cyan-400' },
                { label: 'FAM-C2 · GP-#641      ', tag: 'C2LC-CR', desc: 'C2 Link Compression — per-packet link receipts, anti-replay', color: 'text-sky-400' },
                { label: 'FAM-C2 · GP-#642      ', tag: 'C2SE-CR', desc: 'C2 Session Epoch — audit-period seals, key rotation', color: 'text-violet-400' },
                { label: 'FAM-C2 · GP-#643      ', tag: 'C2EV-CR', desc: 'C2 Evidence Vault — compressed POAM/OSCAL export', color: 'text-amber-400' },
                { label: 'FAM-C2 · GP-#644      ', tag: 'C2SD-CR', desc: 'C2 Sovereignty Declaration — annual 5-dimension seal', color: 'text-emerald-400' },
              ].map((row, i) => (
                <div key={i} className="flex items-center gap-3 rounded bg-background/30 px-3 py-2">
                  <span className="text-muted-foreground/40 w-36 shrink-0">{row.label}</span>
                  <ArrowRight className="w-3 h-3 text-muted-foreground/30 shrink-0" />
                  <span className={`font-bold w-16 shrink-0 ${row.color}`}>{row.tag}</span>
                  <span className="text-muted-foreground/60">{row.desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Honest scope ─────────────────────────────────────────────────── */}
      <section className="py-10 px-6 border-t border-border/30">
        <div className="max-w-5xl mx-auto">
          <div className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-5">
            <div className="font-mono text-[13px] text-amber-400 uppercase tracking-widest mb-3">Honest Scope</div>
            <div className="grid md:grid-cols-2 gap-x-8 gap-y-2 text-xs text-muted-foreground">
              {[
                ['C2 link simulation', 'This page simulates field → cloud in-browser. A real C2 deployment runs the same nucleusC2Session.ts library on Node.js / Deno at the field unit and the cloud gateway.'],
                ['Anti-replay', 'seqNum + prevLinkTag provides stateless replay detection within a session. Persistent replay window (cross-session) requires a database at the receiver — not included in this demo.'],
                ['Key rotation', 'keyRotationCommit is a derivation anchor — actual key material is never transmitted. Real key ceremonies use out-of-band secure channel or hardware security module.'],
                ['Evidence vault compression', '40–65% on POAM/OSCAL/JSON; less on already-compressed or encrypted data. Honest about incompressible payloads (~0%).'],
                ['NLSD-CR / GRSD-CR in C2SD', 'Demo uses placeholder tags for NLSD and GRSD (shown as "not-yet-issued"). In production, those receipts chain from the live FAM-NL and FAM-GR sessions.'],
                ['Bandwidth', 'Narrowband C2 link savings depend on payload compressibility. Always measure on your actual telemetry before claiming specific gains.'],
              ].map(([k, v]) => (
                <div key={k} className="flex gap-2">
                  <span className="text-amber-400/70 font-semibold shrink-0 w-36">{k}</span>
                  <span>{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Footer nav ─────────────────────────────────────────────────── */}
      <section className="py-10 px-6 border-t border-border/30">
        <div className="max-w-5xl mx-auto flex flex-wrap gap-3">
          {[
            { label: 'Nucleus Native Codec', href: '/nucleus-native-codec', color: 'text-cyan-400 border-cyan-400/30' },
            { label: 'GP-RTOS Core',         href: '/gp-rtos',             color: 'text-emerald-400 border-emerald-400/30' },
            { label: 'Codec Governance',     href: '/nucleus-codec-gov',   color: 'text-violet-400 border-violet-400/30' },
            { label: 'On-Prem Deploy',        href: '/on-prem-deploy',      color: 'text-amber-400 border-amber-400/30' },
            { label: 'Offline Governance',   href: '/offline-governance-proof', color: 'text-muted-foreground border-border/40' },
          ].map(({ label, href, color }) => (
            <a key={label} href={href}
              className={`text-xs font-semibold border rounded px-3 py-1.5 hover:opacity-80 transition-opacity ${color}`}>
              {label} →
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
