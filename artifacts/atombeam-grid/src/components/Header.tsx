import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { motion, useScroll, useTransform, AnimatePresence } from 'framer-motion';
import { Menu, X, ChevronDown } from 'lucide-react';

// group: 'chains'       → col 1 — physical/operational domain chains
// group: 'ai'           → col 2 — AI governance inspector chains
// group: 'pcmbot'       → col 3 — PCM^bot verticals & demo tools
// group: 'tools'        → col 4 — platform & tools (secondary pages)
// group: 'neurpac'      → col 5 — AtomBeam's NeurPac (platforming partner, separate brand)
// group: 'nucleus'      → col 6 — Guardian Posse Nucleus Codec (GP's own codec — GCQ/APWR/CRTA)
// group: 'cybersecurity'→ col 7 — VPS³ architecture · Nucleus Codec SDK · GP cyber platform mesh
// isHeader: true    → sub-group divider row (no href needed)
type VGItem =
  | { isHeader?: false; label: string; href: string; group: 'chains' | 'ai' | 'pcmbot' | 'tools' | 'neurpac' | 'nucleus' | 'cybersecurity' | 'roi' }
  | { isHeader: true;  label: string; href?: never; group: 'chains' | 'ai' | 'pcmbot' | 'tools' | 'neurpac' | 'nucleus' | 'cybersecurity' | 'roi' };

const VERIGATE_LINKS: VGItem[] = [
  // ── Operational chains ──────────────────────────────────────────────────────
  { isHeader: true,  label: 'Water & Environment',          group: 'chains' },
  { label: '▶ Water Conservation',       href: '/water-conservation',         group: 'chains' },
  { label: '▶ Nuclear Water & Wells',    href: '/nuclear-water-wells',        group: 'chains' },
  { label: '▶ Water Treatment Chain',    href: '/water-treatment-chain',      group: 'chains' },
  { label: '▶ Colorado River Chain',     href: '/colorado-river-chain',       group: 'chains' },
  { label: '▶ Water Deluge Chain',       href: '/water-deluge-chain',         group: 'chains' },

  { isHeader: true,  label: 'OT / Industrial Control',       group: 'chains' },
  { label: '▶ SCADA Sensor Chain',       href: '/scada-chain',                group: 'chains' },
  { label: '★ OT/IT Gap Bridge',         href: '/ot-gap-bridge',              group: 'chains' },
  { label: '▶ OT Compliance L2',         href: '/ot-compliance-l2',           group: 'chains' },
  { label: '▶ OT Network Defense',       href: '/ot-network-defense',         group: 'chains' },
  { label: '★ OT Managed Compliance',   href: '/ot-managed-compliance',      group: 'chains' },

  { isHeader: true,  label: 'Critical Infrastructure',       group: 'chains' },
  { label: '▶ Power Grid Chain',         href: '/power-grid-chain',           group: 'chains' },
  { label: '⬡ Electrical Grid Telemetry',href: '/electrical-grid-chain',      group: 'chains' },
  { label: '⬡ Data Center Chain',        href: '/data-center-chain',          group: 'chains' },
  { label: '⬡ Change Control & Permits', href: '/change-control-chain',       group: 'chains' },
  { label: '⬡ Full Chain Audit (Root)',  href: '/full-chain-audit',            group: 'chains' },
  { label: '▶ Pipeline Leak Detection',  href: '/pipeline-leak-chain',        group: 'chains' },
  { label: '▶ Bridge Health Chain',      href: '/bridge-chain',               group: 'chains' },
  { label: '▶ Earthquake Early Warning', href: '/seismic-chain',              group: 'chains' },

  { isHeader: true,  label: 'Aerospace & Launch',            group: 'chains' },
  { label: '▶ Raptor Engine Chain',      href: '/raptor-chain',               group: 'chains' },
  { label: '▶ Starship Loading Chain',   href: '/starship-loading-chain',     group: 'chains' },

  { isHeader: true,  label: 'Maritime',                      group: 'chains' },
  { label: '▶ Maritime MARPOL Chain',    href: '/maritime-chain',             group: 'chains' },
  { label: '▶ AIS Track Integrity',      href: '/ais-track-integrity',        group: 'chains' },
  { label: '▶ Satellite Dark Receipt',   href: '/satellite-observed-dark',    group: 'chains' },
  { label: '★ Satellite Telemetry Chain', href: '/satellite-telemetry',        group: 'chains' },
  { isHeader: true,  label: 'Nuclear D&D Compliance',        group: 'chains' },
  { label: '★ Corrective Action (CAP)',  href: '/nuclear-cap',                group: 'chains' },
  { label: '★ RadCon Field Receipts',    href: '/radcon-field-receipts',      group: 'chains' },
  { label: '★ Lifecycle Evidence Spine', href: '/lifecycle-evidence-spine',   group: 'chains' },
  { label: '▶ Work Permit Receipt Chain',    href: '/work-permit-receipt-chain',   group: 'chains' },
  { label: '▶ Data Release Authorization',   href: '/data-release-authorization',  group: 'chains' },
  { label: '▶ Cross-site Lineage Imprint',   href: '/cross-site-lineage-imprint',  group: 'chains' },
  { label: '▶ Cross-Spine Normalization',    href: '/cross-spine-normalization',   group: 'chains' },
  { label: '★ ALARA Dose Chain',             href: '/alara-dose-chain',            group: 'chains' },
  { label: '★ 10 CFR 50.59 Screen',          href: '/cfr-50-59-screen',            group: 'chains' },
  { label: '★ License Termination Chain',    href: '/license-termination-chain',   group: 'chains' },
  { label: '★ Decom Cost Assurance',         href: '/decom-cost-assurance',        group: 'chains' },

  { isHeader: true,  label: 'Process Safety',                group: 'chains' },
  { label: '★ SIL Functional Safety',        href: '/sil-functional-safety',       group: 'chains' },
  { label: '★ LOPA Process Safety',          href: '/lopa-process-safety',         group: 'chains' },
  { label: '★ Alarm Management Chain',       href: '/alarm-management-chain',      group: 'chains' },
  { label: '★ ISA-62443 Loop Chain',         href: '/isa-62443-loop-chain',        group: 'chains' },

  { isHeader: true,  label: 'Drone & UAS',                   group: 'chains' },
  { label: '▶ Drone Swarm Chain',        href: '/drone-swarm',                group: 'chains' },
  { label: '▶ Drone BVLOS Chain',        href: '/bvlos-chain',                group: 'chains' },
  { label: '▶ Air-Sea Evidence Fusion',  href: '/air-sea-evidence-fusion',    group: 'chains' },
  { label: '▶ Vessel-Launched Drone Auth', href: '/vessel-launched-drone-auth', group: 'chains' },
  { label: '▶ Maritime Exclusion Zone Drone', href: '/maritime-exclusion-zone-drone', group: 'chains' },

  { isHeader: true,  label: 'Autonomous / Transport',        group: 'chains' },
  { label: '▶ AV Sensor Chain',          href: '/av-chain',                   group: 'chains' },
  { label: '▶ Railroad Track Chain',     href: '/railroad-chain',             group: 'chains' },

  { isHeader: true,  label: 'Food & Life Sciences',          group: 'chains' },
  { label: '▶ Food Safety FSMA Chain',   href: '/food-safety-chain',          group: 'chains' },
  { label: '★ Acoustic Ultrasound Chain', href: '/acoustic-ultrasound-chain',  group: 'chains' },
  { label: '▶ Medical Device Chain',     href: '/medical-device-chain',       group: 'chains' },

  { isHeader: true,  label: 'Cyber & Compliance',            group: 'chains' },
  { label: '▶ ZeroClaw C2 Cyber',        href: '/zeroclaw',                   group: 'chains' },
  { label: '▶ AI Governance Evidence',   href: '/ai-governance-evidence',     group: 'chains' },
  { label: '▶ Config Management',        href: '/config-mgmt-evidence',       group: 'chains' },
  { label: '▶ Incident Response',        href: '/incident-response-evidence', group: 'chains' },
  { label: '▶ IT/OT Bridge',             href: '/it-ot-bridge',               group: 'chains' },
  { label: '▶ Distributed Architecture', href: '/distributed-arch',           group: 'chains' },
  { label: '▶ Recovery Verification',    href: '/recovery-verification',      group: 'chains' },
  { label: '▶ Autonomous Update',        href: '/autonomous-update',          group: 'chains' },
  { label: '▶ Supply Chain',             href: '/supply-chain-evidence',      group: 'chains' },
  { label: '▶ PQC Migration',            href: '/pqc-migration-evidence',     group: 'chains' },
  { label: '▶ SAP Compliance',           href: '/special-access-programs',    group: 'chains' },
  { label: '▶ FIPS 140-3 Readiness',    href: '/fips-readiness',             group: 'chains' },

  { isHeader: true,  label: 'Legal & Capability',            group: 'chains' },
  { label: '★ SBIR Capability',         href: '/sbir-capability',            group: 'chains' },
  { label: '★ SAP Inspection Brief',    href: '/sap-capability-brief',       group: 'chains' },
  { label: '★ VeriGate Law Enforce.',   href: '/verigate-law-enforcement',   group: 'chains' },
  { label: '★ Law & Compliance Bridge', href: '/law-compliance-bridge',      group: 'chains' },

  // ── AI governance inspector chains ──────────────────────────────────────────
  { isHeader: true,  label: 'AI Governance Core',            group: 'ai' },
  { label: '★ AI Inference Governance',         href: '/ai-inference-governance',     group: 'ai' },
  { label: '★ AI Governance Chain',             href: '/ai-governance-chain',         group: 'ai' },
  { label: '★ Cyber AI Governance',             href: '/cyber-ai-governance',         group: 'ai' },
  { label: '★ VR AI Accountability Chain',      href: '/vr-ai-accountability',        group: 'ai' },
  { label: '★ AI Mission Authorization',        href: '/ai-mission-auth',             group: 'ai' },
  { label: '★ AI Governance Continuity',        href: '/ai-governance-continuity',    group: 'ai' },

  { isHeader: true,  label: 'Governance Instruments',        group: 'ai' },
  { label: '★ AI Governance Roadmap',           href: '/ai-governance-roadmap',       group: 'ai' },
  { label: '★ Governance Coherence Score',      href: '/governance-coherence',        group: 'ai' },
  { label: '★ Precision Evidence Protocol',     href: '/precision-evidence-protocol', group: 'ai' },
  { label: '★ Review Authority Access',         href: '/review-authority-access',     group: 'ai' },

  { isHeader: true,  label: 'ISR / Sensor Chain',            group: 'ai' },
  { label: '★ Thermal Frame Chain',             href: '/thermal-frame-chain',         group: 'ai' },
  { label: '★ Acoustic Sensor Receipt',         href: '/acoustic-sensor-receipt',     group: 'ai' },
  { label: '★ Tamper Evidence Receipt',         href: '/tamper-evidence-receipt',     group: 'ai' },
  { label: '★ VR Frame Anchor',                 href: '/vr-frame-anchor',             group: 'ai' },

  { isHeader: true,  label: 'C2 / Relay',                    group: 'ai' },
  { label: '★ WSV Continuity Protocol',         href: '/wsv-continuity',              group: 'ai' },
  { label: '★ Satellite Relay Node',            href: '/satellite-relay-node',        group: 'ai' },
  { label: '★ Maritime Mesh Relay',             href: '/maritime-mesh-relay',         group: 'ai' },
  { label: '★ Multinational Relay Bridge',      href: '/multinational-relay-bridge',  group: 'ai' },
  { label: '★ Civilian Relay Authorization',    href: '/civilian-relay-auth',         group: 'ai' },

  { isHeader: true,  label: 'Mission Receipts',               group: 'ai' },
  { label: '★ Operator Testimony Receipt',      href: '/operator-testimony-receipt',  group: 'ai' },
  { label: '★ Orbital Reconvergence',           href: '/orbital-reconvergence',       group: 'ai' },
  { label: '★ Electronic Warfare Chain',        href: '/electronic-warfare-chain',    group: 'ai' },
  { label: '★ Dark Mission Receipt',            href: '/dark-mission-receipt',        group: 'ai' },
  { label: '★ Mission Coverage Plan',           href: '/mission-coverage-plan',       group: 'ai' },
  { label: '★ Emergency Recovery Receipt',      href: '/emergency-recovery-receipt',  group: 'ai' },
  { label: '★ Mission Amendment Receipt',       href: '/mission-amendment-receipt',   group: 'ai' },

  { isHeader: true,  label: 'Domain AI Bridges',             group: 'ai' },
  { label: '★ Drone Swarm AI Governance',       href: '/drone-swarm-ai-governance',   group: 'ai' },
  { label: '★ Infrastructure AI Governance',    href: '/infrastructure-ai-governance', group: 'ai' },
  { label: '★ Legal AI Governance',             href: '/legal-ai-governance',          group: 'ai' },
  { label: '★ Nuclear AI Governance',           href: '/nuclear-ai-governance',        group: 'ai' },
  { label: '★ Layer 2 Topology Forensics',      href: '/layer2-topology-forensics',    group: 'ai' },
  { label: '★ Ring Topology Agent Receipt',     href: '/ring-topology-agent-receipt',  group: 'ai' },

  { isHeader: true,  label: 'Framework Chains',              group: 'ai' },
  { label: '▶ Training Data Provenance',        href: '/training-data-chain',         group: 'ai' },
  { label: '▶ Model Drift Surveillance',        href: '/model-drift-chain',           group: 'ai' },
  { label: '▶ AI Explainability',              href: '/ai-explainability-chain',     group: 'ai' },
  { label: '▶ AI Incident Reporting',          href: '/ai-incident-chain',           group: 'ai' },
  { label: '▶ AI Procurement Audit',           href: '/ai-procurement-chain',        group: 'ai' },

  { isHeader: true,  label: 'Governance Visuals',             group: 'ai' },
  { label: '⬡ Pipeline Flow Graphic',          href: '/ai-gov-graphic-a',            group: 'ai' },
  { label: '⬡ Coverage Matrix Graphic',        href: '/ai-gov-graphic-b',            group: 'ai' },
  { label: '⬡ Governance Graphic C',           href: '/ai-gov-graphic-c',            group: 'ai' },

  { isHeader: true,  label: 'Proposed',                      group: 'ai' },
  { label: '⬡ AI Governance Kernel',           href: '/ai-governance-kernel',        group: 'ai' },
  { label: '⬡ VCG Trade Governance',           href: '/vcg-integration',             group: 'ai' },
  { label: '⬡ AI Inference CRTA Bridge',       href: '/inference-crta',              group: 'ai' },
  { label: '⬡ PQC Algorithm Manifest',         href: '/pqc-manifest',                group: 'ai' },

  // ── PCM^bot verticals & demo tools ─────────────────────────────────────────
  { isHeader: true,  label: 'Robotics Verticals',            group: 'pcmbot' },
  { label: '▶ PCM^bot Hub',                    href: '/pcm-bot',                     group: 'pcmbot' },
  { label: '▶ PCM^bot ROI Calculator',         href: '/pcm-bot-roi',                 group: 'pcmbot' },
  { label: '▶ PCM × Humanoid Robots',          href: '/pcm-humanoid',                group: 'pcmbot' },
  { label: '▶ Humanoid Capability Bridge',     href: '/pcm-humanoid-bridge',         group: 'pcmbot' },
  { label: '▶ Humanoid AI Governance',         href: '/pcm-humanoid-governance',     group: 'pcmbot' },
  { label: '▶ Humanoid RTOS Guide',            href: '/pcm-humanoid-rtos',           group: 'pcmbot' },
  { label: '▶ Humanoid Live Demo',             href: '/pcm-humanoid-demo',           group: 'pcmbot' },
  { label: '▶ PCM × Prosthetics',             href: '/pcm-prosthetics',             group: 'pcmbot' },
  { label: '▶ PCM × Surgical Robots',         href: '/pcm-surgical',                group: 'pcmbot' },
  { label: '▶ PCM × Space Robots',            href: '/pcm-space-robots',            group: 'pcmbot' },
  { label: '▶ PCM × Underwater ROVs',         href: '/pcm-underwater-rov',          group: 'pcmbot' },

  { isHeader: true,  label: 'Compliance Evidence',           group: 'pcmbot' },
  { label: '▶ Authority Continuity',           href: '/pcm-authority-continuity',    group: 'pcmbot' },
  { label: '▶ AI Governance Evidence',         href: '/ai-governance-evidence',      group: 'pcmbot' },
  { label: '▶ Config Management Evidence',     href: '/config-mgmt-evidence',        group: 'pcmbot' },
  { label: '▶ Incident Response Evidence',     href: '/incident-response-evidence',  group: 'pcmbot' },
  { label: '▶ IT/OT Bridge Evidence',          href: '/it-ot-bridge',                group: 'pcmbot' },
  { label: '▶ Distributed Architecture',       href: '/distributed-arch',            group: 'pcmbot' },
  { label: '▶ Recovery Verification',          href: '/recovery-verification',       group: 'pcmbot' },
  { label: '▶ Autonomous Update',              href: '/autonomous-update',           group: 'pcmbot' },
  { label: '▶ Supply Chain Evidence',          href: '/supply-chain-evidence',       group: 'pcmbot' },
  { label: '▶ PQC Migration Evidence',         href: '/pqc-migration-evidence',      group: 'pcmbot' },
  { label: '▶ SAP / DoD 5205.07',             href: '/special-access-programs',     group: 'pcmbot' },
  { label: '▶ FIPS 140-3 Readiness',          href: '/fips-readiness',              group: 'pcmbot' },
  { label: '★ OT Managed Compliance',         href: '/ot-managed-compliance',       group: 'pcmbot' },
  { label: '★ SBIR Capability Statement',     href: '/sbir-capability',             group: 'pcmbot' },
  { label: '★ SAP Inspection Brief',          href: '/sap-capability-brief',        group: 'pcmbot' },
  { label: '★ VeriGate Law Enforcement',      href: '/verigate-law-enforcement',    group: 'pcmbot' },
  { label: '★ Law & Compliance Bridge',       href: '/law-compliance-bridge',       group: 'pcmbot' },

  { isHeader: true,  label: 'Live Demo Tools',               group: 'pcmbot' },
  { label: '▶ PCM Calculators',               href: '/pcm-calculators',             group: 'pcmbot' },
  { label: '▶ Live Pipeline',                 href: '/pipeline',                    group: 'pcmbot' },
  { label: '▶ rtosPCM',                       href: '/rtospcm',                     group: 'pcmbot' },

  // ── Platform & tools ──────────────────────────────────────────────────────
  { isHeader: true,  label: 'RTOS Testbed',                      group: 'tools' },
  { label: '★ PCM Integration Testbed',  href: '/neurpac-testbed',            group: 'tools' },
  { label: '★ Nucleus Telemetry',        href: '/neurpac-telemetry',          group: 'tools' },
  { label: '★ Video Telemetry',          href: '/nucleus-video-codec',        group: 'tools' },
  { label: '▶ Nucleus C2 Demo',           href: '/neurpac-c2',                 group: 'tools' },
  { label: '▶ Live Pipeline',            href: '/pipeline',                   group: 'tools' },
  { label: '▶ rtosPCM',                  href: '/rtospcm',                    group: 'tools' },

  { isHeader: true,  label: 'Compliance & Readiness',            group: 'tools' },
  { label: 'RTOS Compliance',     href: '/rtos-compliance',            group: 'tools' },
  { label: 'SDK Validator',       href: '/rtos-sdk',                   group: 'tools' },
  { label: 'Readiness Map',       href: '/cmmc',                       group: 'tools' },
  { label: 'Quantum Readiness',   href: '/quantum-readiness',          group: 'tools' },
  { label: 'LWQP Checkpoint',     href: '/lwqp-checkpoint',            group: 'tools' },
  { label: 'Accreditation',       href: '/accreditation',              group: 'tools' },
  { label: 'Security Briefing',   href: '/security-briefing',          group: 'tools' },

  { isHeader: true,  label: 'Platform Specs',                    group: 'tools' },
  { label: 'First Use Case',      href: '/verigate-first-use-case',    group: 'tools' },
  { label: 'VeriGate Spec',       href: '/verigate',                   group: 'tools' },
  { label: 'VeriGate Reference',  href: '/verigate-reference',         group: 'tools' },
  { label: 'Receipt Ledger',      href: '/receipts',                   group: 'tools' },
  { label: 'Nuclear Telemetry',   href: '/nuclear-telemetry',          group: 'tools' },
  { label: 'Optical Lab / Linac', href: '/linac',                      group: 'tools' },
  { label: 'Integration Testbed', href: '/verigate-integration',       group: 'tools' },
  { label: '⬡ SDK Kit',           href: '/verigate-integration#sdk-kit', group: 'tools' },
  { label: 'ROI Calculators ↗',   href: '/roi-space',                  group: 'tools' },

  // ── ROI Calculators (all verticals) ─────────────────────────────────────────
  { isHeader: true,  label: 'Core & Robotics',                group: 'roi' },
  { label: '▶ Grid ROI Calculator',      href: '/#calculator',         group: 'roi' },
  { label: '▶ PCM^bot ROI Calculator',   href: '/pcm-bot-roi',         group: 'roi' },
  { label: '▶ PCM Calculators',          href: '/pcm-calculators',     group: 'roi' },

  { isHeader: true,  label: 'New Verticals',                  group: 'roi' },
  { label: '🛰️ Space / SpaceRTOS ROI',   href: '/roi-space',           group: 'roi' },
  { label: '☢️ Nuclear Ops ROI',          href: '/roi-nuclear',         group: 'roi' },
  { label: '🚗 Automotive / ADAS ROI',   href: '/roi-automotive',      group: 'roi' },
  { label: '🌊 Subsea / ROV ROI',        href: '/roi-subsea',          group: 'roi' },
  { label: '🥽 VR / Synthetic ROI',      href: '/roi-vr',              group: 'roi' },
  { label: '🎯 Recruiting / HR Tech ROI', href: '/roi-recruiting',     group: 'roi' },

  { isHeader: true,  label: 'Domain Chains',                  group: 'roi' },
  { label: '⚓ Defense & Maritime ROI',   href: '/#calculator',         group: 'roi' },
  { label: '🛸 Drone / UAS ROI',          href: '/#calculator',         group: 'roi' },
  { label: '📦 Logistics / IoT ROI',     href: '/#calculator',         group: 'roi' },
  { label: '⚖️ Legal Infra ROI',          href: '/#calculator',         group: 'roi' },
  { label: '🔬 Optical Lab ROI',          href: '/#calculator',         group: 'roi' },

  // ── Guardian Posse Nucleus Codec (GP's own invention — not NeurPac) ────────
  // col 1 ──────────────────────────────────────────────────────────────────────
  { isHeader: true,  label: 'Codec Architecture',          group: 'nucleus' },
  { label: '⬡ GCQ Technology',           href: '/nucleus-gcq',            group: 'nucleus' },
  { label: '⬡ Nucleus Codec Demo',       href: '/nucleus-codec',          group: 'nucleus' },
  { label: '⬡ Compression Ratios',       href: '/nucleus-compression',    group: 'nucleus' },
  { label: '⬡ Live Telemetry',           href: '/nucleus-telemetry',      group: 'nucleus' },

  // col 2 ──────────────────────────────────────────────────────────────────────
  { isHeader: true,  label: 'AI Model Governance',         group: 'nucleus' },
  { label: '⬡ LLM Governance Chain',    href: '/nucleus-llm-governance',  group: 'nucleus' },
  { label: '⬡ AI Integrity Chain',      href: '/nucleus-ai-integrity',    group: 'nucleus' },
  { label: '⬡ Multi-Cognitive Chain',   href: '/nucleus-multi-agent',     group: 'nucleus' },
  { label: '⬡ Local Agent Governance',  href: '/nucleus-local-agent',     group: 'nucleus' },
  { label: '⬡ Retroactive Governance',  href: '/nucleus-retro-gov',       group: 'nucleus' },
  { label: '⬡ Distributed Legal AI',    href: '/nucleus-distributed-legal',     group: 'nucleus' },
  { label: '⬡ Legal Execution Chain',   href: '/nucleus-legal-execution',        group: 'nucleus' },
  { label: '⬡ Privilege Preservation',  href: '/nucleus-privilege-preservation', group: 'nucleus' },
  { label: '⬡ Evidence Chain',          href: '/nucleus-evidence-chain',         group: 'nucleus' },

  // col 1 ──────────────────────────────────────────────────────────────────────
  { isHeader: true,  label: 'Runtime & Deployment',        group: 'nucleus' },
  { label: '⬡ Continuous Governance',   href: '/nucleus-continuous-gov',  group: 'nucleus' },
  { label: '⬡ Deployment Auth',         href: '/nucleus-deployment-auth', group: 'nucleus' },
  { label: '⬡ Federated Governance',    href: '/nucleus-federated-gov',   group: 'nucleus' },
  { label: '⬡ Zero-Knowledge Proofs',   href: '/nucleus-zk-proofs',       group: 'nucleus' },

  // col 2 ──────────────────────────────────────────────────────────────────────
  { isHeader: true,  label: 'Sensor · Media · Oversight',  group: 'nucleus' },
  { label: '⬡ Video Codec Governance',  href: '/nucleus-video-codec',     group: 'nucleus' },
  { label: '⬡ Image Gov (FAM-VG)',      href: '/nucleus-image-gov',       group: 'nucleus' },
  { label: '⬡ Human Oversight Gov',    href: '/nucleus-human-oversight',  group: 'nucleus' },
  { label: '⬡ Embedded AI Gov',        href: '/nucleus-embedded-ai',     group: 'nucleus' },

  // col 1 ──────────────────────────────────────────────────────────────────────
  { isHeader: true,  label: 'Domain Protocol Bridges',     group: 'nucleus' },
  { label: '⬡ OT/ICS AI Gov',          href: '/nucleus-ot-gov',          group: 'nucleus' },
  { label: '⬡ Codec Gov (FAM-NC)',     href: '/nucleus-codec-gov',       group: 'nucleus' },
  { label: '⬡ Config/Incident Gov',   href: '/nucleus-ci-gov',          group: 'nucleus' },
  { label: '⬡ ZeroClaw Gov',          href: '/nucleus-zeroclaw-gov',    group: 'nucleus' },

  // col 2 ──────────────────────────────────────────────────────────────────────
  { isHeader: true,  label: 'Authority · SAP · Lifecycle', group: 'nucleus' },
  { label: '⬡ Authority Bridge',       href: '/nucleus-authority-bridge', group: 'nucleus' },
  { label: '⬡ SAP Bridge',            href: '/nucleus-sap-bridge',      group: 'nucleus' },
  { label: '⬡ Lifecycle Spine',       href: '/nucleus-lifecycle-spine',  group: 'nucleus' },
  { label: '⬡ Recovery & Supply',     href: '/nucleus-recovery-supply',  group: 'nucleus' },

  // col 1 ──────────────────────────────────────────────────────────────────────
  { isHeader: true,  label: 'Update · PQ · Supply Chain',  group: 'nucleus' },
  { label: '⬡ Autonomous Update Gov', href: '/nucleus-autonomous-update', group: 'nucleus' },
  { label: '⬡ Post-Quantum Evidence', href: '/nucleus-pq-evidence',      group: 'nucleus' },
  { label: '⬡ Model Supply Chain',    href: '/nucleus-supply-chain',     group: 'nucleus' },
  { label: '⬡ Post-Quantum Chain',    href: '/nucleus-post-quantum',     group: 'nucleus' },

  // col 2 ──────────────────────────────────────────────────────────────────────
  { isHeader: true,  label: 'Full Chain Audit',            group: 'nucleus' },
  { label: '⬡ FC Core Gov (FAM-FC1)', href: '/nucleus-full-chain-core',     group: 'nucleus' },
  { label: '⬡ FC Extended (FAM-FC2)', href: '/nucleus-full-chain-extended', group: 'nucleus' },
  { label: '⬡ Change Control Gov',   href: '/nucleus-change-control',       group: 'nucleus' },
  { label: '⬡ IRM Gov',              href: '/nucleus-incident-mgmt',        group: 'nucleus' },
  { label: '⬡ Full Chain AI Gov',    href: '/nucleus-ai-gov-chain',         group: 'nucleus' },

  // col 1 ──────────────────────────────────────────────────────────────────────
  { isHeader: true,  label: 'Operational Domains',          group: 'nucleus' },
  { label: '⬡ Drone & UAS Gov',      href: '/nucleus-drone-isr-gov',        group: 'nucleus' },
  { label: '⬡ Maritime Ops Gov',     href: '/nucleus-maritime-gov',         group: 'nucleus' },
  { label: '⬡ VR/Synthetic Dom Gov', href: '/nucleus-vr-domain-gov',        group: 'nucleus' },
  { label: '⬡ ISR Intelligence Gov', href: '/nucleus-isr-intel-gov',        group: 'nucleus' },
  { label: '⬡ Cross-Domain Ops',     href: '/nucleus-cross-domain-ops',     group: 'nucleus' },
  { label: '⬡ Governance Spine',     href: '/governance-spine',             group: 'nucleus' },

  // col 2 (or wraps to new row) ────────────────────────────────────────────────
  { isHeader: true,  label: 'IP & Patent Record',          group: 'nucleus' },
  { label: '⬡ First Use Case',        href: '/verigate-first-use-case',  group: 'nucleus' },

  // ── Cybersecurity Hub (VPS³ · Nucleus Codec SDK · GP platform mesh) ────────
  { isHeader: true,  label: 'VPS³ Architecture',             group: 'cybersecurity' },
  { label: '★ Nucleus Cybersecurity Hub',    href: '/nucleus-cybersecurity',              group: 'cybersecurity' },
  { label: '★ VPS(IN) Engine Spec',          href: '/nucleus-cybersecurity#engine',       group: 'cybersecurity' },
  { label: '★ VPS(PT) Pass-Through Fuel',    href: '/nucleus-cybersecurity#fuel',         group: 'cybersecurity' },
  { label: '★ VPS(CO) Compliance Meter',     href: '/nucleus-cybersecurity#speedometer',  group: 'cybersecurity' },
  { label: '★ Cross-VPS PCM Chain',          href: '/nucleus-cybersecurity#pcm-chain',    group: 'cybersecurity' },

  { isHeader: true,  label: 'NUCLEUS\u1D3F\u1D1B\u1D52\u02E2 SDK',             group: 'cybersecurity' },
  { label: '★ Install Guide & API Keys',     href: '/nucleus-rtos-sdk',                   group: 'cybersecurity' },
  { label: '★ VPS³ Topology',               href: '/nucleus-rtos-sdk#topology',          group: 'cybersecurity' },
  { label: '★ RTOS Native Deploy',           href: '/nucleus-rtos-sdk#rtos',              group: 'cybersecurity' },

  { isHeader: true,  label: 'SDK · Document Pipeline',       group: 'cybersecurity' },
  { label: '★ SDK Interface Contract',       href: '/nucleus-cybersecurity#sdk',          group: 'cybersecurity' },
  { label: '★ 9-Step Document Flow',         href: '/nucleus-cybersecurity#doc-flow',     group: 'cybersecurity' },
  { label: '★ AI Governance Isolation',      href: '/nucleus-cybersecurity#ai-gov',       group: 'cybersecurity' },
  { label: '★ Deployment Procedure',         href: '/nucleus-cybersecurity#deployment',   group: 'cybersecurity' },
  { label: '★ SSO Bridge Spec',              href: '/nucleus-cybersecurity#sso',          group: 'cybersecurity' },

  { isHeader: true,  label: 'GP Cyber Products',              group: 'cybersecurity' },
  { label: '▶ ZeroClaw C2 Cyber',            href: '/zeroclaw',                           group: 'cybersecurity' },
  { label: '▶ OT Managed Compliance',        href: '/ot-managed-compliance',              group: 'cybersecurity' },
  { label: '▶ FIPS 140-3 Readiness',         href: '/fips-readiness',                     group: 'cybersecurity' },
  { label: '▶ SAP Capability Brief',         href: '/sap-capability-brief',               group: 'cybersecurity' },
  { label: '▶ VeriGate Law Enforcement',     href: '/verigate-law-enforcement',           group: 'cybersecurity' },
  { label: '▶ SBIR Capability',              href: '/sbir-capability',                    group: 'cybersecurity' },

  { isHeader: true,  label: 'Nucleus Codec Bridges',          group: 'cybersecurity' },
  { label: '⬡ Nucleus Codec Demo',           href: '/nucleus-codec',                      group: 'cybersecurity' },
  { label: '⬡ OT/ICS AI Gov',               href: '/nucleus-ot-gov',                     group: 'cybersecurity' },
  { label: '⬡ ZeroClaw Gov Bridge',          href: '/nucleus-zeroclaw-gov',               group: 'cybersecurity' },
  { label: '⬡ Config/Incident Gov',          href: '/nucleus-ci-gov',                     group: 'cybersecurity' },
  { label: '⬡ Supply Chain Gov',             href: '/nucleus-supply-chain',               group: 'cybersecurity' },
  { label: '⬡ Post-Quantum Evidence',        href: '/nucleus-pq-evidence',                group: 'cybersecurity' },

  // ── Guardian Posse Nucleus Codec ────────────────────────────────────────
  { isHeader: true,  label: 'Nucleus Codec Platform',    group: 'neurpac' },
  { label: '▶ How Nucleus Works',          href: '/neurpac-how-it-works',       group: 'neurpac' },
  { label: '▶ Nucleus Telemetry',          href: '/neurpac-telemetry',          group: 'neurpac' },

  { isHeader: true,  label: 'PCM Evidence Families',     group: 'neurpac' },
  { label: '▶ Deployment Evidence',        href: '/neurpac-deployment',         group: 'neurpac' },
  { label: '▶ Operational Evidence',       href: '/neurpac-operational',        group: 'neurpac' },

  { isHeader: true,  label: 'Live Demo Tools',            group: 'neurpac' },
  { label: '▶ Nucleus C2 Demo',             href: '/neurpac-c2',                 group: 'neurpac' },
  { label: '▶ PCM Integration Testbed',    href: '/neurpac-testbed',            group: 'neurpac' },

  { isHeader: true,  label: 'Nucleus Pages',               group: 'neurpac' },
  { label: '▶ Maritime',                   href: '/maritime',                   group: 'neurpac' },
  { label: '▶ Drones & UAS',              href: '/drones',                     group: 'neurpac' },
  { label: '▶ PCM Bridge Demo',           href: '/bridge',                     group: 'neurpac' },
  { label: '▶ Patent Portfolio',           href: '/#patents',                   group: 'neurpac' },

  { isHeader: true,  label: 'Platform Overview',          group: 'neurpac' },
  { label: '▶ Technology Overview',        href: '/#how-it-works',              group: 'neurpac' },
];

const CHAINS       = VERIGATE_LINKS.filter(l => l.group === 'chains');
const AI           = VERIGATE_LINKS.filter(l => l.group === 'ai');
const PCMBOT       = VERIGATE_LINKS.filter(l => l.group === 'pcmbot');
const TOOLS        = VERIGATE_LINKS.filter(l => l.group === 'tools');
const NEURPAC      = VERIGATE_LINKS.filter(l => l.group === 'neurpac');
const NUCLEUS      = VERIGATE_LINKS.filter(l => l.group === 'nucleus');
const CYBERSECURITY = VERIGATE_LINKS.filter(l => l.group === 'cybersecurity');
const ROI_CALCS    = VERIGATE_LINKS.filter(l => l.group === 'roi');

type TabGroup = 'chains' | 'ai' | 'pcmbot' | 'tools' | 'neurpac' | 'nucleus' | 'cybersecurity' | 'roi';
type Section  = { header: string; links: { label: string; href: string }[] };

const TABS: { group: TabGroup; label: string; sublabel: string }[] = [
  { group: 'roi',           label: '$ ROI Calculators',                   sublabel: 'Savings by vertical'           },
  { group: 'tools',         label: 'Platform & Tools',                    sublabel: 'Specs & utilities'              },
  { group: 'chains',        label: 'Operational Chains',                  sublabel: 'Sector domain chains'           },
  { group: 'ai',            label: 'AI Governance',                       sublabel: 'Inspector & C2 chains'          },
  { group: 'cybersecurity', label: 'Cybersecurity Hub',                   sublabel: 'VPS\u00B3 · SDK · Platform mesh' },
  { group: 'neurpac',       label: "Guardian Posse Nucleus",               sublabel: 'Nucleus codec innovations'      },
  // pcmbot → PCM^RTOS main nav | nucleus → NUCLEUS^RTOS main nav (removed as duplicates)
];

// ── SPACE^RTOS top-level menu ─────────────────────────────────────────────────
type SPItem =
  | { isHeader?: false; label: string; href: string; col: 1 | 2 | 3 }
  | { isHeader: true;  label: string; href?: never;  col: 1 | 2 | 3 };

const SPACE_LINKS: SPItem[] = [
  // ── Col 1: Launch, Propulsion & Orbital ─────────────────────────────────────
  { isHeader: true, label: 'Launch & Propulsion',                    col: 1 },
  { label: '▶ Raptor Engine Chain',      href: '/raptor-chain',               col: 1 },
  { label: '▶ Starship Loading Chain',   href: '/starship-loading-chain',     col: 1 },
  { label: '▶ PCM\u1D3F\u1D1B\u1D52\u02E2 × Space Robots', href: '/pcm-space-robots', col: 1 },
  { label: '▶ Orbital Reconvergence',    href: '/orbital-reconvergence',      col: 1 },

  { isHeader: true, label: 'Space Comms & ISR',                     col: 1 },
  { label: '★ Satellite Telemetry Chain', href: '/satellite-telemetry',       col: 1 },
  { label: '★ Satellite Dark Receipt',   href: '/satellite-observed-dark',    col: 1 },
  { label: '★ Satellite Relay Node',     href: '/satellite-relay-node',       col: 1 },
  { label: '⬡ ISR Intelligence Gov',     href: '/nucleus-isr-intel-gov',      col: 1 },

  // ── Col 2: Free-Space Optical & Photonics ───────────────────────────────────
  { isHeader: true, label: 'Free-Space Optical · FAM-PH',            col: 2 },
  { label: '⬡ Linac & Optical Lab',      href: '/linac',                      col: 2 },
  { label: '⬡ Image Governance',         href: '/nucleus-image-gov',          col: 2 },
  { label: '⬡ Physics-Informed AI',      href: '/nucleus-physics-ai',         col: 2 },
  { label: '⬡ OT-AI Command Prov',       href: '/nucleus-ot-ai-command',      col: 2 },
  { label: '⬡ Watchdog Gov Oracle',      href: '/nucleus-watchdog-gov',       col: 2 },

  { isHeader: true, label: 'Optical Readiness & Sensor',             col: 2 },
  { label: '⬡ Quantum Readiness',        href: '/quantum-readiness',          col: 2 },
  { label: '⬡ FIPS 140-3 Readiness',     href: '/fips-readiness',             col: 2 },
  { label: '⬡ PQC Migration Evidence',   href: '/pqc-migration-evidence',     col: 2 },

  // ── Col 3: NUCLEUS Governance for Space ─────────────────────────────────────
  { isHeader: true, label: 'NUCLEUS\u1D3F\u1D1B\u1D52\u02E2 · Video Codec', col: 3 },
  { label: '⬡ Video Codec Governance',   href: '/nucleus-video-codec',        col: 3 },
  { label: '⬡ Human Oversight Gov',      href: '/nucleus-human-oversight',    col: 3 },
  { label: '⬡ Embedded AI Gov',          href: '/nucleus-embedded-ai',        col: 3 },

  { isHeader: true, label: 'NUCLEUS\u1D3F\u1D1B\u1D52\u02E2 · Runtime', col: 3 },
  { label: '⬡ Continuous Governance',    href: '/nucleus-continuous-gov',     col: 3 },
  { label: '⬡ Deployment Auth',          href: '/nucleus-deployment-auth',    col: 3 },
  { label: '⬡ Cross-Domain Ops',         href: '/nucleus-cross-domain-ops',   col: 3 },
  { label: '⬡ Post-Quantum Chain',        href: '/nucleus-post-quantum',       col: 3 },
  { label: '⬡ Federated Governance',     href: '/nucleus-federated-gov',      col: 3 },
];

// ── PCM^RTOS top-level menu ───────────────────────────────────────────────────
const PCM_LINKS: SPItem[] = [
  // Col 1 — Platform Tools
  { isHeader: true, label: 'PCM Platform Tools',              col: 1 },
  { label: '▶ PCM^bot Hub',               href: '/pcm-bot',                     col: 1 },
  { label: '▶ PCM Calculators',           href: '/pcm-calculators',             col: 1 },
  { label: '▶ PCM^bot ROI Calculator',    href: '/pcm-bot-roi',                 col: 1 },
  { label: '▶ rtosPCM',                   href: '/rtospcm',                     col: 1 },
  { label: '▶ Live Pipeline',             href: '/pipeline',                    col: 1 },

  { isHeader: true, label: "Guardian Posse Nucleus Codec",    col: 1 },
  { label: '▶ How Nucleus Works',         href: '/neurpac-how-it-works',        col: 1 },
  { label: '▶ Nucleus Telemetry',         href: '/neurpac-telemetry',           col: 1 },
  { label: '▶ Nucleus C2 Demo',            href: '/neurpac-c2',                  col: 1 },
  { label: '▶ PCM Integration Testbed',   href: '/neurpac-testbed',             col: 1 },
  { label: '▶ Nucleus Deployment',        href: '/neurpac-deployment',          col: 1 },
  { label: '▶ Nucleus Operational',       href: '/neurpac-operational',         col: 1 },

  // Col 2 — Evidence Families
  { isHeader: true, label: 'PCM Evidence Families',           col: 2 },
  { label: '▶ Authority Continuity',      href: '/pcm-authority-continuity',    col: 2 },
  { label: '▶ AI Governance Evidence',    href: '/ai-governance-evidence',      col: 2 },
  { label: '▶ Config Management',         href: '/config-mgmt-evidence',        col: 2 },
  { label: '▶ Incident Response',         href: '/incident-response-evidence',  col: 2 },
  { label: '▶ IT/OT Bridge Evidence',     href: '/it-ot-bridge',                col: 2 },
  { label: '▶ Distributed Architecture',  href: '/distributed-arch',            col: 2 },
  { label: '▶ Recovery Verification',     href: '/recovery-verification',       col: 2 },
  { label: '▶ Supply Chain Evidence',     href: '/supply-chain-evidence',       col: 2 },
  { label: '▶ PQC Migration Evidence',    href: '/pqc-migration-evidence',      col: 2 },
  { label: '▶ FIPS 140-3 Readiness',      href: '/fips-readiness',              col: 2 },

  // Col 3 — Compliance & NeurPac Pages
  { isHeader: true, label: 'Compliance & Legal',              col: 3 },
  { label: '★ OT Managed Compliance',     href: '/ot-managed-compliance',       col: 3 },
  { label: '▶ SAP / DoD 5205.07',         href: '/special-access-programs',     col: 3 },
  { label: '★ SBIR Capability',           href: '/sbir-capability',             col: 3 },
  { label: '★ SAP Inspection Brief',      href: '/sap-capability-brief',        col: 3 },
  { label: '★ VeriGate Law Enforcement',  href: '/verigate-law-enforcement',    col: 3 },
  { label: '★ Law & Compliance Bridge',   href: '/law-compliance-bridge',       col: 3 },

  { isHeader: true, label: 'Nucleus Pages',                    col: 3 },
  { label: '▶ Maritime',                  href: '/maritime',                    col: 3 },
  { label: '▶ Drones & UAS',              href: '/drones',                      col: 3 },
  { label: '▶ PCM Bridge Demo',           href: '/bridge',                      col: 3 },
  { label: '▶ Patent Portfolio',          href: '/#patents',                    col: 3 },
  { label: '▶ Technology Overview',       href: '/#how-it-works',               col: 3 },
];

// ── ROBOTICS^RTOS top-level menu ──────────────────────────────────────────────
const ROBOTICS_LINKS: SPItem[] = [
  // Col 1 — Humanoid & Medical
  { isHeader: true, label: 'Humanoid Robots',                 col: 1 },
  { label: '▶ PCM \u00D7 Humanoid Robots',  href: '/pcm-humanoid',              col: 1 },
  { label: '▶ Humanoid Capability',       href: '/pcm-humanoid-bridge',         col: 1 },
  { label: '▶ Humanoid AI Governance',    href: '/pcm-humanoid-governance',     col: 1 },
  { label: '▶ Humanoid RTOS Guide',       href: '/pcm-humanoid-rtos',           col: 1 },
  { label: '▶ Humanoid Live Demo',        href: '/pcm-humanoid-demo',           col: 1 },

  { isHeader: true, label: 'Medical Devices',                 col: 1 },
  { label: '★ Acoustic Ultrasound Chain', href: '/acoustic-ultrasound-chain',   col: 1 },
  { label: '▶ Medical Device Chain',      href: '/medical-device-chain',        col: 1 },
  { label: '▶ PCM \u00D7 Prosthetics',    href: '/pcm-prosthetics',             col: 1 },
  { label: '▶ PCM \u00D7 Surgical Robots',href: '/pcm-surgical',                col: 1 },

  // Col 2 — Autonomous & Unmanned
  { isHeader: true, label: 'Autonomous Vehicles',             col: 2 },
  { label: '▶ AV Sensor Chain',           href: '/av-chain',                    col: 2 },
  { label: '▶ Railroad Track Chain',      href: '/railroad-chain',              col: 2 },

  { isHeader: true, label: 'Drones & Unmanned',               col: 2 },
  { label: '▶ Drone Swarm Chain',         href: '/drone-swarm',                 col: 2 },
  { label: '▶ Drone BVLOS Chain',         href: '/bvlos-chain',                 col: 2 },
  { label: '▶ Air-Sea Evidence Fusion',   href: '/air-sea-evidence-fusion',     col: 2 },
  { label: '▶ Vessel-Launched Drone Auth',href: '/vessel-launched-drone-auth',  col: 2 },
  { label: '▶ Maritime Exclusion Zone',   href: '/maritime-exclusion-zone-drone', col: 2 },

  { isHeader: true, label: 'Space & Underwater',              col: 2 },
  { label: '▶ PCM \u00D7 Space Robots',   href: '/pcm-space-robots',            col: 2 },
  { label: '▶ PCM \u00D7 Underwater ROVs',href: '/pcm-underwater-rov',          col: 2 },

  // Col 3 — AI Governance
  { isHeader: true, label: 'Robotics AI Governance',          col: 3 },
  { label: '★ Drone Swarm AI Gov',        href: '/drone-swarm-ai-governance',   col: 3 },
  { label: '★ Infrastructure AI Gov',     href: '/infrastructure-ai-governance',col: 3 },
  { label: '★ Legal AI Governance',       href: '/legal-ai-governance',         col: 3 },
  { label: '★ Nuclear AI Governance',     href: '/nuclear-ai-governance',       col: 3 },
  { label: '★ VR AI Accountability',      href: '/vr-ai-accountability',        col: 3 },
  { label: '★ AI Mission Authorization',  href: '/ai-mission-auth',             col: 3 },
  { label: '★ AI Governance Roadmap',     href: '/ai-governance-roadmap',       col: 3 },

  { isHeader: true, label: 'OT Compliance Bridge',            col: 3 },
  { label: '★ OT/IT Gap Bridge',          href: '/ot-gap-bridge',               col: 3 },
  { label: '▶ OT Compliance L2',          href: '/ot-compliance-l2',            col: 3 },
  { label: '▶ OT Network Defense',        href: '/ot-network-defense',          col: 3 },
  { label: '★ ISA-62443 Loop Chain',      href: '/isa-62443-loop-chain',        col: 3 },
];

function getSections(items: { isHeader?: boolean; label: string; href?: string }[]): Section[] {
  const out: Section[] = [];
  let cur: Section | null = null;
  for (const item of items) {
    if (item.isHeader) {
      if (cur) out.push(cur);
      cur = { header: item.label, links: [] };
    } else {
      if (!cur) cur = { header: '', links: [] };
      cur.links.push({ label: item.label, href: item.href! });
    }
  }
  if (cur) out.push(cur);
  return out;
}

export function Header() {
  const { scrollY } = useScroll();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [verigateOpen, setVerigateOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<TabGroup>('roi');
  const [spaceOpen,       setSpaceOpen]       = useState(false);
  const [pcmOpen,         setPcmOpen]         = useState(false);
  const [roboticsOpen,    setRoboticsOpen]    = useState(false);
  const [nucleusRtosOpen, setNucleusRtosOpen] = useState(false);
  const [location] = useLocation();
  const onHome = location === '/';

  const sectionHref = (id: string) =>
    onHome ? `#${id}` : `${import.meta.env.BASE_URL}#${id}`;

  const backgroundColor = useTransform(scrollY, [0, 100], ['rgba(10,10,10,0)', 'rgba(10,10,10,1)']);
  const borderBottom    = useTransform(scrollY, [0, 100], ['1px solid rgba(255,255,255,0)', '1px solid rgba(255,255,255,0.1)']);
  const backdropFilter  = useTransform(scrollY, [0, 100], ['blur(0px)', 'blur(12px)']);

  const closeDropdown        = () => setVerigateOpen(false);
  const closeSpaceMenu       = () => setSpaceOpen(false);
  const closePcmMenu         = () => setPcmOpen(false);
  const closeRoboticsMenu    = () => setRoboticsOpen(false);
  const closeNucleusRtosMenu = () => setNucleusRtosOpen(false);

  return (
    <>
      <motion.header
        className="fixed top-0 left-0 right-0 z-50 transition-all duration-300"
        style={{ backgroundColor, borderBottom, backdropFilter }}
      >
        <div className="container mx-auto px-6 flex flex-col">
          {/* Utility bar — sibling platform links (kojie.works hub pattern) */}
          <div className="hidden md:flex items-center justify-between py-1 border-b border-border/20">
            <div className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground/50 uppercase tracking-widest">
              <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse shrink-0" />
              VeriGate — Critical Infrastructure AI Governance
            </div>
            <div className="flex items-center gap-1.5">
              <a href="/guardian-qs/" className="px-2.5 py-0.5 rounded border border-primary/30 text-[10px] font-mono font-bold text-primary hover:bg-primary/10 transition-all whitespace-nowrap">GUARDIAN QS ↗</a>
              <a href="/autospec/" className="px-2.5 py-0.5 rounded border border-sky-400/30 text-[10px] font-mono font-bold text-sky-400 hover:bg-sky-400/10 transition-all whitespace-nowrap">AUTOSPEC ↗</a>
              <a href="/talent-scout/" className="px-2.5 py-0.5 rounded border border-amber-400/30 text-[10px] font-mono font-bold text-amber-400 hover:bg-amber-400/10 transition-all whitespace-nowrap">TALENT SCOUT ↗</a>
              <a href="/kojie-tools/" className="ml-1 px-3 py-0.5 rounded bg-primary text-[10px] font-mono font-bold text-primary-foreground hover:bg-primary/90 transition-all whitespace-nowrap">Try It →</a>
            </div>
          </div>
          {/* Main nav row */}
          <div className="h-16 flex items-center justify-between">
          {/* Logo lockup — shield icon + Guardian Posse™ + tagline (kojie.works style) */}
          <div className="flex items-center gap-5">
            <a href="https://guardianposse.com" className="flex items-center gap-2.5 hover:opacity-80 transition-opacity" title="Guardian Posse Hub">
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
          </div>

          {/* Desktop nav */}
          <nav className="hidden md:flex items-center gap-8 text-sm font-mono uppercase tracking-wider text-muted-foreground">
            {/* VeriGate 4-column dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setVerigateOpen(true)}
              onMouseLeave={() => setVerigateOpen(false)}
            >
              <button
                type="button"
                onClick={() => setVerigateOpen(v => !v)}
                aria-expanded={verigateOpen}
                className="flex items-center gap-1 hover:text-primary transition-colors whitespace-nowrap focus:outline-none"
              >
                VeriGate
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${verigateOpen ? 'rotate-180' : ''}`}/>
              </button>

              <AnimatePresence>
                {verigateOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.15 }}
                    className="absolute top-full mt-3 border border-border bg-background/97 backdrop-blur-sm rounded shadow-[0_8px_32px_-8px_rgba(0,0,0,0.85)] z-50 flex flex-col overflow-hidden"
                    style={{ width: '860px', left: 0, maxHeight: 'min(76vh, calc(100vh - 6rem))' }}
                  >
                    {/* ── Sticky top bar ── */}
                    <div className="px-4 pt-2.5 pb-1.5 text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground/70 border-b border-border/60 shrink-0 flex items-center justify-between bg-background/97">
                      <span>VeriGate — edge gate chains &amp; tools</span>
                      <Link href="/verigate" onClick={closeDropdown} className="text-[9px] font-mono text-primary hover:text-primary/70 uppercase tracking-widest">View All →</Link>
                    </div>

                    {/* ── Body: sidebar + scrollable content ── */}
                    <div className="flex flex-1 min-h-0">

                      {/* Left: category tabs */}
                      <aside className="w-48 border-r border-border/40 shrink-0 py-1">
                        {TABS.map(tab => {
                          const active = activeTab === tab.group;
                          const count  = VERIGATE_LINKS.filter(l => l.group === tab.group && !l.isHeader).length;
                          return (
                            <button
                              key={tab.group}
                              onClick={() => setActiveTab(tab.group)}
                              className={`w-full text-left px-4 py-3.5 border-l-2 transition-colors ${
                                active
                                  ? 'border-primary bg-primary/8 text-primary'
                                  : 'border-transparent text-slate-300 hover:text-white hover:bg-white/5'
                              }`}
                            >
                              <div className={`text-[10px] font-mono font-bold uppercase tracking-[0.12em] leading-snug ${active ? 'text-primary' : ''}`}>
                                {tab.label}
                              </div>
                              <div className={`text-[7px] font-mono mt-0.5 ${active ? 'text-primary/50' : 'text-slate-400/70'}`}>
                                {tab.sublabel} · {count}
                              </div>
                            </button>
                          );
                        })}
                      </aside>

                      {/* Right: scrollable content for selected tab */}
                      <div className="flex-1 overflow-y-auto min-h-0 p-4">
                        <AnimatePresence mode="wait">
                          <motion.div
                            key={activeTab}
                            initial={{ opacity: 0, x: 6 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -6 }}
                            transition={{ duration: 0.1 }}
                          >
                            {activeTab === 'roi' ? (
                              /* ROI Calculators — 2-column section grid */
                              <div className="space-y-1">
                                <div className="rounded border border-primary/20 bg-primary/5 px-4 py-2 text-[9px] font-mono text-primary/70 leading-relaxed mb-3">
                                  PCM compression ROI · per-vertical savings models · directional estimates — consult AtomBeam for site-specific analysis
                                </div>
                                <div className="grid grid-cols-2 gap-x-8 gap-y-4">
                                  {getSections(ROI_CALCS).map(section => (
                                    <div key={section.header} className="min-w-0">
                                      {section.header && (
                                        <div className="text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-foreground border-b border-border/50 pb-1 mb-2">
                                          {section.header}
                                        </div>
                                      )}
                                      <div className="space-y-0.5">
                                        {section.links.map(link => (
                                          <Link key={link.label} href={link.href} onClick={closeDropdown}
                                            className="flex items-center px-1.5 py-[3px] text-[9px] font-mono uppercase tracking-widest transition-colors hover:bg-primary/10 text-primary hover:text-white rounded whitespace-nowrap"
                                          >
                                            {link.label}
                                          </Link>
                                        ))}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : activeTab === 'tools' ? (
                              /* Platform & Tools — sectioned 3-column grid */
                              <div className="space-y-1">
                                <div className="rounded border border-primary/20 bg-primary/5 px-4 py-2 text-[9px] font-mono text-primary/70 leading-relaxed mb-3">
                                  PCM^RTOS · Video Telemetry at RTOS Speeds · 110 formal-property proofs · Guardian Posse™
                                </div>
                                <div className="grid grid-cols-3 gap-x-8 gap-y-4">
                                  {getSections(TOOLS).map(section => (
                                    <div key={section.header} className="min-w-0">
                                      {section.header && (
                                        <div className="text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-foreground border-b border-border/50 pb-1 mb-2">
                                          {section.header}
                                        </div>
                                      )}
                                      <div className="space-y-0.5">
                                        {section.links.map(link => (
                                          <Link key={link.href} href={link.href} onClick={closeDropdown}
                                            className="flex items-center px-1.5 py-[3px] text-[9px] font-mono uppercase tracking-widest transition-colors hover:bg-primary/10 text-primary hover:text-white rounded whitespace-nowrap"
                                          >
                                            {link.label}
                                          </Link>
                                        ))}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : activeTab === 'cybersecurity' ? (
                              /* Cybersecurity Hub — VPS³ + SDK + GP cyber products */
                              <div className="space-y-6">
                                <div className="rounded border border-red-500/20 bg-red-500/5 px-4 py-3 text-[9px] font-mono text-red-300/70 leading-relaxed">
                                  VPS³ architecture — VPS(IN) kojie.works engine · VPS(PT) otcomply.com fuel · VPS(CO) gpcybersecurity.com speedometer · PCM^rtos seals documents across all three platforms
                                </div>
                                <div className="grid grid-cols-2 gap-x-8 gap-y-5">
                                  {getSections(CYBERSECURITY).map(section => (
                                    <div key={section.header} className="min-w-0">
                                      {section.header && (
                                        <div className="text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-foreground border-b border-border/50 pb-1 mb-2">
                                          {section.header}
                                        </div>
                                      )}
                                      <div className="space-y-0.5">
                                        {section.links.map(link => (
                                          <Link key={link.href} href={link.href} onClick={closeDropdown}
                                            className="flex items-center px-1.5 py-[3px] text-[9px] font-mono uppercase tracking-widest transition-colors hover:bg-primary/10 text-primary hover:text-white rounded whitespace-nowrap"
                                          >
                                            {link.label}
                                          </Link>
                                        ))}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : (
                              /* Chains / AI / NeurPac — 2-column section grid */
                              <div className="grid grid-cols-2 gap-x-8 gap-y-5">
                                {getSections(VERIGATE_LINKS.filter(l => l.group === activeTab)).map(section => (
                                  <div key={section.header} className="min-w-0">
                                    {section.header && (
                                      <div className="text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-foreground border-b border-border/50 pb-1 mb-2">
                                        {section.header}
                                      </div>
                                    )}
                                    <div className="space-y-0.5">
                                      {section.links.map(link => (
                                        <Link key={link.href} href={link.href} onClick={closeDropdown}
                                          className="flex items-center px-1.5 py-[3px] text-[9px] font-mono uppercase tracking-widest transition-colors hover:bg-primary/10 text-primary hover:text-white rounded whitespace-nowrap"
                                        >
                                          {link.label}
                                        </Link>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </motion.div>
                        </AnimatePresence>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* SPACE^RTOS top-level dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setSpaceOpen(true)}
              onMouseLeave={() => setSpaceOpen(false)}
            >
              <button
                type="button"
                onClick={() => setSpaceOpen(v => !v)}
                aria-expanded={spaceOpen}
                className="flex items-center gap-1 hover:text-primary transition-colors whitespace-nowrap focus:outline-none"
              >
                SPACE<sup className="text-[7px] relative -top-1.5 tracking-widest font-bold text-primary">RTOS</sup>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${spaceOpen ? 'rotate-180' : ''}`}/>
              </button>

              <AnimatePresence>
                {spaceOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.15 }}
                    className="absolute top-full mt-3 border border-border bg-background/97 backdrop-blur-sm rounded shadow-[0_8px_32px_-8px_rgba(0,0,0,0.85)] z-50 overflow-hidden"
                    style={{ width: '760px', left: '-100px', maxHeight: 'min(76vh, calc(100vh - 6rem))' }}
                  >
                    {/* Sticky top bar */}
                    <div className="px-4 pt-2.5 pb-1.5 text-[9px] font-mono uppercase tracking-[0.25em] text-slate-300/80 border-b border-border/60 shrink-0 flex items-center justify-between bg-background/97">
                      <span>
                        SPACE<sup className="text-[6px] relative -top-1 text-primary">RTOS</sup>
                        &nbsp;— Guardian Posse NUCLEUS<sup className="text-[6px] relative -top-1 text-primary">RTOS</sup> driven compliance for space
                      </span>
                    </div>

                    {/* 3-column grid */}
                    <div className="grid grid-cols-3 gap-x-0 overflow-y-auto" style={{ maxHeight: 'calc(76vh - 3rem)' }}>
                      {([1, 2, 3] as const).map(col => (
                        <div key={col} className={`p-4 space-y-4 ${col < 3 ? 'border-r border-border/30' : ''}`}>
                          {getSections(SPACE_LINKS.filter(l => l.col === col)).map(section => (
                            <div key={section.header} className="min-w-0">
                              {section.header && (
                                <div className="text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-white border-b border-border/50 pb-1 mb-2">
                                  {section.header}
                                </div>
                              )}
                              <div className="space-y-0.5">
                                {section.links.map(link => (
                                  <Link key={link.href} href={link.href} onClick={closeSpaceMenu}
                                    className="flex items-center px-1.5 py-[3px] text-[9px] font-mono uppercase tracking-widest transition-colors hover:bg-primary/10 text-primary hover:text-white rounded whitespace-nowrap"
                                  >
                                    {link.label}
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

            {/* PCM^RTOS top-level dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setPcmOpen(true)}
              onMouseLeave={() => setPcmOpen(false)}
            >
              <button type="button" onClick={() => setPcmOpen(v => !v)} aria-expanded={pcmOpen}
                className="flex items-center gap-1 hover:text-primary transition-colors whitespace-nowrap focus:outline-none">
                PCM<sup className="text-[7px] relative -top-1.5 tracking-widest font-bold text-primary">RTOS</sup>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${pcmOpen ? 'rotate-180' : ''}`}/>
              </button>
              <AnimatePresence>
                {pcmOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}
                    className="absolute top-full mt-3 border border-border bg-background/97 backdrop-blur-sm rounded shadow-[0_8px_32px_-8px_rgba(0,0,0,0.85)] z-50 overflow-hidden"
                    style={{ width: '720px', left: '-80px', maxHeight: 'min(76vh, calc(100vh - 6rem))' }}
                  >
                    <div className="px-4 pt-2.5 pb-1.5 text-[9px] font-mono uppercase tracking-[0.25em] text-slate-300/80 border-b border-border/60 bg-background/97">
                      PCM<sup className="text-[6px] relative -top-1 text-primary">RTOS</sup> — codec platform · evidence families · compliance
                    </div>
                    <div className="grid grid-cols-3 gap-x-0 overflow-y-auto" style={{ maxHeight: 'calc(76vh - 3rem)' }}>
                      {([1, 2, 3] as const).map(col => (
                        <div key={col} className={`p-4 space-y-4 ${col < 3 ? 'border-r border-border/30' : ''}`}>
                          {getSections(PCM_LINKS.filter(l => l.col === col)).map(section => (
                            <div key={section.header} className="min-w-0">
                              {section.header && (
                                <div className="text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-white border-b border-border/50 pb-1 mb-2">{section.header}</div>
                              )}
                              <div className="space-y-0.5">
                                {section.links.map(link => (
                                  <Link key={link.href} href={link.href} onClick={closePcmMenu}
                                    className="flex items-center px-1.5 py-[3px] text-[9px] font-mono uppercase tracking-widest transition-colors hover:bg-primary/10 text-primary hover:text-white rounded whitespace-nowrap">
                                    {link.label}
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

            {/* ROBOTICS^RTOS top-level dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setRoboticsOpen(true)}
              onMouseLeave={() => setRoboticsOpen(false)}
            >
              <button type="button" onClick={() => setRoboticsOpen(v => !v)} aria-expanded={roboticsOpen}
                className="flex items-center gap-1 hover:text-primary transition-colors whitespace-nowrap focus:outline-none">
                ROBOTICS<sup className="text-[7px] relative -top-1.5 tracking-widest font-bold text-primary">RTOS</sup>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${roboticsOpen ? 'rotate-180' : ''}`}/>
              </button>
              <AnimatePresence>
                {roboticsOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}
                    className="absolute top-full mt-3 border border-border bg-background/97 backdrop-blur-sm rounded shadow-[0_8px_32px_-8px_rgba(0,0,0,0.85)] z-50 overflow-hidden"
                    style={{ width: '720px', left: '-200px', maxHeight: 'min(76vh, calc(100vh - 6rem))' }}
                  >
                    <div className="px-4 pt-2.5 pb-1.5 text-[9px] font-mono uppercase tracking-[0.25em] text-slate-300/80 border-b border-border/60 bg-background/97">
                      ROBOTICS<sup className="text-[6px] relative -top-1 text-primary">RTOS</sup> — humanoid · autonomous · drones · medical · governance
                    </div>
                    <div className="grid grid-cols-3 gap-x-0 overflow-y-auto" style={{ maxHeight: 'calc(76vh - 3rem)' }}>
                      {([1, 2, 3] as const).map(col => (
                        <div key={col} className={`p-4 space-y-4 ${col < 3 ? 'border-r border-border/30' : ''}`}>
                          {getSections(ROBOTICS_LINKS.filter(l => l.col === col)).map(section => (
                            <div key={section.header} className="min-w-0">
                              {section.header && (
                                <div className="text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-white border-b border-border/50 pb-1 mb-2">{section.header}</div>
                              )}
                              <div className="space-y-0.5">
                                {section.links.map(link => (
                                  <Link key={link.href} href={link.href} onClick={closeRoboticsMenu}
                                    className="flex items-center px-1.5 py-[3px] text-[9px] font-mono uppercase tracking-widest transition-colors hover:bg-primary/10 text-primary hover:text-white rounded whitespace-nowrap">
                                    {link.label}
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

            {/* NUCLEUS^RTOS top-level dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setNucleusRtosOpen(true)}
              onMouseLeave={() => setNucleusRtosOpen(false)}
            >
              <button type="button" onClick={() => setNucleusRtosOpen(v => !v)} aria-expanded={nucleusRtosOpen}
                className="flex items-center gap-1 hover:text-primary transition-colors whitespace-nowrap focus:outline-none">
                NUCLEUS<sup className="text-[7px] relative -top-1.5 tracking-widest font-bold text-primary">RTOS</sup>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${nucleusRtosOpen ? 'rotate-180' : ''}`}/>
              </button>
              <AnimatePresence>
                {nucleusRtosOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}
                    className="absolute top-full mt-3 border border-border bg-background/97 backdrop-blur-sm rounded shadow-[0_8px_32px_-8px_rgba(0,0,0,0.85)] z-50 overflow-hidden"
                    style={{ width: '860px', right: '0', left: 'auto', maxHeight: 'min(76vh, calc(100vh - 6rem))' }}
                  >
                    <div className="px-4 pt-2.5 pb-1.5 text-[9px] font-mono uppercase tracking-[0.25em] text-cyan-300/80 border-b border-border/60 bg-background/97">
                      NUCLEUS<sup className="text-[6px] relative -top-1 text-primary">RTOS</sup> — Guardian Posse codec · GCQ · CRTA · 163+ governance chains
                    </div>
                    <div className="px-4 py-2 overflow-y-auto" style={{ maxHeight: 'calc(76vh - 3rem)' }}>
                      <div className="rounded border border-cyan-500/20 bg-cyan-500/5 px-3 py-2 text-[9px] font-mono text-cyan-300/70 leading-relaxed mb-3">
                        Guardian Posse's own codec (GCQ GP-#34, APWR GP-#36, CRTA GP-#01) — independent of NeurPac · VeriGate governance works over any codec
                      </div>
                      <div className="grid grid-cols-2 gap-x-8 gap-y-5">
                        {getSections(NUCLEUS).map(section => (
                          <div key={section.header} className="min-w-0">
                            {section.header && (
                              <div className="text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-foreground border-b border-border/50 pb-1 mb-2">{section.header}</div>
                            )}
                            <div className="space-y-0.5">
                              {section.links.map(link => (
                                <Link key={link.href} href={link.href} onClick={closeNucleusRtosMenu}
                                  className="flex items-center px-1.5 py-[3px] text-[9px] font-mono uppercase tracking-widest transition-colors hover:bg-primary/10 text-primary hover:text-white rounded whitespace-nowrap">
                                  {link.label}
                                </Link>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <Link href="/visualizer" className="hover:text-primary transition-colors whitespace-nowrap">Visualizer</Link>
            <Link href="/team" className="hover:text-primary transition-colors whitespace-nowrap">Team</Link>
            <Link href="/contact"
              className="text-foreground hover:text-primary transition-colors border border-border px-4 py-2 rounded whitespace-nowrap">
              Contact
            </Link>
          </nav>

          <button className="md:hidden text-foreground hover:text-primary transition-colors p-2" onClick={() => setMobileMenuOpen(true)}>
            <Menu className="w-6 h-6"/>
          </button>
          </div>{/* /main nav row */}
        </div>
      </motion.header>

      {/* Mobile full-screen menu */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed inset-0 z-[100] bg-background backdrop-blur-xl border-b border-border flex flex-col overflow-y-auto"
          >
            <div className="container mx-auto px-6 h-20 flex items-center justify-between border-b border-border/50 shrink-0">
              <div className="flex flex-col">
                <span className="font-bold text-lg leading-none tracking-tight">
                  Guardian Posse<span className="text-primary">™</span>
                </span>
                <span className="text-xs text-primary uppercase tracking-widest font-mono">VeriGate</span>
              </div>
              <button className="text-foreground hover:text-primary transition-colors p-2" onClick={() => setMobileMenuOpen(false)}>
                <X className="w-6 h-6"/>
              </button>
            </div>

            <nav className="flex flex-col items-center justify-center flex-1 gap-6 text-xl font-mono uppercase tracking-wider text-foreground py-10">
              <Link href="/visualizer" onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">Visualizer</Link>

              <div className="flex flex-col items-center gap-2 border-t border-b border-border/40 py-4 w-full text-center">
                <Link href="/verigate" onClick={() => setMobileMenuOpen(false)} className="text-primary font-bold hover:text-primary/80 transition-colors">
                  VeriGate ↗
                </Link>
                <p className="text-[9px] font-mono uppercase tracking-[0.2em] text-muted-foreground/40 mt-2">Operational Chains</p>
                <div className="flex flex-wrap justify-center gap-3 mt-1">
                  {CHAINS.filter(i => !i.isHeader).map(item => (
                    <Link key={item.href} href={item.href!} onClick={() => setMobileMenuOpen(false)}
                      className="text-sm text-primary font-bold tracking-widest transition-colors">
                      {item.label}
                    </Link>
                  ))}
                </div>
                <p className="text-[9px] font-mono uppercase tracking-[0.2em] text-muted-foreground/40 mt-3">AI Governance &amp; Tools</p>
                <div className="flex flex-wrap justify-center gap-3 mt-1">
                  {AI.filter(i => !i.isHeader).map(item => (
                    <Link key={item.href} href={item.href!} onClick={() => setMobileMenuOpen(false)}
                      className="text-sm text-primary font-bold tracking-widest transition-colors">
                      {item.label}
                    </Link>
                  ))}
                </div>
                <p className="text-[9px] font-mono uppercase tracking-[0.2em] text-muted-foreground/40 mt-3">Platform &amp; Tools</p>
                <div className="flex flex-wrap justify-center gap-4 mt-1">
                  {TOOLS.filter(i => !i.isHeader).map(item => (
                    <Link key={item.href} href={item.href!} onClick={() => setMobileMenuOpen(false)}
                      className="text-sm text-muted-foreground hover:text-foreground tracking-widest transition-colors">
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>

              <div className="flex flex-col items-center gap-2 border-t border-b border-border/40 py-4 w-full text-center">
                <span className="text-primary font-bold tracking-widest">
                  SPACE<sup className="text-[10px] relative -top-1.5 text-primary/80">RTOS</sup> ↗
                </span>
                <p className="text-[9px] font-mono uppercase tracking-[0.2em] text-muted-foreground/40 mt-2">Launch · Optical · NUCLEUS Governance</p>
                <div className="flex flex-wrap justify-center gap-3 mt-1">
                  {SPACE_LINKS.filter(i => !i.isHeader).map(item => (
                    <Link key={item.href} href={item.href!} onClick={() => setMobileMenuOpen(false)}
                      className="text-sm text-primary font-bold tracking-widest transition-colors">
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>

              <div className="flex flex-col items-center gap-2 border-t border-b border-border/40 py-4 w-full text-center">
                <div className="flex flex-wrap justify-center gap-4">
                  <span className="text-primary font-bold tracking-widest">PCM<sup className="text-[10px] relative -top-1.5 text-primary/80">RTOS</sup></span>
                  <span className="text-primary font-bold tracking-widest">ROBOTICS<sup className="text-[10px] relative -top-1.5 text-primary/80">RTOS</sup></span>
                  <span className="text-primary font-bold tracking-widest">NUCLEUS<sup className="text-[10px] relative -top-1.5 text-primary/80">RTOS</sup></span>
                </div>
                <div className="flex flex-wrap justify-center gap-3 mt-2">
                  {[...PCM_LINKS, ...ROBOTICS_LINKS].filter(i => !i.isHeader).map(item => (
                    <Link key={item.href} href={item.href!} onClick={() => setMobileMenuOpen(false)}
                      className="text-sm text-primary font-bold tracking-widest transition-colors">
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>
              <Link href="/accreditation" onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">Accreditation</Link>
              <Link href="/team" onClick={() => setMobileMenuOpen(false)} className="hover:text-primary transition-colors">Team</Link>
              <Link href="/contact" onClick={() => setMobileMenuOpen(false)}
                className="text-foreground hover:text-primary border border-border px-6 py-3 rounded transition-colors">
                Contact
              </Link>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
