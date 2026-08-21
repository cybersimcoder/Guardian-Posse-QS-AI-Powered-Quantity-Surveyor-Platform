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

// ─── Menu data ────────────────────────────────────────────────────────────────
// Philosophy: Regulations → Compliance → Action.
// Nav is clean. Every page is reachable but only actionable items surface here.
// ──────────────────────────────────────────────────────────────────────────────
const NAV_MENUS: NavMenu[] = [

  // ── 1. REGULATIONS ──────────────────────────────────────────────────────────
  // What frameworks apply to you. Regulations drive compliance; compliance
  // drives actionable pages and calculators.
  {
    id: 'regulations',
    label: 'Regulations',
    hint: 'Know what applies — regulations drive compliance, compliance drives action',
    featured: {
      label: 'Compliance Hub',
      sub: '10 frameworks, live posture scores, GP receipt chain — start here',
      href: '/compliance-hub',
      color: '#00E5FF',
    },
    width: 860,
    align: 'left',
    columns: [
      [
        {
          heading: 'Federal & Defense',
          items: [
            { label: 'CMMC L1 Readiness',       href: '/cmmc-l1-readiness',          desc: 'DFARS-covered contractors — 17 practices, SPRS score, SpiderClaw auto-monitors 12, evidence pack generated automatically' },
            { label: 'CMMC L2 Evidence Hub',     href: '/guardian-qs/cmmc-evidence',  desc: '110 practices mapped to live evidence — auditor-ready, exportable' },
            { label: 'FedRAMP / FISMA ATO',      href: '/fed-ato-package',            desc: 'Authorization package compressed to four hashes — AO-verifiable in seconds, not months of manual assembly' },
            { label: 'Continuous ATO (cATO)',    href: '/continuous-ato',             desc: 'Four RMF artifacts auto-generated every epoch — posture oracle updates live, no assessment window' },
            { label: 'ITAR Provenance',          href: '/itar-provenance',            desc: 'USML technical data custody — every access, authorization, and export transaction sealed, DDTC-auditable' },
            { label: 'SAP / DoD 5205.07',        href: '/special-access-programs',   desc: 'Special Access Program governance evidence under DoD Manual 5205.07' },
          ],
        },
        {
          heading: 'Enterprise Frameworks',
          items: [
            { label: 'SOC 2 Type II',            href: '/soc2-readiness',             desc: 'All 5 Trust Service Criteria — SpiderClaw auto-monitors 20 controls, SpiderClaw feeds gaps to POAM' },
            { label: 'FIPS 140-3 Readiness',     href: '/fips-readiness',             desc: 'Cryptographic module assessment before your next audit' },
            { label: 'NIST SP 800-171',          href: '/cmmc-l1-readiness',          desc: 'CUI protection baseline — 110 controls, self-assessment evidence chain' },
            { label: 'Cyber Insurance Evidence', href: '/cyber-insurance',            desc: 'Replace ACORD 800 self-reports with chain receipts — verifiable evidence for underwriters' },
            { label: 'Policy Library',           href: '/policy-library',             desc: 'GP-POL-001–010 — 10 active security policies covering CUI, access, incident response, and air-gap deployment' },
          ],
        },
      ],
      [
        {
          heading: 'Critical Infrastructure',
          items: [
            { label: 'NIST CSF 2.0',             href: '/compliance-hub',             desc: 'Five Functions, live posture score, GP receipt chain — SP 800-53 mapped' },
            { label: 'NERC CIP',                 href: '/nucleus-nuclear-rtos',       desc: 'Bulk electric reliability — control system evidence chain, real-time sealed receipts' },
            { label: 'IEC 62443 (OT / ICS)',     href: '/ot-compliance-l2',           desc: 'Industrial control system compliance — Purdue Level 2, zone isolation and segmentation receipts' },
            { label: 'IT/OT Bridge',             href: '/it-ot-bridge',              desc: 'Governance bridge between IT and OT networks — sealed handoff receipts at every boundary crossing' },
          ],
        },
        {
          heading: 'Nuclear & Energy',
          items: [
            { label: '10 CFR 73.54 Nuclear',     href: '/gpnuclear-rtos',             desc: 'NRC cybersecurity — kernel-speed CRTA receipts on every nuclear sensor reading at RTOS interrupt level' },
            { label: 'ALARA Dose Compliance',    href: '/alara-dose-chain',           desc: 'Dose minimization governance — every exposure event sealed and chained for regulator review' },
            { label: 'MARSSIM / D&D Evidence',  href: '/lifecycle-evidence-spine',   desc: 'Every decommissioning phase chained from field survey to NRC submission — MARSSIM-compliant' },
            { label: 'AI Governance Evidence',   href: '/ai-governance-evidence',     desc: 'AI-specific governance package — ready for DoD and EU AI Act compliance review' },
          ],
        },
      ],
    ],
  },

  // ── 2. COMPLIANCE ───────────────────────────────────────────────────────────
  // Your live posture right now — what's covered, what's missing, what to do next.
  {
    id: 'compliance',
    label: 'Compliance',
    hint: 'Your live posture — covered, missing, and what to do next',
    featured: {
      label: 'Compliance Console',
      sub: 'Unified 8-framework posture, live scores, risk register, quick actions',
      href: '/compliance',
      color: '#8B5CF6',
    },
    width: 860,
    align: 'left',
    columns: [
      [
        {
          heading: 'Live Posture',
          items: [
            { label: 'Compliance Console',      href: '/compliance',                desc: 'Unified entry point — 8-framework posture, live OTComply scores, risk register, quick-access to every sub-system' },
            { label: 'Compliance Posture Hub',  href: '/compliance-hub',            desc: '10-framework dashboard — SOC 2, CMMC, NIST CSF, ISO 27001, FedRAMP, NERC CIP, DOE C2M2, and more' },
            { label: 'AI Risk Register',        href: '/risk-register',             desc: 'Every AI risk assigned, scored, and monitored — ISO 42001 · NIST AI RMF · EU AI Act Art. 9' },
            { label: 'Security Briefing',       href: '/security-briefing',         desc: 'Executive-level governance brief — the chain explained for leadership and program offices' },
          ],
        },
        {
          heading: 'Evidence & Audit',
          items: [
            { label: 'Full Chain Audit',        href: '/full-chain-audit',          desc: 'End-to-end evidence across all domains — the governance root that ties every chain together, auditor-ready' },
            { label: 'Chain Evidence Explorer', href: '/chain-evidence',            desc: 'Browse every CRTA receipt by domain — verdict breakdown and per-check drill-down in one view' },
            { label: 'CMMC C3PAO Evidence',     href: '/cmmc-c3pao',                desc: 'Pre-packaged chain evidence for all 17 CMMC domains — C3PAO assessors verify 110 practices from chain root' },
            { label: 'Accreditation Matrix',    href: '/accreditation',             desc: 'CMMC · FedRAMP · NERC CIP · sector-specific — full accreditation evidence in one place' },
          ],
        },
      ],
      [
        {
          heading: 'Automation',
          items: [
            { label: 'SpiderClaw™',              href: '/spiderclaw',                desc: 'Local compliance agent — crawls your site, laces governance threads, seals every RTOS node automatically' },
            { label: 'AutoReport & POAM Engine', href: '/spiderclaw-autoreport',     desc: 'Calculators → receipts → reports → POAM — the full governance automation pipeline with live NIST CA-5 POAM generator' },
            { label: 'ZeroClaw Compliance',      href: '/zeroclaw',                  desc: 'SpiderClaw C2 chain — cybersecurity kill-chain evidence sealed before an adversary can rewrite it, live and running' },
            { label: 'Offline Compliance Chain', href: '/offline-compliance-chain',  desc: 'CMMC posture 69→~96/110 with 8 CRTA-bound receipt families — no internet dependency' },
          ],
        },
        {
          heading: 'Vertical Compliance',
          items: [
            { label: 'Nuclear Ops Hub',          href: '/nuclear-ops',               desc: 'Command center — live telemetry, ALARA dose, RTOS posture, NRC regulatory coverage in one view' },
            { label: 'OT Managed Compliance',    href: '/ot-managed-compliance',     desc: 'Fully managed OT compliance — we run the governance chain, you get the evidence records' },
            { label: 'Maritime Compliance',      href: '/maritime-chain',            desc: 'MARPOL oil discharge governance and AIS track integrity — overboard events sealed and trackable' },
            { label: 'Offline Compliance Chain', href: '/offline-compliance-chain',  desc: 'Air-gapped CMMC compliance — receipts sealed locally, uploaded in bulk on reconnect' },
          ],
        },
        {
          heading: 'PQC Secure Comms',
          items: [
            { label: 'Secure Comms Hub',         href: '/secure-comms',                    desc: '111 post-quantum sovereign comms inventions across 12 families — ML-KEM-768 + ML-DSA-65, CRTA receipt chain on every session' },
            { label: 'PQ Messenger',             href: '/pq-messenger',                    desc: 'ML-KEM-768 key encapsulation + ML-DSA-65 signing — every message and session governed with CRTA receipts' },
            { label: 'PQC Video Stream',         href: '/pqc-video-stream',                desc: 'Native codec video segments sealed per-frame — GOP preamble, frame integrity, and adaptive bandwidth receipts' },
            { label: 'Sovereign Messenger',      href: '/sovereign-messenger-service',     desc: 'Air-gap-capable store-and-forward relay — VeriGate thread seal, C2 link bridge, and identity continuity receipts' },
            { label: 'SecureMeet Rooms',         href: '/secure-meet',                     desc: 'VeriGate-sealed meeting rooms — PQ key exchange at session start, CRTA receipt on every participant join and leave event' },
            { label: 'PQC Manifest',             href: '/pqc-manifest',                    desc: 'Full inventory of post-quantum primitives deployed — ML-KEM-768, ML-DSA-65, CNSA 2.0 migration status per endpoint' },
          ],
        },
      ],
    ],
  },

  // ── 3. TOOLS ────────────────────────────────────────────────────────────────
  // Calculators, ROI models, and live testbeds. Every calculator has a blog
  // post explaining which regulation drives it and how the math works.
  {
    id: 'tools',
    label: 'Tools',
    hint: 'Model your ROI, run readiness assessments, and test live — before you commit',
    featured: {
      label: 'ATO ROI Calculator',
      sub: 'Model manual ATO cost vs chain-native — live sliders, instant payback period',
      href: '/ato-roi-calculator',
      color: '#00FFC8',
    },
    width: 820,
    align: 'left',
    columns: [
      [
        {
          heading: 'ROI Calculators',
          items: [
            { label: 'ATO ROI Calculator',      href: '/ato-roi-calculator',        desc: 'Model manual ATO cost — SSP assembly, 3PAO assessments, POAM management — against chain-native platform cost' },
            { label: 'Pi vs Edge Server ROI',   href: '/guardian-qs/pi-roi-calculator', desc: 'Pi cluster vs Silicon edge server vs Hybrid — power, bandwidth, 3-year TCO with measured Nucleus numbers' },
            { label: 'Grid ROI Calculator',     href: '/grid-roi-calculator',       desc: 'Model avoided incident cost vs governance deployment cost for electric grid operators' },
            { label: 'Nuclear Ops ROI',         href: '/roi-nuclear',               desc: 'Regulatory cost avoidance and audit liability reduction for nuclear facility operators' },
            { label: 'PCM^bot ROI',             href: '/pcm-bot-roi',               desc: 'Governance return for robotics programs — model evidence value across your fleet' },
          ],
        },
        {
          heading: 'Readiness Assessments',
          items: [
            { label: 'LWQP Checkpoint',         href: '/lwqp-checkpoint',           desc: '10-minute quantum-preparedness self-assessment — know your PQC readiness before your next audit' },
            { label: 'FIPS 140-3 Readiness',    href: '/fips-readiness',            desc: 'Cryptographic module readiness against FIPS 140-3 validation requirements' },
            { label: 'RTOS SDK Gate',           href: '/rtos-sdk',                  desc: 'Pre-integration audit — portability blockers, CMMC gaps, step-by-step path into PCM^RTOS governance' },
          ],
        },
      ],
      [
        {
          heading: 'Live Testbeds',
          items: [
            { label: 'PCM Integration Testbed', href: '/pcm-testbed',               desc: '110 formal-property proofs — runnable in browser, auditor-ready, live right now' },
            { label: 'VeriGate Pi Testbed',     href: '/verigate-pi-testbed',       desc: 'Two simulated Pi field agents — Clean, Drift, and Replay scenarios with persisted CRTA receipts' },
            { label: 'Virtual Switch Proof',    href: '/virtual-switch-testbed',    desc: 'Pi-Monitor inline on virtual L3 switch — SHA-256 + CRTA chain across Clean, Tamper, and Replay scenarios' },
            { label: 'Visualizer',              href: '/visualizer',                desc: 'Live graph of governance chains across your infrastructure — see the whole picture at once' },
          ],
        },
        {
          heading: 'Vertical ROI',
          items: [
            { label: 'Automotive / ADAS',       href: '/roi-automotive',            desc: 'Recall avoidance and liability reduction for AV and ADAS programs' },
            { label: 'Space / SpaceRTOS',       href: '/roi-space',                 desc: 'Mission governance ROI — satellite, launch, and orbital operations' },
            { label: 'Subsea / ROV',            href: '/roi-subsea',                desc: 'Incident evidence value and insurance cost modeling for subsea and ROV operators' },
          ],
        },
      ],
    ],
  },

  // ── 4. PI FLEET ─────────────────────────────────────────────────────────────
  // Sovereign hardware. Plug in, connect, it just works.
  // Hub online + Pi's online = everything sealed automatically. No CLI needed.
  {
    id: 'pi',
    label: 'Pi Fleet',
    hint: 'Plug in, connect — your Pi fleet just works',
    featured: {
      label: 'Pi Fleet Dashboard',
      sub: 'All your nodes — live heartbeat, posture, receipt — one view, no commands needed',
      href: '/pi-fleet',
      color: '#10B981',
    },
    width: 700,
    align: 'right',
    columns: [
      [
        {
          heading: 'Get Up and Running',
          items: [
            { label: 'InstallerPi Enclave',       href: '/installer-pi',              desc: 'Bootstrap any Pi fleet — Nucleus SDK + Platform Hub + GP OS Stack, CRTA-signed and deployed in one launch' },
            { label: 'Crossover Live Demo',      href: '/pi-fleet',                  desc: 'MacBook Hub (10.0.0.2) ↔ SovereignPi (10.0.0.1) — plug in the crossover cable and watch telemetry appear live' },
            { label: 'DOE Convention Demo',      href: '/doe-demo',                  desc: '8 Pi nodes · power/water/air telemetry · FEMP calculators · CRTA receipt chain — live scripted demo' },
            { label: 'Pi Fleet Dashboard',      href: '/pi-fleet',                  desc: 'All your SovereignPi nodes — live status, heartbeat, and governance receipt in one view' },
            { label: 'Home Network Setup',      href: '/home-network',              desc: 'Three steps — name your network, pick zones, deploy. One-click setup, no commands required.' },
            { label: 'SovereignPi Hardware',    href: '/sovereignpi-series',        desc: 'Seven purpose-built Pi types — Hub · Harvest · MINT · PenTest · PCM-Signal · PostQuantum · CMMC' },
            { label: 'Personal Hub Networking', href: '/personal-hub-networking',   desc: '10 inventions — WireGuard attestation · PQ tunnels · firewall witness · packet sovereignty · hardware identity lock' },
          ],
        },
      ],
      [
        {
          heading: 'Advanced',
          items: [
            { label: 'Sovereign Platform Mesh', href: '/sovereign-platform-network', desc: 'Fleet mesh discovery, 10-receipt enrollment, SPNHB-CR liveness across all GP platforms' },
            { label: 'VeriGate Pi Testbed',     href: '/verigate-pi-testbed',       desc: 'Run Clean, Drift, and Replay scenarios — persisted CRTA receipts, no physical Pi needed' },
            { label: 'SpiderClaw Compliance',   href: '/spiderclaw-compliance',     desc: 'Live compliance chains, vertical training scores, and platform enrollment — every event sealed' },
          ],
        },
      ],
    ],
  },

  // ── 5. NUCLEUS^RTOS ─────────────────────────────────────────────────────────
  // Codec-native governance. Sub-1ms receipts from sensor to cloud.
  // Actionable pages only — briefing pages are reachable via URL, not in the nav.
  {
    id: 'nucleus',
    label: 'Nucleus',
    sup: 'RTOS',
    hint: 'Sub-1ms codec receipts — from sensor to cloud, governed at RTOS speed',
    featured: {
      label: 'PCM Integration Testbed',
      sub: '110 formal proofs — runnable in browser right now, auditor-ready',
      href: '/pcm-testbed',
      color: '#00FFC8',
    },
    width: 720,
    align: 'right',
    columns: [
      [
        {
          heading: 'Start Here',
          items: [
            { label: 'How Nucleus Works',       href: '/pcm-how-it-works',          desc: 'Plain-English walkthrough — sensor input to signed governance receipt, no jargon' },
            { label: 'PCM Integration Testbed', href: '/pcm-testbed',               desc: '110 formal-property proofs runnable in browser — auditor-ready, live right now' },
            { label: 'Live Telemetry Pipeline', href: '/pipeline',                  desc: 'Watch governance chains forming on real data in real time' },
            { label: 'Nucleus Telemetry',       href: '/pcm-telemetry',             desc: 'Telemetry governance — every reading sealed at acquisition, chain visible end to end' },
          ],
        },
      ],
      [
        {
          heading: 'Build With It',
          items: [
            { label: 'RTOS SDK',                href: '/nucleus-rtos-sdk',          desc: 'Integrate Nucleus governance into your own RTOS — SDK docs, integration guide, and live API' },
            { label: 'GCQ Technology',          href: '/nucleus-gcq',               desc: 'Guardian Posse compression algorithm — the codec powering the governance chain at RTOS speed' },
            { label: 'Cybersecurity Hub',       href: '/nucleus-cybersecurity',     desc: 'VPS³ · managed compliance · C2 chain governance — full cybersecurity offering in one view' },
            { label: 'GP-RTOS Core',            href: '/gp-rtos',                   desc: 'Free open RTOS with PCM governance baked in — SafeRTOS/VxWorks drop-in for certification' },
          ],
        },
      ],
    ],
  },

  // ── PLACEHOLDER — old Chains id kept for nav data compatibility ──────────────
  // The Chains, Verticals, AI Governer, VeriGate, Platform, and ROI tabs have
  // been replaced by the five tabs above. Individual pages remain reachable
  // at their existing URLs. Nothing was deleted — just removed from nav.
  // ──────────────────────────────────────────────────────────────────────────────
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
    { dot: '#8B5CF6', text: 'CRTA — why was this authorized at execution?' },
    { dot: '#8B5CF6', text: 'AGCS v1 · FIPS 140-3 Key Issuance' },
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
