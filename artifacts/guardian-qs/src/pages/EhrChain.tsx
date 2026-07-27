/**
 * FAM-EHR — Electronic Health Record Integrity Chain
 * Guardian Posse™ · GP-#1338–#1343
 *
 * EHR notes are the legal record of every clinical event — but they have
 * never been cryptographically bound to the sensor receipts that produced
 * the clinical findings they document.  FAM-EHR makes the EHR note itself
 * the attestation foundation, sitting above FAM-CIED / FAM-CGM / FAM-BCI /
 * FAM-PSY / FAM-SFX in the chain hierarchy.
 *
 * GP-#1338  EHRNC-CR  Note Creation Receipt
 * GP-#1339  EHRSC-CR  Structured Data Consistency Receipt
 * GP-#1340  EHRCO-CR  Co-Signature Attestation Receipt
 * GP-#1341  EHRAM-CR  Amendment Audit Receipt
 * GP-#1342  EHRTX-CR  Care Transition Receipt
 * GP-#1343  EHRSD-CR  EHR Integrity Sovereignty Declaration
 */
import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  FileText, ShieldCheck, AlertTriangle, CheckCircle2, Edit3,
  ChevronDown, ChevronUp, Users, Lock, Clock,
  GitMerge, ArrowRight, Hash, BookOpen, Send,
  UserCheck, RefreshCw, Package,
} from "lucide-react";

// ── Palette ────────────────────────────────────────────────────────────────────
const TEAL  = "#14b8a6";
const TEAL_L = "#5eead4";
const CYA   = "#06b6d4";
const VIO   = "#a78bfa";
const EME   = "#34d399";
const ROS   = "#fb7185";
const AMB   = "#f59e0b";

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
  upstream: string[];
}

const TAG_STYLE: Record<string, string> = {
  novel:      "text-teal-300 border-teal-500/40 bg-teal-500/10",
  safety:     "text-rose-300 border-rose-500/40 bg-rose-500/10",
  compliance: "text-amber-300 border-amber-500/40 bg-amber-500/10",
  core:       "text-cyan-300 border-cyan-500/40 bg-cyan-500/10",
};

const UPSTREAM_COLOR: Record<string, string> = {
  "CIED": ROS, "CGM": EME, "BCI": CYA, "PSY": VIO, "SFX": AMB,
};

const INVENTIONS: Inv[] = [
  {
    gp: "GP-#1338", code: "EHRNC-CR", title: "Note Creation Receipt",
    tag: "novel", upstream: ["CIED","CGM","BCI","PSY","SFX"],
    gap: "An EHR note is the primary legal record for every clinical event, yet the note body has never been cryptographically bound to the sensor receipts that produced the clinical findings it documents. A physician can dictate findings that contradict the attested sensor chain — for example, documenting 'blood glucose normal' when CGMCA-CR shows a hypo event 40 minutes prior — and no audit mechanism detects the discrepancy. The note body can also be altered by an EHR vendor or system administrator after the fact with no audit trail whatsoever. HIPAA's audit controls require logging access, not content integrity. HL7 FHIR R4 carries note text as plain-text Narrative or structured ClinicalImpression resources — neither is signed by default. AHIMA and AMA documentation guidelines require legibility and completeness, not cryptographic integrity. There is no standard that binds (1) the note author, (2) the authoring instant, (3) the note body, and (4) the upstream sensor receipts into a single verifiable record.",
    chain: "EHRNC-CR is the foundational receipt that seals every clinical note at the moment of signing. Fields: (note_id, author_npi_hash, authoring_timestamp_ns, note_body_hash, ehr_system_id, encounter_id, upstream_receipt_refs[]:{ receipt_id, receipt_code, chain_head_hash }[], sensor_coverage_score, prevEhrncTag). The sensor_coverage_score is a [0.0–1.0] measure of how much of the clinical note content is traceable to attested sensor receipts — a note describing cardiac findings without any CIED receipt reference yields coverage_score 0.0, which surfaces as a COVERAGE-GAP-CR warning. Upstream receipt refs are optional but scored: a note with full SFXSD-CR composite coverage scores 1.0. The prevEhrncTag chains all notes in the patient encounter into an append-only sequence. Any post-hoc alteration of the note body produces a hash mismatch against the sealed EHRNC-CR and is immediately detectable.",
    std: "HL7 FHIR R4 DocumentReference (note body as Binary attachment) · FHIR ClinicalImpression resource · HIPAA §164.312(b) (audit controls) · AHIMA HIM Practice Brief: Integrity of the Health Record · AMA CPT E&M documentation guidelines · ONC USCDI v4 (clinical notes data class) · 21st Century Cures Act § information blocking provisions · Joint Commission RC.01.02.01 (medical record content integrity) · NIST SP 800-150 (cyber threat intelligence sharing, note: hash binding pattern)",
    icon: <FileText className="w-4 h-4" />,
  },
  {
    gp: "GP-#1339", code: "EHRSC-CR", title: "Structured Data Consistency Receipt",
    tag: "novel", upstream: ["CGM","CIED","PSY","SFX"],
    gap: "EHR structured data fields — problem list diagnoses, medication orders, vital sign flowsheets — are maintained independently from clinical note text. A physician note may state 'A1C improved to 6.2%' while the CGMCA-CR glucose trend shows sustained hyperglycemia. An ICD-10 diagnosis code added to the problem list may contradict the PSYDIA-CR DSM-5 binding. No standard requires structured EHR data fields to be reconciled against the attested sensor chain sources at the time of entry. Post-hoc audits for billing compliance, clinical quality measurement (CMS eCQM), and malpractice review are routinely hampered by structured-field/note-text inconsistency — but this inconsistency is never flagged as a data integrity problem because no integrity binding was ever established. Structured-field tampering (changing a diagnosis code retroactively to support billing) is especially invisible: the note may remain unaltered while the coding data that drives reimbursement is changed freely.",
    chain: "EHRSC-CR seals the structured data layer at each encounter close. Fields: (encounter_id, diagnosis_codes[]:{icd10_code, attested_source_receipt_id, confidence_score}, medications[]:{rxnorm_code, ordered_by_npi_hash, sensor_trigger_receipt_id}, vitals_composite_hash, lab_result_refs[], sfxmf_composite_ref, psydia_ref, cgmca_ref, ciedtb_ref, consistency_score, inconsistency_flags[]:{field, claimed_value, attested_value, receipt_ref}, prevEhrscTag). The consistency_score is computed at seal time by comparing each structured field against the referenced attested source. An ICD-10 diabetes code with no CGMCA-CR reference yields an inconsistency_flag. A blood pressure value that exceeds 2σ from the sealed CIEDTB-CR pressure trend yields an inconsistency_flag. These flags are sealed into the receipt and cannot be retroactively removed — they are evidence of discrepancy, not mutable warnings.",
    std: "HL7 FHIR R4 Condition, MedicationRequest, Observation resources · ICD-10-CM Official Guidelines · RxNorm drug code system (NLM) · CMS eCQM (electronic Clinical Quality Measures) technical specifications · ONC 2015 Edition CEHRT certification criteria (structured data) · HIPAA §164.501 (designated record set integrity) · CMS Medicare Conditions of Participation §482.24 (medical records) · HL7 C-CDA Release 2.1 (Continuity of Care Document) · NCQA HEDIS technical specifications",
    icon: <GitMerge className="w-4 h-4" />,
  },
  {
    gp: "GP-#1340", code: "EHRCO-CR", title: "Co-Signature Attestation Receipt",
    tag: "compliance", upstream: ["CIED","CGM","BCI","PSY","SFX"],
    gap: "Medical note co-signature requirements — attending signing resident work, supervising physician countersigning mid-level provider notes, second-opinion signing for high-risk procedures — are enforced by EHR workflow rules, but the co-signature event is never cryptographically bound to the underlying note or to the sensor receipt chain. A co-signature block in an EHR proves only that a user account clicked 'co-sign' at a recorded time; it does not prove (1) the co-signing clinician read the note content at that specific hash state, (2) the sensor evidence available at co-signing time, or (3) that the note was not modified between initial signing and co-signing. CMS supervision requirements for teaching hospitals and CMS billing rules for incident-to services require attending co-signature, but no standard proves what the attending attested to beyond their presence in the workflow.",
    chain: "EHRCO-CR seals each co-signature event against the note hash at co-sign time. Fields: (ehrnc_ref, co_signer_npi_hash, co_signer_role:attending|supervising|second_opinion|locum_tenens, co_sign_timestamp_ns, note_hash_at_cosign_time, note_hash_matches_original, sensor_receipt_refs_visible_at_cosign[], attestation_scope:full|limited_to_billing|addendum_only, prevEhrcoTag). The note_hash_matches_original field proves whether the note was modified between initial sign and co-sign — this is the audit evidence for retroactive note alteration under a co-signing workflow. If the note was modified, the co-signer's attestation is limited to the addendum, not the original content, and EHRCO-CR's attestation_scope is set to addendum_only automatically. CMS incident-to billing audits and malpractice defense can use EHRCO-CR to prove exactly what each clinician attested to and at what hash state.",
    std: "CMS Supervision Requirements 42 CFR §410.26 (incident-to billing) · CMS Medicare CoP §482.12(c) (medical staff supervision) · ACGME Supervision Policy Framework · Joint Commission MS.06.01.03 (medical staff supervision, co-signature) · HL7 FHIR R4 Provenance resource (who attested what) · HIPAA §164.312(d) (person or entity authentication) · AMA Code of Medical Ethics Opinion 1.1.4 (delegation and supervision) · CMS Teaching Physician Guidelines (attending co-signature)",
    icon: <UserCheck className="w-4 h-4" />,
  },
  {
    gp: "GP-#1341", code: "EHRAM-CR", title: "Amendment Audit Receipt",
    tag: "safety", upstream: ["CIED","CGM","BCI","PSY","SFX"],
    gap: "Clinical note amendments — corrections, addenda, late entries — are required by HIPAA and CMS to be documented with the original note preserved, but the amendment mechanism is implemented entirely within the EHR vendor's proprietary system with no external verifiability. A healthcare organization facing malpractice litigation can claim a note amendment was a legitimate correction made on day 3 post-discharge when in fact it was made on day 47 post-incident when litigation was anticipated. EHR audit logs are maintained by the same vendor who stands to benefit from the amendment, creating an insurmountable conflict of interest. The original note hash sealed in EHRNC-CR provides the anchor, but no standard extends this to require an externally verifiable amendment chain. Post-discharge amendment of discharge summaries to omit complications, retroactive diagnostic recoding, and late addenda that recharacterize clinical events are systematic problems that EHRNO documentation alone cannot solve.",
    chain: "EHRAM-CR seals every amendment to a note as a chain receipt. Fields: (original_ehrnc_ref, previous_ehram_ref, amending_clinician_npi_hash, amending_clinician_role, amendment_timestamp_ns, amendment_type:correction|addendum|late_entry|cosign_addendum, original_note_hash_preserved, amended_note_hash, amendment_content_hash, amendment_reason_code, litigation_hold_active, prevEhramTag). Every amendment chains back to the original EHRNC-CR and to all prior amendments — the full amendment history is a verifiable chain, not a vendor-managed log. The litigation_hold_active field is set by a separate process and, once set to true, locks the amendment chain — new amendments require a court-authorized override receipt with judge NPI equivalent. The original note hash is preserved in every amendment receipt: it is cryptographically provable that the original note existed at amendment_timestamp_ns and that the amendment changed specific content.",
    std: "HIPAA §164.526 (amendment of PHI) · 45 CFR §164.526 (amendment documentation requirements) · CMS CoP §482.24(b)(1) (medical record correction) · AMA CPT documentation guidelines for amended notes · AHIMA Practice Brief: Amending, Correcting and Deleting Health Record Documentation · HL7 FHIR R4 DocumentReference.relatesTo (replaces, appends) · Joint Commission RC.01.02.01 (entries in health record) · NIST SP 800-101 Rev.1 (forensic evidence integrity) · FRE Rule 803(6) (business records authentication)",
    icon: <Edit3 className="w-4 h-4" />,
  },
  {
    gp: "GP-#1342", code: "EHRTX-CR", title: "Care Transition Receipt",
    tag: "novel", upstream: ["CIED","CGM","BCI","PSY","SFX"],
    gap: "Care transitions — hospital discharge, transfer to SNF or rehab, outpatient follow-up handoff — require a transition-of-care document that summarizes the patient's clinical status. These documents (C-CDA Transition of Care, FHIR Care Plan, discharge summary) carry structured data but are completely detached from the underlying sensor receipt chains that produced the clinical evidence being summarized. A discharge summary stating 'patient tolerating oral medications, glucose stable' carries no attestation that this claim is consistent with the CGMCA-CR glucose trend at discharge. The receiving provider cannot verify whether the transitioning team's summary was based on attested data or dictated from memory. FHIR US Core mandates Transition of Care support but does not require the transition document to reference any source receipt chain. The 21st Century Cures Rule's information blocking provisions guarantee access to the transition document but not to the evidence chain behind it.",
    chain: "EHRTX-CR is the episode-closure receipt that seals the discharge summary against the full episode chain. Fields: (encounter_id, discharge_timestamp_ns, discharge_summary_hash, receiving_provider_npi_hash, transition_type:discharge|transfer|outpatient_followup|hospice_transition, episode_merkle_root, episode_receipt_refs[]:{receipt_id, receipt_code, chain_head_hash, relevance_score}, active_diagnoses_at_discharge[], active_medications_at_discharge[], last_sfxsd_ref, last_cgmca_trend_hash, last_ciedtb_rhythm_hash, active_bci_config_hash, prevEhrtxTag). The episode_merkle_root is computed over all EHRNC-CR, EHRSC-CR, EHRCO-CR, EHRAM-CR, SFXSD-CR, CGMCA-CR, CIEDTB-CR, BCIST-CR, and PSYREV-CR chain heads active during the encounter. The receiving provider receives the EHRTX-CR Merkle root and can independently verify that the discharge summary is consistent with the episode's attested sensor chain. HL7 FHIR R4 Bundle (type:document) carries the EHRTX-CR root as a DocumentReference.",
    std: "HL7 FHIR R4 Bundle (transition of care document) · C-CDA R2.1 Transition of Care (ToC) document template · ONC 21st Century Cures Final Rule (information blocking) · CMS Interoperability and Patient Access Final Rule (2020) · Joint Commission NPSG.02.02.01 (hand-off communication) · CMS CoP §482.43 (discharge planning) · NCQA Transitions of Care HEDIS measures · HL7 Da Vinci PCDE (Payer Coverage Decision Exchange) · AHIMA ToC documentation standards",
    icon: <Send className="w-4 h-4" />,
  },
  {
    gp: "GP-#1343", code: "EHRSD-CR", title: "EHR Integrity Sovereignty Declaration",
    tag: "core", upstream: ["CIED","CGM","BCI","PSY","SFX"],
    gap: "A patient hospitalized with a pacemaker, CGM, BCI, and psychological monitoring generates a complete multi-sensor clinical record — but the patient's right to a verifiable copy of that record, guaranteed by HIPAA Right of Access and the 21st Century Cures Act, produces only EHR-vendor-formatted data with no cryptographic integrity anchor. The patient (or their legal representative) cannot independently verify that the medical record they received is complete, unaltered, and consistent with the sensor data that was actually collected. In medical malpractice, the 'battle of the records' — each side presenting different versions of the same EHR — is possible precisely because no verifiable integrity anchor exists. A patient sovereign document root would end this battle: either the record matches the chain anchor or it does not.",
    chain: "EHRSD-CR is the patient-portable sovereignty declaration that anchors the complete clinical episode. Seals a Merkle root over (EHRNC-CR.chainHead[], EHRSC-CR.chainHead, EHRCO-CR.chainHead[], EHRAM-CR.chainHead[], EHRTX-CR.chainHead, SFXSD-CR.chainHead, CIEDTB-CR.chainHead, CGMCA-CR.chainHead, BCIST-CR.chainHead, PSYREV-CR.chainHead) with tri-signature: (1) treating institution NPI hash, (2) patient identity hash (HIPAA-safe identifier), (3) Guardian Posse chain authority. Patient-portable: the EHRSD-CR root is the patient's own complete clinical episode audit anchor. Any party — insurer, malpractice attorney, regulatory body, second-opinion physician — who holds the EHRSD-CR root can independently verify whether any EHR document presented to them is consistent with the chain. HL7 FHIR R4 DocumentReference carries the EHRSD-CR root for Blue Button 2.0 / patient-facing API export.",
    std: "HIPAA Right of Access 45 CFR §164.524 · 21st Century Cures Act § information blocking · ONC USCDI v4 (patient data portability) · HL7 FHIR R4 DocumentReference · CMS Blue Button 2.0 API · HL7 SMART on FHIR (patient-facing app authorization) · EU MDR Article 14 (device traceability + patient records) · FRE Rule 901(b)(9) (process or system authentication) · IEEE P2933 (clinical IoT data and traceability framework)",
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
          style={{ background: "rgba(20,184,166,0.12)", border: "1px solid rgba(20,184,166,0.28)", color: TEAL }}>
          {inv.icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center flex-wrap gap-2 mb-1">
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest" style={{ color: TEAL }}>
              {inv.gp}
            </span>
            <span className="text-[9px] font-mono border px-1.5 py-0.5 rounded uppercase tracking-widest text-white/50 border-white/10">
              {inv.code}
            </span>
            <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded uppercase tracking-widest ${TAG_STYLE[inv.tag]}`}>
              {inv.tag}
            </span>
            <div className="flex gap-1 ml-1">
              {inv.upstream.map(f => (
                <span key={f} className="text-[8px] font-mono px-1.5 py-0.5 rounded-sm border border-white/10"
                  style={{ color: UPSTREAM_COLOR[f], borderColor: UPSTREAM_COLOR[f] + "30", background: UPSTREAM_COLOR[f] + "10" }}>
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
                <div className="flex items-center gap-1.5 text-[9.5px] font-mono uppercase tracking-widest" style={{ color: TEAL }}>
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

// ── Chain hierarchy diagram ────────────────────────────────────────────────────
const UPSTREAM_FAMILIES = [
  { label: "FAM-CIED", code: "CIEDTB-CR",  desc: "Cardiac waveforms · telemetry",       color: ROS },
  { label: "FAM-CGM",  code: "CGMCA-CR",   desc: "Glucose trend · closed-loop commands", color: EME },
  { label: "FAM-BCI",  code: "BCIST-CR",   desc: "Neural streams · stimulation state",   color: CYA },
  { label: "FAM-PSY",  code: "PSYDIA-CR",  desc: "DSM-5 → ICD-10 binding",              color: VIO },
  { label: "FAM-SFX",  code: "SFXSD-CR",   desc: "Multi-sensor fusion composite",        color: AMB },
];

const EHR_RECEIPTS = [
  { code: "EHRNC-CR", label: "Note Creation" },
  { code: "EHRSC-CR", label: "Structured Data Consistency" },
  { code: "EHRCO-CR", label: "Co-Signature Attestation" },
  { code: "EHRAM-CR", label: "Amendment Audit" },
  { code: "EHRTX-CR", label: "Care Transition" },
];

function ChainHierarchy() {
  return (
    <div className="space-y-6">
      <p className="text-sm text-white/50 leading-relaxed">
        FAM-EHR sits above all five medical device families and makes the EHR
        note the legal attestation foundation. Every clinical note is bound to
        the sensor receipts that produced its findings.
      </p>

      <div className="grid gap-6 lg:grid-cols-[1fr_auto_1fr]">
        {/* Upstream */}
        <div className="space-y-2">
          <div className="text-[9.5px] font-mono uppercase tracking-widest text-white/30 mb-3">Upstream chain families (inputs)</div>
          {UPSTREAM_FAMILIES.map(u => (
            <div key={u.label} className="rounded-xl border px-4 py-3 flex items-start gap-3"
              style={{ borderColor: u.color + "30", background: u.color + "08" }}>
              <div className="w-2 h-2 rounded-full mt-1.5 shrink-0" style={{ background: u.color }} />
              <div>
                <div className="text-xs font-mono font-bold" style={{ color: u.color }}>{u.label} · {u.code}</div>
                <div className="text-[10px] text-white/40 mt-0.5">{u.desc}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Center: EHR node */}
        <div className="flex flex-col items-center justify-center gap-3 py-6 lg:py-0">
          <div className="hidden lg:flex flex-col items-center gap-1">
            {[0,1,2].map(i => (
              <motion.div key={i} className="w-px h-5 rounded"
                style={{ background: TEAL + "40" }}
                animate={{ opacity: [0.3, 1, 0.3] }}
                transition={{ duration: 1.4, repeat: Infinity, delay: i * 0.2 }} />
            ))}
          </div>
          <div className="rounded-2xl border px-5 py-4 text-center"
            style={{ borderColor: TEAL + "50", background: TEAL + "0f" }}>
            <div className="text-[9.5px] font-mono uppercase tracking-widest mb-2" style={{ color: TEAL }}>FAM-EHR</div>
            <div className="text-sm font-mono font-bold text-white">EHR Integrity</div>
            <div className="text-[10px] text-white/40 mt-1">Chain Layer</div>
            <div className="text-[9px] font-mono mt-2" style={{ color: TEAL }}>note_body_hash</div>
          </div>
          <div className="hidden lg:flex flex-col items-center gap-1">
            {[0,1,2].map(i => (
              <motion.div key={i} className="w-px h-5 rounded"
                style={{ background: TEAL + "40" }}
                animate={{ opacity: [0.3, 1, 0.3] }}
                transition={{ duration: 1.4, repeat: Infinity, delay: i * 0.2 + 0.7 }} />
            ))}
          </div>
        </div>

        {/* EHR receipts */}
        <div className="space-y-2">
          <div className="text-[9.5px] font-mono uppercase tracking-widest text-white/30 mb-3">EHR integrity receipts</div>
          {EHR_RECEIPTS.map(r => (
            <div key={r.code} className="rounded-xl border px-4 py-2.5 flex items-center gap-3"
              style={{ borderColor: TEAL + "30", background: TEAL + "08" }}>
              <FileText className="w-3 h-3 shrink-0" style={{ color: TEAL }} />
              <div>
                <div className="text-xs font-mono font-bold" style={{ color: TEAL_L }}>{r.code}</div>
                <div className="text-[10px] text-white/40">{r.label}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Sovereignty declaration */}
      <div className="rounded-xl border border-white/10 bg-white/3 px-4 py-3 flex items-center gap-3">
        <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: TEAL }} />
        <div>
          <span className="text-xs font-mono font-bold" style={{ color: TEAL_L }}>EHRSD-CR</span>
          <span className="text-xs text-white/40 ml-2">
            Sovereignty Declaration — Merkle root over all episode receipt chain heads · patient-portable
          </span>
        </div>
      </div>
    </div>
  );
}

// ── Note Integrity Demo ────────────────────────────────────────────────────────
const DEMO_SENSORS = [
  { id: "cied", label: "CIED · Cardiac Rhythm", color: ROS,
    value: () => `RR=${(60 + Math.round(Math.random()*20)).toString()}bpm sinus rhythm LBBB(-) PR=${(160+Math.round(Math.random()*20)).toString()}ms` },
  { id: "cgm",  label: "CGM · Glucose", color: EME,
    value: () => `${(90 + Math.round(Math.random()*60)).toString()} mg/dL trending ${Math.random()>0.5?"up ↑":"stable →"}` },
  { id: "bci",  label: "BCI · Neural Stim", color: CYA,
    value: () => `stimState=${Math.random()>0.8?"ACTIVE":"INHIBIT"} impedance=${(800+Math.round(Math.random()*400)).toString()}Ω` },
  { id: "psy",  label: "PSY · Biometric", color: VIO,
    value: () => `HRV=${(28+Math.round(Math.random()*20)).toString()}ms EDA=${(2.1+Math.random()*1.5).toFixed(2)}µS PHQ-9=${Math.round(Math.random()*10)}` },
];

const SAMPLE_NOTE =
  "Patient is a 67-year-old male with implanted pacemaker (Medtronic Micra AV), " +
  "continuous glucose monitor (Dexcom G7), and DBS device (Medtronic Activa). " +
  "Admitted for elective DBS parameter adjustment. Blood glucose stable on current insulin protocol. " +
  "Cardiac rhythm sinus with appropriate pacing. No complications. " +
  "Patient tolerating procedure well. Plan: discharge tomorrow with 2-week follow-up.";

interface SealedNote {
  noteHash: string;
  authorNpi: string;
  timestamp: string;
  coverageScore: string;
  sensorRefs: { code: string; headHash: string; value: string }[];
  prevTag: string;
  receiptId: string;
}

function NoteIntegrityDemo() {
  const [noteText, setNoteText] = useState(SAMPLE_NOTE);
  const [authorNpi, setAuthorNpi] = useState("NPI-" + makeHash("Dr. Sarah Chen MD").slice(0,8).toUpperCase());
  const [sensorReadings, setSensorReadings] = useState<Record<string,string>>({});
  const [sealed, setSealed] = useState<SealedNote | null>(null);
  const [sealing, setSealing] = useState(false);
  const [amended, setAmended] = useState(false);
  const prevTagRef = useRef("0000000000000000");

  useEffect(() => {
    const readings: Record<string,string> = {};
    DEMO_SENSORS.forEach(s => { readings[s.id] = s.value(); });
    setSensorReadings(readings);
    const interval = setInterval(() => {
      setSensorReadings(prev => {
        const next = { ...prev };
        DEMO_SENSORS.forEach(s => { next[s.id] = s.value(); });
        return next;
      });
    }, 4000);
    return () => clearInterval(interval);
  }, []);

  function handleSeal() {
    setSealing(true);
    setTimeout(() => {
      const noteHash = makeHash(noteText + authorNpi + Date.now());
      const sensorRefs = DEMO_SENSORS.map(s => ({
        code: s.id === "cied" ? "CIEDTB-CR" : s.id === "cgm" ? "CGMCA-CR" : s.id === "bci" ? "BCIST-CR" : "PSYASS-CR",
        headHash: makeHash(sensorReadings[s.id] || s.id),
        value: sensorReadings[s.id] || "",
      }));
      const coverageWords = ["cardiac rhythm","blood glucose","DBS","pacing","glucose","insulin","parameter"];
      const covered = coverageWords.filter(w => noteText.toLowerCase().includes(w)).length;
      const coverageScore = (covered / coverageWords.length).toFixed(2);
      const prevTag = prevTagRef.current;
      const receiptId = "EHRNC-" + makeHash(noteHash + prevTag).slice(0,12).toUpperCase();
      prevTagRef.current = makeHash(receiptId + noteHash);
      setSealed({ noteHash, authorNpi, timestamp: new Date().toISOString(), coverageScore, sensorRefs, prevTag, receiptId });
      setSealing(false);
      setAmended(false);
    }, 900);
  }

  function handleAmend() {
    setNoteText(prev => prev + " [ADDENDUM: Post-procedure glucose check 94 mg/dL — within target range. Patient stable for discharge.]");
    setSealed(null);
    setAmended(true);
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-white/50 leading-relaxed">
        Compose a clinical note, link it to live sensor attestations, and seal an EHRNC-CR receipt.
        The coverage score reflects how many clinical claims in the note are traceable to attested sensors.
      </p>

      {/* Live sensor readings */}
      <div className="grid sm:grid-cols-2 gap-3">
        {DEMO_SENSORS.map(s => (
          <div key={s.id} className="rounded-xl border px-4 py-3"
            style={{ borderColor: s.color + "30", background: s.color + "08" }}>
            <div className="text-[9.5px] font-mono uppercase tracking-widest mb-1.5" style={{ color: s.color }}>
              {s.label}
            </div>
            <div className="text-xs font-mono text-white/70">
              {sensorReadings[s.id] || "—"}
            </div>
          </div>
        ))}
      </div>

      {/* Note editor */}
      <div className="space-y-2">
        <label className="text-[9.5px] font-mono uppercase tracking-widest text-white/30">
          Clinical Note Body
        </label>
        <textarea
          value={noteText}
          onChange={e => { setNoteText(e.target.value); setSealed(null); }}
          rows={5}
          className="w-full rounded-xl border border-white/10 bg-white/3 px-4 py-3 text-sm text-white/80 font-mono resize-none focus:outline-none focus:border-teal-500/50 transition-colors"
          placeholder="Enter clinical note…"
        />
      </div>

      {/* Author NPI */}
      <div className="space-y-2">
        <label className="text-[9.5px] font-mono uppercase tracking-widest text-white/30">
          Author NPI Hash
        </label>
        <input
          value={authorNpi}
          onChange={e => { setAuthorNpi(e.target.value); setSealed(null); }}
          className="w-full rounded-xl border border-white/10 bg-white/3 px-4 py-3 text-sm text-white/80 font-mono focus:outline-none focus:border-teal-500/50 transition-colors"
        />
      </div>

      <div className="flex gap-3 flex-wrap">
        <button type="button" onClick={handleSeal} disabled={sealing || !noteText.trim()}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-mono text-sm font-bold transition-all disabled:opacity-40"
          style={{ background: TEAL + "20", border: `1px solid ${TEAL}50`, color: TEAL_L }}>
          {sealing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
          {sealing ? "Sealing…" : "Seal EHRNC-CR"}
        </button>
        {sealed && (
          <button type="button" onClick={handleAmend}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-mono text-sm font-bold transition-all"
            style={{ background: AMB + "20", border: `1px solid ${AMB}50`, color: AMB }}>
            <Edit3 className="w-4 h-4" />
            Add Amendment
          </button>
        )}
      </div>

      {amended && !sealed && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 px-4 py-3 flex items-center gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <p className="text-sm text-amber-300">
            Note amended — original EHRNC-CR hash no longer matches. Seal a new EHRAM-CR receipt to record this amendment in the audit chain.
          </p>
        </div>
      )}

      <AnimatePresence>
        {sealed && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="rounded-2xl border overflow-hidden" style={{ borderColor: TEAL + "40", background: TEAL + "08" }}>
            <div className="px-5 py-3 border-b border-white/8 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" style={{ color: EME }} />
              <span className="text-sm font-mono font-bold" style={{ color: TEAL_L }}>EHRNC-CR Sealed</span>
              <span className="text-[9.5px] font-mono text-white/40 ml-auto">{sealed.receiptId}</span>
            </div>
            <div className="px-5 py-4 space-y-3">
              <div className="grid sm:grid-cols-2 gap-3 text-[11px] font-mono">
                <div>
                  <div className="text-white/30 uppercase tracking-widest text-[9px] mb-0.5">note_body_hash</div>
                  <div className="text-white/70">{sealed.noteHash}</div>
                </div>
                <div>
                  <div className="text-white/30 uppercase tracking-widest text-[9px] mb-0.5">authoring_timestamp_ns</div>
                  <div className="text-white/70">{sealed.timestamp}</div>
                </div>
                <div>
                  <div className="text-white/30 uppercase tracking-widest text-[9px] mb-0.5">author_npi_hash</div>
                  <div className="text-white/70">{sealed.authorNpi}</div>
                </div>
                <div>
                  <div className="text-white/30 uppercase tracking-widest text-[9px] mb-0.5">sensor_coverage_score</div>
                  <div className="font-bold" style={{ color: parseFloat(sealed.coverageScore) >= 0.7 ? EME : parseFloat(sealed.coverageScore) >= 0.4 ? AMB : ROS }}>
                    {sealed.coverageScore}
                    {parseFloat(sealed.coverageScore) < 0.4 && " — COVERAGE-GAP-CR issued"}
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <div className="text-white/30 uppercase tracking-widest text-[9px] mb-0.5">prevEhrncTag</div>
                  <div className="text-white/70">{sealed.prevTag}</div>
                </div>
              </div>

              <div>
                <div className="text-[9px] font-mono uppercase tracking-widest text-white/30 mb-2">upstream_receipt_refs</div>
                <div className="space-y-1.5">
                  {sealed.sensorRefs.map((r, i) => (
                    <div key={i} className="rounded-lg border border-white/8 bg-white/3 px-3 py-2 flex items-center gap-3 text-[10.5px] font-mono">
                      <span style={{ color: Object.values(UPSTREAM_COLOR)[i] }}>{r.code}</span>
                      <span className="text-white/30 font-normal truncate flex-1">{r.headHash}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Care Transition Flow ───────────────────────────────────────────────────────
const TRANSITION_STEPS = [
  { id: 1, code: "EHRNC-CR", label: "Note Created & Sealed",
    desc: "Attending dictates discharge summary. note_body_hash sealed against SFXSD-CR composite.", color: TEAL },
  { id: 2, code: "EHRSC-CR", label: "Structured Data Verified",
    desc: "ICD-10 codes, medications, and vitals reconciled against attested sensor sources.", color: CYA },
  { id: 3, code: "EHRCO-CR", label: "Attending Co-Signature",
    desc: "Attending NPI hash sealed against note hash at co-sign time. Attestation scope: full.", color: EME },
  { id: 4, code: "EHRCO-CR", label: "Resident Co-Signature",
    desc: "Resident NPI hash. note_hash_matches_original confirmed — no post-sign amendments.", color: EME },
  { id: 5, code: "EHRTX-CR", label: "Care Transition Sealed",
    desc: "Episode Merkle root computed. Discharge summary hash bound to all sensor chain heads.", color: AMB },
  { id: 6, code: "EHRSD-CR", label: "Sovereignty Declaration Issued",
    desc: "Patient-portable root. Tri-signature: institution + patient identity + GP chain authority.", color: VIO },
];

function CareTransitionFlow() {
  const [activeStep, setActiveStep] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const [completed, setCompleted] = useState<number[]>([]);

  function runFlow() {
    setRunning(true);
    setCompleted([]);
    setActiveStep(null);
    let i = 0;
    const next = () => {
      if (i >= TRANSITION_STEPS.length) {
        setActiveStep(null);
        setRunning(false);
        return;
      }
      setActiveStep(TRANSITION_STEPS[i].id);
      setTimeout(() => {
        setCompleted(prev => [...prev, TRANSITION_STEPS[i].id]);
        i++;
        setTimeout(next, 300);
      }, 900);
    };
    setTimeout(next, 200);
  }

  const merkleRoot = makeHash(TRANSITION_STEPS.map(s => s.code).join(""));
  const episodeHash = makeHash(merkleRoot + "patient-portable-root");

  return (
    <div className="space-y-6">
      <p className="text-sm text-white/50 leading-relaxed">
        Walk through a complete hospital discharge — every note, co-signature,
        and data consistency check sealed into a patient-portable Merkle root.
      </p>

      <button type="button" onClick={runFlow} disabled={running}
        className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-mono text-sm font-bold transition-all disabled:opacity-40"
        style={{ background: TEAL + "20", border: `1px solid ${TEAL}50`, color: TEAL_L }}>
        {running ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
        {running ? "Running transition…" : "Run Care Transition Demo"}
      </button>

      <div className="space-y-3">
        {TRANSITION_STEPS.map(step => {
          const done = completed.includes(step.id);
          const active = activeStep === step.id;
          return (
            <motion.div key={step.id}
              animate={{ opacity: done || active ? 1 : 0.4 }}
              className="rounded-xl border px-4 py-3 flex items-start gap-3 transition-colors"
              style={{
                borderColor: done ? step.color + "50" : active ? step.color + "40" : "rgba(255,255,255,0.06)",
                background: done ? step.color + "0c" : active ? step.color + "08" : "transparent",
              }}>
              <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                style={{ background: done ? step.color + "25" : "rgba(255,255,255,0.05)", border: `1px solid ${step.color}40` }}>
                {done
                  ? <CheckCircle2 className="w-4 h-4" style={{ color: step.color }} />
                  : active
                  ? <motion.div className="w-3 h-3 rounded-full"
                      style={{ background: step.color }}
                      animate={{ scale: [1, 1.3, 1] }}
                      transition={{ duration: 0.6, repeat: Infinity }} />
                  : <span className="text-[10px] font-mono text-white/30">{step.id}</span>
                }
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-[9.5px] font-mono uppercase tracking-widest" style={{ color: step.color }}>
                    {step.code}
                  </span>
                  <span className="text-xs font-medium text-white/80">{step.label}</span>
                </div>
                <p className="text-[11px] text-white/40">{step.desc}</p>
              </div>
            </motion.div>
          );
        })}
      </div>

      {completed.length === TRANSITION_STEPS.length && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border overflow-hidden"
          style={{ borderColor: VIO + "50", background: VIO + "0a" }}>
          <div className="px-5 py-3 border-b border-white/8 flex items-center gap-2">
            <Package className="w-4 h-4" style={{ color: VIO }} />
            <span className="text-sm font-mono font-bold" style={{ color: VIO }}>Patient-Portable EHRSD-CR Root</span>
          </div>
          <div className="px-5 py-4 space-y-3">
            <div className="grid sm:grid-cols-2 gap-3 text-[11px] font-mono">
              <div>
                <div className="text-white/30 uppercase tracking-widest text-[9px] mb-0.5">episode_merkle_root</div>
                <div className="text-white/70 break-all">{merkleRoot}</div>
              </div>
              <div>
                <div className="text-white/30 uppercase tracking-widest text-[9px] mb-0.5">ehrsd_root</div>
                <div className="text-white/70 break-all">{episodeHash}</div>
              </div>
            </div>
            <div className="rounded-lg border border-white/8 bg-white/3 px-4 py-3 text-[11px] text-white/50 font-mono">
              Tri-signed: treating_institution ✓ · patient_identity_hash ✓ · GP_chain_authority ✓
              <br />
              HL7 FHIR R4 DocumentReference exported · Blue Button 2.0 compatible
            </div>
            <div className="flex items-center gap-2 text-xs" style={{ color: EME }}>
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              Any party holding this root can independently verify any EHR document against the episode chain.
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
type Tab = "inventions" | "demo" | "transition";

export default function EhrChain() {
  const [tab, setTab] = useState<Tab>("inventions");

  return (
    <div className="min-h-screen" style={{ background: "#06192D" }}>
      {/* Header */}
      <div className="border-b border-white/8" style={{ background: "rgba(20,184,166,0.04)" }}>
        <div className="max-w-5xl mx-auto px-6 py-8 space-y-3">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest px-2.5 py-1 rounded border"
              style={{ color: TEAL, borderColor: TEAL + "40", background: TEAL + "0f" }}>
              FAM-EHR
            </span>
            <span className="text-[10px] font-mono text-white/30 uppercase tracking-widest">
              GP-#1338 – GP-#1343 · 6 inventions
            </span>
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-white leading-snug">
            Electronic Health Record Integrity Chain
          </h1>
          <p className="text-sm text-white/50 max-w-2xl leading-relaxed">
            The EHR note is the legal record of every clinical event — yet it has never been
            cryptographically bound to the sensor receipts that produced its findings. FAM-EHR
            makes the note itself the attestation foundation: note creation, structured data
            consistency, co-signatures, amendments, and care transitions all produce verifiable
            chain receipts anchored to CIED / CGM / BCI / PSY / SFX upstream.
          </p>

          {/* Stats */}
          <div className="flex gap-6 pt-1 flex-wrap">
            {[
              { label: "Inventions", value: "6" },
              { label: "GP Numbers", value: "#1338–#1343" },
              { label: "Upstream Families", value: "5" },
              { label: "Receipt Types", value: "5 + SD" },
            ].map(s => (
              <div key={s.label} className="text-center">
                <div className="text-lg font-mono font-bold" style={{ color: TEAL }}>{s.value}</div>
                <div className="text-[9px] font-mono uppercase tracking-widest text-white/30">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tab bar */}
      <div className="border-b border-white/8">
        <div className="max-w-5xl mx-auto px-6">
          <div className="flex gap-1 py-2">
            {([
              { key: "inventions", label: "Inventions", icon: <BookOpen className="w-3.5 h-3.5" /> },
              { key: "demo",       label: "Note Integrity Demo", icon: <Hash className="w-3.5 h-3.5" /> },
              { key: "transition", label: "Care Transition Flow", icon: <Send className="w-3.5 h-3.5" /> },
            ] as { key: Tab; label: string; icon: React.ReactNode }[]).map(t => (
              <button key={t.key} type="button" onClick={() => setTab(t.key)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg font-mono text-xs transition-all"
                style={tab === t.key
                  ? { background: TEAL + "18", color: TEAL_L, border: `1px solid ${TEAL}40` }
                  : { color: "rgba(255,255,255,0.4)", border: "1px solid transparent" }}>
                {t.icon}{t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-5xl mx-auto px-6 py-8">
        <AnimatePresence mode="wait">
          {tab === "inventions" && (
            <motion.div key="inv" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className="space-y-6">
                <div className="space-y-3">
                  {INVENTIONS.map(inv => <InvCard key={inv.gp} inv={inv} />)}
                </div>
                <div className="mt-8">
                  <div className="text-[9.5px] font-mono uppercase tracking-widest text-white/30 mb-4">
                    Chain hierarchy
                  </div>
                  <ChainHierarchy />
                </div>
              </div>
            </motion.div>
          )}
          {tab === "demo" && (
            <motion.div key="demo" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <NoteIntegrityDemo />
            </motion.div>
          )}
          {tab === "transition" && (
            <motion.div key="trans" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <CareTransitionFlow />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
