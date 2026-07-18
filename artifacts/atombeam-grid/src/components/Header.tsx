import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { motion, useScroll, useTransform, AnimatePresence } from 'framer-motion';
import { Menu, X, ChevronDown } from 'lucide-react';

// ─── Data types ───────────────────────────────────────────────────────────────
type NavItem    = { label: string; href: string };
type NavSection = { heading: string; items: NavItem[] };
type NavMenu = {
  id: string;
  label: string;
  sup?: string;
  hint: string;
  width: number;
  align: 'left' | 'right';
  columns: NavSection[][];
};

// ─── Menu data — each link appears exactly once ───────────────────────────────
const NAV_MENUS: NavMenu[] = [
  // ── 1. CHAINS — operational domain evidence chains ───────────────────────────
  {
    id: 'chains',
    label: 'Chains',
    hint: 'Operational domain evidence chains — physical infrastructure, defense & life sciences',
    width: 740,
    align: 'left',
    columns: [
      // Column 1
      [
        {
          heading: 'Water & Environment',
          items: [
            { label: 'Water Conservation',     href: '/water-conservation' },
            { label: 'Nuclear Water & Wells',  href: '/nuclear-water-wells' },
            { label: 'Water Treatment Chain',  href: '/water-treatment-chain' },
            { label: 'Colorado River Chain',   href: '/colorado-river-chain' },
            { label: 'Water Deluge Chain',     href: '/water-deluge-chain' },
          ],
        },
        {
          heading: 'OT / Industrial Control',
          items: [
            { label: 'SCADA Sensor Chain',  href: '/scada-chain' },
            { label: 'OT/IT Gap Bridge',    href: '/ot-gap-bridge' },
            { label: 'OT Compliance L2',    href: '/ot-compliance-l2' },
            { label: 'OT Network Defense',  href: '/ot-network-defense' },
          ],
        },
        {
          heading: 'Critical Infrastructure',
          items: [
            { label: 'Power Grid Chain',          href: '/power-grid-chain' },
            { label: 'Electrical Grid Telemetry', href: '/electrical-grid-chain' },
            { label: 'Data Center Chain',         href: '/data-center-chain' },
            { label: 'Change Control & Permits',  href: '/change-control-chain' },
            { label: 'Full Chain Audit (Root)',   href: '/full-chain-audit' },
            { label: 'Pipeline Leak Detection',   href: '/pipeline-leak-chain' },
            { label: 'Bridge Health Chain',       href: '/bridge-chain' },
            { label: 'Earthquake Early Warning',  href: '/seismic-chain' },
          ],
        },
        {
          heading: 'Drone & UAS',
          items: [
            { label: 'Drone Swarm Chain',          href: '/drone-swarm' },
            { label: 'Drone BVLOS Chain',          href: '/bvlos-chain' },
            { label: 'Air-Sea Evidence Fusion',    href: '/air-sea-evidence-fusion' },
            { label: 'Vessel-Launched Drone Auth', href: '/vessel-launched-drone-auth' },
            { label: 'Maritime Exclusion Zone',    href: '/maritime-exclusion-zone-drone' },
          ],
        },
      ],
      // Column 2
      [
        {
          heading: 'Maritime & Aerospace',
          items: [
            { label: 'Maritime MARPOL Chain',  href: '/maritime-chain' },
            { label: 'AIS Track Integrity',    href: '/ais-track-integrity' },
            { label: 'Satellite Dark Receipt', href: '/satellite-observed-dark' },
            { label: 'Satellite Telemetry',    href: '/satellite-telemetry' },
            { label: 'Raptor Engine Chain',    href: '/raptor-chain' },
            { label: 'Starship Loading Chain', href: '/starship-loading-chain' },
          ],
        },
        {
          heading: 'Nuclear D&D Compliance',
          items: [
            { label: 'Corrective Action (CAP)',   href: '/nuclear-cap' },
            { label: 'RadCon Field Receipts',     href: '/radcon-field-receipts' },
            { label: 'Lifecycle Evidence Spine',  href: '/lifecycle-evidence-spine' },
            { label: 'ALARA Dose Chain',          href: '/alara-dose-chain' },
            { label: '10 CFR 50.59 Screen',       href: '/cfr-50-59-screen' },
            { label: 'License Termination Chain', href: '/license-termination-chain' },
            { label: 'Decom Cost Assurance',      href: '/decom-cost-assurance' },
            { label: 'Work Permit Receipt',       href: '/work-permit-receipt-chain' },
          ],
        },
        {
          heading: 'Process Safety',
          items: [
            { label: 'SIL Functional Safety', href: '/sil-functional-safety' },
            { label: 'LOPA Process Safety',   href: '/lopa-process-safety' },
            { label: 'Alarm Management',      href: '/alarm-management-chain' },
            { label: 'ISA-62443 Loop Chain',  href: '/isa-62443-loop-chain' },
          ],
        },
        {
          heading: 'Transport & Life Sciences',
          items: [
            { label: 'AV Sensor Chain',       href: '/av-chain' },
            { label: 'Railroad Track Chain',  href: '/railroad-chain' },
            { label: 'Food Safety FSMA',      href: '/food-safety-chain' },
            { label: 'Acoustic Ultrasound',   href: '/acoustic-ultrasound-chain' },
            { label: 'Medical Device Chain',  href: '/medical-device-chain' },
          ],
        },
        {
          heading: 'Cyber & Compliance Chains',
          items: [
            { label: 'ZeroClaw C2 Cyber',       href: '/zeroclaw' },
            { label: 'Config Management',        href: '/config-mgmt-evidence' },
            { label: 'Incident Response',        href: '/incident-response-evidence' },
            { label: 'IT/OT Bridge',             href: '/it-ot-bridge' },
            { label: 'Distributed Architecture', href: '/distributed-arch' },
            { label: 'Recovery Verification',    href: '/recovery-verification' },
            { label: 'Supply Chain Evidence',    href: '/supply-chain-evidence' },
            { label: 'PQC Migration',            href: '/pqc-migration-evidence' },
          ],
        },
      ],
    ],
  },

  // ── 2. AI GOV — AI governance inspector chains ───────────────────────────────
  {
    id: 'aigov',
    label: 'AI Gov',
    hint: 'AI governance inspector chains — inference, C2, mission receipts & domain bridges',
    width: 700,
    align: 'left',
    columns: [
      // Column 1
      [
        {
          heading: 'Core Governance',
          items: [
            { label: 'AI Inference Governance',   href: '/ai-inference-governance' },
            { label: 'AI Governance Chain',        href: '/ai-governance-chain' },
            { label: 'Cyber AI Governance',        href: '/cyber-ai-governance' },
            { label: 'AI Mission Authorization',   href: '/ai-mission-auth' },
            { label: 'AI Governance Continuity',   href: '/ai-governance-continuity' },
            { label: 'VR AI Accountability',       href: '/vr-ai-accountability' },
          ],
        },
        {
          heading: 'Framework Chains',
          items: [
            { label: 'Training Data Provenance', href: '/training-data-chain' },
            { label: 'Model Drift Surveillance', href: '/model-drift-chain' },
            { label: 'AI Explainability',        href: '/ai-explainability-chain' },
            { label: 'AI Incident Reporting',    href: '/ai-incident-chain' },
            { label: 'AI Procurement Audit',     href: '/ai-procurement-chain' },
          ],
        },
        {
          heading: 'Governance Instruments',
          items: [
            { label: 'AI Governance Roadmap',       href: '/ai-governance-roadmap' },
            { label: 'Governance Coherence Score',  href: '/governance-coherence' },
            { label: 'Precision Evidence Protocol', href: '/precision-evidence-protocol' },
            { label: 'Review Authority Access',     href: '/review-authority-access' },
          ],
        },
      ],
      // Column 2
      [
        {
          heading: 'ISR & Sensors',
          items: [
            { label: 'Thermal Frame Chain',     href: '/thermal-frame-chain' },
            { label: 'Acoustic Sensor Receipt', href: '/acoustic-sensor-receipt' },
            { label: 'Tamper Evidence Receipt', href: '/tamper-evidence-receipt' },
            { label: 'VR Frame Anchor',         href: '/vr-frame-anchor' },
          ],
        },
        {
          heading: 'C2 & Relay',
          items: [
            { label: 'WSV Continuity Protocol',    href: '/wsv-continuity' },
            { label: 'Satellite Relay Node',       href: '/satellite-relay-node' },
            { label: 'Maritime Mesh Relay',        href: '/maritime-mesh-relay' },
            { label: 'Multinational Relay Bridge', href: '/multinational-relay-bridge' },
            { label: 'Civilian Relay Authorization', href: '/civilian-relay-auth' },
          ],
        },
        {
          heading: 'Mission Receipts',
          items: [
            { label: 'Operator Testimony Receipt',  href: '/operator-testimony-receipt' },
            { label: 'Orbital Reconvergence',       href: '/orbital-reconvergence' },
            { label: 'Electronic Warfare Chain',    href: '/electronic-warfare-chain' },
            { label: 'Dark Mission Receipt',        href: '/dark-mission-receipt' },
            { label: 'Mission Coverage Plan',       href: '/mission-coverage-plan' },
            { label: 'Emergency Recovery Receipt',  href: '/emergency-recovery-receipt' },
            { label: 'Mission Amendment Receipt',   href: '/mission-amendment-receipt' },
          ],
        },
        {
          heading: 'Domain AI Bridges',
          items: [
            { label: 'Drone Swarm AI Gov',        href: '/drone-swarm-ai-governance' },
            { label: 'Infrastructure AI Gov',     href: '/infrastructure-ai-governance' },
            { label: 'Legal AI Governance',       href: '/legal-ai-governance' },
            { label: 'Nuclear AI Governance',     href: '/nuclear-ai-governance' },
            { label: 'Layer 2 Topology Forensics', href: '/layer2-topology-forensics' },
            { label: 'Ring Topology Agent',       href: '/ring-topology-agent-receipt' },
          ],
        },
      ],
    ],
  },

  // ── 3. NUCLEUS^RTOS — codec platform, governance chains & robotics ───────────
  {
    id: 'nucleus',
    label: 'Nucleus',
    sup: 'RTOS',
    hint: 'Guardian Posse codec platform — GCQ · CRTA · 163+ governance chains · robotics',
    width: 880,
    align: 'right',
    columns: [
      // Column 1 — Codec + Cybersecurity
      [
        {
          heading: 'Codec Platform',
          items: [
            { label: 'GCQ Technology',       href: '/nucleus-gcq' },
            { label: 'Nucleus Codec Demo',   href: '/nucleus-codec' },
            { label: 'Compression Ratios',   href: '/nucleus-compression' },
            { label: 'Live Telemetry',       href: '/nucleus-telemetry' },
          ],
        },
        {
          heading: 'Demo & Testbeds',
          items: [
            { label: 'How Nucleus Works',       href: '/neurpac-how-it-works' },
            { label: 'Nucleus C2 Demo',         href: '/neurpac-c2' },
            { label: 'PCM Integration Testbed', href: '/neurpac-testbed' },
            { label: 'Nucleus Telemetry',       href: '/neurpac-telemetry' },
            { label: 'rtosPCM Demo',            href: '/rtospcm' },
          ],
        },
        {
          heading: 'Cybersecurity',
          items: [
            { label: 'Cybersecurity Hub',     href: '/nucleus-cybersecurity' },
            { label: 'VPS³ Architecture',     href: '/nucleus-cybersecurity#engine' },
            { label: 'RTOS SDK & API Keys',   href: '/nucleus-rtos-sdk' },
            { label: 'OT Managed Compliance', href: '/ot-managed-compliance' },
            { label: 'SBIR Capability',       href: '/sbir-capability' },
            { label: 'SAP Inspection Brief',  href: '/sap-capability-brief' },
            { label: 'VeriGate Law Enf.',     href: '/verigate-law-enforcement' },
            { label: 'Law & Compliance Bridge', href: '/law-compliance-bridge' },
          ],
        },
      ],
      // Column 2 — AI Model + Runtime
      [
        {
          heading: 'AI Model Governance',
          items: [
            { label: 'LLM Governance Chain',    href: '/nucleus-llm-governance' },
            { label: 'AI Integrity Chain',      href: '/nucleus-ai-integrity' },
            { label: 'Multi-Cognitive Chain',   href: '/nucleus-multi-agent' },
            { label: 'Local Agent Governance',  href: '/nucleus-local-agent' },
            { label: 'Retroactive Governance',  href: '/nucleus-retro-gov' },
            { label: 'Distributed Legal AI',    href: '/nucleus-distributed-legal' },
            { label: 'Legal Execution Chain',   href: '/nucleus-legal-execution' },
            { label: 'Privilege Preservation',  href: '/nucleus-privilege-preservation' },
            { label: 'Evidence Chain',          href: '/nucleus-evidence-chain' },
          ],
        },
        {
          heading: 'Runtime & Deployment',
          items: [
            { label: 'Continuous Governance',  href: '/nucleus-continuous-gov' },
            { label: 'Deployment Auth',        href: '/nucleus-deployment-auth' },
            { label: 'Federated Governance',   href: '/nucleus-federated-gov' },
            { label: 'Zero-Knowledge Proofs',  href: '/nucleus-zk-proofs' },
          ],
        },
        {
          heading: 'Sensor · Media · Oversight',
          items: [
            { label: 'Video Codec Governance', href: '/nucleus-video-codec' },
            { label: 'Image Gov (FAM-VG)',     href: '/nucleus-image-gov' },
            { label: 'Human Oversight Gov',    href: '/nucleus-human-oversight' },
            { label: 'Embedded AI Gov',        href: '/nucleus-embedded-ai' },
          ],
        },
        {
          heading: 'PCM Evidence & Bridges',
          items: [
            { label: 'Authority Continuity',      href: '/pcm-authority-continuity' },
            { label: 'Autonomous Update Gov',     href: '/nucleus-autonomous-update' },
            { label: 'Post-Quantum Evidence',     href: '/nucleus-pq-evidence' },
            { label: 'Model Supply Chain',        href: '/nucleus-supply-chain' },
            { label: 'Post-Quantum Chain',        href: '/nucleus-post-quantum' },
            { label: 'Full Chain Core (FC1)',     href: '/nucleus-full-chain-core' },
            { label: 'Full Chain Extended (FC2)', href: '/nucleus-full-chain-extended' },
            { label: 'IRM Governance',            href: '/nucleus-incident-mgmt' },
            { label: 'Full Chain AI Gov',         href: '/nucleus-ai-gov-chain' },
          ],
        },
      ],
      // Column 3 — Robotics + Operational Domains
      [
        {
          heading: 'Robotics & Autonomy',
          items: [
            { label: 'PCM^bot Hub',           href: '/pcm-bot' },
            { label: 'Humanoid Robots',       href: '/pcm-humanoid' },
            { label: 'Humanoid Capability',   href: '/pcm-humanoid-bridge' },
            { label: 'Humanoid AI Gov',       href: '/pcm-humanoid-governance' },
            { label: 'Humanoid RTOS Guide',   href: '/pcm-humanoid-rtos' },
            { label: 'Humanoid Live Demo',    href: '/pcm-humanoid-demo' },
            { label: 'PCM × Prosthetics',    href: '/pcm-prosthetics' },
            { label: 'PCM × Surgical Robots',href: '/pcm-surgical' },
            { label: 'PCM × Space Robots',   href: '/pcm-space-robots' },
            { label: 'Underwater ROVs',       href: '/pcm-underwater-rov' },
          ],
        },
        {
          heading: 'Operational Domains',
          items: [
            { label: 'Drone & ISR Gov',       href: '/nucleus-drone-isr-gov' },
            { label: 'Maritime Ops Gov',      href: '/nucleus-maritime-gov' },
            { label: 'VR/Synthetic Dom Gov',  href: '/nucleus-vr-domain-gov' },
            { label: 'ISR Intelligence Gov',  href: '/nucleus-isr-intel-gov' },
            { label: 'Cross-Domain Ops',      href: '/nucleus-cross-domain-ops' },
            { label: 'Governance Spine',      href: '/governance-spine' },
          ],
        },
        {
          heading: 'Domain Protocol Bridges',
          items: [
            { label: 'OT/ICS AI Gov',         href: '/nucleus-ot-gov' },
            { label: 'Codec Gov (FAM-NC)',    href: '/nucleus-codec-gov' },
            { label: 'Config/Incident Gov',   href: '/nucleus-ci-gov' },
            { label: 'ZeroClaw Gov Bridge',   href: '/nucleus-zeroclaw-gov' },
            { label: 'Authority Bridge',      href: '/nucleus-authority-bridge' },
            { label: 'SAP Bridge',            href: '/nucleus-sap-bridge' },
            { label: 'Lifecycle Spine',       href: '/nucleus-lifecycle-spine' },
            { label: 'Recovery & Supply',     href: '/nucleus-recovery-supply' },
            { label: 'Change Control Gov',    href: '/nucleus-change-control' },
          ],
        },
      ],
    ],
  },

  // ── 4. PLATFORM — tools, compliance & ROI ───────────────────────────────────
  {
    id: 'platform',
    label: 'Platform',
    hint: 'Testbeds, compliance readiness, platform specs & ROI calculators',
    width: 640,
    align: 'right',
    columns: [
      // Column 1
      [
        {
          heading: 'Live Testbeds',
          items: [
            { label: 'Live Pipeline',       href: '/pipeline' },
            { label: 'Visualizer',          href: '/visualizer' },
            { label: 'PCM Calculators',     href: '/pcm-calculators' },
            { label: 'PCM^bot ROI Calc.',  href: '/pcm-bot-roi' },
          ],
        },
        {
          heading: 'Compliance & Readiness',
          items: [
            { label: 'CMMC Readiness Map',  href: '/cmmc' },
            { label: 'RTOS Compliance',     href: '/rtos-compliance' },
            { label: 'SDK Validator',       href: '/rtos-sdk' },
            { label: 'Quantum Readiness',   href: '/quantum-readiness' },
            { label: 'LWQP Checkpoint',     href: '/lwqp-checkpoint' },
            { label: 'Accreditation Matrix',href: '/accreditation' },
            { label: 'Security Briefing',   href: '/security-briefing' },
            { label: 'FIPS 140-3 Readiness',href: '/fips-readiness' },
            { label: 'SAP / DoD 5205.07',  href: '/special-access-programs' },
          ],
        },
      ],
      // Column 2
      [
        {
          heading: 'Platform Specs',
          items: [
            { label: 'VeriGate Spec',         href: '/verigate' },
            { label: 'VeriGate Reference',    href: '/verigate-reference' },
            { label: 'First Use Case',        href: '/verigate-first-use-case' },
            { label: 'VeriGate Integration',  href: '/verigate-integration' },
            { label: 'Receipt Ledger',        href: '/receipts' },
            { label: 'Nuclear Telemetry',     href: '/nuclear-telemetry' },
            { label: 'Optical Lab / Linac',   href: '/linac' },
          ],
        },
        {
          heading: 'ROI Calculators',
          items: [
            { label: 'Grid ROI Calculator',  href: '/#calculator' },
            { label: 'Space / SpaceRTOS',    href: '/roi-space' },
            { label: 'Nuclear Ops',          href: '/roi-nuclear' },
            { label: 'Automotive / ADAS',    href: '/roi-automotive' },
            { label: 'Subsea / ROV',         href: '/roi-subsea' },
            { label: 'VR / Synthetic',       href: '/roi-vr' },
            { label: 'Recruiting / HR Tech', href: '/roi-recruiting' },
          ],
        },
      ],
    ],
  },
];

// ─── Header component ─────────────────────────────────────────────────────────
export function Header() {
  const { scrollY } = useScroll();
  const [openMenu, setOpenMenu]       = useState<string | null>(null);
  const [mobileOpen, setMobileOpen]   = useState(false);
  const [mobileExp, setMobileExp]     = useState<string | null>(null);

  const backgroundColor = useTransform(scrollY, [0, 100], ['rgba(10,10,10,0)', 'rgba(10,10,10,1)']);
  const borderBottom    = useTransform(scrollY, [0, 100], ['1px solid rgba(255,255,255,0)', '1px solid rgba(255,255,255,0.1)']);
  const backdropFilter  = useTransform(scrollY, [0, 100], ['blur(0px)', 'blur(12px)']);

  const close = () => setOpenMenu(null);

  return (
    <>
      <motion.header
        className="fixed top-0 left-0 right-0 z-50"
        style={{ backgroundColor, borderBottom, backdropFilter }}
      >
        <div className="container mx-auto px-6 flex flex-col">

          {/* ── Utility bar ─────────────────────────────────────────────────── */}
          <div className="hidden md:flex items-center justify-between py-1 border-b border-border/20">
            <div className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground/50 uppercase tracking-widest">
              <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse shrink-0" />
              VeriGate — Critical Infrastructure AI Governance
            </div>
            <div className="flex items-center gap-1.5">
              <a href="/guardian-qs/"    className="px-2.5 py-0.5 rounded border border-primary/30  text-[10px] font-mono font-bold text-primary  hover:bg-primary/10  transition-all whitespace-nowrap">GUARDIAN QS ↗</a>
              <a href="/autospec/"       className="px-2.5 py-0.5 rounded border border-sky-400/30   text-[10px] font-mono font-bold text-sky-400   hover:bg-sky-400/10   transition-all whitespace-nowrap">AUTOSPEC ↗</a>
              <a href="/talent-scout/"   className="px-2.5 py-0.5 rounded border border-amber-400/30 text-[10px] font-mono font-bold text-amber-400 hover:bg-amber-400/10 transition-all whitespace-nowrap">TALENT SCOUT ↗</a>
              <a href="/kojie-tools/"    className="ml-1 px-3 py-0.5 rounded bg-primary text-[10px] font-mono font-bold text-primary-foreground hover:bg-primary/90 transition-all whitespace-nowrap">Try It →</a>
            </div>
          </div>

          {/* ── Main nav row ────────────────────────────────────────────────── */}
          <div className="h-16 flex items-center justify-between">

            {/* Logo */}
            <a href="https://guardianposse.com" className="flex items-center gap-2.5 hover:opacity-80 transition-opacity shrink-0" title="Guardian Posse Hub">
              <img src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`} alt="Guardian Posse" className="w-8 h-8 object-contain shrink-0" />
              <div className="text-left leading-none">
                <div className="flex items-baseline gap-px leading-none">
                  <span className="text-[13px] font-mono font-bold tracking-tight text-white">Nucleus</span>
                  <sup className="text-[8px] font-bold font-mono" style={{ color: '#00FFC8', lineHeight: 1 }}>RTOS</sup>
                </div>
                <div className="flex items-center gap-1 mt-[3px]">
                  <span className="text-[8px] font-mono font-semibold uppercase tracking-[0.14em]" style={{ color: '#00E5FF' }}>VeriGate</span>
                  <span className="text-[8px] font-mono text-muted-foreground/50">×</span>
                  <span className="text-[8px] font-mono font-semibold uppercase tracking-[0.14em]" style={{ color: '#F2A900' }}>Guardian Posse Nucleus</span>
                </div>
              </div>
            </a>

            {/* Desktop nav */}
            <nav className="hidden md:flex items-center gap-7 text-sm font-mono uppercase tracking-wider text-muted-foreground">
              {NAV_MENUS.map(menu => (
                <div
                  key={menu.id}
                  className="relative"
                  onMouseEnter={() => setOpenMenu(menu.id)}
                  onMouseLeave={() => setOpenMenu(null)}
                >
                  <button
                    type="button"
                    onClick={() => setOpenMenu(v => v === menu.id ? null : menu.id)}
                    aria-expanded={openMenu === menu.id}
                    className="flex items-center gap-1 hover:text-primary transition-colors whitespace-nowrap focus:outline-none"
                  >
                    {menu.label}
                    {menu.sup && (
                      <sup className="text-[7px] relative -top-1.5 tracking-widest font-bold text-primary">{menu.sup}</sup>
                    )}
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${openMenu === menu.id ? 'rotate-180' : ''}`} />
                  </button>

                  <AnimatePresence>
                    {openMenu === menu.id && (
                      <motion.div
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.15 }}
                        className="absolute top-full mt-3 border border-border bg-background/97 backdrop-blur-sm rounded shadow-[0_8px_32px_-8px_rgba(0,0,0,0.85)] z-50 overflow-hidden"
                        style={{
                          width: `${menu.width}px`,
                          ...(menu.align === 'right' ? { right: 0 } : { left: 0 }),
                          maxHeight: 'min(78vh, calc(100vh - 6rem))',
                        }}
                      >
                        {/* Top bar */}
                        <div className="px-4 pt-2.5 pb-1.5 text-[9px] font-mono uppercase tracking-[0.22em] text-muted-foreground/60 border-b border-border/60 bg-background/97 flex items-center justify-between shrink-0">
                          <span>{menu.hint}</span>
                        </div>

                        {/* Column grid */}
                        <div
                          className="overflow-y-auto"
                          style={{
                            display: 'grid',
                            gridTemplateColumns: `repeat(${menu.columns.length}, 1fr)`,
                            maxHeight: 'calc(78vh - 2.5rem)',
                          }}
                        >
                          {menu.columns.map((col, ci) => (
                            <div
                              key={ci}
                              className={`p-4 space-y-4 ${ci < menu.columns.length - 1 ? 'border-r border-border/30' : ''}`}
                            >
                              {col.map(section => (
                                <div key={section.heading}>
                                  <div className="text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-foreground/90 border-b border-border/50 pb-1 mb-1.5">
                                    {section.heading}
                                  </div>
                                  <div className="space-y-0">
                                    {section.items.map(item => (
                                      <Link
                                        key={item.href}
                                        href={item.href}
                                        onClick={close}
                                        className="flex items-center px-1.5 py-[4px] text-[9px] font-mono uppercase tracking-widest text-slate-400 hover:text-primary hover:bg-primary/8 rounded transition-colors whitespace-nowrap"
                                      >
                                        {item.label}
                                      </Link>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ))}

              <Link href="/team"    className="hover:text-primary transition-colors whitespace-nowrap">Team</Link>
              <Link
                href="/contact"
                className="text-foreground hover:text-primary transition-colors border border-border/70 hover:border-primary/50 px-4 py-1.5 rounded whitespace-nowrap"
              >
                Contact
              </Link>
            </nav>

            {/* Mobile hamburger */}
            <button
              className="md:hidden text-foreground hover:text-primary transition-colors p-2"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="w-6 h-6" />
            </button>
          </div>
        </div>
      </motion.header>

      {/* ── Mobile full-screen menu ──────────────────────────────────────────── */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed inset-0 z-[100] bg-background flex flex-col overflow-y-auto"
          >
            {/* Header */}
            <div className="container mx-auto px-6 h-16 flex items-center justify-between border-b border-border/50 shrink-0">
              <div>
                <div className="font-bold text-base leading-none tracking-tight">
                  Guardian Posse<span className="text-primary">™</span>
                </div>
                <div className="text-[10px] text-primary uppercase tracking-widest font-mono mt-0.5">VeriGate Platform</div>
              </div>
              <button
                className="text-foreground hover:text-primary transition-colors p-2"
                onClick={() => setMobileOpen(false)}
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Utility links */}
            <div className="border-b border-border/30 px-6 py-2 flex flex-wrap gap-2">
              <a href="/guardian-qs/"  className="text-[10px] font-mono font-bold text-primary border border-primary/30 px-2.5 py-1 rounded hover:bg-primary/10 transition-all">GUARDIAN QS ↗</a>
              <a href="/autospec/"     className="text-[10px] font-mono font-bold text-sky-400 border border-sky-400/30 px-2.5 py-1 rounded hover:bg-sky-400/10 transition-all">AUTOSPEC ↗</a>
              <a href="/talent-scout/" className="text-[10px] font-mono font-bold text-amber-400 border border-amber-400/30 px-2.5 py-1 rounded hover:bg-amber-400/10 transition-all">TALENT SCOUT ↗</a>
            </div>

            {/* Accordion nav */}
            <nav className="flex-1 container mx-auto px-6 py-4 space-y-2">
              {NAV_MENUS.map(menu => (
                <div key={menu.id} className="border border-border/40 rounded-lg overflow-hidden">
                  <button
                    className="w-full flex items-center justify-between px-4 py-3.5 font-mono text-sm uppercase tracking-wider text-foreground hover:text-primary transition-colors"
                    onClick={() => setMobileExp(v => v === menu.id ? null : menu.id)}
                  >
                    <span>
                      {menu.label}
                      {menu.sup && <sup className="text-[8px] text-primary ml-0.5">{menu.sup}</sup>}
                    </span>
                    <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${mobileExp === menu.id ? 'rotate-180' : ''}`} />
                  </button>

                  <AnimatePresence>
                    {mobileExp === menu.id && (
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: 'auto' }}
                        exit={{ height: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                      >
                        <div className="border-t border-border/40 p-4 space-y-4">
                          {menu.columns.flat().map(section => (
                            <div key={section.heading}>
                              <div className="text-[9px] font-mono font-bold uppercase tracking-widest text-primary/70 mb-2 pb-1 border-b border-border/30">
                                {section.heading}
                              </div>
                              <div className="space-y-1 pl-1">
                                {section.items.map(item => (
                                  <Link
                                    key={item.href}
                                    href={item.href}
                                    onClick={() => setMobileOpen(false)}
                                    className="block text-[10px] font-mono uppercase tracking-widest text-slate-300 hover:text-primary transition-colors py-1"
                                  >
                                    {item.label}
                                  </Link>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ))}

              {/* Bottom actions */}
              <div className="flex gap-3 pt-2">
                <Link
                  href="/team"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center py-3 font-mono text-sm uppercase tracking-wider border border-border rounded-lg hover:text-primary hover:border-primary/50 transition-colors"
                >
                  Team
                </Link>
                <Link
                  href="/contact"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center py-3 font-mono text-sm uppercase tracking-wider border border-primary text-primary rounded-lg hover:bg-primary/10 transition-colors"
                >
                  Contact
                </Link>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
