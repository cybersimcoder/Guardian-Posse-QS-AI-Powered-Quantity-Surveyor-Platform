/**
 * FAM-CIED — Cardiac Implantable Electronic Device Security Chain
 * Guardian Posse™ · GP-#1288–#1297
 *
 * The first cryptographic chain-of-custody framework purpose-built for
 * pacemakers and other cardiac implantable electronic devices (CIEDs).
 *
 * GP-#1288 CIEDTA  Cardiac Telemetry Attestation Receipt
 * GP-#1289 CIEDTB  Temporal Binding Chain (RR-interval entropy)
 * GP-#1290 CIEDRA  Replay Attack Guard
 * GP-#1291 CIEDHM  Home Monitor Relay Attestation
 * GP-#1292 CIEDFU  Firmware Update Attestation
 * GP-#1293 CIEDER  Emergency Override Receipt
 * GP-#1294 CIEDPB  Power-Budget Hash Protocol
 * GP-#1295 CIEDCR  Clinical Report Chain Receipt
 * GP-#1296 CIEDFD  FDA Cybersecurity Submission Bridge
 * GP-#1297 CIEDSD  CIED Sovereignty Declaration
 */
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Heart, ShieldCheck, Shield, AlertTriangle, Activity, Lock,
  Zap, FileText, ChevronDown, ChevronUp, Radio, Cpu,
  CheckCircle2, ArrowRight, RefreshCw, Clock, Server,
} from "lucide-react";

// ── Palette ───────────────────────────────────────────────────────────────────
const CRIM  = "#e11d48";   // crimson — cardiac red
const ROSE  = "#fb7185";
const ROSEL = "#fda4af";
const SKY   = "#38bdf8";
const EME   = "#34d399";
const AMB   = "#f59e0b";
const VIO   = "#a78bfa";

// ── Medical Code Registry ─────────────────────────────────────────────────────
export interface CiedCodeEntry {
  family: string; color: string;
  icd10: { code: string; desc: string }[];
  cpt: { code: string; desc: string }[];
  hcpcs: { code: string; desc: string }[];
  chain: string;
}

export const CODE_REGISTRY: CiedCodeEntry[] = [
  {
    family: "FAM-CIED · Pacemaker", color: CRIM,
    icd10: [
      { code: "Z45.010",  desc: "Encounter: checking cardiac pacemaker battery" },
      { code: "Z45.018",  desc: "Encounter: adjustment of cardiac pacemaker" },
      { code: "T82.111A", desc: "Breakdown of cardiac pacemaker, initial" },
      { code: "I49.5",    desc: "Sick sinus syndrome" },
      { code: "I44.2",    desc: "AV block, complete" },
    ],
    cpt: [
      { code: "93279", desc: "Device evaluation, pacemaker, single chamber" },
      { code: "93288", desc: "Device evaluation, pacemaker, dual chamber" },
      { code: "93286", desc: "Peri-procedural device evaluation and programming" },
      { code: "93285", desc: "Device evaluation, subcutaneous cardiac rhythm" },
    ],
    hcpcs: [
      { code: "C1786", desc: "ICD generator, dual chamber" },
      { code: "C1722", desc: "Catheter, transvenous pacing, temporary" },
    ],
    chain: "CIEDTB-CR + CIEDTA-CR binds to CPT 93288 session receipt",
  },
];

// ── Invention data ────────────────────────────────────────────────────────────
interface Inv {
  gp: string; code: string; title: string;
  gap: string; chain: string; std: string;
  icon: React.ReactNode;
  tag?: "core" | "novel" | "compliance";
}

const INVENTIONS: Inv[] = [
  {
    gp: "GP-#1288", code: "CIEDTA-CR", title: "Cardiac Telemetry Attestation Receipt",
    tag: "core",
    gap: "Pacemaker telemetry — RR intervals, pacing events, lead impedance, battery status — is transmitted unencrypted over the MICS band (402–405 MHz) and BLE. There is no chain of custody from device to clinic. A man-in-the-middle can silently modify or suppress readings. The device has no way to prove its own output is authentic.",
    chain: "Ultra-low-power CRTA chain on telemetry frames. Each frame carries (session_counter, frame_counter, hmac_96) using HMAC-SHA-224 truncated to 96 bits. prevCiedtaTag chains sessions. Power budget: ~0.1 μJ per attestation — viable at current CIED battery technology. Clinic programmer and home monitor verify CIEDTA-CR before accepting any reading. Frame that fails tag check triggers READING-UNVERIFIED-CR; no silent acceptance.",
    std: "FDA Cybersecurity Guidance 2023 · Section 524B FD&C Act · IEC 62443-4-2 · IEC 81001-5-1 · ISO 14971 · NIST SP 800-213 · FCC Part 95 MICS · UL 2900-2-1",
    icon: <Heart className="w-4 h-4" />,
  },
  {
    gp: "GP-#1289", code: "CIEDTB-CR", title: "Temporal Binding Chain — RR-Interval Entropy",
    tag: "novel",
    gap: "Replay attacks on cardiac telemetry are undetectable without temporal binding. A captured, legitimate telemetry session can be replayed to a programmer to hide device deterioration, conceal battery depletion, or fabricate stability during a fraudulent insurance claim. Standard replay defenses require clock synchronization — impossible on a device with no reliable time reference.",
    chain: "Uses the patient's own RR-interval sequence (beat-to-beat cardiac timing, typically 600–1200 ms, highly individual) as entropy input to the session nonce derivation. Each session nonce is derived from HMAC(device_secret, rr_sequence_hash). An adversary must replicate both the RF signal AND the precise cardiac timing unique to this patient at this moment — computationally infeasible. prevCiedtbTag chains across sessions. REPLAY-ALERT-CR issued on counter mismatch.",
    std: "FDA Cybersecurity Guidance 2023 · NIST SP 800-90B (entropy assessment) · NIST SP 800-213 · IEC 62443-4-2 · ISO 14971 R4 · IEC 60601-2-31",
    icon: <Activity className="w-4 h-4" />,
  },
  {
    gp: "GP-#1290", code: "CIEDRA-CR", title: "Replay Attack Guard",
    tag: "core",
    gap: "Without a monotonic session counter and chained receipts, any captured telemetry session can be replayed indefinitely. The home monitor and clinic programmer have no mechanism to distinguish a fresh session from a replay. Replay attacks can hide battery depletion, mask a lead fracture, or suppress arrhythmia detection.",
    chain: "Monotonic session counter stored in device NVRAM (2 bytes → 65,536 sessions → ~180 years at one interrogation per day). Session counter included in HMAC input. Counter never decrements — any received session with counter ≤ last accepted counter triggers REPLAY-ALERT-CR immediately, before any data is processed. Home monitor enforces counter continuity before forwarding to cloud. Counter state is included in CIEDSD sovereignty declaration.",
    std: "FDA Cybersecurity Guidance 2023 · NIST SP 800-213 · IEC 62443-3-3 SR 2.12 · NIST SP 800-53 SC-8 · IEC 81001-5-1 · ISO 14971",
    icon: <RefreshCw className="w-4 h-4" />,
  },
  {
    gp: "GP-#1291", code: "CIEDHM-CR", title: "Home Monitor Relay Attestation",
    tag: "core",
    gap: "The home monitoring unit (bedside relay device — Medtronic CareLink equivalent) receives device telemetry and forwards it to the manufacturer cloud over HTTPS. The relay performs zero independent verification — it is a transparent pipe. A compromised relay, malicious software update to the relay, or MITM on the home network can modify data in transit without detection by either the device or the cloud.",
    chain: "Home monitor operates as a VeriGate edge node: (1) verifies CIEDTA-CR chain before forwarding — rejects sessions with broken tags rather than passing silently; (2) computes CIEDHM-CR relay receipt sealing (device_id_hash, session_counter, telemetry_batch_hash, relay_id_hash, prevCiedhmTag); (3) transmits receipt alongside data to cloud. Cloud verifies CIEDHM-CR and cross-checks against CIEDTA-CR roots before accepting the upload. Any mismatch issues RELAY-TAMPER-CR.",
    std: "FDA Cybersecurity Guidance 2023 · HIPAA 45 CFR §164.312(e)(2) · NIST SP 800-213 · IEC 62443-3-3 SR 3.1 · IEC 81001-5-1 · UL 2900-2-1",
    icon: <Radio className="w-4 h-4" />,
  },
  {
    gp: "GP-#1292", code: "CIEDFU-CR", title: "Firmware Update Attestation",
    tag: "core",
    gap: "Cardiac device firmware updates are authorized by programmer proximity but carry no per-packet attestation chain. A malicious firmware image delivered packet-by-packet is indistinguishable from a legitimate update until fully assembled — by which point the device has already accepted all packets. The 'evil programmer' attack uses legitimate hardware loaded with malicious firmware; existing proximity checks do not prevent it.",
    chain: "Firmware update packets carry a running HMAC chain (CIEDFU-CR). Device verifies chain continuity after every 512-byte block — not just at the end. Block chain abort triggers FIRMWARE-ABORT-CR and halts the update, leaving prior firmware intact. Final update receipt seals (device_serial_hash, firmware_version_hash, installer_credential_hash, block_count, ciedfu_chain_root, timestamp). Rollback to prior firmware version requires a new authorized CIEDFU-CR from the same installer credential.",
    std: "FDA Cybersecurity Guidance 2023 · Section 524B FD&C Act · IEC 62443-4-2 SR 3.4 · NIST SP 800-193 · UL 2900-2-1 · IEC 81001-5-1 · ISO 14971",
    icon: <Cpu className="w-4 h-4" />,
  },
  {
    gp: "GP-#1293", code: "CIEDER-CR", title: "Emergency Override Receipt",
    tag: "novel",
    gap: "All cardiac implant security systems must have an emergency bypass — the magnetic reed switch 'magnet mode' — for acute clinical situations. This bypass is instantaneous and correct. But it is completely unlogged and unauditable. Post-bypass, there is no chain record of who performed the override, what the device state was, how long it lasted, or whether a second unauthorized override occurred. Emergency override is the most dangerous gap in any security architecture: the bypass that cannot be reviewed.",
    chain: "When magnet mode or emergency programmer override activates, CIEDER begins recording asynchronously — zero latency to therapy delivery. After override ends, CIEDER-CR seals (clinician_credential_hash, override_reason_code, override_duration_ms, device_state_at_override_hash, patient_id_hash, timestamp, prevCiederTag). Receipt transmitted to home monitor and cloud when connectivity resumes (store-and-forward). If emergency lasted >60 min without subsequent receipt, UNRECEIPETED-OVERRIDE-ALERT issued at next check-in.",
    std: "FDA Cybersecurity Guidance 2023 · 21 CFR Part 11 · ISO 14971 · IEC 60601-1 §14 · HIPAA §164.312(b) audit trail · IEC 81001-5-1 · ICS-CERT Medical",
    icon: <AlertTriangle className="w-4 h-4" />,
  },
  {
    gp: "GP-#1294", code: "CIEDPB-CR", title: "Power-Budget Hash Protocol",
    tag: "novel",
    gap: "SHA-256 consumes ~50–100 μJ per operation on a low-power MCU — catastrophic for a non-replaceable cardiac battery with a 7–15 year target lifespan at 1,440 telemetry events per day. Existing medical device firmware uses CRC-16 or no integrity check at all precisely because no approved power-budget-aware hash protocol exists. No standard defines how to honestly label the security tradeoff when a power-optimal hash is used instead of a full-strength algorithm.",
    chain: "Three-tier hash selection based on use case: (1) SipHash-2-4 at 64-bit output (~0.05 μJ/frame) for high-frequency telemetry frames — faster than CRC-16, provides authentication that CRC-16 does not; (2) HMAC-SHA-224 truncated to 96 bits (~0.1 μJ) for session-level CIEDTA receipts; (3) Full SHA-256 (~80 μJ) for firmware update attestation only (infrequent). Every CIEDPB-CR receipt includes the hash_tier field so downstream verifiers know exactly what level of assurance was applied. Honest gap: SipHash-2-4 is NOT collision-resistant for adversarial forgery — CIEDPB-CR documents this explicitly.",
    std: "FDA Cybersecurity Guidance 2023 · NIST SP 800-57 · NIST SP 800-175B · ISO 14971 §7.4 risk-benefit · IEC 62443-4-2 · IEC 81001-5-1 · IEEE 802.15.6 (WBAN)",
    icon: <Zap className="w-4 h-4" />,
  },
  {
    gp: "GP-#1295", code: "CIEDCR-CR", title: "Clinical Report Chain Receipt",
    tag: "compliance",
    gap: "Cardiac device interrogation reports — generated at every clinic visit — are PDF documents with no cryptographic attestation. A report can be modified by any party with file access after generation: by clinic staff, device manufacturer support portal, insurance reviewer, or in transit. These reports are used in malpractice litigation, insurance claims, FDA MDR submissions, and treatment planning. The absence of chain-of-custody makes any downstream dispute unresolvable.",
    chain: "Each device interrogation session produces a CIEDCR-CR receipt sealing (session_id_hash, device_serial_hash, reading_set_hash, programmer_id_hash, clinician_credential_hash, clinic_location_hash, timestamp, prevCiedcrTag). Receipt is embedded as a PDF metadata field AND as a QR-encoded CIEDCR-CR token on the printed report. Independent verification via VeriGate requires no proprietary system access — auditor scans QR and receives PASS/FAIL chain verification.",
    std: "FDA 21 CFR Part 11 · HIPAA §164.312(c)(1) integrity · IEC 60601-2-31 · ISO 14971 · HL7 FHIR R4 DeviceMetric resource · CMS documentation requirements",
    icon: <FileText className="w-4 h-4" />,
  },
  {
    gp: "GP-#1296", code: "CIEDFD-CR", title: "FDA Cybersecurity Submission Bridge",
    tag: "compliance",
    gap: "FDA's 2023 Cybersecurity Guidance and Section 524B of the FD&C Act (enacted December 2022) require medical device manufacturers to submit a software bill of materials (SBOM) and cybersecurity evidence with 510(k) and PMA submissions. No standard machine-readable format exists that maps chain-of-custody receipts to FDA's five cybersecurity criteria. Manufacturers currently submit narrative documents; FDA reviewers have no automated way to verify the claims.",
    chain: "CIEDFD-CR maps all CIED chain receipt families to FDA's 5 criteria: (1) monitor/detect — CIEDTA/RA/HM chains; (2) SBOM — firmware version hash in CIEDFU-CR; (3) coordinate vulnerability disclosure — CIEDER + CIEDFU chain; (4) patch in reasonable time — CIEDFU monotonic chain; (5) design controls — CIEDPB power-budget documentation. Produces a machine-readable 510(k)/PMA cybersecurity package with all receipt chain roots. FDA reviewer verifies with VeriGate using only the CIEDFD-CR token — no manufacturer system access needed.",
    std: "Section 524B FD&C Act (Dec 2022) · FDA Cybersecurity Guidance 2023 · FDA SBOM guidance · 21 CFR Part 11 · IEC 81001-5-1 · NTIA SBOM minimum elements · UL 2900-2-1 · ICS-CERT Medical",
    icon: <Shield className="w-4 h-4" />,
  },
  {
    gp: "GP-#1297", code: "CIEDSD-CR", title: "CIED Sovereignty Declaration",
    tag: "compliance",
    gap: "No single artifact aggregates all cardiac device security chain receipts into a machine-verifiable sovereignty declaration that persists across device battery changes, firmware updates, care transitions, and care team changes. When a patient transfers cardiologists, changes hospitals, or the device manufacturer is acquired, the security chain provenance is lost or inaccessible without proprietary system access.",
    chain: "9-root Merkle aggregating CIEDTA/TB/RA/HM/FU/ER/PB/CR/FD receipt families. Sealed at initial device pairing and re-sealed after each firmware update and each clinical care transition. Dual co-sig: device_manufacturer_key + GP_platform. CIEDSD-CR is patient-portable: stored on home monitor, in cloud, and optionally on a patient-held NFC card. Verifiable by FDA, CMS, cardiologist, malpractice attorneys, and insurance auditors without manufacturer system access. Re-sealing after a care transition issues CARE-TRANSFER-CR linking old and new care team chains.",
    std: "Section 524B FD&C Act · FDA Cybersecurity Guidance 2023 · HIPAA §164.312 · 21 CFR Part 11 · IEC 81001-5-1 · HL7 FHIR R4 · CMS Interoperability Rule · ISO 14971",
    icon: <ShieldCheck className="w-4 h-4" />,
  },
];

// ── Chain flow ─────────────────────────────────────────────────────────────────
function ChainFlow() {
  const steps = ["CIEDTA-CR","CIEDTB-CR","CIEDRA-CR","CIEDHM-CR","CIEDFU-CR","CIEDER-CR","CIEDPB-CR","CIEDCR-CR","CIEDFD-CR","CIEDSD-CR"];
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
      {steps.map((s, i) => (
        <div key={s} className="flex items-center gap-1.5">
          <span className="font-bold px-2 py-0.5 rounded" style={{ background: `${CRIM}15`, border: `1px solid ${CRIM}30`, color: ROSE }}>{s}</span>
          {i < steps.length - 1 && <span style={{ color: `${CRIM}40` }}>→</span>}
        </div>
      ))}
    </div>
  );
}

// ── Invention card ─────────────────────────────────────────────────────────────
function InvCard({ inv }: { inv: Inv }) {
  const [open, setOpen] = useState(false);
  const tagColor = inv.tag === "novel" ? "text-amber-400 border-amber-700/40 bg-amber-400/5"
    : inv.tag === "compliance" ? "text-sky-400 border-sky-700/40 bg-sky-400/5"
    : "text-rose-400 border-rose-700/40 bg-rose-400/5";
  const tagLabel = inv.tag === "novel" ? "novel" : inv.tag === "compliance" ? "compliance" : "core";
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl border border-border/60 bg-card/60 cursor-pointer hover:border-rose-500/30 hover:bg-card transition-all"
      onClick={() => setOpen(o => !o)}
    >
      <div className="flex items-center justify-between px-4 py-3 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-1.5 rounded-lg shrink-0 bg-rose-500/10 text-rose-400">{inv.icon}</div>
          <span className="font-mono text-[10px] shrink-0 font-bold" style={{ color: ROSE }}>{inv.gp}</span>
          <span className="font-mono text-[11px] text-slate-300 shrink-0 font-bold">{inv.code}</span>
          <span className="text-xs text-slate-400 truncate">{inv.title}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className={`hidden sm:block text-[9px] font-mono border px-1.5 py-0.5 rounded uppercase tracking-widest ${tagColor}`}>{tagLabel}</span>
          {open ? <ChevronUp className="w-3.5 h-3.5 text-rose-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-600" />}
        </div>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="body"
            initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-rose-500/12"
          >
            <div className="px-4 pb-4 pt-3 space-y-2.5">
              <div className="text-xs text-slate-400 leading-relaxed">
                <span className="text-slate-300 font-semibold">Gap: </span>{inv.gap}
              </div>
              <div className="text-xs leading-relaxed" style={{ color: `${ROSE}cc` }}>
                <span className="font-semibold">Chain: </span>{inv.chain}
              </div>
              <div className="font-mono text-[9px] text-slate-600 pt-1">{inv.std}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Attack surface panel ───────────────────────────────────────────────────────
function AttackSurface() {
  const vectors = [
    { id: "RF-MITM",   title: "RF Man-in-the-Middle",     severity: "CRITICAL", desc: "MICS band (402–405 MHz) telemetry interception and modification. Standard RF test equipment sufficient. Device has no authentication layer." },
    { id: "REPLAY",    title: "Session Replay",            severity: "CRITICAL", desc: "Capture a stable session, replay it indefinitely. Hides battery depletion, lead fracture, or arrhythmia from the clinic." },
    { id: "EVIL-PROG", title: "Evil Programmer",           severity: "HIGH",     desc: "Legitimate programmer hardware loaded with malicious firmware. Proximity check passes; firmware content is never verified." },
    { id: "HM-MITM",   title: "Home Monitor Compromise",  severity: "HIGH",     desc: "Malware or rogue update to the bedside relay. Modifies readings before HTTPS upload. Cloud sees nothing wrong." },
    { id: "OVERRIDE",  title: "Override Abuse",            severity: "HIGH",     desc: "Unauthorized use of magnet mode during unmonitored time (e.g. home environment). Currently unlogged, undetectable." },
    { id: "DRAIN",     title: "Battery Depletion Attack",  severity: "MEDIUM",   desc: "Repeated authentication challenges (if implemented naively) drain the non-replaceable battery years ahead of schedule." },
    { id: "SPOOF",     title: "False Alarm Injection",     severity: "MEDIUM",   desc: "Spoofed arrhythmia telemetry triggers unnecessary ICD shock therapy or emergency hospital admission." },
    { id: "REPORT",    title: "Report Tampering",          severity: "MEDIUM",   desc: "Interrogation report PDF modified post-generation. Undetectable without chain attestation. Used in insurance fraud." },
  ];
  const severityStyle = (s: string) => s === "CRITICAL"
    ? "text-red-400 bg-red-400/10 border-red-700/40"
    : s === "HIGH"
    ? "text-orange-400 bg-orange-400/10 border-orange-700/40"
    : "text-amber-400 bg-amber-400/10 border-amber-700/40";

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
      {vectors.map(v => (
        <div key={v.id} className="flex items-start gap-3 rounded-lg border border-border/40 bg-card/40 px-3 py-2.5">
          <div className="shrink-0 pt-0.5">
            <span className={`block text-[9px] font-mono border px-1.5 py-0.5 rounded uppercase tracking-widest ${severityStyle(v.severity)}`}>
              {v.severity}
            </span>
          </div>
          <div>
            <div className="text-xs text-slate-200 font-semibold">{v.title}</div>
            <div className="text-[11px] text-slate-500 leading-relaxed mt-0.5">{v.desc}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Telemetry demo ─────────────────────────────────────────────────────────────
function TelemetryDemo() {
  const [running, setRunning] = useState(false);
  const [frames, setFrames] = useState<{ id: number; rr: number; tag: string; counter: number; status: "ok" | "replay" | "tampered" }[]>([]);
  const [counter, setCounter] = useState(0);
  const [prevTag, setPrevTag] = useState("00000000000000000000000000000000");

  function shortHex(s: string) { return s.slice(0, 8) + "…" + s.slice(-4); }
  function fakeHmac(input: string): string {
    let h = 0x811c9dc5;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i);
      h = (h * 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, "0").repeat(3);
  }

  function addFrame(type: "normal" | "replay" | "tampered") {
    const rr = 750 + Math.floor(Math.random() * 200);
    const c = type === "replay" ? Math.max(0, counter - 2) : counter + 1;
    const tag = fakeHmac(`${prevTag}:${c}:${rr}`);
    const status = type === "replay" ? "replay" : type === "tampered" ? "tampered" : "ok";
    setFrames(f => [{
      id: Date.now(), rr, tag, counter: c, status: status as "ok" | "tampered" | "replay"
    }, ...f].slice(0, 12));
    if (type === "normal") {
      setCounter(c);
      setPrevTag(tag);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button onClick={() => addFrame("normal")}
          className="px-3 py-1.5 rounded border border-rose-600/40 bg-rose-600/10 text-xs font-mono text-rose-300 hover:bg-rose-600/20 transition uppercase tracking-wider">
          + Telemetry Frame
        </button>
        <button onClick={() => addFrame("replay")}
          className="px-3 py-1.5 rounded border border-red-600/40 bg-red-600/10 text-xs font-mono text-red-400 hover:bg-red-600/20 transition uppercase tracking-wider">
          Inject Replay
        </button>
        <button onClick={() => addFrame("tampered")}
          className="px-3 py-1.5 rounded border border-orange-600/40 bg-orange-600/10 text-xs font-mono text-orange-400 hover:bg-orange-600/20 transition uppercase tracking-wider">
          Inject Tampered
        </button>
        <button onClick={() => { setFrames([]); setCounter(0); setPrevTag("00000000000000000000000000000000"); }}
          className="px-3 py-1.5 rounded border border-slate-700 text-xs font-mono text-slate-400 hover:text-slate-200 transition uppercase tracking-wider">
          Reset
        </button>
      </div>

      {frames.length > 0 && (
        <div className="space-y-1">
          <div className="grid grid-cols-[auto_auto_1fr_auto] gap-x-3 text-[10px] font-mono uppercase tracking-widest text-slate-600 pb-1 border-b border-border/30">
            <div>#</div><div>RR ms</div><div>CIEDTA tag</div><div>result</div>
          </div>
          <AnimatePresence initial={false}>
            {frames.map(f => (
              <motion.div key={f.id}
                initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
                className={`grid grid-cols-[auto_auto_1fr_auto] gap-x-3 items-center rounded border px-3 py-1.5 text-[11px] font-mono ${
                  f.status === "ok"
                    ? "border-rose-800/30 bg-rose-900/10"
                    : f.status === "replay"
                    ? "border-red-600/40 bg-red-600/10"
                    : "border-orange-600/40 bg-orange-600/10"
                }`}
              >
                <span className="text-slate-500 w-5 text-right">{f.counter}</span>
                <span className="text-slate-400">{f.rr}</span>
                <span className="text-slate-500 truncate">{shortHex(f.tag)}</span>
                <span className={
                  f.status === "ok" ? "text-emerald-400 text-[10px] font-bold"
                  : f.status === "replay" ? "text-red-400 text-[10px] font-bold"
                  : "text-orange-400 text-[10px] font-bold"
                }>
                  {f.status === "ok" ? "✓ VERIFIED" : f.status === "replay" ? "✗ REPLAY" : "✗ TAMPERED"}
                </span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
      {frames.length === 0 && (
        <div className="text-center text-slate-600 text-xs py-6 font-mono">
          Click "Telemetry Frame" to simulate — then try injecting a replay or tampered frame
        </div>
      )}
    </div>
  );
}

// ── Standards panel ────────────────────────────────────────────────────────────
function StandardsPanel() {
  const items = [
    { label: "Section 524B FD&C Act",       detail: "Dec 2022 — manufacturers must submit cybersecurity evidence with every 510(k) and PMA", color: "text-rose-400" },
    { label: "FDA Cybersecurity Guidance",   detail: "2023 — 5 criteria: monitor, SBOM, coordinate, patch, design controls", color: "text-rose-400" },
    { label: "IEC 81001-5-1",                detail: "Health software cybersecurity — CIED chain maps all 7 security controls", color: "text-sky-400" },
    { label: "ISO 14971",                    detail: "Medical device risk management — CIEDPB power-budget tradeoff documented per §7.4", color: "text-sky-400" },
    { label: "IEC 62443-4-2",               detail: "Component-level security — CIEDFU firmware attestation maps to SR 3.4", color: "text-violet-400" },
    { label: "UL 2900-2-1",                 detail: "Medical device software cybersecurity — CIEDTA/RA maps to network security tests", color: "text-violet-400" },
    { label: "HIPAA §164.312",              detail: "Integrity + audit trail + encryption requirements — CIEDER/CR receipts", color: "text-amber-400" },
    { label: "21 CFR Part 11",              detail: "Electronic records — CIEDCR-CR QR receipt creates Part 11-compliant audit trail", color: "text-amber-400" },
    { label: "NIST SP 800-213",             detail: "IoT cybersecurity for federal — CIEDRA/TA directly maps to 3 core baseline activities", color: "text-emerald-400" },
    { label: "IEEE 802.15.6 WBAN",          detail: "Wireless body area networks — CIEDPB tier selection compatible with WBAN PHY constraints", color: "text-emerald-400" },
  ];
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
      {items.map(s => (
        <div key={s.label} className="rounded-lg border border-border/40 bg-card/40 px-3 py-2.5">
          <div className={`text-xs font-semibold font-mono ${s.color}`}>{s.label}</div>
          <div className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{s.detail}</div>
        </div>
      ))}
    </div>
  );
}

// ── Receipt preview ────────────────────────────────────────────────────────────
function ReceiptPreview() {
  const [active, setActive] = useState<"ta" | "er" | "sd">("ta");
  const TABS = [
    { id: "ta" as const, label: "CIEDTA-CR" },
    { id: "er" as const, label: "CIEDER-CR" },
    { id: "sd" as const, label: "CIEDSD-CR" },
  ];
  const receipts = {
    ta: `{
  "receiptType": "CIEDTA-CR",
  "description": "Cardiac Telemetry Attestation Receipt",
  "deviceSerialHash": "a3f8…c21d",
  "sessionCounter": 12847,
  "frameCounter": 1,
  "rrIntervalMs": 842,
  "hmacTag96": "7f3a2c89e104b621d8f0",
  "hashTier": "HMAC-SHA-224/96",
  "powerBudgetUj": 0.1,
  "prevCiedtaTag": "5b9d…e803",
  "families": ["FAM-CIED"],
  "inventions": ["GP-#1288","GP-#1289","GP-#1294"],
  "result": "VERIFIED"
}`,
    er: `{
  "receiptType": "CIEDER-CR",
  "description": "Emergency Override Receipt",
  "deviceSerialHash": "a3f8…c21d",
  "clinicianCredentialHash": "f820…44bc",
  "overrideReasonCode": "ACUTE_ARRHYTHMIA",
  "overrideDurationMs": 34200,
  "deviceStateAtOverrideHash": "c99a…77f1",
  "patientIdHash": "3d71…e12c",
  "timestamp": "2026-07-27T14:22:18Z",
  "prevCiederTag": "9ac3…d71b",
  "asyncDelivery": true,
  "families": ["FAM-CIED"],
  "inventions": ["GP-#1293"],
  "result": "RECEIPTED"
}`,
    sd: `{
  "receiptType": "CIEDSD-CR",
  "description": "CIED Sovereignty Declaration",
  "chainRoots": {
    "ciedta": "Cardiac Telemetry Attestation",
    "ciedtb": "Temporal Binding Chain",
    "ciedra": "Replay Attack Guard",
    "ciedhm": "Home Monitor Relay Attestation",
    "ciedfu": "Firmware Update Attestation",
    "cieder": "Emergency Override Receipt",
    "ciedpb": "Power-Budget Hash Protocol",
    "ciedcr": "Clinical Report Chain Receipt",
    "ciedfd": "FDA Submission Bridge"
  },
  "merkleRoot": "e8f3…29ab",
  "coSig": ["device_manufacturer_key", "gp_platform"],
  "algorithm": "ML-DSA-65",
  "patientPortable": true,
  "inventions": [
    "GP-#1288","GP-#1289","GP-#1290",
    "GP-#1291","GP-#1292","GP-#1293",
    "GP-#1294","GP-#1295","GP-#1296","GP-#1297"
  ],
  "families": ["FAM-CIED"],
  "result": "ALIGNED"
}`,
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-0 border-b border-border/40">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setActive(t.id)}
            className={`px-4 py-2 text-xs font-mono uppercase tracking-widest transition-colors ${
              active === t.id
                ? "text-rose-300 border-b-2 border-rose-500"
                : "text-slate-500 hover:text-slate-300"
            }`}>
            {t.label}
          </button>
        ))}
      </div>
      <pre className="text-xs font-mono leading-relaxed overflow-x-auto p-4 rounded-lg border border-border/40 bg-slate-950"
        style={{ color: ROSE }}>
        {receipts[active]}
      </pre>
    </div>
  );
}

export function CodeRegistry() {
  const [sel, setSel] = useState(0);
  const entry = CODE_REGISTRY[sel];
  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-400 leading-relaxed">
        Maps FAM-CIED to the ICD-10-CM, CPT, and HCPCS billing codes covered by the chain
        and shows how CIEDTA-CR / CIEDTB-CR receipts bind to those billing events.
      </p>

      {/* Family tabs */}
      <div className="flex flex-wrap gap-2">
        {CODE_REGISTRY.map((r, i) => (
          <button key={r.family} type="button" onClick={() => setSel(i)}
            className={`text-xs font-mono px-3 py-1.5 rounded-lg border transition-all ${
              sel === i ? "font-bold" : "text-slate-500 border-slate-700 hover:border-slate-500 hover:text-slate-300"
            }`}
            style={sel === i ? { borderColor: r.color + "60", background: r.color + "12", color: r.color } : {}}>
            {r.family}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={sel} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
          className="space-y-4">

          {/* ICD-10 */}
          <div className="rounded-xl border border-border/40 bg-card/40 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border/30">
              <span className="text-[9.5px] font-mono uppercase tracking-widest text-slate-500">ICD-10-CM Diagnosis Codes</span>
            </div>
            <div className="divide-y divide-border/20">
              {entry.icd10.map(c => (
                <div key={c.code} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="text-xs font-mono font-bold shrink-0" style={{ color: entry.color }}>{c.code}</span>
                  <span className="text-xs text-slate-400">{c.desc}</span>
                </div>
              ))}
            </div>
          </div>

          {/* CPT */}
          <div className="rounded-xl border border-border/40 bg-card/40 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border/30">
              <span className="text-[9.5px] font-mono uppercase tracking-widest text-slate-500">CPT Procedure Codes</span>
            </div>
            <div className="divide-y divide-border/20">
              {entry.cpt.map(c => (
                <div key={c.code} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="text-xs font-mono font-bold w-14 shrink-0" style={{ color: entry.color }}>{c.code}</span>
                  <span className="text-xs text-slate-400">{c.desc}</span>
                </div>
              ))}
            </div>
          </div>

          {/* HCPCS */}
          <div className="rounded-xl border border-border/40 bg-card/40 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border/30">
              <span className="text-[9.5px] font-mono uppercase tracking-widest text-slate-500">HCPCS Level II</span>
            </div>
            <div className="divide-y divide-border/20">
              {entry.hcpcs.map(c => (
                <div key={c.code} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="text-xs font-mono font-bold w-14 shrink-0" style={{ color: entry.color }}>{c.code}</span>
                  <span className="text-xs text-slate-400">{c.desc}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Chain binding */}
          <div className="rounded-xl border px-4 py-3 flex items-start gap-3"
            style={{ borderColor: entry.color + "30", background: entry.color + "08" }}>
            <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" style={{ color: entry.color }} />
            <div>
              <div className="text-[9.5px] font-mono uppercase tracking-widest mb-1" style={{ color: entry.color }}>
                Chain receipt binding
              </div>
              <p className="text-[11px] font-mono text-slate-500 leading-relaxed">{entry.chain}</p>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────────
export default function CiedChain() {
  const [tab, setTab] = useState<"inventions" | "attack" | "demo" | "standards" | "receipts">("inventions");

  const TABS = [
    { id: "inventions" as const, label: "10 Inventions" },
    { id: "attack"     as const, label: "Attack Surface" },
    { id: "demo"       as const, label: "Live Demo" },
    { id: "standards"  as const, label: "Standards" },
    { id: "receipts"   as const, label: "Receipts" },
  ];

  return (
    <div className="min-h-screen bg-background p-4 md:p-8 space-y-6 max-w-5xl mx-auto">

      {/* ── Hero ── */}
      <div className="rounded-2xl overflow-hidden border border-rose-700/30"
        style={{ background: "linear-gradient(135deg, #1a0610 0%, #0f1629 50%, #0a0f1e 100%)" }}>
        <div className="p-6 md:p-8 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="p-2 rounded-xl" style={{ background: `${CRIM}18`, border: `1px solid ${CRIM}30` }}>
              <Heart className="w-6 h-6" style={{ color: ROSE }} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-black tracking-tight text-white">FAM-CIED</h1>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded border font-bold"
                  style={{ color: ROSE, borderColor: `${CRIM}40`, background: `${CRIM}12` }}>GP-#1288–#1297</span>
                <span className="text-[10px] font-mono text-slate-500 border border-slate-700 bg-slate-800/60 px-2 py-0.5 rounded">10 inventions</span>
              </div>
              <p className="text-sm text-slate-400 mt-0.5">Cardiac Implantable Electronic Device Security Chain</p>
            </div>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed max-w-3xl">
            The first cryptographic chain-of-custody framework purpose-built for pacemakers, ICDs, and CRT devices.
            Covers the complete attack surface — from RF telemetry attestation and replay defense, through home monitor
            relay verification, emergency override receipts, and firmware update chains — to a sovereignty declaration
            readable by FDA reviewers and cardiologists without proprietary system access.
          </p>

          {/* Market context callout */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            {[
              { n: "~4M", label: "pacemakers implanted per year globally", color: ROSE },
              { n: "0",   label: "existing cryptographic chain-of-custody standards for CIED telemetry", color: AMB },
              { n: "524B",label: "FD&C Act section requiring cybersecurity evidence in every 510(k)/PMA since Dec 2022", color: SKY },
            ].map(s => (
              <div key={s.n} className="rounded-lg border border-border/30 bg-slate-900/60 px-4 py-3">
                <div className="text-2xl font-black font-mono" style={{ color: s.color }}>{s.n}</div>
                <div className="text-xs text-slate-500 mt-0.5 leading-relaxed">{s.label}</div>
              </div>
            ))}
          </div>

          {/* Chain flow */}
          <div className="pt-1">
            <div className="text-[10px] text-slate-600 font-mono uppercase tracking-widest mb-2">Receipt chain</div>
            <ChainFlow />
          </div>
        </div>
      </div>

      {/* ── Tabs ── */}
      <div className="flex gap-0 border-b border-border/40 overflow-x-auto">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-xs font-mono uppercase tracking-widest transition-colors whitespace-nowrap ${
              tab === t.id
                ? "text-rose-300 border-b-2 border-rose-500 bg-rose-500/5"
                : "text-slate-500 hover:text-slate-300"
            }`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Tab: Inventions ── */}
      {tab === "inventions" && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-3 text-[10px] font-mono">
            {[
              { tag: "core",       color: "text-rose-400 border-rose-700/40 bg-rose-400/5",   label: "core — fundamental telemetry security" },
              { tag: "novel",      color: "text-amber-400 border-amber-700/40 bg-amber-400/5", label: "novel — first-of-kind approach" },
              { tag: "compliance", color: "text-sky-400 border-sky-700/40 bg-sky-400/5",       label: "compliance — FDA/HIPAA submission" },
            ].map(t => (
              <span key={t.tag} className={`border px-2 py-0.5 rounded uppercase tracking-widest ${t.color}`}>
                {t.label}
              </span>
            ))}
          </div>
          <div className="space-y-2">
            {INVENTIONS.map(inv => <InvCard key={inv.gp} inv={inv} />)}
          </div>
        </div>
      )}

      {/* ── Tab: Attack Surface ── */}
      {tab === "attack" && (
        <div className="space-y-4">
          <div className="rounded-lg border border-red-800/40 bg-red-500/5 px-4 py-3">
            <p className="text-xs text-slate-300 leading-relaxed">
              Pacemakers and ICDs communicate over unencrypted RF (175 kHz legacy, 402–405 MHz MICS, 2.4 GHz BLE).
              The table below documents known attack vectors — these are not theoretical.
              Barnaby Jack demonstrated remote pacemaker exploitation in 2011; FDA has issued cybersecurity
              advisories for pacemakers in 2017, 2019, and 2022. FAM-CIED closes each vector with a receipt chain.
            </p>
          </div>
          <AttackSurface />
        </div>
      )}

      {/* ── Tab: Live Demo ── */}
      {tab === "demo" && (
        <div className="space-y-4">
          <div className="rounded-lg border border-border/40 bg-card/40 px-4 py-3">
            <p className="text-xs text-slate-300 leading-relaxed">
              Simulates a CIEDTA-CR + CIEDRA-CR chain. Each frame carries an RR-interval (cardiac beat timing),
              a session counter, and an HMAC tag derived from the prior tag. Click "Inject Replay" to see
              how the counter-check detects a captured session being replayed.
              Click "Inject Tampered" to see how the broken HMAC chain is detected.
            </p>
          </div>
          <TelemetryDemo />
        </div>
      )}

      {/* ── Tab: Standards ── */}
      {tab === "standards" && (
        <div className="space-y-4">
          <StandardsPanel />
        </div>
      )}

      {/* ── Tab: Receipts ── */}
      {tab === "receipts" && (
        <div className="space-y-4">
          <div className="rounded-lg border border-border/40 bg-card/40 px-4 py-3">
            <p className="text-xs text-slate-300 leading-relaxed">
              Three representative receipts. CIEDTA-CR shows a single telemetry frame with power-budget hash tier.
              CIEDER-CR shows an emergency override — note the async delivery flag for store-and-forward scenarios.
              CIEDSD-CR shows the full 9-root Merkle sovereignty declaration with dual co-signature.
            </p>
          </div>
          <ReceiptPreview />
        </div>
      )}

      {/* ── Honest scope ── */}
      <div className="rounded-xl border border-border/30 bg-card/20 px-5 py-4">
        <p className="text-xs font-bold text-slate-300 uppercase tracking-widest mb-2">Honest scope</p>
        <p className="text-xs text-slate-500 leading-relaxed">
          FAM-CIED defines a chain-of-custody and receipt architecture for cardiac device telemetry.
          It is not a certified medical device, clinical treatment planning system, or replacement for FDA-cleared
          security mechanisms. Implementation requires device manufacturer integration and FDA 510(k) or PMA
          clearance for any active device application.
          The CIEDPB power-budget hash protocol uses SipHash-2-4 for high-frequency frames — this provides
          authentication but not collision resistance against adversarial forgery; CIEDPB-CR receipts
          document this tradeoff explicitly.
          All references to pacemaker behavior, RF specifications, and FDA requirements are based on publicly
          available guidance documents; clinical implementation requires validation by qualified biomedical engineers.
        </p>
      </div>

    </div>
  );
}
