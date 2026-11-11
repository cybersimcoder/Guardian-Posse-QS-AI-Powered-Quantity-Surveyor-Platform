/**
 * Meeting Browser & Background Governance Hub
 * FAM-MB: Meeting Browser & Background Governance
 * GP-#810–#819 · PCM-DCXCVII–DCCVI
 * 10 daily-use inventions for virtual backgrounds,
 * pre-join identity sealing, and cross-browser PQC
 * consistency (Chrome / Firefox / Safari / Edge).
 */
import { useState, useCallback } from "react";
import { Link } from "wouter";
import {
  Image, ShieldCheck, Globe, Cpu, Key, LogIn,
  Layers, ArrowLeftRight, Settings2, Lock,
  CheckCircle2, Zap, ExternalLink, ChevronRight,
  Eye, EyeOff, Monitor, Video,
} from "lucide-react";
import {
  PATENT_810, PATENT_811, PATENT_812, PATENT_813, PATENT_814,
  PATENT_815, PATENT_816, PATENT_817, PATENT_818, PATENT_819,
} from "@/lib/patent";
import { PcmCellGrid } from "@/components/PcmCellGrid";

import { openWithBundle, buildDemoBundle, MESSENGER_URL } from "@/lib/messengerBridge";

const BASE = import.meta.env.BASE_URL;

async function sha16(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

type MbField = { label: string; value: string; highlight?: boolean };
type MbDemo = { capability: string; ms: number; fields: MbField[] };

type DemoInputs = {
  cap: string;
  meetingId: string;
  browser: string;
  background: string;
};

async function runMbDemo({ cap, meetingId, browser, background }: DemoInputs): Promise<MbDemo> {
  const t0 = performance.now();
  const ts = Date.now().toString();
  let fields: MbField[] = [];
  const partId = await sha16(`participant:ml-dsa-65:${meetingId}:${ts}`);

  switch (cap) {
    case "MBBG-CR": {
      const bgHash    = background === "BLUR" ? await sha16("BLUR_MODE") : await sha16(`virtual-bg-image:${background}:${ts}`);
      const bgType    = background;
      const selTs     = new Date().toISOString();
      const keyBind   = await sha16(`ml-kem-768:session:${meetingId}:${ts}`);
      const prev      = await sha16(`mbbg:prev:${meetingId}:${ts}`);
      const receipt   = await sha16(`mbbg-cr:part=${partId}:bgHash=${bgHash}:type=${bgType}:sel=${selTs}:key=${keyBind}:prev=${prev}`);
      fields = [
        { label: "PARTICIPANT IDENTITY",    value: partId },
        { label: "BACKGROUND CONTENT HASH", value: bgHash },
        { label: "BACKGROUND TYPE",         value: bgType },
        { label: "SELECTION TIMESTAMP",     value: selTs },
        { label: "SESSION KEY BINDING",     value: keyBind },
        { label: "PREV MBBG TAG",           value: prev },
        { label: "MBBG-CR TAG",             value: receipt, highlight: true },
      ];
      break;
    }
    case "MBBR-CR": {
      const hostId    = await sha16(`host:ml-dsa-65:${meetingId}:${ts}`);
      const policy    = background === "BLUR" ? "BLUR_ONLY" : background === "NONE" ? "NONE" : "VIRTUAL_ONLY";
      const imgRoot   = policy === "BLUR_ONLY" ? "EMPTY" : await sha16(`approved-images:merkle:${ts}`);
      const polTs     = new Date().toISOString();
      const vioRoot   = "EMPTY";
      const prev      = await sha16(`mbbr:prev:${meetingId}:${ts}`);
      const receipt   = await sha16(`mbbr-cr:host=${hostId}:policy=${policy}:imgRoot=${imgRoot}:ts=${polTs}:vio=${vioRoot}:prev=${prev}`);
      fields = [
        { label: "HOST IDENTITY",           value: hostId },
        { label: "POLICY TIER",             value: policy },
        { label: "APPROVED IMAGE ROOT",     value: imgRoot },
        { label: "POLICY TIMESTAMP",        value: polTs },
        { label: "VIOLATION ROOT",          value: vioRoot },
        { label: "PREV MBBR TAG",           value: prev },
        { label: "MBBR-CR TAG",             value: receipt, highlight: true },
      ];
      break;
    }
    case "MBWC-CR": {
      const capHash   = await sha16(`webcrypto:algorithms:${browser}:ml-kem-768:ml-dsa-65:${ts}`);
      const mode      = browser === "FIREFOX" ? "WASM_POLYFILL" : "NATIVE_WEBCRYPTO";
      const paramFP   = await sha16(`ml-kem-768:security-param:${browser}:${ts}`);
      const wasmHash  = mode === "WASM_POLYFILL" ? await sha16(`wasm:pqc-lib:v2.1.0:${ts}`) : "NONE";
      const prev      = await sha16(`mbwc:prev:${meetingId}:${ts}`);
      const receipt   = await sha16(`mbwc-cr:part=${partId}:cap=${capHash}:mode=${mode}:param=${paramFP}:wasm=${wasmHash}:prev=${prev}`);
      fields = [
        { label: "PARTICIPANT IDENTITY",    value: partId },
        { label: "BROWSER CAPABILITY HASH", value: capHash },
        { label: "PQC IMPLEMENTATION MODE", value: mode },
        { label: "ALGORITHM PARAM FINGERPRINT", value: paramFP },
        { label: "WASM MODULE HASH",        value: wasmHash },
        { label: "PREV MBWC TAG",           value: prev },
        { label: "MBWC-CR TAG",             value: receipt, highlight: true },
      ];
      break;
    }
    case "MBWF-CR": {
      const wasmHash  = await sha16(`wasm-binary:pqc-mlkem768:v2.1.0:sha256:${ts}`);
      const libVer    = "2.1.0";
      const reason    = "MISSING_NATIVE_ML_KEM_768";
      const keyGenTs  = new Date().toISOString();
      const prev      = await sha16(`mbwf:prev:${meetingId}:${ts}`);
      const receipt   = await sha16(`mbwf-cr:part=${partId}:wasm=${wasmHash}:ver=${libVer}:reason=${reason}:keygen=${keyGenTs}:prev=${prev}`);
      fields = [
        { label: "PARTICIPANT IDENTITY",    value: partId },
        { label: "WASM MODULE HASH",        value: wasmHash },
        { label: "PQC LIBRARY VERSION",     value: libVer },
        { label: "FALLBACK TRIGGER REASON", value: reason },
        { label: "KEY GEN TIMESTAMP",       value: keyGenTs },
        { label: "PREV MBWF TAG",           value: prev },
        { label: "MBWF-CR TAG",             value: receipt, highlight: true },
      ];
      break;
    }
    case "MBKS-CR": {
      const pkHash    = await sha16(`spki-der:ml-dsa-65-pubkey:${browser}:${ts}`);
      const serAlgo   = browser === "SAFARI" ? "JWK" : "SPKI_DER";
      const engineCls = browser === "CHROME" || browser === "EDGE" ? "CHROMIUM" : browser === "FIREFOX" ? "GECKO" : "WEBKIT";
      const expTs     = new Date().toISOString();
      const prev      = await sha16(`mbks:prev:${meetingId}:${ts}`);
      const receipt   = await sha16(`mbks-cr:part=${partId}:pkHash=${pkHash}:ser=${serAlgo}:engine=${engineCls}:exp=${expTs}:prev=${prev}`);
      fields = [
        { label: "PARTICIPANT IDENTITY",    value: partId },
        { label: "PUBLIC KEY FORMAT HASH",  value: pkHash },
        { label: "SERIALIZATION ALGORITHM", value: serAlgo },
        { label: "BROWSER ENGINE CLASS",    value: engineCls },
        { label: "EXPORT TIMESTAMP",        value: expTs },
        { label: "PREV MBKS TAG",           value: prev },
        { label: "MBKS-CR TAG",             value: receipt, highlight: true },
      ];
      break;
    }
    case "MBPJ-CR": {
      const mbbgRef   = await sha16(`mbbg-cr:ref:${meetingId}`);
      const mbwcRef   = await sha16(`mbwc-cr:ref:${meetingId}`);
      const devAttest = await sha16(`device:webauthn:tpm2:${ts}`);
      const lobbyTs   = new Date().toISOString();
      const decision  = "JOINED";
      const prev      = await sha16(`mbpj:prev:${meetingId}:${ts}`);
      const receipt   = await sha16(`mbpj-cr:part=${partId}:mbbg=${mbbgRef}:mbwc=${mbwcRef}:dev=${devAttest}:lobby=${lobbyTs}:dec=${decision}:prev=${prev}`);
      fields = [
        { label: "PARTICIPANT IDENTITY",    value: partId },
        { label: "MBBG-CR REFERENCE",       value: mbbgRef },
        { label: "MBWC-CR REFERENCE",       value: mbwcRef },
        { label: "DEVICE ATTESTATION",      value: devAttest },
        { label: "LOBBY ENTRY TIMESTAMP",   value: lobbyTs },
        { label: "DECISION OUTCOME",        value: decision },
        { label: "PREV MBPJ TAG",           value: prev },
        { label: "MBPJ-CR TAG",             value: receipt, highlight: true },
      ];
      break;
    }
    case "MBBC-CR": {
      const tier      = background === "AI_GENERATED" ? "AI_GENERATED" : background === "BLUR" ? "BLUR" : background === "NONE" ? "NONE" : "STATIC_IMAGE";
      const provider  = await sha16(`provider:guardian-posse-library:${ts}`);
      const aiModel   = tier === "AI_GENERATED" ? await sha16(`ai-model:gp-bg-gen-v1:${ts}`) : "NONE";
      const contentH  = await sha16(`content:${background}:${ts}`);
      const prev      = await sha16(`mbbc:prev:${meetingId}:${ts}`);
      const receipt   = await sha16(`mbbc-cr:part=${partId}:tier=${tier}:provider=${provider}:ai=${aiModel}:content=${contentH}:prev=${prev}`);
      fields = [
        { label: "PARTICIPANT IDENTITY",    value: partId },
        { label: "CONTENT TIER",            value: tier },
        { label: "PROVIDER HASH",           value: provider },
        { label: "AI MODEL HASH",           value: aiModel },
        { label: "CONTENT HASH",            value: contentH },
        { label: "PREV MBBC TAG",           value: prev },
        { label: "MBBC-CR TAG",             value: receipt, highlight: true },
      ];
      break;
    }
    case "MBCB-CR": {
      const browsers  = ["CHROME", "SAFARI", "FIREFOX", "EDGE"];
      const other     = browsers.find(b => b !== browser) ?? "SAFARI";
      const initCap   = await sha16(`mbwc-cr:${browser}:${meetingId}`);
      const respCap   = await sha16(`mbwc-cr:${other}:${meetingId}`);
      const negoH     = await sha16(`algo-nego:${browser}<->${other}:ml-kem-768:${ts}`);
      const kemRoot   = await sha16(`kem-ciphertext:merkle:${meetingId}:${ts}`);
      const handshTs  = new Date().toISOString();
      const prev      = await sha16(`mbcb:prev:${meetingId}:${ts}`);
      const receipt   = await sha16(`mbcb-cr:init=${initCap}:resp=${respCap}:nego=${negoH}:kem=${kemRoot}:ts=${handshTs}:prev=${prev}`);
      fields = [
        { label: `INITIATOR CAP (${browser})`,   value: initCap },
        { label: `RESPONDER CAP (${other})`,      value: respCap },
        { label: "ALGO NEGOTIATION HASH",          value: negoH },
        { label: "KEM CIPHERTEXT ROOT",            value: kemRoot },
        { label: "HANDSHAKE TIMESTAMP",            value: handshTs },
        { label: "PREV MBCB TAG",                  value: prev },
        { label: "MBCB-CR TAG",                    value: receipt, highlight: true },
      ];
      break;
    }
    case "MBPA-CR": {
      const partRoot  = await sha16(`participants:merkle:${meetingId}:${ts}`);
      const kemSuite  = "ML-KEM-768";
      const dsaSuite  = "ML-DSA-65";
      const hashAlgo  = "SHA-384";
      const negoH     = await sha16(`param-negotiation:${kemSuite}:${dsaSuite}:${hashAlgo}:${ts}`);
      const hostH     = await sha16(`host:ml-dsa-65:${meetingId}:${ts}`);
      const prev      = await sha16(`mbpa:prev:${meetingId}:${ts}`);
      const receipt   = await sha16(`mbpa-cr:parts=${partRoot}:kem=${kemSuite}:dsa=${dsaSuite}:hash=${hashAlgo}:nego=${negoH}:host=${hostH}:prev=${prev}`);
      fields = [
        { label: "PARTICIPANT MERKLE ROOT", value: partRoot },
        { label: "AGREED KEM SUITE",        value: kemSuite },
        { label: "AGREED DSA SUITE",        value: dsaSuite },
        { label: "AGREED HASH ALGORITHM",   value: hashAlgo },
        { label: "NEGOTIATION TRANSCRIPT",  value: negoH },
        { label: "HOST AUTHORITY HASH",     value: hostH },
        { label: "PREV MBPA TAG",           value: prev },
        { label: "MBPA-CR TAG",             value: receipt, highlight: true },
      ];
      break;
    }
    default: {
      const roots = await Promise.all([
        "mbbg","mbbr","mbwc","mbwf","mbks","mbpj","mbbc","mbcb","mbpa"
      ].map(r => sha16(`${r}:chain-root:${meetingId}`)));
      const sessionH = await sha16(`session:${meetingId}:${ts}`);
      const auth     = await sha16(`declaring-authority:ml-dsa-65:${ts}`);
      const receipt  = await sha16(`mbsd-cr:${roots.join(":")}:session=${sessionH}:auth=${auth}`);
      fields = [
        ...roots.map((v, i) => ({
          label: `${["MBBG","MBBR","MBWC","MBWF","MBKS","MBPJ","MBBC","MBCB","MBPA"][i]} CHAIN ROOT`,
          value: v,
        })),
        { label: "SESSION HASH",            value: sessionH },
        { label: "DECLARING AUTH HASH",     value: auth },
        { label: "MBSD-CR TAG",             value: receipt, highlight: true },
      ];
    }
  }

  return { capability: cap, ms: Math.round(performance.now() - t0), fields };
}

const BROWSER_OPTIONS = ["CHROME", "FIREFOX", "SAFARI", "EDGE"];
const BG_OPTIONS = [
  { value: "VIRTUAL_IMAGE", label: "Virtual Image" },
  { value: "BLUR",          label: "Background Blur" },
  { value: "AI_GENERATED",  label: "AI Generated" },
  { value: "NONE",          label: "No Background" },
];

const INVENTIONS = [
  {
    gp: "GP-#810", id: "MBBG-CR", patent: PATENT_810,
    icon: Image, color: "#00FFC8",
    title: "Virtual Background Governance Receipt",
    standard: "NIST FIPS 203/204 · W3C WebCrypto API · NIST SP 800-53 AU-10",
    desc: "Background content hash + type + selection timestamp + session-key binding sealed at pre-join selection. The background you chose before clicking 'Join' is irrevocably committed to your identity. Mid-session background swaps create a new timestamped receipt — retroactive 'I had background X the whole time' claims are chain-detectable.",
    claims: ["Pre-join background commitment (retroactive background claim chain-detectable)", "Mid-session change receipt (silent background swap mid-meeting chain-detectable)", "Identity-background binding (impersonator background spoof chain-detectable)", "Session-key continuity (background committed across ML-KEM-768 session)"],
  },
  {
    gp: "GP-#811", id: "MBBR-CR", patent: PATENT_811,
    icon: ShieldCheck, color: "#A78BFA",
    title: "Background Replace/Blur Policy Receipt",
    standard: "NIST FIPS 204 ML-DSA · NIST SP 800-53 AC-3 · NIST SP 800-53 CM-7",
    desc: "Host seals the meeting-wide background policy (BLUR_ONLY / VIRTUAL_ONLY / ANY / NONE) + approved image Merkle root at meeting creation. Participants who join with out-of-policy backgrounds are chain-detectable — compliance evidence is produced without capturing any video frames.",
    claims: ["Host-policy commitment (retroactive policy change chain-detectable)", "Participant-policy binding (out-of-policy join detectable without video capture)", "Violation sealing (policy breach committed — denial of violation chain-detectable)", "Approved-image binding (exact approved set committed via Merkle root)"],
  },
  {
    gp: "GP-#812", id: "MBWC-CR", patent: PATENT_812,
    icon: Globe, color: "#60A5FA",
    title: "WebCrypto Cross-Browser Consistency Receipt",
    standard: "NIST FIPS 203 ML-KEM-768 · W3C WebCrypto API Level 1 · WebAssembly 2.0 · NSA CNSA 2.0",
    desc: "Browser capability fingerprint + PQC implementation mode (NATIVE_WEBCRYPTO / WASM_POLYFILL) + algorithm param fingerprint + WASM module hash sealed per participant. Chrome using native ML-KEM-768 and Firefox using a WASM polyfill are both committed — parameter drift and cross-browser downgrade attacks are chain-detectable at audit.",
    claims: ["Capability-attestation binding (NATIVE vs WASM substitution chain-detectable)", "Algorithm-param commitment (cross-browser parameter drift chain-detectable)", "WASM-module binding (polyfill module substitution mid-session chain-detectable)", "Cross-participant consistency (all MBWC-CR in session must match algorithm fingerprint)"],
  },
  {
    gp: "GP-#813", id: "MBWF-CR", patent: PATENT_813,
    icon: Cpu, color: "#F59E0B",
    title: "WASM PQC Fallback Receipt",
    standard: "NIST FIPS 203 ML-KEM-768 · WebAssembly 2.0 · W3C Subresource Integrity · NSA CNSA 2.0",
    desc: "WASM module hash + PQC library version + fallback trigger reason + key-generation timestamp sealed when a browser falls back to a WASM PQC polyfill. A compromised or substituted WASM module that silently downgrades the ML-KEM-768 implementation is chain-detectable before a single key exchange completes.",
    claims: ["WASM-integrity binding (module substitution chain-detectable)", "Fallback-reason sealing (forced-downgrade attack evidence sealed)", "Library-version binding (silent library downgrade chain-detectable)", "Keygen-timestamp sealing (TOCTOU substitution chain-detectable)"],
  },
  {
    gp: "GP-#814", id: "MBKS-CR", patent: PATENT_814,
    icon: Key, color: "#34D399",
    title: "Cross-Browser Key Serialization Receipt",
    standard: "NIST FIPS 204 ML-DSA-65 · RFC 5480 · RFC 8410 · W3C WebCrypto API · NIST SP 800-57",
    desc: "ML-DSA-65 public key format hash + serialization algorithm (SPKI_DER / JWK) + browser engine class sealed at export. Chrome, Firefox, and Safari differ in SubjectPublicKeyInfo DER edge cases — subtle cross-browser key-format attacks that cause verification failure without detection are chain-detectable from the serialization receipt.",
    claims: ["Key-format binding (cross-browser format substitution chain-detectable)", "SPKI byte commitment (subtle encoding attack chain-detectable)", "Engine-class binding (browser engine class committed without UA string disclosure)", "Export-timestamp sealing (post-export key substitution chain-detectable)"],
  },
  {
    gp: "GP-#815", id: "MBPJ-CR", patent: PATENT_815,
    icon: LogIn, color: "#EF4444",
    title: "Pre-Join Identity Seal Receipt",
    standard: "NIST FIPS 203/204 · NIST SP 800-63B AAL3 · W3C WebAuthn L3 · NIST SP 800-53 IA-2",
    desc: "Identity + MBBG-CR reference (background) + MBWC-CR reference (browser capability) + device attestation + lobby entry timestamp + join/decline decision sealed before session-key exchange. Entering the lobby is irrevocably committed — 'I never entered the meeting' is chain-detectable from the pre-join receipt alone.",
    claims: ["Lobby-presence commitment ('I never entered the meeting' chain-detectable)", "Pre-join bundle binding (background + browser + device committed before join)", "Decision sealing (join/decline committed — attendance records tamper-evident)", "Cross-chain continuity (MBPJ-CR references MBBG-CR and MBWC-CR — full pre-join state is one chain)"],
  },
  {
    gp: "GP-#816", id: "MBBC-CR", patent: PATENT_816,
    icon: Layers, color: "#F59E0B",
    title: "Background Content Tier Governance Receipt",
    standard: "NIST FIPS 204 ML-DSA · NIST SP 800-53 CM-7 · NIST AI RMF 1.0 MAP-2 · NIST SP 800-53 AU-10",
    desc: "Content tier (AI_GENERATED / STATIC_IMAGE / BLUR / NONE) + provider hash + AI model hash (when generated) + content hash sealed per background. AI-generated backgrounds carry a committed AI model hash — background provenance cannot be retroactively changed from AI_GENERATED to STATIC_IMAGE to evade enterprise policy.",
    claims: ["Tier-provenance binding (background provenance cannot be retroactively altered)", "AI-model binding (AI generation model committed — model substitution for policy evasion chain-detectable)", "Provider-source binding (unauthorized background source chain-detectable)", "Enterprise-tier enforcement (policy tier validated against MBBC-CR without video capture)"],
  },
  {
    gp: "GP-#817", id: "MBCB-CR", patent: PATENT_817,
    icon: ArrowLeftRight, color: "#00E5FF",
    title: "Cross-Browser Session Handshake Receipt",
    standard: "NIST FIPS 203 ML-KEM-768 · RFC 9180 HPKE · W3C WebCrypto API · NSA CNSA 2.0 · CNSSP-15",
    desc: "When Chrome talks to Safari or Firefox to Edge — the cross-browser ML-KEM-768 key exchange seals both participants' capability receipts + algorithm negotiation transcript + KEM ciphertext root. A MITM attack that downgrades one browser's PQC implementation during the cross-browser handshake is chain-detectable without accessing the shared secret.",
    claims: ["Cross-browser handshake binding (both capability receipts committed — browser-asymmetric downgrade chain-detectable)", "Algorithm-negotiation sealing (forced-downgrade via negotiation manipulation chain-detectable)", "KEM-ciphertext commitment (ciphertext substitution attack chain-detectable without secret exposure)", "Cross-pair verifiability (any auditor verifies the handshake without accessing keying material)"],
  },
  {
    gp: "GP-#818", id: "MBPA-CR", patent: PATENT_818,
    icon: Settings2, color: "#A78BFA",
    title: "PQC Parameter Agreement Receipt",
    standard: "NIST FIPS 203/204 · NSA CNSA 2.0 · CNSSP-15 · IETF TLS 1.3 RFC 8446 · NIST SP 800-57",
    desc: "Session-wide agreed KEM suite (ML-KEM-768 or ML-KEM-1024) + DSA suite (ML-DSA-65 or ML-DSA-87) + hash algorithm + participant Merkle root + negotiation transcript sealed by the host. A participant who silently used ML-KEM-512 instead of the agreed ML-KEM-768 is chain-detectable from the single parameter-agreement receipt.",
    claims: ["Session-wide param agreement (per-participant downgrade chain-detectable from one receipt)", "KEM-suite sealing (ML-KEM-768 → ML-KEM-512 downgrade chain-detectable)", "DSA-suite sealing (signature-scheme downgrade chain-detectable)", "Negotiation-transcript binding (post-negotiation param substitution chain-detectable)"],
  },
  {
    gp: "GP-#819", id: "MBSD-CR", patent: PATENT_819,
    icon: Globe, color: "#00FFC8",
    title: "Meeting Browser & Background Sovereignty Declaration",
    standard: "NIST FIPS 203/204 · NSA CNSA 2.0 · W3C WebCrypto API · GDPR Art. 5(1)(f) · DoD 8523.01",
    desc: "Master cross-capability seal binding all 9 FAM-MB chain roots + session hash + declaring authority ML-DSA-65. Any auditor verifies that the meeting maintained ML-KEM-768 consistency across all browser implementations and enforced background governance — from one receipt, without accessing video frames, shared secrets, or browser internals.",
    claims: ["Nine-layer browser/background binding (silent compromise of any layer chain-detectable)", "Single-receipt auditability (full FAM-MB posture verified without per-layer access)", "Cross-browser declaration (ML-KEM-768 cross-browser consistency verified from one receipt)", "Background-compliance evidence (full background posture verifiable without video frame access — privacy-preserving)"],
  },
];

export default function MeetingBrowserHub() {
  const [running, setRunning] = useState(false);
  const [demo, setDemo] = useState<MbDemo | null>(null);
  const [selectedCap, setSelectedCap] = useState("MBBG-CR");
  const [meetingId, setMeetingId] = useState("GP-DAILY-STANDUP-7");
  const [browser, setBrowser] = useState("CHROME");
  const [background, setBackground] = useState("BLUR");
  const [expanded, setExpanded] = useState<string | null>(null);

  const runDemo = useCallback(async () => {
    setRunning(true);
    setDemo(null);
    await new Promise(r => setTimeout(r, 400));
    const d = await runMbDemo({ cap: selectedCap, meetingId, browser, background });
    setDemo(d);
    setRunning(false);
  }, [selectedCap, meetingId, browser, background]);

  return (
    <div className="min-h-screen bg-[#050A14] text-white relative overflow-hidden">
      <div className="pcm-grid-bg" />

      {/* ── Hero ── */}
      <section className="relative z-10 pt-20 pb-14 px-4 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#00FFC8]/30 bg-[#00FFC8]/10 text-[#00FFC8] text-xs font-mono mb-5">
          <Video className="w-3 h-3" />
          FAM-MB · GP-#810–#819 · PCM-DCXCVII–DCCVI · 10 Inventions
        </div>
        <h1 className="text-4xl md:text-6xl font-black leading-tight mb-4">
          Your Background, Every Browser —<br />
          <span className="text-[#00FFC8]">PQC-Sealed Before You Join.</span>
        </h1>
        <p className="text-lg text-white/55 max-w-2xl mx-auto mb-8">
          10 patent-backed receipts covering virtual backgrounds (like Zoom, but tamper-evident),
          cross-browser ML-KEM-768 consistency between Chrome, Firefox, Safari and Edge, WASM
          fallback integrity, and pre-join identity sealing — so every action before you click
          "Join" is irrevocably committed.
        </p>

        {/* Before/After comparison */}
        <div className="max-w-4xl mx-auto mb-8 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Zoom-style today */}
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-5 text-left">
            <div className="text-[13px] font-mono text-white/30 uppercase tracking-widest mb-3">Standard Video Platform Today</div>
            {/* Fake camera preview */}
            <div className="rounded-lg bg-black/60 border border-white/10 aspect-video mb-3 flex items-center justify-center relative overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-br from-slate-800 to-slate-900" />
              <div className="relative z-10 text-center">
                <Monitor className="w-8 h-8 text-white/20 mx-auto mb-2" />
                <div className="text-xs text-white/30 font-mono">Camera Preview</div>
              </div>
              <div className="absolute bottom-2 left-2 right-2 flex gap-1.5">
                {["🌁 City", "🏠 Home", "🌊 Beach", "⚙️ Blur"].map(b => (
                  <div key={b} className="flex-1 text-[8px] bg-white/10 rounded px-1 py-0.5 text-white/40 text-center truncate">{b}</div>
                ))}
              </div>
            </div>
            <ul className="space-y-1 text-white/40 text-xs">
              <li className="flex items-start gap-1.5"><span className="text-red-400 mt-0.5">✗</span> Background selection — no cryptographic commitment</li>
              <li className="flex items-start gap-1.5"><span className="text-red-400 mt-0.5">✗</span> Firefox vs Chrome — algorithm consistency unverified</li>
              <li className="flex items-start gap-1.5"><span className="text-red-400 mt-0.5">✗</span> WASM polyfill — integrity unknown at key exchange</li>
              <li className="flex items-start gap-1.5"><span className="text-red-400 mt-0.5">✗</span> Pre-join lobby — "I was never there" unverifiable</li>
            </ul>
          </div>

          {/* FAM-MB */}
          <div className="rounded-xl border border-[#00FFC8]/20 bg-[#00FFC8]/5 p-5 text-left">
            <div className="text-[13px] font-mono text-[#00FFC8]/60 uppercase tracking-widest mb-3">FAM-MB + Guardian Posse™ Messenger</div>
            <div className="rounded-lg border border-[#00FFC8]/20 bg-black/40 aspect-video mb-3 flex items-center justify-center relative overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-br from-[#00FFC8]/5 to-black/80" />
              <div className="relative z-10 text-center">
                <div className="w-10 h-10 rounded-full bg-[#00FFC8]/20 border border-[#00FFC8]/40 flex items-center justify-center mx-auto mb-2">
                  <Lock className="w-5 h-5 text-[#00FFC8]" />
                </div>
                <div className="text-xs text-[#00FFC8]/70 font-mono">MBBG-CR sealed</div>
                <div className="text-[13px] text-white/30 font-mono mt-0.5">background hash committed</div>
              </div>
              <div className="absolute bottom-2 left-2 right-2 flex gap-1.5">
                {["🌁 City ✓", "🏠 Home ✓", "⚙️ Blur ✓", "❌ AI-gen"].map(b => (
                  <div key={b} className="flex-1 text-[8px] bg-[#00FFC8]/10 border border-[#00FFC8]/20 rounded px-1 py-0.5 text-[#00FFC8]/60 text-center truncate">{b}</div>
                ))}
              </div>
            </div>
            <ul className="space-y-1 text-white/60 text-xs">
              <li className="flex items-start gap-1.5"><span className="text-[#00FFC8] mt-0.5">✓</span> MBBG-CR: background hash + identity sealed pre-join</li>
              <li className="flex items-start gap-1.5"><span className="text-[#00FFC8] mt-0.5">✓</span> MBWC-CR: NATIVE vs WASM mode committed per browser</li>
              <li className="flex items-start gap-1.5"><span className="text-[#00FFC8] mt-0.5">✓</span> MBWF-CR: WASM module SHA-256 sealed before keygen</li>
              <li className="flex items-start gap-1.5"><span className="text-[#00FFC8] mt-0.5">✓</span> MBPJ-CR: lobby presence irrevocably committed</li>
            </ul>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={async () => {
              const bundle = buildDemoBundle("GP™ Secure Meet", "Browser & background governance — ML-KEM-768 + ML-DSA-65", [{ label: "CHAIN", value: "MBBG-CR · MBXB-CR · MBPJ-CR" }, { label: "STANDARD", value: "FAM-MB GP-#810–#819" }]);
              await openWithBundle(bundle);
            }}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#00FFC8] text-black font-bold text-sm hover:bg-[#00E5B0] transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
            Open Messenger — Join a Meeting
          </button>
          <Link
            href="/live-meeting-governance"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-white/20 text-white/80 font-semibold text-sm hover:border-[#00FFC8]/50 hover:text-white transition-colors"
          >
            <Video className="w-4 h-4" />
            FAM-ML Meeting Governance (10 inv)
            <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* ── Cross-browser PQC explainer ── */}
      <section className="relative z-10 py-10 px-4 bg-white/[0.02] border-y border-white/10">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-lg font-bold text-center mb-2 text-white/90">The Cross-Browser PQC Problem — Solved</h2>
          <p className="text-sm text-white/40 text-center mb-6">Every browser implements WebCrypto differently. FAM-MB seals the gap.</p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { browser: "Chrome", mode: "NATIVE_WEBCRYPTO", color: "#34D399", note: "ML-KEM-768 native since 124" },
              { browser: "Firefox", mode: "WASM_POLYFILL", color: "#F59E0B", note: "WASM fallback → MBWF-CR sealed" },
              { browser: "Safari", mode: "NATIVE_WEBCRYPTO", color: "#60A5FA", note: "WebKit native, JWK format → MBKS-CR" },
              { browser: "Edge", mode: "NATIVE_WEBCRYPTO", color: "#A78BFA", note: "Chromium base, SPKI-DER → MBKS-CR" },
            ].map(b => (
              <div key={b.browser} className="rounded-lg border border-white/10 bg-white/[0.03] p-4 text-center">
                <div className="text-2xl mb-2">
                  {b.browser === "Chrome" ? "🌐" : b.browser === "Firefox" ? "🦊" : b.browser === "Safari" ? "🧭" : "🔷"}
                </div>
                <div className="text-sm font-bold text-white/85 mb-1">{b.browser}</div>
                <div className="text-[13px] font-mono px-2 py-0.5 rounded border mb-2 inline-block" style={{ color: b.color, borderColor: `${b.color}40`, background: `${b.color}12` }}>
                  {b.mode}
                </div>
                <div className="text-[13px] text-white/35 leading-snug">{b.note}</div>
              </div>
            ))}
          </div>
          <div className="mt-4 text-center">
            <div className="inline-flex items-center gap-2 text-xs text-white/40 font-mono">
              <span className="text-[#00FFC8]">MBWC-CR</span> + <span className="text-[#00FFC8]">MBWF-CR</span> + <span className="text-[#00FFC8]">MBKS-CR</span> + <span className="text-[#00FFC8]">MBCB-CR</span> + <span className="text-[#00FFC8]">MBPA-CR</span>
              <span className="text-white/25">= all browser-consistency gaps sealed in one receipt chain</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── 10 Invention Cards ── */}
      <section className="relative z-10 py-12 px-4">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-xl font-bold text-center mb-2 text-white/90">10 Browser & Background Governance Capabilities</h2>
          <p className="text-sm text-white/40 text-center mb-8 font-mono">Click any card to expand the patent claims</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {INVENTIONS.map(inv => {
              const isOpen = expanded === inv.id;
              return (
                <div
                  key={inv.id}
                  className="rounded-xl border border-white/10 bg-white/[0.03] hover:border-white/20 transition-colors cursor-pointer"
                  onClick={() => setExpanded(isOpen ? null : inv.id)}
                >
                  <div className="p-5">
                    <div className="flex items-start gap-4">
                      <div className="p-2.5 rounded-xl shrink-0" style={{ background: `${inv.color}18` }}>
                        <inv.icon className="w-5 h-5" style={{ color: inv.color }} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span className="text-[13px] font-mono" style={{ color: `${inv.color}99` }}>{inv.gp} · {inv.id}</span>
                          <span className="text-[13px] font-mono text-white/25">stage: {inv.patent.stage}</span>
                        </div>
                        <h3 className="text-sm font-bold text-white/90 mb-1">{inv.title}</h3>
                        <p className="text-[13px] text-white/40 font-mono mb-2">{inv.standard}</p>
                        <p className="text-xs text-white/55 leading-relaxed">{inv.desc}</p>
                      </div>
                      <div className="shrink-0 text-white/30">
                        {isOpen ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </div>
                    </div>
                    {isOpen && (
                      <div className="mt-4 pt-4 border-t border-white/10">
                        <p className="text-[13px] font-mono text-white/40 uppercase tracking-widest mb-2">Claims</p>
                        <ul className="space-y-1.5">
                          {inv.claims.map((c, i) => (
                            <li key={i} className="flex items-start gap-2 text-xs text-white/60">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: inv.color }} />
                              {c}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Live Receipt Demo ── */}
      <section className="relative z-10 py-14 px-4 bg-white/[0.02] border-y border-white/10">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-8">
            <span className="text-xs font-mono text-[#00FFC8]/60 uppercase tracking-widest">FAM-MB · Live Browser Demo</span>
            <h2 className="text-2xl font-bold text-white/90 mt-2">Seal Any Background or Browser Receipt — Now</h2>
            <p className="text-sm text-white/45 mt-2">
              Select a browser, a background type, and any FAM-MB capability. The receipt is
              generated live in your browser using WebCrypto SHA-256 — the same API that governs
              the ML-KEM-768 key exchange.
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
              <div>
                <label className="text-xs text-white/50 font-mono mb-1 block">CAPABILITY</label>
                <select
                  value={selectedCap}
                  onChange={e => setSelectedCap(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-white/10 bg-black/40 text-sm font-mono text-white/90 focus:outline-none focus:border-[#00FFC8]/50"
                >
                  {INVENTIONS.map(inv => (
                    <option key={inv.id} value={inv.id}>{inv.id} — {inv.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-white/50 font-mono mb-1 block">MEETING ID</label>
                <input
                  value={meetingId}
                  onChange={e => setMeetingId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-white/10 bg-black/40 text-sm font-mono text-white/90 focus:outline-none focus:border-[#00FFC8]/50"
                />
              </div>
              <div>
                <label className="text-xs text-white/50 font-mono mb-1 block">BROWSER</label>
                <select
                  value={browser}
                  onChange={e => setBrowser(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-white/10 bg-black/40 text-sm font-mono text-white/90 focus:outline-none focus:border-[#00FFC8]/50"
                >
                  {BROWSER_OPTIONS.map(b => <option key={b} value={b}>{b}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-white/50 font-mono mb-1 block">BACKGROUND TYPE</label>
                <select
                  value={background}
                  onChange={e => setBackground(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-white/10 bg-black/40 text-sm font-mono text-white/90 focus:outline-none focus:border-[#00FFC8]/50"
                >
                  {BG_OPTIONS.map(b => <option key={b.value} value={b.value}>{b.label}</option>)}
                </select>
              </div>
            </div>

            <button
              onClick={runDemo}
              disabled={running}
              className="w-full py-2.5 rounded-lg bg-[#00FFC8] text-black font-bold text-sm hover:bg-[#00E5B0] disabled:opacity-50 transition-colors flex items-center justify-center gap-2 mb-5"
            >
              {running ? (
                <><span className="animate-spin w-4 h-4 border-2 border-black/30 border-t-black rounded-full inline-block" /> Sealing…</>
              ) : (
                <><Zap className="w-4 h-4" /> Seal Receipt</>
              )}
            </button>

            {demo && (
              <div className="space-y-2 font-mono text-xs">
                <div className="flex items-center gap-2 text-[#00FFC8] font-semibold mb-3">
                  <CheckCircle2 className="w-4 h-4" />
                  {demo.capability} sealed in {demo.ms} ms — via WebCrypto SHA-256
                </div>
                {demo.fields.map(f => (
                  <div key={f.label} className={`flex gap-3 p-2 rounded ${f.highlight ? "bg-[#00FFC8]/10 border border-[#00FFC8]/30" : "bg-black/20"}`}>
                    <span className="text-white/35 w-56 shrink-0">{f.label}</span>
                    <span className={f.highlight ? "text-[#00FFC8] break-all" : "text-white/70 break-all"}>{f.value}</span>
                  </div>
                ))}
                <p className="text-white/25 pt-2">Changing the browser, background, or meeting ID changes the receipt tag.</p>
              </div>
            )}

            {!demo && !running && (
              <p className="text-xs text-white/25 text-center py-3">Select options above and click "Seal Receipt"</p>
            )}
          </div>
        </div>
      </section>

      {/* ── Pre-join flow ── */}
      <section className="relative z-10 py-14 px-4">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-xl font-bold text-center mb-2 text-white/90">Pre-Join — Every Step Sealed</h2>
          <p className="text-sm text-white/40 text-center mb-8">Before you ever click "Join", your background, browser, and identity are committed</p>
          <div className="relative">
            <div className="absolute left-5 top-0 bottom-0 w-px bg-[#00FFC8]/15" />
            <div className="space-y-4">
              {[
                { icon: Image,          id: "MBBG-CR", step: "Choose your background",                detail: "Virtual image / blur / AI-generated / none → content hash + type sealed" },
                { icon: Layers,         id: "MBBC-CR", step: "Background tier committed",             detail: "AI_GENERATED / STATIC_IMAGE / BLUR / NONE + provider + AI model hash sealed" },
                { icon: Globe,          id: "MBWC-CR", step: "Browser capability attested",           detail: "NATIVE_WEBCRYPTO or WASM_POLYFILL + algorithm param fingerprint sealed" },
                { icon: Cpu,            id: "MBWF-CR", step: "WASM fallback integrity sealed (if used)", detail: "WASM module SHA-256 + library version committed before key generation" },
                { icon: Key,            id: "MBKS-CR", step: "Key serialization format committed",    detail: "ML-DSA-65 SPKI-DER or JWK format + browser engine class sealed at export" },
                { icon: ShieldCheck,    id: "MBBR-CR", step: "Host background policy enforced",       detail: "BLUR_ONLY / VIRTUAL_ONLY / ANY / NONE policy validated against your MBBG-CR" },
                { icon: LogIn,          id: "MBPJ-CR", step: "Pre-join seal — you enter the lobby",   detail: "Identity + MBBG-CR + MBWC-CR + device attestation sealed — lobby presence committed" },
                { icon: ArrowLeftRight, id: "MBCB-CR", step: "Cross-browser handshake (Chrome ↔ Safari)", detail: "Both capability receipts + negotiation transcript + KEM ciphertext root sealed" },
                { icon: Settings2,      id: "MBPA-CR", step: "PQC parameter agreement — all browsers", detail: "ML-KEM-768 + ML-DSA-65 + SHA-384 agreed by all participants — sealed by host" },
                { icon: Globe,          id: "MBSD-CR", step: "Sovereignty declaration",               detail: "All 9 FAM-MB chain roots + session hash → one receipt covers the full posture" },
              ].map(s => (
                <div key={s.id} className="flex items-start gap-4 relative">
                  <div className="w-10 h-10 rounded-full border border-[#00FFC8]/30 bg-[#00FFC8]/10 flex items-center justify-center shrink-0 z-10">
                    <s.icon className="w-4 h-4 text-[#00FFC8]" />
                  </div>
                  <div className="flex-1 pt-2">
                    <div className="text-sm font-semibold text-white/85">{s.step}</div>
                    <div className="text-xs text-white/40 mt-0.5 font-mono">{s.detail}</div>
                  </div>
                  <span className="text-[13px] font-mono border border-[#00FFC8]/25 bg-[#00FFC8]/8 text-[#00FFC8]/60 px-2 py-0.5 rounded mt-2.5 shrink-0">{s.id}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── MBSD-CR master seal ── */}
      <section className="relative z-10 py-12 px-4 border-t border-white/10">
        <div className="max-w-3xl mx-auto">
          <div className="p-6 rounded-xl border border-[#00FFC8]/30 bg-[#00FFC8]/8">
            <PcmCellGrid className="opacity-20 mb-4" />
            <div className="flex items-center gap-3 mb-3">
              <Globe className="w-6 h-6 text-[#00FFC8]" />
              <div>
                <span className="text-[13px] font-mono text-[#00FFC8]/60 uppercase tracking-widest block">GP-#819 · MBSD-CR · PCM-DCCVI · FAM-MB · MASTER</span>
                <h3 className="text-base font-bold text-white/90">Meeting Browser & Background Sovereignty Declaration</h3>
              </div>
            </div>
            <p className="text-sm text-white/55 leading-relaxed mb-4">
              MBSD-CR binds all 9 FAM-MB chain roots under one session hash. Any auditor, compliance
              team, or accreditor verifies that the meeting maintained ML-KEM-768 consistency across
              all browser implementations and enforced background governance — from one receipt,
              without accessing video frames, shared secrets, or browser internals.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {["MBBG-CR","MBBR-CR","MBWC-CR","MBWF-CR","MBKS-CR","MBPJ-CR","MBBC-CR","MBCB-CR","MBPA-CR"].map(r => (
                <span key={r} className="text-[13px] font-mono border border-[#00FFC8]/30 bg-[#00FFC8]/10 text-[#00FFC8]/70 px-2 py-0.5 rounded">{r}</span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="relative z-10 py-14 px-4 text-center border-t border-white/10">
        <h2 className="text-3xl font-black mb-4">
          Choose your background. Open any browser.<br />
          <span className="text-[#00FFC8]">PQC sealed before you join.</span>
        </h2>
        <p className="text-white/45 mb-8 max-w-xl mx-auto text-sm">
          From background selection through cross-browser ML-KEM-768 handshake — every step
          is committed before session-key exchange. Full governance evidence. No video capture needed.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={async () => {
              const bundle = buildDemoBundle("GP™ Secure Meet", "Browser governance receipt chain", [{ label: "CHAIN", value: "MBBG-CR · MBXB-CR · MBPJ-CR" }, { label: "STANDARD", value: "FAM-MB GP-#810–#819 · ML-KEM-768 + ML-DSA-65" }]);
              await openWithBundle(bundle);
            }}
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-lg bg-[#00FFC8] text-black font-black text-base hover:bg-[#00E5B0] transition-colors"
          >
            <Video className="w-5 h-5" />
            Join a Meeting
          </button>
          <Link
            href="/live-meeting-governance"
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-lg border border-white/20 text-white/80 font-semibold text-base hover:border-[#00FFC8]/50 hover:text-white transition-colors"
          >
            <Lock className="w-5 h-5" />
            FAM-ML — 10 Meeting Lifecycle Inventions
          </Link>
        </div>
        <div className="mt-8 text-xs text-white/20 font-mono">
          FAM-MB · GP-#810–#819 · PCM-DCXCVII–DCCVI · next free GP-#820
        </div>
      </section>
    </div>
  );
}
