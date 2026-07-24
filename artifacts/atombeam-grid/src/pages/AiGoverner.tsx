import { useState, useEffect, useRef } from 'react';
import { Link } from 'wouter';
import { motion, AnimatePresence } from 'framer-motion';
import { PageMeta } from '@/components/PageMeta';
import {
  Shield, Cpu, FileCheck, ArrowRight, ExternalLink, Lock, Zap, Globe,
  X, Server, Database, Radio, Layers, ChevronRight, HardDrive, Network,
  BookOpen, MapPin, Boxes, Users, Eye, CheckCheck, Activity,
} from 'lucide-react';
import {
  PATENT_649, PATENT_650, PATENT_651, PATENT_652,
  PATENT_699, PATENT_700, PATENT_701, PATENT_702, PATENT_703,
} from '@/lib/patent';

const fade = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0 } };
const stagger = { show: { transition: { staggerChildren: 0.1 } } };

// ── Gov^rnd receipt ticker ────────────────────────────────────────────────────
const GOV_RECEIPTS = [
  { tag: 'GLDR-CR', agent: 'Agent A', action: 'inference.call', watcher: 'B', us: 0.31, color: '#8B5CF6' },
  { tag: 'GLWT-CR', agent: 'Agent B', action: 'topology.verify', watcher: 'A', us: 0.09, color: '#00E5FF' },
  { tag: 'GLDR-CR', agent: 'Agent C', action: 'model.load', watcher: 'D', us: 0.28, color: '#8B5CF6' },
  { tag: 'GLWT-CR', agent: 'Agent D', action: 'drift.check', watcher: 'C', us: 0.11, color: '#00E5FF' },
  { tag: 'GLQS-CR', agent: 'Family Alpha+Bravo', action: 'deploy.authorize', watcher: 'all', us: 2.84, color: '#10B981' },
  { tag: 'GLDR-CR', agent: 'Gov^rnd Leader', action: 'quorum.seal', watcher: 'auditor', us: 0.19, color: '#8B5CF6' },
  { tag: 'GLWT-CR', agent: 'Agent A', action: 'output.gate', watcher: 'B', us: 0.07, color: '#00E5FF' },
  { tag: 'GLSD-CR', agent: 'Family Full', action: 'posture.declare', watcher: 'C3PAO', us: 0.44, color: '#F59E0B' },
];

function GovRndTicker() {
  const [rows, setRows] = useState<typeof GOV_RECEIPTS>([]);
  const idxRef = useRef(0);

  useEffect(() => {
    const tick = () => {
      const receipt = GOV_RECEIPTS[idxRef.current % GOV_RECEIPTS.length];
      idxRef.current++;
      setRows(prev => [receipt, ...prev].slice(0, 6));
    };
    tick();
    const id = setInterval(tick, 1100);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="space-y-1.5">
      {rows.map((r, i) => (
        <motion.div key={i}
          initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3 }}
          className="flex items-center gap-3 rounded-lg bg-white/3 border border-border/20 px-3 py-2 font-mono text-[13px]"
        >
          <span className="font-bold shrink-0" style={{ color: r.color }}>{r.tag}</span>
          <span className="text-muted-foreground/60 shrink-0">{r.agent}</span>
          <span className="text-white/50">·</span>
          <span className="text-white/70 flex-1">{r.action}</span>
          <span className="text-muted-foreground/40 shrink-0">watcher:{r.watcher}</span>
          <span className="text-emerald-400 shrink-0">{r.us}ms</span>
          <span className="text-muted-foreground/25 shrink-0 text-[13px]">✓ governed</span>
        </motion.div>
      ))}
    </div>
  );
}

// ── Brand color tokens ────────────────────────────────────────────────────────
// AIGoverner primary: violet  #8B5CF6
// VeriGate accent:   cyan    #00E5FF
// Nucleus accent:    gold    #F2A900

// ── Workflow content ──────────────────────────────────────────────────────────

interface WorkflowStep {
  n: number;
  title: string;
  detail: string;
  tag?: string;
}

const CYBERSTACK_ONPREM: WorkflowStep[] = [
  { n: 1, title: 'ZeroClaw scans local network', detail: 'ZeroClaw crawls every OT/IT node on the local segment, identifying open ports, running services, and CVE exposure — no cloud call, no external telemetry.', tag: 'ZeroClaw' },
  { n: 2, title: 'Nucleus Encoder seals findings (10→4 bit)', detail: 'Each vulnerability finding is fed into the Nucleus Encoder. The GCQ codec compresses from 10-bit codeword space to 4-bit — a 60% reduction — while binding a HMAC-SHA256 CRTA tag to each sealed record.', tag: 'Nucleus Encoder' },
  { n: 3, title: 'CRTA chain anchors the posture state', detail: 'All encoded findings are chained: each new record binds the HMAC of the previous. Retroactive modification of any finding breaks the entire chain and is detected on replay.', tag: 'CRTA Chain' },
  { n: 4, title: 'VeriGate gates each finding', detail: 'VeriGate re-derives the verdict from the raw payload locally — no LLM, no external service. Each finding is stamped VERIFIED / CAVEATED / REJECTED before any action is taken.', tag: 'VeriGate' },
  { n: 5, title: 'SpiderClaw auto-reports to on-prem POAM', detail: 'SpiderClaw reads the chained findings and auto-generates a NIST CA-5 POAM entry for each gap. The POAM is sealed with the same CRTA root — auditor sees identical data to operator.', tag: 'SpiderClaw' },
  { n: 6, title: 'Fully air-gapped — zero cloud dependency', detail: 'Every step from scan to POAM runs on-premises. No data leaves the facility. The same receipt chain that runs air-gapped can be handed to a C3PAO assessor as re-derivable evidence.', tag: 'Air-Gap' },
];

const CYBERSTACK_C2: WorkflowStep[] = [
  { n: 1, title: 'ZeroClaw scans C2 node', detail: 'ZeroClaw runs at the C2 relay node — scanning the local trust boundary, not the remote operator. Each finding is CRTA-tagged at the source.', tag: 'ZeroClaw' },
  { n: 2, title: 'Nucleus Encoder compresses telemetry (10→4 bit)', detail: 'Governance telemetry (posture state, CVE delta, CRTA chain root) is compressed from 10-bit to 4-bit at the C2 node before relay. This is Nucleus Encoder — not the Nucleus SDK, which is a future integration.', tag: 'Nucleus Encoder' },
  { n: 3, title: 'Encrypted governance packet relayed', detail: 'The compressed, CRTA-sealed packet is forwarded via the AI Governer relay. The relay sees only ciphertext — it cannot read, modify, or inject data without breaking the CRTA chain.', tag: 'Relay' },
  { n: 4, title: 'VeriGate validates at receiving node', detail: 'The receiving Guardian QS or AI Governer node runs VeriGate locally: re-derives the verdict from the decompressed payload and confirms chain continuity before accepting the posture update.', tag: 'VeriGate' },
  { n: 5, title: 'Guardian QS audit trail + compliance dashboard', detail: 'The validated posture update is appended to the Guardian QS audit trail with the source node\'s CRTA root. The compliance dashboard reflects the updated posture in real time.', tag: 'Guardian QS' },
  { n: 6, title: 'Cloud-optional — air-gap or cloud-connected', detail: 'The relay can be cloud-hosted (aigoverner.com) or a local relay node with no internet access. Same receipt chain, same VeriGate logic, same CRTA proof — regardless of connectivity mode.', tag: 'Cloud-Optional' },
];

const C2CHAIN_ONPREM: WorkflowStep[] = [
  { n: 1, title: 'C2 command issued — sealed at origin', detail: 'The operator issues a command. Before it leaves the console, the AI Governer layer seals it: operator identity (Clerk JWT), command hash, timestamp, and CRTA prev-tag are bound into a command receipt.', tag: 'CRTA Seal' },
  { n: 2, title: 'Nucleus Encoder compresses command + context (10→4 bit)', detail: 'The sealed command packet (command bytes + receipt metadata) is compressed by the Nucleus Encoder from 10-bit codeword space to 4-bit. The GCQ codec preserves cryptographic integrity through compression.', tag: 'Nucleus Encoder' },
  { n: 3, title: 'VeriGate gate: verdict before execution', detail: 'VeriGate re-derives the command verdict from the local payload — VERIFIED (proceed), CAVEATED (flag for human review), or REJECTED (block). No AI inference in the decision path — deterministic local function.', tag: 'VeriGate' },
  { n: 4, title: 'Sealed command packet to execution node', detail: 'Only VERIFIED commands transit to the execution node. The packet includes the VeriGate verdict receipt, operator CRTA chain root, and the compressed command payload.', tag: 'Execution Gate' },
  { n: 5, title: 'Execution receipt chained back to origin', detail: 'The execution node generates an execution receipt: outcome hash + timestamp + executor identity, chained to the command receipt\'s CRTA tag. The operator console can verify closure without a separate audit system.', tag: 'Exec Receipt' },
  { n: 6, title: 'Full C2 audit trail — tamper-evident, no gaps', detail: 'Every command, gate verdict, and execution outcome is in the CRTA chain. Any edit, deletion, or injection breaks the chain and is detected on replay. Works fully air-gapped on-premises.', tag: 'Audit Chain' },
];

const C2CHAIN_C2: WorkflowStep[] = [
  { n: 1, title: 'C2 operator issues via AI Governer relay', detail: 'The remote operator sends a command through the AI Governer relay layer. The relay seals the command at ingress — operator identity, timestamp, command hash — before any forwarding occurs.', tag: 'Relay Seal' },
  { n: 2, title: 'Command sealed + compressed at relay (10→4 bit)', detail: 'The relay runs the Nucleus Encoder: seals the command receipt into the CRTA chain and compresses from 10-bit to 4-bit for bandwidth-efficient transport to the remote C2 node.', tag: 'Nucleus Encoder' },
  { n: 3, title: 'OT/ICS relay delivers sealed packet', detail: 'The compressed, sealed packet traverses the OT/ICS relay network. No relay node can modify the payload without breaking the CRTA chain — each hop is cryptographically accountable.', tag: 'OT Relay' },
  { n: 4, title: 'Remote node validates VeriGate seal', detail: 'Before execution, the remote C2 node runs VeriGate locally: decompresses, re-derives the verdict, confirms CRTA chain continuity. A broken chain or REJECTED verdict blocks execution automatically.', tag: 'VeriGate' },
  { n: 5, title: 'Execution CRTA chain closes the loop', detail: 'The remote node executes and generates a closure receipt: execution outcome + timestamp + node identity, chained to the command receipt. The relay carries the closure receipt back to the operator.', tag: 'Closure Receipt' },
  { n: 6, title: 'Operator console confirms full chain closure', detail: 'The operator sees: command sent (sealed) → relay delivered (sealed) → gate VERIFIED → executed (sealed) → closure confirmed. Entire C2 loop receipted, re-derivable, auditable by a third party.', tag: 'Full Loop' },
];

// ── Codebook deployment modes ─────────────────────────────────────────────────

interface CodebookMode {
  id: string;
  label: string;
  icon: React.ReactNode;
  where: string;
  when: string;
  steps: string[];
  color: string;
  border: string;
  bg: string;
}

const CODEBOOK_MODES: CodebookMode[] = [
  {
    id: 'cloud',
    label: 'Cloud-Built Codebook',
    icon: <Globe className="w-5 h-5" />,
    where: 'Hosted training on aigoverner.com infrastructure',
    when: 'Network-connected environment; data can leave the facility',
    steps: [
      'Send representative data sample to hosted Nucleus training pipeline',
      'GCQ codebook is trained: 10-bit source alphabet → 4-bit codeword assignment',
      'Trained codebook file (.ncodebook) delivered back to your environment',
      'Deploy .ncodebook to Nucleus Encoder node — encoding begins immediately',
      'Decoder receives matching .ncodebook — no codebook exchange at runtime',
    ],
    color: 'text-violet-300',
    border: 'border-violet-500/25',
    bg: 'bg-violet-500/5',
  },
  {
    id: 'onprem',
    label: 'On-Prem Codebook Build',
    icon: <HardDrive className="w-5 h-5" />,
    where: 'Air-gapped Linux / macOS / Windows node inside the facility',
    when: 'CUI / classified data that cannot leave the facility boundary',
    steps: [
      'Install Nucleus Codebook Builder (no network required after install)',
      'Point builder at representative data samples from your domain',
      'GCQ training runs locally: iterative codebook optimization, ~minutes for typical datasets',
      'Output: .ncodebook file committed to your local key store',
      'Deploy to Encoder node in same secure enclave — zero data egress',
    ],
    color: 'text-amber-300',
    border: 'border-amber-500/25',
    bg: 'bg-amber-500/5',
  },
  {
    id: 'edge',
    label: 'Pre-Built Edge Codebook',
    icon: <Radio className="w-5 h-5" />,
    where: 'Embedded device, RTOS node, or disconnected field system',
    when: 'Fixed-domain edge deployments (sensors, RTOS, field-deployed C2)',
    steps: [
      'Select a Guardian Posse domain-standard codebook (nuclear, maritime, OT, drone, ISR)',
      'Flash .ncodebook to the Nucleus Encoder embedded firmware',
      'Encoder and Decoder share the same domain codebook — no runtime negotiation',
      'CRTA chain tags every encoded record: tamper is detectable even without connectivity',
      'Bring data back on reconnect — chain verifies at the receiving Guardian QS node',
    ],
    color: 'text-cyan-300',
    border: 'border-cyan-500/25',
    bg: 'bg-cyan-500/5',
  },
];

// ── Page ──────────────────────────────────────────────────────────────────────

type ModalId = 'cyberstack' | 'c2chain' | null;
type TabId = 'onprem' | 'c2';

export default function AiGoverner() {
  const [openModal, setOpenModal] = useState<ModalId>(null);
  const [tab, setTab] = useState<TabId>('onprem');

  const closeModal = () => setOpenModal(null);

  const getSteps = (): WorkflowStep[] => {
    if (openModal === 'cyberstack') return tab === 'onprem' ? CYBERSTACK_ONPREM : CYBERSTACK_C2;
    if (openModal === 'c2chain')   return tab === 'onprem' ? C2CHAIN_ONPREM : C2CHAIN_C2;
    return [];
  };

  const modalTitle = openModal === 'cyberstack' ? 'Cyberstack Workflow' : 'C2 Chain Workflow';
  const modalColor = openModal === 'cyberstack' ? '#EF4444' : '#8B5CF6';

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageMeta
        title="AIGoverner™ — AI Governance Platform"
        description="Guardian Posse AIGoverner: RTOS-native AI governance, quadradisic governer (TSOV/ISRI/MSOV/TPRF), C2 deployment sovereignty, maritime safety, FIPS 140-3 boundary closure, and leader-of-agents orchestration for critical infrastructure."
        path="/ai-governer"
      />

      {/* ── MODAL OVERLAY ──────────────────────────────────────────────────── */}
      <AnimatePresence>
        {openModal && (
          <motion.div
            key="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-16 overflow-y-auto"
            style={{ background: 'rgba(0,0,0,0.85)' }}
            onClick={closeModal}
          >
            <motion.div
              key="modal-panel"
              initial={{ opacity: 0, y: 32, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              className="relative w-full max-w-2xl rounded-2xl border bg-[#0D0D14] shadow-2xl"
              style={{ borderColor: `${modalColor}40` }}
              onClick={e => e.stopPropagation()}
            >
              {/* Modal header */}
              <div className="flex items-center justify-between px-6 py-4 border-b" style={{ borderColor: `${modalColor}25` }}>
                <div>
                  <div className="text-[13px] font-mono uppercase tracking-[0.3em] mb-0.5" style={{ color: `${modalColor}90` }}>
                    AI Govern-er · Nucleus Encoder/Decoder
                  </div>
                  <div className="text-lg font-bold text-white/90">{modalTitle}</div>
                </div>
                <button
                  onClick={closeModal}
                  className="p-1.5 rounded-lg hover:bg-white/8 transition-colors text-muted-foreground"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Tabs */}
              <div className="flex gap-1 px-6 pt-4">
                {(['onprem', 'c2'] as TabId[]).map(t => (
                  <button
                    key={t}
                    onClick={() => setTab(t)}
                    className={`px-4 py-1.5 rounded-lg font-mono text-xs font-bold uppercase tracking-widest transition-all ${
                      tab === t
                        ? 'text-white'
                        : 'text-muted-foreground/60 hover:text-foreground/70'
                    }`}
                    style={tab === t ? { background: `${modalColor}28`, color: modalColor } : {}}
                  >
                    {t === 'onprem' ? '🏢 On-Prem' : '📡 C2 Solution'}
                  </button>
                ))}
              </div>

              {/* Steps */}
              <div className="px-6 py-5 space-y-3">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${openModal}-${tab}`}
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-2.5"
                  >
                    {getSteps().map(step => (
                      <div key={step.n} className="flex gap-3 rounded-xl border border-border/20 bg-white/2 p-3.5">
                        <div
                          className="shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-[13px] font-black font-mono mt-0.5"
                          style={{ background: `${modalColor}22`, color: modalColor, border: `1px solid ${modalColor}40` }}
                        >
                          {step.n}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <span className="text-sm font-semibold text-white/90">{step.title}</span>
                            {step.tag && (
                              <span
                                className="text-[13px] font-mono font-bold uppercase tracking-widest rounded px-1.5 py-px"
                                style={{ color: modalColor, background: `${modalColor}18`, border: `1px solid ${modalColor}30` }}
                              >
                                {step.tag}
                              </span>
                            )}
                          </div>
                          <p className="text-[13px] text-muted-foreground/70 leading-relaxed">{step.detail}</p>
                        </div>
                      </div>
                    ))}
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Modal footer */}
              <div className="px-6 pb-5 flex items-center justify-between">
                <p className="text-[13px] font-mono text-muted-foreground/40">
                  Nucleus Encoder/Decoder · 10→4 bit · CRTA chain · not Nucleus SDK (future)
                </p>
                <Link
                  href={openModal === 'cyberstack' ? '/ai-governer-cyber' : '/ai-governance-chain'}
                  onClick={closeModal}
                  className="text-[13px] font-mono font-bold uppercase tracking-widest flex items-center gap-1 transition-colors"
                  style={{ color: modalColor }}
                >
                  Full page <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── HERO ──────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden pt-36 pb-24 px-6">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[500px] rounded-full bg-violet-600/10 blur-[120px]" />
          <div className="absolute top-20 left-1/4 w-[400px] h-[300px] rounded-full bg-cyan-500/5 blur-[80px]" />
          <div className="absolute top-20 right-1/4 w-[400px] h-[300px] rounded-full bg-amber-500/5 blur-[80px]" />
        </div>

        <div className="container mx-auto max-w-5xl relative z-10">
          <motion.div variants={stagger} initial="hidden" animate="show" className="text-center">
            <motion.div variants={fade} className="inline-flex items-center gap-2 mb-8">
              <a
                href="https://aigoverner.com/guardianposse-grid/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-violet-500/40 bg-violet-500/10 text-[13px] font-mono font-bold text-violet-300 uppercase tracking-widest hover:bg-violet-500/20 transition-all"
              >
                <Globe className="w-3 h-3" />
                aigoverner.com
                <ExternalLink className="w-2.5 h-2.5 opacity-60" />
              </a>
            </motion.div>

            {/* Brand lockup — AI Govern-er */}
            <motion.div variants={fade} className="mb-6">
              <div className="inline-flex items-baseline gap-1">
                <span
                  className="text-[72px] md:text-[96px] font-black tracking-tight leading-none"
                  style={{
                    background: 'linear-gradient(135deg, #8B5CF6 0%, #A78BFA 40%, #C4B5FD 70%, #8B5CF6 100%)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    backgroundClip: 'text',
                    filter: 'drop-shadow(0 0 40px rgba(139,92,246,0.4))',
                  }}
                >
                  AI Govern
                </span>
                <span
                  className="text-[72px] md:text-[96px] font-black tracking-tight leading-none"
                  style={{
                    background: 'linear-gradient(135deg, #00E5FF 0%, #67E8F9 50%, #00E5FF 100%)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    backgroundClip: 'text',
                    filter: 'drop-shadow(0 0 30px rgba(0,229,255,0.35))',
                  }}
                >
                  -er
                </span>
                <sup
                  className="text-[18px] font-black font-mono tracking-widest"
                  style={{ color: '#00E5FF', lineHeight: 1 }}
                >
                  RTOS
                </sup>
              </div>
            </motion.div>

            <motion.p variants={fade} className="text-2xl md:text-3xl font-light text-white/90 mb-4 leading-snug">
              The complete end-to-end AI governance platform.
            </motion.p>
            <motion.p variants={fade} className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed mb-10">
              Every AI action. Every AI decision. Every AI output. Receipted, sealed, and chained — 
              at RTOS speed, from the edge to the cloud, across every domain we operate in today.
            </motion.p>

            <motion.div variants={fade} className="flex flex-wrap items-center justify-center gap-3">
              <a
                href="https://aigoverner.com/guardianposse-grid/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg font-mono font-bold text-sm uppercase tracking-wider transition-all"
                style={{ background: '#8B5CF6', color: '#fff' }}
              >
                Visit AI Govern-er ↗
              </a>
              <button
                onClick={() => { setTab('onprem'); setOpenModal('cyberstack'); }}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg font-mono font-bold text-sm uppercase tracking-wider border border-red-500/40 text-red-300 hover:bg-red-500/10 transition-all"
              >
                Cyber Stack Workflow
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => { setTab('onprem'); setOpenModal('c2chain'); }}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg font-mono font-bold text-sm uppercase tracking-wider border border-violet-500/40 text-violet-300 hover:bg-violet-500/10 transition-all"
              >
                C2 Chain Workflow
                <ChevronRight className="w-4 h-4" />
              </button>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ── ARCHITECTURE DIAGRAM ─────────────────────────────────────────── */}
      <section className="py-20 px-6 border-t border-border/30">
        <div className="container mx-auto max-w-5xl">
          <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6 }}>
            <p className="text-[13px] font-mono uppercase tracking-[0.3em] text-violet-400/70 text-center mb-2">Architecture</p>
            <h2 className="text-3xl font-bold text-center mb-3">How AI Govern-er Works</h2>
            <p className="text-muted-foreground text-center max-w-2xl mx-auto mb-14">
              Three proven technologies — VeriGate, Nucleus^RTOS, and 163+ governance chains —
              operating as one unified platform. This is what end-to-end actually means.
            </p>
          </motion.div>

          <div className="relative">
            {/* Layer 1 */}
            <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.1 }} className="rounded-xl border border-border/50 bg-white/3 p-5 mb-3">
              <div className="text-[13px] font-mono uppercase tracking-[0.28em] text-muted-foreground/50 mb-3">Layer 1 — Any AI System or Data Source</div>
              <div className="flex flex-wrap gap-2 justify-center">
                {['Large Language Models','Computer Vision AI','Edge AI Inference','Robotics & Autonomy','Sensor Arrays','Video Telemetry','Control Systems','ISR Intelligence','Mission AI'].map(item => (
                  <span key={item} className="px-2.5 py-1 rounded border border-border/50 text-[13px] font-mono text-muted-foreground/70 bg-white/2">{item}</span>
                ))}
              </div>
            </motion.div>

            <div className="flex justify-center my-1">
              <div className="flex flex-col items-center gap-0.5">
                <div className="w-px h-4 bg-violet-500/40" />
                <div className="w-0 h-0 border-l-[5px] border-r-[5px] border-t-[6px] border-l-transparent border-r-transparent border-t-violet-500/60" />
              </div>
            </div>

            {/* Layer 2 */}
            <motion.div initial={{ opacity: 0, scale: 0.97 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ delay: 0.2 }} className="rounded-xl border-2 border-violet-500/50 bg-violet-500/5 p-6 mb-3 relative overflow-hidden">
              <div className="text-[13px] font-mono uppercase tracking-[0.28em] text-violet-400/80 mb-4 text-center">Layer 2 — AI Govern-er^RTOS Engine</div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 relative z-10">
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 text-center">
                  <Cpu className="w-5 h-5 mx-auto mb-2" style={{ color: '#F2A900' }} />
                  <div className="text-[13px] font-mono font-bold uppercase tracking-widest mb-1" style={{ color: '#F2A900' }}>GCQ Codec</div>
                  <div className="text-[13px] text-muted-foreground/60 leading-snug">Nucleus^RTOS compresses AI data 10→4 bit at real-time operating system speed</div>
                  <div className="mt-2 text-[13px] font-mono text-amber-500/60 uppercase tracking-widest">GP-#34 · Patent Filed</div>
                </div>
                <div className="rounded-lg border border-violet-500/40 bg-violet-500/8 p-4 text-center">
                  <Lock className="w-5 h-5 mx-auto mb-2 text-violet-400" />
                  <div className="text-[13px] font-mono font-bold uppercase tracking-widest text-violet-300 mb-1">CRTA Chain</div>
                  <div className="text-[13px] text-muted-foreground/60 leading-snug">Cryptographic Receipt Tag Accumulation — each event bound to all previous, unbreakable</div>
                  <div className="mt-2 text-[13px] font-mono text-violet-400/60 uppercase tracking-widest">GP-#01 · 110 Formal Proofs</div>
                </div>
                <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-4 text-center">
                  <Shield className="w-5 h-5 mx-auto mb-2" style={{ color: '#00E5FF' }} />
                  <div className="text-[13px] font-mono font-bold uppercase tracking-widest mb-1" style={{ color: '#00E5FF' }}>VeriGate Seal</div>
                  <div className="text-[13px] text-muted-foreground/60 leading-snug">Tamper-evident governance seal — input, model, output, and timestamp, immutable</div>
                  <div className="mt-2 text-[13px] font-mono text-cyan-500/60 uppercase tracking-widest">163+ Domain Chains</div>
                </div>
              </div>
            </motion.div>

            <div className="flex justify-center my-1">
              <div className="flex flex-col items-center gap-0.5">
                <div className="w-px h-4 bg-violet-500/40" />
                <div className="w-0 h-0 border-l-[5px] border-r-[5px] border-t-[6px] border-l-transparent border-r-transparent border-t-violet-500/60" />
              </div>
            </div>

            {/* Layer 3 */}
            <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.3 }} className="rounded-xl border border-border/50 bg-white/3 p-5 mb-3">
              <div className="text-[13px] font-mono uppercase tracking-[0.28em] text-muted-foreground/50 mb-3 text-center">Layer 3 — Governance Receipts</div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { icon: <FileCheck className="w-4 h-4" />, title: 'Immutable', desc: 'Every receipt is sealed at the moment of creation — retroactive edits are mathematically impossible' },
                  { icon: <Lock className="w-4 h-4" />, title: 'Chained', desc: 'Each receipt binds cryptographically to all prior receipts — a tamper breaks the entire chain' },
                  { icon: <Zap className="w-4 h-4" />, title: 'Real-Time', desc: 'Receipts generated at RTOS speed — no latency penalty, no buffering, governance at the edge' },
                  { icon: <Shield className="w-4 h-4" />, title: 'Auditable', desc: 'Any verifier can independently confirm any receipt — no dependency on Guardian Posse infrastructure' },
                ].map(item => (
                  <div key={item.title} className="flex items-start gap-2 p-3 rounded-lg border border-border/30 bg-white/2">
                    <div className="text-violet-400 mt-0.5 shrink-0">{item.icon}</div>
                    <div>
                      <div className="text-[13px] font-mono font-bold text-white/80 uppercase tracking-widest mb-1">{item.title}</div>
                      <div className="text-[13px] text-muted-foreground/55 leading-snug">{item.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>

            <div className="flex justify-center my-1">
              <div className="flex flex-col items-center gap-0.5">
                <div className="w-px h-4 bg-violet-500/40" />
                <div className="w-0 h-0 border-l-[5px] border-r-[5px] border-t-[6px] border-l-transparent border-r-transparent border-t-violet-500/60" />
              </div>
            </div>

            {/* Layer 4 */}
            <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.4 }} className="rounded-xl border border-violet-500/25 bg-violet-500/5 p-5">
              <div className="text-[13px] font-mono uppercase tracking-[0.28em] text-violet-400/70 mb-3 text-center">Layer 4 — Compliance & Audit Output</div>
              <div className="flex flex-wrap gap-2 justify-center">
                {['CMMC Level 2','FedRAMP','NRC 10 CFR','DoD 5205.07','IEC 62443','NERC CIP','FIPS 140-3','EU AI Act','ISO 42001','NIST AI RMF','ABA Legal AI','FDA 21 CFR'].map(item => (
                  <span key={item} className="px-2.5 py-1 rounded border border-violet-500/25 text-[13px] font-mono font-semibold bg-violet-500/8" style={{ color: '#A78BFA' }}>{item}</span>
                ))}
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ── NUCLEUS ENCODER/DECODER — 10→4 BIT ──────────────────────────────── */}
      <section className="py-20 px-6 border-t border-border/30">
        <div className="container mx-auto max-w-5xl">
          <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="text-center mb-12">
            <p className="text-[13px] font-mono uppercase tracking-[0.3em] text-amber-400/70 mb-2">Core Technology</p>
            <h2 className="text-3xl font-bold mb-3">Nucleus Encoder/Decoder</h2>
            <div className="inline-flex items-center gap-3 mb-4">
              <div className="flex items-center gap-2 px-4 py-2 rounded-xl border border-amber-500/30 bg-amber-500/8">
                <span className="font-mono text-2xl font-black" style={{ color: '#F2A900' }}>10-bit</span>
                <ArrowRight className="w-4 h-4 text-amber-400/60" />
                <span className="font-mono text-2xl font-black text-emerald-400">4-bit</span>
                <span className="font-mono text-xs text-muted-foreground/60 ml-1">= 60% compression</span>
              </div>
            </div>
            <p className="text-muted-foreground max-w-2xl mx-auto text-sm leading-relaxed">
              The GCQ codec maps a 10-bit source alphabet to a 4-bit codeword space using a trained codebook —
              a unique compression ratio no other governance platform achieves. Every encoded record retains its
              HMAC-SHA256 CRTA tag: compression and cryptographic integrity co-exist in the same record.
              <span className="block mt-2 text-[13px] text-muted-foreground/50 font-mono">
                Note: Nucleus SDK is a future integration — the Nucleus Encoder/Decoder is what runs today.
              </span>
            </p>
          </motion.div>

          {/* Encoder/Decoder topology */}
          <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-6 mb-8">
            <div className="text-[13px] font-mono uppercase tracking-[0.28em] text-amber-400/70 mb-5 text-center">Encoder/Decoder Topology</div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
              {/* Encoder */}
              <div className="rounded-xl border border-amber-500/30 bg-black/20 p-4">
                <div className="flex items-center gap-2 mb-3">
                  <Cpu className="w-4 h-4 text-amber-400" />
                  <span className="font-mono text-xs font-bold text-amber-300 uppercase tracking-widest">Nucleus Encoder</span>
                </div>
                <div className="space-y-1.5 text-[13px] text-muted-foreground/70">
                  <div className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />Runs where data is generated</div>
                  <div className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />Edge node, OT relay, cloud VM</div>
                  <div className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />10-bit input → 4-bit codewords</div>
                  <div className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />CRTA tag per record at encode time</div>
                </div>
              </div>

              {/* Arrow + packet */}
              <div className="flex flex-col items-center gap-2">
                <div className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">Sealed packet</div>
                <div className="flex items-center gap-1 w-full px-2">
                  <div className="flex-1 h-px bg-violet-500/30" />
                  <div className="px-2 py-1 rounded border border-violet-500/30 bg-violet-500/10 text-[13px] font-mono text-violet-300">CRTA + 4-bit</div>
                  <div className="flex-1 h-px bg-violet-500/30" />
                </div>
                <div className="text-[13px] font-mono text-muted-foreground/40">OT relay / air-gap / cloud</div>
              </div>

              {/* Decoder */}
              <div className="rounded-xl border border-cyan-500/30 bg-black/20 p-4">
                <div className="flex items-center gap-2 mb-3">
                  <Layers className="w-4 h-4 text-cyan-400" />
                  <span className="font-mono text-xs font-bold text-cyan-300 uppercase tracking-widest">Nucleus Decoder</span>
                </div>
                <div className="space-y-1.5 text-[13px] text-muted-foreground/70">
                  <div className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />Runs at Guardian QS / AI Governer node</div>
                  <div className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />VeriGate re-derives verdict offline</div>
                  <div className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />4-bit codewords → original record</div>
                  <div className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />CRTA chain verified on decode</div>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Codebook Build & Deploy */}
          <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="mb-2">
            <div className="flex items-center gap-3 mb-5">
              <div className="h-px flex-1 bg-border/30" />
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-amber-400/60" />
                <span className="font-mono text-xs uppercase tracking-widest text-muted-foreground/60">Where to Build & Deploy Your Codebook</span>
              </div>
              <div className="h-px flex-1 bg-border/30" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {CODEBOOK_MODES.map((mode, i) => (
                <motion.div
                  key={mode.id}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1 }}
                  className={`rounded-xl border ${mode.border} ${mode.bg} p-5`}
                >
                  <div className={`flex items-center gap-2 mb-1 ${mode.color}`}>
                    {mode.icon}
                    <span className="font-mono text-xs font-bold uppercase tracking-widest">{mode.label}</span>
                  </div>
                  <div className="text-[13px] text-muted-foreground/60 mb-1 flex items-center gap-1">
                    <MapPin className="w-2.5 h-2.5 shrink-0" />{mode.where}
                  </div>
                  <div className="text-[13px] text-muted-foreground/50 mb-4 italic">{mode.when}</div>
                  <ol className="space-y-1.5">
                    {mode.steps.map((s, j) => (
                      <li key={j} className="flex gap-2 text-[13px] text-muted-foreground/70 leading-relaxed">
                        <span className={`shrink-0 font-mono font-bold ${mode.color}`}>{j + 1}.</span>
                        {s}
                      </li>
                    ))}
                  </ol>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── WORKFLOW MODALS — TRIGGER CARDS ──────────────────────────────────── */}
      <section className="py-20 px-6 border-t border-border/30">
        <div className="container mx-auto max-w-5xl">
          <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="text-center mb-10">
            <p className="text-[13px] font-mono uppercase tracking-[0.3em] text-violet-400/70 mb-2">Interactive Workflows</p>
            <h2 className="text-3xl font-bold mb-3">Cyberstack &amp; C2 — Step by Step</h2>
            <p className="text-muted-foreground max-w-xl mx-auto text-sm">
              Two deployment patterns, two connectivity modes. Select a workflow to see how the Nucleus Encoder/Decoder, 
              VeriGate, and CRTA chain operate together from data source to compliance output.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Cyberstack card */}
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              className="rounded-2xl border border-red-500/25 bg-red-500/5 p-6 flex flex-col gap-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Shield className="w-4 h-4 text-red-400" />
                    <span className="font-mono text-[13px] uppercase tracking-[0.28em] text-red-400/70">AI Govern-er · Cyberstack</span>
                  </div>
                  <h3 className="text-xl font-bold text-white/90">Cybersecurity Stack Workflow</h3>
                </div>
              </div>
              <p className="text-sm text-muted-foreground/70 leading-relaxed">
                ZeroClaw scans → Nucleus Encoder seals findings (10→4 bit) → VeriGate gates each finding →
                SpiderClaw auto-reports to POAM. Available in fully air-gapped on-prem or cloud-relay C2 mode.
              </p>
              <div className="flex flex-wrap gap-2">
                {['ZeroClaw','Nucleus Encoder','VeriGate','SpiderClaw','POAM Engine'].map(t => (
                  <span key={t} className="font-mono text-[13px] border border-red-500/25 text-red-300/70 rounded px-1.5 py-0.5">{t}</span>
                ))}
              </div>
              <div className="flex gap-2 mt-auto">
                <button
                  onClick={() => { setTab('onprem'); setOpenModal('cyberstack'); }}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg font-mono text-xs font-bold uppercase tracking-widest border border-red-500/35 text-red-300 hover:bg-red-500/10 transition-all"
                >
                  <Server className="w-3.5 h-3.5" /> On-Prem
                </button>
                <button
                  onClick={() => { setTab('c2'); setOpenModal('cyberstack'); }}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg font-mono text-xs font-bold uppercase tracking-widest border border-red-500/35 text-red-300 hover:bg-red-500/10 transition-all"
                >
                  <Radio className="w-3.5 h-3.5" /> C2 Solution
                </button>
              </div>
              <Link href="/ai-governer-cyber" className="text-[13px] font-mono text-red-400/60 hover:text-red-300 transition-colors flex items-center gap-1">
                Full Cyberstack page <ArrowRight className="w-3 h-3" />
              </Link>
            </motion.div>

            {/* C2 Chain card */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              className="rounded-2xl border border-violet-500/25 bg-violet-500/5 p-6 flex flex-col gap-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Network className="w-4 h-4 text-violet-400" />
                    <span className="font-mono text-[13px] uppercase tracking-[0.28em] text-violet-400/70">AI Govern-er · C2 Chains</span>
                  </div>
                  <h3 className="text-xl font-bold text-white/90">C2 Chain Workflow</h3>
                </div>
              </div>
              <p className="text-sm text-muted-foreground/70 leading-relaxed">
                Command sealed at origin → Nucleus Encoder compresses (10→4 bit) → VeriGate gates before execution →
                execution receipt closes the loop. Full C2 audit trail, tamper-evident, air-gap or relay-connected.
              </p>
              <div className="flex flex-wrap gap-2">
                {['CRTA Seal','Nucleus Encoder','VeriGate Gate','OT/ICS Relay','Execution Receipt'].map(t => (
                  <span key={t} className="font-mono text-[13px] border border-violet-500/25 text-violet-300/70 rounded px-1.5 py-0.5">{t}</span>
                ))}
              </div>
              <div className="flex gap-2 mt-auto">
                <button
                  onClick={() => { setTab('onprem'); setOpenModal('c2chain'); }}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg font-mono text-xs font-bold uppercase tracking-widest border border-violet-500/35 text-violet-300 hover:bg-violet-500/10 transition-all"
                >
                  <Server className="w-3.5 h-3.5" /> On-Prem
                </button>
                <button
                  onClick={() => { setTab('c2'); setOpenModal('c2chain'); }}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg font-mono text-xs font-bold uppercase tracking-widest border border-violet-500/35 text-violet-300 hover:bg-violet-500/10 transition-all"
                >
                  <Radio className="w-3.5 h-3.5" /> C2 Solution
                </button>
              </div>
              <Link href="/ai-governance-chain" className="text-[13px] font-mono text-violet-400/60 hover:text-violet-300 transition-colors flex items-center gap-1">
                Full Chain page <ArrowRight className="w-3 h-3" />
              </Link>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ── THREE TECHNOLOGIES, ONE SYSTEM ──────────────────────────────── */}
      <section className="py-20 px-6 border-t border-border/30">
        <div className="container mx-auto max-w-5xl">
          <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} className="text-center mb-14">
            <p className="text-[13px] font-mono uppercase tracking-[0.3em] text-violet-400/70 mb-2">Platform Components</p>
            <h2 className="text-3xl font-bold mb-3">Three Technologies. One Platform.</h2>
            <p className="text-muted-foreground max-w-xl mx-auto">
              AI Govern-er is the commercial name for the complete Guardian Posse system.
              Each component is independently patented and operates as a standalone product —
              together they form the only end-to-end AI governance platform on the market today.
            </p>
          </motion.div>

          <motion.div variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true }} className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <motion.div variants={fade} className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-6">
              <div className="text-[13px] font-mono uppercase tracking-[0.3em] mb-3" style={{ color: '#00E5FF' }}>Component 01</div>
              <div className="text-2xl font-bold mb-1" style={{ color: '#00E5FF' }}>VeriGate</div>
              <div className="text-[13px] font-mono text-muted-foreground/60 uppercase tracking-widest mb-4">The Seal Layer</div>
              <p className="text-sm text-muted-foreground/80 leading-relaxed mb-4">
                The tamper-evident governance seal. Every AI input, model version, output, and timestamp 
                is sealed cryptographically at the exact moment it occurs. Operates across 163+ domain chains.
              </p>
              <Link href="/verigate" className="text-[13px] font-mono font-bold uppercase tracking-widest hover:text-cyan-400 transition-colors" style={{ color: '#00E5FF' }}>VeriGate Spec →</Link>
            </motion.div>

            <motion.div variants={fade} className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-6">
              <div className="text-[13px] font-mono uppercase tracking-[0.3em] text-amber-400/70 mb-3">Component 02</div>
              <div className="inline-flex items-baseline gap-0.5 mb-1">
                <span className="text-2xl font-bold" style={{ color: '#F2A900' }}>Nucleus</span>
                <sup className="text-[13px] font-bold font-mono" style={{ color: '#00FFC8' }}>RTOS</sup>
              </div>
              <div className="text-[13px] font-mono text-muted-foreground/60 uppercase tracking-widest mb-4">The Codec Layer</div>
              <p className="text-sm text-muted-foreground/80 leading-relaxed mb-4">
                Guardian Posse's GCQ compression codec (10→4 bit) and CRTA cryptographic chain. 
                Encodes and seals AI data at real-time operating system speed — no latency, 
                no gaps, operable at the edge and offline. Nucleus SDK is a future integration.
              </p>
              <Link href="/neurpac-how-it-works" className="text-[13px] font-mono font-bold uppercase tracking-widest text-amber-400 hover:text-amber-300 transition-colors">How Nucleus Works →</Link>
            </motion.div>

            <motion.div variants={fade} className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-6">
              <div className="text-[13px] font-mono uppercase tracking-[0.3em] text-violet-400/70 mb-3">Component 03</div>
              <div className="text-2xl font-bold text-violet-300 mb-1">163+ Chains</div>
              <div className="text-[13px] font-mono text-muted-foreground/60 uppercase tracking-widest mb-4">The Domain Layer</div>
              <p className="text-sm text-muted-foreground/80 leading-relaxed mb-4">
                Domain-specific governance chains across every vertical we operate in — 
                water, nuclear, maritime, drone, space, robotics, legal, ISR, and critical infrastructure.
                Each chain is independently provable.
              </p>
              <Link href="/ai-governance-chain" className="text-[13px] font-mono font-bold uppercase tracking-widest text-violet-300 hover:text-violet-200 transition-colors">See All Chains →</Link>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ── BY THE NUMBERS ───────────────────────────────────────────────── */}
      <section className="py-16 px-6 border-t border-border/30 bg-white/1">
        <div className="container mx-auto max-w-5xl">
          <motion.div variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true }} className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
            {[
              { value: '163+', label: 'Governance Chains', desc: 'Across 14 operational domains' },
              { value: '110',  label: 'Formal Proofs',     desc: 'Machine-verified properties' },
              { value: '28+',  label: 'Patent Filings',    desc: 'Filed July 2026 · Pending' },
              { value: '10→4', label: 'Bit Compression',   desc: 'Unique GCQ codec · 60% reduction' },
            ].map(item => (
              <motion.div key={item.label} variants={fade} className="p-4">
                <div className="text-4xl font-black mb-1" style={{ color: '#8B5CF6' }}>{item.value}</div>
                <div className="text-sm font-semibold text-white/80 mb-1">{item.label}</div>
                <div className="text-[13px] text-muted-foreground/50">{item.desc}</div>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ── AI GOV^RND — LEADER OF AGENTS ───────────────────────────────────── */}
      <section className="py-24 px-6 border-t border-violet-500/20" style={{ background: 'radial-gradient(ellipse 80% 60% at 50% 0%, rgba(139,92,246,0.08) 0%, transparent 70%)' }}>
        <div className="container mx-auto max-w-5xl">

          {/* Badge + headline */}
          <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="text-center mb-16">
            <div className="inline-flex items-center gap-2 mb-5">
              <span className="font-mono text-[13px] uppercase tracking-[0.3em] text-violet-400/70 border border-violet-400/20 rounded px-3 py-1">FAM-GL · GP-#649–#703 · PCM-DXXXVI–DXC</span>
            </div>
            <div className="flex items-baseline justify-center gap-1 mb-4">
              <span className="text-5xl md:text-6xl font-black" style={{ color: '#8B5CF6' }}>AI Gov</span>
              <sup className="text-3xl font-black font-mono" style={{ color: '#00E5FF' }}>rnd</sup>
            </div>
            <p className="text-xl text-white/70 mb-3 font-semibold tracking-wide">PCM^RTOS Guardian Posse Leader of Agents · Watcher of Actions</p>
            <p className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              <em className="text-violet-300 not-italic font-semibold">"Already governed"</em> — past tense, because the approval and its cryptographic proof exist{' '}
              <strong className="text-white">before</strong> the action executes. Sub-1ms. No security risk can happen when you have each other's backs.
              That's not a rule — that's <span className="text-violet-300 font-bold">Family</span>.
            </p>
          </motion.div>

          {/* Family topology diagram */}
          <motion.div initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.1 }} className="mb-16">
            <div className="text-center mb-8">
              <p className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground/50">Family Coverage Topology · GLWT-CR Committed at Deployment</p>
            </div>

            {/* Outer ring: 4 agents */}
            <div className="relative max-w-2xl mx-auto">
              {/* Leader in center */}
              <div className="flex justify-center mb-2">
                <div className="relative">
                  <div className="rounded-xl border-2 border-violet-400/60 bg-violet-400/10 px-6 py-3 text-center shadow-lg shadow-violet-500/20">
                    <div className="flex items-center gap-2 justify-center mb-1">
                      <Shield className="w-4 h-4 text-violet-400" />
                      <span className="font-bold text-sm text-violet-300">AI Gov^rnd</span>
                    </div>
                    <div className="font-mono text-[13px] text-violet-400/70 uppercase tracking-widest">Leader of Agents</div>
                    <div className="font-mono text-[13px] text-muted-foreground/40 mt-0.5">also watched · eye-level authority</div>
                  </div>
                  {/* Down arrow to pairs */}
                  <div className="flex justify-center mt-1">
                    <div className="w-px h-6 bg-violet-400/30" />
                  </div>
                </div>
              </div>

              {/* Two pairs side by side */}
              <div className="grid grid-cols-2 gap-6">
                {/* Pair A-B */}
                <div className="rounded-xl border border-cyan-400/25 bg-cyan-400/5 p-4">
                  <div className="text-center text-[13px] font-mono uppercase tracking-widest text-cyan-400/60 mb-3">Pair Alpha</div>
                  <div className="space-y-2">
                    {['Agent A', 'Agent B'].map((agent, i) => (
                      <div key={agent} className="rounded-lg border border-cyan-400/20 bg-cyan-400/5 px-3 py-2 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                          <span className="font-mono text-xs font-bold text-cyan-300">{agent}</span>
                        </div>
                        <div className="font-mono text-[13px] text-muted-foreground/50">
                          watches {i === 0 ? 'B' : 'A'}'s back
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="text-center mt-3">
                    <div className="inline-flex items-center gap-1 font-mono text-[13px] text-cyan-400/60">
                      <span>A ↔ B</span>
                      <CheckCheck className="w-3 h-3" />
                      <span>mutual</span>
                    </div>
                  </div>
                </div>

                {/* Pair C-D */}
                <div className="rounded-xl border border-emerald-400/25 bg-emerald-400/5 p-4">
                  <div className="text-center text-[13px] font-mono uppercase tracking-widest text-emerald-400/60 mb-3">Pair Bravo</div>
                  <div className="space-y-2">
                    {['Agent C', 'Agent D'].map((agent, i) => (
                      <div key={agent} className="rounded-lg border border-emerald-400/20 bg-emerald-400/5 px-3 py-2 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Cpu className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="font-mono text-xs font-bold text-emerald-300">{agent}</span>
                        </div>
                        <div className="font-mono text-[13px] text-muted-foreground/50">
                          watches {i === 0 ? 'D' : 'C'}'s back
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="text-center mt-3">
                    <div className="inline-flex items-center gap-1 font-mono text-[13px] text-emerald-400/60">
                      <span>C ↔ D</span>
                      <CheckCheck className="w-3 h-3" />
                      <span>mutual</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Coverage guarantee */}
              <div className="mt-4 rounded-lg border border-violet-400/20 bg-violet-400/5 p-3 text-center">
                <p className="font-mono text-[13px] text-violet-300">
                  Every agent has exactly <strong>one peer watcher</strong> and is watching one peer back.{' '}
                  Gov^rnd leader watches all 4 — and is also watched.{' '}
                  <span className="text-muted-foreground/60">No single point of failure. No unilateral action. No blind spots.</span>
                </p>
              </div>
            </div>
          </motion.div>

          {/* Receipt ticker */}
          <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 0.15 }} className="rounded-xl border border-violet-400/20 bg-violet-400/5 p-5 mb-16">
            <div className="flex items-center gap-2 mb-3">
              <Activity className="w-4 h-4 text-violet-400" />
              <span className="font-mono text-[13px] text-violet-400 uppercase tracking-widest">Live Gov^rnd Receipt Chain</span>
              <span className="w-2 h-2 rounded-full bg-violet-400 animate-pulse ml-auto" />
            </div>
            <GovRndTicker />
          </motion.div>

          {/* 4 invention cards */}
          <div className="grid sm:grid-cols-2 gap-5 mb-12">
            {[
              {
                id: 'GLDR-CR', gp: 'GP-#649', pcm: 'PCM-DXXXVI', stage: PATENT_649.stage,
                color: 'text-violet-400', border: 'border-violet-400/25', bg: 'bg-violet-400/5',
                icon: <Shield className="w-4 h-4" />,
                title: 'Leader Dispatch Receipt',
                sub: '< 1ms pre-dispatch approval — already governed before execution',
                body: 'Before any agent action is dispatched, GLDR-CR chains from the acting agent\'s last CRTA tag. The approval exists before the action runs. "Already governed" is not a metaphor — it\'s a cryptographic fact.',
                claims: ['Pre-dispatch: proof exists before execution', 'Sub-1ms: governance adds < 1ms latency', 'Agent identity + watcher IDs embedded', 'Leader cannot approve without chain context'],
              },
              {
                id: 'GLWT-CR', gp: 'GP-#650', pcm: 'PCM-DXXXVII', stage: PATENT_650.stage,
                color: 'text-cyan-400', border: 'border-cyan-400/25', bg: 'bg-cyan-400/5',
                icon: <Eye className="w-4 h-4" />,
                title: 'Mutual Watcher Topology Receipt',
                sub: 'A watches B · B watches A · topology CRTA-committed at deployment',
                body: 'The full (watcher, watched) assignment is committed to a GLWT-CR receipt at init. Any agent acting outside its watched scope triggers a topology violation event — receipted and surfaced to the leader. Eye-level authority: the leader is also watched.',
                claims: ['Every agent has exactly one peer watcher', 'Topology committed to CRTA at deployment time', 'Scope violations produce receipted violation events', 'Leader\'s own actions are also watched — none above'],
              },
              {
                id: 'GLQS-CR', gp: 'GP-#651', pcm: 'PCM-DXXXVIII', stage: PATENT_651.stage,
                color: 'text-emerald-400', border: 'border-emerald-400/25', bg: 'bg-emerald-400/5',
                icon: <CheckCheck className="w-4 h-4" />,
                title: '4-Way Family Quorum Seal',
                sub: 'All 4 watcher confirmations chain into one seal before deployment actions',
                body: 'For deployment-class actions — first deploy, kernel swap, governance config change — all 4 mutual-coverage pairs must sign. The quorum fold is a pure HMAC operation: < 4ms even distributed. No unilateral deployment is possible.',
                claims: ['Unanimous quorum required for deployment-class actions', '4 GLWT-CR counter-signatures fold into one GLQS-CR seal', 'Action class gate: routine vs deployment vs audit boundary', '< 4ms quorum fold — pure HMAC, no consensus overhead'],
              },
              {
                id: 'GLSD-CR', gp: 'GP-#652', pcm: 'PCM-DXXXIX', stage: PATENT_652.stage,
                color: 'text-amber-400', border: 'border-amber-400/25', bg: 'bg-amber-400/5',
                icon: <Users className="w-4 h-4" />,
                title: 'Gov^rnd Sovereignty Declaration',
                sub: 'From first deployment to last — entire family posture in one receipt',
                body: 'The annual posture declaration chains every agent\'s last CRTA head, all watcher assignments, and the cumulative quorum count into one HMAC-sealed artifact. The GLSD-CR is the top-level evidence an auditor needs to verify the entire family operated under continuous mutual-coverage governance.',
                claims: ['All agent chain heads + all watcher assignments in one receipt', 'Period binding: start + end timestamps committed to seal', 'From genesis GLWT-CR (first deploy) to latest GLQS-CR (last action)', 'Third-party verifiable without access to individual agent chains'],
              },
            ].map((inv, i) => (
              <motion.div key={inv.id}
                variants={fade} initial="hidden" whileInView="show" viewport={{ once: true }}
                transition={{ delay: i * 0.07 }}
                className={`rounded-xl border ${inv.border} ${inv.bg} p-5`}>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className={inv.color}>{inv.icon}</span>
                    <span className={`font-mono text-xs font-bold ${inv.color}`}>{inv.id}</span>
                    <span className="font-mono text-[13px] text-muted-foreground/40 border border-border/30 rounded px-1.5 py-0.5">{inv.stage}</span>
                  </div>
                  <span className="font-mono text-[13px] text-muted-foreground/30">{inv.pcm}</span>
                </div>
                <div className="font-bold text-sm mb-1">{inv.title}</div>
                <div className={`font-mono text-[13px] mb-2 ${inv.color} opacity-70`}>{inv.gp} · {inv.sub}</div>
                <p className="text-xs text-muted-foreground mb-3 leading-relaxed">{inv.body}</p>
                <ul className="space-y-1">
                  {inv.claims.map(c => (
                    <li key={c} className="flex items-start gap-1.5 text-[13px] text-muted-foreground/60">
                      <span className={`${inv.color} mt-0.5 shrink-0`}>›</span>
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              </motion.div>
            ))}
          </div>

          {/* Gov^rnd Certainty Extension */}
          <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.1 }}
            className="mb-6 mt-2">
            <div className="flex items-center gap-3 mb-3">
              <span className="font-mono text-[13px] uppercase tracking-[0.3em] text-cyan-400/70 border border-cyan-400/20 rounded px-3 py-1">Certainty Extension · GP-#699–#703 · PCM-DLXXXVI–DXC</span>
            </div>
            <h3 className="text-xl font-bold text-white mb-2">The Governer Governs <span className="text-cyan-400">Itself.</span></h3>
            <p className="text-sm text-muted-foreground/60 max-w-2xl leading-relaxed">
              Confidence. Integrity over time. Sub-agent trust. Correction chain. Constitutional bounds.
              Five receipts that close the remaining certainty gaps — so Gov^rnd operates with 100% provable scope, not assumed authority.
            </p>
          </motion.div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 mb-12">
            {[
              {
                id: 'AGCR', gp: 'GP-#699', pcm: 'PCM-DLXXXVI', stage: PATENT_699.stage,
                color: 'text-cyan-400', border: 'border-cyan-400/25', bg: 'bg-cyan-400/5',
                icon: <Zap className="w-4 h-4" />,
                title: 'AI Governer Confidence Receipt',
                sub: 'Confidence sealed before execution — hold is receipted, not logged',
                body: 'Before any AI Governer decision takes effect, the confidence score is sealed in a CRTA receipt. agcrTag = HMAC of decision ID, confidence score, method, uncertainty bounds, sample count. Below-threshold decisions are held for human review — and that hold is receipted. The first system where AI confidence is a governance artifact, not a logged number.',
                claims: ['Confidence sealed before decision executes — not logged after', 'Below-threshold hold is itself a receipted event', 'Confidence method bound — auditor knows HOW confidence was calculated', 'Uncertainty bounds sealed — point estimate alone is insufficient'],
              },
              {
                id: 'GITR', gp: 'GP-#700', pcm: 'PCM-DLXXXVII', stage: PATENT_700.stage,
                color: 'text-violet-400', border: 'border-violet-400/25', bg: 'bg-violet-400/5',
                icon: <Shield className="w-4 h-4" />,
                title: 'Governer Integrity Temporal Receipt',
                sub: 'Governer self-attests its own weight integrity — drift = GITR_ALERT',
                body: 'The AI Governer\'s own model state is receipted at scheduled checkpoints, independent of inference scheduling. gitrTag = HMAC of checkpoint ID, model hash, drift score against last clean hash. If drift exceeds threshold, GITR_ALERT fires. Gradual weight corruption goes undetected between inference calls in every other system. Not here.',
                claims: ['Periodic self-attestation — Governer proves its own integrity, not just output', 'Drift score between checkpoints — sustained corruption detectable before it acts', 'GITR_ALERT receipted — anomaly documented at discovery, not post-incident', 'Checkpoint interval and inference rate are independent schedules'],
              },
              {
                id: 'MATS', gp: 'GP-#701', pcm: 'PCM-DLXXXVIII', stage: PATENT_701.stage,
                color: 'text-emerald-400', border: 'border-emerald-400/25', bg: 'bg-emerald-400/5',
                icon: <Network className="w-4 h-4" />,
                title: 'Multi-Agent Trust Spine',
                sub: 'Sub-agent output must carry a receipt — untrusted = quarantined, not ignored',
                body: 'When the AI Governer orchestrates multiple agents, each agent\'s output must carry a MATS receipt before the Governer acts on it. matsTag = HMAC of agent ID, model hash, task ID, output hash, Governer chain head. An agent that cannot produce a valid matsTag has its output quarantined — and quarantine is itself a receipted event.',
                claims: ['Per-agent receipt required before Governer acts on output', 'Governer chain head bound — matsTag cannot be replayed to a different Governer', 'Agent model hash in receipt — agent substitution attack is detectable', 'Quarantine is a receipted event — not a silent filter'],
              },
              {
                id: 'GRCB', gp: 'GP-#702', pcm: 'PCM-DLXXXIX', stage: PATENT_702.stage,
                color: 'text-amber-400', border: 'border-amber-400/25', bg: 'bg-amber-400/5',
                icon: <Activity className="w-4 h-4" />,
                title: 'Governer Rollback Chain Binding',
                sub: 'Rollback seals which receipt was invalidated and why — no silent corrections',
                body: 'When a Governer decision must be rolled back — because evidence emerges that a prior receipt was invalid — the rollback is itself a CRTA governance event. grcbTag seals the rolled-back decision ID, the invalidated receipt head, rollback reason, authority ID, and replacement decision ID. Auditor traces: original → invalidation → rollback → replacement. No silent corrections.',
                claims: ['Rollback is a CRTA event — no silent corrections ever', 'Invalidated receipt head bound — auditor knows exactly which prior receipt was wrong', 'Authority-gated — unauthorized rollback produces invalid grcbTag', 'Complete correction chain fully traceable by third-party auditor'],
              },
              {
                id: 'AGCC', gp: 'GP-#703', pcm: 'PCM-DXC', stage: PATENT_703.stage,
                color: 'text-rose-400', border: 'border-rose-400/25', bg: 'bg-rose-400/5',
                icon: <BookOpen className="w-4 h-4" />,
                title: 'AI Governer Constitutional Constraint Chain',
                sub: '100% certainty anchor — bounds sealed at period start, every decision validated',
                body: 'The AI Governer\'s operating constraints — allowed decision types, escalation thresholds, restricted domains, authority scope — are sealed in a constitutional receipt at the start of each operating period. Every decision is validated against the active AGCC receipt. An AGCC_VIOLATION receipt is admissible proof the Governer exceeded its bounds. The Governer proves it operated within a known, receipted constitution for the entire period.',
                claims: ['Constitutional constraints sealed before first decision — no retroactive scope expansion', 'Every decision validated against active AGCC receipt — violation is receipted, not silently blocked', 'AGCC_VIOLATION is admissible evidence of Governer boundary breach', 'Period binding: constitution version + date → one receipt proves full-period compliance'],
              },
            ].map((inv, i) => (
              <motion.div key={inv.id}
                variants={fade} initial="hidden" whileInView="show" viewport={{ once: true }}
                transition={{ delay: i * 0.07 }}
                className={`rounded-xl border ${inv.border} ${inv.bg} p-5`}>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className={inv.color}>{inv.icon}</span>
                    <span className={`font-mono text-xs font-bold ${inv.color}`}>{inv.id}</span>
                    <span className="font-mono text-[13px] text-muted-foreground/40 border border-border/30 rounded px-1.5 py-0.5">{inv.stage}</span>
                  </div>
                  <span className="font-mono text-[13px] text-muted-foreground/30">{inv.pcm}</span>
                </div>
                <div className="font-bold text-sm mb-1">{inv.title}</div>
                <div className={`font-mono text-[13px] mb-2 ${inv.color} opacity-70`}>{inv.gp} · {inv.sub}</div>
                <p className="text-xs text-muted-foreground mb-3 leading-relaxed">{inv.body}</p>
                <ul className="space-y-1">
                  {inv.claims.map(c => (
                    <li key={c} className="flex items-start gap-1.5 text-[13px] text-muted-foreground/60">
                      <span className={`${inv.color} mt-0.5 shrink-0`}>›</span>
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              </motion.div>
            ))}
          </div>

          {/* Philosophy statement */}
          <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.2 }}
            className="rounded-xl border border-violet-400/30 bg-gradient-to-br from-violet-400/8 to-transparent p-8 text-center">
            <div className="text-4xl mb-4">🛡</div>
            <blockquote className="text-lg font-semibold text-white/90 mb-3 max-w-2xl mx-auto leading-relaxed">
              "None is above having someone watch their back. Not the leader. Not the platform. Not the agents.
              That's not hierarchy — that's{' '}
              <span className="text-violet-300">Family</span>."
            </blockquote>
            <p className="text-sm text-muted-foreground/60 font-mono uppercase tracking-widest">
              AI Gov^rnd · Guardian Posse · BEFORE the first deployment. UNTIL the last.
            </p>
          </motion.div>

        </div>
      </section>

      {/* ── DOMAIN COVERAGE ──────────────────────────────────────────────── */}
      <section className="py-20 px-6 border-t border-border/30">
        <div className="container mx-auto max-w-5xl">
          <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} className="text-center mb-12">
            <p className="text-[13px] font-mono uppercase tracking-[0.3em] text-violet-400/70 mb-2">Coverage</p>
            <h2 className="text-3xl font-bold mb-3">Every Domain. Today.</h2>
            <p className="text-muted-foreground max-w-xl mx-auto">
              AI Govern-er is not a roadmap item. These governance chains are deployed and operational right now.
            </p>
          </motion.div>

          <motion.div variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true }} className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {[
              { domain: 'Critical Infrastructure', chains: 8,  color: 'border-cyan-500/25 text-cyan-300' },
              { domain: 'Nuclear D&D',              chains: 8,  color: 'border-yellow-500/25 text-yellow-300' },
              { domain: 'Water & Environment',      chains: 5,  color: 'border-blue-500/25 text-blue-300' },
              { domain: 'OT / Industrial Control',  chains: 4,  color: 'border-orange-500/25 text-orange-300' },
              { domain: 'Maritime & Aerospace',     chains: 6,  color: 'border-teal-500/25 text-teal-300' },
              { domain: 'Drone & UAS',              chains: 5,  color: 'border-violet-500/25 text-violet-300' },
              { domain: 'AI Governance Core',       chains: 6,  color: 'border-purple-500/25 text-purple-300' },
              { domain: 'C2 & Relay',               chains: 5,  color: 'border-rose-500/25 text-rose-300' },
              { domain: 'Robotics & Autonomy',      chains: 9,  color: 'border-emerald-500/25 text-emerald-300' },
              { domain: 'Space & ISR',              chains: 7,  color: 'border-sky-500/25 text-sky-300' },
              { domain: 'Legal & Compliance',       chains: 9,  color: 'border-amber-500/25 text-amber-300' },
              { domain: 'Physics-Informed AI',      chains: 4,  color: 'border-fuchsia-500/25 text-fuchsia-300' },
            ].map(item => (
              <motion.div key={item.domain} variants={fade} className={`rounded-lg border bg-white/2 p-3 ${item.color.split(' ')[0]}`}>
                <div className={`text-[13px] font-mono font-semibold mb-1 ${item.color.split(' ')[1]}`}>{item.domain}</div>
                <div className="text-[13px] text-muted-foreground/50">{item.chains} governance chains</div>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ── CTA ──────────────────────────────────────────────────────────── */}
      <section className="py-20 px-6 border-t border-border/30">
        <div className="container mx-auto max-w-3xl text-center">
          <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
            <div className="flex items-baseline justify-center gap-1 mb-4">
              <span className="text-3xl font-black" style={{ color: '#8B5CF6' }}>AI Gov</span>
              <sup className="text-xl font-black font-mono" style={{ color: '#00E5FF' }}>rnd</sup>
              <span className="text-3xl font-black text-white/30 mx-2">·</span>
              <span className="text-3xl font-black" style={{ color: '#8B5CF6' }}>AI Govern</span>
              <span className="text-3xl font-black" style={{ color: '#00E5FF' }}>-er</span>
              <sup className="text-[14px] font-black font-mono" style={{ color: '#00E5FF' }}>RTOS</sup>
            </div>
            <p className="text-xl text-white/80 mb-2">Already governed. Before it runs. Every time.</p>
            <p className="text-muted-foreground mb-8 max-w-xl mx-auto">
              Guardian Posse is the only platform delivering a Family-topology mutual-coverage 
              governance chain — where every agent has a watcher, the leader is also watched, 
              and every action is cryptographically approved before it executes.
            </p>
            <div className="flex flex-wrap gap-3 justify-center">
              <a
                href="https://aigoverner.com/guardianposse-grid/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg font-mono font-bold text-sm uppercase tracking-wider text-white transition-all hover:opacity-90"
                style={{ background: 'linear-gradient(135deg, #7C3AED, #8B5CF6)' }}
              >
                <Globe className="w-4 h-4" />
                aigoverner.com ↗
              </a>
              <button
                onClick={() => { setTab('onprem'); setOpenModal('cyberstack'); }}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg font-mono font-bold text-sm uppercase tracking-wider border border-red-500/40 text-red-300 hover:bg-red-500/10 transition-all"
              >
                <Shield className="w-4 h-4" />
                Cyberstack Workflow
              </button>
              <button
                onClick={() => { setTab('onprem'); setOpenModal('c2chain'); }}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg font-mono font-bold text-sm uppercase tracking-wider border border-violet-500/40 text-violet-300 hover:bg-violet-500/10 transition-all"
              >
                <Boxes className="w-4 h-4" />
                C2 Chain Workflow
              </button>
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg font-mono font-bold text-sm uppercase tracking-wider border border-border/40 text-muted-foreground hover:text-foreground hover:border-border/60 transition-all"
              >
                Request a Briefing
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

    </div>
  );
}
