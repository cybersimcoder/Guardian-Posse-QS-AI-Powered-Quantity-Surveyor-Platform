// SpiderClaw.tsx
// FAM-SW — SpiderClaw Local Deployment Agent
// GP-#560–#563 · PCM-CCCCXLVII–CCCCL

import { useState, useEffect, useRef, useCallback } from 'react';
import { SpiderClawPaywallGate } from '@/components/SpiderClawPaywallGate';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'wouter';
import { ChevronDown, ChevronUp, Cpu, Shield, Activity, Network, Lock, CheckCircle2, AlertTriangle, ExternalLink, Layers, GitBranch, Radio, Database, Key, Globe, ShieldAlert, Terminal, RefreshCw, Zap } from 'lucide-react';
import { API_BASE } from '@/lib/api';
import { PATENT_560, PATENT_561, PATENT_562, PATENT_563, PATENT_564, PATENT_565, PATENT_566, PATENT_567, PATENT_568, PATENT_748, PATENT_749, PATENT_1255, PATENT_1256, PATENT_1257, PATENT_1258, PATENT_1259, PATENT_1260, PATENT_1261, PATENT_1262, PATENT_1263 } from '@/lib/patent';
import { SpiderClawWorkModal } from '@/components/SpiderClawWorkModal';

const CRIMSON = '#FF3B3B';
const AMBER   = '#FFB800';
const DARK    = '#0a0a0a';

// ── RTOS target nodes on the web ─────────────────────────────────────────────
const WEB_NODES = [
  { id: 'vxworks',   label: 'VxWorks',        angle: 0,   status: 'anchored' },
  { id: 'qnx',       label: 'QNX',            angle: 60,  status: 'anchored' },
  { id: 'freertos',  label: 'FreeRTOS',       angle: 120, status: 'anchored' },
  { id: 'safertos',  label: 'SafeRTOS',       angle: 180, status: 'verifying' },
  { id: 'linux',     label: 'Embedded Linux', angle: 240, status: 'anchored' },
  { id: 'baremetal', label: 'Bare Metal OT',  angle: 300, status: 'lacing' },
];

const RADII = [60, 110, 160];

function toXY(angle: number, r: number) {
  const rad = ((angle - 90) * Math.PI) / 180;
  return { x: 200 + r * Math.cos(rad), y: 200 + r * Math.sin(rad) };
}

// ── Animated SVG Web ──────────────────────────────────────────────────────────
function SpiderWeb({ activeNode }: { activeNode: string | null }) {
  const [pulse, setPulse] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setPulse(p => (p + 1) % 6), 900);
    return () => clearInterval(id);
  }, []);

  return (
    <svg viewBox="0 0 400 400" className="w-full max-w-sm mx-auto select-none" aria-hidden>
      {/* concentric rings */}
      {RADII.map((r, ri) => (
        <motion.polygon
          key={r}
          points={WEB_NODES.map(n => {
            const p = toXY(n.angle, r);
            return `${p.x},${p.y}`;
          }).join(' ')}
          fill="none"
          stroke={ri === 2 ? CRIMSON : AMBER}
          strokeWidth={ri === 2 ? 0.8 : 0.5}
          strokeOpacity={ri === 2 ? 0.5 : 0.25}
          animate={{ strokeOpacity: [ri === 2 ? 0.5 : 0.25, ri === 2 ? 0.85 : 0.45, ri === 2 ? 0.5 : 0.25] }}
          transition={{ duration: 3 + ri, repeat: Infinity, ease: 'easeInOut' }}
        />
      ))}

      {/* radial threads */}
      {WEB_NODES.map((node, i) => {
        const outer = toXY(node.angle, 165);
        const isActive = activeNode === node.id || pulse === i;
        return (
          <motion.line
            key={node.id}
            x1={200} y1={200}
            x2={outer.x} y2={outer.y}
            stroke={isActive ? CRIMSON : AMBER}
            strokeWidth={isActive ? 1.5 : 0.6}
            strokeOpacity={isActive ? 0.9 : 0.35}
            animate={isActive ? {
              strokeOpacity: [0.4, 0.95, 0.4],
              strokeWidth:   [1, 2, 1],
            } : {}}
            transition={{ duration: 0.8, repeat: isActive ? Infinity : 0 }}
          />
        );
      })}

      {/* outer nodes */}
      {WEB_NODES.map((node, ni) => {
        const pos = toXY(node.angle, 167);
        const isActive = activeNode === node.id;
        const color = node.status === 'anchored' ? AMBER
                    : node.status === 'verifying' ? CRIMSON
                    : '#00E5FF';
        return (
          <g key={node.id} transform={`translate(${pos.x},${pos.y})`}>
            {/* pulse ring — scale instead of r animation */}
            <motion.circle
              cx={0} cy={0} r={12}
              fill="none" stroke={color} strokeWidth={0.5}
              strokeOpacity={0.3}
              animate={{ scale: [1, 1.5, 1], opacity: [0.3, 0, 0.3] }}
              transition={{ duration: 2, repeat: Infinity, delay: ni * 0.3 }}
            />
            {/* solid node */}
            <motion.circle
              cx={0} cy={0} r={isActive ? 9 : 6}
              fill={DARK} stroke={color} strokeWidth={1.5}
              animate={isActive ? { scale: [1, 1.3, 1] } : { scale: 1 }}
              transition={{ duration: 0.9, repeat: isActive ? Infinity : 0 }}
            />
          </g>
        );
      })}

      {/* center genesis node */}
      <g transform="translate(200,200)">
        <motion.circle cx={0} cy={0} r={28} fill={DARK} stroke={CRIMSON} strokeWidth={2}
          animate={{ scale: [1, 1.08, 1] }} transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.circle cx={0} cy={0} r={40} fill="none" stroke={CRIMSON} strokeWidth={0.8}
          strokeOpacity={0.3}
          animate={{ scale: [1, 1.25, 1], opacity: [0.3, 0, 0.3] }}
          transition={{ duration: 2.5, repeat: Infinity }}
        />
      </g>
      {/* claw icon — 3 converging lines */}
      {[[-8, -14, -2, 0], [0, -16, 0, 0], [8, -14, 2, 0]].map(([x1,y1,x2,y2], i) => (
        <motion.line key={i}
          x1={200+x1} y1={200+y1} x2={200+x2} y2={200+y2}
          stroke={CRIMSON} strokeWidth={2} strokeLinecap="round"
          animate={{ opacity: [0.7, 1, 0.7] }} transition={{ duration: 1.5, repeat: Infinity, delay: i * 0.2 }}
        />
      ))}
      <motion.line x1={200-8} y1={200} x2={200+8} y2={200}
        stroke={CRIMSON} strokeWidth={1.5} strokeLinecap="round"
        animate={{ opacity: [0.6, 1, 0.6] }} transition={{ duration: 1.5, repeat: Infinity }}
      />
    </svg>
  );
}

// ── PCM inventions ────────────────────────────────────────────────────────────
const INVENTIONS = [
  {
    code:    'SCSL-CR',
    gp:      'GP-#560',
    pcm:     'PCM-CCCCXLVII',
    patent:  PATENT_560,
    title:   'SpiderClaw Site Lace',
    color:   AMBER,
    icon:    Network,
    summary: 'SpiderClaw begins every deployment with a site lace pass — a structured crawl of the local environment that discovers RTOS nodes, OT endpoints, AI inference hosts, and network segments. Each discovered asset is sealed into an SCSL-CR receipt before a single anchor is placed. No anchor may be issued for an asset absent from a committed SCSL-CR receipt, preventing shadow-node insertion.',
    claims: [
      'SCSL.1 — asset discovery binding: each discovered node sealed into chain before deployment',
      'SCSL.2 — topology hash: network segment adjacency map committed at lace time',
      'SCSL.3 — shadow-node prevention: anchor gate verifies asset presence in SCSL-CR',
      'SCSL.4 — re-lace delta: incremental updates produce a diff receipt chained to prior SCSL-CR',
    ],
    standards: 'NIST SP 800-82r3 §6.2 · IEC 62443-2-1 §4.2.3 · CMMC L2 AM.L2-3.1.1 · NERC CIP-005-7 R1',
  },
  {
    code:    'SCAW-CR',
    gp:      'GP-#561',
    pcm:     'PCM-CCCCXLVIII',
    patent:  PATENT_561,
    title:   'SpiderClaw Anchor Web',
    color:   CRIMSON,
    icon:    Lock,
    summary: 'After the site lace, SpiderClaw deploys a governance anchor on each discovered asset. SCAW-CR is the per-node anchor receipt — binding the node to the SpiderClaw genesis web. Every anchor binds the node to the lace root, ensuring no node can report governance receipts that predate its anchor issuance. The web is the set of all live SCAW-CR receipts. A broken anchor is a broken thread, immediately detectable.',
    claims: [
      'SCAW.1 — anchor binding: SCAW[node] chains to SCSL-CR root, preventing pre-anchor forgery',
      'SCAW.2 — RTOS profile seal: scheduler type, task count, and memory map bound at anchor time',
      'SCAW.3 — governance config commit: policy version and receipt cadence locked per node',
      'SCAW.4 — web membership proof: anchor receipt is the membership token for the SpiderClaw web',
    ],
    standards: 'IEC 61508-3 §7.4.10 · NIST SP 800-53r5 SC-3 · DO-178C §6.4 · CMMC L2 SC.L2-3.13.3',
  },
  {
    code:    'SCWV-CR',
    gp:      'GP-#562',
    pcm:     'PCM-CCCCXLIX',
    patent:  PATENT_562,
    title:   'SpiderClaw Web Verify',
    color:   '#00E5FF',
    icon:    Activity,
    summary: 'A governance web that cannot detect its own damage is not a web — it is a snapshot. SCWV-CR is SpiderClaw\'s continuous integrity pass: every anchor is re-challenged at a configured cadence. A node that fails a verify pass produces a broken-thread receipt instead of silence, preserving forensic evidence of when the web first degraded. Re-anchoring on recovery chains back to the SCWV-CR break record.',
    claims: [
      'SCWV.1 — freshness challenge: SCWV-CR binds a per-cycle freshness nonce, defeating replay',
      'SCWV.2 — broken-thread receipt: failed verify produces a sealed gap record, not silence',
      'SCWV.3 — re-anchor delta: recovery SCAW-CR chains back to the originating SCWV-CR break',
      'SCWV.4 — web health score: aggregate SCWV-CR pass rate is the live onsite posture metric',
    ],
    standards: 'NERC CIP-007-6 R3 · IEC 62443-3-3 SR 3.3 · NIST SP 800-137 §2.5 · 10 CFR 73.54 §(c)(4)',
  },
  {
    code:    'SCGN-CR',
    gp:      'GP-#563',
    pcm:     'PCM-CCCCL',
    patent:  PATENT_563,
    title:   'SpiderClaw Genesis Node',
    color:   '#8B5CF6',
    icon:    Shield,
    summary: 'The genesis node is the center of the SpiderClaw web — the master root receipt that cryptographically aggregates all SCAW-CR anchors and the SCSL-CR lace root into a single tamper-evident governance genesis. The genesis node is the artifact submitted to AIGoverner^RTOS as the local deployment attestation. All downstream governance receipts — TSOV-CR, ISRI-CR, MSOV-CR — anchor to SCGN-CR, making SpiderClaw the root of the entire onsite AIGoverner^RTOS chain.',
    claims: [
      'SCGN.1 — aggregate binding: SCGN-CR commits all SCAW-CR anchors in a Merkle fold',
      'SCGN.2 — lace-root binding: SCSL-CR topology root embedded in genesis, preventing topology swap',
      'SCGN.3 — AIGoverner^RTOS bridge: SCGN-CR is the designated SpiderClaw → QGOV-CR link',
      'SCGN.4 — deployment attestation: SCGN-CR is the artifact submitted for onsite certification',
    ],
    standards: 'NIST SP 800-155 · IEC 62443-2-3 §8 · CMMC L2 CA.L2-3.12.4 · DoD 8500.01 §3.4',
  },
  {
    code:    'SCPG-CR',
    gp:      'GP-#748',
    pcm:     'PCM-DCXXXV',
    patent:  PATENT_748,
    title:   'SpiderClaw Policy Gate Receipt',
    color:   AMBER,
    icon:    CheckCircle2,
    summary: 'SpiderClaw governance actions — anchor issuances, verify passes, genesis aggregations — are authorized by policy, but the policy decision authorizing each action is not committed in the chain alongside the governance event. The active policy version is implicit in the SpiderClaw configuration, not chained. SCPG-CR seals the policy evaluation result for each governance action: policyId, policyVersion, inputHash, evaluationResult (PERMIT/DENY/QUARANTINE), and affectedNodeId. Every SCWV-CR verify pass and SCAW-CR anchor issuance references the authorizing SCPG-CR — a governance action without a preceding policy gate receipt is chain-detectable.',
    claims: [
      'SCPG.1 — policy-version binding: policyVersion committed — a governance action authorized under an old policy cannot advance the chain under a newer policy without a new SCPG-CR',
      'SCPG.2 — result-binding: DENY and QUARANTINE produce receipted refusals, not silence — unauthorized governance requests are chain-positive events',
      'SCPG.3 — SCWV-CR reference: web verify passes reference scpgTag — verify pass without policy gate authorization is chain-detectable',
      'SCPG.4 — audit-derivation: the set of DENY/QUARANTINE SCPG-CR receipts is the auditable record of rejected governance requests — no separate policy audit log required',
    ],
    standards: 'NIST SP 800-162 ABAC · IEC 62443-3-3 SR 2.1 · CMMC L2 AC.L2-3.1.2 · NERC CIP-007-6 R5',
  },
  {
    code:    'SCDR-CR',
    gp:      'GP-#749',
    pcm:     'PCM-DCXXXVI',
    patent:  PATENT_749,
    title:   'SpiderClaw Drift Report Receipt',
    color:   CRIMSON,
    icon:    AlertTriangle,
    summary: 'SCWV-CR broken-thread receipts detect that drift occurred but commit only that the anchor challenge failed — not the specific nature of the configuration change. An auditor sees a broken thread but cannot determine from the chain whether it was a firmware update, a new process, a network change, or a hardware modification. SCDR-CR seals configuration drift details: nodeId, driftType (CONFIG_CHANGE/FIRMWARE_UPDATE/NEW_PROCESS/NETWORK_CHANGE), driftSeverity (LOW/MEDIUM/HIGH/CRITICAL), observedHash, and committedHash (from the SCAW-CR anchor). SCWV-CR broken-thread events reference scdrTag — the exact nature of every drift event is chain-provable without re-querying the node.',
    claims: [
      'SCDR.1 — drift-type binding: driftType committed — a firmware update and a configuration change are distinct chain events with different investigation implications',
      'SCDR.2 — hash-delta: observedHash and committedHash both committed — the exact nature of the drift is chain-provable without re-querying the node',
      'SCDR.3 — SCWV-CR reference: broken-thread receipts reference scdrTag — drift without a sealed drift report is a non-specific break; auditors cannot characterize the deviation',
      'SCDR.4 — resolution-chain: re-anchor SCAW-CR after CRITICAL SCDR-CR references the drift receipt — unresolved CRITICAL drift has no re-anchor in the chain',
    ],
    standards: 'NIST SP 800-128 configuration change management · IEC 62443-2-3 patch management · NERC CIP-010-4 configuration monitoring · CMMC L2 CM.L2-3.4.3',
  },
];

// ── Scalability inventions ────────────────────────────────────────────────────
const SCALE_INVENTIONS = [
  {
    code:    'SCBT-CR',
    gp:      'GP-#564',
    pcm:     'PCM-CCCCLI',
    patent:  PATENT_564,
    title:   'Batch Aggregation Root',
    color:   '#00E5FF',
    icon:    Layers,
    summary: 'Instead of forwarding N individual CRTA receipts to Nucleus (one per field node), SpiderClaw collects receipts over a configurable window, computes a local Merkle root across the batch, and pushes a single SCBT-CR aggregated receipt. Each leaf CRTA receipt carries a Merkle path proving membership in the published root — verifiable offline. Nucleus traffic is O(1) per SpiderClaw instance regardless of fleet size.',
    claims: [
      'SCBT.1 — batch Merkle root: SCBT-CR = Merkle(CRTA[n1]…CRTA[nK]) over window W',
      'SCBT.2 — inclusion proof: each leaf CRTA carries a Merkle path proving membership in SCBT-CR',
      'SCBT.3 — window binding: SCBT-CR binds window start/end timestamps, preventing epoch confusion',
      'SCBT.4 — O(1) Nucleus traffic: one push per window regardless of K (fleet-size independence)',
    ],
    standards: 'NIST SP 800-53r5 AU-9 · IEC 62443-3-3 SR 3.3 · CMMC L2 AU.L2-3.3.1',
  },
  {
    code:    'SCHB-CR',
    gp:      'GP-#565',
    pcm:     'PCM-CCCCLII',
    patent:  PATENT_565,
    title:   'Adaptive Heartbeat Compression',
    color:   '#4ade80',
    icon:    Activity,
    summary: 'SpiderClaw multiplexes all local node liveness signals into a single differential envelope — sending only changed fields per node. Stable nodes contribute zero bytes beyond their nodeId token. Heartbeat interval adapts per node: anomalous nodes get sub-5s polling; healthy nodes back off to 5 minutes. Total heartbeat traffic to Nucleus is O(1 + changed_fields) per window instead of O(N×F).',
    claims: [
      'SCHB.1 — multiplexed envelope: one HTTP call carries all N node liveness diffs',
      'SCHB.2 — delta encoding: only changed fields transmitted; unchanged nodes = nodeId token only',
      'SCHB.3 — adaptive cadence: per-node interval scales with anomaly score from SCWV-CR health',
      'SCHB.4 — compressed traffic: O(1 + changed_fields) per window, not O(N×F)',
    ],
    standards: 'NIST SP 800-137 §2.5 · IEC 61508-2 §7.4.7 · NERC CIP-007-6 R3',
  },
  {
    code:    'SCRL-CR',
    gp:      'GP-#566',
    pcm:     'PCM-CCCCLIII',
    patent:  PATENT_566,
    title:   'Gossip Mesh (Lateral Relay)',
    color:   '#a78bfa',
    icon:    GitBranch,
    summary: 'Multiple SpiderClaw instances — one per OT zone or facility — peer directly with each other via a signed gossip protocol. Topology diffs and node liveness propagate laterally, without routing through Nucleus. Each gossip message is an SCRL-CR receipt signed by the originating SpiderClaw. Cross-zone compliance receipts still flow to Nucleus; Nucleus becomes a compliance ledger, not a real-time coordination hub.',
    claims: [
      'SCRL.1 — signed gossip: each peer message is an SCRL-CR receipt bound to originating SpiderClaw',
      'SCRL.2 — diff propagation: only topology deltas gossip, not full state replicas',
      'SCRL.3 — Nucleus isolation: compliance receipts route to Nucleus; liveness gossips laterally',
      'SCRL.4 — partition tolerance: SpiderClaw continues local governance during Nucleus unavailability',
    ],
    standards: 'NIST SP 800-82r3 §5.2 · IEC 62443-3-2 §4.5 · NERC CIP-005-7 R1.5',
  },
  {
    code:    'SCCH-CR',
    gp:      'GP-#567',
    pcm:     'PCM-CCCCLIV',
    patent:  PATENT_567,
    title:   'Edge Read Replica',
    color:   AMBER,
    icon:    Database,
    summary: 'SpiderClaw maintains a signed local cache of topology and chain state, serving read queries from OtCOMPLY dashboards and local tools without touching Nucleus. Cache snapshots are sealed with an SCCH-CR receipt bearing a bounded staleness parameter (default 60s). Any query answered from cache includes the SCCH-CR receipt in the response header — staleness bound is auditable, not implied.',
    claims: [
      'SCCH.1 — signed cache snapshot: SCCH-CR binds snapshot timestamp and content hash',
      'SCCH.2 — bounded staleness: staleness window is a governance parameter, not a runtime guess',
      'SCCH.3 — receipt-in-header: cache responses carry SCCH-CR receipt for downstream audit',
      'SCCH.4 — Nucleus read offload: topology/chain reads served locally; Nucleus receives writes only',
    ],
    standards: 'NIST SP 800-53r5 SI-12 · IEC 62443-2-1 §4.3.3 · CMMC L2 SI.L2-3.14.1',
  },
  {
    code:    'SCPV-CR',
    gp:      'GP-#568',
    pcm:     'PCM-CCCCLV',
    patent:  PATENT_568,
    title:   'Zero-Trust Node Provisioning',
    color:   CRIMSON,
    icon:    Key,
    summary: 'When a new encoder or decoder VPS spins up (auto-scale event), it calls SpiderClaw\'s local provisioning endpoint instead of Nucleus. SpiderClaw issues a short-lived node credential (24h TTL) bound to the node\'s platform ID, deployment zone, and current SCGN-CR genesis root. Nucleus verifies the signature on first receipt — no synchronous Nucleus round-trip needed per boot. Provisioning throughput is bounded by SpiderClaw capacity, not Nucleus latency.',
    claims: [
      'SCPV.1 — local issuance: SpiderClaw signs node credentials without a Nucleus round-trip',
      'SCPV.2 — genesis binding: credential binds to current SCGN-CR root, preventing zone confusion',
      'SCPV.3 — TTL enforcement: credential expiry is cryptographically bound; renewal requires re-provisioning',
      'SCPV.4 — auto-scale support: provisioning throughput O(SpiderClaw capacity), not O(Nucleus latency)',
    ],
    standards: 'NIST SP 800-207 (Zero Trust) · IEC 62443-3-3 SR 1.1 · CMMC L2 IA.L2-3.5.3 · FIPS 201-3',
  },
];

// ── FAM-SC2 Cross-Platform Sovereignty inventions ─────────────────────────────
const SC2_INVENTIONS = [
  { code: 'SC2PX-CR', gp: 'GP-#1255', pcm: 'PCM-DCXLII',  patent: PATENT_1255, color: '#00E5FF', icon: Globe,         title: 'Cross-Platform API Provenance',      standard: 'NIST SP 800-53 SC-8 · SOC2 CC6.1',          desc: 'Every cross-platform API handshake sealed as SC2PX-CR — originating platform, target, schema version, and handshake timestamp bound in SHA-256. SpiderClaw V2 never assumes a healthy connection; it proves one.' },
  { code: 'SC2ER-CR', gp: 'GP-#1256', pcm: 'PCM-DCXLIII', patent: PATENT_1256, color: '#F97316', icon: AlertTriangle,  title: 'Documented Error Covenant',          standard: 'NIST SP 800-53 SI-2 · IEC 62443-2-4',           desc: 'Every error — HTTP 4xx, schema violation, timeout, assertion failure — is sealed as SC2ER-CR before any fix is attempted. An error that is not documented cannot be claimed as fixed.' },
  { code: 'SC2FX-CR', gp: 'GP-#1257', pcm: 'PCM-DCXLIV',  patent: PATENT_1257, color: '#34D399', icon: CheckCircle2,  title: 'Chain-Evidenced Fix Receipt',        standard: 'CMMC L2 SI.L2-3.14.3 · IEC 62443-2-3',          desc: 'After each SC2ER-CR is sealed, the fix is sealed as SC2FX-CR — binding the original error hash, fix description, committer attestation, and post-fix verification. Silent corrections do not exist.' },
  { code: 'SC2OF-CR', gp: 'GP-#1258', pcm: 'PCM-DCXLV',   patent: PATENT_1258, color: '#A78BFA', icon: Shield,        title: 'Offline Governance Continuity',      standard: 'CMMC L2 SC.L2-3.13.9 · NIST SP 800-82r3',       desc: 'Governance persists in fully air-gapped deployments. SC2OF-CR seals the last-known-good posture before going offline and the reconciliation proof on reconnect. Offline is a sealed epoch — not a gap.' },
  { code: 'SC2VG-CR', gp: 'GP-#1259', pcm: 'PCM-DCXLVI',  patent: PATENT_1259, color: '#F59E0B', icon: Layers,        title: 'VeriGate Trade Bridge Receipt',      standard: 'SEC 15c3-5 · Reg SCI · FAM-SC2',                desc: 'Every trade decision through SpiderClaw V2 produces SC2VG-CR binding trade ID, 3-agent consensus hash, risk gate result, and the VeriGate chain anchor. Trade governance is cryptographically re-derived — not reported.' },
  { code: 'SC2AG-CR', gp: 'GP-#1260', pcm: 'PCM-DCXLVII', patent: PATENT_1260, color: '#D946EF', icon: Cpu,           title: 'Cross-Platform Agent Attestation',   standard: 'NIST AI RMF GOVERN 1.7 · EO 14110 §4.2',        desc: 'Cross-platform AI agent attestations sealed as SC2AG-CR — each agent decision on each partner platform witnessed by the GP AI Governer hive mind. Agent alignment is a cross-platform cryptographic invariant.' },
  { code: 'SC2TG-CR', gp: 'GP-#1261', pcm: 'PCM-DCXLVIII',patent: PATENT_1261, color: '#22D3EE', icon: Activity,      title: 'Trade Governance Receipt',           standard: 'FINRA 4370 · NIST SP 800-171 · FAM-VTG',        desc: 'Every trade decision sealed — signal score, strategy ID, risk gate pass/fail, agent consensus — produces SC2TG-CR. A trade that cannot produce its receipt is flagged before execution.' },
  { code: 'SC2QP-CR', gp: 'GP-#1262', pcm: 'PCM-DCXLIX',  patent: PATENT_1262, color: '#FB7185', icon: Lock,          title: 'Post-Quantum Platform Handshake',    standard: 'NIST FIPS 203/204/205 · NSA CNSA 2.0',          desc: 'Post-quantum cryptographic protection across all SpiderClaw V2 platform connections. SC2QP-CR seals the PQC handshake parameters, algorithm suite, and key encapsulation for every inter-platform API call.' },
  { code: 'SC2SD-CR', gp: 'GP-#1263', pcm: 'PCM-DCL',     patent: PATENT_1263, color: '#00E5FF', icon: GitBranch,     title: 'V2 Sovereign Root Disclosure',       standard: 'FAM-SC2 Full Chain · GP-#1255–#1263',            desc: 'bridgeHash = sha256(SC2PX ∥ SC2ER ∥ SC2FX ∥ SC2OF ∥ SC2VG ∥ SC2AG ∥ SC2TG ∥ SC2QP ∥ epoch). One sovereign root for the entire SpiderClaw V2 cross-platform posture per epoch.' },
] as const;

// ── SC2 Error→Fix Feed ────────────────────────────────────────────────────────
const ERROR_EVENTS_DATA = [
  { platform: 'Verified Legal AI',         type: 'HTTP 4xx',    detail: 'Schema version mismatch',       fixMs: 12 },
  { platform: 'Guardian Posse Grid / PCM^RTOS',  type: 'Timeout',     detail: 'Codec handshake 5000ms',        fixMs: 8  },
  { platform: 'Guardian QS',               type: 'Assert fail', detail: 'Receipt chain gap detected',    fixMs: 3  },
  { platform: 'Velocity Capital Growth',   type: 'Schema',      detail: 'VG2 verdict field absent',      fixMs: 15 },
  { platform: 'Kojie AI Tools',            type: 'Auth',        detail: 'HMAC-SHA256 mismatch',          fixMs: 6  },
];

function ErrorFixFeed() {
  const [items, setItems] = useState<{ id: number; ev: typeof ERROR_EVENTS_DATA[0]; fixed: boolean }[]>([]);
  const [count, setCount] = useState(0);
  useEffect(() => {
    const tick = setInterval(() => {
      const ev = ERROR_EVENTS_DATA[Math.floor(Math.random() * ERROR_EVENTS_DATA.length)];
      const id = Date.now();
      setItems(prev => [{ id, ev, fixed: false }, ...prev].slice(0, 8));
      setCount(c => c + 1);
      setTimeout(() => setItems(prev => prev.map(i => i.id === id ? { ...i, fixed: true } : i)), ev.fixMs * 80 + 300);
    }, 2400);
    return () => clearInterval(tick);
  }, []);
  return (
    <div className="rounded-xl border border-zinc-800 overflow-hidden">
      <div className="px-4 py-2.5 border-b border-zinc-800 flex items-center justify-between bg-zinc-950/80">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-orange-400 animate-pulse" />
          <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-orange-400">SC2 Error→Fix Feed · live sim</span>
        </div>
        <span className="text-[10px] font-mono text-zinc-500">{count} sealed</span>
      </div>
      <div className="h-48 overflow-y-auto p-3 space-y-1.5 bg-[#060509]">
        {items.length === 0 && <div className="text-[11px] font-mono text-zinc-600 pt-2">Monitoring cross-platform API calls…</div>}
        {items.map(({ id, ev, fixed }) => (
          <motion.div key={id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-2 text-[11px] font-mono">
            <span className="text-orange-500/70 shrink-0">SC2ER-CR</span>
            <span className="text-zinc-600 shrink-0">→</span>
            <span className="text-zinc-400 truncate flex-1">{ev.platform}: {ev.detail}</span>
            {fixed
              ? <span className="shrink-0 text-emerald-400 font-bold">✔ SC2FX-CR</span>
              : <span className="shrink-0 text-orange-400/60">sealing…</span>
            }
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ── Platform Status ───────────────────────────────────────────────────────────
const PLATFORMS_SC2 = [
  { name: 'Guardian Posse Grid / PCM^RTOS',  receipt: 'SC2PX-CR', color: '#34D399', uptime: '100%',   status: 'live'      },
  { name: 'Guardian QS Platform',       receipt: 'SC2PX-CR', color: '#A78BFA', uptime: '99.99%', status: 'live'      },
  { name: 'Verified Legal AI',           receipt: 'SC2PX-CR', color: '#D946EF', uptime: '99.95%', status: 'live'      },
  { name: 'Velocity Capital Growth',     receipt: 'SC2VG-CR', color: '#F59E0B', uptime: '99.97%', status: 'live'      },
  { name: 'Kojie AI Tools',              receipt: 'SC2PX-CR', color: '#FB7185', uptime: '99.98%', status: 'live'      },
  { name: 'Offline / Air-Gap Node',      receipt: 'SC2OF-CR', color: '#818CF8', uptime: '—',      status: 'sealed'    },
];

function PlatformStatusSC2() {
  return (
    <div className="rounded-xl border border-zinc-800 overflow-hidden">
      <div className="px-4 py-2.5 border-b border-zinc-800 flex items-center gap-2 bg-zinc-950/80">
        <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
        <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-cyan-400">Platform Status · SC2PX-CR handshakes</span>
      </div>
      <div className="p-3 space-y-2 bg-[#060509]">
        {PLATFORMS_SC2.map(p => (
          <div key={p.name} className="flex items-center gap-3">
            <div className="w-1.5 h-1.5 rounded-full shrink-0 animate-pulse" style={{ backgroundColor: p.color }} />
            <div className="flex-1 min-w-0">
              <div className="text-[11px] font-mono text-zinc-300 truncate">{p.name}</div>
              <div className="text-[9px] font-mono text-zinc-600">{p.receipt}</div>
            </div>
            <div className="text-[10px] font-mono text-zinc-500 shrink-0">{p.uptime}</div>
            <div className="shrink-0 text-[9px] font-mono px-1.5 py-0.5 rounded-full border"
              style={{ borderColor: `${p.color}40`, color: p.color, background: `${p.color}10` }}>
              {p.status === 'sealed' ? 'sealed epoch' : 'live'}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Batch aggregation demo ─────────────────────────────────────────────────────
interface BatchState {
  phase: 'idle' | 'collecting' | 'aggregating' | 'pushing' | 'done';
  nodes: { id: string; label: string; receipt: string | null }[];
  merkleRoot: string | null;
  log: string[];
  nucleusCalls: number;
  naiveCalls: number;
}

const BATCH_NODES = [
  { id: 'enc-01', label: 'OtCOMPLY-VPS-01 (encoder)' },
  { id: 'enc-02', label: 'OtCOMPLY-VPS-02 (encoder)' },
  { id: 'dec-01', label: 'GPCyber-VPS-01 (decoder)' },
  { id: 'dec-02', label: 'GPCyber-VPS-02 (decoder)' },
  { id: 'dec-03', label: 'GPCyber-VPS-03 (decoder)' },
  { id: 'enc-03', label: 'OtCOMPLY-VPS-03 (encoder)' },
];

const BATCH_INITIAL: BatchState = {
  phase: 'idle',
  nodes: BATCH_NODES.map(n => ({ ...n, receipt: null })),
  merkleRoot: null,
  log: [],
  nucleusCalls: 0,
  naiveCalls: 0,
};

// ── Live demo ─────────────────────────────────────────────────────────────────
type PhaseKey = 'idle' | 'lacing' | 'anchoring' | 'verifying' | 'genesis';

interface DemoState {
  phase: PhaseKey;
  log: string[];
  nodes: { id: string; status: 'pending' | 'laced' | 'anchored' | 'verified' }[];
  genesis: string | null;
}

const INITIAL: DemoState = {
  phase: 'idle',
  log: [],
  nodes: WEB_NODES.map(n => ({ id: n.id, status: 'pending' })),
  genesis: null,
};

async function hmac(prev: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new Uint8Array(32), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const buf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(prev + data));
  return Array.from(new Uint8Array(buf)).map(v => v.toString(16).padStart(2, '0')).join('').slice(0, 12);
}

// ── Pen Testing Nodes panel — live SpiderClaw C2 bridge feed ─────────────────

interface PtFinding {
  findingId:    string;
  engagementId: string;
  title:        string;
  severity:     string;
  sourceDevice: string;
  cveId?:       string;
  cweId?:       string;
  cvssScore?:   string;
  vgptCrTag:    string;
  receivedAt:   string;
}

interface PtHkat {
  deviceType:  string;
  usbVid:      string;
  usbPid:      string;
  attachedAt:  string;
  hkatCrTag:   string;
}

interface PtNode {
  nodeId:      string;
  platform:    string;
  hostname?:   string;
  ipAddress?:  string;
  hak5Devices: string[];
  online:      boolean;
  pendingCmds: number;
  lastSeen:    string;
}

const SEV_COLOR: Record<string, string> = {
  critical: '#FF3B3B', high: '#FF8800', medium: '#FFB800',
  low: '#22C55E', info: '#94A3B8',
};

export function PentestNodesPanel() {
  const [findings,   setFindings]   = useState<PtFinding[]>([]);
  const [hkat,       setHkat]       = useState<PtHkat[]>([]);
  const [nodes,      setNodes]      = useState<PtNode[]>([]);
  const [loading,    setLoading]    = useState(false);
  const [lastUpdate, setLastUpdate] = useState<string | null>(null);
  const [bridgeUp,   setBridgeUp]   = useState<boolean | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('pentest_api_key') ?? '');
  const readEpoch = useRef(0);

  // Dispatch form
  const [selNode,  setSelNode]   = useState('');
  const [engId,    setEngId]     = useState('');
  const [cmd,      setCmd]       = useState('status_check');
  const [dBy,      setDBy]       = useState('spiderclaw-operator');
  const [sending,  setSending]   = useState(false);
  const [sendResult, setSendResult] = useState<string | null>(null);
  const [campaignId, setCampaignId] = useState('');
  const [targetHostname, setTargetHostname] = useState('');

  const CMDS = ['status_check','arp_harvest','ping_host','wifi_scan','l2_harvest','hak5_status','nmap_scan','pcap_start','pcap_stop','sharkjack_capture','bunny_run','create_engagement','loot_sync'];

  const fetchAll = useCallback(async () => {
    const epoch = ++readEpoch.current;
    setBridgeUp(null); setNodes([]); setFindings([]); setHkat([]); setLastUpdate(null);
    if (!apiKey) { setReadError('Assessment credential required. Browser sign-in is not assessment authority. Sovereign Pi 1 enrollment is a separate owner-scoped source.'); return; }
    setLoading(true);
    try {
      const options = { headers: { Authorization: `Bearer ${apiKey}` }, cache: 'no-store' as const,
        signal: AbortSignal.timeout(12_000) };
      const [fr, nr] = await Promise.all([
        fetch(`${API_BASE}nucleus/c2/pentest/findings?limit=30`, options),
        fetch(`${API_BASE}nucleus/c2/pentest/nodes`, options),
      ]);
      if (epoch !== readEpoch.current) return;
      if (!fr.ok || !nr.ok) {
        const status = !fr.ok ? fr.status : nr.status;
        throw new Error(status === 401 || status === 403
          ? 'Bridge authorization rejected. Check the existing commissioned pentest credential; do not re-enroll Pi 1.'
          : `Bridge read unavailable (HTTP ${status}). Check Hub configuration, registration and database, then retry.`);
      }
      if (fr.ok) {
        const d = await fr.json() as { findings?: PtFinding[]; hkatEvents?: PtHkat[]; bridge?: { nodeGetterRegistered?: boolean; dispatchRegistered?: boolean } };
        if (epoch !== readEpoch.current) return;
        if (!Array.isArray(d.findings) || !Array.isArray(d.hkatEvents) || !d.bridge) throw new Error('Invalid findings response.');
        setFindings(d.findings);
        setHkat(d.hkatEvents);
        setBridgeUp(d.bridge.nodeGetterRegistered === true && d.bridge.dispatchRegistered === true);
      }
      if (nr.ok) {
        const d = await nr.json() as { nodes?: PtNode[] };
        if (epoch !== readEpoch.current) return;
        if (!Array.isArray(d.nodes)) throw new Error('Invalid registry response.');
        setNodes(d.nodes);
        setSelNode(previous => previous || d.nodes?.[0]?.nodeId || '');
      }
      setReadError(null);
      setLastUpdate(new Date().toLocaleTimeString());
    } catch (error) {
      if (epoch === readEpoch.current) { setBridgeUp(null); setReadError(error instanceof Error ? error.message : 'Bridge transport failed; retry.'); }
    }
    finally { if (epoch === readEpoch.current) setLoading(false); }
  }, [apiKey]);

  useEffect(() => {
    void fetchAll();
    const id = setInterval(() => void fetchAll(), 10_000);
    return () => { clearInterval(id); readEpoch.current++; };
  }, [fetchAll]);

  const dispatch = async () => {
    if (!selNode || !engId || !campaignId || !targetHostname || !apiKey) return;
    setSending(true); setSendResult(null);
    // Read the PENTEST_API_KEY from localStorage — shared with PentestHub session
    const pentestKey = apiKey;
    try {
      const r = await fetch(`${API_BASE}nucleus/c2/pentest/dispatch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(pentestKey ? { Authorization: `Bearer ${pentestKey}` } : {}),
        },
        body: JSON.stringify({ nodeId: selNode, engagementId: engId, command: cmd, dispatchedBy: dBy, campaignId, targetHostname }),
      });
      const d = await r.json() as { ok?: boolean; cmdId?: string; error?: string };
      setSendResult(d.ok ? `✓ Queued — ${d.cmdId ?? ''}` : `✗ ${d.error ?? 'Failed'}`);
      void fetchAll();
    } catch (e) {
      setSendResult(`✗ ${e instanceof Error ? e.message : 'Network error'}`);
    } finally { setSending(false); }
  };

  return (
    <section id="pentest-c2" className="py-12 px-6" style={{ background: 'linear-gradient(180deg, #04030a 0%, #060509 100%)' }}>
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="flex items-end justify-between mb-6 flex-wrap gap-3">
          <div>
            <div className="text-[10px] font-mono font-bold uppercase tracking-widest mb-1.5" style={{ color: CRIMSON }}>
              FAM-PTP · VGPT-CR + HKAT-CR Bridge
            </div>
            <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <ShieldAlert className="w-5 h-5" style={{ color: CRIMSON }} />
              Pen Testing Nodes — SpiderClaw C2
            </h2>
            <p className="text-sm text-zinc-400 mt-1">
              Authorized assessment registry. Not Sovereign Pi 1 signed enrollment; registration does not prove physical reporting.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {bridgeUp !== null && (
              <div className="flex items-center gap-1.5 text-[10px] font-mono px-2 py-1 rounded border"
                style={{ borderColor: bridgeUp ? '#22C55E44' : '#FF3B3B44', color: bridgeUp ? '#22C55E' : '#FF3B3B' }}>
                <span className={`w-1.5 h-1.5 rounded-full ${bridgeUp ? 'bg-emerald-400 animate-pulse' : 'bg-red-500'}`} />
                {bridgeUp ? 'HANDLERS REGISTERED' : 'BRIDGE UNAVAILABLE'}
              </div>
            )}
            {lastUpdate && <span className="text-[10px] font-mono text-zinc-600">updated {lastUpdate}</span>}
            <button onClick={() => void fetchAll()}
              className={`p-1.5 rounded border border-zinc-800 text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 transition-colors ${loading ? 'animate-spin' : ''}`}>
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <label className="block text-xs mb-3">Existing commissioned assessment credential
          <input type="password" value={apiKey} autoComplete="off" className="block border bg-zinc-900 p-2"
            onChange={event => { const key = event.target.value; setApiKey(key);
              if (key) localStorage.setItem('pentest_api_key', key); else localStorage.removeItem('pentest_api_key'); }} />
        </label>
        {readError && <p role="alert" className="text-amber-300 text-sm mb-4">{readError}</p>}
        <p className="text-xs text-zinc-400 mb-4">Findings are process-local and reset after restart. Use the existing Mac Hub owner-scoped fleet for Pi 1; no identity or cloud enrollment is adopted here.</p>

        <div className="grid lg:grid-cols-3 gap-5">

          {/* LEFT — Node roster + dispatch */}
          <div className="space-y-4">
            {/* Node roster */}
            <div className="rounded-xl border border-zinc-800/60 bg-zinc-950/60 p-4">
              <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-zinc-500 mb-3 flex items-center gap-1.5">
                <Radio className="w-3 h-3" /> Registered Nodes
                <span className="ml-auto text-zinc-600">{readError || !lastUpdate ? 'Unknown' : `${nodes.length} total`}</span>
              </div>
              {nodes.length === 0 ? (
                <p className="text-zinc-600 text-xs text-center py-4">
                  {readError || !lastUpdate ? 'No current authorized registry read.' : 'No assessment nodes in this authorized registry. This is not evidence that Pi 1 enrollment is absent.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {nodes.map(n => (
                    <div key={n.nodeId}
                      onClick={() => setSelNode(n.nodeId)}
                      className={`rounded-lg border p-2.5 cursor-pointer transition-all ${selNode === n.nodeId ? 'border-rose-700/50 bg-rose-950/10' : 'border-zinc-800/40 bg-zinc-900/20 hover:bg-zinc-900/40'}`}>
                      <div className="flex items-center gap-1.5 mb-1">
                        <Cpu className="w-3 h-3 text-rose-400 shrink-0" />
                        <span className="text-xs font-bold text-zinc-100 truncate">{n.nodeId}</span>
                        <span className={`ml-auto w-1.5 h-1.5 rounded-full shrink-0 ${n.online ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-600'}`} />
                      </div>
                      <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-500">
                        <span className="capitalize">{n.platform}</span>
                        {n.pendingCmds > 0 && (
                          <span className="text-amber-400 border border-amber-800/40 rounded px-1">{n.pendingCmds} pending</span>
                        )}
                        {n.hak5Devices.length > 0 && (
                          <span className="text-rose-400">{n.hak5Devices.length} HAK5</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* C2 Dispatch */}
            <div className="rounded-xl border border-violet-900/40 bg-violet-950/10 p-4">
              <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-violet-400 mb-3 flex items-center gap-1.5">
                <Terminal className="w-3 h-3" /> SpiderClaw Dispatch
              </div>
              <div className="space-y-2">
                <input aria-label="Approved campaign ID" value={campaignId} onChange={e => setCampaignId(e.target.value)}
                  placeholder="Existing approved campaign ID" className="w-full bg-zinc-900 border p-2 text-xs" />
                <input aria-label="Authorized target hostname" value={targetHostname} onChange={e => setTargetHostname(e.target.value)}
                  placeholder="Exact authorized target hostname" className="w-full bg-zinc-900 border p-2 text-xs" />
                <p className="text-xs text-amber-300">A current approved campaign, exact target and assessment node membership are required. Telemetry is not command authority.</p>
                <input value={engId} onChange={e => setEngId(e.target.value)}
                  placeholder="Engagement ID (e.g. ENG-001)"
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs font-mono text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-violet-600" />
                <select value={cmd} onChange={e => setCmd(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs font-mono text-zinc-200 focus:outline-none focus:border-violet-600">
                  {CMDS.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                <input value={dBy} onChange={e => setDBy(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs font-mono text-zinc-200 focus:outline-none focus:border-violet-600" />
                <button onClick={() => void dispatch()}
                  disabled={sending || !selNode || !engId || !campaignId || !targetHostname || !apiKey}
                  className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-violet-700 hover:bg-violet-600 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors">
                  <Zap className="w-3 h-3" />
                  {sending ? 'Sending…' : `Dispatch → ${selNode || 'select a node'}`}
                </button>
                {sendResult && (
                  <div className={`text-[10px] font-mono px-2 py-1.5 rounded border ${sendResult.startsWith('✓') ? 'text-emerald-400 border-emerald-800/40 bg-emerald-950/20' : 'text-red-400 border-red-800/40 bg-red-950/20'}`}>
                    {sendResult}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT — Findings feed + HAK5 events */}
          <div className="lg:col-span-2 space-y-4">
            {/* Findings feed */}
            <div className="rounded-xl border border-zinc-800/60 bg-zinc-950/60 p-4">
              <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-zinc-500 mb-3 flex items-center gap-1.5">
                <ShieldAlert className="w-3 h-3" style={{ color: CRIMSON }} />
                <span style={{ color: CRIMSON }}>VGPT-CR</span> Finding Feed
                <span className="ml-auto text-zinc-600">{findings.length} events</span>
              </div>
              {findings.length === 0 ? (
                <div className="py-8 text-center">
                  <Database className="w-6 h-6 text-zinc-700 mx-auto mb-2" />
                  <p className="text-zinc-600 text-xs">No findings yet</p>
                  <p className="text-zinc-700 text-[10px] mt-1">POST /api/pentest-pi/findings/ingest on a Pi node to feed this panel</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {findings.map(f => (
                    <div key={f.findingId}
                      className="rounded-lg border border-zinc-800/40 bg-zinc-900/30 p-3">
                      <div className="flex items-start gap-2">
                        <div className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0"
                          style={{ backgroundColor: SEV_COLOR[f.severity] ?? '#94A3B8' }} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className="text-xs font-bold text-zinc-100 truncate">{f.title}</span>
                            <span className="text-[9px] font-mono px-1 rounded border shrink-0"
                              style={{ color: SEV_COLOR[f.severity] ?? '#94A3B8', borderColor: `${SEV_COLOR[f.severity] ?? '#94A3B8'}44` }}>
                              {f.severity.toUpperCase()}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-[10px] font-mono text-zinc-500">
                            <span>{f.sourceDevice}</span>
                            {f.cveId && <span className="text-amber-500">{f.cveId}</span>}
                            <span className="ml-auto truncate text-zinc-700">{f.vgptCrTag.slice(0, 12)}…</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* HAK5 attach events */}
            <div className="rounded-xl border border-zinc-800/60 bg-zinc-950/60 p-4">
              <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-zinc-500 mb-3 flex items-center gap-1.5">
                <Radio className="w-3 h-3 text-rose-400" />
                <span className="text-rose-400">HKAT-CR</span> Device Attach Events
                <span className="ml-auto text-zinc-600">{hkat.length} events</span>
              </div>
              {hkat.length === 0 ? (
                <div className="py-6 text-center">
                  <Radio className="w-5 h-5 text-zinc-700 mx-auto mb-1.5" />
                  <p className="text-zinc-600 text-xs">No HAK5 attach events yet</p>
                  <p className="text-zinc-700 text-[10px] mt-0.5">Plug in a HAK5 device — udev fires HKAT-CR automatically</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  {hkat.map((h, i) => (
                    <div key={i} className="rounded-lg border border-rose-900/30 bg-rose-950/10 p-2.5 flex items-center gap-3">
                      <Radio className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-zinc-100">{h.deviceType}</div>
                        <div className="text-[10px] font-mono text-zinc-500">VID:{h.usbVid} PID:{h.usbPid}</div>
                      </div>
                      <div className="text-[10px] font-mono text-zinc-600 shrink-0 text-right">
                        <div className="text-rose-400">{new Date(h.attachedAt).toLocaleTimeString()}</div>
                        <div>{h.hkatCrTag.slice(0, 10)}…</div>
                      </div>
                      <a
                        href={`${import.meta.env.BASE_URL}loot-viewer`.replace('//', '/')}
                        className="shrink-0 flex items-center gap-1 px-2 py-1 rounded border border-rose-800/40 bg-rose-950/30 text-rose-400 text-[9px] font-mono hover:bg-rose-900/40 transition-colors"
                        title="View loot artifacts and PCAP files"
                      >
                        Loot →
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function SpiderClawPage() {
  const [open, setOpen]               = useState<number | null>(null);
  const [scaleOpen, setScaleOpen]     = useState<number | null>(null);
  const [hoverNode, setHoverNode]     = useState<string | null>(null);
  const [demo, setDemo]               = useState<DemoState>(INITIAL);
  const [running, setRunning]         = useState(false);
  const [batch, setBatch]             = useState<BatchState>(BATCH_INITIAL);
  const [batchRunning, setBatchRunning] = useState(false);
  const [modalCode, setModalCode]       = useState<string | null>(null);
  const logRef    = useRef<HTMLDivElement>(null);
  const batchRef  = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [demo.log]);

  useEffect(() => {
    if (batchRef.current) batchRef.current.scrollTop = batchRef.current.scrollHeight;
  }, [batch.log]);

  async function runBatch() {
    if (batchRunning) return;
    setBatchRunning(true);
    setBatch(BATCH_INITIAL);
    const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
    const push  = (msg: string) => setBatch(d => ({ ...d, log: [...d.log, msg] }));

    // Phase 1 — collect receipts from each node
    setBatch(d => ({ ...d, phase: 'collecting' }));
    push('▶  SCBT-CR  Opening collection window (10s)…');
    push('   Naive approach: each node → Nucleus = 6 separate calls');
    push('');
    const receipts: string[] = [];
    for (const node of BATCH_NODES) {
      await sleep(280);
      const tag = await hmac('0'.repeat(16), node.id + ':crta:' + Date.now());
      receipts.push(tag);
      setBatch(d => ({
        ...d,
        nodes: d.nodes.map(n => n.id === node.id ? { ...n, receipt: tag } : n),
        naiveCalls: d.naiveCalls + 1,
        log: [...d.log, `   ← CRTA[${node.label.slice(0, 22).padEnd(22)}] ${tag}`],
      }));
    }
    push(`✔  Collected ${receipts.length} receipts — window closed`);
    await sleep(350);

    // Phase 2 — compute Merkle root
    setBatch(d => ({ ...d, phase: 'aggregating' }));
    push('');
    push('▶  SCBT-CR  Computing Merkle root over batch…');
    let level = [...receipts];
    let depth = 0;
    while (level.length > 1) {
      const next: string[] = [];
      for (let i = 0; i < level.length; i += 2) {
        const right = level[i + 1] ?? level[i];
        next.push(await hmac(level[i], right));
      }
      depth++;
      push(`   Merkle L${depth}: ${next.map(h => h.slice(0, 8)).join(' | ')}`);
      await sleep(200);
      level = next;
    }
    const merkleRoot = level[0];
    push(`✔  Merkle root: ${merkleRoot}`);
    await sleep(300);

    // Phase 3 — single push to Nucleus
    setBatch(d => ({ ...d, phase: 'pushing' }));
    push('');
    push('▶  SCBT-CR  Pushing aggregated receipt to Nucleus…');
    await sleep(400);
    push(`   POST /api/nucleus/field/receipt  (1 call, not 6)`);
    push(`   type=SCBT-CR  merkleRoot=${merkleRoot}  nodes=${receipts.length}`);
    await sleep(300);
    setBatch(d => ({ ...d, phase: 'done', merkleRoot, nucleusCalls: 1 }));
    push('');
    push(`✦  Done. Nucleus calls: 1 (not ${receipts.length}). Compression: ${receipts.length}:1`);
    push(`   Each receipt verifiable via Merkle path — no data loss.`);
    setBatchRunning(false);
  }

  async function runDeployment() {
    if (running) return;
    setRunning(true);
    setDemo(INITIAL);

    const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
    const push  = (msg: string) => setDemo(d => ({ ...d, log: [...d.log, msg] }));

    // Phase 1 — Site Lace
    setDemo(d => ({ ...d, phase: 'lacing' }));
    push('▶  SCSL-CR  Initiating site lace pass…');
    let laceRoot = '0000000000000000';
    for (const node of WEB_NODES) {
      await sleep(320);
      laceRoot = await hmac(laceRoot, node.id + ':' + node.angle);
      push(`   SCSL[${node.label.padEnd(16)}] → ${laceRoot}`);
      setDemo(d => ({ ...d, nodes: d.nodes.map(n => n.id === node.id ? { ...n, status: 'laced' } : n) }));
    }
    push(`✔  SCSL-CR  Lace root committed: ${laceRoot}`);
    await sleep(400);

    // Phase 2 — Anchor Web
    setDemo(d => ({ ...d, phase: 'anchoring' }));
    push('▶  SCAW-CR  Deploying governance anchors…');
    const anchors: string[] = [];
    for (const node of WEB_NODES) {
      await sleep(350);
      const anchor = await hmac(laceRoot, node.id + ':anchored');
      anchors.push(anchor);
      push(`   SCAW[${node.label.padEnd(16)}] → ${anchor}`);
      setDemo(d => ({ ...d, nodes: d.nodes.map(n => n.id === node.id ? { ...n, status: 'anchored' } : n) }));
    }
    push(`✔  SCAW-CR  ${anchors.length} anchors deployed`);
    await sleep(400);

    // Phase 3 — Web Verify
    setDemo(d => ({ ...d, phase: 'verifying' }));
    push('▶  SCWV-CR  Running integrity verify pass…');
    const verifyResults: boolean[] = [];
    for (const node of WEB_NODES) {
      await sleep(280);
      const ok = true;
      verifyResults.push(ok);
      push(`   SCWV[${node.label.padEnd(16)}] → ${ok ? '✔ PASS' : '✘ FAIL'}`);
      setDemo(d => ({ ...d, nodes: d.nodes.map(n => n.id === node.id ? { ...n, status: 'verified' } : n) }));
    }
    const health = Math.round((verifyResults.filter(Boolean).length / verifyResults.length) * 100);
    push(`✔  SCWV-CR  Web health: ${health}%`);
    await sleep(400);

    // Phase 4 — Genesis Node
    setDemo(d => ({ ...d, phase: 'genesis' }));
    push('▶  SCGN-CR  Sealing genesis node…');
    let genesisRoot = laceRoot;
    for (const a of anchors) genesisRoot = await hmac(genesisRoot, a);
    const ts = new Date().toISOString();
    genesisRoot = await hmac(genesisRoot, ts);
    await sleep(500);
    push(`✔  SCGN-CR  Genesis node sealed: ${genesisRoot}`);
    push(`   Deployment timestamp: ${ts}`);
    push(`   AIGoverner^RTOS bridge: SCGN-CR → QGOV-CR ready`);
    push('');
    push('✦  SpiderClaw web is live. Onsite posture established.');

    setDemo(d => ({ ...d, genesis: genesisRoot }));
    setRunning(false);
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">

      {/* ── Hero ─────────────────────────────────────────────────────────────── */}
      <section className="pt-24 pb-12 px-6">
        <div className="max-w-5xl mx-auto">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>
            <div className="flex items-center gap-3 mb-5 flex-wrap">
              <div className="px-2 py-1 rounded text-[13px] font-mono tracking-widest font-bold border"
                style={{ borderColor: CRIMSON, color: CRIMSON }}>
                FAM-SW + FAM-SC2 · GP-#560–#568 · #748–#749 · #1255–#1263
              </div>
              <div className="px-2 py-1 rounded text-[13px] font-mono tracking-widest font-bold border border-amber-500/40 text-amber-400">
                PCM-CCCCXLVII–CCCCLV · PCM-DCXLII–DCL
              </div>
              <div className="px-2 py-1 rounded text-[13px] font-mono tracking-widest font-bold border border-cyan-500/40 text-cyan-400">
                20 INVENTIONS
              </div>
              <div className="px-2 py-1 rounded text-[13px] font-mono tracking-widest font-bold border border-violet-500/40 text-violet-400">
                ZERO THIRD-PARTY IP
              </div>
            </div>

            <h1 className="text-5xl md:text-7xl font-black tracking-tight mb-4 leading-none">
              Spider<span style={{ color: CRIMSON }}>Claw™</span>
            </h1>
            <p className="text-xl md:text-2xl text-zinc-400 font-light max-w-3xl leading-relaxed mb-3">
              Local deployment agent for{' '}
              <span className="text-violet-400 font-semibold">AIGoverner^RTOS</span>.
              SpiderClaw crawls the site, laces the first threads, anchors governance
              to every RTOS node, and weaves the tamper-evident web before a single
              workload runs.
            </p>
            <p className="text-sm text-zinc-400 font-mono">
              SCSL-CR · SCAW-CR · SCWV-CR · SCGN-CR
            </p>
          </motion.div>
        </div>
      </section>

      {/* ── Plain-language explainer ─────────────────────────────────────── */}
      <section className="px-6 pb-6">
        <div className="max-w-5xl mx-auto">
          <div className="rounded-xl border border-amber-500/20 bg-[#0d0a00] p-5">
            <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-amber-400 mb-3">What does SpiderClaw protect?</div>
            <div className="grid sm:grid-cols-3 gap-5">
              {[
                { emoji: '🏠', title: 'Your home network', desc: "SpiderClaw checks every device on your network before allowing it to communicate. If something changed — a firmware update, a new device — it creates an unforgeable record of exactly what changed and when." },
                { emoji: '🔐', title: 'Proof, not promises', desc: "Most security software just says \"protected.\" SpiderClaw produces a cryptographic receipt for every check — like a notarized paper trail, but instant and automatic. Anyone can verify it without trusting us." },
                { emoji: '🌐', title: 'Works without the cloud', desc: "If your internet goes down, SpiderClaw keeps protecting your local network and records everything that happened. When you reconnect, it syncs a sealed proof of the whole offline period." },
              ].map(item => (
                <div key={item.title} className="flex gap-3">
                  <span className="text-2xl shrink-0 leading-none mt-0.5">{item.emoji}</span>
                  <div>
                    <div className="text-sm font-semibold text-white mb-1">{item.title}</div>
                    <div className="text-xs text-zinc-400 leading-relaxed">{item.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Web + Deploy Demo ─────────────────────────────────────────────────── */}
      <section className="py-10 px-6 border-y border-zinc-800/60">
      <SpiderClawPaywallGate label="deployment testbed"><div className="contents">
        <div className="max-w-5xl mx-auto grid md:grid-cols-2 gap-10 items-start">

          {/* Left — animated web */}
          <div className="relative">
            <SpiderWeb activeNode={hoverNode} />

            {/* node labels */}
            <div className="absolute inset-0 pointer-events-none">
              {WEB_NODES.map(node => {
                const pos = toXY(node.angle, 167);
                const xPct = (pos.x / 400) * 100;
                const yPct = (pos.y / 400) * 100;
                const isLeft = xPct < 45;
                return (
                  <div
                    key={node.id}
                    className="absolute text-[13px] font-mono font-bold whitespace-nowrap pointer-events-auto cursor-default"
                    style={{
                      left: `${xPct}%`,
                      top:  `${yPct}%`,
                      transform: `translate(${isLeft ? '-108%' : '12%'}, -50%)`,
                      color: demo.nodes.find(n => n.id === node.id)?.status === 'verified' ? AMBER
                           : demo.nodes.find(n => n.id === node.id)?.status === 'anchored' ? CRIMSON
                           : '#71717a',
                    }}
                    onMouseEnter={() => setHoverNode(node.id)}
                    onMouseLeave={() => setHoverNode(null)}
                  >
                    {node.label}
                  </div>
                );
              })}
            </div>

            <div className="text-center mt-3">
              <span className="text-[13px] font-mono text-zinc-400">
                {demo.phase === 'idle'      && 'web dormant — awaiting deployment'}
                {demo.phase === 'lacing'    && 'SCSL-CR · site lace in progress…'}
                {demo.phase === 'anchoring' && 'SCAW-CR · anchoring nodes…'}
                {demo.phase === 'verifying' && 'SCWV-CR · verifying web integrity…'}
                {demo.phase === 'genesis'   && 'SCGN-CR · genesis node sealed ✦'}
              </span>
            </div>
          </div>

          {/* Right — live console */}
          <div className="flex flex-col gap-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden">
              <div className="px-4 py-2 border-b border-zinc-800 flex items-center justify-between">
                <span className="text-[13px] font-mono text-zinc-300 tracking-widest">SPIDERCLAW · DEPLOYMENT CONSOLE</span>
                {demo.genesis && (
                  <CheckCircle2 className="w-4 h-4" style={{ color: AMBER }} />
                )}
              </div>
              <div ref={logRef}
                className="h-64 overflow-y-auto p-4 font-mono text-[13px] leading-relaxed space-y-0.5"
                style={{ color: '#D8E8F4' }}>
                {demo.log.length === 0 && (
                  <span className="text-zinc-400">Waiting for deployment trigger…</span>
                )}
                {demo.log.map((line, i) => (
                  <div key={i}
                    style={{
                      color: line.startsWith('✦') ? AMBER
                           : line.startsWith('✔') ? '#4ade80'
                           : line.startsWith('▶') ? CRIMSON
                           : '#71717a',
                    }}>
                    {line}
                  </div>
                ))}
                {running && (
                  <motion.div
                    className="inline-block w-1.5 h-3 ml-1"
                    style={{ backgroundColor: CRIMSON }}
                    animate={{ opacity: [1, 0, 1] }}
                    transition={{ duration: 0.8, repeat: Infinity }}
                  />
                )}
              </div>
            </div>

            <button
              onClick={runDeployment}
              disabled={running}
              className="w-full py-3 rounded-xl font-bold tracking-wide text-sm transition-all disabled:opacity-40"
              style={{
                background: running ? '#1a0505' : `linear-gradient(135deg, ${CRIMSON}, #b91c1c)`,
                border: `1px solid ${CRIMSON}40`,
                color: 'white',
              }}
            >
              {running ? 'Deploying SpiderClaw…' : demo.genesis ? 'Re-deploy SpiderClaw' : '▶ Deploy SpiderClaw'}
            </button>

            {demo.genesis && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border p-4 text-xs font-mono"
                style={{ borderColor: `${AMBER}40`, background: '#0d0a00' }}
              >
                <div className="text-amber-500 font-bold mb-1">SCGN-CR · GENESIS NODE</div>
                <div className="text-zinc-400 break-all">{demo.genesis}</div>
                <div className="text-zinc-400 mt-2 text-[13px]">
                  AIGoverner^RTOS bridge ready → QGOV-CR
                </div>
              </motion.div>
            )}
          </div>
        </div>
      </div></SpiderClawPaywallGate>
      </section>

      {/* ── How the web gets built ────────────────────────────────────────────── */}
      <section className="py-14 px-6">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold mb-8 tracking-tight">
            How SpiderClaw builds the governance web
          </h2>
          <div className="grid md:grid-cols-4 gap-5">
            {[
              { step: '01', label: 'Site Lace', desc: 'Crawls every local node, seals the topology map into SCSL-CR before a single anchor is placed', color: AMBER, icon: Network },
              { step: '02', label: 'Anchor Web', desc: 'Deploys a governance anchor on each discovered RTOS node — every anchor chains to the lace root', color: CRIMSON, icon: Lock },
              { step: '03', label: 'Web Verify', desc: 'Continuously re-challenges each anchor — broken threads produce sealed gap records, not silence', color: '#00E5FF', icon: Activity },
              { step: '04', label: 'Genesis Node', desc: 'Seals all anchors into a single root artifact, bridges to AIGoverner^RTOS via QGOV-CR', color: '#8B5CF6', icon: Shield },
            ].map(({ step, label, desc, color, icon: Icon }) => (
              <div key={step} className="rounded-xl border border-zinc-800 p-5 flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-mono font-bold" style={{ color }}>{step}</span>
                  <Icon className="w-4 h-4" style={{ color }} />
                </div>
                <div className="font-bold text-sm">{label}</div>
                <div className="text-xs text-zinc-400 leading-relaxed">{desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Invention cards ───────────────────────────────────────────────────── */}
      <section className="py-10 px-6 bg-zinc-950/50">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold mb-2 tracking-tight">Patent Family FAM-SW</h2>
          <p className="text-sm text-zinc-400 mb-8">6 inventions · Guardian Posse IP only</p>
          <div className="space-y-3">
            {INVENTIONS.map((inv, i) => {
              const Icon = inv.icon;
              const isOpen = open === i;
              return (
                <div key={inv.code}
                  className="rounded-xl border border-zinc-800 overflow-hidden"
                  style={{ borderColor: isOpen ? `${inv.color}40` : undefined }}>
                  <button
                    className="w-full flex items-center gap-4 px-5 py-4 text-left hover:bg-zinc-900/60 transition-colors"
                    onClick={() => setOpen(isOpen ? null : i)}
                  >
                    <Icon className="w-5 h-5 shrink-0" style={{ color: inv.color }} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold" style={{ color: inv.color }}>{inv.code}</span>
                        <span className="text-zinc-400 text-xs font-mono">{inv.gp}</span>
                        <span className="text-zinc-500 text-xs font-mono">{inv.pcm}</span>
                      </div>
                      <div className="font-semibold text-sm mt-0.5">{inv.title}</div>
                    </div>
                    <div className="text-xs font-mono px-2 py-0.5 rounded border shrink-0"
                      style={{ borderColor: `${inv.color}40`, color: inv.color }}>
                      {inv.patent.stage}
                    </div>
                    {isOpen ? <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" /> : <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />}
                  </button>

                  <AnimatePresence>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        className="overflow-hidden"
                      >
                        <div className="px-5 pb-5 border-t border-zinc-800/60">
                          <p className="text-sm text-zinc-400 leading-relaxed mt-4 mb-4">{inv.summary}</p>
                          <div className="space-y-1.5 mb-4">
                            {inv.claims.map(c => (
                              <div key={c} className="flex items-start gap-2 text-xs text-zinc-400">
                                <span className="mt-0.5 shrink-0 font-mono" style={{ color: inv.color }}>›</span>
                                <span>{c}</span>
                              </div>
                            ))}
                          </div>
                          <div className="text-[13px] font-mono text-zinc-500 pt-3 border-t border-zinc-800/40">
                            {inv.standards}
                          </div>
                          <div className="flex justify-end mt-3 pt-3 border-t border-zinc-800/30">
                            <button
                              onClick={(e) => { e.stopPropagation(); setModalCode(inv.code); }}
                              className="text-[13px] font-mono px-3 py-1.5 rounded-lg border transition-all hover:bg-zinc-900/60 active:scale-95"
                              style={{ color: inv.color, borderColor: `${inv.color}35` }}
                            >
                              Show Work →
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Scalability Architecture ─────────────────────────────────────────── */}
      <section className="py-10 px-6">
        <SpiderClawPaywallGate label="scalability testbed">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-end justify-between mb-2 flex-wrap gap-3">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Scalability Architecture</h2>
              <p className="text-sm text-zinc-400 mt-1">FAM-SW Extended · GP-#564–#568 · 5 inventions · Guardian Posse IP only</p>
            </div>
            <div className="flex gap-2 flex-wrap">
              {(['CCCCLI','CCCCLII','CCCCLIII','CCCCLIV','CCCCLV'] as const).map(r => (
                <span key={r} className="text-[13px] font-mono px-1.5 py-0.5 rounded border border-zinc-700 text-zinc-400">PCM-{r}</span>
              ))}
            </div>
          </div>

          {/* Batch Aggregation Demo */}
          <div className="rounded-xl border border-zinc-800 overflow-hidden mb-6 mt-8">
            <div className="px-5 py-3 border-b border-zinc-800 bg-zinc-950 flex items-center justify-between flex-wrap gap-3">
              <div>
                <span className="text-[13px] font-mono font-bold text-cyan-400 tracking-widest">SCBT-CR · BATCH AGGREGATION DEMO</span>
                <p className="text-xs text-zinc-400 mt-0.5">6 field nodes → SpiderClaw batches → 1 Nucleus call</p>
              </div>
              {batch.phase === 'done' && (
                <div className="flex gap-4 text-xs font-mono">
                  <span className="text-zinc-400">Naive: <span className="text-red-400 line-through">{batch.naiveCalls} calls</span></span>
                  <span className="text-zinc-400">Actual: <span className="text-green-400">{batch.nucleusCalls} call</span></span>
                  <span className="text-amber-400 font-bold">{batch.naiveCalls}:1 compression</span>
                </div>
              )}
            </div>

            <div className="grid md:grid-cols-2 gap-0 divide-y md:divide-y-0 md:divide-x divide-zinc-800">
              {/* Left — node receipt grid */}
              <div className="p-5">
                <div className="text-[13px] font-mono text-zinc-400 mb-3 tracking-widest">FIELD NODES → SPIDERCLAW</div>
                <div className="space-y-2">
                  {batch.nodes.map(node => (
                    <div key={node.id} className="flex items-center gap-3">
                      <div className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors ${
                        node.receipt ? 'bg-cyan-400' : 'bg-zinc-700'
                      }`} />
                      <div className="flex-1 min-w-0">
                        <div className="text-[13px] font-mono text-zinc-400 truncate">{node.label}</div>
                        {node.receipt && (
                          <div className="text-[13px] font-mono text-cyan-600 truncate">{node.receipt}</div>
                        )}
                      </div>
                      {node.receipt && <CheckCircle2 className="w-3 h-3 text-cyan-500 shrink-0" />}
                    </div>
                  ))}
                </div>
                {batch.merkleRoot && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-4 pt-4 border-t border-zinc-800"
                  >
                    <div className="text-[13px] font-mono text-amber-500 mb-1">SCBT-CR MERKLE ROOT</div>
                    <div className="text-[13px] font-mono text-amber-400 break-all">{batch.merkleRoot}</div>
                    <div className="text-[13px] font-mono text-zinc-400 mt-1">→ 1 Nucleus receipt · 6 Merkle paths</div>
                  </motion.div>
                )}
              </div>

              {/* Right — console */}
              <div className="p-5 flex flex-col gap-3">
                <div className="text-[13px] font-mono text-zinc-400 tracking-widest">AGGREGATION LOG</div>
                <div ref={batchRef}
                  className="flex-1 h-52 overflow-y-auto font-mono text-[13px] leading-relaxed space-y-0.5 bg-zinc-950 rounded-lg p-3">
                  {batch.log.length === 0 && (
                    <span className="text-zinc-400">Waiting for batch trigger…</span>
                  )}
                  {batch.log.map((line, i) => (
                    <div key={i} style={{
                      color: line.startsWith('✦') ? AMBER
                           : line.startsWith('✔') ? '#4ade80'
                           : line.startsWith('▶') ? '#00E5FF'
                           : '#52525b',
                    }}>{line}</div>
                  ))}
                  {batchRunning && (
                    <motion.div className="inline-block w-1.5 h-3 ml-1" style={{ backgroundColor: '#00E5FF' }}
                      animate={{ opacity: [1, 0, 1] }} transition={{ duration: 0.8, repeat: Infinity }} />
                  )}
                </div>
                <button
                  onClick={runBatch}
                  disabled={batchRunning}
                  className="w-full py-2.5 rounded-lg font-bold text-xs tracking-wide transition-all disabled:opacity-40"
                  style={{
                    background: batchRunning ? '#001a1a' : 'linear-gradient(135deg, #0891b2, #164e63)',
                    border: '1px solid #00E5FF30',
                    color: '#00E5FF',
                  }}
                >
                  {batchRunning ? 'Batching…' : batch.merkleRoot ? '↺ Run Again' : '▶ Run Batch Aggregation'}
                </button>
              </div>
            </div>
          </div>

          {/* Scale invention accordions */}
          <div className="space-y-3">
            {SCALE_INVENTIONS.map((inv, i) => {
              const Icon = inv.icon;
              const isOpen = scaleOpen === i;
              return (
                <div key={inv.code}
                  className="rounded-xl border border-zinc-800 overflow-hidden"
                  style={{ borderColor: isOpen ? `${inv.color}40` : undefined }}>
                  <button
                    className="w-full flex items-center gap-4 px-5 py-4 text-left hover:bg-zinc-900/60 transition-colors"
                    onClick={() => setScaleOpen(isOpen ? null : i)}
                  >
                    <Icon className="w-5 h-5 shrink-0" style={{ color: inv.color }} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold" style={{ color: inv.color }}>{inv.code}</span>
                        <span className="text-zinc-400 text-xs font-mono">{inv.gp}</span>
                        <span className="text-zinc-500 text-xs font-mono">{inv.pcm}</span>
                      </div>
                      <div className="font-semibold text-sm mt-0.5">{inv.title}</div>
                    </div>
                    <div className="text-xs font-mono px-2 py-0.5 rounded border shrink-0"
                      style={{ borderColor: `${inv.color}40`, color: inv.color }}>
                      {inv.patent.stage}
                    </div>
                    {isOpen ? <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" /> : <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />}
                  </button>
                  <AnimatePresence>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        className="overflow-hidden"
                      >
                        <div className="px-5 pb-5 border-t border-zinc-800/60">
                          <p className="text-sm text-zinc-400 leading-relaxed mt-4 mb-4">{inv.summary}</p>
                          <div className="space-y-1.5 mb-4">
                            {inv.claims.map(c => (
                              <div key={c} className="flex items-start gap-2 text-xs text-zinc-400">
                                <span className="mt-0.5 shrink-0 font-mono" style={{ color: inv.color }}>›</span>
                                <span>{c}</span>
                              </div>
                            ))}
                          </div>
                          <div className="text-[13px] font-mono text-zinc-500 pt-3 border-t border-zinc-800/40">
                            {inv.standards}
                          </div>
                          <div className="flex justify-end mt-3 pt-3 border-t border-zinc-800/30">
                            <button
                              onClick={(e) => { e.stopPropagation(); setModalCode(inv.code); }}
                              className="text-[13px] font-mono px-3 py-1.5 rounded-lg border transition-all hover:bg-zinc-900/60 active:scale-95"
                              style={{ color: inv.color, borderColor: `${inv.color}35` }}
                            >
                              Show Work →
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
        </SpiderClawPaywallGate>
      </section>

      {/* ── SpiderClaw V2 Cross-Platform Sovereignty ─────────────────────── */}
      <section className="py-12 px-6" style={{ background: 'linear-gradient(180deg, #060509 0%, #0a0a0a 100%)' }}>
        <div className="max-w-5xl mx-auto">
          <div className="flex items-end justify-between mb-1 flex-wrap gap-3">
            <div>
              <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-cyan-400 mb-1.5">FAM-SC2 · V2 Cross-Platform Bridge</div>
              <h2 className="text-2xl font-bold tracking-tight">SpiderClaw V2 — Cross-Platform Sovereignty</h2>
              <p className="text-sm text-zinc-400 mt-1">GP-#1255–#1263 · 9 inventions · Zero undocumented failures covenant</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
              <span className="text-[10px] font-mono text-cyan-400/80">5 platforms connected</span>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4 my-6">
            <ErrorFixFeed />
            <PlatformStatusSC2 />
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {SC2_INVENTIONS.map(inv => {
              const Icon = inv.icon;
              return (
                <motion.div
                  key={inv.code}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4 }}
                  className="rounded-xl border bg-zinc-950/60 p-4 hover:bg-zinc-900/40 transition-colors"
                  style={{ borderColor: `${inv.color}22` }}
                >
                  <div className="flex items-center gap-2 mb-2.5">
                    <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                      style={{ background: `${inv.color}15`, border: `1px solid ${inv.color}30` }}>
                      <Icon className="w-3.5 h-3.5" style={{ color: inv.color }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[9px] font-mono font-bold uppercase tracking-widest" style={{ color: inv.color }}>{inv.code}</div>
                      <div className="text-[9px] font-mono text-zinc-600">{inv.gp} · {inv.pcm}</div>
                    </div>
                    <div className="text-[9px] font-mono px-1.5 py-0.5 rounded border shrink-0"
                      style={{ borderColor: `${inv.color}30`, color: inv.color }}>
                      {inv.patent.stage}
                    </div>
                  </div>
                  <div className="text-xs font-semibold mb-1.5 leading-snug">{inv.title}</div>
                  <p className="text-[11px] text-zinc-500 leading-relaxed">{inv.desc}</p>
                  <div className="mt-2.5 pt-2 border-t border-zinc-800/50 text-[9px] font-mono text-zinc-600 leading-relaxed">{inv.standard}</div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Governance Chain Bridge ───────────────────────────────────────── */}
      <section className="py-10 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="rounded-xl border overflow-hidden"
            style={{ borderColor: `${CRIMSON}35`, background: 'linear-gradient(135deg, #0d0000, #0a0a0a)' }}>

            {/* Header */}
            <div className="px-6 pt-5 pb-4 border-b border-zinc-800/40">
              <div className="flex items-center gap-2 mb-2">
                <motion.span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: CRIMSON }}
                  animate={{ opacity: [1, 0.3, 1] }}
                  transition={{ duration: 1.6, repeat: Infinity }}
                />
                <div className="text-[10px] font-mono font-bold uppercase tracking-widest" style={{ color: CRIMSON }}>
                  GOVERNANCE CHAIN BRIDGE — LIVE
                </div>
              </div>
              <p className="text-sm text-zinc-400 max-w-2xl leading-relaxed">
                SpiderClaw's genesis node (SCGN-CR) bridges directly into{' '}
                <strong className="text-violet-400">AIGoverner^RTOS · QGOV-CR</strong> — the Quadradisic
                Governer sovereignty root. Once SCGN-CR is submitted, all four RTOS governance pillars
                (Task Sovereignty, ISR Integrity, Memory Sovereignty, Temporal Proof) are pre-authorized
                for the site. SpiderClaw is the onsite bootstrap; AIGoverner^RTOS is the standing governance layer.
              </p>
            </div>

            {/* Link grid — using Link for internal routes */}
            <div className="grid sm:grid-cols-2 md:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-800/40">
              {[
                { href: '/aigoverner-rtos',          label: 'AIGoverner^RTOS',    sub: 'QGOV-CR sovereignty root',       color: '#8B5CF6' },
                { href: '/nucleus-aigoverner-rtos',  label: 'Nucleus Bridge',      sub: 'Compression + receipt relay',    color: '#F59E0B' },
                { href: '/aigoverner-rtos-fips',     label: 'FIPS Boundary',       sub: 'FIPS 140-3 certified path',      color: '#00E5FF' },
                { href: '/nucleus-otcomply-bridge',  label: 'OTComply SDK Bridge', sub: 'DOE Program Controls',           color: CRIMSON   },
              ].map(link => (
                <Link key={link.href} href={link.href}
                  className="flex flex-col gap-1 px-5 py-4 hover:bg-zinc-900/40 transition-colors group cursor-pointer"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-mono font-bold group-hover:underline underline-offset-2" style={{ color: link.color }}>{link.label}</span>
                    <ExternalLink className="w-2.5 h-2.5 opacity-40 group-hover:opacity-90 transition-opacity shrink-0" style={{ color: link.color }} />
                  </div>
                  <span className="text-[10px] font-mono text-zinc-600">{link.sub}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Pen Testing Nodes — Live SpiderClaw C2 Feed ─────────────────── */}
      <PentestNodesPanel />

      {/* ── Footer nav ───────────────────────────────────────────────────────── */}
      <div className="px-6 pb-16">
        <div className="max-w-5xl mx-auto flex items-center gap-4 flex-wrap">
          <a href="/ai-governer" className="text-xs font-mono text-zinc-400 hover:text-white transition-colors">← AI Governer Hub</a>
          <span className="text-zinc-600">·</span>
          <Link href="/aigoverner-rtos" className="text-xs font-mono text-zinc-400 hover:text-white transition-colors">RTOS Quadradisic Governer</Link>
          <span className="text-zinc-600">·</span>
          <Link href="/aigoverner-rtos-maritime" className="text-xs font-mono text-zinc-400 hover:text-white transition-colors">Maritime Extension</Link>
        </div>
      </div>
      <SpiderClawWorkModal
        open={!!modalCode}
        onClose={() => setModalCode(null)}
        code={modalCode}
        config={(() => {
          const all = [...INVENTIONS, ...SCALE_INVENTIONS];
          const f = all.find(i => i.code === modalCode);
          return f ? { code: f.code, gp: f.gp, pcm: f.pcm, title: f.title, color: f.color, summary: f.summary, claims: f.claims, standards: f.standards } : null;
        })()}
      />
    </div>
  );
}
