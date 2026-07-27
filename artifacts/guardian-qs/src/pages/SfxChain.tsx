/**
 * FAM-SFX — Sensor Fusion & Clinical Intelligence Chain
 * Guardian Posse™ · GP-#1328–#1337
 *
 * Three converging clinical problems — sensor fusion, real-time cannulation
 * guidance, and predictive stenosis — closed by a single cross-family chain
 * that composes CIED + CGM + BCI + PSY receipts into attested clinical decisions.
 *
 * GP-#1328  SFXMF-CR  Multi-Modal Sensor Fusion Receipt
 * GP-#1329  SFXAL-CR  Temporal Alignment Attestation
 * GP-#1330  SFXCG-CR  Real-Time Cannulation Guidance Receipt
 * GP-#1331  SFXPS-CR  Predictive Stenosis Chain Receipt
 * GP-#1332  SFXPW-CR  Physiological Waveform Integrity Receipt
 * GP-#1333  SFXSM-CR  Secure Clinical Alert Message Receipt
 * GP-#1334  SFXRT-CR  Monitoring Continuity & Gap Attestation
 * GP-#1335  SFXAC-CR  Alert-to-Action Closure Receipt
 * GP-#1336  SFXBG-CR  BCI-Guided Surgical Navigation Receipt
 * GP-#1337  SFXSD-CR  Sensor Fusion Sovereignty Declaration
 */
import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Activity, ShieldCheck, AlertTriangle, CheckCircle2, Zap,
  ChevronDown, ChevronUp, Radio, Brain, Heart, Lock, Clock,
  GitMerge, MessageSquare, RefreshCw, Navigation, Bell,
} from "lucide-react";

// ── Palette ────────────────────────────────────────────────────────────────────
const ORA  = "#f97316";
const ORAL = "#fdba74";
const CYA  = "#06b6d4";
const VIO  = "#a78bfa";
const EME  = "#34d399";
const ROS  = "#fb7185";
const AMB  = "#f59e0b";

// ── Helpers ────────────────────────────────────────────────────────────────────
function makeHash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return Math.abs(h).toString(16).padStart(16, "0");
}

// ── Invention data ─────────────────────────────────────────────────────────────
interface Inv {
  gp: string; code: string; title: string;
  gap: string; chain: string; std: string;
  icon: React.ReactNode;
  tag: "core" | "novel" | "safety" | "compliance";
  families: string[];
}

const TAG_STYLE: Record<string, string> = {
  novel:      "text-orange-300 border-orange-500/40 bg-orange-500/10",
  safety:     "text-rose-300 border-rose-500/40 bg-rose-500/10",
  compliance: "text-amber-300 border-amber-500/40 bg-amber-500/10",
  core:       "text-cyan-300 border-cyan-500/40 bg-cyan-500/10",
};

const FAMILY_COLOR: Record<string, string> = {
  "CIED": ROS, "CGM": EME, "BCI": CYA, "PSY": VIO,
};

export const INVENTIONS: Inv[] = [
  {
    gp: "GP-#1328", code: "SFXMF-CR", title: "Multi-Modal Sensor Fusion Receipt",
    tag: "novel", families: ["CIED","CGM","BCI","PSY"],
    gap: "Clinical monitoring systems produce heterogeneous sensor streams — cardiac telemetry, continuous glucose, neural recordings, biometric assessments — that are analysed and acted upon in separate data silos with no cross-stream integrity. When a physician orders treatment based on correlations across multiple sensor readings, no standard proves those readings came from attested, calibrated sources. A clinical decision derived from three sensor streams but only one attested source is undetectable as partially grounded.",
    chain: "SFXMF-CR is the first standard that cryptographically composes heterogeneous medical sensor receipts into a single attested fusion composite. Seals (stream_ids[], receipt_refs[], confidence_weights[], fusion_algorithm_version_hash, composite_hash, temporal_alignment_receipt_id, prevSfxmfTag). Every input stream must carry a valid source receipt — CIEDTB-CR, CGMCA-CR, BCIST-CR, or PSYASS-CR. Confidence weights are honest and bound into the composite: a CGM sensor in its 2-hour warm-up calibration period carries weight 0.3, not 1.0, and that downgrade is in the sealed composite. A clinical decision referencing a degraded composite inherits its quality score.",
    std: "IEEE 11073 PHD (personal health devices) · IHE PCD (patient care device) · HL7 FHIR R4 Observation resource · ISO/IEEE 11073-10201 (medical device communications) · NIST SP 800-213 IoT cybersecurity · IEC 81001-5-1 (health software) · FDA Pre-Submission guidance for multi-function devices",
    icon: <GitMerge className="w-4 h-4" />,
  },
  {
    gp: "GP-#1329", code: "SFXAL-CR", title: "Temporal Alignment Attestation",
    tag: "novel", families: ["CIED","CGM","BCI"],
    gap: "Multi-device sensor fusion depends on temporal alignment, but CIED (millisecond cardiac clock), CGM (5-minute polling interval), and BCI (microsecond neural sampling at 20kHz+) each run independent hardware clocks with different resolutions and drift characteristics. Correlating 'arrhythmia preceded glucose spike by 30 seconds' is clinically meaningless if the CGM clock is 2 minutes fast. No existing clinical data standard requires explicit attestation of cross-device clock alignment before temporal correlations are used as clinical evidence.",
    chain: "SFXAL-CR seals (reference_clock_source, per_device_clock_ids[], per_device_offset_us[], per_device_drift_ppm[], alignment_method:NTP|PPS|manual, alignment_quality_score, alignment_timestamp, prevSfxalTag). Fusion composites (SFXMF-CR) must reference a valid SFXAL-CR issued within 24 hours. Temporal correlation claims in stenosis predictions (SFXPS-CR) inherit the SFXAL-CR's alignment_quality_score — a prediction based on a low-quality alignment carries an explicit temporal_confidence_caveat that reaches the reporting clinician. Clock drift accumulation above threshold triggers CLOCK-DRIFT-WARN-CR before the next fusion composite is sealed.",
    std: "IEEE 1588 PTP (precision time protocol) · NTP RFC 5905 · IHE PCD TF Vol.2 §3.72 (device time sync) · IEEE 11073-10101 (nomenclature, time) · FDA MDM (medical device management) · NIST SP 800-82 (ICS time sync) · ISO 14971 §4.3 (intended use, time-critical systems)",
    icon: <Clock className="w-4 h-4" />,
  },
  {
    gp: "GP-#1330", code: "SFXCG-CR", title: "Real-Time Cannulation Guidance Receipt",
    tag: "safety", families: ["CIED","CGM","BCI"],
    gap: "Vascular access procedures — IV, arterial line, central venous catheter, PICC, dialysis access, intrathecal — are performed under ultrasound guidance in most institutions, but the ultrasound image state at the moment of needle insertion is never attested. A clinician can document 'ultrasound-guided' without proving an image was active, in-plane, and showing the target vessel at insertion. Cannulation complications (pneumothorax, arterial puncture, nerve injury) are the leading category of preventable inpatient harm. For neurosurgical cannulation near neural tissue (intrathecal, epidural, DBS), the physiological monitoring state at insertion is safety-critical.",
    chain: "SFXCG-CR seals at the moment of insertion: (ultrasound_frame_hash, vessel_type, vessel_diameter_mm, depth_mm, needle_tip_confidence_score, in_plane_confirmed, physiological_fusion_ref, cardiac_rhythm_at_insertion, glucose_at_insertion, bci_stim_state_at_insertion, operator_npi_hash, complication_risk_score, prevSfxcgTag). Intrathecal/epidural/DBS variants require bci_stim_state_at_insertion == INHIBIT — if the BCI stimulation driver is ACTIVE when SFXCG-CR tries to seal, the guidance receipt is blocked and STIM-ACTIVE-DURING-CANNULATION-CR is issued. This is a hard safety gate, not a warning. The CGMCA-CR glucose reading at insertion provides diabetic vascular access risk context.",
    std: "ASA Practice Guidelines for Central Venous Access (2020) · ACEP ultrasound guidelines · AIUM practice parameter for ultrasound-guided vascular access · Joint Commission NPSG.07.04.01 (central line) · FDA 510(k) guidance for ultrasound systems · IEC 60601-2-37 (ultrasound safety) · NFPA 99 (healthcare facilities, vascular access) · IEC 81001-5-1",
    icon: <Navigation className="w-4 h-4" />,
  },
  {
    gp: "GP-#1331", code: "SFXPS-CR", title: "Predictive Stenosis Chain Receipt",
    tag: "novel", families: ["CIED","CGM","BCI"],
    gap: "AI-driven stenosis prediction tools (coronary artery calcium scoring, peripheral arterial disease risk, cerebrovascular stenosis progression) process multi-modal sensor data but their input data provenance is entirely unattested. A prediction from a CIED with a failing battery producing pressure waveform artifacts, or from a CGM in calibration drift, is indistinguishable from a prediction based on high-quality attested data. A wrong prediction cannot be traced to whether input sensors were calibrated, attested, or corrupted — the liability gap is identical to the BCIAI-CR gap in neural implants but the at-risk population is orders of magnitude larger.",
    chain: "SFXPS-CR extends BCIAI-CR + PSYAID-CR pattern to vascular AI. Seals (model_id, model_version_hash, training_cutoff_date, fusion_composite_ref, stenosis_type:coronary|peripheral|cerebrovascular, predicted_severity_percent, time_horizon_days, confidence, temporal_alignment_quality, sensor_stream_quality_hash, explicit_caveat:'STENOSIS PREDICTION — REQUIRES CLINICAL REVIEW BEFORE THERAPEUTIC INTERVENTION', prevSfxpsTag). Three pathways: (1) coronary — CIED pressure waveform morphology + ECG feature hash; (2) peripheral arterial — CGM trend slope over 30 days (diabetic arteriopathy progression rate); (3) cerebrovascular — BCI autonomic nervous system signals (peripheral vascular resistance markers). A prediction from a composite with alignment_quality < 0.7 receives a TEMPORAL-CAVEAT flag.",
    std: "ACC/AHA Guidelines for Peripheral Artery Disease (2024) · AHA/ASA Stroke Prevention Guidelines · SCCT Guidelines for Coronary CT Angiography · FDA AI/ML SaMD Action Plan 2021 · AHA Health Technology & Innovation Committee (AI in cardiology) · ICD-10-CM I70.x (atherosclerosis) · CPT 93922–93923 (peripheral arterial studies)",
    icon: <Activity className="w-4 h-4" />,
  },
  {
    gp: "GP-#1332", code: "SFXPW-CR", title: "Physiological Waveform Integrity Receipt",
    tag: "safety", families: ["CIED","BCI"],
    gap: "ICU and operating room clinical alarms — arrhythmia detection, arterial blood pressure crisis, hypoxia, capnography apnea — are generated from continuous waveform data, but the waveform state at the moment of alarm trigger is never attested. Post-hoc audit cannot distinguish a clinically real alarm from a motion artifact, a probe displacement, or an electrical interference event. ICU alarm fatigue (93% false-alarm rates in some studies) causes clinicians to disable or ignore alarms — but no standard allows auditors to prove which alarms were genuine and which were artifact without reviewing raw waveform archives that are frequently overwritten.",
    chain: "Extends BCIST-CR sliding-window attestation to ICU/OR waveform monitoring. SFXPW-CR seals each monitoring window: (waveform_type:ABP|ECG|SpO2|EtCO2|ICP, window_start_ns, window_end_ns, waveform_segment_hash, alarm_threshold_applied, alarm_triggered, alarm_type, artifact_probability_score, signal_quality_index, prevSfxpwTag). The artifact_probability_score is computed from motion sensor correlation, electrode impedance trend, and waveform morphology deviation — it is bound into the sealed receipt, not post-hoc assigned. A post-hoc audit claiming 'the alarm was a false positive' either matches the sealed artifact_probability_score or it doesn't. Clinical alarm events reference their triggering SFXPW-CR by receipt ID.",
    std: "AAMI/IEC 60601-1-8 (alarm systems in medical devices) · AAMI TIR13 (alarm fatigue) · Joint Commission NPSG.06.01.01 (medical device alarms) · IHE PCD ACM (alarm communication management) · FDA guidance on alarm systems (2019) · AHA Scientific Statement on physiologic monitoring (2023)",
    icon: <Radio className="w-4 h-4" />,
  },
  {
    gp: "GP-#1333", code: "SFXSM-CR", title: "Secure Clinical Alert Message Receipt",
    tag: "novel", families: ["CIED","CGM","BCI","PSY"],
    gap: "Clinical team alert messages carrying sensor readings — 'patient glucose 340, initiating insulin protocol', 'arrhythmia detected, call rapid response', 'ICP elevated, prepare for intervention' — are transmitted via secure messaging platforms (HIPAA-compliant SMS, Direct Protocol, EHR inbox) but the message content is not cryptographically bound to the sensor event that generated it. A nurse can forward an altered alert or enter a manual message claiming a reading that differs from the actual sensor output. Message integrity standards (TLS, S/MIME) attest the channel; none attest the monitoring data within the message.",
    chain: "Extends FAM-SMC Sovereign Messenger pattern to clinical monitoring. SFXSM-CR seals (message_hash, embedded_receipt_refs[], alert_type:critical|urgent|advisory, sensor_reading_claimed, sensor_receipt_ref, sender_npi_hash, recipient_npi_hash[], delivery_channel, delivery_timestamp_ns, prevSfxsmTag). The message cannot be sent without a valid sensor_receipt_ref — the claimed reading must match the attested reading or the seal fails with VALUE-MISMATCH-CR. Works for automated system alerts (EHR generated) and manual clinician messages alike. Downstream SFXAC-CR requires the ACK receipt to reference the SFXSM-CR that was delivered.",
    std: "HIPAA §164.312(a)(2)(iv) (encryption) · HL7 FHIR R4 Communication resource · IHE PCD ACM TF (alert communication) · NIST SP 800-185 (cSHAKE, message authentication) · DirectTrust HISP standards · Joint Commission medication alert standards · AAMI TIR13 (alarm communication)",
    icon: <MessageSquare className="w-4 h-4" />,
  },
  {
    gp: "GP-#1334", code: "SFXRT-CR", title: "Monitoring Continuity & Gap Attestation",
    tag: "compliance", families: ["CIED","CGM","BCI","PSY"],
    gap: "Continuous patient monitoring generates a record that appears complete but silently omits dropouts — sensor disconnections, device restarts, wireless connectivity gaps, and patient ambulation events. A 4-hour ICU monitoring record presented in a malpractice case as 'continuous monitoring' may have 23 minutes of dropout that were silently excluded from the data archive. Home monitoring for CGM and cardiac event monitors has even higher gap rates. No standard requires monitoring gaps to be explicitly documented with cause and duration — they are simply absent from the data.",
    chain: "Extends BCIST-CR sliding-window to multi-sensor continuous monitoring. SFXRT-CR seals each monitoring window: (monitoring_window_id, window_start_ns, window_end_ns, active_stream_ids[], gap_events[{start_ns, end_ns, cause_code, affected_streams[]}], coverage_percent, recovery_confirmed, prevSfxrtTag). Coverage_percent is computed at seal time — it cannot be retroactively improved. A monitoring record presented as evidence in clinical audit, litigation, or regulatory review carries the SFXRT-CR root that proves coverage_percent and lists every gap event with cause code (DEVICE_RESTART, CONNECTIVITY_LOSS, PATIENT_MOVEMENT, PROBE_DISPLACEMENT, POWER_FAILURE). Gaps are never silent.",
    std: "CMS CoP §482.13 (patient monitoring rights) · Joint Commission RC.02.01.01 (medical record completeness) · FDA MDR 21 CFR §803 (device malfunction reporting) · HIPAA §164.312(b) (audit controls) · IEC 81001-5-1 §7.4 (monitoring continuity) · Home monitoring: CMS HQRP monitoring standards",
    icon: <RefreshCw className="w-4 h-4" />,
  },
  {
    gp: "GP-#1335", code: "SFXAC-CR", title: "Alert-to-Action Closure Receipt",
    tag: "novel", families: ["CIED","CGM","BCI","PSY"],
    gap: "The most dangerous gap in clinical monitoring is not the alert itself but the care gap between alert delivery and clinical response. An AI stenosis prediction (SFXPS-CR) that triggers an alert (SFXSM-CR) that goes unacknowledged for 4 hours while the patient deteriorates cannot be audited after the fact — no standard proves whether the alert was seen, when it was read, whether an action was taken, or whether the response latency was within safe bounds. 'Alert fatigue' — the documented phenomenon of clinicians ignoring or disabling alerts — is entirely unauditable by any current standard.",
    chain: "Closes the loop: SFXPS-CR prediction → SFXSM-CR delivery → ACK receipt → documented action. SFXAC-CR seals (alert_ref, delivery_receipt_ref, ack_clinician_npi_hash, ack_device_id, ack_timestamp_ns, action_taken_code, action_detail_hash, response_latency_ms, escalation_triggered, prevSfxacTag). Unacknowledged alerts after a configurable timeout (critical: 5 min, urgent: 15 min, advisory: 60 min) automatically generate ESCALATION-CHAIN-CR and advance to next-tier recipient. Post-hoc audit proves: (1) the alert was sent and delivered (SFXSM-CR), (2) it was opened and acknowledged (SFXAC-CR), (3) an action was documented, (4) response latency was within protocol bounds. The 'we never saw it' defense becomes machine-verifiable.",
    std: "Joint Commission NPSG.06.01.01 (alarm response) · AAMI TIR13 §7 (escalation policy) · CMS CoP §482.13(e) (response to patient needs) · IHE PCD ACM §3.4 (alert escalation) · ACEP critical results reporting standards · Leapfrog Hospital Survey (ICU monitoring standards) · AAEM critical alert standards",
    icon: <Bell className="w-4 h-4" />,
  },
  {
    gp: "GP-#1336", code: "SFXBG-CR", title: "BCI-Guided Surgical Navigation Receipt",
    tag: "safety", families: ["BCI","CIED"],
    gap: "DBS (deep brain stimulation) electrode placement and intrathecal/epidural cannulation require simultaneous neural recording (to confirm electrode position by neural response) and stimulation testing (to confirm therapeutic effect) — but the stimulation state and surgical guidance state are managed in separate data systems with no interlocking. A stimulation test applied while the cannula is still traversing neural tissue can cause spread of current to unintended structures. No standard binds the stimulation state, the surgical guidance state, and the intraoperative neural monitoring continuity into a single attested tri-receipt.",
    chain: "SFXBG-CR binds three existing receipts into a surgical navigation seal: (bcisc_receipt_ref, bcist_receipt_ref, sfxcg_receipt_ref, stim_state_at_guidance_seal:INHIBIT|TEST|ACTIVE, neural_recording_continuity_ref, electrode_depth_mm, impedance_ohms, neural_response_hash, approach_trajectory_hash, prevSfxbgTag). Hard gate: bcisc_stim_state must be INHIBIT when sfxcg_receipt seals at insertion. If stimulation is in TEST or ACTIVE state when the guidance receipt attempts to seal, STIM-ACTIVE-DURING-CANNULATION-CR is issued, the guidance receipt is blocked, and the hardware stimulation interlock (from BCISC-CR) fires STIM-INHIBIT. This gate cannot be overridden in software — only a physical device reset clears it.",
    std: "FDA PMA guidance for DBS devices · NANS (Neuromodulation Society) practice guidelines · ACNS intraoperative neurophysiology monitoring standards · IEC 60601-2-10 (nerve stimulators) · ISO 14971 §6 (risk control, irreversible harm) · ASTM F2510 (neurostimulation safety) · IEC 81001-5-1",
    icon: <Brain className="w-4 h-4" />,
  },
  {
    gp: "GP-#1337", code: "SFXSD-CR", title: "Sensor Fusion Sovereignty Declaration",
    tag: "core", families: ["CIED","CGM","BCI","PSY"],
    gap: "A patient monitored by a pacemaker, a CGM, a BCI, and a psychological biometric assessment platform generates data across four independent device chains with no cross-device audit anchor. No standard provides a patient-portable root that ties every monitoring event, clinical decision, and alert-to-action closure across all devices into a single verifiable record. Post-hoc audit of multi-device adverse events requires reconstructing provenance from four separate data systems — impossible in practice, unenforceable in litigation.",
    chain: "SFXSD-CR is the sovereignty declaration anchoring all 9 prior receipts with explicit cross-family chain references. Seals a Merkle root over (SFXMF-CR.chainHead, SFXCG-CR.chainHead, SFXPS-CR.chainHead, SFXPW-CR.chainHead, SFXSM-CR.chainHead, SFXRT-CR.chainHead, SFXAC-CR.chainHead, SFXBG-CR.chainHead) with tri-signature: (1) treating institution, (2) device manufacturers (one entry per active device family), (3) Guardian Posse chain authority. Patient-portable: the SFXSD-CR root is the patient's own cross-device monitoring audit anchor. HL7 FHIR R4 export bundles the SFXSD-CR root as a DocumentReference for care transition and regulatory submission.",
    std: "21st Century Cures Act § patient data rights · HIPAA Right of Access 45 CFR §164.524 · HL7 FHIR R4 DocumentReference · ONC USCDI v4 · CMS Blue Button 2.0 · FDA IMDRF cybersecurity guidance (2020) · EU MDR Article 14 (unique device identification + traceability) · IEEE P2933 (clinical IoT data framework)",
    icon: <ShieldCheck className="w-4 h-4" />,
  },
];

// ── Invention card ─────────────────────────────────────────────────────────────
function InvCard({ inv }: { inv: Inv }) {
  const [open, setOpen] = useState(false);
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-white/8 bg-white/3 overflow-hidden">
      <button type="button" onClick={() => setOpen(o => !o)}
        className="w-full text-left px-5 py-4 flex items-start gap-4 hover:bg-white/3 transition-colors">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
          style={{ background: "rgba(249,115,22,0.12)", border: "1px solid rgba(249,115,22,0.28)", color: ORA }}>
          {inv.icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center flex-wrap gap-2 mb-1">
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest" style={{ color: ORA }}>
              {inv.gp}
            </span>
            <span className="text-[9px] font-mono border px-1.5 py-0.5 rounded uppercase tracking-widest text-white/50 border-white/10">
              {inv.code}
            </span>
            <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded uppercase tracking-widest ${TAG_STYLE[inv.tag]}`}>
              {inv.tag}
            </span>
            <div className="flex gap-1 ml-1">
              {inv.families.map(f => (
                <span key={f} className="text-[8px] font-mono px-1.5 py-0.5 rounded-sm border border-white/10"
                  style={{ color: FAMILY_COLOR[f], borderColor: FAMILY_COLOR[f] + "30", background: FAMILY_COLOR[f] + "10" }}>
                  {f}
                </span>
              ))}
            </div>
          </div>
          <div className="font-serif text-base text-white font-medium">{inv.title}</div>
        </div>
        <div className="shrink-0 mt-1">
          {open ? <ChevronUp className="w-4 h-4 text-white/30" /> : <ChevronDown className="w-4 h-4 text-white/30" />}
        </div>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22 }}
            className="overflow-hidden border-t border-white/8">
            <div className="px-5 py-5 space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[9.5px] font-mono uppercase tracking-widest text-rose-400">
                  <AlertTriangle className="w-3 h-3" /> Gap this addresses
                </div>
                <p className="text-sm text-white/60 leading-relaxed">{inv.gap}</p>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[9.5px] font-mono uppercase tracking-widest" style={{ color: ORA }}>
                  <ShieldCheck className="w-3 h-3" /> Chain mechanism
                </div>
                <p className="text-sm text-white/60 leading-relaxed">{inv.chain}</p>
              </div>
              <div className="rounded-lg border border-white/8 bg-white/3 px-4 py-3">
                <div className="text-[9.5px] font-mono uppercase tracking-widest text-white/30 mb-2">Standards &amp; references</div>
                <p className="text-[11px] font-mono text-white/50 leading-relaxed">{inv.std}</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Cross-family integration map ────────────────────────────────────────────────
const UPSTREAM = [
  { family: "FAM-CIED", code: "CIEDTB-CR", desc: "Cardiac pressure waveform · RR intervals", color: ROS },
  { family: "FAM-CGM",  code: "CGMCA-CR",  desc: "Glucose trend · insulin commands",         color: EME },
  { family: "FAM-BCI",  code: "BCIST-CR",  desc: "Neural streams · stimulation state",       color: CYA },
  { family: "FAM-PSY",  code: "PSYASS-CR", desc: "HRV · EDA · biometric assessment",         color: VIO },
];
const DOWNSTREAM = [
  { code: "SFXCG-CR",  label: "Cannulation guidance", color: ORA },
  { code: "SFXPS-CR",  label: "Stenosis prediction",  color: ORA },
  { code: "SFXPW-CR",  label: "Waveform alarms",      color: ORA },
  { code: "SFXSM-CR",  label: "Secure alert msg",     color: ORA },
  { code: "SFXRT-CR",  label: "Monitoring continuity", color: ORA },
  { code: "SFXAC-CR",  label: "Alert closure",         color: ORA },
  { code: "SFXBG-CR",  label: "Surgical navigation",   color: ORA },
];

function IntegrationMap() {
  return (
    <div className="space-y-6">
      <p className="text-sm text-white/50 leading-relaxed">
        FAM-SFX is a cross-cutting chain that sits between the four medical device
        families and the clinical decision layer. Every invention either consumes
        upstream receipts (CIED/CGM/BCI/PSY) or produces receipts that downstream
        clinical decisions must reference.
      </p>

      <div className="grid gap-6 lg:grid-cols-[1fr_auto_1fr]">
        {/* Upstream */}
        <div className="space-y-2">
          <div className="text-[9.5px] font-mono uppercase tracking-widest text-white/30 mb-3">Upstream receipts (inputs)</div>
          {UPSTREAM.map(u => (
            <div key={u.family} className="rounded-xl border px-4 py-3 flex items-start gap-3"
              style={{ borderColor: u.color + "30", background: u.color + "08" }}>
              <div className="w-2 h-2 rounded-full mt-1.5 shrink-0" style={{ background: u.color }} />
              <div>
                <div className="text-xs font-mono font-bold" style={{ color: u.color }}>{u.family} · {u.code}</div>
                <div className="text-[10px] text-white/40 mt-0.5">{u.desc}</div>
              </div>
            </div>
          ))}
          {/* SFXAL-CR */}
          <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3">
            <div className="text-xs font-mono font-bold text-amber-400">SFXAL-CR · Clock alignment</div>
            <div className="text-[10px] text-white/40 mt-0.5">Cross-device temporal attestation</div>
          </div>
        </div>

        {/* Center: fusion node */}
        <div className="flex flex-col items-center justify-center gap-3 py-6 lg:py-0">
          <div className="hidden lg:flex flex-col items-center gap-1">
            {[0,1,2].map(i => (
              <motion.div key={i} className="w-px h-5 rounded"
                style={{ background: ORA + "40" }}
                animate={{ opacity: [0.3, 1, 0.3] }}
                transition={{ duration: 1.4, repeat: Infinity, delay: i * 0.2 }} />
            ))}
          </div>
          <div className="rounded-2xl border px-5 py-4 text-center"
            style={{ borderColor: ORA + "50", background: ORA + "0f" }}>
            <div className="text-[9.5px] font-mono uppercase tracking-widest mb-2" style={{ color: ORA }}>GP-#1328</div>
            <div className="text-sm font-mono font-bold text-white">SFXMF-CR</div>
            <div className="text-[10px] text-white/40 mt-1">Multi-Modal Fusion</div>
            <div className="text-[9px] font-mono mt-2" style={{ color: ORA }}>composite_hash</div>
          </div>
          <div className="hidden lg:flex flex-col items-center gap-1">
            {[0,1,2].map(i => (
              <motion.div key={i} className="w-px h-5 rounded"
                style={{ background: ORA + "40" }}
                animate={{ opacity: [0.3, 1, 0.3] }}
                transition={{ duration: 1.4, repeat: Infinity, delay: i * 0.2 + 0.7 }} />
            ))}
          </div>
        </div>

        {/* Downstream */}
        <div className="space-y-2">
          <div className="text-[9.5px] font-mono uppercase tracking-widest text-white/30 mb-3">Downstream clinical decisions</div>
          {DOWNSTREAM.map(d => (
            <div key={d.code} className="rounded-xl border border-orange-500/20 bg-orange-500/5 px-4 py-2.5 flex items-center gap-3">
              <Zap className="w-3 h-3 shrink-0" style={{ color: ORA }} />
              <div>
                <div className="text-xs font-mono font-bold" style={{ color: ORAL }}>{d.code}</div>
                <div className="text-[10px] text-white/40">{d.label}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Sovereignty */}
      <div className="rounded-xl border border-white/10 bg-white/3 px-4 py-3 flex items-center gap-3">
        <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: ORA }} />
        <div>
          <span className="text-xs font-mono font-bold" style={{ color: ORAL }}>SFXSD-CR</span>
          <span className="text-xs text-white/40 ml-2">Sovereignty Declaration — Merkle root over all 9 receipt chain heads · patient-portable</span>
        </div>
      </div>
    </div>
  );
}

// ── Live Fusion Demo ───────────────────────────────────────────────────────────
interface Stream {
  id: string; label: string; family: string; color: string;
  receiptCode: string; unit: string; value: () => number;
  riskContrib: (v: number) => number;
}

const STREAMS: Stream[] = [
  {
    id: "cied", label: "Cardiac Pressure Waveform", family: "CIED", color: ROS,
    receiptCode: "CIEDTB-CR", unit: "mmHg",
    value: () => 80 + Math.round(Math.random() * 80),
    riskContrib: v => Math.min(1, Math.max(0, (v - 80) / 100)),
  },
  {
    id: "cgm",  label: "Continuous Glucose Trend",  family: "CGM",  color: EME,
    receiptCode: "CGMCA-CR",  unit: "mg/dL",
    value: () => 90 + Math.round(Math.random() * 180),
    riskContrib: v => Math.min(1, Math.max(0, (v - 90) / 180)),
  },
  {
    id: "bci",  label: "Neural Autonomic Signal",   family: "BCI",  color: CYA,
    receiptCode: "BCIST-CR",  unit: "µV rms",
    value: () => Math.round(Math.random() * 100 + 10),
    riskContrib: v => Math.min(1, Math.max(0, v / 110)),
  },
  {
    id: "psy",  label: "HRV / EDA Biometrics",      family: "PSY",  color: VIO,
    receiptCode: "PSYASS-CR", unit: "ms SDNN",
    value: () => Math.round(Math.random() * 60 + 20),
    riskContrib: v => Math.min(1, Math.max(0, (80 - v) / 60)),
  },
];

const VESSELS = [
  { id: "coronary",      label: "Coronary",                cpt: ["93454","93455","93458","93461"] },
  { id: "peripheral",    label: "Peripheral Arterial",      cpt: ["93922","93923"] },
  { id: "cerebrovascular", label: "Cerebrovascular",        cpt: ["93880","93882"] },
];

interface SfxComposite {
  mfReceipt: string;
  compositeHash: string;
  quality: number;
  alignRef: string;
  streamCount: number;
  stenosisRisk: number;
  psReceipt: string | null;
  psThresholdMet: boolean;
  vessel: string;
  confidenceScore: number;
  uncertaintyBand: string;
  modelId: string;
  trainingCutoff: string;
  temporalCaveat: boolean;
}

// ── Medical Code Registry ──────────────────────────────────────────────────────
interface SfxCodeEntry {
  family: string; color: string;
  icd10: { code: string; desc: string }[];
  cpt:   { code: string; desc: string }[];
  hcpcs: { code: string; desc: string }[];
  chain: string;
}

export const CODE_REGISTRY: SfxCodeEntry[] = [
  {
    family: "FAM-SFX · Vascular", color: ORA,
    icd10: [
      { code: "I25.10",   desc: "ASHD of native coronary artery, unspecified" },
      { code: "I25.110",  desc: "ASHD of native coronary artery with unstable angina" },
      { code: "I70.0",    desc: "Atherosclerosis of aorta" },
      { code: "I70.201",  desc: "Atherosclerosis of native arteries of extremities, right leg" },
      { code: "I70.209",  desc: "Atherosclerosis of native arteries of extremities, unspecified" },
      { code: "E11.51",   desc: "Type 2 DM with diabetic peripheral angiopathy without gangrene" },
      { code: "I65.29",   desc: "Occlusion/stenosis of carotid artery, unspecified" },
      { code: "I66.01",   desc: "Occlusion/stenosis of right middle cerebral artery" },
      { code: "T80.211A", desc: "Bloodstream infection due to central venous catheter, initial" },
    ],
    cpt: [
      { code: "93922",  desc: "Peripheral arterial disease study, unilateral" },
      { code: "93923",  desc: "Peripheral arterial disease study, bilateral" },
      { code: "93454",  desc: "Coronary angiography, selective catheter" },
      { code: "93455",  desc: "Coronary angiography with grafts" },
      { code: "93458",  desc: "Left heart catheterization + coronary angiography" },
      { code: "93461",  desc: "Right + left heart cath + coronary angiography" },
      { code: "93880",  desc: "Duplex scan of extracranial arteries, complete bilateral" },
      { code: "93882",  desc: "Duplex scan of extracranial arteries, unilateral or limited" },
      { code: "36555",  desc: "Central venous access (CVA) device, age ≥5, non-tunneled" },
      { code: "36556",  desc: "CVA device, age ≥5, non-tunneled, via internal/external jugular" },
      { code: "36560",  desc: "CVA device with subcutaneous port, age ≥5" },
      { code: "36561",  desc: "CVA device with subcutaneous port, tunneled, age ≥5" },
    ],
    hcpcs: [
      { code: "G0278", desc: "Iliac/femoral duplex scan at time of cardiac catheterization" },
    ],
    chain: "SFXPS-CR governs coronary/peripheral/cerebrovascular stenosis codes · SFXCG-CR governs central line / PICC / cannulation codes (CPT 36555–36561)",
  },
];

export function FusionDemo() {
  const [active, setActive]   = useState<Record<string, boolean>>({ cied: true, cgm: true, bci: true, psy: false });
  const [weights, setWeights] = useState<Record<string, number>>({ cied: 0.9, cgm: 0.85, bci: 0.75, psy: 0.6 });
  const [readings, setReadings] = useState<Record<string, number>>({});
  const [vessel, setVessel]   = useState(VESSELS[0].id);
  const [threshold, setThreshold] = useState(50);
  const [composite, setComposite] = useState<SfxComposite | null>(null);
  const [sealing, setSealing] = useState(false);

  // Live readings every 2.2 s
  useEffect(() => {
    const update = () => {
      const r: Record<string, number> = {};
      STREAMS.forEach(s => { r[s.id] = s.value(); });
      setReadings(r);
    };
    update();
    const id = setInterval(update, 2200);
    return () => clearInterval(id);
  }, []);

  // Reset composite when inputs change after a seal
  useEffect(() => { setComposite(null); }, [active, weights, vessel, threshold]);

  function seal() {
    setSealing(true);
    setComposite(null);
    setTimeout(() => {
      const activeStreams = STREAMS.filter(s => active[s.id]);
      if (activeStreams.length === 0) { setSealing(false); return; }

      const totalWeight  = activeStreams.reduce((sum, s) => sum + weights[s.id], 0);
      const quality      = Math.round((totalWeight / activeStreams.length) * 100);
      const temporalCaveat = quality < 70;

      // Weighted stenosis risk
      const rawRisk = activeStreams.reduce((acc, s) => {
        return acc + (s.riskContrib(readings[s.id] ?? 100) * weights[s.id]);
      }, 0) / (totalWeight || 1);
      const stenosisRisk = Math.round(rawRisk * 100);

      const psThresholdMet = stenosisRisk >= threshold;

      const seed = JSON.stringify({ active, weights, readings, vessel });
      const mfReceipt = `SFXMF-${makeHash(seed + "mf").slice(0, 12)}`;
      const psReceipt = psThresholdMet ? `SFXPS-${makeHash(seed + "ps").slice(0, 12)}` : null;
      const confidenceScore = Math.round(quality * 0.95);
      const half = Math.round(stenosisRisk * 0.12);

      setComposite({
        mfReceipt,
        compositeHash: makeHash(seed),
        quality,
        alignRef: "SFXAL-" + makeHash("align" + seed).slice(0, 10),
        streamCount: activeStreams.length,
        stenosisRisk,
        psReceipt,
        psThresholdMet,
        vessel,
        confidenceScore,
        uncertaintyBand: `±${half}%`,
        modelId: "GP-VASCULAR-MODEL-v2.4.1",
        trainingCutoff: "2025-11-01",
        temporalCaveat,
      });
      setSealing(false);
    }, 900);
  }

  const activeCount = Object.values(active).filter(Boolean).length;
  const vesselObj   = VESSELS.find(v => v.id === vessel)!;

  return (
    <div className="space-y-6">
      <p className="text-sm text-white/50 leading-relaxed">
        Toggle sensor streams, adjust confidence weights, choose the target
        vessel, and set the clinical stenosis threshold. Seal the SFXMF-CR
        composite — if the AI risk score meets the threshold, SFXPS-CR is
        automatically triggered and its full receipt is displayed. A prediction
        from degraded streams inherits a lower confidence score and a temporal
        caveat flag.
      </p>

      {/* ── Vessel + threshold controls ── */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label className="text-[10px] font-mono uppercase tracking-widest text-white/40">
            Target Vessel (SFXPS-CR pathway)
          </label>
          <div className="flex flex-col gap-1.5">
            {VESSELS.map(v => (
              <button key={v.id} type="button"
                onClick={() => setVessel(v.id)}
                className="text-left rounded-lg border px-3 py-2 transition-all"
                style={vessel === v.id
                  ? { borderColor: ORA + "50", background: ORA + "0d", color: ORAL }
                  : { borderColor: "rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.02)", color: "rgba(255,255,255,0.4)" }}>
                <div className="text-xs font-medium">{v.label}</div>
                <div className="text-[9px] font-mono mt-0.5 opacity-60">CPT {v.cpt.join(" · ")}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <div className="space-y-2">
            <label className="text-[10px] font-mono uppercase tracking-widest text-white/40">
              Clinical threshold: <span style={{ color: ORA }}>{threshold}%</span>
            </label>
            <input type="range" min={20} max={80} value={threshold}
              onChange={e => setThreshold(Number(e.target.value))}
              className="w-full cursor-pointer"
              style={{ accentColor: ORA }} />
            <p className="text-[10px] font-mono text-white/30 leading-relaxed">
              When computed stenosis risk ≥ {threshold}%, SFXPS-CR is sealed and
              CPT codes are released for clinical review. Below threshold — no
              SFXPS-CR is issued.
            </p>
          </div>
        </div>
      </div>

      {/* ── Sensor stream cards ── */}
      <div className="grid gap-3 sm:grid-cols-2">
        {STREAMS.map(s => {
          const on = active[s.id];
          const w  = weights[s.id];
          return (
            <div key={s.id} className="rounded-xl border p-4 transition-all"
              style={{
                borderColor: on ? s.color + "40" : "rgba(255,255,255,0.08)",
                background:  on ? s.color + "08" : "rgba(255,255,255,0.02)",
              }}>
              <div className="flex items-center justify-between mb-3">
                <div>
                  <div className="text-xs font-mono font-bold" style={{ color: on ? s.color : "#6b7280" }}>
                    {s.family} · {s.receiptCode}
                  </div>
                  <div className="text-[10px] text-white/40 mt-0.5">{s.label}</div>
                </div>
                {/* Toggle */}
                <button type="button"
                  onClick={() => setActive(a => ({ ...a, [s.id]: !a[s.id] }))}
                  className="w-9 h-5 rounded-full transition-all relative shrink-0"
                  style={{
                    background: on ? s.color + "50" : "rgba(255,255,255,0.1)",
                    border: `1px solid ${on ? s.color + "60" : "rgba(255,255,255,0.15)"}`,
                  }}>
                  <div className="absolute top-0.5 w-4 h-4 rounded-full transition-all"
                    style={{ left: on ? "calc(100% - 18px)" : "2px", background: on ? s.color : "#4b5563" }} />
                </button>
              </div>
              {on && (
                <>
                  <div className="flex items-baseline gap-2 mb-2">
                    <motion.span key={readings[s.id]} initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                      className="text-xl font-mono font-bold" style={{ color: s.color }}>
                      {readings[s.id] ?? "—"}
                    </motion.span>
                    <span className="text-[10px] font-mono text-white/40">{s.unit}</span>
                    <span className="text-[9px] font-mono text-white/20 ml-auto">live</span>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[9px] font-mono text-white/30">
                      <span>confidence weight</span>
                      <span style={{ color: s.color }}>{Math.round(w * 100)}%</span>
                    </div>
                    <input type="range" min={10} max={100} value={Math.round(w * 100)}
                      onChange={e => setWeights(ww => ({ ...ww, [s.id]: Number(e.target.value) / 100 }))}
                      className="w-full h-1 rounded-full cursor-pointer"
                      style={{ accentColor: s.color }} />
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* ── Seal button ── */}
      <button type="button" onClick={seal} disabled={sealing || activeCount === 0}
        className="w-full py-3.5 rounded-xl font-mono font-bold text-sm flex items-center justify-center gap-2 transition-all hover:-translate-y-0.5 disabled:opacity-40"
        style={{ background: "rgba(249,115,22,0.12)", border: "1px solid rgba(249,115,22,0.35)", color: ORAL }}>
        {sealing
          ? <><RefreshCw className="w-4 h-4 animate-spin" /> Sealing composite…</>
          : <><GitMerge className="w-4 h-4" /> Seal SFXMF-CR — {activeCount} stream{activeCount !== 1 ? "s" : ""} active →</>}
      </button>

      {/* ── Results ── */}
      <AnimatePresence>
        {composite && (
          <motion.div key={composite.mfReceipt} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className="space-y-4">

            {/* SFXMF-CR composite */}
            <div className="rounded-xl border border-orange-500/25 bg-orange-500/5 p-4 space-y-2">
              <div className="flex items-center gap-2 mb-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span className="text-sm font-bold text-emerald-400">SFXMF-CR Sealed</span>
                {composite.temporalCaveat && (
                  <span className="text-[9px] font-mono border border-amber-500/40 bg-amber-500/10 text-amber-400 px-1.5 py-0.5 rounded uppercase tracking-widest">
                    temporal-caveat
                  </span>
                )}
              </div>
              {([
                ["Receipt ID",        composite.mfReceipt],
                ["Composite hash",    composite.compositeHash.slice(0, 24) + "…"],
                ["Active streams",    `${composite.streamCount} / ${STREAMS.length}`],
                ["Fusion quality",    `${composite.quality}%`],
                ["Temporal align ref", composite.alignRef + "…"],
                ["Alignment quality", composite.quality >= 70 ? "PASS" : "LOW — temporal caveat applied"],
              ] as [string, string][]).map(([k, v]) => (
                <div key={k} className="flex items-start gap-3 text-[10px] font-mono">
                  <span className="text-white/30 w-36 shrink-0">{k}</span>
                  <span style={{ color: k === "Alignment quality" && composite.quality < 70 ? AMB : ORAL }}>{v}</span>
                </div>
              ))}
            </div>

            {/* SFXPS-CR — threshold met */}
            {composite.psThresholdMet && composite.psReceipt && (
              <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
                className="rounded-xl border p-4 space-y-3"
                style={{ borderColor: ROS + "50", background: ROS + "07" }}>
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 shrink-0" style={{ color: ROS }} />
                  <span className="text-sm font-bold" style={{ color: ROS }}>SFXPS-CR Triggered</span>
                  <span className="text-[9px] font-mono border px-1.5 py-0.5 rounded uppercase tracking-widest ml-auto"
                    style={{ borderColor: ROS + "40", background: ROS + "10", color: ROS }}>
                    threshold met ≥{threshold}%
                  </span>
                </div>

                {/* Risk gauge */}
                <div>
                  <div className="flex items-end gap-3 mb-1">
                    <div className="text-4xl font-mono font-bold" style={{ color: ROS }}>
                      {composite.stenosisRisk}%
                    </div>
                    <div className="text-sm text-white/40 mb-1.5">
                      stenosis risk · {composite.vessel === "coronary" ? "coronary" : composite.vessel === "peripheral" ? "peripheral arterial" : "cerebrovascular"}
                    </div>
                  </div>
                  <div className="h-2.5 rounded-full bg-white/8 overflow-hidden mb-0.5">
                    <motion.div className="h-full rounded-full"
                      initial={{ width: 0 }} animate={{ width: `${composite.stenosisRisk}%` }}
                      transition={{ duration: 0.7, ease: "easeOut" }}
                      style={{ background: `linear-gradient(90deg, ${AMB}, ${ROS})` }} />
                  </div>
                  <div className="flex justify-between text-[9px] font-mono text-white/20">
                    <span>0%</span>
                    <span className="text-white/30">threshold {threshold}%</span>
                    <span>100%</span>
                  </div>
                </div>

                {/* Full SFXPS-CR receipt fields */}
                <div className="rounded-lg border border-white/8 bg-white/3 px-4 py-3 space-y-1.5">
                  <div className="text-[9px] font-mono uppercase tracking-widest text-white/25 mb-2">
                    SFXPS-CR receipt fields (sealed)
                  </div>
                  {([
                    ["receipt_id",           composite.psReceipt],
                    ["sfxmf_composite_root", composite.compositeHash.slice(0, 20) + "…"],
                    ["model_id",             composite.modelId],
                    ["training_cutoff",      composite.trainingCutoff],
                    ["stenosis_type",        composite.vessel],
                    ["predicted_severity",   composite.stenosisRisk + "%"],
                    ["confidence_score",     composite.confidenceScore + "%"],
                    ["uncertainty_band",     composite.uncertaintyBand],
                    ["clinical_threshold_met", "true"],
                    ["temporal_caveat",      composite.temporalCaveat ? "LOW-QUALITY-ALIGNMENT" : "none"],
                    ["cpt_codes_released",   vesselObj.cpt.join(" · ")],
                  ] as [string, string][]).map(([k, v]) => (
                    <div key={k} className="flex items-start gap-3 text-[10px] font-mono">
                      <span className="text-white/25 w-36 shrink-0">{k}</span>
                      <span className={k === "clinical_threshold_met" ? "text-emerald-400 font-bold" :
                        k === "temporal_caveat" && composite.temporalCaveat ? "text-amber-400" :
                        "text-rose-300"}>{v}</span>
                    </div>
                  ))}
                </div>

                <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2">
                  <p className="text-[10px] font-mono text-amber-400/80 leading-relaxed">
                    ⚠ AI STENOSIS CLASSIFICATION — REQUIRES PHYSICIAN REVIEW BEFORE PROCEDURE AUTHORIZATION
                    · CPT codes {vesselObj.cpt.join(", ")} held pending clinician confirmation
                  </p>
                </div>
              </motion.div>
            )}

            {/* SFXPS-CR — threshold NOT met */}
            {!composite.psThresholdMet && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                className="rounded-xl border border-white/10 bg-white/2 p-4">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)" }}>
                    <Activity className="w-4 h-4 text-white/25" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-xs font-mono font-bold text-white/40">SFXPS-CR</span>
                      <span className="text-[9px] font-mono border border-white/10 text-white/25 px-1.5 py-0.5 rounded uppercase tracking-widest">
                        not triggered
                      </span>
                    </div>
                    <p className="text-[10px] font-mono text-white/30 leading-relaxed">
                      Computed risk {composite.stenosisRisk}% is below clinical threshold {threshold}%.
                      No SFXPS-CR issued — CPT {vesselObj.cpt.join("/")} remain blocked.
                    </p>
                  </div>
                </div>
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Alert chain flow ───────────────────────────────────────────────────────────
type AlertState = "idle" | "predicting" | "alerting" | "delivered" | "acked" | "escalated";

export function AlertChain() {
  const [state, setState] = useState<AlertState>("idle");
  const [ackMs, setAckMs] = useState<number | null>(null);
  const [escalated, setEscalated] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function startChain() {
    setState("predicting");
    setAckMs(null);
    setEscalated(false);
    timerRef.current = setTimeout(() => setState("alerting"), 800);
    timerRef.current = setTimeout(() => setState("delivered"), 1600);
    // 8 second auto-escalation if no ACK
    timerRef.current = setTimeout(() => {
      setEscalated(true);
      setState("escalated");
    }, 9600);
  }

  function ack() {
    if (timerRef.current) clearTimeout(timerRef.current);
    const ms = state === "delivered" ? Math.round(1600 + Math.random() * 5000) : Math.round(Math.random() * 3000 + 500);
    setAckMs(ms);
    setState("acked");
  }

  function reset() { setState("idle"); setAckMs(null); setEscalated(false); }

  const steps = [
    { id: "sfxps",  label: "SFXPS-CR",  desc: "Stenosis prediction sealed",     active: ["predicting","alerting","delivered","acked","escalated"] },
    { id: "sfxsm",  label: "SFXSM-CR",  desc: "Alert message sent + receipt",   active: ["alerting","delivered","acked","escalated"] },
    { id: "sfxrt",  label: "SFXRT-CR",  desc: "Monitoring continuity confirmed", active: ["delivered","acked","escalated"] },
    { id: "sfxac",  label: "SFXAC-CR",  desc: state === "acked" ? `Acknowledged — ${ackMs}ms response` : escalated ? "ESCALATION-CHAIN-CR issued" : "Awaiting acknowledgement…", active: ["acked","escalated"] },
  ];

  return (
    <div className="space-y-5">
      <p className="text-sm text-white/50 leading-relaxed">
        Simulates the full alert chain: stenosis prediction → secure alert message
        → monitoring continuity → acknowledgement (or escalation). Unacknowledged
        alerts escalate after a configurable timeout and produce a ESCALATION-CHAIN-CR
        — "we never saw it" becomes machine-verifiable.
      </p>

      {state === "idle" && (
        <button type="button" onClick={startChain}
          className="w-full py-3.5 rounded-xl font-mono font-bold text-sm flex items-center justify-center gap-2 transition-all hover:-translate-y-0.5"
          style={{ background: "rgba(249,115,22,0.12)", border: "1px solid rgba(249,115,22,0.35)", color: ORAL }}>
          <Bell className="w-4 h-4" /> Trigger stenosis alert chain →
        </button>
      )}

      {state !== "idle" && (
        <div className="flex flex-col gap-0 max-w-sm">
          {steps.map((step, i) => {
            const isActive = (step.active as string[]).includes(state);
            const isCurrent = (step.active as string[])[0] === state || (state === "escalated" && step.id === "sfxac");
            return (
              <div key={step.id} className="flex items-start gap-3">
                <div className="flex flex-col items-center">
                  <motion.div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-mono font-bold shrink-0"
                    animate={isCurrent ? { scale: [1, 1.1, 1] } : {}}
                    transition={{ duration: 0.6, repeat: isCurrent ? Infinity : 0 }}
                    style={{
                      background: isActive ? ORA + "20" : "rgba(255,255,255,0.05)",
                      border: `1px solid ${isActive ? ORA + "60" : "rgba(255,255,255,0.1)"}`,
                      color: isActive ? ORA : "#6b7280",
                    }}>
                    {isActive ? <CheckCircle2 className="w-4 h-4" /> : i + 1}
                  </motion.div>
                  {i < steps.length - 1 && (
                    <div className="w-px flex-1 my-1 min-h-[24px]"
                      style={{ background: isActive ? ORA + "40" : "rgba(255,255,255,0.06)" }} />
                  )}
                </div>
                <div className="pt-1.5 pb-2 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold" style={{ color: isActive ? ORAL : "#6b7280" }}>{step.label}</span>
                    {isCurrent && !isActive && <motion.div className="w-1.5 h-1.5 rounded-full" style={{ background: ORA }}
                      animate={{ opacity: [1, 0.2, 1] }} transition={{ duration: 0.7, repeat: Infinity }} />}
                  </div>
                  <div className={`text-[10px] font-mono mt-0.5 ${
                    step.id === "sfxac" && escalated ? "text-rose-400" :
                    step.id === "sfxac" && state === "acked" ? "text-emerald-400" :
                    isActive ? "text-white/50" : "text-white/20"
                  }`}>{step.desc}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {state === "delivered" && (
        <button type="button" onClick={ack}
          className="w-full py-3 rounded-xl font-mono font-bold text-sm flex items-center justify-center gap-2 transition-all"
          style={{ background: "rgba(52,211,153,0.1)", border: "1px solid rgba(52,211,153,0.35)", color: EME }}>
          <CheckCircle2 className="w-4 h-4" /> Acknowledge alert (issue SFXAC-CR) →
        </button>
      )}

      {state === "escalated" && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/8 px-4 py-3">
          <div className="flex items-center gap-2 text-rose-400 text-xs font-mono font-bold mb-1">
            <AlertTriangle className="w-3.5 h-3.5" /> ESCALATION-CHAIN-CR issued
          </div>
          <p className="text-[11px] font-mono text-rose-400/60 leading-relaxed">
            Alert unacknowledged beyond timeout threshold. Escalated to next-tier clinician.
            Original delivery and escalation are both attested — the care gap is now machine-verifiable.
          </p>
        </div>
      )}

      {state === "acked" && (
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-3">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-mono font-bold mb-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> SFXAC-CR sealed — closure complete
          </div>
          <p className="text-[11px] font-mono text-emerald-400/60 leading-relaxed">
            Response latency {ackMs}ms · within protocol bounds · action attested.
            Full chain: SFXPS-CR → SFXSM-CR → SFXRT-CR → SFXAC-CR all sealed.
          </p>
        </div>
      )}

      {state !== "idle" && (
        <button type="button" onClick={reset}
          className="text-xs font-mono text-white/30 hover:text-white/60 transition-colors underline">
          reset demo
        </button>
      )}
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────────
const TABS = [
  { id: "inventions" as const, label: "10 Inventions" },
  { id: "integration" as const, label: "Cross-Family Map" },
  { id: "fusion" as const, label: "Live Fusion Demo" },
  { id: "alert" as const, label: "Alert Chain Flow" },
];

export default function SfxChain() {
  const [tab, setTab] = useState<typeof TABS[number]["id"]>("inventions");

  return (
    <div className="min-h-screen" style={{ background: "#030d1c", color: "#fff" }}>
      {/* Header */}
      <div className="border-b border-white/8 px-6 py-5"
        style={{ background: "linear-gradient(135deg, rgba(249,115,22,0.07) 0%, transparent 60%)" }}>
        <div className="max-w-5xl mx-auto">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
              style={{ background: "rgba(249,115,22,0.12)", border: "1px solid rgba(249,115,22,0.3)" }}>
              <GitMerge className="w-6 h-6" style={{ color: ORA }} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center flex-wrap gap-3 mb-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-widest" style={{ color: ORA }}>
                  FAM-SFX · GP-#1328–#1337
                </span>
                <span className="text-[9px] font-mono border px-2 py-0.5 rounded uppercase"
                  style={{ color: ORA, borderColor: ORA + "40", background: ORA + "10" }}>
                  10 inventions filed
                </span>
                {["CIED","CGM","BCI","PSY"].map(f => (
                  <span key={f} className="text-[9px] font-mono border px-1.5 py-0.5 rounded"
                    style={{ color: FAMILY_COLOR[f], borderColor: FAMILY_COLOR[f] + "30", background: FAMILY_COLOR[f] + "08" }}>
                    FAM-{f}
                  </span>
                ))}
              </div>
              <h1 className="text-2xl font-serif font-medium text-white mb-1">
                Sensor Fusion &amp; Clinical Intelligence Chain
              </h1>
              <p className="text-sm text-white/50 leading-relaxed max-w-3xl">
                Sensor fusion, real-time cannulation guidance, and predictive stenosis
                all fail the same way — multi-modal clinical data is acted upon with no
                cryptographic binding between individual sensor receipts and the resulting
                decision. FAM-SFX closes that gap across all four GP medical families.
              </p>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
            {[
              { label: "Inventions",            value: "10",   color: ORA  },
              { label: "GP range",              value: "#1328–#1337", color: ORA },
              { label: "Medical families integrated", value: "4", color: CYA },
              { label: "Novel cross-family gates", value: "3",  color: ROS  },
            ].map(s => (
              <div key={s.label} className="rounded-xl border border-white/8 bg-white/3 px-4 py-3">
                <div className="text-lg font-mono font-bold" style={{ color: s.color }}>{s.value}</div>
                <div className="text-[10px] font-mono text-white/40 mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-white/8 px-6">
        <div className="max-w-5xl mx-auto flex overflow-x-auto">
          {TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`px-5 py-3 text-xs font-mono uppercase tracking-widest whitespace-nowrap transition-colors ${
                tab === t.id ? "border-b-2 font-bold" : "text-white/40 hover:text-white/70"
              }`}
              style={tab === t.id ? { borderColor: ORA, color: ORAL } : {}}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      <div className="px-6 py-8 max-w-5xl mx-auto">
        <AnimatePresence mode="wait">
          {tab === "inventions" && (
            <motion.div key="inv" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3">
              {INVENTIONS.map(inv => <InvCard key={inv.gp} inv={inv} />)}
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-5 py-4 mt-4">
                <div className="flex items-center gap-2 mb-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-[9.5px] font-mono uppercase tracking-widest text-amber-400 font-bold">Honest Scope</span>
                </div>
                <p className="text-xs text-amber-200/60 leading-relaxed">
                  FAM-SFX attests the fusion process and data provenance, not clinical accuracy.
                  SFXPS-CR proves a stenosis prediction was computed from attested sensor data —
                  it does not validate the prediction itself. SFXCG-CR proves cannulation was
                  performed under active ultrasound guidance — it does not substitute for clinical
                  skill. Every receipt carries an explicit clinical-review-required caveat.
                  Not a medical device. Not FDA-cleared. Not a substitute for clinical training,
                  institutional protocols, or physician judgment.
                </p>
              </div>
            </motion.div>
          )}

          {tab === "integration" && (
            <motion.div key="int" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <IntegrationMap />
            </motion.div>
          )}

          {tab === "fusion" && (
            <motion.div key="fus" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <FusionDemo />
            </motion.div>
          )}

          {tab === "alert" && (
            <motion.div key="alr" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <AlertChain />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
