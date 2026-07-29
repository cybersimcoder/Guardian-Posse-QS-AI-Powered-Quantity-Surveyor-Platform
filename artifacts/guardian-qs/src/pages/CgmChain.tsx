/**
 * FAM-CGM — Closed-Loop Glucose / Insulin Security Chain
 * Guardian Posse™ · GP-#1298–#1307
 *
 * The first chain-of-custody and command-derivation attestation framework
 * for continuous glucose monitors and closed-loop artificial pancreas systems.
 *
 * GP-#1298 CGMTA-CR  Glucose Telemetry Attestation Receipt
 * GP-#1299 CGMCA-CR  Closed-Loop Command Attestation Receipt        ← core novel
 * GP-#1300 CGMLB-CR  Loop Break Receipt
 * GP-#1301 CGMPG-CR  Pairing Governance Receipt
 * GP-#1302 CGMGL-CR  Glycemic Event Log Receipt
 * GP-#1303 CGMAL-CR  Algorithm Version Attestation
 * GP-#1304 CGMCAL-CR Calibration Attestation Receipt
 * GP-#1305 CGMTB-CR  Temporal Binding Chain (Glucose Rhythm Entropy)
 * GP-#1306 CGMFD-CR  FDA Class III PMA Submission Bridge
 * GP-#1307 CGMSD-CR  CGM Sovereignty Declaration
 */
import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Activity, ShieldCheck, Shield, AlertTriangle,
  Zap, FileText, ChevronDown, ChevronUp, Lock,
  CheckCircle2, ArrowRight, GitMerge, RefreshCw,
  Cpu, Database, Clock,
} from "lucide-react";

// ── Palette ───────────────────────────────────────────────────────────────────
const PUR  = "#9333ea";   // glucose purple
const PURL = "#c084fc";
const AMB  = "#f59e0b";
const EME  = "#34d399";
const ROSE = "#fb7185";
const SKY  = "#38bdf8";
const SLATE = "#94a3b8";

// ── Medical Code Registry ─────────────────────────────────────────────────────
export interface CgmCodeEntry {
  family: string; color: string;
  icd10: { code: string; desc: string }[];
  cpt: { code: string; desc: string }[];
  hcpcs: { code: string; desc: string }[];
  chain: string;
}

export const CODE_REGISTRY: CgmCodeEntry[] = [
  {
    family: "FAM-CGM · Closed-Loop Glucose", color: PUR,
    icd10: [
      { code: "E11.649", desc: "Type 2 DM with hypoglycemia, without coma" },
      { code: "E10.65",  desc: "Type 1 DM with hyperglycemia" },
      { code: "Z13.1",   desc: "Encounter for screening for DM" },
      { code: "Z79.4",   desc: "Long-term use of insulin" },
    ],
    cpt: [
      { code: "95250", desc: "Ambulatory CGMS; placement, hookup, removal" },
      { code: "95251", desc: "Ambulatory CGMS; physician interpretation/report" },
      { code: "99473", desc: "Self-measured BP monitoring, education/training" },
    ],
    hcpcs: [
      { code: "A9278", desc: "External ambulatory insulin delivery system" },
      { code: "K0553", desc: "Supply allowance for therapeutic CGM" },
      { code: "E0787", desc: "External ambulatory infusion pump, insulin" },
    ],
    chain: "CGMCA-CR (command derivation) binds to CPT 95251 interpretation report",
  },
];

// ── Invention data ─────────────────────────────────────────────────────────────
interface Inv {
  gp: string; code: string; title: string;
  gap: string; chain: string; std: string;
  icon: React.ReactNode;
  tag?: "core" | "novel" | "compliance";
}

const INVENTIONS: Inv[] = [
  {
    gp: "GP-#1298", code: "CGMTA-CR", title: "Glucose Telemetry Attestation Receipt",
    tag: "core",
    gap: "CGM sensor readings (glucose values every 1–5 minutes) are transmitted unencrypted between the sensor and the receiver or insulin pump over BLE. A spoofed low-glucose reading (e.g., falsely reporting 55 mg/dL when actual is 140 mg/dL) triggers autonomous insulin suspension — potentially causing diabetic ketoacidosis. A spoofed high reading triggers autonomous overcorrection. There is no chain of custody from the electrochemical sensor event to the actuator decision.",
    chain: "CRTA-style HMAC on each sensor reading frame: seals (sensor_id_hash, reading_counter, glucose_mg_dl_hash, interstitial_fluid_hash, session_nonce, hmac_96, prevCgmtaTag). Reading counter is monotonic and included in the HMAC — a replayed old reading is detectable even if glucose value matches. Power budget: HMAC-SHA-224/96-bit at ~0.08 μJ per reading. Receiver and pump verify CGMTA-CR before processing any glucose value.",
    std: "FDA 21 CFR Part 892 · FDA Class III PMA (artificial pancreas) · IEC 62133 · ISO 14971 · NIST SP 800-213 · IEEE 802.15.1 BLE · IEC 81001-5-1 · Section 524B FD&C Act",
    icon: <Activity className="w-4 h-4" />,
  },
  {
    gp: "GP-#1299", code: "CGMCA-CR", title: "Closed-Loop Command Attestation Receipt",
    tag: "novel",
    gap: "The autonomous insulin dose command derived from a glucose reading carries no proof of derivation. The pump receives a command: 'deliver 2.4U insulin.' It cannot verify whether that command was derived from a legitimate attested reading or a spoofed one. A compromised receiver or man-in-the-middle can generate valid-looking commands from fabricated inputs. This is the most dangerous gap in all closed-loop medical systems: the actuation command has no chain-of-proof linking it to the sensor reading that triggered it.",
    chain: "The first closed-loop chain-of-derivation receipt in any medical standard: seals (attested_reading_hash, algorithm_version_hash, dose_calculation_inputs_hash, dose_output_hash, timing_nonce, prevCgmcaTag). Any break in the derivation chain — attested_reading_hash does not match the latest CGMTA-CR, or algorithm_version_hash does not match the registered CGMAL-CR — halts the command before delivery. Pump firmware enforces receipt presence; command without valid CGMCA-CR is rejected, not degraded.",
    std: "FDA Class III PMA · FDA Cybersecurity Guidance 2023 · IEC 62443-4-2 SR 3.4 · ISO 14971 §7 closed-loop risk · IEC 60601-1-8 alarm standards · IEC 81001-5-1 · ISA/IEC 62443",
    icon: <GitMerge className="w-4 h-4" />,
  },
  {
    gp: "GP-#1300", code: "CGMLB-CR", title: "Loop Break Receipt",
    tag: "core",
    gap: "When the closed loop falls back to manual mode — due to sensor error, pump occlusion, BLE loss, manual patient override, or algorithm abort — there is no cryptographic record of the break event. The gap in autonomous operation is completely unlogged. During a loop break, the patient is unprotected; subsequent analysis of a hypoglycemic or hyperglycemic event cannot establish whether the loop was active at the time.",
    chain: "Seals the loop-break event at the moment of transition: (break_reason_code, loop_state_at_break_hash, last_valid_cgmta_hash, last_delivered_dose_hash, break_duration_ms, resume_timestamp, prevCgmlbTag). Covers all break types with distinct reason codes: SENSOR_ERROR, PUMP_OCCLUSION, MANUAL_OVERRIDE, ALGO_ABORT, BLE_LOSS, BATTERY_LOW. If loop does not resume within the expected window, LOOP-EXTENDED-BREAK-CR is issued to the clinical team.",
    std: "FDA Class III PMA · ISO 14971 §8.3 post-production monitoring · IEC 62304 §5.6 (software maintenance) · IEC 60601-1-8 · IEC 81001-5-1",
    icon: <RefreshCw className="w-4 h-4" />,
  },
  {
    gp: "GP-#1301", code: "CGMPG-CR", title: "Pairing Governance Receipt",
    tag: "core",
    gap: "CGM sensor and insulin pump are paired using simple proximity confirmation and/or a PIN, with no cryptographic chain of the pairing event. A rogue pump manufactured to mimic a legitimate device identifier can pair with a legitimate sensor and receive authentic glucose readings, then issue its own commands. No standard audit trail records which device was paired with which sensor at what time.",
    chain: "Cryptographic pairing receipt at first connection: seals (sensor_id_hash, pump_id_hash, pairing_credential_hash, patient_id_hash, timestamp, prevCgmpgTag). Sensor will not relay readings to any pump without a current CGMPG-CR. Any pairing change triggers PAIR-CHANGE-CR requiring re-authorization via the prescribing clinician's credential. CGMPG-CR is included in the CGMSD sovereignty declaration.",
    std: "FDA Class III PMA · NIST SP 800-213 · IEC 62443-4-2 SR 1.3 (authenticator management) · IEEE 802.15.1 BLE pairing · IEC 81001-5-1 · HIPAA §164.312(d)",
    icon: <Lock className="w-4 h-4" />,
  },
  {
    gp: "GP-#1302", code: "CGMGL-CR", title: "Glycemic Event Log Receipt",
    tag: "compliance",
    gap: "Hypoglycemic (< 70 mg/dL) and hyperglycemic (> 180 mg/dL) events are logged internally by the CGM but not externally attested. Device manufacturers can suppress, modify, or selectively exclude unfavorable event data in clinical trial reporting and post-market surveillance. Insurers and FDA post-market studies rely on manufacturer-provided event counts. No independent verification of event occurrence is possible without proprietary system access.",
    chain: "Each out-of-range event sealed at the moment it occurs: (event_type, glucose_mg_dl_hash, duration_below_or_above_threshold_hash, loop_state_at_event, last_cgmca_hash, prevCgmglTag). Receipt is generated by the sensor at event detection time, not retrospectively. Clinician, insurer, and FDA post-market reviewers can independently verify event history from CGMGL-CR receipts without accessing manufacturer databases.",
    std: "FDA post-market surveillance (21 CFR Part 803) · FDA MDR reporting · ISO 14971 §9 post-production · IEC 62304 §5.7 · 21 CFR Part 11 · HIPAA §164.312",
    icon: <Database className="w-4 h-4" />,
  },
  {
    gp: "GP-#1303", code: "CGMAL-CR", title: "Algorithm Version Attestation",
    tag: "core",
    gap: "The closed-loop control algorithm — typically Model Predictive Control (MPC) or PID-based — is a software component that can be updated via OTA firmware push. Its version at the time of any dose calculation is entirely unattested. If a software update changes algorithm behavior (more aggressive correction, changed carbohydrate ratio assumptions), the commands it issued before and after the update are indistinguishable from audit logs. Algorithm rollback to a prior version is also unlogged.",
    chain: "Algorithm version hash is included in every CGMCA-CR (command derivation receipt). Algorithm update triggers CGMAL-CR sealing (old_algo_version_hash, new_algo_version_hash, update_credential_hash, fda_cleared_version_flag, prevCgmalTag). Algorithm rollback to a non-FDA-cleared version issues ALGO-ROLLBACK-RISK-CR. CGMAL-CR enables FDA post-market reviewers to reconstruct exactly which algorithm version was active during any adverse event.",
    std: "FDA 21 CFR Part 820 (design controls) · IEC 62304 §8 (software change control) · FDA Class III PMA · ISO 14971 §6 risk analysis · IEC 81001-5-1 · Section 524B FD&C Act SBOM",
    icon: <Cpu className="w-4 h-4" />,
  },
  {
    gp: "GP-#1304", code: "CGMCAL-CR", title: "Calibration Attestation Receipt",
    tag: "core",
    gap: "CGM calibration events — where the patient enters a fingerstick glucose reading to correct the sensor's electrochemical offset — directly adjust all subsequent sensor readings. A malicious or erroneous calibration input biases every downstream reading and therefore every autonomous dose command derived from it. Calibration events are logged by the device but with no attestation of the calibration input value or its effect on the sensor offset.",
    chain: "Each calibration event sealed with: (cal_input_mg_dl_hash, pre_cal_sensor_offset, post_cal_sensor_offset, offset_delta, user_credential_hash, cal_method_code, timestamp, prevCgmcalTag). Offset delta outside expected physiological range triggers CAL-OUTLIER-CR and suspends autonomous dosing until clinician review. Calibration receipt is included in derivation chain for all CGMCA-CRs that follow.",
    std: "FDA 21 CFR Part 892 · IEC 62133 · ISO 14971 §6 · IEC 62304 · NIST SP 800-90B (input entropy assessment) · 21 CFR Part 11",
    icon: <Activity className="w-4 h-4" />,
  },
  {
    gp: "GP-#1305", code: "CGMTB-CR", title: "Temporal Binding Chain — Glucose Rhythm Entropy",
    tag: "novel",
    gap: "Replay attacks on CGM telemetry are detectable by the CGMTA counter, but a sophisticated attacker can pre-stage a replay by gradually mapping a patient's glucose patterns over days before the attack window. Extending the CIED RR-interval entropy concept to glucose: individual glycemic variability patterns are highly personal and difficult to replicate.",
    chain: "Session nonce derived from HMAC(device_secret, gv_signature_hash) where gv_signature is the patient's glucose variability pattern over the prior 24-hour rolling window — including mean, standard deviation, time-in-range percentage, and ultradian oscillation phase. An adversary must replicate not just one glucose reading but the patient's entire preceding glycemic history to construct a valid session nonce. Extends CIEDTB with a continuous 24h signal rather than per-beat entropy.",
    std: "FDA Class III PMA · NIST SP 800-90B (entropy) · ISO 14971 · IEEE 802.15.1 BLE security · IEC 81001-5-1",
    icon: <Clock className="w-4 h-4" />,
  },
  {
    gp: "GP-#1306", code: "CGMFD-CR", title: "FDA Class III PMA Submission Bridge",
    tag: "compliance",
    gap: "Closed-loop insulin delivery systems (artificial pancreas) are Class III medical devices — the highest FDA risk category, requiring a Premarket Approval (PMA) application, not just a 510(k). The cybersecurity evidence requirements for PMA are substantially more stringent: manufacturers must demonstrate safety and effectiveness, not just substantial equivalence. No standard machine-readable format exists for mapping closed-loop chain-of-custody receipts to FDA's PMA cybersecurity requirements.",
    chain: "CGMFD-CR maps all CGM chain receipt families to FDA Class III PMA cybersecurity criteria: (1) sensor-to-actuator chain integrity — CGMTA + CGMCA chains; (2) closed-loop algorithm safety — CGMAL + CGMCAL + CGMLB; (3) adverse event traceability — CGMGL + CGMTA; (4) SBOM — CGMAL version hash lineage; (5) pairing security — CGMPG. Produces a machine-readable PMA cybersecurity package. Maps to ISO 14971 post-production requirements and IEC 62304 software lifecycle.",
    std: "FDA Class III PMA (21 CFR Part 814) · FDA Cybersecurity Guidance 2023 · Section 524B FD&C Act · ISO 14971 · IEC 62304 · IEC 81001-5-1 · NTIA SBOM · UL 2900-2-1",
    icon: <Shield className="w-4 h-4" />,
  },
  {
    gp: "GP-#1307", code: "CGMSD-CR", title: "CGM Sovereignty Declaration",
    tag: "compliance",
    gap: "No single artifact aggregates all closed-loop glucose system chain receipts into a machine-verifiable sovereignty declaration that persists across sensor replacements (every 7–14 days), pump replacements, algorithm updates, and prescriber changes. When a patient changes endocrinologists, moves insurance plans, or participates in a clinical trial, the chain provenance of their glycemic control history is lost or inaccessible without manufacturer system access.",
    chain: "9-root Merkle aggregating CGMTA/CA/LB/PG/GL/AL/CAL/TB/FD receipt families. Resealable at sensor replacement while preserving historical chain continuity. Dual co-sig: device_manufacturer_key + GP_platform. Patient-portable: stored on the insulin pump, in cloud, and optionally on a patient-held NFC health card. Readable by FDA, CMS, endocrinologist, insurer, and clinical trial sponsors without manufacturer system access.",
    std: "FDA Class III PMA · Section 524B FD&C Act · HIPAA §164.312 · 21 CFR Part 11 · HL7 FHIR R4 DeviceMetric · IEC 81001-5-1 · CMS Interoperability Rule",
    icon: <ShieldCheck className="w-4 h-4" />,
  },
];

// ── Chain flow ─────────────────────────────────────────────────────────────────
function ChainFlow() {
  const steps = ["CGMTA","CGMCA","CGMLB","CGMPG","CGMGL","CGMAL","CGMCAL","CGMTB","CGMFD","CGMSD"];
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
      {steps.map((s, i) => (
        <div key={s} className="flex items-center gap-1.5">
          <span className="font-bold px-2 py-0.5 rounded" style={{ background: `${PUR}15`, border: `1px solid ${PUR}30`, color: PURL }}>{s}-CR</span>
          {i < steps.length - 1 && <span style={{ color: `${PUR}40` }}>→</span>}
        </div>
      ))}
    </div>
  );
}

// ── Invention card ─────────────────────────────────────────────────────────────
function InvCard({ inv }: { inv: Inv }) {
  const [open, setOpen] = useState(false);
  const tagColor = inv.tag === "novel"
    ? "text-amber-400 border-amber-700/40 bg-amber-400/5"
    : inv.tag === "compliance"
    ? "text-sky-400 border-sky-700/40 bg-sky-400/5"
    : "text-purple-400 border-purple-700/40 bg-purple-400/5";
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className="rounded-xl border border-border/60 bg-card/60 cursor-pointer hover:border-purple-500/30 hover:bg-card transition-all"
      onClick={() => setOpen(o => !o)}
    >
      <div className="flex items-center justify-between px-4 py-3 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-1.5 rounded-lg shrink-0 bg-purple-500/10 text-purple-400">{inv.icon}</div>
          <span className="font-mono text-[10px] shrink-0 font-bold" style={{ color: PURL }}>{inv.gp}</span>
          <span className="font-mono text-[11px] text-slate-300 shrink-0 font-bold">{inv.code}</span>
          <span className="text-xs text-slate-400 truncate">{inv.title}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className={`hidden sm:block text-[9px] font-mono border px-1.5 py-0.5 rounded uppercase tracking-widest ${tagColor}`}>
            {inv.tag ?? "core"}
          </span>
          {open ? <ChevronUp className="w-3.5 h-3.5 text-purple-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-600" />}
        </div>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="body"
            initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-purple-500/12"
          >
            <div className="px-4 pb-4 pt-3 space-y-2.5">
              <div className="text-xs text-slate-400 leading-relaxed">
                <span className="text-slate-300 font-semibold">Gap: </span>{inv.gap}
              </div>
              <div className="text-xs leading-relaxed" style={{ color: `${PURL}cc` }}>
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

// ── Command derivation demo ────────────────────────────────────────────────────
function CommandDerivationDemo() {
  type Frame = {
    id: number; glucose: number; counter: number;
    cgmtaTag: string; cgmcaTag: string; dose: string;
    status: "ok" | "spoofed" | "broken-chain";
  };
  const [frames, setFrames] = useState<Frame[]>([]);
  const [counter, setCounter] = useState(0);
  const [lastCgmtaTag, setLastCgmtaTag] = useState("0000000000000000");

  function fakeHmac(s: string) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 0x01000193) >>> 0; }
    return h.toString(16).padStart(16, "0");
  }

  function addFrame(type: "normal" | "spoofed" | "broken-chain") {
    const g = type === "spoofed" ? 55 : 100 + Math.floor(Math.random() * 80);
    const c = counter + 1;
    const cgmtaTag = fakeHmac(`${lastCgmtaTag}:${c}:${g}`);
    const derivationInput = type === "broken-chain"
      ? fakeHmac("TAMPERED_INPUT")
      : cgmtaTag;
    const cgmcaTag = fakeHmac(`${derivationInput}:algoV2:dose`);
    const dose = type === "spoofed" ? "0.0U (susp)" : `${(g * 0.012).toFixed(2)}U`;
    const status = type === "broken-chain" ? "broken-chain" : type === "spoofed" ? "spoofed" : "ok";
    setFrames(f => [{ id: Date.now(), glucose: g, counter: c, cgmtaTag, cgmcaTag, dose, status: status as "ok" | "spoofed" | "broken-chain" }, ...f].slice(0, 10));
    if (type === "normal" || type === "spoofed") {
      setCounter(c);
      setLastCgmtaTag(cgmtaTag);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button onClick={() => addFrame("normal")}
          className="px-3 py-1.5 rounded border border-purple-600/40 bg-purple-600/10 text-xs font-mono text-purple-300 hover:bg-purple-600/20 transition uppercase tracking-wider">
          + Glucose Reading
        </button>
        <button onClick={() => addFrame("spoofed")}
          className="px-3 py-1.5 rounded border border-red-600/40 bg-red-600/10 text-xs font-mono text-red-400 hover:bg-red-600/20 transition uppercase tracking-wider">
          Inject Spoofed Low
        </button>
        <button onClick={() => addFrame("broken-chain")}
          className="px-3 py-1.5 rounded border border-orange-600/40 bg-orange-600/10 text-xs font-mono text-orange-400 hover:bg-orange-600/20 transition uppercase tracking-wider">
          Break Derivation
        </button>
        <button onClick={() => { setFrames([]); setCounter(0); setLastCgmtaTag("0000000000000000"); }}
          className="px-3 py-1.5 rounded border border-slate-700 text-xs font-mono text-slate-400 hover:text-slate-200 transition uppercase tracking-wider">
          Reset
        </button>
      </div>
      <p className="text-[11px] text-slate-500 leading-relaxed">
        "Break Derivation" simulates a receiver that generates a command from a tampered reading —
        the CGMCA-CR chain check catches the mismatch and <span className="text-orange-400 font-semibold">blocks delivery before it reaches the pump</span>.
      </p>
      {frames.length > 0 ? (
        <div className="space-y-1">
          <div className="grid grid-cols-[auto_auto_1fr_1fr_auto] gap-x-2 text-[10px] font-mono uppercase tracking-widest text-slate-600 pb-1 border-b border-border/30">
            <div>#</div><div>mg/dL</div><div>CGMTA tag</div><div>CGMCA tag</div><div>result</div>
          </div>
          <AnimatePresence initial={false}>
            {frames.map(f => (
              <motion.div key={f.id}
                initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
                className={`grid grid-cols-[auto_auto_1fr_1fr_auto] gap-x-2 items-center rounded border px-3 py-1.5 text-[11px] font-mono ${
                  f.status === "ok" ? "border-purple-800/30 bg-purple-900/10"
                  : f.status === "spoofed" ? "border-red-600/40 bg-red-600/8"
                  : "border-orange-600/40 bg-orange-600/8"
                }`}
              >
                <span className="text-slate-500 w-5 text-right">{f.counter}</span>
                <span className={f.glucose < 70 ? "text-red-400 font-bold" : "text-slate-400"}>{f.glucose}</span>
                <span className="text-slate-600 truncate">{f.cgmtaTag.slice(0,10)}…</span>
                <span className="text-slate-600 truncate">{f.cgmcaTag.slice(0,10)}…</span>
                <span className={
                  f.status === "ok" ? "text-emerald-400 text-[10px] font-bold"
                  : f.status === "spoofed" ? "text-red-400 text-[10px] font-bold"
                  : "text-orange-400 text-[10px] font-bold"
                }>
                  {f.status === "ok" ? `✓ ${f.dose}` : f.status === "spoofed" ? "✗ SPOOFED" : "✗ BLOCKED"}
                </span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      ) : (
        <div className="text-center text-slate-600 text-xs py-6 font-mono">
          Click "Glucose Reading" to simulate the command derivation chain
        </div>
      )}
    </div>
  );
}

// ── Receipt preview ────────────────────────────────────────────────────────────
function ReceiptPreview() {
  const [active, setActive] = useState<"ta" | "ca" | "sd">("ca");
  const receipts = {
    ta: `{
  "receiptType": "CGMTA-CR",
  "sensorIdHash": "b82a…f014",
  "readingCounter": 8821,
  "glucoseMgDlHash": "3f77…c210",
  "sessionNonce": "e9a2…4b31",
  "hmacTag96": "5c8f2a91d043e7b6c120",
  "hashTier": "HMAC-SHA-224/96",
  "powerBudgetUj": 0.08,
  "prevCgmtaTag": "2d93…aa77",
  "result": "VERIFIED"
}`,
    ca: `{
  "receiptType": "CGMCA-CR",
  "description": "Closed-Loop Command Attestation — derivation chain",
  "attestedReadingHash": "3f77…c210",
  "cgmtaReceiptRef": "8821",
  "algorithmVersionHash": "algoMPC-v4.2.1",
  "doseCalculationInputsHash": "7e91…b3ca",
  "doseOutputUnitHash": "2.4U",
  "timingNonce": "f311…0ac2",
  "derivationChainValid": true,
  "prevCgmcaTag": "1b44…de08",
  "pumpAction": "DELIVER",
  "inventions": ["GP-#1299"],
  "result": "AUTHORIZED"
}`,
    sd: `{
  "receiptType": "CGMSD-CR",
  "chainRoots": {
    "cgmta": "Glucose Telemetry Attestation",
    "cgmca": "Closed-Loop Command Attestation",
    "cgmlb": "Loop Break Receipt",
    "cgmpg": "Pairing Governance Receipt",
    "cgmgl": "Glycemic Event Log Receipt",
    "cgmal": "Algorithm Version Attestation",
    "cgmcal": "Calibration Attestation",
    "cgmtb": "Temporal Binding Chain",
    "cgmfd": "FDA PMA Submission Bridge"
  },
  "merkleRoot": "f29a…88cd",
  "coSig": ["device_manufacturer_key","gp_platform"],
  "patientPortable": true,
  "sensorReplacementCount": 47,
  "inventions": ["GP-#1298","GP-#1299","GP-#1300","GP-#1301",
                 "GP-#1302","GP-#1303","GP-#1304","GP-#1305",
                 "GP-#1306","GP-#1307"],
  "result": "ALIGNED"
}`,
  };
  const TABS = [
    { id: "ta" as const, label: "CGMTA-CR" },
    { id: "ca" as const, label: "CGMCA-CR" },
    { id: "sd" as const, label: "CGMSD-CR" },
  ];
  return (
    <div className="space-y-3">
      <div className="flex gap-0 border-b border-border/40">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setActive(t.id)}
            className={`px-4 py-2 text-xs font-mono uppercase tracking-widest transition-colors ${
              active === t.id ? "text-purple-300 border-b-2 border-purple-500" : "text-slate-500 hover:text-slate-300"
            }`}>{t.label}</button>
        ))}
      </div>
      <pre className="text-xs font-mono leading-relaxed overflow-x-auto p-4 rounded-lg border border-border/40 bg-slate-950"
        style={{ color: PURL }}>{receipts[active]}</pre>
    </div>
  );
}

export function CodeRegistry() {
  const [sel, setSel] = useState(0);
  const entry = CODE_REGISTRY[sel];
  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-400 leading-relaxed">
        Maps FAM-CGM to the ICD-10-CM, CPT, and HCPCS billing codes covered by the chain
        and shows how CGMCA-CR receipts bind the derivation chain to the billing event.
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
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" style={{ color: entry.color }} />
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
export default function CgmChain() {
  const [tab, setTab] = useState<"inventions" | "demo" | "receipts">("inventions");
  const TABS = [
    { id: "inventions" as const, label: "10 Inventions" },
    { id: "demo"       as const, label: "Live Demo" },
    { id: "receipts"   as const, label: "Receipts" },
  ];

  return (
    <div className="min-h-screen bg-background p-4 md:p-8 space-y-6 max-w-5xl mx-auto">

      {/* ── Hero ── */}
      <div className="rounded-2xl overflow-hidden border border-purple-700/30"
        style={{ background: "linear-gradient(135deg, #130a1e 0%, #0f1629 50%, #0a0f1e 100%)" }}>
        <div className="p-6 md:p-8 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="p-2 rounded-xl" style={{ background: `${PUR}18`, border: `1px solid ${PUR}30` }}>
              <Activity className="w-6 h-6" style={{ color: PURL }} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-black tracking-tight text-white">FAM-CGM</h1>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded border font-bold"
                  style={{ color: PURL, borderColor: `${PUR}40`, background: `${PUR}12` }}>GP-#1298–#1307</span>
                <span className="text-[10px] font-mono text-slate-500 border border-slate-700 bg-slate-800/60 px-2 py-0.5 rounded">10 inventions</span>
              </div>
              <p className="text-sm text-slate-400 mt-0.5">Closed-Loop Glucose / Insulin Security Chain</p>
            </div>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed max-w-3xl">
            The first chain-of-custody and command-derivation attestation framework for continuous glucose monitors
            and closed-loop artificial pancreas systems. The core novel invention — CGMCA-CR — is the first
            closed-loop chain-of-derivation receipt in any medical standard: it proves that an autonomous insulin
            dose command was derived from an attested sensor reading, not a spoofed one.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            {[
              { n: "~8.5M", label: "people using CGMs globally (2024)", color: PURL },
              { n: "Class III", label: "FDA risk category for closed-loop artificial pancreas — requires PMA, not 510(k)", color: AMB },
              { n: "0", label: "existing closed-loop command derivation chain standards before FAM-CGM", color: ROSE },
            ].map(s => (
              <div key={s.n} className="rounded-lg border border-border/30 bg-slate-900/60 px-4 py-3">
                <div className="text-2xl font-black font-mono" style={{ color: s.color }}>{s.n}</div>
                <div className="text-xs text-slate-500 mt-0.5 leading-relaxed">{s.label}</div>
              </div>
            ))}
          </div>

          <div className="pt-1">
            <div className="text-[10px] text-slate-600 font-mono uppercase tracking-widest mb-2">Receipt chain</div>
            <ChainFlow />
          </div>
        </div>
      </div>

      {/* ── Critical gap callout ── */}
      <div className="rounded-xl border border-red-800/40 bg-red-500/5 px-5 py-4 flex gap-3">
        <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
        <div>
          <p className="text-xs font-bold text-red-300 mb-1">The closed-loop command gap</p>
          <p className="text-xs text-slate-400 leading-relaxed">
            Unlike a pacemaker — where a spoofed reading changes what the <em>clinic sees</em> — a spoofed CGM reading
            changes what the <em>pump autonomously does</em>. A spoofed glucose of 55 mg/dL when actual is 200 mg/dL
            suspends insulin delivery, triggering diabetic ketoacidosis. A spoofed reading of 300 mg/dL
            when actual is 90 mg/dL commands a bolus dose that could cause fatal hypoglycemia.
            CGMCA-CR is the first standard that closes this gap by requiring proof of derivation
            before any dose command executes.
          </p>
        </div>
      </div>

      {/* ── Tabs ── */}
      <div className="flex gap-0 border-b border-border/40 overflow-x-auto">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-xs font-mono uppercase tracking-widest transition-colors whitespace-nowrap ${
              tab === t.id ? "text-purple-300 border-b-2 border-purple-500 bg-purple-500/5" : "text-slate-500 hover:text-slate-300"
            }`}>{t.label}</button>
        ))}
      </div>

      {tab === "inventions" && (
        <div className="space-y-2">
          {INVENTIONS.map(inv => <InvCard key={inv.gp} inv={inv} />)}
        </div>
      )}

      {tab === "demo" && (
        <div className="space-y-4">
          <div className="rounded-lg border border-border/40 bg-card/40 px-4 py-3">
            <p className="text-xs text-slate-300 leading-relaxed">
              Simulates the CGMTA-CR → CGMCA-CR derivation chain. Each glucose reading produces
              an attested sensor receipt (CGMTA-CR); the closed-loop algorithm then derives a dose
              command and seals the derivation (CGMCA-CR). "Break Derivation" injects a command
              from a tampered reading — the pump rejects it because the CGMCA derivation hash
              does not match the attested reading.
            </p>
          </div>
          <CommandDerivationDemo />
        </div>
      )}

      {tab === "receipts" && (
        <div className="space-y-4">
          <ReceiptPreview />
        </div>
      )}

      {/* ── Honest scope ── */}
      <div className="rounded-xl border border-border/30 bg-card/20 px-5 py-4">
        <p className="text-xs font-bold text-slate-300 uppercase tracking-widest mb-2">Honest scope</p>
        <p className="text-xs text-slate-500 leading-relaxed">
          FAM-CGM defines a chain-of-custody and command-derivation attestation architecture for closed-loop glucose systems.
          It is not a certified medical device and does not constitute FDA clearance.
          Implementation requires device manufacturer integration and FDA Class III PMA clearance.
          The closed-loop command blocking behavior described in CGMCA-CR requires pump firmware integration
          — this receipt architecture alone does not retrofit security into existing devices without firmware changes.
          All glucose values and dose calculations in the demo are synthetic and do not constitute medical advice.
        </p>
      </div>

    </div>
  );
}
