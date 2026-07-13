// HumanoidRtos.tsx
// PCM^bot — RTOS Selection Guide for Humanoid Robots
// Domain-specific guide: which RTOS to target, what cert path it opens,
// which FAM-HR innovations run on it
// GP-DOC-HR-004 · Revision 01 · 2026-07-13 · Status: Prototype

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Header } from '@/components/Header';
import { Link } from 'wouter';
import { ArrowLeft, ArrowRight, ChevronDown, ChevronUp, AlertTriangle, Cpu } from 'lucide-react';

const fade = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } };

const TAG: Record<string, string> = {
  Built:       'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  Proposed:    'bg-sky-500/15 text-sky-400 border-sky-500/30',
  Precondition:'bg-sky-500/15 text-sky-300 border-sky-500/30',
  Conditional: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/30',
  Boundary:    'bg-lime-400/15 text-lime-400 border-lime-400/30',
};
function Pill({ label }: { label: string }) {
  return (
    <span className={`font-mono text-[9px] uppercase tracking-widest px-2 py-0.5 border rounded-sm ${TAG[label] ?? 'border-border text-muted-foreground'}`}>
      {label}
    </span>
  );
}

// ── Domain data ───────────────────────────────────────────────────────────────

interface RtosOption {
  id: string;
  name: string;
  vendor: string;
  recommended: boolean;
  certPath: string;
  standards: string[];
  atombeamStatus: string;
  strengths: string[];
  tradeoffs: string;
  famHrBridge: { gp: string; code: string; note: string; seal: string }[];
  note: string;
}

interface Domain {
  id: string;
  label: string;
  subtitle: string;
  primaryStandards: string[];
  safetyClass: string;
  options: RtosOption[];
}

const DOMAINS: Domain[] = [
  {
    id: 'industrial',
    label: 'Industrial & Collaborative Robots',
    subtitle: 'Factory floor, warehouse automation, human-robot collaboration',
    primaryStandards: ['ISO 10218-1/2', 'ISO/TS 15066', 'IEC 61508 SIL-2', 'IEC 62061'],
    safetyClass: 'SIL-2 / PLd',
    options: [
      {
        id: 'qnx-industrial',
        name: 'QNX Neutrino RTOS',
        vendor: 'BlackBerry QNX',
        recommended: true,
        certPath: 'QNX OS for Safety: ISO 26262 ASIL D, IEC 61508 SIL 3, IEC 62304 Class C — vendor-certified configurations available. SIL-2 achieved at RTOS layer; application-level SIL-2 requires separate assessment.',
        standards: ['ISO 26262 ASIL D', 'IEC 61508 SIL 3', 'IEC 62304 Class C', 'ISO/SAE 21434 (TÜV-assessed)', 'POSIX PSE52'],
        atombeamStatus: 'Precondition',
        strengths: [
          'Strongest vendor-certified SIL-3 posture of any commercial RTOS',
          'Microkernel architecture: faults in robot application do not propagate to safety kernel',
          'POSIX PSE52 enables clean port of the PCM^bot C++ codec core',
          'Proven in automotive (steering, braking) — analogous to robot actuator safety criticality',
        ],
        tradeoffs: 'Commercial license required. No QNX SDP in this repo; integration layer is structural (stub headers) only — not a wr-cc or qcc build. On-target run requires a QNX license and hardware.',
        famHrBridge: [
          { gp: 'GP-#162', code: 'PMR-CR', note: 'Persistent memory receipts survive QNX partition restart — safety kernel remains running while application partition restores cognitive state.', seal: 'Built' },
          { gp: 'GP-#163', code: 'SFC-CR', note: 'QNX pulse-based IPC is the ideal transport for SFC-CR sensor-fusion receipts — low-latency, priority-inheriting, deterministic.', seal: 'Built' },
          { gp: 'GP-#159', code: 'ZTA-MR', note: 'QNX microkernel partitioning enforces the hardware isolation that ZTA-MR attests. The receipt proves the partition boundary held.', seal: 'Built' },
          { gp: 'GP-#167', code: 'HTR-SR', note: 'ISO/TS 15066 human-proximity sensing runs in a safety-critical QNX partition; HTR-SR receipts the proximity event before any actuation response.', seal: 'Proposed' },
        ],
        note: 'QNX is the recommended RTOS for industrial humanoids operating under ISO/TS 15066. The microkernel separation between the safety-critical motion control partition and the AI inference partition is architecturally aligned with how PCM^bot receipts are structured.',
      },
      {
        id: 'vxworks-industrial',
        name: 'VxWorks Cert Edition',
        vendor: 'Wind River',
        recommended: false,
        certPath: 'VxWorks Cert Edition: DO-178C, IEC 61508, IEC 62304, ISO 26262. Well-established in industrial control; used in ABB, FANUC, and KUKA robot controllers.',
        standards: ['DO-178C', 'IEC 61508', 'IEC 62304', 'ISO 26262'],
        atombeamStatus: 'Precondition',
        strengths: [
          'Deepest industrial robot precedent of any commercial RTOS',
          'Wind River Studio provides DO-178C-grade toolchain and traceability',
          'Large existing ecosystem of industrial robot drivers and middleware',
        ],
        tradeoffs: 'Higher certification cost than QNX for automotive-grade deployments. Less favorable POSIX conformance than QNX for porting the PCM^bot codec core.',
        famHrBridge: [
          { gp: 'GP-#162', code: 'PMR-CR', note: 'VxWorks task restart with RTP (Real-Time Process) isolation supports PMR-CR cognitive state recovery.', seal: 'Built' },
          { gp: 'GP-#164', code: 'ETC-SR', note: 'VxWorks message queues are the natural transport for ETC-SR task continuity receipts across robot partition boundaries.', seal: 'Built' },
        ],
        note: 'VxWorks is the stronger choice when an existing wind-river toolchain is in place or when DO-178C lineage is required. For greenfield humanoid development, QNX POSIX conformance gives a smoother PCM^bot port.',
      },
    ],
  },
  {
    id: 'medical',
    label: 'Medical & Surgical Robots',
    subtitle: 'Surgical assistance, rehabilitation, clinical care humanoids',
    primaryStandards: ['IEC 62304 Class C', 'IEC 60601-1', 'FDA 21 CFR Part 11', 'ISO 14971'],
    safetyClass: 'Class C SaMD / SIL-3',
    options: [
      {
        id: 'integrity-medical',
        name: 'INTEGRITY-178 tuMP',
        vendor: 'Green Hills Software',
        recommended: true,
        certPath: 'DO-178C DAL A, Common Criteria EAL 6+, FACE Technical Standard. EAL 6+ is the highest CC level achievable in a commercially available RTOS — required for implantable-adjacent and surgical applications where a software fault is life-critical.',
        standards: ['DO-178C DAL A', 'Common Criteria EAL 6+', 'FACE Technical Standard'],
        atombeamStatus: 'Conditional',
        strengths: [
          'EAL 6+ is the highest assurance level of any commercial RTOS',
          'Hardware separation kernel — spatial and temporal partitioning enforced in hardware, not software',
          'Used in FDA-cleared surgical systems (da Vinci surgical robot lineage)',
          'Single failure containment: a fault in the AI inference partition cannot propagate to the motion control partition',
        ],
        tradeoffs: 'High acquisition and certification cost. Conditional posture — pursued only when a customer\'s assurance level requires it, under separate written validation. Not the default delivery.',
        famHrBridge: [
          { gp: 'GP-#162', code: 'PMR-CR', note: 'INTEGRITY-178 hardware partitioning ensures PMR-CR receipts written by the safety partition cannot be modified by the AI inference partition — the strongest tamper-evidence guarantee available.', seal: 'Built' },
          { gp: 'GP-#159', code: 'ZTA-MR', note: 'EAL 6+ hardware separation IS the ZTA enforcement boundary. ZTA-MR receipts the partition crossing event — completing the audit chain from hardware enforcement to compliance record.', seal: 'Built' },
          { gp: 'GP-#168', code: 'FUA-SR', note: 'INTEGRITY-178 firmware update requires a separate signed package; FUA-SR receipts the pre/post cognitive state around that update event.', seal: 'Proposed' },
        ],
        note: 'INTEGRITY-178 is the only appropriate RTOS for surgical humanoids where a single actuator fault causes irreversible patient harm. The EAL 6+ hardware separation kernel directly maps to PCM^bot\'s partition-based receipt architecture.',
      },
      {
        id: 'qnx-medical',
        name: 'QNX Neutrino (IEC 62304)',
        vendor: 'BlackBerry QNX',
        recommended: false,
        certPath: 'QNX OS for Safety: IEC 62304 Class C (medical software), ISO 26262 ASIL D. Lower cost than INTEGRITY-178; appropriate for non-implantable medical robots where EAL 6+ is not mandated.',
        standards: ['IEC 62304 Class C', 'ISO 26262 ASIL D', 'IEC 61508 SIL 3'],
        atombeamStatus: 'Precondition',
        strengths: [
          'IEC 62304 Class C certification is the medical software standard for highest-risk SaMD',
          'Lower cost than INTEGRITY-178 for rehabilitation / care robots where EAL 6+ is not required',
          'POSIX conformance makes PCM^bot core port straightforward',
        ],
        tradeoffs: 'EAL 4+ (QNX) vs EAL 6+ (INTEGRITY-178) — for surgical applications, EAL 4+ may not satisfy the FDA predicate device standard. Assess independently.',
        famHrBridge: [
          { gp: 'GP-#163', code: 'SFC-CR', note: 'Medical sensor fusion (force/torque, endoscope vision, tactile) receipted per cycle for FDA 21 CFR Part 11 audit trail compliance.', seal: 'Built' },
          { gp: 'GP-#167', code: 'HTR-SR', note: 'Patient-proximity receipts under IEC 60601-1 human body contact classification.', seal: 'Proposed' },
        ],
        note: 'QNX is the right choice for rehabilitation robots, care robots, and hospital logistics humanoids. Reserve INTEGRITY-178 for surgical robots where a single point of failure is intolerable.',
      },
    ],
  },
  {
    id: 'home',
    label: 'Home & Service Robots',
    subtitle: 'Consumer humanoids, elderly care, domestic assistance',
    primaryStandards: ['IEC 62061 PLc', 'ISO 13482 (personal care robots)', 'UL 3300 (service robots)'],
    safetyClass: 'PLc / non-critical SaMD',
    options: [
      {
        id: 'zephyr-home',
        name: 'Zephyr RTOS',
        vendor: 'Linux Foundation / Zephyr Project',
        recommended: true,
        certPath: 'Pursuing IEC 61508 SIL 3 (Zephyr Safety; not yet certified as of 2026-07-13). SafeRTOS is the pre-certified FreeRTOS variant — see FreeRTOS option. Zephyr is the recommended open-source choice for cost-sensitive home robots with a clear safety certification roadmap.',
        standards: ['Pursuing IEC 61508 SIL 3', 'POSIX subset (IEEE 1003.13 PSE)', 'LTS release line'],
        atombeamStatus: 'Precondition',
        strengths: [
          'Apache-2.0 license — no per-unit royalty cost at consumer scale',
          'Native MCU support for cost-sensitive Cortex-M/R class processors in home robots',
          'Zephyr Safety working group pursuing IEC 61508 — the only major open-source RTOS with a formal safety roadmap',
          'Bluetooth/WiFi/Thread/Zigbee stacks included for home IoT connectivity',
        ],
        tradeoffs: 'Not yet certified (as of July 2026). Zephyr Safety certification is in progress — do not claim certification for any deployment using base Zephyr until the Safety variant is ratified.',
        famHrBridge: [
          { gp: 'GP-#162', code: 'PMR-CR', note: 'Home robot power-cycle cognitive state persistence (learned user preferences, environment maps) via PMR-CR over Zephyr NVS (non-volatile storage) subsystem.', seal: 'Built' },
          { gp: 'GP-#165', code: 'WEL-SR', note: 'Wear-epoch receipts on high-cycle joints (home robots accumulate wear rapidly from repetitive tasks). Surfaces maintenance need before failure.', seal: 'Built' },
          { gp: 'GP-#57',  code: 'LWQP',   note: 'Cortex-M-class NPU weight provenance — home robots increasingly ship with quantized on-device models (wake-word, gesture). LWQP receipts the quantized model before deployment.', seal: 'Built' },
        ],
        note: 'Zephyr is the cost-optimal open-source choice for home humanoids. The safety certification roadmap makes it future-proof. Use SafeRTOS (pre-certified FreeRTOS) if a PLc certification is needed today.',
      },
      {
        id: 'freertos-home',
        name: 'FreeRTOS / SafeRTOS',
        vendor: 'Amazon Web Services / WITTENSTEIN',
        recommended: false,
        certPath: 'Base FreeRTOS is not safety-certified. SafeRTOS (WITTENSTEIN) is pre-certified: IEC 61508 SIL 3, IEC 62304, ISO 26262. SafeRTOS is the production-ready option; base FreeRTOS is development and prototyping only.',
        standards: ['SafeRTOS: IEC 61508 SIL 3', 'SafeRTOS: IEC 62304', 'SafeRTOS: ISO 26262', 'MISRA C (kernel)'],
        atombeamStatus: 'Precondition',
        strengths: [
          'Only target with a runnable PCM^bot layer today (GCC/POSIX simulator port)',
          'SafeRTOS pre-certification makes it fast-to-deploy for PLc-level home robots',
          'Massive MCU ecosystem — every major embedded vendor ships a FreeRTOS BSP',
        ],
        tradeoffs: 'SafeRTOS is a licensed product (separate from base FreeRTOS). Do not confuse FreeRTOS certification posture with SafeRTOS certification posture — they are different products.',
        famHrBridge: [
          { gp: 'GP-#162', code: 'PMR-CR', note: 'PCM^bot C++ core runs under FreeRTOS scheduler today (GCC/POSIX sim). PMR-CR receipts are generatable on any FreeRTOS-based MCU with NVM access.', seal: 'Built' },
          { gp: 'GP-#77',  code: 'WES',    note: 'Wear entropy source runs on any MCU with ADC access to flash resistance state. FreeRTOS task provides the sampling thread.', seal: 'Built' },
        ],
        note: 'FreeRTOS is the path of least resistance for rapid home robot prototyping. Graduate to SafeRTOS or Zephyr Safety for production deployments requiring a certification artifact.',
      },
    ],
  },
  {
    id: 'defense',
    label: 'Defense & Autonomous Systems',
    subtitle: 'Military logistics robots, EOD, autonomous ground vehicles under MIL-STD',
    primaryStandards: ['MIL-STD-882E', 'DO-178C DAL A/B', 'FACE Technical Standard', 'IEC 61508 SIL-3'],
    safetyClass: 'DAL A/B / SIL-3',
    options: [
      {
        id: 'integrity-defense',
        name: 'INTEGRITY-178 tuMP',
        vendor: 'Green Hills Software',
        recommended: true,
        certPath: 'DO-178C DAL A, EAL 6+, FACE Technical Standard. The US DoD FACE Technical Standard mandates FACE-conformant operating environments for new military systems. INTEGRITY-178 is FACE-certified and has the deepest DoD deployment history of any commercial RTOS.',
        standards: ['DO-178C DAL A', 'Common Criteria EAL 6+', 'FACE Technical Standard', 'NSA Suite B'],
        atombeamStatus: 'Conditional',
        strengths: [
          'FACE-certified — required for many DoD programs post-2019 FACE mandate',
          'NSA Suite B crypto support — mandated for classified systems',
          'EAL 6+ separation kernel — highest available assurance for adversarial environments',
          'Used in F-35, UH-60M, and multiple UAV/UGV programs',
        ],
        tradeoffs: 'Conditional posture — not a default deliverable. Requires customer-specific written validation. Green Hills toolchain and license required.',
        famHrBridge: [
          { gp: 'GP-#141', code: 'RoE-BR',  note: 'Rules-of-Engagement Bridge is architecturally critical for defense robots. RoE constraints (ROE card, threat classification, engagement authority) are cryptographically bound to the actuation receipt chain.', seal: 'Built' },
          { gp: 'GP-#143', code: 'GPC-CR',  note: 'ZeroClaw cyber chain bridges to physical actuation chain via GPC-CR. In a contested cyber environment, a detected intrusion immediately generates a compliance receipt before any actuation response.', seal: 'Built' },
          { gp: 'GP-#159', code: 'ZTA-MR',  note: 'Zero-trust actuation: every actuator command requires a valid ZTA receipt — no implicit trust in any software component, even within the DoD network.', seal: 'Built' },
          { gp: 'GP-#168', code: 'FUA-SR',  note: 'In-field firmware updates to deployed defense robots require FUA-SR chain continuity — ensuring a mission-abort update cannot corrupt the cognitive state of an active system.', seal: 'Proposed' },
        ],
        note: 'INTEGRITY-178 is the mandatory RTOS choice for defense humanoids operating under classified networks or DAL A avionics-equivalent safety requirements. The EAL 6+ separation kernel directly enforces the ZeroClaw partition boundary that GPC-CR attests.',
      },
      {
        id: 'lynxos-defense',
        name: 'LynxOS-178',
        vendor: 'Lynx Software Technologies',
        recommended: false,
        certPath: 'DO-178C DAL A, POSIX conformance, FACE Technical Standard. Alternative to INTEGRITY-178 with stronger POSIX conformance — easier PCM^bot codec port at DAL A assurance.',
        standards: ['DO-178C DAL A', 'POSIX conformance', 'FACE Technical Standard'],
        atombeamStatus: 'Conditional',
        strengths: [
          'DO-178C DAL A with POSIX — smoother PCM^bot port than INTEGRITY-178',
          'FACE-certified — DoD program compliant',
          'Lynx Mosa.ic hypervisor enables mixed-criticality partitioning',
        ],
        tradeoffs: 'Less DoD deployment precedent than INTEGRITY-178. Conditional posture — same gating applies.',
        famHrBridge: [
          { gp: 'GP-#141', code: 'RoE-BR', note: 'POSIX threading model on LynxOS-178 gives a clean port path for the RoE-BR enforcement layer.', seal: 'Built' },
          { gp: 'GP-#162', code: 'PMR-CR', note: 'DAL A fault containment ensures PMR-CR receipts written to NVM survive a safety-kernel-level fault.', seal: 'Built' },
        ],
        note: 'LynxOS-178 is the preferred alternative when DO-178C DAL A is required but the POSIX codec port is a priority. Use INTEGRITY-178 when EAL 6+ is required by program security classification.',
      },
    ],
  },
  {
    id: 'automotive',
    label: 'Automotive-Grade Humanoids',
    subtitle: 'ISO 26262 ASIL D — factory automation, automotive assembly robots',
    primaryStandards: ['ISO 26262 ASIL D', 'ISO/SAE 21434 (cybersecurity)', 'AUTOSAR', 'IEC 62061 SIL-3'],
    safetyClass: 'ASIL D',
    options: [
      {
        id: 'qnx-auto',
        name: 'QNX Neutrino RTOS',
        vendor: 'BlackBerry QNX',
        recommended: true,
        certPath: 'QNX OS for Safety: ISO 26262 ASIL D (TÜV-assessed), ISO/SAE 21434 (cybersecurity). The only commercial RTOS with a TÜV-assessed ISO/SAE 21434 cybersecurity certification — critical for automotive-adjacent humanoids in connected factory environments.',
        standards: ['ISO 26262 ASIL D', 'ISO/SAE 21434 (TÜV-assessed)', 'IEC 61508 SIL 3', 'POSIX PSE52'],
        atombeamStatus: 'Precondition',
        strengths: [
          'Only RTOS with TÜV-assessed ISO/SAE 21434 — automotive cybersecurity as a certified layer',
          'ASIL D is the highest automotive safety integrity level — no higher level exists in ISO 26262',
          'QNX is the dominant RTOS in automotive ECUs (Toyota, BMW, Audi, Ford programs)',
          'Adaptive AUTOSAR compatibility enables integration with automotive middleware ecosystems',
        ],
        tradeoffs: 'Commercial license and QNX SDP required. No qcc build in this repo. Integration layer is structural (stub headers) only.',
        famHrBridge: [
          { gp: 'GP-#162', code: 'PMR-CR', note: 'ASIL D memory partitioning guarantees PMR-CR storage partition is isolated from the AI inference partition — the receipt cannot be corrupted by an inference-layer fault.', seal: 'Built' },
          { gp: 'GP-#165', code: 'WEL-SR', note: 'ISO 26262 §7 (hardware safety requirements) mandates diagnostic coverage of wear-out mechanisms. WEL-SR provides the runtime wear evidence that ASIL D hardware diagnostics require.', seal: 'Built' },
          { gp: 'GP-#143', code: 'GPC-CR', note: 'ISO/SAE 21434 cybersecurity monitoring receipted via GPC-CR — every detected TARA threat event generates a tamper-evident compliance record.', seal: 'Built' },
          { gp: 'GP-#167', code: 'HTR-SR', note: 'ASIL D collaborative robot zones (ISO/TS 15066 power-and-force limiting) require human proximity receipts. HTR-SR provides the evidence artifact.', seal: 'Proposed' },
        ],
        note: 'QNX is the unambiguous RTOS choice for automotive-grade humanoids. The TÜV-assessed ISO/SAE 21434 certification aligns directly with the GPC-CR cybersecurity chain, making QNX + PCM^bot the natural pairing for ASIL D compliant humanoids in connected factory environments.',
      },
    ],
  },
];

// ── Domain card ────────────────────────────────────────────────────────────────
function DomainCard({ domain }: { domain: Domain }) {
  const [open, setOpen] = useState(false);
  const [activeRtos, setActiveRtos] = useState<string>(domain.options[0].id);
  const rtos = domain.options.find(o => o.id === activeRtos) ?? domain.options[0];

  return (
    <motion.div variants={fade} className="border border-border bg-card/20 rounded-sm overflow-hidden">
      <button
        className="w-full text-left px-5 py-4 flex items-start gap-4 hover:bg-muted/5 transition-colors"
        onClick={() => setOpen(o => !o)}
      >
        <Cpu className="w-4 h-4 text-lime-400 mt-0.5 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-3 mb-1">
            <span className="font-mono text-sm font-semibold text-foreground">{domain.label}</span>
            <span className="font-mono text-[9px] border border-border text-muted-foreground px-1.5 py-0.5">{domain.safetyClass}</span>
          </div>
          <p className="text-xs text-muted-foreground">{domain.subtitle}</p>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {domain.primaryStandards.map(s => (
              <span key={s} className="font-mono text-[9px] border border-border/60 text-muted-foreground/70 px-1.5 py-0.5">{s}</span>
            ))}
          </div>
        </div>
        <span className="shrink-0 text-muted-foreground mt-0.5">
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>

      {open && (
        <div className="border-t border-border">
          {/* RTOS tab strip */}
          {domain.options.length > 1 && (
            <div className="flex border-b border-border">
              {domain.options.map(o => (
                <button
                  key={o.id}
                  onClick={() => setActiveRtos(o.id)}
                  className={`px-4 py-2.5 font-mono text-[10px] uppercase tracking-widest transition-colors flex items-center gap-2 ${
                    activeRtos === o.id
                      ? 'border-b-2 border-lime-400 text-lime-400 bg-lime-400/5'
                      : 'text-muted-foreground hover:text-foreground border-b-2 border-transparent'
                  }`}
                >
                  {o.name}
                  {o.recommended && (
                    <span className="text-[8px] bg-lime-400/20 text-lime-400 border border-lime-400/30 px-1 py-0.5">recommended</span>
                  )}
                </button>
              ))}
            </div>
          )}

          {/* RTOS detail */}
          <div className="px-5 py-5 space-y-5">
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="font-mono text-sm font-semibold text-foreground">{rtos.name}</span>
                  <Pill label={rtos.atombeamStatus} />
                  {rtos.recommended && (
                    <span className="font-mono text-[9px] bg-lime-400/15 text-lime-400 border border-lime-400/30 px-1.5 py-0.5">
                      ✓ recommended for this domain
                    </span>
                  )}
                </div>
                <p className="font-mono text-[10px] text-muted-foreground">{rtos.vendor}</p>
              </div>
            </div>

            {/* Cert path */}
            <div className="border-l-2 border-lime-400/30 pl-4 space-y-1">
              <p className="font-mono text-[9px] uppercase tracking-widest text-lime-400">Certification path</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{rtos.certPath}</p>
            </div>

            {/* Standards */}
            <div>
              <p className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground mb-2">Standards this RTOS carries (vendor-certified)</p>
              <div className="flex flex-wrap gap-1.5">
                {rtos.standards.map(s => (
                  <span key={s} className="font-mono text-[10px] border border-lime-400/30 text-lime-400/80 bg-lime-400/5 px-2 py-1">{s}</span>
                ))}
              </div>
            </div>

            {/* Strengths */}
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <p className="font-mono text-[9px] uppercase tracking-widest text-emerald-400 mb-2">Strengths for this domain</p>
                <ul className="space-y-1.5">
                  {rtos.strengths.map((s, i) => (
                    <li key={i} className="flex gap-2 text-xs text-muted-foreground">
                      <span className="text-emerald-400 shrink-0">+</span>
                      {s}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-mono text-[9px] uppercase tracking-widest text-amber-400 mb-2">Tradeoffs</p>
                <p className="text-xs text-muted-foreground leading-relaxed">{rtos.tradeoffs}</p>
              </div>
            </div>

            {/* FAM-HR bridge */}
            <div>
              <p className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground mb-3">FAM-HR innovations on this RTOS</p>
              <div className="space-y-2">
                {rtos.famHrBridge.map(b => (
                  <div key={b.gp} className="border border-border/60 px-4 py-3 flex gap-3">
                    <div className="shrink-0">
                      <span className="font-mono text-[10px] text-lime-400">{b.gp}</span>
                      <span className="font-mono text-[10px] text-muted-foreground ml-2">{b.code}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-muted-foreground leading-relaxed">{b.note}</p>
                    </div>
                    <Pill label={b.seal} />
                  </div>
                ))}
              </div>
            </div>

            {/* Recommendation note */}
            <div className="border border-lime-400/20 bg-lime-400/5 px-4 py-3">
              <p className="font-mono text-[9px] uppercase tracking-widest text-lime-400 mb-1">Assessment</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{rtos.note}</p>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}

// ── Quick-select matrix ───────────────────────────────────────────────────────
const MATRIX = [
  { domain: 'Industrial / collaborative', rtos: 'QNX Neutrino', cert: 'IEC 61508 SIL 3', atombeam: 'Precondition', note: 'POSIX + ASIL D + 21434' },
  { domain: 'Medical / surgical',         rtos: 'INTEGRITY-178', cert: 'DO-178C DAL A / EAL 6+', atombeam: 'Conditional', note: 'Only option for life-critical surgical' },
  { domain: 'Medical / care',             rtos: 'QNX Neutrino', cert: 'IEC 62304 Class C', atombeam: 'Precondition', note: 'Lower cost than INTEGRITY-178' },
  { domain: 'Home / service',             rtos: 'Zephyr RTOS', cert: 'Pursuing IEC 61508 SIL 3', atombeam: 'Precondition', note: 'Open source, royalty-free' },
  { domain: 'Defense / autonomous',       rtos: 'INTEGRITY-178', cert: 'DO-178C DAL A / EAL 6+', atombeam: 'Conditional', note: 'FACE mandate + NSA Suite B' },
  { domain: 'Automotive-grade (ASIL D)',  rtos: 'QNX Neutrino', cert: 'ISO 26262 ASIL D', atombeam: 'Precondition', note: 'TÜV 21434 + ASIL D' },
  { domain: 'Prototype / rapid dev',      rtos: 'FreeRTOS', cert: 'MISRA C (SafeRTOS: SIL 3)', atombeam: 'Precondition', note: 'Only target with runnable PCM^bot' },
];

export default function HumanoidRtos() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <div className="max-w-5xl mx-auto px-6 pt-28 pb-24">

        {/* Back */}
        <Link href="/pcm-humanoid">
          <span className="inline-flex items-center gap-2 font-mono text-xs text-muted-foreground hover:text-foreground transition-colors mb-10 cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to PCM<sup className="text-lime-400 text-[0.55em]">bot</sup> overview
          </span>
        </Link>

        {/* Masthead */}
        <motion.div
          initial="hidden" animate="show" variants={fade}
          transition={{ duration: 0.5 }}
          className="border border-border bg-card/20 p-6 mb-12 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Guardian Posse, LLC · Verified AI Systems</p>
              <h1 className="font-serif italic text-3xl text-foreground mt-2 leading-tight">
                RTOS Selection Guide for Humanoid Robots
              </h1>
              <p className="font-mono text-xs uppercase tracking-widest text-lime-400 mt-1">
                Domain-specific guidance · Cert paths · FAM-HR innovation mapping
              </p>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-widest border border-amber-500/40 text-amber-400 bg-amber-500/10 px-3 py-1.5">
              Unclassified // Prototype · Synthetic Evidence
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-2 border-t border-border">
            {[
              { label: 'Document No.', value: 'GP-DOC-HR-004' },
              { label: 'Revision',     value: '01' },
              { label: 'Issued',       value: '2026-07-13' },
              { label: 'Status',       value: 'Prototype' },
            ].map(({ label, value }) => (
              <div key={label}>
                <p className="font-mono text-[10px] text-muted-foreground uppercase tracking-widest">{label}</p>
                <p className={`font-mono text-sm mt-0.5 ${value === 'Prototype' ? 'text-amber-400' : 'text-foreground'}`}>{value}</p>
              </div>
            ))}
          </div>

          <p className="text-xs text-muted-foreground leading-relaxed border-t border-border pt-4">
            This guide maps humanoid robot deployment domains to the appropriate RTOS target, the certification path that RTOS opens, and which FAM-HR innovations are deployable on it. Guardian Posse's posture toward each target is stated honestly: the C++ codec core is proven freestanding. RTOS integrations are at <Pill label="Precondition" /> or <Pill label="Conditional" /> status — not on-target runs, not certifications. Certification of any deployment requires an independent assessment.
          </p>
        </motion.div>

        {/* Quick-select matrix */}
        <motion.div
          initial="hidden" animate="show" variants={fade}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="mb-10"
        >
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-4">
            § Quick-select matrix — domain to RTOS
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono border-collapse">
              <thead>
                <tr className="border-b border-border">
                  {['Domain', 'Recommended RTOS', 'Cert path', 'GP status', 'Key reason'].map(h => (
                    <th key={h} className="text-left py-2 pr-4 text-muted-foreground font-normal uppercase tracking-widest">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {MATRIX.map(r => (
                  <tr key={r.domain} className="border-b border-border/40 hover:bg-muted/5">
                    <td className="py-2.5 pr-4 text-foreground">{r.domain}</td>
                    <td className="py-2.5 pr-4 text-lime-400">{r.rtos}</td>
                    <td className="py-2.5 pr-4 text-muted-foreground text-[10px]">{r.cert}</td>
                    <td className="py-2.5 pr-4"><Pill label={r.atombeam} /></td>
                    <td className="py-2.5 text-muted-foreground/70 text-[10px]">{r.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>

        {/* Domain cards */}
        <motion.div
          initial="hidden" animate="show"
          variants={{ show: { transition: { staggerChildren: 0.08 } } }}
          className="space-y-3 mb-14"
        >
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-4">
            § Domain-level RTOS guidance
          </h2>
          {DOMAINS.map(d => <DomainCard key={d.id} domain={d} />)}
        </motion.div>

        {/* Override rule */}
        <motion.div
          initial="hidden" whileInView="show" variants={fade}
          viewport={{ once: true }}
          className="border border-lime-400/20 bg-lime-400/5 p-5 mb-8"
        >
          <p className="font-mono text-[9px] uppercase tracking-widest text-lime-400 mb-2">Override Rule</p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            A named customer's required RTOS supersedes this guide. The targets above are a default starting set chosen for portability proof and regulatory relevance, not an exhaustive or fixed commitment. If your program mandates a specific platform, that platform becomes the gate target and this list adjusts accordingly.
          </p>
        </motion.div>

        {/* Honest scope */}
        <motion.div
          initial="hidden" whileInView="show" variants={fade}
          viewport={{ once: true }}
          className="border border-amber-500/30 bg-amber-500/5 p-5 space-y-3 mb-10"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <p className="font-mono text-[10px] uppercase tracking-widest text-amber-400">Honest scope</p>
          </div>
          <ul className="space-y-2 text-xs text-muted-foreground leading-relaxed">
            {[
              'Certification standards listed for each RTOS are that RTOS vendor\'s posture — not Guardian Posse\'s. Guardian Posse has not obtained any RTOS certification.',
              '"Precondition met" means the PCM^bot C++ codec core compiles and runs against a structural stub of that RTOS\'s headers. It does NOT mean on-target execution, footprint measurement, WCET analysis, or certification.',
              '"Conditional" means the target is pursued only when a customer\'s assurance level requires it, under a separate written validation agreement.',
              'FAM-HR innovations marked Proposed have no implementation. RTOS deployment guidance for Proposed innovations is design-level speculation only.',
              'RTOS selection for a specific humanoid robot deployment requires review by a qualified functional-safety engineer with domain-specific expertise. This document is a starting framework, not an engineering judgment.',
            ].map((item, i) => (
              <li key={i} className="flex gap-2">
                <span className="text-amber-400/60 shrink-0">§</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </motion.div>

        {/* CTAs */}
        <div className="flex flex-wrap gap-4">
          <Link href="/pcm-humanoid-governance">
            <span className="inline-flex items-center gap-2 bg-lime-400 text-black font-bold font-mono uppercase tracking-widest text-xs px-6 py-3 cursor-pointer hover:bg-lime-300 transition-colors">
              AI Governance Mapping <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
          <Link href="/pcm-humanoid-bridge">
            <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-muted-foreground border border-border px-5 py-3 hover:text-foreground hover:border-foreground/30 transition-colors cursor-pointer">
              PCM Capability Bridge →
            </span>
          </Link>
          <Link href="/rtos-compliance">
            <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-muted-foreground border border-border px-5 py-3 hover:text-foreground hover:border-foreground/30 transition-colors cursor-pointer">
              Full RTOS Compliance Matrix →
            </span>
          </Link>
        </div>

        <p className="font-mono text-[10px] text-muted-foreground/40 mt-10 text-center">
          Guardian Posse, LLC · GP-DOC-HR-004 · Prototype · 2026
        </p>
      </div>
    </div>
  );
}
