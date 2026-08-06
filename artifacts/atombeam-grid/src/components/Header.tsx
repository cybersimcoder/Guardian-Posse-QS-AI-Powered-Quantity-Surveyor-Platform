import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useUser, useClerk } from '@clerk/react';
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
    hint: 'What gets sealed, how it works, and where to find the evidence — start with a chain walkthrough',
    featured: {
      label: '110 Live Proofs Running Now',
      sub: 'Every formal property proved and runnable in the browser — PCM Integration Testbed',
      href: '/guardianposse-grid/pcm-testbed',
      color: '#00E5FF',
    },
    width: 1020,
    align: 'left',
    columns: [
      [
        {
          heading: '① Start Here — See It Working',
          items: [
            { label: 'What Gets Sealed & How',   href: '/verigate-first-use-case', desc: 'The original walkthrough — from raw sensor data to a tamper-evident signed receipt, step by step' },
            { label: 'SpiderClaw C2 Chain',         href: '/zeroclaw',               desc: 'The cybersecurity chain that seals kill-chain evidence before an adversary can rewrite it — live and running' },
            { label: 'Full Chain Audit',           href: '/full-chain-audit',       desc: 'End-to-end evidence across all domains — the governance root that ties every chain together, auditor-ready' },
            { label: 'AI Risk Register',           href: '/risk-register',          desc: 'Living AI risk register — every risk assigned, scored, and monitored. ISO 42001 · NIST AI RMF · EU AI Act Art. 9' },
            { label: 'Config & Incidents',         href: '/config-mgmt-evidence',   desc: 'Change management and incident response sealed at the moment they happen — no retroactive edits' },
          ],
        },
      ],
      [
        {
          heading: 'Compliance Output — Take to an Auditor',
          items: [
            { label: 'CMMC L1 Readiness',        href: '/cmmc-l1-readiness',        desc: '17 self-attested practices for 300K+ DoD contractors — SpiderClaw auto-monitors 12, SPRS evidence pack generated automatically' },
            { label: 'Governed Distribution',     href: '/governed-distribution',     desc: 'FAM-GDT (GP-#1065–#1074) — server-side installer token chain: subscriber-sealed, replay-defended, lapse-revoked, fully receipted download governance' },
            { label: 'Compliance Posture Hub',    href: '/compliance-hub',            desc: '10-framework dashboard — SOC 2, CMMC L2, NIST CSF 2.0, ISO 27001, SP 800-171, IEC 62443, FedRAMP, NEI 08-09, DOE C2M2, NERC CIP — all with posture scores and GP receipt chains' },
            { label: 'Policy Library',            href: '/policy-library',            desc: 'GP-POL-001–010 — 10 active security policies covering CUI, access control, session management, media protection, physical protection, personnel security, incident response, and air-gap deployment' },
            { label: 'SOC 2 Type II Readiness',  href: '/soc2-readiness',            desc: 'Self-assess all 5 Trust Service Criteria — SpiderClaw auto-monitors 20 controls, MELODY seals 11 org controls, SpiderClaw feeds gaps to POAM automatically' },
            { label: 'CMMC L2 Evidence Hub',     href: '/guardian-qs/cmmc-evidence', desc: '110 CMMC Level 2 practices mapped to live evidence — show an auditor exactly where each practice is covered' },
            { label: 'Offline Compliance Chain',  href: '/offline-compliance-chain', desc: 'FAM-OCC (GP-#621–#628) — 8 CRTA-bound receipts lifting CMMC posture from 69→~96/110: 5 L1→L2 + 3 L2→L3 families' },
            { label: 'Accreditation Matrix',      href: '/accreditation',            desc: 'CMMC · FedRAMP · NERC CIP · sector-specific — full accreditation evidence in one place' },
            { label: 'Security Briefing',         href: '/security-briefing',        desc: 'Executive-level governance brief — how the chain works explained for leadership and program offices' },
            { label: 'AI Governance Evidence',    href: '/ai-governance-evidence',   desc: 'AI-specific governance evidence package — ready for DoD and EU AI Act compliance review' },
            { label: 'BFS AI Services',           href: '/brown-ai-fde',             desc: 'Brown Federal Services × Guardian Posse — AI-governed federal program services: VeriGate, MARSSIM, nuclear telemetry, and compliance chain' },
          ],
        },
        {
          heading: 'Post-Quantum & Supply Chain',
          items: [
            { label: 'PQ Secure Messenger',    href: '/pq-messenger',               desc: 'PGMS-CR (GP-#769) — Guardian Posse™ Secure Messenger: ML-KEM-768 + ML-DSA-65 group messaging for top-secret environments, zero-plaintext auditability' },
            { label: 'Post-Quantum Evidence',  href: '/nucleus-pq-evidence',        desc: 'ML-DSA-65 signed receipts — NIST PQC-compliant governance chain in production today' },
            { label: 'Supply Chain Evidence',  href: '/supply-chain-evidence',      desc: 'Third-party component custody — every handoff from vendor to deployment, receipted' },
            { label: 'Incident Response',      href: '/incident-response-evidence', desc: 'Incident timeline sealed so responders and regulators see the same immutable facts' },
          ],
        },
      ],
    ],
  },

  // ── 1b. VERTICALS ────────────────────────────────────────────────────────────
  {
    id: 'verticals',
    label: 'Verticals',
    hint: 'Industry-specific governance chains — pick your sector to see the evidence and chain of custody purpose-built for your domain',
    featured: {
      label: 'Nuclear D&D Evidence Spine',
      sub: 'Every decommissioning phase chained from field survey to NRC submission — MARSSIM · ALARA · 10 CFR 73.54',
      href: '/lifecycle-evidence-spine',
      color: '#00FFC8',
    },
    width: 1080,
    align: 'left',
    columns: [
      [
        {
          heading: 'Nuclear & Energy',
          items: [
            { label: 'Nuclear Ops Hub',            href: '/nuclear-ops',              desc: 'Command center — live telemetry, ALARA dose log, RTOS security posture, and NRC regulatory coverage in one view' },
            { label: 'Nuclear D&D',                href: '/lifecycle-evidence-spine', desc: 'Decommissioning backbone — every phase chained from field survey to NRC submission, MARSSIM-compliant' },
            { label: 'Nuclear Telemetry',          href: '/nuclear-telemetry',        desc: 'Five nuclear tools feeding VeriGate simultaneously — ALARA, dose, and process chain in one view' },
            { label: 'Nuclear AI Governance',      href: '/nuclear-ai-governance',    desc: 'AI-governed nuclear workflows — every model decision sealed and receipted at RTOS speed' },
            { label: 'GPNuclear^RTOS',             href: '/gpnuclear-rtos',           desc: 'Kernel-speed cryptographic receipts on every nuclear sensor reading — 10 CFR 73.54 chain-of-custody at RTOS interrupt level' },
            { label: 'Nuclear Security Hardening', href: '/nuclear-rtos-security',    desc: 'FAM-NS: HW root-of-trust · post-quantum · anti-replay · dual-party · fail-deadly — 7-layer nuclear security stack' },
            { label: 'ALARA Dose Chain',           href: '/alara-dose-chain',         desc: 'ALARA dose minimization governance — every radiation exposure event sealed and chained for regulator review' },
          ],
        },
        {
          heading: 'Maritime & Naval',
          items: [
            { label: 'Maritime Ops Hub',       href: '/maritime-ops',             desc: 'Command center — AIS integrity checks, vessel mesh status, ROV ops log, and IMO compliance in one view' },
            { label: 'Maritime Chain',         href: '/maritime-chain',           desc: 'MARPOL oil discharge governance and AIS track integrity — overboard events sealed and trackable' },
            { label: 'AIS Track Integrity',    href: '/ais-track-integrity',      desc: 'AIS vessel track tamper-evidence — every position report sealed and gap-detected in real time' },
            { label: 'Maritime Mesh Relay',    href: '/maritime-mesh-relay',      desc: 'Mesh relay governance for maritime comms — every relay hop receipted, no custody gap at sea' },
            { label: 'Maritime Safety + RTOS', href: '/aigoverner-rtos-maritime', desc: 'SafeRTOS SIL 3 + IACS UR E26/E27 — stack guard · NMEA · VDR · annual class evidence seal' },
          ],
        },
        {
          heading: 'OT / Industrial',
          items: [
            { label: 'OT / ICS Compliance',     href: '/ot-compliance-l2',     desc: 'Purdue Level 2 compliance — zone isolation and IEC 62443 segmentation receipts' },
            { label: 'Critical Infrastructure', href: '/power-grid-chain',      desc: 'Grid telemetry from substation to control room — every relay event and every timestamp sealed' },
            { label: 'OT Network Defense',      href: '/ot-network-defense',    desc: 'Firewall rule change receipts for OT — every change sealed and chained at the moment it happens' },
            { label: 'IT/OT Bridge',            href: '/it-ot-bridge',          desc: 'Governance bridge between IT and OT networks — sealed handoff receipts at every boundary crossing' },
            { label: 'ISA 62443 Loop Chain',    href: '/isa-62443-loop-chain',  desc: 'Control loop integrity governance — ISA 62443-compliant receipts for every process loop setpoint change' },
          ],
        },
        {
          heading: 'Transport & Mobility',
          items: [
            { label: 'Autonomous Vehicle',      href: '/av-chain',                  desc: 'VSAVS-CR (GP-#761) — ISO 26262 ASIL-D + V2X sealed at execution: every safety-relevant decision and broadcast committed before NTSB investigation' },
            { label: 'Rail Safety Chain',       href: '/railroad-chain',            desc: 'VSRLS-CR (GP-#762) — EN 50128 SIL 4 + FRA 49 CFR Part 236 PTC: movement authority and software lifecycle sealed, re-derivable by NTSB without railroad access' },
            { label: 'Food Safety Chain',       href: '/food-safety-chain',         desc: 'VSFSC-CR (GP-#759) — FSMA §204 CTE receipts: every farm-to-shelf handoff sealed, full recall chain re-derivable without supplier cooperation' },
            { label: 'Medical Device',          href: '/medical-device-chain',      desc: 'VSMDG-CR (GP-#760) — IEC 62304 + FDA 21 CFR Part 820/11: Design History File entries sealed, backdated DHF changes are chain-detectable' },
            { label: 'Acoustic Ultrasound',     href: '/acoustic-ultrasound-chain', desc: 'Ultrasonic NDT governance — every acoustic inspection sealed at the transducer, flaw-call records re-derivable without OEM system access' },
          ],
        },
      ],
      [
        {
          heading: 'Defense, ISR & UAS',
          items: [
            { label: 'Drone Ops Hub',            href: '/drone-ops',                desc: 'Command center — BVLOS authorization form, flight log, swarm status, EW posture, and FAA compliance in one view' },
            { label: 'Drone & UAS',              href: '/drone-swarm',              desc: 'Proves where every drone was and what it sensed — chain of custody for every UAS action' },
            { label: 'Electronic Warfare Chain', href: '/electronic-warfare-chain', desc: 'EW kill-chain receipts — every action sealed at execution, auditable from effect back to authorization' },
            { label: 'BVLOS Chain',              href: '/bvlos-chain',              desc: 'Beyond-visual-line-of-sight UAS governance — every flight leg authorized and receipted' },
            { label: 'Review Authority Access',  href: '/review-authority-access',  desc: 'Access control and authority review receipts for mission operations — every authorization decision sealed and re-derivable' },
            { label: 'WSV Continuity',           href: '/wsv-continuity',           desc: 'Wide-spectrum vehicle governance — survivable receipt chain across communications disruption and re-entry' },
          ],
        },
        {
          heading: 'Space & Satellite',
          items: [
            { label: 'Satellite Relay Node',  href: '/satellite-relay-node',    desc: 'PCM^RTOS governance at the orbital relay boundary — encrypted telemetry, gap detection, and CRTA chain from satellite to ground station' },
            { label: 'Satellite Telemetry',   href: '/satellite-telemetry',     desc: 'On-orbit sensor telemetry governance — every reading sealed and chained before downlink to a ground station' },
            { label: 'Observed-Dark Receipt', href: '/satellite-observed-dark', desc: 'Tamper-evident receipts for observed-dark orbital windows — custody-of-observation records for ISR missions' },
            { label: 'Orbital Reconvergence', href: '/orbital-reconvergence',   desc: 'Cryptographic continuity after comm blackout — orbital re-keying and chain reconvergence with no custody gap' },
          ],
        },
        {
          heading: 'Mission Ops Records',
          items: [
            { label: 'Dark Mission Receipt',       href: '/dark-mission-receipt',       desc: 'Cryptographically sealed receipt for dark-mode mission execution — no plaintext, full chain integrity provable on declassification' },
            { label: 'Mission Coverage Plan',      href: '/mission-coverage-plan',      desc: 'Tamper-evident mission coverage plan binding area, sensor assignment, and authorization — auditable from planning to execution' },
            { label: 'Mission Amendment Receipt',  href: '/mission-amendment-receipt',  desc: 'Every in-flight mission amendment sealed at the moment of authorization — no retroactive changes, full delta history' },
            { label: 'Operator Testimony Receipt', href: '/operator-testimony-receipt', desc: 'Operator assertions sealed as governance receipts — binding testimony with timestamp, identity, and payload hash' },
          ],
        },
        {
          heading: 'Environmental & Process',
          items: [
            { label: 'Pipeline Integrity',    href: '/pipeline-leak-chain',    desc: 'EPPL-CR (GP-#764) — PHMSA 49 CFR 195 acoustic leak + pressure gradient sealed at sensor before SCADA relay — historian tampering is chain-detectable' },
            { label: 'Water Quality Chain',   href: '/water-treatment-chain',  desc: 'EPWQ-CR (GP-#765) — EPA SDWA MCL compliance: dosing and sensor events sealed, Consumer Confidence Report re-derivable without LIMS access' },
            { label: 'Seismic Monitoring',    href: '/seismic-chain',          desc: 'EPSE-CR (GP-#766) — NRC 10 CFR §100.23 near-site seismic: PGA/PGV sealed at geophone before relay, re-derivable by NRC without facility access' },
            { label: 'Process Safety / LOPA', href: '/lopa-process-safety',    desc: 'EPAL-CR (GP-#767) — OSHA PSM + IEC 61511 SIL 2: acoustic leak signature sealed at transducer, PSSR re-derivable without historian export' },
            { label: 'Bridge & Civil',        href: '/bridge-chain',           desc: 'Civil infrastructure governance — sensor readings and inspection events sealed from structure to regulatory submission' },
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
    hint: 'AI Gov^rnd — PCM^RTOS Guardian Posse Leader of Agents. Every action already governed before it runs. Family topology: A watches B, B watches A. Sub-1ms.',
    featured: {
      label: 'AI Gov^rnd',
      sub: 'Leader of Agents · Watcher of Actions · every action already governed before it executes · Family topology · sub-1ms',
      href: '/ai-governer',
      color: '#8B5CF6',
    },
    width: 1080,
    align: 'left',
    columns: [
      // Column 1 — Process entry points
      [
        {
          heading: '① Platform — Start Here',
          items: [
            { label: 'AI Governor Hub',           href: '/ai-governor',              desc: 'Command center — risk register, AI watchdog feed, policy library, governance spine, and compliance posture in one view' },
            { label: 'AI Governer Hub',           href: '/ai-governer',              desc: 'The complete AI governance platform overview — ecosystem coverage, receipt chain, and live SpiderClaw scores' },
            { label: 'AI Governer Deployment',    href: '/ai-governer-deployment',    desc: 'FAM-GDV (GP-#754–#758) — AGSV-CR sovereignty receipt, AGHM-CR health monitoring, AGFC-CR federation, AGRB-CR rollback authority, AGSC-CR succession binding. End-to-end governer lifecycle governance.' },
            { label: 'RTOS Quadradisic Governer',  href: '/aigoverner-rtos',          desc: 'Four-pillar RTOS governance — Task Sovereignty · ISR Integrity · Memory Sovereignty · Temporal Proof' },
            { label: 'GP-RTOS Core',               href: '/gp-rtos',                  desc: 'FAM-GR (GP-#629–#632) — Guardian Posse\'s own RTOS: FreeRTOS MIT + PCM^RTOS governance baked in at kernel level, free across all verticals, SafeRTOS/VxWorks drop-in for certification' },
            { label: 'RTOS-Agnostic AI Gov Wrapper', href: '/rtos-agnostic-wrapper',  desc: 'FAM-AW (GP-#645–#648) — Certify the wrapper, not the kernel. Intercepts every RTOS API call with AWRT-CR receipts. Swap FreeRTOS → SafeRTOS → AIGoverner^RTOS with full audit continuity. More auditable than VxWorks at $19k.' },
            { label: 'Local Training Governance', href: '/local-training-governance', desc: 'FAM-LT (GP-#633–#636) — CRTA-receipt every gradient step: air-gapped fine-tuning with CUI data provenance, checkpoint proofs, and agentic action gate' },
            { label: 'Nucleus Native Codec',       href: '/nucleus-native-codec',      desc: 'FAM-NL (GP-#637–#640) — Real LZ77 compressor in pure TypeScript. Codec-agnostic CRTA wrapper: governs NC2-LZ77 natively, Nucleus when available' },
            { label: 'Nucleus C2 Deployment',      href: '/nucleus-c2-deploy',         desc: 'FAM-C2 (GP-#641–#644) — C2 Link Compression · Session Epochs · Evidence Vault · C2 Sovereignty Declaration. Complete on-prem C2 governance from codec to annual seal' },
            { label: 'Codec Sovereignty',          href: '/codec-sovereignty',         desc: 'FAM-CK (GP-#657–#664) — Governance INSIDE the compression algorithm: Codebook-Keyed CRTA, In-Codec Attestation Gate, Streaming Codebook Lock, Real-Time Drift Detection — impossible for black-box codec competitors' },
            { label: 'AI-Governed Compression',   href: '/ai-governed-compression',   desc: 'FAM-AG (GP-#665–#672) — AI Governer + GP-RTOS close the loop with the compression engine: AGCP parameter selection, RTCA task scheduling, PPAC payload prediction, CGFB feedback from receipts — +35–60% ratio on structured payloads' },
            { label: 'C2 Link Intelligence',       href: '/c2-link-intelligence',       desc: 'FAM-C3 (GP-#673–#680) — AI reads live C2 link conditions before the first packet. LACG link-adaptive params, JAMR jamming receipts, MTCG mission-tier dispatch, CAMA anomaly detection. Jamming is a governance event.' },
            { label: 'On-Prem AI Inference',       href: '/on-prem-ai-inference',       desc: 'FAM-OP (GP-#681–#688) — On-prem AI inference with zero cloud dependency. Model weights hashed before every call (MSRG), 3-state connectivity machine (CGDS), FBIA receipted fallbacks, AIDB decision boundary enforced at GP-RTOS task level.' },
          ],
        },
        {
          heading: '② Governance Patterns',
          items: [
            { label: 'AI Inference Governance',   href: '/ai-inference-governance',  desc: 'Every AI call — input, model version, output, timestamp — sealed immutably in real time' },
            { label: 'Training Data Provenance',  href: '/training-data-chain',      desc: 'Seals data lineage used to train a model — proves what went in, where it came from, and when' },
            { label: 'Model Drift Surveillance',  href: '/model-drift-chain',        desc: 'Continuous behavior monitoring — every drift event receipted before it causes downstream harm' },
            { label: 'Continuous Governance',     href: '/nucleus-continuous-gov',   desc: 'Governance does not stop at deployment — live monitoring with receipted alerts and drift detection' },
            { label: 'Deployment Authorization',  href: '/nucleus-deployment-auth',  desc: 'Every AI deployment authorized and receipted before it goes live — no silent deployments' },
            { label: 'AI Governance Roadmap',     href: '/ai-governance-roadmap',    desc: 'Phased adoption roadmap for AI governance — from first receipt chain to full PCM^RTOS sovereignty, with milestone evidence at each stage' },
          ],
        },
      ],
      // Column 2 — RTOS extension + PQC
      [
        {
          heading: '③ RTOS + Maritime + FIPS',
          items: [
            { label: 'RTOS Safety + Maritime',    href: '/aigoverner-rtos-maritime',     desc: 'SafeRTOS SIL 3 + IACS UR E26/E27 — stack guard · NMEA · VDR · annual class evidence seal' },
            { label: 'FIPS Boundary Closure',     href: '/aigoverner-rtos-fips',         desc: 'FAM-FB (GP-#556–#559) — FIPS 140-3 cryptographic boundary closure for AIGoverner^RTOS: key-ring DRBG, FKRD/FLBR/FCMP/FVMS receipts' },
            { label: 'GPNuclear^RTOS',             href: '/gpnuclear-rtos',               desc: 'Kernel-speed cryptographic receipts on every nuclear sensor reading — 10 CFR 73.54 chain-of-custody at RTOS interrupt level' },
            { label: 'Nuclear Telemetry',         href: '/nuclear-telemetry',            desc: 'Five nuclear tools feeding VeriGate simultaneously — ALARA, dose, and process chain in one view' },
            { label: 'Governance Coherence',      href: '/governance-coherence',         desc: 'Cross-system governance coherence score — proves all domain chains share a consistent root without revealing their contents' },
            { label: 'Precision Evidence Protocol', href: '/precision-evidence-protocol', desc: 'Auditor-ready evidence bundles auto-assembled from raw chain receipts — zero manual collection required' },
            { label: 'AI Governance Evidence',    href: '/ai-governance-evidence',       desc: 'Curated AI governance evidence package — DoD and EU AI Act audit ready' },
            { label: 'Governance Spine',          href: '/governance-spine',             desc: 'The structural spine connecting all domain chains into one unified auditable system' },
          ],
        },
        {
          heading: '④ Deployment & Automation',
          items: [
            { label: 'SpiderClaw™',               href: '/spiderclaw',               desc: 'Local deployment agent — crawls the site, laces governance threads, anchors every RTOS node, seals the web' },
            { label: 'On-Prem + Offline Models',  href: '/on-prem-deploy',           desc: 'SpiderClaw + SpiderClaw fully air-gapped on Linux/macOS/Windows — offline AI models, same receipt chain, no cloud dependency' },
            { label: 'Compliance Console',         href: '/compliance',               desc: 'Unified compliance entry point — 8-framework posture, live OTComply scores, risk register, and quick-access to every compliance sub-system' },
            { label: 'AutoReport & POAM Engine',  href: '/spiderclaw-autoreport',    desc: 'Calculators → receipts → reports → POAM — the full governance automation pipeline with live NIST CA-5 POAM generator' },
            { label: 'Field Topology',            href: '/nucleus-field-topology',    desc: 'Live VPS field deployment — encoder (OtCOMPLY) → decoder (gpcybersecurity.com) → Nucleus, CRTA chain receipts' },
            { label: 'AI Governer Cyber Stack',    href: '/ai-governer-cyber',        desc: 'SpiderClaw VPS³ enforcement · SIEM · compliance posture agent — all four layers live and receipted' },
            { label: 'PCM Level Cybersecurity',    href: '/pcm-cybersecurity',         desc: 'FAM-PCLC (GP-#860–#869) — V2 platform-native framework: Codebooks → Encoder → Nucleus → GP_RTOS → AI Governer. CL-0 → CL-IV stacked receipt chain. GP Cybersecurity intelligence layer at CL-IV.' },
            { label: 'GP Governer × Hive Mind',    href: '/gp-governer-council',       desc: 'FAM-GPGV (GP-#870–#879) — GP Governer councils the 12-agent GP Cybersecurity Hive Mind. GPGV-CR master receipt chains all twelve GPAG-CR verdicts. SSP · SAR · RAR · POA&M · Scans · Controls · Threat · IR · Config · Compliance · Docs · Audit.' },
            { label: 'AI Governance Chain',        href: '/ai-governance-chain',      desc: 'The core governance chain that wraps any AI system with tamper-evident, always-on oversight' },
          ],
        },
        {
          heading: '⑤ Sovereign Hardware & Network',
          items: [
            { label: 'Home Network Setup',          href: '/home-network',               desc: 'Three-step wizard — name your network, pick VLAN zones, deploy. One-click grandma lockdown included' },
            { label: 'Pi Fleet Dashboard',          href: '/pi-fleet',                   desc: 'All your SovereignPi nodes — live heartbeat, posture, and CRTA receipt — in one view' },
            { label: 'SpiderClaw Compliance Hub',   href: '/spiderclaw-compliance',      desc: 'Live compliance chains, vertical training scores, and platform enrollment — every event sealed' },
            { label: 'Sovereign Platform Network',  href: '/sovereign-platform-network', desc: 'FAM-SPN (GP-#1633–#1642) — mesh discovery, 10-receipt enrollment, and SPNHB-CR liveness across all GP platforms' },
            { label: 'SovereignPi Series',          href: '/sovereignpi-series',         desc: 'GP-#1847–#1853 — seven purpose-built Pi nodes: Hub · Harvest · MINT · PenTest · PCM-Signal · PostQuantum · CMMC' },
            { label: 'ARTrails VCG Bridge',          href: '/artrails-bridge',            desc: 'FAM-ARTB (GP-#1974–#1979) — Bidirectional sovereign relay to ARtrails.replit.app: DMAT-CR duck migration attestation, SpiderClaw flight predictions, ML-KEM-768 PQ channel, FLTR-CR GP_RTOS task governance' },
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
    hint: 'Start with the proofs — 110 formal properties proved and runnable — then walk the governance chain',
    featured: {
      label: 'PCM Integration Testbed',
      sub: '110 formal-property proofs — runnable in browser, auditor-ready, live right now',
      href: '/guardianposse-grid/pcm-testbed',
      color: '#00FFC8',
    },
    width: 1080,
    align: 'right',
    columns: [
      // Column 1 — Start here: proofs + demos
      [
        {
          heading: '① Proofs & Demos — Start Here',
          items: [
            { label: 'How Nucleus Works',         href: '/pcm-how-it-works',    desc: 'Plain-English walkthrough from sensor input to signed governance receipt — no jargon' },
            { label: 'Nucleus First Use Case',    href: '/verigate-first-use-case', desc: 'The original Nucleus codec use case — OT edge telemetry to VeriGate receipt, step by step' },
            { label: 'Nucleus C2 Demo',           href: '/pcm-c2',              desc: 'Live command-and-control session — watch data sealed in flight, inspect each receipt' },
            { label: 'Nucleus Field Topology',    href: '/nucleus-field-topology',   desc: 'Field-deployed VPS nodes — live encoder/decoder topology, CRTA receipt chain, VPS install guide' },
            { label: 'RTOS PCM Demo',             href: '/rtospcm',                 desc: 'RTOS-speed PCM encoding under real-time OS constraints — codec running on the RTOS scheduler' },
            { label: 'RTOS SDK',                  href: '/nucleus-rtos-sdk',        desc: 'Integrate Nucleus governance into your own RTOS — SDK docs, integration guide, and live API' },
          ],
        },
        {
          heading: '② Codec & Telemetry',
          items: [
            { label: 'Nucleus Telemetry',         href: '/pcm-telemetry',       desc: 'Telemetry governance — every reading sealed at acquisition, chain visible end to end' },
            { label: 'Live Telemetry Pipeline',   href: '/pipeline',                desc: 'Watch the live governance pipeline processing real data — chains forming right now' },
            { label: 'GCQ Technology',            href: '/nucleus-gcq',             desc: 'Guardian Posse\'s own compression algorithm — the codec that powers the governance chain at RTOS speed' },
            { label: 'Hardware Upgrades',         href: '/pi-upgrades',             desc: 'GPIO-enabled Raspberry Pi nodes purpose-built for the GP sovereign ecosystem — OT field governance, MINT networking, pen testing, and PCM^RTOS telemetry compression' },
          ],
        },
      ],
      // Column 2 — AI governance chain
      [
        {
          heading: '③ AI Governance Chain',
          items: [
            { label: 'LLM Governance',            href: '/nucleus-llm-governance',  desc: 'Every LLM call — input, version, output, authorization — sealed and receipted, always' },
            { label: 'AI Integrity Chain',        href: '/nucleus-ai-integrity',    desc: 'Continuously validates an AI system has not been modified without authorization' },
            { label: 'Human Oversight',           href: '/nucleus-human-oversight', desc: 'Every human intervention in an AI workflow receipted — the human in the loop, documented' },
            { label: 'Model Supply Chain',        href: '/nucleus-supply-chain',    desc: 'Governs AI model supply chain from vendor to deployment — no untraceable models' },
            { label: 'Full Chain Core',           href: '/nucleus-full-chain-core', desc: 'The first layer of comprehensive end-to-end governance evidence — core audit capability' },
          ],
        },
        {
          heading: '④ Readiness & Compliance',
          items: [
            { label: 'Cybersecurity Hub',         href: '/nucleus-cybersecurity',    desc: 'VPS³ · managed compliance · C2 chain governance — full cybersecurity offering in one view' },
            { label: 'CMMC L2 Evidence Hub',      href: '/guardian-qs/cmmc-evidence', desc: '110 CMMC Level 2 practices mapped to live Nucleus evidence — auditor-ready, exportable' },
            { label: 'OT Managed Compliance',     href: '/ot-managed-compliance',    desc: 'Fully managed OT compliance — we run the governance chain, you get the evidence records' },
            { label: 'IRM Governance',            href: '/nucleus-incident-mgmt',    desc: 'Incident response management governance — IR lifecycle sealed from detection to close' },
            { label: 'Nuclear RTOS Bridge',       href: '/nucleus-nuclear-rtos',     desc: 'FAM-NR: five nuclear receipt chains (NRAD/NDOSE/NFSS/NALR/NSCM-CR) — 10 CFR 73.54 · MARSSIM · RG 5.71' },
            { label: 'Nuclear Security Hardening', href: '/nuclear-rtos-security',    desc: 'FAM-NS: HW root-of-trust · post-quantum · anti-replay · dual-party · fail-deadly — 7-layer security stack' },
          ],
        },
      ],
    ],
  },

  // ── 2. VERIGATE ───────────────────────────────────────────────────────────────
  {
    id: 'verigate',
    label: 'VeriGate',
    labelHref: '/verigate-pi-testbed',
    hint: 'The edge verdict machine — every payload stamped VERIFIED, CAVEATED, or REJECTED before any system acts on it',
    featured: {
      label: 'VeriGate Pi Testbed — Live Now',
      sub: 'Two Raspberry Pi field agents posting clean, drift, and replay scenarios — persisted CRTA receipts',
      href: '/verigate-pi-testbed',
      color: '#00E5FF',
    },
    width: 1020,
    align: 'left',
    columns: [
      [
        {
          heading: 'VeriGate Core',
          items: [
            { label: 'Chain Evidence Explorer', href: '/chain-evidence',           desc: 'Browse every CRTA receipt by domain — domain filter chips, verdict breakdown, and per-check drill-down in one view' },
            { label: 'First Use Case',          href: '/verigate-first-use-case', desc: 'The original walkthrough — from raw sensor data to a tamper-evident signed receipt, step by step' },
            { label: 'Receipt Ledger',          href: '/receipts',                desc: 'The live ledger of all governance receipts — every sealed event on a single auditable record' },
            { label: 'Governed Evidence Chain', href: '/governed-evidence-chain', desc: 'FAM-GE (GP-#689–#693) — VeriGate × Nucleus × GP-RTOS × AI Governer unified. VGSC closes the pre-capture window, AECC AI-governs verification rigor, VRTG proves WHEN verification ran, ACAS auto-generates legal briefs on attacks, NGEV requires 4-of-4 governance layers. FRE 901/902 self-authenticating.' },
            { label: 'VeriGate Sovereign Bridge', href: '/verigate-sovereign-bridge', desc: 'FAM-VGS (GP-#1623–#1632) — Blockchain-on-blockchain sovereign composer bridge: Gate A (7-layer structural) + Gate B (6-layer semantic), codewords Ω₁–Ω₄, VGSSD-CR handshake-bound receipt chain' },
            { label: 'Sovereign Platform Network', href: '/sovereign-platform-network', desc: 'FAM-SPN (GP-#1633–#1642) — Receipt-native sovereign mesh: SPNSD-CR embeds VGSSD-CR as meta-meta-chain, cross-site governance with platform-wide CRTA receipts' },
          ],
        },
      ],
      [
        {
          heading: 'VeriGate Verticals',
          items: [
            { label: 'VCG SDK',               href: '/vcg-sdk',                  desc: 'VeriGate Codec Governance SDK — embed the edge gate directly into your codec pipeline' },
          ],
        },
        {
          heading: 'Integration & Readiness',
          items: [
            { label: 'Pi Testbed',             href: '/verigate-pi-testbed',      desc: 'Two simulated Raspberry Pi field agents posting to the cloud Hub — run Clean, Drift, and Replay scenarios with persisted CRTA receipts' },
            { label: 'Virtual Switch Deployment Proof', href: '/virtual-switch-testbed', desc: 'Pi-Monitor inline on a virtual L3 switch — proves non-destructive passthrough via SHA-256 + CRTA chain across Clean, Tamper, and Replay scenarios' },
            { label: 'SDK Compatibility Gate', href: '/rtos-sdk',                 desc: 'Pre-integration audit for RTOS SDKs — portability blockers, CMMC gaps, and a step-by-step path into PCM^RTOS governance' },
            { label: 'Device Key Provisioning',href: '/rtos-sdk#verigate-key',    desc: 'Provision a per-device API key for live VeriGate attestation receipt ingest — one-time secret, C header download' },
          ],
        },
      ],
    ],
  },

  // ── 4. PLATFORM ───────────────────────────────────────────────────────────────
  {
    id: 'platform',
    label: 'Platform',
    hint: 'Announcements, testbeds, compliance readiness, platform specs & ROI calculators',
    width: 1020,
    align: 'right',
    columns: [
      // Column 1
      [
        {
          heading: '🔴 Announcements',
          items: [
            { label: 'Video Codec RTOS — FAM-VCR', href: '/video-codec-announcement', desc: 'Special announcement: 20 new patents for RTOS-speed video encoding and Nucleus compression — data centers, Pi/edge, residential, and orbital laser links (GP-#1723–#1742, GP-NP-64, Aug 3 2026)' },
          ],
        },
        {
          heading: 'Live Testbeds',
          items: [
            { label: 'Visualizer',          href: '/visualizer',       desc: 'Visual graph of how governance chains connect across your infrastructure — see the whole picture' },
          ],
        },
        {
          heading: 'Compliance & Readiness',
          items: [
            { label: 'LWQP Checkpoint',     href: '/lwqp-checkpoint',  desc: 'Lightweight quantum-preparedness checkpoint — a 10-minute readiness self-assessment' },
            { label: 'Security Briefing',   href: '/security-briefing', desc: 'Executive security briefing — the governance chain explained for leadership and program offices' },
            { label: 'FIPS 140-3 Readiness',href: '/fips-readiness',   desc: 'Assess your cryptographic modules against FIPS 140-3 validation requirements before an audit' },
            { label: 'Continuous ATO (cATO)', href: '/continuous-ato',         desc: 'Chain-native continuous authorization — four RMF artifacts auto-generated every epoch, posture oracle updates live, no assessment window' },
            { label: 'Federal ATO Package',   href: '/fed-ato-package',        desc: 'FedRAMP and FISMA authorization package compressed to four hashes + one root — AO-verifiable in seconds, not months of manual assembly' },
            { label: 'Cyber Insurance Evidence', href: '/cyber-insurance',      desc: 'Replace ACORD 800 self-reports with chain receipts — verifiable control evidence for underwriters, continuous drift detection, premium reduction support' },
            { label: 'CMMC C3PAO Evidence',     href: '/cmmc-c3pao',           desc: 'Pre-packaged chain evidence for all 17 CMMC domains — C3PAO assessors verify 110 practices from chain root, no manual evidence collection required' },
            { label: 'ITAR Provenance Chain',   href: '/itar-provenance',      desc: 'Tamper-evident USML technical data custody records — every access, authorization, and export transaction sealed in the chain, DDTC-auditable from root' },
            { label: 'The IP Moat',             href: '/patent-wall',             desc: '890+ inventions across 80+ patent families — the complete Guardian Posse portfolio visualization, filing timeline, and competitive moat analysis' },
            { label: 'SAP / DoD 5205.07',       href: '/special-access-programs',  desc: 'Special Access Program governance evidence under DoD Manual 5205.07' },
            { label: 'SAP Capability Brief',    href: '/sap-capability-brief',     desc: 'Condensed SAP capability brief for program offices and accreditation authorities — chain evidence in one-page format' },
            { label: 'SBIR Capability Brief',   href: '/sbir-capability',          desc: 'SBIR/STTR alignment summary — how Guardian Posse governance evidence supports Phase I/II proposals and DoD topic targeting' },
          ],
        },
      ],
      // Column 2
      [
        {
          heading: 'Secure Communications',
          items: [
            { label: 'PQ Secure Messenger',       href: '/pq-messenger',         desc: 'PGMS-CR (GP-#769) — Guardian Posse™ Secure Messenger: ML-KEM-768 + ML-DSA-65 group messaging for classified environments — cryptographically blind relay, zero-plaintext auditability' },
            { label: 'SC Capabilities Suite',     href: '/secure-comms',         desc: 'FAM-SC + FAM-SC2 (GP-#770–#789) — 20 E2E PQC sovereign comms inventions: file transfer, voice/video, network TLS, PQ PKI, QKD bridge, forward secrecy, multi-session governance, sovereignty declaration' },
            { label: 'PQC Video Streaming',       href: '/pqc-video-stream',     desc: 'FAM-VC (GP-#790–#799) — 10 PQC native-codec video inventions: GP sovereign LZ77 codec + ML-KEM-768/ML-DSA-65; per-segment receipt, GOP seal, frame integrity, adaptive bandwidth, codec keystream, multi-track, telemetry, key rotation, offline playback' },
            { label: 'Messenger Governance Bridge', href: '/pq-messenger-bridge',     desc: 'GP-#769–#799 — 31 patent claims mapped to live messenger features: every FAM-PQM + FAM-SC + FAM-SC2 + FAM-VC receipt connected to the Guardian Posse™ Secure Messenger app feature it governs' },
            { label: '🔴 Secure Meet (Live)',            href: '/secure-meet',              desc: 'GP-#800–#819 · FAM-ML + FAM-MB — All 51 PQC meeting governance patents on one page: ML-KEM-768 link share, participant join, waiting-room, screen share, identity binding, recording consent, breakout rooms, virtual backgrounds, cross-browser PQC attestation, sovereignty declaration' },
          ],
        },
        {
          heading: 'Platform Specs',
          items: [
            { label: 'Nuclear Telemetry',    href: '/nuclear-telemetry',         desc: 'Nuclear facility telemetry governance specification — ALARA, dose, and process chain requirements' },
            { label: 'Optical Lab / Linac',  href: '/linac',                     desc: 'Free-space optical and linear accelerator governance — high-energy physics audit chain' },
            { label: 'Comms Chain Hub',       href: '/comms-chain',               desc: 'FAM-LCC + FAM-SAT + FAM-HRC — 24 inventions closing the communications governance gap in linac, satellite, and humanoid robot domains' },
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
    width: 900,
    align: 'right',
    columns: [
      [
        {
          heading: 'Infrastructure & Energy',
          items: [
            { label: 'Grid ROI Calculator',  href: '/grid-roi-calculator', desc: 'Model avoided incident cost vs governance deployment cost for electric grid operators' },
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
        {
          heading: 'Federal & Defense',
          items: [
            { label: 'ATO ROI Calculator',   href: '/ato-roi-calculator', desc: 'Model manual ATO cost — SSP assembly, 3PAO assessments, POAM management — against chain-native platform cost. Adjust sliders, see live savings and payback period.' },
            { label: 'Pi vs Edge Server ROI', href: '/guardian-qs/pi-roi-calculator', desc: 'Compare Pi cluster, Silicon edge server, and Hybrid deployments — power savings, bandwidth cost, and 3-year TCO using measured Nucleus + AI Governor compression numbers.' },
          ],
        },
      ],
    ],
  },
];

// ─── Header component ─────────────────────────────────────────────────────────
export function Header() {
  const { isSignedIn } = useUser();
  const { openSignIn, openSignUp } = useClerk();
  const { scrollY } = useScroll();
  const [openMenu, setOpenMenu]     = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileExp, setMobileExp]   = useState<string | null>(null);

  function handleProofsClick(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!isSignedIn) {
      e.preventDefault();
      openSignIn();
    }
  }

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
      setPanelPos(prev => ({ ...prev, [menuId]: { top: navRect.bottom + 4, left } }));
    }
    setOpenMenu(menuId);
  }, []);

  // Debounced close — gives the mouse time to travel from the nav button into the panel
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleClose = useCallback(() => {
    closeTimer.current = setTimeout(() => setOpenMenu(null), 150);
  }, []);
  const cancelClose = useCallback(() => {
    if (closeTimer.current) { clearTimeout(closeTimer.current); closeTimer.current = null; }
  }, []);
  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);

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
        style={{ borderBottom }}
      >
        {/* Background layer — absolute, behind content via z-[-1] so it never
            occludes the logo or nav on scroll. overflow-hidden removed because
            dropdowns already escape via portal. */}
        <motion.div
          className="absolute inset-0 pointer-events-none z-[-1]"
          style={{ backgroundColor, backdropFilter }}
          aria-hidden="true"
        />
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="relative z-[1] container mx-auto px-6 flex flex-col">

          {/* ── Utility bar ─────────────────────────────────────────────────── */}
          <div className="hidden md:flex items-center justify-between py-1 border-b border-border/20">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 text-[13px] font-mono text-muted-foreground/60 uppercase tracking-widest transition-colors duration-500">
                <span className="h-1.5 w-1.5 rounded-full animate-pulse shrink-0" style={{ background: currentTick.dot }} />
                <span style={{ color: tickIdx === 0 ? undefined : '#a78bfa' }}>{currentTick.text}</span>
              </div>
              <a
                href="https://aigoverner.com/guardianposse-grid/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-[13px] font-mono font-bold uppercase tracking-widest transition-colors whitespace-nowrap"
                style={{ color: '#8B5CF6' }}
              >
                <ExternalLink className="w-2.5 h-2.5" />
                aigoverner.com
              </a>
            </div>
            <div className="flex items-center gap-1.5">
              <a href="/"    className="px-2.5 py-0.5 rounded border border-primary/30  text-[13px] font-mono font-bold text-primary  hover:bg-primary/10  transition-colors whitespace-nowrap">GUARDIAN QS ↗</a>
              <a href="/kojie-tools/vfd-sizer" className="px-2.5 py-0.5 rounded border border-sky-400/30   text-[13px] font-mono font-bold text-sky-400   hover:bg-sky-400/10   transition-colors whitespace-nowrap">AUTOSPEC ↗</a>
              <a href="/kojie-tools/products"  className="px-2.5 py-0.5 rounded border border-primary/30    text-[13px] font-mono font-bold text-primary   hover:bg-primary/10   transition-colors whitespace-nowrap">PRODUCTS ↗</a>
              <a href="/talent-scout/"   className="px-2.5 py-0.5 rounded border border-amber-400/30 text-[13px] font-mono font-bold text-amber-400 hover:bg-amber-400/10 transition-colors whitespace-nowrap">TALENT SCOUT ↗</a>
              <a href="/guardianposse-grid/pcm-testbed" onClick={handleProofsClick} className="px-2.5 py-0.5 rounded border border-emerald-400/40 text-[13px] font-mono font-bold text-emerald-400 hover:bg-emerald-400/10 transition-colors whitespace-nowrap">PROOFS ↗</a>
              <a href="/guardianposse-grid/get-spiderclaw"  className="px-2.5 py-0.5 rounded border border-green-400/40  text-[13px] font-mono font-bold text-green-400  hover:bg-green-400/10  transition-colors whitespace-nowrap">DOWNLOAD ↗</a>
              <a href="/kojie-tools/"    className="ml-1 px-3 py-0.5 rounded bg-primary text-[13px] font-mono font-bold text-primary-foreground hover:bg-primary/90 transition-colors whitespace-nowrap">Try It →</a>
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
                  onMouseEnter={() => { cancelClose(); openMenuWithPos(menu.id); }}
                  onMouseLeave={scheduleClose}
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
                </div>
              ))}

              <Link href="/team"    className="hover:text-primary transition-colors whitespace-nowrap">Team</Link>
              <Link
                href="/contact"
                className="text-foreground hover:text-primary transition-colors border border-border/70 hover:border-primary/50 px-4 py-1.5 rounded whitespace-nowrap"
              >
                Contact
              </Link>
              {!isSignedIn && (
                <>
                  <button
                    onClick={() => openSignIn({})}
                    className="text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
                  >
                    Sign in
                  </button>
                  <button
                    onClick={() => openSignUp({})}
                    className="bg-primary text-primary-foreground hover:bg-primary/90 transition-colors px-4 py-1.5 rounded font-semibold whitespace-nowrap"
                  >
                    Sign up
                  </button>
                </>
              )}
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

      {/* ── Desktop dropdown portal — rendered at document.body to escape any CSS containment ── */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {(() => {
            const activeMenu = NAV_MENUS.find(m => m.id === openMenu);
            if (!activeMenu) return null;
            const pos = panelPos[activeMenu.id];
            return (
              <motion.div
                key={activeMenu.id}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.15 }}
                className="fixed border border-border bg-background/98 backdrop-blur-sm rounded-xl shadow-[0_12px_40px_-8px_rgba(0,0,0,0.9)] z-[9999] overflow-hidden pcm-panel-bg"
                style={{
                  width: `${activeMenu.width}px`,
                  top:  pos?.top  ?? 88,
                  left: pos?.left ?? 0,
                  maxHeight: 'min(82vh, calc(100vh - 6rem))',
                }}
                onMouseEnter={cancelClose}
                onMouseLeave={scheduleClose}
              >
                {/* Top hint bar */}
                <div className="px-4 pt-2.5 pb-1.5 text-[13px] font-mono uppercase tracking-[0.22em] text-muted-foreground/55 border-b border-border/60 bg-background/98 shrink-0">
                  {activeMenu.hint}
                </div>

                {/* Featured brand strip */}
                {activeMenu.featured && (
                  <Link
                    href={activeMenu.featured.href}
                    onClick={close}
                    className="flex items-center justify-between px-4 py-3 border-b border-border/40 hover:opacity-90 transition-opacity"
                    style={{ background: `${activeMenu.featured.color}14` }}
                  >
                    <div>
                      <div className="text-[14px] font-black font-mono uppercase tracking-[0.18em] leading-none" style={{ color: activeMenu.featured.color }}>
                        {activeMenu.featured.label}
                      </div>
                      <div className="text-[13px] text-muted-foreground/60 mt-1 font-sans normal-case tracking-normal leading-snug max-w-lg">
                        {activeMenu.featured.sub}
                      </div>
                    </div>
                    <div className="ml-4 shrink-0 text-[13px] font-mono font-bold uppercase tracking-widest px-2.5 py-1 rounded border" style={{ color: activeMenu.featured.color, borderColor: `${activeMenu.featured.color}50` }}>
                      Overview →
                    </div>
                  </Link>
                )}

                {/* Column grid — always 3 columns */}
                {(() => {
                  const allSections = activeMenu.columns.flat();
                  const numCols = 3;
                  const total = allSections.length;
                  const base = Math.floor(total / numCols);
                  const extra = total % numCols;
                  let start = 0;
                  const cols3 = Array.from({ length: numCols }, (_, i) => {
                    const count = base + (i < extra ? 1 : 0);
                    const slice = allSections.slice(start, start + count);
                    start += count;
                    return slice;
                  });
                  return (
                    <div
                      className="overflow-y-auto"
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(3, 1fr)',
                        maxHeight: 'calc(82vh - 2.5rem)',
                      }}
                    >
                      {cols3.map((col, ci) => (
                        <div
                          key={ci}
                          className={`p-4 space-y-5 ${ci < numCols - 1 ? 'border-r border-border/25' : ''}`}
                        >
                          {col.map(section => (
                            <div key={section.heading}>
                              <div className="text-[13px] font-mono font-bold uppercase tracking-[0.2em] text-foreground/70 border-b border-border/40 pb-1.5 mb-2">
                                {section.heading}
                              </div>
                              <div className="space-y-0.5">
                                {section.items.map(item => {
                                  const isGuardianQs = item.href.startsWith('/guardian-qs/');
                                  const isCrossArtifact = isGuardianQs || /^\/(autospec|talent-scout|kojie-tools|verified-legal-ai)\//.test(item.href);
                                  const El = isCrossArtifact ? 'a' : Link;
                                  const resolvedHref = isGuardianQs ? item.href.slice('/guardian-qs'.length) : item.href;
                                  return (
                                    <El
                                      key={item.href}
                                      href={resolvedHref}
                                      onClick={close}
                                      className="flex items-start gap-0 px-2 py-1.5 rounded-lg transition-colors hover:bg-primary/8 group"
                                    >
                                      <div className="min-w-0">
                                        <div className="text-[13px] font-mono font-semibold text-white/85 uppercase tracking-widest leading-tight group-hover:text-primary transition-colors">
                                          {item.label}
                                        </div>
                                        <div className="text-[13px] text-muted-foreground/55 mt-0.5 leading-snug normal-case font-sans tracking-normal">
                                          {item.desc}
                                        </div>
                                      </div>
                                    </El>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </motion.div>
            );
          })()}
        </AnimatePresence>,
        document.body
      )}

      {/* ── Mobile full-screen menu ──────────────────────────────────────────── */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed inset-0 z-[100] bg-background flex flex-col overflow-y-auto pcm-panel-bg"
          >
            {/* Header */}
            <div className="container mx-auto px-6 h-16 flex items-center justify-between border-b border-border/50 shrink-0">
              <div>
                <div className="font-bold text-base leading-none tracking-tight">
                  Guardian Posse<span className="text-primary">™</span>
                </div>
                <div className="text-[13px] text-primary uppercase tracking-widest font-mono mt-0.5">VeriGate Platform</div>
              </div>
              <button className="text-foreground hover:text-primary transition-colors p-2" onClick={() => setMobileOpen(false)}>
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Utility links */}
            <div className="border-b border-border/30 px-6 py-2 flex flex-wrap gap-2">
              <a href="/"    className="text-[13px] font-mono font-bold text-primary border border-primary/30 px-2.5 py-1 rounded hover:bg-primary/10 transition-colors">GUARDIAN QS ↗</a>
              <a href="/kojie-tools/vfd-sizer" className="text-[13px] font-mono font-bold text-sky-400 border border-sky-400/30 px-2.5 py-1 rounded hover:bg-sky-400/10 transition-colors">AUTOSPEC ↗</a>
              <a href="/kojie-tools/products"  className="text-[13px] font-mono font-bold text-primary  border border-primary/30  px-2.5 py-1 rounded hover:bg-primary/10  transition-colors">PRODUCTS ↗</a>
              <a href="/talent-scout/"   className="text-[13px] font-mono font-bold text-amber-400 border border-amber-400/30 px-2.5 py-1 rounded hover:bg-amber-400/10 transition-colors">TALENT SCOUT ↗</a>
              <a href="/guardianposse-grid/pcm-testbed" onClick={handleProofsClick} className="text-[13px] font-mono font-bold text-emerald-400 border border-emerald-400/40 px-2.5 py-1 rounded hover:bg-emerald-400/10 transition-colors">PROOFS ↗</a>
              <a href="/guardianposse-grid/get-spiderclaw"  className="text-[13px] font-mono font-bold text-green-400  border border-green-400/40  px-2.5 py-1 rounded hover:bg-green-400/10  transition-colors">DOWNLOAD ↗</a>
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
                              <div className="text-[13px] font-mono font-bold uppercase tracking-widest text-primary/70 mb-2 pb-1 border-b border-border/30">
                                {section.heading}
                              </div>
                              <div className="space-y-1">
                                {section.items.map(item => {
                                  const isGuardianQs = item.href.startsWith('/guardian-qs/');
                                  const isCrossArtifact = isGuardianQs || /^\/(autospec|talent-scout|kojie-tools|verified-legal-ai)\//.test(item.href);
                                  const El = isCrossArtifact ? 'a' : Link;
                                  const resolvedHref = isGuardianQs ? item.href.slice('/guardian-qs'.length) : item.href;
                                  return (
                                    <El
                                      key={item.href}
                                      href={resolvedHref}
                                      onClick={() => setMobileOpen(false)}
                                      className="block px-2 py-1.5 rounded-lg hover:bg-primary/8 transition-colors"
                                    >
                                      <div className="text-[13px] font-mono font-semibold text-white/85 uppercase tracking-widest leading-tight">{item.label}</div>
                                      <div className="text-[13px] text-muted-foreground/55 mt-0.5 leading-snug font-sans normal-case tracking-normal">{item.desc}</div>
                                    </El>
                                  );
                                })}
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
              {!isSignedIn && (
                <div className="flex gap-3">
                  <button
                    onClick={() => { openSignUp({}); setMobileOpen(false); }}
                    className="flex-1 py-3 rounded-xl bg-primary text-primary-foreground font-mono text-sm uppercase tracking-wider hover:bg-primary/90 transition-colors"
                  >
                    Sign up
                  </button>
                  <button
                    onClick={() => { openSignIn({}); setMobileOpen(false); }}
                    className="flex-1 py-3 rounded-xl border border-border font-mono text-sm uppercase tracking-wider hover:text-primary hover:border-primary/50 transition-colors"
                  >
                    Sign in
                  </button>
                </div>
              )}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
