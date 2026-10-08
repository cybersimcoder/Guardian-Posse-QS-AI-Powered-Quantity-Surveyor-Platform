// SovereignSiteComposer.tsx
// FAM-VSF — Vertical Site Fusion Chain
// GP-#1563–#1572 · PCM-DCCCXCIII–DCCCCII · 10 Inventions
// White-label sovereign governance across every site type.

import { useState, useEffect } from "react";
import { Link } from "wouter";
import {
  Atom, Heart, BatteryCharging, Anchor, Shield, Landmark,
  CheckCircle2, Circle, Zap, Lock, Globe, Package, RefreshCw,
  ChevronRight, Layers, Cpu, AlertTriangle, BarChart3, Building2,
  Siren, Brain, Radio, FileText, Download, GitMerge, Network,
  X, Send, KeyRound, Clock, BadgeCheck,
} from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { isAdminEmail } from "@workspace/admin-emails";
import { apiHeaders, getApiBase } from "@/lib/api";
import { ReceiptDestinationsPanel } from "@/components/ReceiptDestinationsPanel";

// ── Bundle-size arithmetic helper ────────────────────────────────────────────
const BG   = "#070711";
const CARD = "#0d0f1f";
const BORDER = "#1e2240";

// ── Site profile definitions ─────────────────────────────────────────────────
export const PROFILES = [
  {
    id: "nuclear",
    label: "Nuclear Operations",
    tagline: "D&D, operating plant, or spent-fuel management",
    color: "#f59e0b",   // amber
    icon: Atom,
    chains: [
      "NDP — Nuclear D&D Pi",
      "DFI — DOE Facility Intelligence",
      "QPCM — PCM^RTOS Nuclear Cyberstack",
      "ARCS — Rapid Certification Suite",
      "GRD — Grid Sovereignty (NERC CIP)",
      "OIC — OTComply Intelligence Hub",
      "CIED/EHR — Occupational Health",
      "EMG — Emergency Management ICS",
      "FIN — DOE Financial Infrastructure",
      "SW  — SpiderClaw Local Agent",
    ],
    regs: [
      { name: "NRC 10 CFR 50", cov: 97 },
      { name: "NERC CIP-004/007", cov: 91 },
      { name: "CMMC L2", cov: 95 },
      { name: "DOE O 471.3", cov: 89 },
      { name: "NIST CSF 2.0", cov: 93 },
    ],
    bundle: [
      "NDP + DFI Pi images (ARM64)",
      "QPCM codec firmware",
      "ARCS certification scripts",
      "NERC CIP evidence pack",
      "OTComply CMMC L2 controls",
      "SpiderClaw offline installer",
      "Emergency ICS receipt chain",
      "DOE financial attestation modules",
    ],
    bundleSize: "~2.4 GB",
  },
  {
    id: "hospital",
    label: "Hospital / Health System",
    tagline: "Implantables, EHR, pharmacy, and clinical AI",
    color: "#f43f5e",   // rose
    icon: Heart,
    chains: [
      "CIED — Cardiac Implant Security",
      "CGM  — Closed-Loop Glucose/Insulin",
      "BCI  — Brain-Computer Interface",
      "PSY  — Psychology Code Attestation",
      "EHR  — Electronic Health Records",
      "RX   — Pharmacy Chain",
      "SFX  — Sensor Fusion Intelligence",
      "OIC  — OT Medical Device Compliance",
      "EMG  — Emergency COOP",
      "FIN  — HIPAA Financial Billing",
    ],
    regs: [
      { name: "HIPAA Security Rule", cov: 96 },
      { name: "FDA 21 CFR Part 11", cov: 92 },
      { name: "HITRUST CSF", cov: 88 },
      { name: "CMS Conditions of Participation", cov: 85 },
      { name: "SOC 2 Type II", cov: 91 },
    ],
    bundle: [
      "CIED/CGM/BCI firmware attestation",
      "EHR note hash chain",
      "RX DDI gate scripts",
      "SFX sensor fusion engine",
      "HIPAA audit log exporter",
      "Emergency COOP receipt chain",
      "SpiderClaw local AI",
    ],
    bundleSize: "~1.8 GB",
  },
  {
    id: "grid",
    label: "Grid / Utility Operator",
    tagline: "AMI, DER, microgrid, SCADA, V2G, and BESS",
    color: "#06b6d4",   // cyan
    icon: BatteryCharging,
    chains: [
      "GRD — Grid Sovereignty Chain",
      "OIC — OTComply SCADA Intelligence",
      "EMG — Emergency Mutual Aid ICS",
      "FIN — FERC Financial Reporting",
      "PCT — Pi³ Live Telemetry Mesh",
      "ARCS — Rapid CIP Certification",
      "SW  — SpiderClaw Field Agent",
      "AIT — AI Transparency (DER AI)",
      "PMN — Sovereign Pi Mesh Network",
      "WSM — Workstation Mesh",
    ],
    regs: [
      { name: "NERC CIP v7", cov: 94 },
      { name: "FERC Orders 841/2222", cov: 88 },
      { name: "IEC 62443-3-3", cov: 86 },
      { name: "IEEE 1547-2018", cov: 83 },
      { name: "NIST SP 800-82 r3", cov: 91 },
    ],
    bundle: [
      "NERC CIP evidence pack",
      "SCADA OT compliance controls",
      "Pi telemetry mesh firmware",
      "V2G/BESS attestation modules",
      "Grid topology receipt chain",
      "SpiderClaw offline installer",
      "AI transparency audit trail",
    ],
    bundleSize: "~2.1 GB",
  },
  {
    id: "maritime",
    label: "Port / Maritime Authority",
    tagline: "AIS vessel identity, cargo OT, perimeter drones",
    color: "#3b82f6",   // blue
    icon: Anchor,
    chains: [
      "AITB — AIS Identity-Transition Binding",
      "SC2  — SpiderClaw V2 Cross-Platform",
      "DAC  — Drone Autonomous C2",
      "EMG  — Emergency ICS / COOP",
      "FIN  — Port Financial Operations",
      "OIC  — Cargo OT Compliance",
      "PCT  — Pi Telemetry Mesh",
      "GGA  — Gov^rnd Agent Governance",
      "SW   — SpiderClaw Local Agent",
      "PMN  — Sovereign Pi Mesh",
    ],
    regs: [
      { name: "MTSA 33 CFR 105", cov: 91 },
      { name: "IMO ISPS Code", cov: 89 },
      { name: "USCG NVIC 01-20", cov: 87 },
      { name: "AIS ITU-R M.1371", cov: 94 },
      { name: "CMMC L2 (port DoD cargo)", cov: 88 },
    ],
    bundle: [
      "AITB vessel identity receipts",
      "AIS frame integrity chain",
      "Drone C2 attestation scripts",
      "Port OT ISPS compliance pack",
      "Emergency ICS receipt chain",
      "SpiderClaw offline installer",
      "Pi mesh perimeter firmware",
    ],
    bundleSize: "~1.6 GB",
  },
  {
    id: "defense",
    label: "Defense / GovCon",
    tagline: "CMMC L2/L3, FedRAMP High, drone ISR, ITAR",
    color: "#8b5cf6",   // violet
    icon: Shield,
    chains: [
      "L1/L2 — CMMC Evidence Chain",
      "SW    — SpiderClaw Local Agent",
      "EPS   — Evidence Posture Stream",
      "DAC   — Drone Autonomous C2",
      "AIT   — AI Transparency Chain",
      "FIN   — DCAA Financial Compliance",
      "C2    — VeriGate C2 Platform",
      "ARCS  — Rapid Certification Suite",
      "GOA   — Governed Offline Agent",
      "GGA   — Gov^rnd Agent Attestation",
    ],
    regs: [
      { name: "CMMC 2.0 Level 2/3", cov: 95 },
      { name: "FedRAMP High", cov: 91 },
      { name: "NIST SP 800-171 r3", cov: 96 },
      { name: "DFARS 252.204-7012", cov: 93 },
      { name: "NIST AI RMF 2.0", cov: 89 },
    ],
    bundle: [
      "CMMC L2 110-practice evidence pack",
      "FedRAMP continuous ATO package",
      "SpiderClaw CMMC coach offline",
      "Drone ISR C2 attestation",
      "AI RMF transparency receipts",
      "VeriGate Pi testbed firmware",
      "Governed offline agent installer",
    ],
    bundleSize: "~2.7 GB",
  },
  {
    id: "financial",
    label: "Financial Institution",
    tagline: "FFIEC, SWIFT CSP, PCI DSS, DORA, AML",
    color: "#10b981",   // emerald
    icon: Landmark,
    chains: [
      "FIN  — Financial Infrastructure Chain",
      "AIT  — AI Transparency (Model Risk)",
      "SW   — SpiderClaw Local Agent",
      "EMG  — Business Continuity COOP",
      "OIC  — Trading OT Compliance",
      "VG2  — VeriGate² Dual Gate",
      "SLI  — Secure Law Infrastructure",
      "GGA  — Gov^rnd Agent Attestation",
      "ERB  — Evidence Relay Bridge",
      "CVS  — Civic Visibility Sovereignty",
    ],
    regs: [
      { name: "FFIEC CAT", cov: 94 },
      { name: "SWIFT CSP v2025", cov: 91 },
      { name: "PCI DSS v4.0", cov: 93 },
      { name: "EU DORA 2025", cov: 88 },
      { name: "Basel III/IV Ops Risk", cov: 85 },
    ],
    bundle: [
      "FFIEC CAT evidence pack",
      "SWIFT CSP attestation modules",
      "PCI DSS L1 receipt chain",
      "DORA ICT risk governance",
      "AML/BSA transaction attestation",
      "Business continuity COOP chain",
      "SpiderClaw offline installer",
    ],
    bundleSize: "~1.9 GB",
  },
] as const;

type ProfileId = (typeof PROFILES)[number]["id"];

// ── 10 VSF Inventions (GP-#1563–#1572) ──────────────────────────────────────
const VSF_INVENTIONS = [
  { code: "VSFSM-CR", gp: "GP-#1563", pcm: "PCM-DCCCXCIII",  title: "Site-Type Sovereign Mapping",    color: "#f59e0b" },
  { code: "VSFCR-CR", gp: "GP-#1564", pcm: "PCM-DCCCXCIV",   title: "Cross-Vertical CRTA Fusion",     color: "#06b6d4" },
  { code: "VSFWL-CR", gp: "GP-#1565", pcm: "PCM-DCCCXCV",    title: "White-Label Identity Binding",   color: "#8b5cf6" },
  { code: "VSFRM-CR", gp: "GP-#1566", pcm: "PCM-DCCCXCVI",   title: "Regulatory Matrix Receipt",      color: "#10b981" },
  { code: "VSFBP-CR", gp: "GP-#1567", pcm: "PCM-DCCCXCVII",  title: "Air-Gap Bundle Pack",            color: "#3b82f6" },
  { code: "VSFMV-CR", gp: "GP-#1568", pcm: "PCM-DCCCXCVIII", title: "Multi-Site Verification",        color: "#f43f5e" },
  { code: "VSFUL-CR", gp: "GP-#1569", pcm: "PCM-DCCCXCIX",   title: "Air-Gap Update Liveness",        color: "#f59e0b" },
  { code: "VSFOC-CR", gp: "GP-#1570", pcm: "PCM-DCCCC",      title: "Orchestration Continuity",       color: "#06b6d4" },
  { code: "VSFGF-CR", gp: "GP-#1571", pcm: "PCM-DCCCCI",     title: "Governance Fusion Receipt",      color: "#8b5cf6" },
  { code: "VSFSD-CR", gp: "GP-#1572", pcm: "PCM-DCCCCII",    title: "Sovereign Declaration",          color: "#10b981" },
];

// ── Chain Activation Card ────────────────────────────────────────────────────
function ChainCard({ chain, idx, active }: { chain: string; idx: number; active: boolean }) {
  return (
    <div
      className="flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-mono transition-all duration-500"
      style={{
        borderColor: active ? "#4ade80" : BORDER,
        background: active ? "rgba(74,222,128,0.07)" : CARD,
        color: active ? "#4ade80" : "#4b5563",
        transitionDelay: `${idx * 40}ms`,
        opacity: active ? 1 : 0.45,
      }}
    >
      {active
        ? <CheckCircle2 size={12} style={{ color: "#4ade80" }} />
        : <Circle size={12} />}
      <span>{chain}</span>
    </div>
  );
}

// ── Regulation bar ───────────────────────────────────────────────────────────
function RegBar({ name, cov, color }: { name: string; cov: number; color: string }) {
  return (
    <div className="mb-3">
      <div className="flex justify-between items-center mb-1">
        <span className="text-xs text-gray-400 font-mono">{name}</span>
        <span className="text-xs font-bold font-mono" style={{ color }}>{cov}%</span>
      </div>
      <div className="w-full h-1.5 rounded-full" style={{ background: BORDER }}>
        <div
          className="h-1.5 rounded-full transition-all duration-700"
          style={{ width: `${cov}%`, background: color }}
        />
      </div>
    </div>
  );
}

// ── Main page ────────────────────────────────────────────────────────────────
// ── Compute Tier (QGXGF-CR) fusion path data ─────────────────────────────────
const COMPUTE_TIER_PATHS = [
  { label: "Pi NEON",     receipt: "QGXAR-CR", color: "#f59e0b", latency: "180 µs", tier: "Edge" },
  { label: "CUDA H100",   receipt: "QGXCU-CR", color: "#4ade80", latency: "4 µs",   tier: "HPC / AI" },
  { label: "ROCm MI300X", receipt: "QGXRO-CR", color: "#f97316", latency: "3.8 µs", tier: "HPC / AI" },
  { label: "Gaudi 3",     receipt: "QGXGA-CR", color: "#3b82f6", latency: "5 µs",   tier: "HPC / AI" },
];

export default function SovereignSiteComposer() {
  // Persist profile selection and compute-tier toggle in sessionStorage so
  // they survive in-tab navigation / page reloads (QGXGF-CR reload test).
  const [activeId, setActiveId] = useState<ProfileId | null>(() => {
    try {
      const v = sessionStorage.getItem("ssc_activeId");
      // Guard: discard stale IDs that no longer match any current profile.
      if (v !== null && PROFILES.some(p => p.id === v)) return v as ProfileId;
      return null;
    } catch { return null; }
  });
  const [wlOrg, setWlOrg]       = useState(() => {
    try { return sessionStorage.getItem("ssc_wlOrg") ?? "Guardian Posse"; } catch { return "Guardian Posse"; }
  });
  const [wlDomain, setWlDomain] = useState(() => {
    try { return sessionStorage.getItem("ssc_wlDomain") ?? "yourorg.com"; } catch { return "yourorg.com"; }
  });
  const [computeTierActive, setComputeTierActive] = useState(() => {
    try {
      return sessionStorage.getItem("ssc_computeTier") === "1";
    } catch { return false; }
  });

  useEffect(() => {
    try {
      if (activeId) sessionStorage.setItem("ssc_activeId", activeId);
      else sessionStorage.removeItem("ssc_activeId");
    } catch { /* storage unavailable */ }
  }, [activeId]);

  useEffect(() => {
    try {
      sessionStorage.setItem("ssc_computeTier", computeTierActive ? "1" : "0");
    } catch { /* storage unavailable */ }
  }, [computeTierActive]);

  useEffect(() => {
    try { sessionStorage.setItem("ssc_wlOrg", wlOrg); } catch { /* storage unavailable */ }
  }, [wlOrg]);

  useEffect(() => {
    try { sessionStorage.setItem("ssc_wlDomain", wlDomain); } catch { /* storage unavailable */ }
  }, [wlDomain]);

  const profile = PROFILES.find(p => p.id === activeId) ?? null;

  // ── Download-access gate ─────────────────────────────────────────────────
  const { userEmail } = useAuth();
  const isAdmin = isAdminEmail(userEmail ?? "");
  type AccessStatus = "checking" | "none" | "pending" | "approved";
  const [accessStatus, setAccessStatus] = useState<AccessStatus>(isAdmin ? "approved" : "checking");
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [reqEmail, setReqEmail] = useState(userEmail ?? "");
  const [reqOrg,   setReqOrg]   = useState("");
  const [reqReason, setReqReason] = useState("");
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [reqDone, setReqDone] = useState(false);
  const [reqError, setReqError] = useState("");
  type ComposerAction = "bundle" | "evidence" | "verify";
  const [composerAction, setComposerAction] = useState<ComposerAction | null>(null);
  const [composerMessage, setComposerMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [lastManifestHash, setLastManifestHash] = useState<string | null>(null);

  // Admins are always approved; for everyone else check the API.
  useEffect(() => {
    if (isAdmin) { setAccessStatus("approved"); return; }
    if (!userEmail) { setAccessStatus("none"); return; }
    const token = localStorage.getItem("gp_token");
    fetch(`${getApiBase()}/api/ssc/bundle-access-check`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(r => r.json())
      .then((d: { ok: boolean; status?: string }) => {
        if (d.ok && d.status) setAccessStatus(d.status as AccessStatus);
        else setAccessStatus("none");
      })
      .catch(() => setAccessStatus("none"));
  }, [userEmail, isAdmin]);

  async function submitAccessRequest() {
    setReqSubmitting(true);
    setReqError("");
    try {
      const token = localStorage.getItem("gp_token");
      const r = await fetch(`${getApiBase()}/api/ssc/bundle-access-request`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          email: reqEmail,
          org: reqOrg,
          profileId: activeId ?? "",
          reason: reqReason,
        }),
      });
      const d = await r.json() as { ok: boolean; status?: string };
      if (d.ok) {
        setAccessStatus((d.status ?? "pending") as AccessStatus);
        setReqDone(true);
      } else {
        setReqError("The access request was not accepted. Check the form and try again.");
      }
    } catch {
      setReqError("Could not reach the access service. Please try again.");
    }
    finally { setReqSubmitting(false); }
  }

  useEffect(() => {
    setLastManifestHash(null);
    setComposerMessage(null);
  }, [activeId, wlOrg, wlDomain, computeTierActive]);

  function composerPayload() {
    return {
      profileId: activeId,
      organization: wlOrg,
      domain: wlDomain,
      computeTier: computeTierActive,
    };
  }

  function downloadBlob(blob: Blob, contentDisposition: string | null, fallbackName: string) {
    const match = contentDisposition?.match(/filename="?([^";]+)"?/i);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = match?.[1] ?? fallbackName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  async function runDownload(action: "bundle" | "evidence") {
    if (!profile) return;
    setComposerAction(action);
    setComposerMessage(null);
    try {
      const endpoint = action === "bundle" ? "generate-bundle" : "export-evidence-pack";
      const response = await fetch(`${getApiBase()}/api/ssc/${endpoint}`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify(composerPayload()),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({})) as { error?: string; status?: string };
        if (response.status === 403 && error.status) setAccessStatus(error.status as AccessStatus);
        throw new Error(error.error ?? `Request failed (${response.status})`);
      }
      if (action === "bundle") {
        const hash = response.headers.get("X-SSC-Manifest-Hash");
        if (hash) setLastManifestHash(hash);
      }
      const blob = await response.blob();
      downloadBlob(
        blob,
        response.headers.get("Content-Disposition"),
        action === "bundle" ? `${profile.id}-air-gap-manifest.tar.gz` : `${profile.id}-evidence-pack.json`,
      );
      setComposerMessage({
        kind: "success",
        text: action === "bundle"
          ? "Hash-anchored release manifest downloaded. Attach and independently hash the approved runtime payloads before deployment."
          : "Review-required evidence package downloaded. Collection alone does not promote any control to MET.",
      });
    } catch (error) {
      setComposerMessage({
        kind: "error",
        text: error instanceof Error ? error.message : "The download could not be completed.",
      });
    } finally {
      setComposerAction(null);
    }
  }

  async function verifyUpdate() {
    if (!profile || !lastManifestHash) {
      setComposerMessage({ kind: "error", text: "Generate the air-gap release manifest before verifying it." });
      return;
    }
    setComposerAction("verify");
    setComposerMessage(null);
    try {
      const response = await fetch(`${getApiBase()}/api/ssc/verify-update`, {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({ ...composerPayload(), manifestHash: lastManifestHash }),
      });
      const data = await response.json().catch(() => ({})) as {
        error?: string;
        verified?: boolean;
        receipt?: { code?: string; hash?: string };
      };
      if (!response.ok || !data.verified) {
        throw new Error(data.error ?? `Verification failed (${response.status})`);
      }
      setComposerMessage({
        kind: "success",
        text: `${data.receipt?.code ?? "VSFUL-CR"} verified the current manifest configuration · ${data.receipt?.hash?.slice(0, 16) ?? "receipt unavailable"}…`,
      });
    } catch (error) {
      setComposerMessage({
        kind: "error",
        text: error instanceof Error ? error.message : "The update manifest could not be verified.",
      });
    } finally {
      setComposerAction(null);
    }
  }

  return (
    <div style={{ background: BG, minHeight: "100vh", color: "#e2e8f0", fontFamily: "system-ui, sans-serif" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "2rem 1.5rem 4rem" }}>

        {/* ── Hero ─────────────────────────────────────────────────────── */}
        <div className="mb-8">
          <div className="flex flex-wrap gap-2 mb-4">
            <span className="text-xs font-mono px-2 py-1 rounded border" style={{ borderColor: "#8b5cf6", color: "#8b5cf6", background: "rgba(139,92,246,0.08)" }}>
              FAM-VSF
            </span>
            <span className="text-xs font-mono px-2 py-1 rounded border" style={{ borderColor: BORDER, color: "#94a3b8" }}>
              GP-#1563–#1572
            </span>
            <span className="text-xs font-mono px-2 py-1 rounded border" style={{ borderColor: BORDER, color: "#94a3b8" }}>
              PCM-DCCCXCIII–DCCCCII
            </span>
            <span className="text-xs font-mono px-2 py-1 rounded border" style={{ borderColor: BORDER, color: "#94a3b8" }}>
              10 INVENTIONS
            </span>
            <span className="text-xs font-mono px-2 py-1 rounded border" style={{ borderColor: "#4ade80", color: "#4ade80", background: "rgba(74,222,128,0.06)" }}>
              ZERO THIRD-PARTY IP
            </span>
          </div>

          <h1 className="text-4xl font-black mb-3" style={{ letterSpacing: "-0.02em" }}>
            Sovereign Site <span style={{ color: "#8b5cf6" }}>Composer™</span>
          </h1>
          <p className="text-lg text-gray-400 max-w-2xl">
            Pick your site type. Every applicable governance chain activates. One air-gap bundle.
            One cryptographic receipt that fuses them all. <span style={{ color: "#8b5cf6" }}>White-label ready.</span>
          </p>
          <div className="mt-4">
            <Link
              href="/site-composer-preview"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-semibold transition-all hover:opacity-90"
              style={{ background: "rgba(139,92,246,0.12)", borderColor: "rgba(139,92,246,0.35)", color: "#a78bfa" }}
            >
              <Zap size={14} />
              Preview with your brand →
            </Link>
          </div>
        </div>

        <ReceiptDestinationsPanel scope="Site composition does not prove any receipt; coverage figures above are profile descriptions, not verified results." />

        {/* ── Grandma Strip ────────────────────────────────────────────── */}
        <div
          className="grid grid-cols-1 md:grid-cols-3 gap-px mb-10 rounded-xl overflow-hidden"
          style={{ border: `1px solid ${BORDER}` }}
        >
          {[
            { n: "1", icon: Layers,    title: "Pick your site type",        body: "Nuclear plant, hospital, grid operator, port, defense contractor, or financial institution — choose the profile that matches your operation." },
            { n: "2", icon: GitMerge,  title: "All your chains activate",   body: "Every applicable Guardian Posse governance chain turns on automatically — cross-vertical receipts fuse them into one site posture." },
            { n: "3", icon: Package,   title: "Prepare your air-gap release", body: "Download a hash-anchored manifest and offline verifier, then attach approved runtime payloads through the controlled release pipeline before deployment." },
          ].map(s => (
            <div key={s.n} style={{ background: CARD, padding: "1.5rem" }}>
              <div className="flex items-center gap-3 mb-2">
                <span className="text-2xl font-black" style={{ color: "#8b5cf6" }}>{s.n}</span>
                <s.icon size={18} style={{ color: "#8b5cf6" }} />
                <span className="font-bold text-sm">{s.title}</span>
              </div>
              <p className="text-xs text-gray-400 leading-relaxed">{s.body}</p>
            </div>
          ))}
        </div>

        {/* ── Site Profile Selector ─────────────────────────────────────── */}
        <h2 className="text-lg font-bold mb-4" style={{ color: "#94a3b8" }}>
          <span style={{ color: "#8b5cf6" }}>01</span> &nbsp; Select your site profile
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-10">
          {PROFILES.map(p => {
            const Icon = p.icon;
            const sel  = activeId === p.id;
            return (
              <button
                key={p.id}
                onClick={() => setActiveId(sel ? null : p.id)}
                className="text-left rounded-xl p-5 border transition-all duration-300"
                style={{
                  background: sel ? `${p.color}14` : CARD,
                  borderColor: sel ? p.color : BORDER,
                  boxShadow: sel ? `0 0 24px ${p.color}30` : "none",
                }}
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: `${p.color}20` }}>
                    <Icon size={18} style={{ color: p.color }} />
                  </div>
                  <div>
                    <div className="font-bold text-sm">{p.label}</div>
                    <div className="text-xs text-gray-500">{p.chains.length} chains activated</div>
                  </div>
                  {sel && <CheckCircle2 size={14} className="ml-auto" style={{ color: p.color }} />}
                </div>
                <p className="text-xs text-gray-400">{p.tagline}</p>
                <div className="flex flex-wrap gap-1 mt-3">
                  {p.regs.map(r => (
                    <span key={r.name} className="text-xs px-1.5 py-0.5 rounded font-mono" style={{ background: `${p.color}18`, color: p.color }}>
                      {r.name.split(" ")[0]}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        {/* ── Profile Detail (shown when a profile is selected) ─────────── */}
        {profile && (
          <div
            className="rounded-2xl border mb-10 overflow-hidden transition-all duration-500"
            style={{ borderColor: profile.color + "60", background: CARD }}
          >
            {/* Header bar */}
            <div className="flex items-center gap-3 px-6 py-4 border-b" style={{ borderColor: profile.color + "30", background: `${profile.color}0d` }}>
              <profile.icon size={20} style={{ color: profile.color }} />
              <h3 className="font-bold text-base">{profile.label} — Active Governance Stack</h3>
              <span className="ml-auto text-xs font-mono" style={{ color: profile.color }}>
                {profile.chains.length} chains · {profile.bundleSize} air-gap bundle
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-0 divide-y lg:divide-y-0 lg:divide-x" style={{ borderColor: BORDER }}>

              {/* Chain activation grid */}
              <div className="p-5 col-span-2">
                <div className="flex items-center gap-2 mb-4">
                  <Zap size={14} style={{ color: profile.color }} />
                  <span className="text-xs font-bold text-gray-300 uppercase tracking-wider">Chain Activation</span>
                  <span className="ml-auto text-xs font-mono px-2 py-0.5 rounded" style={{ background: `${profile.color}20`, color: profile.color }}>ALL LIVE</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {profile.chains.map((c, i) => (
                    <ChainCard key={c} chain={c} idx={i} active={true} />
                  ))}
                </div>

                {/* ── Compute Tier row ─────────────────────────────── */}
                <div className="mt-5 pt-4 border-t" style={{ borderColor: BORDER }}>
                  <div className="flex items-center gap-2 mb-3">
                    <Cpu size={13} style={{ color: "#8b5cf6" }} />
                    <span className="text-xs font-bold text-gray-300 uppercase tracking-wider">Compute Tier</span>
                    <span className="text-xs font-mono text-gray-500 ml-1">— optional HPC / edge fusion</span>
                    <button
                      data-testid="compute-tier-toggle"
                      onClick={() => setComputeTierActive(v => !v)}
                      title="This setting is remembered for your current browser session — reloading the page will restore your selection."
                      className="ml-auto flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold border transition-all duration-300"
                      style={{
                        borderColor: computeTierActive ? "#8b5cf6" : BORDER,
                        background:  computeTierActive ? "rgba(139,92,246,0.15)" : CARD,
                        color:       computeTierActive ? "#8b5cf6" : "#6b7280",
                      }}
                    >
                      {computeTierActive
                        ? <><CheckCircle2 size={11} /> QGXGF-CR ACTIVE</>
                        : <><Circle size={11} /> Enable QGXGF-CR</>}
                    </button>
                  </div>

                  {/* Collapsed hint */}
                  {!computeTierActive && (
                    <p className="text-xs text-gray-500 leading-relaxed">
                      Add Quadradisic Compute Governor receipts to fuse Pi sensor nodes and GPU inference clusters
                      into this site declaration — one audit covers every chip.
                    </p>
                  )}

                  {/* Expanded fusion path */}
                  {computeTierActive && (
                    <div className="rounded-xl border overflow-hidden transition-all duration-500" style={{ borderColor: "#8b5cf640", background: BG }}>
                      <div className="px-4 py-3 border-b text-xs text-gray-400 leading-relaxed" style={{ borderColor: BORDER }}>
                        <strong className="text-white">QGXGF-CR</strong> (GP-#1581) fuses chip-level receipts from
                        Pi edge nodes and HPC inference clusters. Its output τ feeds directly into{" "}
                        <strong className="text-white">VSFGF-CR</strong> as an upstream compute-tier head — the site
                        declaration then covers every chip in scope.
                      </div>

                      {/* Pi ↔ HPC chip path */}
                      <div className="px-4 py-5">
                        <div className="flex flex-wrap gap-3 justify-center items-end mb-4">
                          {COMPUTE_TIER_PATHS.map(t => (
                            <div key={t.label} className="flex flex-col items-center gap-1.5">
                              <div className="text-xs font-mono text-gray-500">{t.latency}</div>
                              <div className="px-3 py-1.5 rounded-lg text-xs font-mono font-bold"
                                style={{ background: `${t.color}18`, color: t.color, border: `1px solid ${t.color}40` }}>
                                {t.label}
                              </div>
                              <div className="text-xs font-mono" style={{ color: t.color }}>{t.receipt}</div>
                              <div className="w-px h-6" style={{ background: `${t.color}60` }} />
                              <div className="text-xs font-mono text-gray-500">τₙ</div>
                            </div>
                          ))}
                        </div>

                        {/* QGXSI bridge */}
                        <div className="flex justify-center mb-2">
                          <div className="text-xs font-mono text-slate-400 px-3 py-1 rounded border" style={{ borderColor: BORDER }}>
                            QGXSI-CR · Silicon Invariance — codec ratio identical across all tiers
                          </div>
                        </div>

                        {/* QGXGF-CR node */}
                        <div className="flex justify-center mb-3">
                          <div className="flex items-center gap-2 text-xs font-mono">
                            {["——", "——"].map((d, i) => <span key={i} style={{ color: BORDER }}>{d}</span>)}
                            <span className="px-4 py-2 rounded-xl font-bold"
                              style={{ background: "rgba(139,92,246,0.18)", color: "#8b5cf6", border: "1px solid #8b5cf660" }}>
                              QGXGF-CR · Cross-Silicon Fusion
                            </span>
                            {["——", "——"].map((d, i) => <span key={i} style={{ color: BORDER }}>{d}</span>)}
                          </div>
                        </div>

                        {/* Arrow into VSFGF-CR */}
                        <div className="flex justify-center">
                          <div className="flex flex-col items-center gap-1 text-xs font-mono text-gray-500">
                            <span>↓ feeds upstream into</span>
                            <span className="px-3 py-1.5 rounded-lg font-bold"
                              style={{ background: "rgba(139,92,246,0.12)", color: "#8b5cf6", border: "1px solid #8b5cf640" }}>
                              VSFGF-CR · Governance Fusion Receipt
                            </span>
                            <span className="text-slate-400 mt-1">→ VSFSD-CR Site Declaration</span>
                          </div>
                        </div>
                      </div>

                      <div className="border-t px-4 py-3 flex flex-wrap gap-4 text-xs" style={{ borderColor: BORDER }}>
                        <span className="flex items-center gap-1.5" style={{ color: "#f59e0b" }}>
                          <div className="w-1.5 h-1.5 rounded-full" style={{ background: "#f59e0b" }} />
                          Pi / Edge — amber
                        </span>
                        <span className="flex items-center gap-1.5" style={{ color: "#06b6d4" }}>
                          <div className="w-1.5 h-1.5 rounded-full" style={{ background: "#06b6d4" }} />
                          HPC / AI cluster — cyan
                        </span>
                        <span className="flex items-center gap-1.5" style={{ color: "#8b5cf6" }}>
                          <div className="w-1.5 h-1.5 rounded-full" style={{ background: "#8b5cf6" }} />
                          Fusion / Declaration — violet
                        </span>
                        <div className="ml-auto flex items-center gap-3">
                          <Link
                            href="/quadradisic-compute"
                            className="flex items-center gap-1 text-xs font-bold px-3 py-1 rounded-lg border transition-colors"
                            style={{ color: "#8b5cf6", borderColor: "#8b5cf660", background: "rgba(139,92,246,0.10)" }}
                          >
                            Full spec <ChevronRight size={11} />
                          </Link>
                          <span className="text-gray-500 font-mono">FAM-QGX GP-#1573–#1582</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Reg coverage */}
              <div className="p-5">
                <div className="flex items-center gap-2 mb-4">
                  <BarChart3 size={14} style={{ color: profile.color }} />
                  <span className="text-xs font-bold text-gray-300 uppercase tracking-wider">Regulatory Coverage</span>
                </div>
                {profile.regs.map(r => (
                  <RegBar key={r.name} name={r.name} cov={r.cov} color={profile.color} />
                ))}
                <div className="mt-4 pt-4 border-t text-xs text-gray-500" style={{ borderColor: BORDER }}>
                  Coverage = applicable controls addressed by activated chains + evidence receipts.
                  Audit-ready evidence exported on deploy.
                </div>
              </div>
            </div>

            {/* Air-gap bundle manifest */}
            <div className="border-t px-6 py-5" style={{ borderColor: BORDER }}>
              <div className="flex items-center gap-2 mb-4">
                <Package size={14} style={{ color: profile.color }} />
                <span className="text-xs font-bold text-gray-300 uppercase tracking-wider">
                  Air-Gap Bundle — VSFBP-CR Signed Manifest
                </span>
                <span className="ml-auto text-xs font-mono" style={{ color: profile.color }}>
                  {computeTierActive
                    ? addGigabytes(profile.bundleSize, 0.4)
                    : profile.bundleSize}
                  {computeTierActive && <span className="ml-1 text-gray-500">(+0.4 GB compute tier)</span>}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {profile.bundle.map((item, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs font-mono text-gray-400 px-3 py-2 rounded-lg" style={{ background: BG, border: `1px solid ${BORDER}` }}>
                    <CheckCircle2 size={10} style={{ color: profile.color, flexShrink: 0 }} />
                    {item}
                  </div>
                ))}
                {computeTierActive && (
                  <div className="flex items-center gap-2 text-xs font-mono px-3 py-2 rounded-lg transition-all duration-500"
                    style={{ background: "rgba(139,92,246,0.08)", border: "1px solid #8b5cf660", color: "#8b5cf6" }}>
                    <CheckCircle2 size={10} style={{ color: "#8b5cf6", flexShrink: 0 }} />
                    QGXGF-CR compute firmware
                  </div>
                )}
              </div>

              {/* Receipt chain strip */}
              <div className="mt-5 flex flex-wrap items-center gap-2 text-xs font-mono">
                <span className="text-gray-500">Receipt chain:</span>
                {(computeTierActive
                  ? ["VSFSM-CR", "VSFCR-CR", "VSFRM-CR", "VSFBP-CR", "QGXGF-CR", "VSFGF-CR", "VSFSD-CR"]
                  : ["VSFSM-CR", "VSFCR-CR", "VSFRM-CR", "VSFBP-CR", "VSFGF-CR", "VSFSD-CR"]
                ).map((r, i, a) => (
                  <span key={r} className="flex items-center gap-1">
                    <span
                      className="px-2 py-0.5 rounded transition-all duration-300"
                      style={{
                        background: r === "QGXGF-CR" ? "rgba(139,92,246,0.18)" : `${profile.color}18`,
                        color:      r === "QGXGF-CR" ? "#8b5cf6"               : profile.color,
                      }}
                    >{r}</span>
                    {i < a.length - 1 && <ChevronRight size={10} style={{ color: "#4b5563" }} />}
                  </span>
                ))}
                <span className="ml-auto flex items-center gap-1" style={{ color: "#4ade80" }}>
                  <CheckCircle2 size={11} /> CRTA-anchored
                </span>
              </div>
            </div>

            {/* Deploy actions — authenticated and approval-gated server operations */}
            <div className="border-t px-6 py-4" style={{ borderColor: BORDER, background: `${profile.color}07` }}>
              <div className="flex flex-wrap gap-3 items-center">
                {accessStatus === "approved" ? (
                  <>
                    <button
                      onClick={() => runDownload("bundle")}
                      disabled={composerAction !== null}
                      className="flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-sm transition-all disabled:opacity-50"
                      style={{ background: profile.color, color: "#000" }}
                    >
                      {composerAction === "bundle" ? <RefreshCw size={14} className="animate-spin" /> : <Download size={14} />}
                      Generate Air-Gap Manifest
                    </button>
                    <button
                      onClick={() => runDownload("evidence")}
                      disabled={composerAction !== null}
                      className="flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-sm border transition-all disabled:opacity-50"
                      style={{ borderColor: profile.color + "60", color: profile.color }}
                    >
                      {composerAction === "evidence" ? <RefreshCw size={14} className="animate-spin" /> : <FileText size={14} />}
                      Export Evidence Pack
                    </button>
                    <button
                      onClick={verifyUpdate}
                      disabled={composerAction !== null || !lastManifestHash}
                      title={lastManifestHash ? "Verify the generated manifest against the current white-label configuration" : "Generate the manifest first"}
                      className="flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-sm border transition-all disabled:opacity-50"
                      style={{ borderColor: profile.color + "60", color: profile.color }}
                    >
                      <RefreshCw size={14} className={composerAction === "verify" ? "animate-spin" : ""} />
                      VSFUL-CR — Verify Update
                    </button>
                  </>
                ) : accessStatus === "pending" ? (
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm border" style={{ borderColor: "#f59e0b60", color: "#f59e0b", background: "#f59e0b0a" }}>
                      <Clock size={14} />
                      Request pending admin approval
                    </div>
                    <span className="text-xs text-muted-foreground/50">You'll be notified when access is granted.</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 flex-wrap">
                    <button
                      onClick={() => setShowRequestModal(true)}
                      className="flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-sm border transition-all hover:opacity-80"
                      style={{ borderColor: "#8b5cf660", color: "#8b5cf6", background: "#8b5cf60a" }}
                    >
                      <KeyRound size={14} />
                      Request Bundle Access
                    </button>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground/50">
                      <Lock size={11} />
                      Downloads gated — admin approval required
                    </span>
                  </div>
                )}
              </div>
              {composerMessage && (
                <div
                  role={composerMessage.kind === "error" ? "alert" : "status"}
                  className="mt-3 rounded-lg border px-3 py-2 text-xs"
                  style={{
                    color: composerMessage.kind === "error" ? "#fca5a5" : "#86efac",
                    borderColor: composerMessage.kind === "error" ? "#ef444460" : "#22c55e60",
                    background: composerMessage.kind === "error" ? "#ef44440a" : "#22c55e0a",
                  }}
                >
                  {composerMessage.text}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Cross-Vertical Receipt Architecture ──────────────────────── */}
        <h2 className="text-lg font-bold mb-4" style={{ color: "#94a3b8" }}>
          <span style={{ color: "#8b5cf6" }}>02</span> &nbsp; Cross-Vertical Governance Fusion (VSFGF-CR)
        </h2>
        <div className="rounded-2xl border mb-10 overflow-hidden" style={{ borderColor: BORDER, background: CARD }}>
          <div className="px-6 py-4 border-b" style={{ borderColor: BORDER }}>
            <p className="text-sm text-gray-400 max-w-2xl">
              Every active chain submits its latest receipt head. <strong className="text-white">VSFGF-CR</strong> binds
              all heads into a single site-level CRTA anchor — one hash, one audit, the entire site's posture provable
              with a single verification call.
            </p>
          </div>

          {/* Flow diagram */}
          <div className="px-6 py-8">
            {/* Vertical chain heads */}
            <div className="flex flex-wrap gap-3 justify-center items-center">
              {[
                { label: "Nuclear D&D Pi", color: "#f59e0b" },
                { label: "Grid NERC CIP",  color: "#06b6d4" },
                { label: "CMMC L2 Chain",  color: "#8b5cf6" },
                { label: "Medical CIED",   color: "#f43f5e" },
                { label: "Emergency ICS",  color: "#f97316" },
                { label: "Financial FFIEC",color: "#10b981" },
              ].map(c => (
                <div key={c.label} className="flex flex-col items-center gap-2">
                  <div className="px-3 py-2 rounded-lg text-xs font-mono font-bold" style={{ background: `${c.color}18`, color: c.color, border: `1px solid ${c.color}40` }}>
                    {c.label}
                  </div>
                  <div className="w-px h-8" style={{ background: c.color + "60" }} />
                  <div className="text-xs font-mono text-gray-500">τₙ-CR</div>
                </div>
              ))}

              {/* Compute Tier upstream node — always shown; highlights when active */}
              <div className="flex flex-col items-center gap-2">
                <div
                  className="px-3 py-2 rounded-lg text-xs font-mono font-bold transition-all duration-500"
                  style={{
                    background: computeTierActive ? "rgba(139,92,246,0.22)" : "rgba(139,92,246,0.07)",
                    color: computeTierActive ? "#8b5cf6" : "#4b5563",
                    border: computeTierActive ? "1px solid #8b5cf6" : "1px dashed #374151",
                  }}
                >
                  Compute Tier
                </div>
                <div
                  className="text-xs font-mono transition-all duration-300"
                  style={{ color: computeTierActive ? "#8b5cf6" : "#374151" }}
                >
                  QGXGF-CR
                </div>
                {computeTierActive && (
                  <div className="flex flex-col items-center gap-0.5">
                    {[
                      { label: "Pi NEON",  color: "#f59e0b" },
                      { label: "HPC",      color: "#06b6d4" },
                    ].map(sub => (
                      <div key={sub.label} className="text-xs font-mono px-1.5 py-0.5 rounded"
                        style={{ background: `${sub.color}18`, color: sub.color }}>
                        {sub.label}
                      </div>
                    ))}
                  </div>
                )}
                <div className="w-px h-8" style={{ background: computeTierActive ? "#8b5cf660" : "#1e224040" }} />
                <div className="text-xs font-mono" style={{ color: computeTierActive ? "#8b5cf6" : "#374151" }}>
                  {computeTierActive ? "τ_QGX" : "optional"}
                </div>
              </div>
            </div>

            <div className="flex justify-center mt-2 mb-2">
              <div className="flex items-center gap-1 text-xs font-mono text-gray-500">
                {Array.from({ length: computeTierActive ? 7 : 6 }).map((_, i) => (
                  <span key={i}>——</span>
                ))}
                <span className="px-3 py-1.5 rounded-xl font-bold mx-2" style={{ background: "rgba(139,92,246,0.2)", color: "#8b5cf6", border: "1px solid #8b5cf660" }}>
                  VSFGF-CR
                </span>
                {Array.from({ length: computeTierActive ? 7 : 6 }).map((_, i) => (
                  <span key={i}>——</span>
                ))}
              </div>
            </div>

            {computeTierActive && (
              <div className="flex justify-center mb-2">
                <div className="text-xs font-mono px-3 py-1 rounded border" style={{ borderColor: "#8b5cf640", color: "#8b5cf6", background: "rgba(139,92,246,0.07)" }}>
                  ↑ QGXGF-CR compute-tier head included — sensor + inference receipts fused upstream
                </div>
              </div>
            )}

            <div className="flex justify-center mt-4">
              <div className="flex flex-col items-center gap-2">
                <div className="text-xs font-mono text-gray-500">↓</div>
                <div className="px-6 py-3 rounded-xl font-bold font-mono text-sm" style={{ background: "rgba(139,92,246,0.15)", color: "#8b5cf6", border: "1px solid #8b5cf6" }}>
                  VSFSD-CR — Site Sovereign Declaration
                </div>
                <div className="text-xs font-mono text-gray-500 mt-2">
                  H(VSFGF-CR) = HMAC(site-key, canon({"{all chain τ_n"}
                  {computeTierActive ? ", QGXGF.τ" : ""}{"}"}))
                </div>
              </div>
            </div>
          </div>

          <div className="border-t px-6 py-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs" style={{ borderColor: BORDER }}>
            {[
              { icon: Lock,         title: "Single audit surface", body: "One hash proves the entire site's posture. Auditors query VSFSD-CR — not 10 separate chains." },
              { icon: Network,      title: "Chain-agnostic fusion", body: "VSFGF-CR is invariant to which verticals are active. Add a new chain; it slots into the fusion without changing the verification API." },
              { icon: AlertTriangle, title: "Tamper detection", body: "Any single chain head change invalidates the VSFGF-CR fusion. Site-wide tamper detection with O(1) verification." },
            ].map(s => (
              <div key={s.title} className="flex gap-3">
                <s.icon size={14} style={{ color: "#8b5cf6", flexShrink: 0, marginTop: 2 }} />
                <div>
                  <div className="font-bold text-gray-300 mb-1">{s.title}</div>
                  <div className="text-gray-500 leading-relaxed">{s.body}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── White-Label Configuration ─────────────────────────────────── */}
        <h2 className="text-lg font-bold mb-4" style={{ color: "#94a3b8" }}>
          <span style={{ color: "#8b5cf6" }}>03</span> &nbsp; White-Label Configuration — VSFWL-CR
        </h2>
        <div className="rounded-2xl border mb-10 overflow-hidden" style={{ borderColor: BORDER, background: CARD }}>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-0 divide-y lg:divide-y-0 lg:divide-x" style={{ borderColor: BORDER }}>

            {/* Config inputs */}
            <div className="p-6">
              <div className="flex items-center gap-2 mb-5">
                <Globe size={14} style={{ color: "#8b5cf6" }} />
                <span className="text-xs font-bold text-gray-300 uppercase tracking-wider">Brand & Identity Binding</span>
              </div>

              {[
                { label: "Organisation name",   value: wlOrg,    set: setWlOrg,    placeholder: "Guardian Posse" },
                { label: "Primary domain",      value: wlDomain, set: setWlDomain, placeholder: "yourorg.com" },
              ].map(f => (
                <div key={f.label} className="mb-4">
                  <label className="block text-xs text-gray-400 mb-1">{f.label}</label>
                  <input
                    className="w-full px-3 py-2 rounded-lg text-sm font-mono outline-none"
                    style={{ background: BG, border: `1px solid ${BORDER}`, color: "#e2e8f0" }}
                    value={f.value}
                    onChange={e => f.set(e.target.value)}
                    placeholder={f.placeholder}
                  />
                </div>
              ))}

              <div className="mb-4">
                <label className="block text-xs text-gray-400 mb-2">Evidence package prefix</label>
                <div className="px-3 py-2 rounded-lg text-sm font-mono" style={{ background: BG, border: `1px solid ${BORDER}`, color: "#8b5cf6" }}>
                  {wlOrg.replace(/\s+/g, "-").toUpperCase()}-GOV-EVIDENCE-2026
                </div>
              </div>

              <div className="mb-4">
                <label className="block text-xs text-gray-400 mb-2">WSFWL-CR binding receipt preview</label>
                <div className="px-3 py-2 rounded-lg text-xs font-mono text-gray-400 leading-relaxed" style={{ background: BG, border: `1px solid ${BORDER}` }}>
                  {"{"}<br />
                  &nbsp;&nbsp;org: "<span style={{ color: "#8b5cf6" }}>{wlOrg}</span>",<br />
                  &nbsp;&nbsp;domain: "<span style={{ color: "#8b5cf6" }}>{wlDomain}</span>",<br />
                  &nbsp;&nbsp;siteProfile: "<span style={{ color: "#f59e0b" }}>{activeId ?? "not-selected"}</span>",<br />
                  &nbsp;&nbsp;chainSet: VSFSM-CR,<br />
                  &nbsp;&nbsp;fusionHead: VSFGF-CR,<br />
                  &nbsp;&nbsp;tau: HMAC(org-key, canon(above))<br />
                  {"}"}
                </div>
              </div>
            </div>

            {/* What white-label includes */}
            <div className="p-6">
              <div className="flex items-center gap-2 mb-5">
                <Building2 size={14} style={{ color: "#8b5cf6" }} />
                <span className="text-xs font-bold text-gray-300 uppercase tracking-wider">What White-Label Includes</span>
              </div>
              <div className="space-y-3">
                {[
                  { icon: Radio,       title: "Custom-branded Pi firmware",          body: "RTOS images carry org identity. Every telemetry packet, every receipt — branded." },
                  { icon: FileText,    title: "Evidence pack with your letterhead",  body: "Auto-generated PDFs and OSCAL exports carry your org name, domain, and VSFWL-CR receipt number." },
                  { icon: Lock,        title: "Org-scoped HMAC key ring",            body: "Your site's attestation keys are rotatable by your team only — GP holds zero access." },
                  { icon: Cpu,         title: "SpiderClaw rebranded installer",      body: "Windows, macOS, Linux installers carry your product name. End-user sees your brand." },
                  { icon: Siren,       title: "Incident notifications in your name", body: "POAM alerts, posture changes, and KEV matches come from your domain, not gpcybersecurity.com." },
                  { icon: Brain,       title: "AI console under your brand",         body: "Spark AI console white-labeled with your logo. Responses cite your compliance framework." },
                ].map(s => (
                  <div key={s.title} className="flex gap-3">
                    <s.icon size={13} style={{ color: "#8b5cf6", flexShrink: 0, marginTop: 2 }} />
                    <div>
                      <div className="text-xs font-bold text-gray-300">{s.title}</div>
                      <div className="text-xs text-gray-500">{s.body}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ── Multi-Site Orchestration ──────────────────────────────────── */}
        <h2 className="text-lg font-bold mb-4" style={{ color: "#94a3b8" }}>
          <span style={{ color: "#8b5cf6" }}>04</span> &nbsp; Multi-Site Orchestration — VSFMV-CR
        </h2>
        <div className="rounded-2xl border mb-10 p-6" style={{ borderColor: BORDER, background: CARD }}>
          <p className="text-sm text-gray-400 mb-6 max-w-2xl">
            One org. Many physical locations. Each site runs its own isolated air-gap stack.
            <strong className="text-white"> VSFMV-CR</strong> cryptographically binds every site's
            VSFSD-CR into a single enterprise posture — auditable from one dashboard, deployable independently.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { label: "Site A — Reactor Building",   status: "anchored",   color: "#4ade80" },
              { label: "Site B — Spent Fuel Pool",    status: "anchored",   color: "#4ade80" },
              { label: "Site C — Admin & Lab",        status: "syncing",    color: "#f59e0b" },
            ].map(s => (
              <div key={s.label} className="rounded-xl p-4 border" style={{ borderColor: s.color + "50", background: BG }}>
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-2 h-2 rounded-full" style={{ background: s.color }} />
                  <span className="text-xs font-bold" style={{ color: s.color }}>{s.status.toUpperCase()}</span>
                </div>
                <div className="text-sm font-bold text-gray-300 mb-1">{s.label}</div>
                <div className="text-xs font-mono text-gray-500">VSFSD-CR · τ = 0xd4e2…</div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-2 text-xs font-mono text-gray-500">
            <GitMerge size={12} style={{ color: "#8b5cf6" }} />
            VSFMV-CR fuses 3 site declarations → Enterprise Posture Head · org: {wlOrg}
          </div>
        </div>

        {/* ── Air-Gap Update Liveness (VSFUL-CR) ───────────────────────── */}
        <h2 className="text-lg font-bold mb-4" style={{ color: "#94a3b8" }}>
          <span style={{ color: "#8b5cf6" }}>05</span> &nbsp; Air-Gap Update Liveness — VSFUL-CR
        </h2>
        <div className="rounded-2xl border mb-10 overflow-hidden" style={{ borderColor: BORDER, background: CARD }}>
          <div className="px-6 py-5 border-b" style={{ borderColor: BORDER }}>
            <p className="text-sm text-gray-400 max-w-2xl">
              Applying an update to an air-gapped node is the highest-risk moment in the governance lifecycle.
              <strong className="text-white"> VSFUL-CR</strong> is a cryptographic gate: the update package
              must carry a signed liveness receipt — timestamped, chain-chained, non-replayable — before
              any node accepts it. Stale or tampered packages are rejected at the firmware layer.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-px" style={{ background: BORDER }}>
            {[
              { step: "1", icon: Package,      title: "Package signed",       body: "Update creator runs VSFUL-CR signer. Bundle gets a Merkle root + HMAC chain head." },
              { step: "2", icon: RefreshCw,    title: "Liveness timestamp",   body: "Timestamp bound to chain sequence — replay of a prior bundle is detected by sequence gap." },
              { step: "3", icon: AlertTriangle, title: "Node verifies gate",  body: "Pi node checks HMAC, timestamp window (±15 min), and chain continuity before accepting." },
              { step: "4", icon: CheckCircle2, title: "Receipt issued",       body: "Successful apply generates VSFUL-CR update receipt, logged into the governance chain." },
            ].map(s => (
              <div key={s.step} style={{ background: CARD, padding: "1.25rem" }}>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-lg font-black" style={{ color: "#8b5cf6" }}>{s.step}</span>
                  <s.icon size={14} style={{ color: "#8b5cf6" }} />
                </div>
                <div className="text-xs font-bold text-gray-300 mb-1">{s.title}</div>
                <div className="text-xs text-gray-500 leading-relaxed">{s.body}</div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Invention Strip ───────────────────────────────────────────── */}
        <h2 className="text-lg font-bold mb-4" style={{ color: "#94a3b8" }}>
          <span style={{ color: "#8b5cf6" }}>06</span> &nbsp; FAM-VSF Patent Chain — 10 Inventions
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
          {VSF_INVENTIONS.map(inv => (
            <div
              key={inv.code}
              className="rounded-xl p-4 border"
              style={{ background: BG, borderColor: inv.color + "40" }}
            >
              <div className="text-xs font-mono font-bold mb-1" style={{ color: inv.color }}>{inv.code}</div>
              <div className="text-xs text-gray-300 font-medium mb-2 leading-snug">{inv.title}</div>
              <div className="text-xs font-mono text-slate-400">{inv.gp}</div>
              <div className="text-xs font-mono text-slate-400">{inv.pcm}</div>
              <div className="mt-2 flex items-center gap-1">
                <div className="w-1.5 h-1.5 rounded-full" style={{ background: "#4ade80" }} />
                <span className="text-xs font-mono" style={{ color: "#4ade80" }}>submitted</span>
              </div>
            </div>
          ))}
        </div>

        {/* Sovereign chain strip */}
        <div className="rounded-xl border px-5 py-4" style={{ background: CARD, borderColor: "#8b5cf640" }}>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono mb-2">
            <span className="text-gray-500">Full receipt chain:</span>
            {VSF_INVENTIONS.map((inv, i) => (
              <span key={inv.code} className="flex items-center gap-1">
                <span className="px-2 py-0.5 rounded" style={{ background: `${inv.color}18`, color: inv.color }}>{inv.code}</span>
                {i < VSF_INVENTIONS.length - 1 && <ChevronRight size={9} style={{ color: "#374151" }} />}
              </span>
            ))}
          </div>
          <div className="text-xs text-gray-500">
            VSFSD-CR is the terminal receipt — every prior receipt is bound into its HMAC chain.
            One call to <code className="text-gray-300">VerifySite(tau_VSFSD)</code> proves the entire stack.
            Security reduces to HMAC-SHA256 pseudorandomness (same base as CRTA #01).
          </div>
        </div>

      </div>
      {/* ── Bundle Access Request Modal ─────────────────────────────────── */}
      {showRequestModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(6px)" }}
          onClick={e => { if (e.target === e.currentTarget) setShowRequestModal(false); }}
        >
          <div className="w-full max-w-md rounded-2xl border overflow-hidden" style={{ background: "#0a0f1e", borderColor: "#8b5cf660" }}>
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b" style={{ borderColor: "#8b5cf620", background: "#8b5cf60a" }}>
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: "#8b5cf620", border: "1px solid #8b5cf640" }}>
                  <KeyRound size={16} style={{ color: "#8b5cf6" }} />
                </div>
                <div>
                  <div className="font-bold text-white text-sm">Request Bundle Access</div>
                  <div className="text-[11px] font-mono text-violet-400/70">Sovereign Site Composer · VSFBP-CR</div>
                </div>
              </div>
              <button onClick={() => setShowRequestModal(false)} className="text-muted-foreground hover:text-white transition-colors">
                <X size={18} />
              </button>
            </div>

            {reqDone ? (
              /* Success state */
              <div className="px-6 py-10 text-center">
                <div className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-4" style={{ background: "#22c55e15", border: "1px solid #22c55e40" }}>
                  <BadgeCheck size={28} style={{ color: "#22c55e" }} />
                </div>
                <div className="font-bold text-white text-base mb-2">Request submitted</div>
                <p className="text-sm text-muted-foreground mb-6">
                  Your access request has been sent to the Guardian Posse admin. You'll be notified at <span className="text-violet-300">{reqEmail}</span> when it's reviewed.
                </p>
                <button
                  onClick={() => setShowRequestModal(false)}
                  className="px-6 py-2 rounded-lg font-bold text-sm"
                  style={{ background: "#8b5cf6", color: "white" }}
                >
                  Close
                </button>
              </div>
            ) : (
              /* Form state */
              <div className="px-6 py-6 space-y-4">
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Air-gap bundle generation and evidence pack exports require admin approval.
                  Describe your intended use and we'll review within one business day.
                </p>

                <div>
                  <label className="block text-xs font-mono text-muted-foreground/70 mb-1.5">Email address *</label>
                  <input
                    type="email"
                    value={reqEmail}
                    onChange={e => setReqEmail(e.target.value)}
                    placeholder="you@yourorg.com"
                    className="w-full px-3 py-2 rounded-lg text-sm text-white outline-none"
                    style={{ background: "#ffffff08", border: "1px solid #ffffff15" }}
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono text-muted-foreground/70 mb-1.5">Organisation</label>
                  <input
                    type="text"
                    value={reqOrg}
                    onChange={e => setReqOrg(e.target.value)}
                    placeholder="Your org or agency name"
                    className="w-full px-3 py-2 rounded-lg text-sm text-white outline-none"
                    style={{ background: "#ffffff08", border: "1px solid #ffffff15" }}
                  />
                </div>

                {activeId && (
                  <div>
                    <label className="block text-xs font-mono text-muted-foreground/70 mb-1.5">Requested profile</label>
                    <div className="px-3 py-2 rounded-lg text-sm font-mono" style={{ background: "#8b5cf610", border: "1px solid #8b5cf630", color: "#a78bfa" }}>
                      {profile?.label ?? activeId}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-mono text-muted-foreground/70 mb-1.5">Intended use</label>
                  <textarea
                    rows={3}
                    value={reqReason}
                    onChange={e => setReqReason(e.target.value)}
                    placeholder="Briefly describe your deployment context and why you need the air-gap bundle…"
                    className="w-full px-3 py-2 rounded-lg text-sm text-white outline-none resize-none"
                    style={{ background: "#ffffff08", border: "1px solid #ffffff15" }}
                  />
                </div>

                {reqError && (
                  <div role="alert" className="rounded-lg border px-3 py-2 text-xs text-red-300" style={{ borderColor: "#ef444460", background: "#ef44440a" }}>
                    {reqError}
                  </div>
                )}

                <div className="flex gap-3 pt-1">
                  <button
                    onClick={() => setShowRequestModal(false)}
                    className="flex-1 px-4 py-2.5 rounded-lg text-sm border font-semibold transition-colors"
                    style={{ borderColor: "#ffffff15", color: "#94a3b8" }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={submitAccessRequest}
                    disabled={!reqEmail.includes("@") || reqSubmitting}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold transition-all disabled:opacity-50"
                    style={{ background: "#8b5cf6", color: "white" }}
                  >
                    {reqSubmitting ? (
                      <RefreshCw size={14} className="animate-spin" />
                    ) : (
                      <Send size={14} />
                    )}
                    {reqSubmitting ? "Submitting…" : "Submit Request"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}

/**
 * Parse a bundle-size string like "~2.4 GB", add `delta` gigabytes, and
 * return a formatted result like "~2.8 GB".
 *
 * If the base string cannot be parsed to a finite number (e.g. a range such
 * as "~2.4–2.6 GB"), the function returns the original string with a
 * " [+X.X GB? parse error]" suffix so the failure is always visible in the UI
 * rather than silently displaying "NaN GB".
 */
function addGigabytes(base: string, delta: number): string {
  const parsed = parseFloat(base.replace(/[^0-9.]/g, ""));
  if (!isFinite(parsed)) {
    return `${base} [+${delta.toFixed(1)} GB? parse error]`;
  }
  return `~${(parsed + delta).toFixed(1)} GB`;
}
