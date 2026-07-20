import { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'wouter';
import { motion, useScroll, useTransform, AnimatePresence } from 'framer-motion';
import BreadcrumbBar from '@/components/BreadcrumbBar';
import { Menu, X, ChevronDown, ExternalLink } from 'lucide-react';

// ─── Data types ───────────────────────────────────────────────────────────────
type NavItem    = { label: string; href: string; desc: string };
type NavSection = { heading: string; items: NavItem[] };
type NavMenu = {
  id: string;
  label: string;
  labelHref?: string;
  sup?: string;
  hint: string;
  featured?: { label: string; sub: string; href: string; external?: boolean; color: string };
  width: number;
  align: 'left' | 'right';
  columns: NavSection[][];
};

// ─── Menu data — each link appears exactly once ───────────────────────────────
const NAV_MENUS: NavMenu[] = [
  // ── 1. CHAINS ────────────────────────────────────────────────────────────────
  {
    id: 'chains',
    label: 'Chains',
    hint: 'Operational domain evidence chains — physical infrastructure, defense & life sciences',
    width: 860,
    align: 'left',
    columns: [
      // Column 1
      [
        {
          heading: 'Water & Environment',
          items: [
            { label: 'Water Conservation',    href: '/water-conservation',    desc: 'Seals irrigation sensor readings from field to billing — any manipulation is detectable and provable' },
            { label: 'Nuclear Water & Wells', href: '/nuclear-water-wells',   desc: 'Chains groundwater sample custody and radiological readings to every field tech who touched them' },
            { label: 'Water Treatment',       href: '/water-treatment-chain', desc: 'Governs treatment chemical dosing and sensor integrity from intake to discharge' },
            { label: 'Colorado River',        href: '/colorado-river-chain',  desc: 'Basin-wide water allocation evidence — compact-compliance sealed at the point of measurement' },
            { label: 'Water Deluge',          href: '/water-deluge-chain',    desc: 'Emergency deluge system activation and discharge receipts — time-stamped and tamper-evident' },
          ],
        },
        {
          heading: 'OT / Industrial Control',
          items: [
            { label: 'SCADA Sensor Chain',  href: '/scada-chain',      desc: 'Seals every SCADA reading so you can prove the sensor was not tampered with during an incident' },
            { label: 'OT/IT Gap Bridge',    href: '/ot-gap-bridge',    desc: 'Bridges air-gapped OT evidence into IT audit systems without opening the OT network' },
            { label: 'OT Compliance L2',    href: '/ot-compliance-l2', desc: 'Purdue Level 2 compliance evidence — zone isolation and segmentation receipts per IEC 62443' },
            { label: 'OT Network Defense',  href: '/ot-network-defense', desc: 'Network defense receipts for OT — every firewall rule change is sealed and chained at the moment it happens' },
          ],
        },
        {
          heading: 'Critical Infrastructure',
          items: [
            { label: 'Power Grid Chain',          href: '/power-grid-chain',        desc: 'Seals grid telemetry from substation to control room — every relay event and every timestamp' },
            { label: 'Electrical Grid Telemetry', href: '/electrical-grid-chain',   desc: 'Live telemetry integrity across transmission and distribution — meter reading receipts' },
            { label: 'Data Center Chain',         href: '/data-center-chain',       desc: 'Governs cooling, power draw, and asset changes — sealed ops evidence for audits and incident response' },
            { label: 'Change Control & Permits',  href: '/change-control-chain',    desc: 'Every configuration change in critical infrastructure gets a signed, chained receipt before execution' },
            { label: 'Full Chain Audit',          href: '/full-chain-audit',        desc: 'End-to-end evidence audit across all chains — the governance root that ties everything together' },
            { label: 'Pipeline Leak Detection',   href: '/pipeline-leak-chain',     desc: 'Seals leak detection sensor readings from pipeline to control room — incident-ready evidence' },
            { label: 'Bridge Health',             href: '/bridge-chain',            desc: 'Structural sensor data chained to inspection records — no silent data substitution between field and report' },
            { label: 'Earthquake Early Warning',  href: '/seismic-chain',           desc: 'Seals seismic sensor arrays so EEW alerts cannot be injected, suppressed, or backdated' },
          ],
        },
        {
          heading: 'Drone & UAS',
          items: [
            { label: 'Drone Swarm Chain',          href: '/drone-swarm',                    desc: 'Proves where every drone in the swarm was and what it sensed — chain of custody for every UAS action' },
            { label: 'Drone BVLOS Chain',          href: '/bvlos-chain',                    desc: 'Beyond-visual-line-of-sight receipts — every handoff, every waypoint, every sensor event' },
            { label: 'Air-Sea Evidence Fusion',    href: '/air-sea-evidence-fusion',        desc: 'Merges air and sea domain evidence into a single sealed chain of custody for cross-domain ops' },
            { label: 'Vessel-Launched Drone Auth', href: '/vessel-launched-drone-auth',     desc: 'Authorizes and receipts vessel-launched drone operations from launch through recovery' },
            { label: 'Maritime Exclusion Zone',    href: '/maritime-exclusion-zone-drone',  desc: 'Seals exclusion zone boundary events — any unauthorized entry is permanently recorded and provable' },
          ],
        },
      ],
      // Column 2
      [
        {
          heading: 'Maritime & Aerospace',
          items: [
            { label: 'Maritime MARPOL Chain',  href: '/maritime-chain',          desc: 'MARPOL oil discharge governance — every overboard event sealed and fully trackable after the fact' },
            { label: 'AIS Track Integrity',    href: '/ais-track-integrity',     desc: 'Seals AIS vessel position broadcasts so track manipulation is detectable and legally provable' },
            { label: 'Satellite Dark Receipt', href: '/satellite-observed-dark', desc: 'Receipts the moment a vessel goes dark on AIS — correlates sensor evidence for investigation' },
            { label: 'Satellite Telemetry',    href: '/satellite-telemetry',     desc: 'Governs satellite downlink telemetry integrity from antenna to analyst — no silent data gaps' },
            { label: 'Raptor Engine Chain',    href: '/raptor-chain',            desc: 'Seals engine test telemetry from sensor to flight readiness certification — no data gaps allowed' },
            { label: 'Starship Loading Chain', href: '/starship-loading-chain',  desc: 'Governs propellant loading procedures — each step receipted and chained before ignition' },
          ],
        },
        {
          heading: 'Nuclear D&D Compliance',
          items: [
            { label: 'Corrective Action (CAP)',   href: '/nuclear-cap',                 desc: 'Seals corrective action program entries from discovery to closeout — NRC-ready evidence at every step' },
            { label: 'RadCon Field Receipts',     href: '/radcon-field-receipts',       desc: 'Chains radiation tech field survey data from instrument to dose record — no transcription errors' },
            { label: 'Lifecycle Evidence Spine',  href: '/lifecycle-evidence-spine',    desc: 'The evidentiary backbone for an entire decommissioning project — every phase chained and auditable' },
            { label: 'ALARA Dose Chain',          href: '/alara-dose-chain',            desc: 'Proves every dose decision followed ALARA — chained from job plan to actual exposure record' },
            { label: '10 CFR 50.59 Screen',       href: '/cfr-50-59-screen',            desc: 'Governance chain for unreviewed safety question screenings — seals the evaluation at the time of review' },
            { label: 'License Termination Chain', href: '/license-termination-chain',   desc: 'End-to-end final status survey governance from field sampling all the way to NRC submission' },
            { label: 'Decom Cost Assurance',      href: '/decom-cost-assurance',        desc: 'Seals cost estimate revisions and spend-to-date against license termination financial commitments' },
            { label: 'Work Permit Receipt',       href: '/work-permit-receipt-chain',   desc: 'Every radiation work permit is sealed and chained to the dose record it authorized' },
          ],
        },
        {
          heading: 'Process Safety',
          items: [
            { label: 'SIL Functional Safety', href: '/sil-functional-safety',  desc: 'Seals Safety Instrumented System proof tests so SIL claims are backed by signed, chained evidence' },
            { label: 'LOPA Process Safety',   href: '/lopa-process-safety',    desc: 'Governs layers-of-protection analysis results — IPL independence sealed and continuously auditable' },
            { label: 'Alarm Management',      href: '/alarm-management-chain', desc: 'Chains alarm rationalization decisions to setpoint changes and operator responses in real time' },
            { label: 'ISA-62443 Loop Chain',  href: '/isa-62443-loop-chain',   desc: 'OT security governance mapped to ISA-62443 zones — every access and change event sealed' },
          ],
        },
        {
          heading: 'Transport & Life Sciences',
          items: [
            { label: 'AV Sensor Chain',       href: '/av-chain',                  desc: 'Seals autonomous vehicle sensor fusion logs — litigation-ready evidence for every incident, every time' },
            { label: 'Railroad Track Chain',  href: '/railroad-chain',            desc: 'Track geometry measurement receipts from inspection car to maintenance decision' },
            { label: 'Food Safety FSMA',      href: '/food-safety-chain',         desc: 'FSMA traceability chain from field to distribution — each handoff sealed and auditable on demand' },
            { label: 'Acoustic Ultrasound',   href: '/acoustic-ultrasound-chain', desc: 'NDT reading chain — ultrasonic test data from probe to report with no gap in chain of custody' },
            { label: 'Medical Device Chain',  href: '/medical-device-chain',      desc: 'Device data and calibration seals from manufacture to patient record — FDA-audit ready' },
          ],
        },
        {
          heading: 'Cyber & Compliance Chains',
          items: [
            { label: 'ZeroClaw C2 Cyber',       href: '/zeroclaw',                  desc: 'Our command-and-control cybersecurity chain — seals the kill-chain evidence before an adversary can rewrite it' },
            { label: 'Config Management',        href: '/config-mgmt-evidence',      desc: 'Every configuration change is sealed at the moment it happens — no retroactive edits, no ambiguity' },
            { label: 'Incident Response',        href: '/incident-response-evidence', desc: 'Incident evidence chain — seals the timeline so responders and regulators see the same immutable facts' },
            { label: 'IT/OT Bridge',             href: '/it-ot-bridge',              desc: 'Governs evidence exchange between IT and OT environments without bridging the air gap' },
            { label: 'Distributed Architecture', href: '/distributed-arch',          desc: 'Chains distributed system state changes — proves what happened and when across every node' },
            { label: 'Recovery Verification',    href: '/recovery-verification',     desc: 'Seals recovery actions so you can prove restoration was complete, correct, and authorized' },
            { label: 'Supply Chain Evidence',    href: '/supply-chain-evidence',     desc: 'Governs third-party component custody — every handoff from vendor to deployment, receipted' },
            { label: 'PQC Migration',            href: '/pqc-migration-evidence',    desc: 'Seals your post-quantum cryptography migration steps — proves the legacy algorithms were retired on schedule' },
          ],
        },
      ],
    ],
  },

  // ── 2. AI GOVERNER ───────────────────────────────────────────────────────────
  {
    id: 'aigov',
    label: 'AI Governer',
    labelHref: '/ai-governer',
    hint: 'AI Governer — the complete end-to-end Guardian Posse AI governance platform — live at aigoverner.com',
    featured: {
      label: 'AI Governer^RTOS',
      sub: 'The complete end-to-end Guardian Posse AI governance platform — VeriGate · Nucleus^RTOS · 163+ chains',
      href: '/ai-governer',
      color: '#8B5CF6',
    },
    width: 1080,
    align: 'left',
    columns: [
      // Column 1
      [
        {
          heading: 'Core Governance',
          items: [
            { label: 'AIGoverner^RTOS Quadradisic', href: '/aigoverner-rtos',           desc: 'Four-pillar RTOS governance — Task Sovereignty · ISR Integrity · Memory Sovereignty · Temporal Proof · all four sealed into SHA-384 ZeroClaw chain' },
            { label: 'RTOS Safety + Maritime',      href: '/aigoverner-rtos-maritime',  desc: 'SafeRTOS SIL 3 grade + IACS UR E26/E27 maritime — stack guard · kernel integrity · NMEA · VDR · bridge integrity · annual class evidence seal' },
            { label: 'AI Governer Cyber Stack',  href: '/ai-governer-cyber',         desc: 'ZeroClaw VPS³ enforcement at <1ms · SIEM · compliance posture agent · AI governance chain — all four layers live' },
            { label: 'AI Inference Governance',  href: '/ai-inference-governance',   desc: 'Seals every AI inference call — input, model version, output, and timestamp — immutably and in real time' },
            { label: 'AI Governance Chain',      href: '/ai-governance-chain',       desc: 'The core governance chain that wraps any AI system with tamper-evident, always-on oversight' },
            { label: 'Cyber AI Governance',      href: '/cyber-ai-governance',       desc: 'Governs AI used in cybersecurity operations — every detection, block, and recommendation receipted' },
            { label: 'AI Mission Authorization', href: '/ai-mission-auth',           desc: 'Pre-authorizes and receipts AI mission parameters — what the AI was allowed to do and when' },
            { label: 'AI Governance Continuity', href: '/ai-governance-continuity',  desc: 'Maintains governance chain integrity across model updates and system changes — no coverage gaps' },
            { label: 'VR AI Accountability',     href: '/vr-ai-accountability',      desc: 'Governs AI decisions in synthetic and virtual environments — same accountability as physical operations' },
          ],
        },
        {
          heading: 'Framework Chains',
          items: [
            { label: 'Training Data Provenance', href: '/training-data-chain',     desc: 'Seals the data lineage used to train a model — proves what went in, where it came from, and when' },
            { label: 'Model Drift Surveillance', href: '/model-drift-chain',       desc: 'Continuously monitors model behavior and receipts any drift event before it causes downstream harm' },
            { label: 'AI Explainability',        href: '/ai-explainability-chain', desc: 'Chains the explanation to the decision — proves the AI reasoning was documented at the moment it was made' },
            { label: 'AI Incident Reporting',    href: '/ai-incident-chain',       desc: 'Seals the incident record from detection through root cause — no after-the-fact edits to the timeline' },
            { label: 'AI Procurement Audit',     href: '/ai-procurement-chain',    desc: 'Governs third-party AI procurement — chains the vendor\'s capability claims to tested evidence' },
          ],
        },
        {
          heading: 'Governance Instruments',
          items: [
            { label: 'AI Governance Roadmap',       href: '/ai-governance-roadmap',       desc: 'Structured pathway to full AI governance compliance — see exactly where you are and what comes next' },
            { label: 'Governance Coherence Score',  href: '/governance-coherence',        desc: 'Measures how consistently your AI governance chain is being applied across all systems in scope' },
            { label: 'Precision Evidence Protocol', href: '/precision-evidence-protocol', desc: 'Defines evidence precision requirements per domain — sets the floor for what counts as proof' },
            { label: 'Review Authority Access',     href: '/review-authority-access',     desc: 'Governs who can review governance evidence and at what classification level — access is receipted' },
          ],
        },
      ],
      // Column 2
      [
        {
          heading: 'ISR & Sensors',
          items: [
            { label: 'Thermal Frame Chain',     href: '/thermal-frame-chain',      desc: 'Seals thermal imaging frames from sensor to analyst — no retroactive frame substitution possible' },
            { label: 'Acoustic Sensor Receipt', href: '/acoustic-sensor-receipt',  desc: 'Chains acoustic sensor detections to the source array and timestamp — hydrophone to analyst, sealed' },
            { label: 'Tamper Evidence Receipt', href: '/tamper-evidence-receipt',  desc: 'Physical tamper detection receipted and chained — proves enclosure integrity at each inspection event' },
            { label: 'VR Frame Anchor',         href: '/vr-frame-anchor',          desc: 'Anchors synthetic training frames to the generation event — prevents adversarial data injection' },
          ],
        },
        {
          heading: 'C2 & Relay',
          items: [
            { label: 'WSV Continuity Protocol',    href: '/wsv-continuity',             desc: 'Weapon system voice continuity — seals C2 communications and proves they were not interrupted or altered' },
            { label: 'Satellite Relay Node',       href: '/satellite-relay-node',       desc: 'Governs satellite relay handoffs — every uplink and downlink receipted and chained continuously' },
            { label: 'Maritime Mesh Relay',        href: '/maritime-mesh-relay',        desc: 'Seals maritime mesh network relay events — proves data integrity across every node in the mesh' },
            { label: 'Multinational Relay Bridge', href: '/multinational-relay-bridge', desc: 'Cross-domain C2 relay governance with multinational classification handling and partner receipts' },
            { label: 'Civilian Relay Auth',        href: '/civilian-relay-auth',        desc: 'Governs civilian relay infrastructure used in defense operations — full authorization and audit trail' },
          ],
        },
        {
          heading: 'Mission Receipts',
          items: [
            { label: 'Operator Testimony',       href: '/operator-testimony-receipt', desc: 'Seals operator decision logs at the moment of the decision — litigation and inquiry ready, always' },
            { label: 'Orbital Reconvergence',    href: '/orbital-reconvergence',      desc: 'Receipts satellite orbit correction events and their rationale — space asset accountability' },
            { label: 'Electronic Warfare Chain', href: '/electronic-warfare-chain',   desc: 'Governs EW emission and jamming events — receipts every action and its authorization in real time' },
            { label: 'Dark Mission Receipt',     href: '/dark-mission-receipt',       desc: 'Receipts classified mission parameters at classification level — sealed without exposure of content' },
            { label: 'Mission Coverage Plan',    href: '/mission-coverage-plan',      desc: 'Seals the mission coverage plan so any deviation is documented, attributed, and explainable' },
            { label: 'Emergency Recovery',       href: '/emergency-recovery-receipt', desc: 'Governs emergency recovery actions — what was done, by whom, and under whose authority, sealed' },
            { label: 'Mission Amendment',        href: '/mission-amendment-receipt',  desc: 'Receipts mission amendments in flight — proves the change was authorized before execution' },
          ],
        },
        {
          heading: 'Domain AI Bridges',
          items: [
            { label: 'Drone Swarm AI Gov',        href: '/drone-swarm-ai-governance', desc: 'Governs AI decision-making within drone swarms — every autonomous action receipted and auditable' },
            { label: 'Infrastructure AI Gov',     href: '/infrastructure-ai-governance', desc: 'Bridges AI governance directly to critical infrastructure control systems — OT and IT unified' },
            { label: 'Legal AI Governance',       href: '/legal-ai-governance',        desc: 'Governs AI used in legal analysis — seals the model\'s output with the case context and authorization' },
            { label: 'Nuclear AI Governance',     href: '/nuclear-ai-governance',      desc: 'Applies the full AI governance chain to nuclear facility AI systems — NRC-audit ready' },
            { label: 'Layer 2 Topology Forensics',href: '/layer2-topology-forensics',  desc: 'Network topology evidence for AI system communications — tamper-evident L2 audit trail' },
            { label: 'Ring Topology Agent',       href: '/ring-topology-agent-receipt', desc: 'Governs AI agents operating in ring network topologies — every message receipted end to end' },
          ],
        },
      ],
      // Column 3 — Post-Quantum
      [
        {
          heading: 'Post-Quantum Governance',
          items: [
            { label: 'Post-Quantum Evidence Chain', href: '/nucleus-pq-evidence',      desc: 'Quantum-resistant governance receipts — ML-DSA-65 signed, NIST PQC-compliant evidence chain running in production today' },
            { label: 'PQC Migration Evidence',      href: '/pqc-migration-evidence',   desc: 'Seals every step of your post-quantum cryptography migration — proves legacy algorithms were retired on schedule, audit-ready' },
            { label: 'Quantum Readiness Assessment', href: '/quantum-readiness',       desc: 'Maps your cryptographic posture against NIST PQC standards — know exactly where you stand before it becomes mandatory' },
            { label: 'FIPS 140-3 Readiness',        href: '/fips-readiness',           desc: 'Validates cryptographic modules against FIPS 140-3 requirements — PQC algorithms assessed as part of the governance chain' },
            { label: 'LWQP Checkpoint',             href: '/lwqp-checkpoint',          desc: 'Lightweight quantum-preparedness checkpoint — a rapid readiness self-assessment with evidence output' },
            { label: 'Zero-Knowledge Gov Proofs',   href: '/nucleus-zk-proofs',        desc: 'Prove compliance without revealing data — ZK proofs compose with PQC receipts for privacy-preserving PQC governance evidence' },
          ],
        },
        {
          heading: 'PQC Status',
          items: [
            { label: 'AI Governer: PQC Active Now',  href: '/nucleus-post-quantum',    desc: 'ML-DSA-65 post-quantum signing is live in production today — every receipt chain is quantum-resistant, not a roadmap item' },
            { label: 'CNSA 2.0 Hash-Agile Chain',   href: '/accreditation#pqc',       desc: 'Hash-Agile CRTA migrates receipt chains from SHA-256 to SHA-384/512 automatically — algorithm agility with zero chain gaps' },
          ],
        },
      ],
    ],
  },

  // ── 3. NUCLEUS^RTOS ───────────────────────────────────────────────────────────
  {
    id: 'nucleus',
    label: 'Nucleus',
    sup: 'RTOS',
    hint: 'Guardian Posse codec platform — GCQ · CRTA · 163+ governance chains · robotics',
    width: 960,
    align: 'right',
    columns: [
      // Column 1 — Codec + Cybersecurity
      [
        {
          heading: 'Codec Platform',
          items: [
            { label: 'GCQ Technology',       href: '/nucleus-gcq',        desc: 'Guardian Posse\'s own compression algorithm — the codec that powers the governance chain at RTOS speed' },
            { label: 'Nucleus Codec Demo',   href: '/nucleus-codec',      desc: 'Live demonstration of the Nucleus codec encoding, compressing, and sealing data in real time' },
            { label: 'Compression Ratios',   href: '/nucleus-compression', desc: 'Side-by-side compression performance across domains — video, telemetry, and sensor data compared' },
            { label: 'Live Telemetry',       href: '/nucleus-telemetry',  desc: 'Watch live telemetry flow through the Nucleus governance chain — governance happening right now' },
          ],
        },
        {
          heading: 'Demos & Testbeds',
          items: [
            { label: 'How Nucleus Works',       href: '/neurpac-how-it-works', desc: 'Plain-English walkthrough from sensor input to signed governance receipt — no jargon required' },
            { label: 'Nucleus C2 Demo',         href: '/neurpac-c2',           desc: 'Live command-and-control session using the Nucleus codec — watch data sealed in flight' },
            { label: 'PCM Integration Testbed', href: '/neurpac-testbed',      desc: '110-invention PCM chain testbed — run any evidence family and see the governance output in real time' },
            { label: 'Nucleus Telemetry',       href: '/neurpac-telemetry',    desc: 'Telemetry governance demonstration — every reading sealed at the moment of acquisition' },
            { label: 'rtosPCM Demo',            href: '/rtospcm',              desc: 'RTOS-speed PCM encoding demonstration — real-time codec under real-time operating system constraints' },
          ],
        },
        {
          heading: 'Cybersecurity',
          items: [
            { label: 'Cybersecurity Hub',       href: '/nucleus-cybersecurity',        desc: 'Guardian Posse\'s full cybersecurity offering — VPS³, managed compliance, and C2 chain governance' },
            { label: 'VPS³ Architecture',       href: '/nucleus-cybersecurity#engine', desc: 'Verification-Proof-Seal cubed — the three-platform cybersecurity architecture that powers VeriGate' },
            { label: 'OT Managed Compliance',   href: '/ot-managed-compliance',        desc: 'Fully managed OT compliance service — we run the governance chain, you get the evidence records' },
            { label: 'SBIR Capability',         href: '/sbir-capability',              desc: 'Small Business Innovation Research capability overview for defense program offices and contracting officers' },
            { label: 'SAP Inspection Brief',    href: '/sap-capability-brief',         desc: 'Special Access Program capability brief — available to authorized program office review only' },
            { label: 'VeriGate Law Enf.',       href: '/verigate-law-enforcement',     desc: 'VeriGate applied to law enforcement evidence chains — body cam to court, sealed end to end' },
            { label: 'Law & Compliance Bridge', href: '/law-compliance-bridge',        desc: 'Bridges governance evidence directly into legal and regulatory compliance review workflows' },
          ],
        },
      ],
      // Column 2 — AI Model + Runtime
      [
        {
          heading: 'AI Model Governance',
          items: [
            { label: 'LLM Governance Chain',   href: '/nucleus-llm-governance',         desc: 'Governs every large language model call — input, version, output, and authorization sealed, always' },
            { label: 'AI Integrity Chain',     href: '/nucleus-ai-integrity',           desc: 'Continuously validates that an AI system has not been modified without proper authorization' },
            { label: 'Multi-Cognitive Chain',  href: '/nucleus-multi-agent',            desc: 'Governs multi-agent and multi-model AI systems — each model\'s decision receipted separately' },
            { label: 'Local Agent Governance', href: '/nucleus-local-agent',            desc: 'Governs AI agents running at the edge or fully offline — same accountability as cloud-hosted AI' },
            { label: 'Retroactive Governance', href: '/nucleus-retro-gov',              desc: 'Applies governance evidence to AI systems retroactively — closes the audit gap for legacy deployments' },
            { label: 'Distributed Legal AI',   href: '/nucleus-distributed-legal',      desc: 'Governs AI used in distributed legal analysis across jurisdictions and classification levels' },
            { label: 'Legal Execution Chain',  href: '/nucleus-legal-execution',        desc: 'Seals the execution of AI-generated legal decisions — authorization and action receipted together' },
            { label: 'Privilege Preservation', href: '/nucleus-privilege-preservation', desc: 'Governs AI-assisted legal work while preserving attorney-client privilege — sealed and protected' },
            { label: 'Evidence Chain',         href: '/nucleus-evidence-chain',         desc: 'The core evidence chain that binds all AI governance receipts into a single auditable record' },
          ],
        },
        {
          heading: 'Runtime & Deployment',
          items: [
            { label: 'Continuous Governance',  href: '/nucleus-continuous-gov',    desc: 'Governance does not stop at deployment — continuous monitoring with receipted alerts and drift detection' },
            { label: 'Deployment Authorization', href: '/nucleus-deployment-auth', desc: 'Every AI system deployment is authorized and receipted before it goes live — no silent deployments' },
            { label: 'Federated Governance',   href: '/nucleus-federated-gov',     desc: 'Governs AI systems across federated organizations — each node independently auditable' },
            { label: 'Zero-Knowledge Proofs',  href: '/nucleus-zk-proofs',         desc: 'Prove your AI system is compliant without revealing the underlying data or model — privacy-preserving proof' },
          ],
        },
        {
          heading: 'Sensor · Media · Oversight',
          items: [
            { label: 'Video Codec Governance', href: '/nucleus-video-codec',    desc: 'Governs video streams from capture to archive — every frame is chained and accountable end to end' },
            { label: 'Image Governance',       href: '/nucleus-image-gov',      desc: 'Governs AI-processed images — input, model, and output sealed at the exact moment of processing' },
            { label: 'Human Oversight Gov',    href: '/nucleus-human-oversight', desc: 'Receipts every human oversight intervention in an AI workflow — the human in the loop, documented always' },
            { label: 'Embedded AI Gov',        href: '/nucleus-embedded-ai',    desc: 'Governs AI running in embedded systems and firmware — RTOS-speed governance for the smallest devices' },
          ],
        },
      ],
      // Column 3 — Robotics + Operational Domains + Bridges
      [
        {
          heading: 'Robotics & Autonomy',
          items: [
            { label: 'PCM^bot Hub',           href: '/pcm-bot',                  desc: 'The robotics governance hub — every autonomous action by every robot is receipted and auditable' },
            { label: 'Humanoid Robots',       href: '/pcm-humanoid',             desc: 'Governs humanoid robot operations — every movement decision and sensor input receipted in real time' },
            { label: 'Humanoid AI Gov',       href: '/pcm-humanoid-governance',  desc: 'AI governance chain specific to humanoid robot decision-making and physical actions' },
            { label: 'Humanoid RTOS Guide',   href: '/pcm-humanoid-rtos',        desc: 'Integration guide for applying Nucleus governance to humanoid robot operating system platforms' },
            { label: 'Humanoid Live Demo',    href: '/pcm-humanoid-demo',        desc: 'Live demonstration of humanoid robot governance — watch decisions being sealed in real time' },
            { label: 'PCM × Prosthetics',    href: '/pcm-prosthetics',           desc: 'Governs AI-assisted prosthetic limb control — every actuation decision receipted and auditable' },
            { label: 'PCM × Surgical Robots',href: '/pcm-surgical',              desc: 'Governs surgical robot actions in the operating room — every motion sealed at surgical precision' },
            { label: 'PCM × Space Robots',   href: '/pcm-space-robots',          desc: 'Governs robotic operations in space — from ground command to arm movement, receipted end to end' },
            { label: 'Underwater ROVs',       href: '/pcm-underwater-rov',        desc: 'Governs ROV operations — every dive action, sensor reading, and command receipted and sealed' },
          ],
        },
        {
          heading: 'Operational Domains',
          items: [
            { label: 'Drone & ISR Gov',       href: '/nucleus-drone-isr-gov',   desc: 'Full governance chain for drone and ISR operations — from tasking to exploitation, all receipted' },
            { label: 'Maritime Ops Gov',      href: '/nucleus-maritime-gov',    desc: 'Governs maritime operations across vessel, fleet, and shore — sealed evidence at every level' },
            { label: 'VR/Synthetic Dom Gov',  href: '/nucleus-vr-domain-gov',   desc: 'Governs operations in synthetic environments — training and live exercise evidence sealed permanently' },
            { label: 'ISR Intelligence Gov',  href: '/nucleus-isr-intel-gov',   desc: 'Intelligence governance chain — from collection to dissemination, every step receipted' },
            { label: 'Cross-Domain Ops',      href: '/nucleus-cross-domain-ops', desc: 'Governs operations that span multiple domains simultaneously — one unified governance receipt' },
            { label: 'Governance Spine',      href: '/governance-spine',         desc: 'The structural spine that connects all domain governance chains into one auditable system' },
          ],
        },
        {
          heading: 'PCM Evidence & Bridges',
          items: [
            { label: 'Authority Continuity',      href: '/pcm-authority-continuity',      desc: 'Maintains governance chain authority across leadership transitions and system handoffs' },
            { label: 'Post-Quantum Evidence',     href: '/nucleus-pq-evidence',           desc: 'Quantum-resistant evidence chains — future-proofs your governance against cryptographic advances' },
            { label: 'Model Supply Chain',        href: '/nucleus-supply-chain',          desc: 'Governs the AI model supply chain from vendor to deployment — no untraceable models, ever' },
            { label: 'Full Chain Core (FC1)',     href: '/nucleus-full-chain-core',       desc: 'Core full-chain audit capability — the first layer of comprehensive end-to-end governance evidence' },
            { label: 'Full Chain Extended (FC2)', href: '/nucleus-full-chain-extended',   desc: 'Extended full-chain audit — adds data center, physical, and supply chain governance layers' },
            { label: 'IRM Governance',            href: '/nucleus-incident-mgmt',         desc: 'Incident response management governance — seals the entire IR lifecycle from detection to close' },
            { label: 'Full Chain AI Gov',         href: '/nucleus-ai-gov-chain',          desc: 'Applies full-chain audit governance to AI systems — the complete AI accountability record' },
            { label: 'Change Control Gov',        href: '/nucleus-change-control',        desc: 'Formal change control governance bridge — every change authorized, receipted, and auditable' },
          ],
        },
      ],
    ],
  },

  // ── 4. PLATFORM ───────────────────────────────────────────────────────────────
  {
    id: 'platform',
    label: 'Platform',
    hint: 'Testbeds, compliance readiness, platform specs & ROI calculators',
    width: 720,
    align: 'right',
    columns: [
      // Column 1
      [
        {
          heading: 'Live Testbeds',
          items: [
            { label: 'Live Pipeline',       href: '/pipeline',         desc: 'Watch the live governance pipeline processing real data — see chains being formed right now' },
            { label: 'Visualizer',          href: '/visualizer',       desc: 'Visual graph of how governance chains connect across your infrastructure — see the whole picture' },
            { label: 'PCM Calculators',     href: '/pcm-calculators',  desc: 'ROI and performance calculators for the PCM codec — size the governance chain for your domain' },
            { label: 'PCM^bot ROI',        href: '/pcm-bot-roi',       desc: 'Calculate the return on deploying Nucleus governance to your robotics program' },
          ],
        },
        {
          heading: 'Compliance & Readiness',
          items: [
            { label: 'CMMC Readiness Map',  href: '/cmmc',             desc: 'Map your current posture against all 110 CMMC Level 2 practices — see the gaps instantly' },
            { label: 'RTOS Compliance',     href: '/rtos-compliance',  desc: 'Real-time OS compliance evidence report — which RTOS platforms are governance-ready today' },
            { label: 'Quantum Readiness',   href: '/quantum-readiness', desc: 'Assess your cryptographic posture against NIST post-quantum standards — know before it matters' },
            { label: 'LWQP Checkpoint',     href: '/lwqp-checkpoint',  desc: 'Lightweight quantum-preparedness checkpoint — a 10-minute readiness self-assessment' },
            { label: 'Accreditation Matrix',href: '/accreditation',    desc: 'Full accreditation evidence matrix — CMMC, FedRAMP, NERC CIP, and sector-specific frameworks' },
            { label: 'Security Briefing',   href: '/security-briefing', desc: 'Executive security briefing — the governance chain explained for leadership and program offices' },
            { label: 'FIPS 140-3 Readiness',href: '/fips-readiness',   desc: 'Assess your cryptographic modules against FIPS 140-3 validation requirements before an audit' },
            { label: 'SAP / DoD 5205.07',  href: '/special-access-programs', desc: 'Special Access Program governance evidence under DoD Manual 5205.07' },
          ],
        },
      ],
      // Column 2
      [
        {
          heading: 'Platform Specs',
          items: [
            { label: 'VeriGate Spec',        href: '/verigate',                  desc: 'The VeriGate governance platform specification — what it seals, how it works, and what it proves' },
            { label: 'VeriGate Reference',   href: '/verigate-reference',        desc: 'Technical reference for integrating VeriGate into your existing systems and workflows' },
            { label: 'First Use Case',       href: '/verigate-first-use-case',   desc: 'The original VeriGate use case — how we started and what we proved it could do from day one' },
            { label: 'VeriGate Integration', href: '/verigate-integration',      desc: 'Integration patterns for connecting VeriGate to your infrastructure without rearchitecting it' },
            { label: 'Receipt Ledger',       href: '/receipts',                  desc: 'The live ledger of all governance receipts — every sealed event on a single auditable record' },
            { label: 'Nuclear Telemetry',    href: '/nuclear-telemetry',         desc: 'Nuclear facility telemetry governance specification — ALARA, dose, and process chain requirements' },
            { label: 'Optical Lab / Linac',  href: '/linac',                     desc: 'Free-space optical and linear accelerator governance — high-energy physics audit chain' },
          ],
        },
      ],
    ],
  },

  // ── 5. ROI ────────────────────────────────────────────────────────────────────
  {
    id: 'roi',
    label: 'ROI',
    hint: 'Return on investment calculators — model governance value for every vertical',
    width: 560,
    align: 'right',
    columns: [
      [
        {
          heading: 'Infrastructure & Energy',
          items: [
            { label: 'Grid ROI Calculator',  href: '/#calculator',    desc: 'Model avoided incident cost vs governance deployment cost for electric grid operators' },
            { label: 'Nuclear Ops',          href: '/roi-nuclear',    desc: 'Regulatory cost avoidance and audit liability reduction for nuclear facility operators' },
          ],
        },
        {
          heading: 'Mobility & Robotics',
          items: [
            { label: 'Automotive / ADAS',    href: '/roi-automotive', desc: 'Recall avoidance and liability reduction for autonomous vehicle and ADAS programs' },
            { label: 'PCM^bot ROI',          href: '/pcm-bot-roi',    desc: 'Governance return for robotics programs — model evidence value across your fleet' },
          ],
        },
        {
          heading: 'Maritime, Space & Subsea',
          items: [
            { label: 'Space / SpaceRTOS',    href: '/roi-space',      desc: 'Mission governance ROI — satellite, launch vehicle, and orbital operations' },
            { label: 'Subsea / ROV',         href: '/roi-subsea',     desc: 'Incident evidence value and insurance cost modeling for subsea and ROV operators' },
          ],
        },
        {
          heading: 'Synthetic & Enterprise',
          items: [
            { label: 'VR / Synthetic',       href: '/roi-vr',         desc: 'Training and simulation accountability ROI for virtual and synthetic environments' },
            { label: 'Recruiting / HR Tech', href: '/roi-recruiting', desc: 'Bias audit readiness and compliance ROI for AI-assisted recruiting and hiring systems' },
          ],
        },
      ],
    ],
  },
];

// ─── Header component ─────────────────────────────────────────────────────────
export function Header() {
  const { scrollY } = useScroll();
  const [openMenu, setOpenMenu]     = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileExp, setMobileExp]   = useState<string | null>(null);

  // Viewport-clamped panel positioning
  const navRef   = useRef<HTMLElement>(null);
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [panelPos, setPanelPos] = useState<Record<string, { top: number; left: number }>>({});

  const openMenuWithPos = useCallback((menuId: string) => {
    const navEl  = navRef.current;
    const itemEl = itemRefs.current[menuId];
    if (navEl && itemEl) {
      const navRect  = navEl.getBoundingClientRect();
      const itemRect = itemEl.getBoundingClientRect();
      const menu     = NAV_MENUS.find(m => m.id === menuId);
      const w        = menu?.width ?? 400;
      const left     = Math.max(8, Math.min(itemRect.left, window.innerWidth - w - 8));
      setPanelPos(prev => ({ ...prev, [menuId]: { top: navRect.bottom + 8, left } }));
    }
    setOpenMenu(menuId);
  }, []);

  const backgroundColor = useTransform(scrollY, [0, 100], ['rgba(10,10,10,0)', 'rgba(10,10,10,1)']);
  const borderBottom    = useTransform(scrollY, [0, 100], ['1px solid rgba(255,255,255,0)', '1px solid rgba(255,255,255,0.1)']);
  const backdropFilter  = useTransform(scrollY, [0, 100], ['blur(0px)', 'blur(12px)']);

  const PQC_TICKS = [
    { dot: '#00E5FF', text: 'VeriGate — Critical Infrastructure AI Governance' },
    { dot: '#8B5CF6', text: 'PQC Governance Active · ML-DSA-65 · FIPS 204' },
    { dot: '#8B5CF6', text: 'SHA-384 Audit Chain · CNSA 2.0 · Hash-Agile CRTA' },
    { dot: '#8B5CF6', text: 'AGCS v1 · FIPS 140-3 Key Issuance · AI Governer Certified' },
  ];
  const [tickIdx, setTickIdx] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTickIdx(i => (i + 1) % PQC_TICKS.length), 4000);
    return () => clearInterval(id);
  }, []);
  const currentTick = PQC_TICKS[tickIdx];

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
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground/60 uppercase tracking-widest transition-all duration-500">
                <span className="h-1.5 w-1.5 rounded-full animate-pulse shrink-0" style={{ background: currentTick.dot }} />
                <span style={{ color: tickIdx === 0 ? undefined : '#a78bfa' }}>{currentTick.text}</span>
              </div>
              <a
                href="https://aigoverner.com/atombeam-grid/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-widest transition-colors whitespace-nowrap"
                style={{ color: '#8B5CF6' }}
              >
                <ExternalLink className="w-2.5 h-2.5" />
                aigoverner.com
              </a>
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
            <nav ref={navRef} className="hidden md:flex items-center gap-7 text-sm font-mono uppercase tracking-wider text-muted-foreground">
              {NAV_MENUS.map(menu => (
                <div
                  key={menu.id}
                  ref={el => { itemRefs.current[menu.id] = el; }}
                  className="relative"
                  onMouseEnter={() => openMenuWithPos(menu.id)}
                  onMouseLeave={() => setOpenMenu(null)}
                >
                  <button
                    type="button"
                    onClick={() => openMenu === menu.id ? setOpenMenu(null) : openMenuWithPos(menu.id)}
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
                        className="fixed border border-border bg-background/98 backdrop-blur-sm rounded-xl shadow-[0_12px_40px_-8px_rgba(0,0,0,0.9)] z-[200] overflow-hidden"
                        style={{
                          width: `${menu.width}px`,
                          top:  panelPos[menu.id]?.top  ?? 88,
                          left: panelPos[menu.id]?.left ?? 0,
                          maxHeight: 'min(82vh, calc(100vh - 6rem))',
                        }}
                      >
                        {/* Top hint bar */}
                        <div className="px-4 pt-2.5 pb-1.5 text-[9px] font-mono uppercase tracking-[0.22em] text-muted-foreground/55 border-b border-border/60 bg-background/98 shrink-0">
                          {menu.hint}
                        </div>

                        {/* Featured brand strip — only shown when menu.featured is set */}
                        {menu.featured && (
                          <Link
                            href={menu.featured.href}
                            onClick={close}
                            className="flex items-center justify-between px-4 py-3 border-b border-border/40 hover:opacity-90 transition-opacity"
                            style={{ background: `${menu.featured.color}14` }}
                          >
                            <div>
                              <div className="text-[12px] font-black font-mono uppercase tracking-[0.18em] leading-none" style={{ color: menu.featured.color }}>
                                {menu.featured.label}
                              </div>
                              <div className="text-[10px] text-muted-foreground/60 mt-1 font-sans normal-case tracking-normal leading-snug max-w-lg">
                                {menu.featured.sub}
                              </div>
                            </div>
                            <div className="ml-4 shrink-0 text-[9px] font-mono font-bold uppercase tracking-widest px-2.5 py-1 rounded border" style={{ color: menu.featured.color, borderColor: `${menu.featured.color}50` }}>
                              Overview →
                            </div>
                          </Link>
                        )}

                        {/* Column grid */}
                        <div
                          className="overflow-y-auto"
                          style={{
                            display: 'grid',
                            gridTemplateColumns: `repeat(${menu.columns.length}, 1fr)`,
                            maxHeight: 'calc(82vh - 2.5rem)',
                          }}
                        >
                          {menu.columns.map((col, ci) => (
                            <div
                              key={ci}
                              className={`p-4 space-y-5 ${ci < menu.columns.length - 1 ? 'border-r border-border/25' : ''}`}
                            >
                              {col.map(section => (
                                <div key={section.heading}>
                                  <div className="text-[9px] font-mono font-bold uppercase tracking-[0.2em] text-foreground/70 border-b border-border/40 pb-1.5 mb-2">
                                    {section.heading}
                                  </div>
                                  <div className="space-y-0.5">
                                    {section.items.map(item => (
                                      <Link
                                        key={item.href}
                                        href={item.href}
                                        onClick={close}
                                        className="flex items-start gap-0 px-2 py-1.5 rounded-lg transition-all hover:bg-primary/8 group"
                                      >
                                        <div className="min-w-0">
                                          <div className="text-[10px] font-mono font-semibold text-white/85 uppercase tracking-widest leading-tight group-hover:text-primary transition-colors">
                                            {item.label}
                                          </div>
                                          <div className="text-[10px] text-muted-foreground/55 mt-0.5 leading-snug normal-case font-sans tracking-normal">
                                            {item.desc}
                                          </div>
                                        </div>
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

          {/* ── Breadcrumb row ──────────────────────────────────────────────── */}
          <BreadcrumbBar />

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
              <button className="text-foreground hover:text-primary transition-colors p-2" onClick={() => setMobileOpen(false)}>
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
                <div key={menu.id} className="border border-border/40 rounded-xl overflow-hidden">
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
                        <div className="border-t border-border/40 p-4 space-y-5">
                          {menu.columns.flat().map(section => (
                            <div key={section.heading}>
                              <div className="text-[9px] font-mono font-bold uppercase tracking-widest text-primary/70 mb-2 pb-1 border-b border-border/30">
                                {section.heading}
                              </div>
                              <div className="space-y-1">
                                {section.items.map(item => (
                                  <Link
                                    key={item.href}
                                    href={item.href}
                                    onClick={() => setMobileOpen(false)}
                                    className="block px-2 py-1.5 rounded-lg hover:bg-primary/8 transition-colors"
                                  >
                                    <div className="text-[11px] font-mono font-semibold text-white/85 uppercase tracking-widest leading-tight">{item.label}</div>
                                    <div className="text-[10px] text-muted-foreground/55 mt-0.5 leading-snug font-sans normal-case tracking-normal">{item.desc}</div>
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
                <Link href="/team"    onClick={() => setMobileOpen(false)} className="flex-1 text-center py-3 font-mono text-sm uppercase tracking-wider border border-border rounded-xl hover:text-primary hover:border-primary/50 transition-colors">Team</Link>
                <Link href="/contact" onClick={() => setMobileOpen(false)} className="flex-1 text-center py-3 font-mono text-sm uppercase tracking-wider border border-primary text-primary rounded-xl hover:bg-primary/10 transition-colors">Contact</Link>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
