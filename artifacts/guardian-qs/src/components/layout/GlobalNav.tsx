/**
 * GlobalNav — full top navigation replacing both TopNav and Sidebar.
 *
 * Layout:  [GP logo]  [nav dropdowns…]  flex-1  [user controls]
 * Dropdowns use fixed-position panels anchored below each trigger button,
 * so they always render above the VerificationBar.
 * No calculator entries — those live at /calc/* via CalcPinButton.
 *
 * Overflow behaviour: a ResizeObserver watches the nav-items container. When
 * the rightmost menus would overflow, they are collapsed into a "More →"
 * button whose dropdown lists all hidden menu items grouped by menu label.
 */

import { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard, ChevronDown, CalendarCheck, Brain, Briefcase,
  Hammer, Cpu, Download, FileText, CalendarDays, NotebookPen,
  ShieldCheck, ShieldAlert, Radio, Zap, Package, Activity,
  Shield, Database, Lock, Network, BookOpen, Key, GitMerge,
  Layers, Globe, BatteryCharging, Monitor, Siren, Landmark,
  Home, Heart, RefreshCw, Crosshair, Star, FlaskConical,
  Sparkles, Scale, Settings, Inbox, Users, LogOut, CreditCard,
  UserCircle2, Menu, X, ArrowRight, Radiation, Navigation,
  EyeOff, Signal, FileCheck2, ClipboardList, AlertTriangle,
  Building2, Code2, ArrowRightLeft, Hash, Swords, DollarSign,
  MoreHorizontal, Usb, Bot, Video, ClipboardCheck, TestTube2,
} from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { isAdminEmail } from "@workspace/admin-emails";
import { hubConnected, exchangeHubToken } from "@/lib/hubToken";
import { useUser } from "@clerk/react";
import { isOfflineMode } from "@/lib/authContext";
import { PcmCellGrid } from "@/components/branding/PcmCellGrid";
import { resolveHubUrl, isOfflineHub } from "@/lib/hubUrl";
import { getApiBase } from "@/lib/api";

interface NavItem  { name: string; path: string; icon: React.ElementType; external?: boolean }
interface NavGroup { label: string; items: NavItem[] }
interface DropdownMenuDef {
  key: string;
  label: string;
  icon?: React.ElementType;
  groups: NavGroup[];
  twoCol?: boolean;
}

// ── Menu definitions ─────────────────────────────────────────────────────────

const SCHEDULES_MENU: DropdownMenuDef = {
  key: "schedules",
  label: "Project Management",
  icon: Briefcase,
  twoCol: true,
  groups: [
    {
      label: "Command Center",
      items: [
        { name: "PM & Controls Hub",       path: "/project-controls-hub", icon: Layers },
        { name: "BFS Partner Capstone",    path: "/bfs-partner-capstone", icon: Building2 },
        { name: "Forward Plan Engine",     path: "/forward-plan-engine/", icon: Layers, external: true },
        { name: "Program Dashboard",       path: "/program",              icon: Briefcase },
        { name: "Project Calendar",        path: "/calendar",             icon: CalendarDays },
        { name: "Project Data Hub",        path: "/project-data-hub",     icon: Database },
      ],
    },
    {
      label: "Schedule Controls",
      items: [
        { name: "Upload Schedule",         path: "/schedule-snapshot",    icon: CalendarCheck },
        { name: "Site Intelligence Brief", path: "/site-intelligence",    icon: Brain },
        { name: "Knowledge Graph",         path: "/knowledge-graph",      icon: Network },
        { name: "Baselines",               path: "/baselines",             icon: GitMerge },
        { name: "Baseline Compare",        path: "/baseline-compare",      icon: ArrowRightLeft },
        { name: "Regulation Assistant",    path: "/reg-assist",           icon: FileText },
      ],
    },
    {
      label: "Cost & Risk",
      items: [
        { name: "Spend Forensics",         path: "/contractor-forensics", icon: DollarSign },
        { name: "AI Risk Register",        path: "/ai-risk-register",     icon: AlertTriangle },
        { name: "Doc Intelligence",        path: "/doc-intelligence",     icon: Brain },
        { name: "ADAMS Search",            path: "/adams-search",         icon: Database },
        { name: "Zapier Evidence Bridge",  path: "/zapier-evidence",      icon: Zap },
        { name: "Command Log",             path: "/command-log",          icon: NotebookPen },
      ],
    },
  ],
};


const NUCLEAR_MENU: DropdownMenuDef = {
  key: "nuclear",
  label: "Nuclear",
  icon: Radiation,
  twoCol: true,
  groups: [
    {
      label: "Licensing & Termination",
      items: [
        { name: "PSDAR Builder",             path: "/psdar-builder",               icon: FileText },
        { name: "LTP Builder",               path: "/ltp-builder",                 icon: ClipboardList },
        { name: "Funding Plan",              path: "/funding-plan",                icon: Landmark },
        { name: "LT Checklist",             path: "/lt-checklist",                icon: FileCheck2 },
        { name: "Certifications 5082",       path: "/certifications-5082",         icon: ShieldCheck },
        { name: "License Termination Rpt",   path: "/license-termination-report",  icon: FileText },
        { name: "License Amendment Req",     path: "/license-amendment-request",   icon: FileText },
        { name: "PSDAR Annual Update",       path: "/psdar-annual-update",         icon: RefreshCw },
      ],
    },
    {
      label: "Field Compliance",
      items: [
        { name: "NRC Compliance Review",     path: "/nrc-compliance-review",       icon: ShieldCheck },
        { name: "Occupational Dose",         path: "/occupational-dose",           icon: Radiation },
        { name: "Project Data Hub",          path: "/project-data-hub",            icon: Database },
        { name: "ADAMS Search",              path: "/adams-search",                icon: BookOpen },
        { name: "Spend Forensics",           path: "/contractor-forensics",        icon: DollarSign },
        { name: "Doc Intelligence",          path: "/doc-intelligence",            icon: Brain },
      ],
    },
    {
      label: "Health Physics Calculators",
      items: [
        { name: "DAC Calculator",            path: "/calc/dac-calculator",                   icon: Radiation },
        { name: "Air Sample Calculator",     path: "/calc/air-sample-calculator",            icon: Activity },
        { name: "Dose Rate & Stay Time",     path: "/calc/dose-rate-stay-time",              icon: Zap },
        { name: "Smear Analysis",            path: "/calc/smear-analysis-calculator",        icon: FlaskConical },
        { name: "RWP Builder",               path: "/calc/rwp-builder",                      icon: ClipboardList },
        { name: "ALARA Calculator",          path: "/calc/alara-calculator",                 icon: ShieldAlert },
        { name: "Contamination Mapper",      path: "/calc/contamination-mapper",             icon: Globe },
        { name: "Respiratory Protection",    path: "/calc/respiratory-protection-advisor",   icon: Shield },
        { name: "Scan Planner",              path: "/calc/scan-planner",                     icon: Crosshair },
        { name: "Occupational Dose Ledger",  path: "/calc/occupational-dose-ledger",         icon: Star },
      ],
    },
    {
      label: "Additional Tools",
      items: [
        { name: "All Nuclear Calculators",   path: "/kojie-tools/",                          icon: Star,      external: true },
        { name: "MARSSIM Software",          path: "/calc/marssim-software",                 icon: BookOpen },
        { name: "Hotspot Evaluator",         path: "/calc/hotspot-evaluator",                icon: AlertTriangle },
        { name: "Smear / Swipe Rollup",      path: "/calc/smear-rollup",                     icon: Layers },
        { name: "Sum of Fractions",          path: "/calc/sum-of-fractions",                 icon: Hash },
        { name: "MDA Calculator",            path: "/calc/mda-calculator",                   icon: Monitor },
      ],
    },
  ],
};

// ── Cluster Control Center — online/offline monitoring & reporting hub ────────
// Hub Setup → Sovereign Chain (5 layers in order) → Pi Fleet
const DEPLOY_MENU: DropdownMenuDef = {
  key: "deploy",
  label: "Cluster Control Center",
  icon: Package,
  twoCol: true,
  groups: [
    {
      label: "① Security Setup — complete in order",
      items: [
        { name: "1 · Verify Pi Identity",        path: "/pi-identity-attestation",  icon: ShieldCheck },
        { name: "2 · Issue Access Tokens",        path: "/hub-token-authority",       icon: Key },
        { name: "3 · Encrypt Fleet Commands",     path: "/fleet-command-crypto",      icon: Lock },
        { name: "4 · Control Pi Network",         path: "/hub-network-control",       icon: Network },
        { name: "5 · Rotate Encryption Keys",     path: "/pq-key-rotation",           icon: RefreshCw },
      ],
    },
    {
      label: "Hub Management",
      items: [
        { name: "Hub Overview",               path: "/sovereign-hub",             icon: Layers },
        { name: "Vulnerability Tracking",     path: "/sovereign-vulnerability",   icon: ShieldAlert },
        { name: "Configuration Baseline",     path: "/sovereign-config",          icon: FileCheck2 },
        { name: "Initial Hub Setup",          path: "/hub-provision-panel",       icon: Cpu },
        { name: "Hub Readiness Checklist",    path: "/mac-hub-readiness",         icon: Cpu },
        { name: "Mission Ops Center",         path: "/mac-hub-moc",               icon: Signal },
        { name: "Edge Node Setup",            path: "/c2edge-hub",                icon: Signal },
        { name: "Downloads & Installers",     path: "/downloads",                 icon: Download },
      ],
    },
    {
      label: "Governance",
      items: [
        { name: "Governance Council",   path: "/govrnd-council",            icon: Users },
        { name: "Hive Mind",            path: "/govrnd-hive-mind",          icon: Brain },
        { name: "Cross-Chain",          path: "/govrnd-cross-chain",        icon: GitMerge },
        { name: "Zapier Evidence",      path: "/zapier-evidence",           icon: Zap },
      ],
    },
    {
      label: "Pi Device Management",
      items: [
        { name: "Hub Automations",         path: "/hub-automations",           icon: Zap },
        { name: "Add a New Pi",           path: "/pi-crossover-provision",    icon: Network },
        { name: "SovereignPi Demo",       path: "/sovereign-pi-demo",         icon: Activity },
        { name: "Offline / Air-Gap Ops",  path: "/spiderclaw-offline-ops",    icon: EyeOff },
        { name: "Pi ROI Calculator",      path: "/pi-roi-calculator",         icon: Activity },
        { name: "Live Demo Dashboard",    path: "/demo-live",                 icon: Activity },
      ],
    },
  ],
};

// ── Robot Governance — installation process + post-install operations ─────────
// One path for a governed robot deployment: install → verify → evidence → monitor.
const ROBOT_GOVERNANCE_MENU: DropdownMenuDef = {
  key: "robot-governance",
  label: "Robot Governance",
  icon: Bot,
  twoCol: true,
  groups: [
    {
      label: "① Prepare & Install — complete in order",
      items: [
        { name: "Robot Governance Overview", path: "/guardianposse-grid/pcm-bot",              icon: Bot,            external: true },
        { name: "1 · Download Governance SDK", path: "/sdk-console",                           icon: Download },
        { name: "2 · Install Encoder / Decoder", path: "/guardianposse-grid/nucleus-native-codec", icon: Cpu,          external: true },
        { name: "3 · Configure Codebook",      path: "/codebook-sovereignty",                   icon: BookOpen },
        { name: "4 · Validate RTOS Target",    path: "/guardianposse-grid/rtos-sdk",            icon: ClipboardCheck, external: true },
      ],
    },
    {
      label: "② Verify Installation",
      items: [
        { name: "VeriGate Receipt Bridge", path: "/verigate-sovereign-bridge",             icon: GitMerge },
        { name: "Receipt Ledger",         path: "/guardianposse-grid/receipts",            icon: FileCheck2, external: true },
        { name: "VeriGate Pi Testbed",    path: "/guardianposse-grid/verigate-pi-testbed", icon: TestTube2,  external: true },
        { name: "Installation Testbed",   path: "/guardianposse-grid/pcm-testbed",         icon: ClipboardCheck, external: true },
      ],
    },
    {
      label: "③ Evidence & Logs",
      items: [
        { name: "Gather Installation Logs", path: "/log-agg",             icon: FileText },
        { name: "VeriGate Receipt Ledger",  path: "/guardianposse-grid/receipts", icon: FileCheck2, external: true },
        { name: "Evidence Packages",       path: "/evidence-packages",    icon: Package },
        { name: "SIEM Receipt Bridge",     path: "/siem-bridge",          icon: Zap },
      ],
    },
    {
      label: "④ Post-Install Monitoring",
      items: [
        { name: "Fleet Live",              path: "/fleet-live",          icon: Activity },
        { name: "Live Pi Health",          path: "/pi-telemetry",        icon: Signal },
        { name: "Fleet Command Center",    path: "/fleet-ops-panel",     icon: Signal },
        { name: "Threat Monitoring",       path: "/sovereign-threat",    icon: AlertTriangle },
        { name: "Compliance Posture",      path: "/cpm-dashboard",       icon: ShieldCheck },
        { name: "Security Operations",     path: "/soc-dashboard",       icon: Monitor },
      ],
    },
  ],
};

// ── Secure Comms — configure crypto posture, then call, message, and verify ────
const SECURE_COMMS_MENU: DropdownMenuDef = {
  key: "secure-comms",
  label: "Secure Comms",
  icon: Video,
  groups: [
    {
      label: "① Configure PQC Posture",
      items: [
        { name: "PQC Inventory Scanner",    path: "/calc/pqc-inventory",            icon: Lock },
        { name: "PQC Migration Roadmap",    path: "/calc/pqc-migration-roadmap",    icon: ArrowRightLeft },
        { name: "PQC Bandwidth Estimator",  path: "/calc/pqc-bandwidth",            icon: Activity },
        { name: "PQC Suite Recommender",    path: "/calc/pqc-suite-recommender",    icon: Sparkles },
        { name: "KAT Verifier (PQC)",       path: "/calc/kat-verifier",             icon: ShieldCheck },
        { name: "HNDL Adversary Cost",      path: "/calc/hndl-adversary-cost",      icon: Shield },
        { name: "Crypto Agility Scorecard", path: "/calc/crypto-agility-scorecard", icon: FileCheck2 },
      ],
    },
    {
      label: "② Start a Secure Call",
      items: [
        { name: "Start Secure Video Call", path: "/guardianposse-grid/secure-meet/start", icon: Video, external: true },
        { name: "SecureMeet Rooms",        path: "/guardianposse-grid/secure-meet",       icon: Users, external: true },
        { name: "Secure Comms Hub",        path: "/guardianposse-grid/secure-comms",      icon: Lock,  external: true },
      ],
    },
    {
      label: "③ Messages & Session Evidence",
      items: [
        { name: "PQ Messenger",            path: "/guardianposse-grid/pq-messenger",                icon: Lock,      external: true },
        { name: "Sovereign Messenger",     path: "/guardianposse-grid/sovereign-messenger-service", icon: Radio,     external: true },
        { name: "PQC Video Stream",        path: "/guardianposse-grid/pqc-video-stream",            icon: Video,     external: true },
        { name: "VeriGate Receipts",       path: "/guardianposse-grid/receipts",                    icon: FileCheck2, external: true },
      ],
    },
  ],
};

// ── Apps — GP workspace + QS tools ───────────────────────────────────────────
const ECOSYSTEM_MENU: DropdownMenuDef = {
  key: "ecosystem",
  label: "Apps",
  icon: Globe,
  twoCol: false,
  groups: [
    {
      label: "GP Workspace",
      items: [
        { name: "PCM^RTOS Grid",            path: "/guardianposse-grid/",        icon: Cpu,          external: true },
        { name: "Forward Plan Engine",      path: "/forward-plan-engine/",       icon: Layers,       external: true },
        { name: "Guardian CRM",             path: "/guardian-crm/",              icon: Users,        external: true },
        { name: "Verified Legal AI",        path: "/verified-legal-ai/",         icon: Scale,        external: true },
        { name: "AI Governance Evidence",   path: "/ai-governance-evidence/",    icon: ShieldCheck,  external: true },
        { name: "Kojie Nuclear Tools",      path: "/kojie-tools/",               icon: Radiation,    external: true },
        { name: "Talent Scout",             path: "/talent-scout/",              icon: Briefcase,    external: true },
        { name: "Sovereign Desktop Agent",  path: "/lsoa-desktop-agent/",        icon: Monitor,      external: true },
        { name: "Brown Federal Services",   path: "/brown-federal-services/",    icon: Building2,    external: true },
      ],
    },
    {
      label: "QS Tools",
      items: [
        { name: "Dashboard",                path: "/dashboard",                  icon: LayoutDashboard },
        { name: "Project Data Hub",         path: "/project-data-hub",           icon: Database },
        { name: "Spend Forensics",          path: "/contractor-forensics",       icon: DollarSign },
        { name: "Doc Intelligence",         path: "/doc-intelligence",           icon: Brain },
        { name: "Sovereign AI Router",      path: "/sovereign-ai-router",        icon: Network },
        { name: "AI Governer™",             path: "/ai-governer",                icon: Shield },
      ],
    },
  ],
};

const SPIDERCLAW_MENU: DropdownMenuDef = {
  key: "spiderclaw",
  label: "SpiderClaw",
  icon: Shield,
  groups: [
    {
      label: "Platform",
      items: [
        { name: "SpiderClaw V2",          path: "/spiderclaw-v2",                icon: Shield },
        { name: "Agent Hub",              path: "/spiderclaw-agent-hub",         icon: Brain },
        { name: "CMMC Coach",             path: "/spiderclaw-cmmc-coach",        icon: ShieldAlert },
        { name: "CMMC L2 Hub",            path: "/spiderclaw-cmmc-l2",           icon: ShieldCheck },
        { name: "Skill Packs",            path: "/spiderclaw-skill-packs",       icon: Package },
      ],
    },
    {
      label: "Local AI Tools",
      items: [
        { name: "RAG Search",             path: "/spiderclaw-rag",               icon: Database },
        { name: "AI Shootout",            path: "/spiderclaw-shootout",          icon: Swords },
        { name: "Jobs Queue",             path: "/spiderclaw-jobs",              icon: ClipboardList },
        { name: "Relay Chat",             path: "/spiderclaw-relay",             icon: ArrowRightLeft },
        { name: "Context Meter",          path: "/spiderclaw-context-meter",     icon: Activity },
      ],
    },
  ],
};

const CYBERSEC_MENU: DropdownMenuDef = {
  key: "cybersec",
  label: "Cybersecurity",
  icon: ShieldCheck,
  twoCol: true,
  groups: [
    {
      label: "① Discover & Triage",
      items: [
        { name: "CISA KEV Catalog",          path: "/kev-catalog",                   icon: Radio },
        { name: "PCAP Analyzer",             path: "/kojie-tools/pcap-analyzer",     icon: Network,       external: true },
        { name: "IP Address Classifier",     path: "/calc/ip-classifier",             icon: Network },
        { name: "Port Risk Reference",       path: "/calc/port-risk",                 icon: Radio },
        { name: "CVSS v3.1 Calculator",      path: "/calc/cvss-calculator",           icon: ShieldAlert },
        { name: "Pen Testing Hub",           path: "/kojie-tools/pentest-hub",        icon: Crosshair,     external: true },
        { name: "Cybersecurity Demo Station",path: "/demo-station",                   icon: Monitor },
      ],
    },
    {
      label: "② Assess & Scope",
      items: [
        { name: "NIST CSF 2.0 Assessor",      path: "/calc/nist-csf-assessment",      icon: ClipboardCheck },
        { name: "NIST 800-171 Tracker",       path: "/calc/nist-800-171",             icon: ClipboardCheck },
        { name: "IEC 62443 SL Assessor",      path: "/calc/iec62443-sl-assessor",      icon: Network },
        { name: "NIST AI RMF Scorer",         path: "/calc/nist-ai-rmf",               icon: Brain },
        { name: "Nuclear CDA Screener",       path: "/calc/nuclear-cyber-screener",   icon: Radiation },
        { name: "NERC CIP BES Classifier",    path: "/calc/nerc-cip-classifier",      icon: BatteryCharging },
        { name: "SpiderClaw Compliance",      path: "/kojie-tools/zeroclaw-compliance", icon: Shield,      external: true },
        { name: "Security Risk Metrics",      path: "/srm-dashboard",                  icon: ShieldAlert },
        { name: "AI Risk Register",           path: "/ai-risk-register",               icon: AlertTriangle },
      ],
    },
    {
      label: "③ Harden & Govern",
      items: [
        { name: "HTTP Security Headers",     path: "/calc/http-security-headers",   icon: Lock },
        { name: "Password Entropy",          path: "/calc/password-entropy",        icon: Key },
        { name: "Privileged Access Mgmt",    path: "/pam-dashboard",                 icon: Key },
        { name: "Data Center Security",      path: "/dce-dashboard",                 icon: Database },
        { name: "AI Risk Governance",        path: "/air-dashboard",                 icon: Brain },
        { name: "Security Awareness Training",path: "/saw-dashboard",                icon: BookOpen },
        { name: "G-Code Security Scanner",   path: "/calc/machinist-gcode-scanner", icon: ShieldCheck },
      ],
    },
    {
      label: "④ Prove & Audit",
      items: [
        { name: "Evidence Collection",        path: "/evidence-collection-center",           icon: ClipboardList },
        { name: "Evidence Relay",             path: "/evidence-relay",                       icon: ArrowRightLeft },
        { name: "Evidence Packages",          path: "/evidence-packages",                    icon: Package },
        { name: "CMMC L2 Evidence Hub",       path: "/cmmc-evidence",                        icon: ShieldCheck },
        { name: "CMMC L1 Evidence",           path: "/demo-live/cmmc",                       icon: Shield },
        { name: "CMMC Posture Monitor",       path: "/ai-governance-evidence/cmmc-monitor",  icon: Activity,     external: true },
        { name: "Assessor Report Generator",  path: "/assessor-report-gen",                  icon: FileText },
        { name: "Tamper-Proof Attestation",   path: "/tamper-proof-attestation",             icon: Lock },
        { name: "SIEM Receipt Bridge",        path: "/siem-bridge",                          icon: Zap },
        { name: "SpiderClaw Platforms",       path: "/zeroclaw-platforms",                   icon: Layers },
        { name: "PCM Evidence Connector",     path: "/kojie-tools/pcm-evidence-connector",   icon: GitMerge,     external: true },
        { name: "Nucleus Audit Engine",       path: "/kojie-tools/nucleus-audit-engine",     icon: Layers,       external: true },
        { name: "Hash Generator",             path: "/calc/hash-generator",                  icon: Hash },
        { name: "JWT Decoder",                path: "/calc/jwt-decoder",                     icon: Key },
      ],
    },
    {
      label: "⑤ Monitor & Respond",
      items: [
        { name: "Cybersecurity Ops Center",    path: "/cyb-dashboard",                   icon: Monitor },
        { name: "Threat Hunting Platform",     path: "/thr-dashboard",                   icon: Crosshair },
        { name: "Network Security Monitor",    path: "/nsm-dashboard",                   icon: Network },
        { name: "Forensics & Response Node",   path: "/frn-dashboard",                   icon: FlaskConical },
        { name: "Watchdog Governance",         path: "/kojie-tools/watchdog-governance", icon: Activity,     external: true },
        { name: "Operational Risk Mgmt 2.0",   path: "/orm2-dashboard",                  icon: ShieldAlert },
        { name: "Business Continuity",         path: "/bcr-dashboard",                   icon: RefreshCw },
        { name: "Supply Chain Risk",           path: "/sct-dashboard",                   icon: Package },
      ],
    },
    {
      label: "⑥ Field & Edge Security",
      items: [
        { name: "Pi Installer Enclave",       path: "/kojie-tools/pi-enclave",       icon: Cpu,         external: true },
        { name: "Hak5 Hub Connection",        path: "/kojie-tools/pentest-pi",       icon: Usb,         external: true },
        { name: "Bash Bunny Wizard",          path: "/hak5-bunny",                    icon: Usb },
        { name: "GP Home Network Pi",         path: "/gp-home-network",               icon: Home },
        { name: "ARC Certification",          path: "/arc-certification",             icon: FileCheck2 },
        { name: "SovereignPi Demo",           path: "/sovereign-pi-demo",             icon: Activity },
      ],
    },
  ],
};

const SOVEREIGNTY_MENU: DropdownMenuDef = {
  key: "sovereignty",
  label: "Sovereignty",
  icon: Lock,
  twoCol: true,
  groups: [
    {
      label: "Codec Stack",
      items: [
        { name: "Codeword Encryption",        path: "/codeword-encryption",         icon: Key },
        { name: "Sovereign Platform Network", path: "/sovereign-platform-network",  icon: Network },
        { name: "AI Intelligence Router",     path: "/sovereign-ai-router",         icon: Brain },
      ],
    },
    {
      label: "Infrastructure",
      items: [
        { name: "GP_RTOS AI Stack",           path: "/gp-rtos-ai",                  icon: Cpu },
        { name: "PCM⁴ Sovereignty Stack",     path: "/pcm4-stack",                  icon: Layers },
        { name: "Home Network Sovereignty",   path: "/home-network-sovereignty",    icon: Home },
        { name: "Quadradisic Compute",        path: "/quadradisic-compute",         icon: Cpu },
        { name: "Grid Sovereignty Chain",     path: "/grid-sovereignty",            icon: BatteryCharging },
        { name: "AI Transparency Chain",      path: "/ai-transparency",             icon: Brain },
        { name: "Workstation Mesh",           path: "/workstation-mesh",            icon: Monitor },
        { name: "Financial Infrastructure",   path: "/financial-infrastructure",    icon: Landmark },
        { name: "Nucleus KISS Suite",         path: "/nucleus-kiss-suite",          icon: Zap },
      ],
    },
    {
      label: "Comms & Legal",
      items: [
        { name: "MINT Networking",            path: "/mint-networking",             icon: Network },
        { name: "Emergency Management",       path: "/emergency-management",        icon: Siren },
        { name: "Sovereign Visibility",       path: "/sovereign-visibility",        icon: EyeOff },
        { name: "Drone Command Hub",          path: "/drone-command",               icon: Navigation },
        { name: "VCG Trade Governance",       path: "/vcg-trade-governance",        icon: Swords },
      ],
    },
    {
      label: "Medical",
      items: [
        { name: "Medical Breakthroughs",      path: "/medical-breakthroughs",       icon: Heart },
        { name: "Sensor Fusion Chain",        path: "/sfx-chain",                   icon: Activity },
        { name: "Psychology Chain",           path: "/psy-chain",                   icon: Brain },
        { name: "CIED Chain",                 path: "/cied-chain",                  icon: Activity },
        { name: "CGM Chain",                  path: "/cgm-chain",                   icon: Activity },
        { name: "BCI Chain",                  path: "/bci-chain",                   icon: Brain },
        { name: "EHR Chain",                  path: "/ehr-chain",                   icon: FileCheck2 },
        { name: "Rx Chain",                   path: "/rx-chain",                    icon: FlaskConical },
      ],
    },
  ],
};

const COMMAND_MENU: DropdownMenuDef = {
  key: "command",
  label: "⌘ Command",
  icon: Crosshair,
  groups: [
    {
      label: "Operations",
      items: [
        { name: "Agent Watchback Suite",   path: "/agent-watchback",            icon: Shield },
        { name: "Compression + Intelligence", path: "/grc-dashboard",           icon: Layers },
        { name: "Sovereign Desktop Agent", path: "/sovereign-desktop-agent",    icon: Monitor },
        { name: "LAN Network Analyst",     path: "/lan-network-analyst",        icon: Network },
        { name: "Local Action Guard",      path: "/local-action-guard",         icon: ShieldCheck },
        { name: "Sovereign Exchange",      path: "/sovereign-exchange",         icon: Lock },
        { name: "Local Channel Hub",       path: "/local-channel-hub",          icon: Radio },
        { name: "Sovereign Governance",    path: "/sovereign-governance",       icon: Activity },
        { name: "Local Agent Protocol",    path: "/local-agent-protocol",       icon: Cpu },
        { name: "Site Command Center",    path: "/site-command-center",        icon: Crosshair },
        { name: "Kojie Hub",              path: "/kojie",                      icon: Star },
        { name: "Gov Agent Chain",        path: "/gov-agent-chain",            icon: Brain },
        { name: "AI Governer",            path: "/ai-governer",                icon: Cpu },
        { name: "CTF Alignment",          path: "/ctf-alignment",              icon: Shield },
        { name: "Automations",            path: "/automations",                icon: Zap },
      ],
    },
    {
      label: "Fleet & White Label",
      items: [
        { name: "GP Friends™",            path: "/gp-friends",                 icon: Heart },
        { name: "WL Governance",          path: "/white-label-governance",     icon: GitMerge },
        { name: "Fleet Updates",          path: "/white-label-updates",        icon: RefreshCw },
        { name: "Sovereign Composer",     path: "/sovereign-composer",         icon: Layers },
        { name: "Site Composer",          path: "/sovereign-site-composer",    icon: Building2 },
        { name: "SSC Access Inbox",       path: "/ssc-access-admin",           icon: Inbox },
      ],
    },
    {
      label: "IP & Audit",
      items: [
        { name: "CRM Patent Chain",       path: "/crm-patent-chain",           icon: FileText },
        { name: "PCM Friend Chain",       path: "/pcm-friend-chain",           icon: Heart },
        { name: "Admin Panel",            path: "/admin",                      icon: Lock },
        { name: "Settings",              path: "/settings",                   icon: Settings },
        { name: "Legal & Compliance",    path: "/legal",                      icon: Scale },
      ],
    },
  ],
};

// ── Dropdown anchor ───────────────────────────────────────────────────────────

interface Anchor { top: number; left: number; width: number }

/** Sentinel key for the "More →" overflow button */
const MORE_KEY = "__more__";

export function GlobalNav() {
  const [location] = useLocation();
  const { userEmail, signOut, openBillingPortal } = useAuth();
  const isAdmin = isAdminEmail(userEmail ?? "");

  const [open, setOpen]     = useState<string | null>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  /** Index into `menus` from which items are collapsed into "More →".
   *  null = all items visible (no overflow). */
  const [overflowStart, setOverflowStart] = useState<number | null>(null);

  // Dynamic white label partners — fetched once at mount, injected into Apps menu
  const [wlPartners, setWlPartners] = useState<{ name: string; artifact_path: string }[]>([]);
  useEffect(() => {
    fetch(`${getApiBase()}/api/white-label-registry?status=active`)
      .then(r => r.ok ? r.json() as Promise<{ partners: { name: string; artifact_path: string | null }[] }> : null)
      .then(d => {
        if (!d?.partners) return;
        // Only surface partners that have an artifact path and are not already
        // hard-coded in the static ECOSYSTEM_MENU GP Workspace group.
        const staticPaths = new Set(
          ECOSYSTEM_MENU.groups[0].items.map(i => i.path.replace(/\/$/, "")),
        );
        const novel = d.partners.filter(
          p => p.artifact_path && !staticPaths.has(p.artifact_path.replace(/\/$/, "")),
        ) as { name: string; artifact_path: string }[];
        setWlPartners(novel);
      })
      .catch(() => {});
  }, []);

  const navRef          = useRef<HTMLElement>(null);
  const dropdownRef     = useRef<HTMLDivElement>(null);
  const navItemsRef     = useRef<HTMLDivElement>(null);
  const projectsLinkRef = useRef<HTMLAnchorElement>(null);
  // One ref per menu button — sized to max possible menus (10)
  const menuButtonRefs  = useRef<(HTMLButtonElement | null)[]>([]);
  const moreButtonRef   = useRef<HTMLButtonElement>(null);

  // Build the Apps menu: static base + dynamically-registered partners
  const appsMenu: DropdownMenuDef = wlPartners.length > 0
    ? {
        ...ECOSYSTEM_MENU,
        groups: [
          ...ECOSYSTEM_MENU.groups,
          {
            label: "White Label Partners",
            items: wlPartners.map(p => ({
              name: p.name,
              path: p.artifact_path.endsWith("/") ? p.artifact_path : `${p.artifact_path}/`,
              icon: Building2,
              external: true,
            })),
          },
        ],
      }
    : ECOSYSTEM_MENU;

  const menus: DropdownMenuDef[] = [
    SCHEDULES_MENU,
    NUCLEAR_MENU,
    DEPLOY_MENU,
    ROBOT_GOVERNANCE_MENU,
    SECURE_COMMS_MENU,
    appsMenu,
    ...(isAdmin ? [SPIDERCLAW_MENU, CYBERSEC_MENU, SOVEREIGNTY_MENU, COMMAND_MENU] : []),
  ];

  // ── ResizeObserver: recalculate overflow whenever container width changes ──
  const recalcOverflow = useCallback(() => {
    const container = navItemsRef.current;
    if (!container) return;

    const containerWidth = container.offsetWidth;
    // Width of the "Projects" direct link
    const projectsW = projectsLinkRef.current?.offsetWidth ?? 90;
    // Width of the "More →" button (measured if rendered, otherwise estimate)
    const moreW = moreButtonRef.current?.offsetWidth ?? 80;
    // gap-0.5 between items = 2px per gap
    const GAP = 2;

    // Available space for dropdown buttons (reserve room for "More" button)
    const available = containerWidth - projectsW - GAP - moreW - GAP;

    let used = 0;
    let newOverflowStart: number | null = null;

    for (let i = 0; i < menus.length; i++) {
      const btn = menuButtonRefs.current[i];
      const btnW = btn ? btn.offsetWidth : 80;
      if (used + btnW > available) {
        newOverflowStart = i;
        break;
      }
      used += btnW + GAP;
    }

    // If all items fit, check whether we even need the "More" button
    // (if newOverflowStart is null, all fit — no More button needed)
    setOverflowStart(prev => {
      if (prev === newOverflowStart) return prev;
      return newOverflowStart;
    });
  }, [menus.length, isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const container = navItemsRef.current;
    if (!container) return;
    const ro = new ResizeObserver(recalcOverflow);
    ro.observe(container);
    // Initial measurement after first paint
    recalcOverflow();
    return () => ro.disconnect();
  }, [recalcOverflow]);

  // Re-measure when admin status changes (menus change length)
  useEffect(() => {
    recalcOverflow();
  }, [isAdmin, recalcOverflow]);

  // Close dropdown on outside CLICK (not mousedown — mousedown fires before
  // the link's click event, which would unmount the link before navigation fires).
  useEffect(() => {
    function handler(e: MouseEvent) {
      const target = e.target as Node;
      const inNav      = navRef.current?.contains(target) ?? false;
      const inDropdown = dropdownRef.current?.contains(target) ?? false;
      if (!inNav && !inDropdown) {
        setOpen(null); setAnchor(null);
      }
    }
    document.addEventListener("click", handler, { capture: true });
    return () => document.removeEventListener("click", handler, { capture: true });
  }, []);

  // Close on route change
  useEffect(() => {
    setOpen(null); setAnchor(null); setMobileOpen(false);
  }, [location]);

  // Close on resize (the ResizeObserver handles recalculation; this just closes open panels)
  useEffect(() => {
    function handler() { setOpen(null); setAnchor(null); }
    window.addEventListener("resize", handler, { passive: true });
    return () => window.removeEventListener("resize", handler);
  }, []);

  function toggleMenu(key: string, e: React.MouseEvent<HTMLButtonElement>) {
    if (open === key) { setOpen(null); setAnchor(null); return; }
    const rect = e.currentTarget.getBoundingClientRect();
    setAnchor({ top: rect.bottom + 2, left: rect.left, width: rect.width });
    setOpen(key);
  }

  const isActiveMenu = (menu: DropdownMenuDef) =>
    menu.groups.some(g => g.items.some(i => location === i.path || location.startsWith(i.path + "/")));

  // Menus split into visible vs overflow
  const visibleMenus  = overflowStart === null ? menus : menus.slice(0, overflowStart);
  const overflowMenus = overflowStart === null ? []    : menus.slice(overflowStart);
  const hasOverflow   = overflowMenus.length > 0;

  // Is any overflowed menu active?
  const isMoreActive  = overflowMenus.some(isActiveMenu);

  // ── Render a single dropdown panel ────────────────────────────────────────
  function renderDropdownPanel(menu: DropdownMenuDef, panelAnchor: Anchor) {
    const isTwoCol    = menu.twoCol;
    const totalItems  = menu.groups.reduce((s, g) => s + g.items.length, 0);
    const panelWidth  = isTwoCol ? 580 : Math.min(280, Math.max(220, totalItems * 8 + 40));
    const left        = Math.min(panelAnchor.left, window.innerWidth - panelWidth - 8);

    return (
      <div
        ref={dropdownRef}
        style={{ position: "fixed", top: panelAnchor.top, left, width: panelWidth }}
        className="z-50 max-h-[75vh] overflow-y-auto rounded-xl border border-cyan-500/20 bg-[#060d12] shadow-2xl shadow-black/60"
      >
        <div className={cn("p-2", isTwoCol && "grid grid-cols-2 gap-x-1")}>
          {menu.groups.map(group => renderGroup(group))}
        </div>
      </div>
    );
  }

  // ── Render the "More →" overflow panel ────────────────────────────────────
  function renderMorePanel(panelAnchor: Anchor) {
    // The overflow panel is wide enough for two columns of grouped menus
    const panelWidth = Math.min(520, Math.max(260, window.innerWidth - panelAnchor.left - 16));
    const left       = Math.min(panelAnchor.left, window.innerWidth - panelWidth - 8);

    return (
      <div
        ref={dropdownRef}
        style={{ position: "fixed", top: panelAnchor.top, left, width: panelWidth }}
        className="z-50 max-h-[75vh] overflow-y-auto rounded-xl border border-cyan-500/20 bg-[#060d12] shadow-2xl shadow-black/60"
      >
        <div className="p-2 space-y-3">
          {overflowMenus.map(menu => {
            const Icon = menu.icon;
            return (
              <div key={menu.key}>
                {/* Section header for each collapsed menu */}
                <div className="flex items-center gap-1.5 px-3 py-1 mb-1">
                  {Icon && <Icon className="w-3 h-3 text-primary/70 shrink-0" />}
                  <span className="text-[9px] font-mono text-primary/70 uppercase tracking-widest font-bold">
                    {menu.label}
                  </span>
                </div>
                <div className={cn(menu.twoCol && "grid grid-cols-2 gap-x-1")}>
                  {menu.groups.map(group => renderGroup(group))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ── Hub connection status badge ───────────────────────────────────────────
  const [hubOk, setHubOk] = useState<boolean>(() => hubConnected());
  const [hubConnecting, setHubConnecting] = useState(false);
  const { user: clerkUser } = isOfflineMode ? { user: null } : useUser();

  // Re-check the badge whenever the dropdown opens or token may have changed
  useEffect(() => { setHubOk(hubConnected()); }, [open]);

  async function reconnectHub() {
    if (!clerkUser?.id || hubConnecting) return;
    setHubConnecting(true);
    const ok = await exchangeHubToken(clerkUser.id);
    setHubOk(ok);
    setHubConnecting(false);
  }

  function renderGroup(group: NavGroup) {
    const isHubLocal = group.label.toLowerCase().includes("hub-local");
    return (
      <div key={group.label} className="mb-2">
        <div className="px-3 py-1 mb-0.5 flex items-center gap-2">
          <span className="text-[9px] font-mono text-primary/70 uppercase tracking-widest">
            {group.label}
          </span>
          {isHubLocal && (
            <button
              onClick={hubOk ? undefined : reconnectHub}
              disabled={hubConnecting}
              title={hubOk ? "Hub token active — MacBook Pro connected" : "Hub token missing — click to reconnect"}
              className={cn(
                "flex items-center gap-1 px-1.5 py-0.5 rounded text-[8px] font-mono uppercase tracking-wider transition-colors select-none",
                hubOk
                  ? "text-emerald-400/80 bg-emerald-500/10 border border-emerald-500/20 cursor-default"
                  : "text-amber-400/80 bg-amber-500/10 border border-amber-500/20 hover:bg-amber-500/20 cursor-pointer"
              )}
            >
              <span className={cn("h-1.5 w-1.5 rounded-full", hubOk ? "bg-emerald-400" : "bg-amber-400")} />
              {hubConnecting ? "connecting…" : hubOk ? "connected" : "reconnect"}
            </button>
          )}
        </div>
        {group.items.map(item => {
          const Icon = item.icon;
          const isActive = !item.external && (location === item.path || location.startsWith(item.path + "/"));
          const linkClass = cn(
            "flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition-colors group",
            isActive
              ? "bg-primary/15 text-primary"
              : "text-foreground/75 hover:bg-cyan-500/8 hover:text-foreground"
          );
          const iconClass = cn(
            "w-3.5 h-3.5 shrink-0",
            isActive ? "text-primary" : "text-muted-foreground group-hover:text-cyan-400"
          );
          return item.external ? (
            <a
              key={item.path}
              href={resolveHubUrl(item.path)}
              onClick={() => { setOpen(null); setAnchor(null); }}
              className={linkClass}
              title={isOfflineHub() ? `Local: ${resolveHubUrl(item.path)}` : item.name}
            >
              <Icon className={iconClass} />
              <span className="flex-1 truncate">{item.name}</span>
              {isOfflineHub() ? (
                <span className="text-[8px] font-mono bg-cyan-500/10 text-cyan-400/80 border border-cyan-500/20 px-1 py-px rounded uppercase tracking-widest shrink-0">
                  LAN
                </span>
              ) : (
                <ArrowRight className="w-2.5 h-2.5 text-muted-foreground/40 shrink-0" />
              )}
            </a>
          ) : (
            <Link
              key={item.path}
              href={item.path}
              onClick={() => { setOpen(null); setAnchor(null); }}
              className={linkClass}
            >
              <Icon className={iconClass} />
              <span className="flex-1 truncate">{item.name}</span>
              {isActive && <ArrowRight className="w-2.5 h-2.5 text-primary/60 shrink-0" />}
            </Link>
          );
        })}
      </div>
    );
  }

  return (
    <>
      {/* ── Nav bar — 2-row desktop layout ──────────────────────────────────── */}
      <nav
        ref={navRef}
        className="sticky top-0 z-40 flex flex-col bg-[#050c10] border-b border-cyan-500/20 shrink-0"
      >
        {/* Subtle PCM background */}
        <div className="absolute inset-0 pointer-events-none opacity-[0.07]">
          <PcmCellGrid />
        </div>

        {/* ── Row 1: Logo + user controls ───────────────────────────────────── */}
        <div className="relative flex items-center h-12 px-4">
          {/* Logo */}
          <a
            href="https://guardianposse.com"
            className="flex items-center gap-2.5 shrink-0 hover:opacity-85 transition-opacity"
            aria-label="Guardian Posse hub"
          >
            <img
              src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`}
              alt="Guardian Posse"
              className="w-7 h-7 object-contain"
            />
            <div className="flex-col hidden sm:flex leading-tight">
              <span className="font-display font-black text-sm tracking-wider leading-none">
                <span className="text-primary">GUARDIAN</span>
                <span className="text-white"> POSSE™</span>
              </span>
              <span className="text-[8px] font-mono tracking-widest uppercase" style={{ color: "#F2A900" }}>
                gpcybersecurity.com
              </span>
            </div>
          </a>

          <div className="flex-1" />

          {/* Desktop user controls */}
          <div className="relative hidden md:flex items-center gap-2 shrink-0">
            {userEmail && (
              <div
                className="flex items-center justify-center w-7 h-7 rounded-lg border border-border/50 bg-background/60 shrink-0"
                title={userEmail}
              >
                <UserCircle2 className="w-3.5 h-3.5 text-primary" />
              </div>
            )}
            {openBillingPortal && (
              <button
                onClick={openBillingPortal}
                title="Manage billing"
                className="flex items-center gap-1 px-2 py-1 rounded-lg border border-border/50 text-xs text-muted-foreground hover:text-white hover:border-primary/30 transition-colors"
              >
                <CreditCard className="w-3 h-3" />
              </button>
            )}
            {signOut && (
              <button
                onClick={signOut}
                title="Sign out"
                className="flex items-center gap-1 px-2 py-1 rounded-lg border border-border/50 text-xs text-muted-foreground hover:text-primary hover:border-primary/30 transition-colors"
              >
                <LogOut className="w-3 h-3" />
              </button>
            )}
            <div className="flex items-center gap-1.5 pl-2">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              <span className="text-[9px] font-mono text-muted-foreground/50 uppercase tracking-widest hidden lg:block">Live</span>
            </div>
          </div>

          {/* Mobile hamburger */}
          <button
            type="button"
            onClick={() => setMobileOpen(v => !v)}
            className="md:hidden ml-2 p-2 rounded-lg border border-border/60 text-muted-foreground hover:text-foreground transition-colors"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* ── Row 2: All nav buttons — wraps to 2 lines on narrower screens ── */}
        <div
          ref={navItemsRef}
          className="relative hidden md:flex flex-wrap items-center gap-0.5 px-3 pb-1.5 border-t border-cyan-500/10"
        >
          {/* Projects direct link */}
          <Link
            ref={projectsLinkRef}
            href="/dashboard"
            className={cn(
              "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors shrink-0",
              location === "/dashboard"
                ? "text-primary bg-primary/15"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
            )}
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            <span>Projects</span>
          </Link>

          {/* Every menu button — all always visible, wraps naturally */}
          {menus.map((menu, i) => {
            const isActive = isActiveMenu(menu);
            const isOpen   = open === menu.key;
            const Icon     = menu.icon;
            return (
              <button
                key={menu.key}
                ref={el => { menuButtonRefs.current[i] = el; }}
                onClick={(e) => toggleMenu(menu.key, e)}
                className={cn(
                  "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors select-none shrink-0",
                  isActive || isOpen
                    ? "text-primary bg-primary/15"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                )}
              >
                {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
                <span>{menu.label}</span>
                <ChevronDown className={cn("w-3 h-3 transition-transform duration-150", isOpen && "rotate-180")} />
              </button>
            );
          })}
        </div>
      </nav>

      {/* ── Desktop dropdown panels — portalled to body to escape nav stacking context ── */}
      {open && anchor && createPortal((() => {
        if (open === MORE_KEY) {
          return hasOverflow ? renderMorePanel(anchor) : null;
        }
        const menu = menus.find(m => m.key === open);
        if (!menu) return null;
        return renderDropdownPanel(menu, anchor);
      })(), document.body)}

      {/* ── Mobile full-screen menu ─────────────────────────────────────────── */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-[#050c10]/98 backdrop-blur-md overflow-y-auto">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border/50">
            <span className="font-display font-black text-sm tracking-wider">
              <span className="text-primary">GUARDIAN</span>
              <span className="text-white"> POSSE™</span>
            </span>
            <button
              onClick={() => setMobileOpen(false)}
              className="p-2 rounded-lg border border-border/60 text-muted-foreground"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-4 space-y-6">
            {/* All Projects */}
            <Link
              href="/dashboard"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-3 px-4 py-3 rounded-xl border border-border/50 text-sm font-semibold text-white/90 hover:bg-primary/10"
            >
              <LayoutDashboard className="w-4 h-4 text-primary" />
              All Projects
            </Link>

            {menus.map(menu => {
              const Icon = menu.icon;
              return (
                <div key={menu.key}>
                  <div className="flex items-center gap-2 px-1 mb-2">
                    {Icon && <Icon className="w-3.5 h-3.5 text-primary" />}
                    <span className="text-[10px] font-mono text-primary uppercase tracking-widest font-bold">
                      {menu.label}
                    </span>
                  </div>
                  {menu.groups.map(group => (
                    <div key={group.label} className="mb-3">
                      <div className="text-[9px] font-mono text-muted-foreground/60 uppercase tracking-widest px-2 mb-1">
                        {group.label}
                      </div>
                      <div className="space-y-0.5">
                        {group.items.map(item => {
                          const ItemIcon = item.icon;
                          return item.external ? (
                            <a
                              key={item.path}
                              href={resolveHubUrl(item.path)}
                              onClick={() => setMobileOpen(false)}
                              className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-white/80 hover:bg-primary/10 hover:text-white"
                            >
                              <ItemIcon className="w-4 h-4 text-slate-400 shrink-0" />
                              <span className="flex-1">{item.name}</span>
                              <ArrowRight className="w-3 h-3 text-muted-foreground/40 shrink-0" />
                            </a>
                          ) : (
                            <Link
                              key={item.path}
                              href={item.path}
                              onClick={() => setMobileOpen(false)}
                              className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-white/80 hover:bg-primary/10 hover:text-white"
                            >
                              <ItemIcon className="w-4 h-4 text-slate-400 shrink-0" />
                              {item.name}
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}

            {/* User controls */}
            {userEmail && (
              <div className="border-t border-border/40 pt-4 space-y-2">
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border/50 bg-background/60">
                  <UserCircle2 className="w-4 h-4 text-primary" />
                  <span className="text-xs font-mono text-foreground/80 truncate">{userEmail}</span>
                </div>
                <div className="flex gap-2">
                  {openBillingPortal && (
                    <button
                      onClick={() => { openBillingPortal(); setMobileOpen(false); }}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg border border-border/50 text-sm text-muted-foreground hover:text-white"
                    >
                      <CreditCard className="w-4 h-4" /> Billing
                    </button>
                  )}
                  <button
                    onClick={() => { signOut?.(); setMobileOpen(false); }}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg border border-border/50 text-sm text-muted-foreground hover:text-primary"
                  >
                    <LogOut className="w-4 h-4" /> Sign Out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
