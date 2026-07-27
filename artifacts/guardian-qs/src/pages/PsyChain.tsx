/**
 * FAM-PSY — Psychology Medical Code Attestation Chain
 * Guardian Posse™ · GP-#1318–#1327
 *
 * The first cryptographic chain-of-custody framework binding DSM-5 diagnostic
 * criteria → ICD-10-CM codes → CPT billing codes → claims submissions into a
 * single tamper-evident attestation chain.  Addresses the $7.4B annual
 * improper mental-health billing problem at its root: unattested code entry.
 *
 * GP-#1318  PSYDIA-CR  DSM-5 → ICD-10 Derivation Receipt
 * GP-#1319  PSYASS-CR  Validated Assessment Instrument Chain
 * GP-#1320  PSYREV-CR  Clinician Review Attestation Gate
 * GP-#1321  PSYAID-CR  AI-Assisted Diagnostic Suggestion Receipt
 * GP-#1322  PSYBIL-CR  CPT Billing Code Attestation Bridge
 * GP-#1323  PSYTRX-CR  Treatment Plan Derivation Chain
 * GP-#1324  PSYMRR-CR  Medical Record Reconciliation Receipt
 * GP-#1325  PSYPA-CR   Prior Authorization Attestation Chain
 * GP-#1326  PSYCRC-CR  Claims Rejection & Appeal Chain Receipt
 * GP-#1327  PSYSD-CR   Psychology Sovereignty Declaration
 */
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Brain, ShieldCheck, FileText, AlertTriangle, CheckCircle2,
  ChevronDown, ChevronUp, Activity, Lock, Scale, BookOpen,
  Cpu, RefreshCw, Shield, GitMerge, Zap, Heart,
} from "lucide-react";

// ── Palette ────────────────────────────────────────────────────────────────────
const PSY  = "#a78bfa";   // violet — psychology
const PSYL = "#c4b5fd";
const CYA  = "#06b6d4";
const EME  = "#34d399";
const AMB  = "#f59e0b";
const ROS  = "#fb7185";
const ORA  = "#f97316";   // orange — FAM-SFX vascular

// ── Types ──────────────────────────────────────────────────────────────────────
interface Inv {
  gp: string; code: string; title: string;
  gap: string; chain: string; std: string;
  icon: React.ReactNode;
  tag: "core" | "novel" | "safety" | "compliance";
  accentColor?: string;
}

// ── Inventions ─────────────────────────────────────────────────────────────────
const INVENTIONS: Inv[] = [
  {
    gp: "GP-#1318", code: "PSYDIA-CR", title: "DSM-5 → ICD-10 Derivation Receipt",
    tag: "novel",
    gap: "A psychologist enters an ICD-10-CM F-code on a claim with no cryptographic link to the DSM-5 criteria evaluation that produced it. The code can be copied from a prior visit, guessed, or upcoded. No audit trail connects the DSM-5 criterion scoring session to the submitted billing code. There is no standard that defines this linkage — the code appears on the claim as an assertion, not a derivation.",
    chain: "PSYDIA-CR seals (dsm5_version, criterion_scores_hash, icd10_code, derivation_rule_version, clinician_npi_hash, session_date_hash, prevPsydiaTag). The ICD-10 F-code cannot be released for billing without a valid PSYDIA-CR — no receipt, no claim. DSM-5 criteria are scored per criterion (A1–A9 for MDD, etc.) and hashed before the derivation rule is applied, so any retroactive score change breaks the receipt. Honest scope: PSYDIA-CR attests the process, not the accuracy of the clinical judgment — diagnosing is the clinician's role.",
    std: "DSM-5-TR (APA 2022) · ICD-10-CM FY2025 · HIPAA §164.312(b) audit controls · APA Ethics Code § 9.01 (bases for assessments) · OIG Work Plan (mental health billing) · 42 CFR Part 2 (substance use confidentiality) · CMS CPC+ documentation requirements",
    icon: <Brain className="w-4 h-4" />,
  },
  {
    gp: "GP-#1319", code: "PSYASS-CR", title: "Validated Assessment Instrument Chain",
    tag: "novel",
    gap: "PHQ-9, GAD-7, MMPI-3, WAIS-IV, PCL-5, AUDIT-C scores are entered manually into EHRs with no binding between the raw instrument responses and the summary score used to justify a diagnosis code. A clinician can enter a PHQ-9 score of 20 (severe) when the patient answered items indicating 8 (mild) — the EHR stores the summary score, not the item responses. This creates a direct pathway from falsified assessment scores to fraudulent high-severity billing codes.",
    chain: "PSYASS-CR seals (instrument_id, instrument_version, raw_item_responses_hash, computed_score, score_interpretation_band, norm_group_hash, administration_mode, clinician_hash, prevPsyassTag). Score computation is independently re-derived from the raw item responses — a hash mismatch between raw responses and summary score triggers SCORE-INTEGRITY-FAIL-CR before any code is issued. Works for paper-administered instruments: item responses are entered once, hashed, and locked — any subsequent score edit triggers the fail receipt.",
    std: "PHQ-9 (Kroenke et al. 2001) · GAD-7 (Spitzer et al. 2006) · MMPI-3 (Ben-Porath & Tellegen 2020) · WAIS-IV (Wechsler 2008) · PCL-5 (Weathers et al. 2013) · APA Ethics Code §9.02 (use of assessments) · CMS LCD L36911 (neuropsychological testing) · HIPAA §164.312(b)",
    icon: <FileText className="w-4 h-4" />,
  },
  {
    gp: "GP-#1320", code: "PSYREV-CR", title: "Clinician Review Attestation Gate",
    tag: "safety",
    gap: "AI diagnostic suggestion tools, automated symptom checkers, and EHR clinical decision support systems can propose ICD-10 codes directly — but there is no cryptographic proof that a licensed clinician reviewed and approved the suggestion before it became a billing code. The 'reviewed by' checkbox in an EHR is a UI element, not an attestation. A billing staff member can accept AI-suggested codes without any licensed clinician involvement. This is the root of phantom diagnosis billing.",
    chain: "PSYREV-CR is a mandatory gate — no billing code is released without it. Seals (clinician_npi_hash, license_state, license_type, review_timestamp, code_reviewed, review_action:approved|modified|rejected, source_receipt_id, prevPsyrevTag). Gate rule: a code derived from PSYAID-CR (AI suggestion) requires a PSYREV-CR from a licensed clinician — clerical staff cannot issue PSYREV-CR. A code modified during review triggers a new PSYDIA-CR chain from the modified criteria. Time-gap rule: PSYREV-CR issued within 3 minutes of PSYAID-CR triggers REVIEW-VELOCITY-WARN-CR.",
    std: "APA Ethics Code §9.01 · 42 CFR §482.24 (medical record requirements) · CMS Conditions of Participation · State licensing statutes (LCSW/PhD/PsyD scope) · OIG compliance guidance for behavioral health · HIPAA minimum necessary standard",
    icon: <Shield className="w-4 h-4" />,
  },
  {
    gp: "GP-#1321", code: "PSYAID-CR", title: "AI-Assisted Diagnostic Suggestion Receipt",
    tag: "novel",
    gap: "NLP models analyzing session transcripts, symptom checkers embedded in telehealth platforms, and clinical decision support tools produce diagnostic suggestions, but the model version, input session data, and inference path are entirely unattested. A stale or biased model trained on unrepresentative data produces wrong diagnostic suggestions from correct symptom data — with no way to detect this post-hoc. Unlike BCIAI-CR (physical stimulation harm), the harm here is diagnostic misclassification leading to inappropriate treatment, incorrect billing, and insurance record stigma.",
    chain: "Extends BCIAI-CR pattern to outpatient mental health. PSYAID-CR seals (model_id, model_version_hash, training_cutoff_date, input_session_hash, symptom_feature_hash, suggested_icd10_codes, confidence_scores, bias_disclosure_hash, caveat:'AI SUGGESTION — NOT A DIAGNOSIS — REQUIRES PSYREV-CR BEFORE BILLING', prevPsyaidTag). PSYAID-CR alone cannot produce a billing code — it is always downstream of PSYREV-CR. Model version and training cutoff are explicit so a clinician can assess whether the model pre-dates recent DSM-5-TR revisions.",
    std: "FDA AI/ML SaMD Action Plan 2021 · APA Ethics Code §9.01 · NIST AI RMF 1.0 GOVERN 1.1 · EU AI Act Art. 22 (high-risk AI in healthcare) · AMA H-480.940 (AI in medicine) · DSM-5-TR (2022) · ONC HTI-1 Rule (TEFCA AI transparency)",
    icon: <Cpu className="w-4 h-4" />,
  },
  {
    gp: "GP-#1322", code: "PSYBIL-CR", title: "CPT Billing Code Attestation Bridge",
    tag: "compliance",
    gap: "CPT time-based psychotherapy codes have precise duration thresholds (90832 ≤37 min, 90834 38–52 min, 90837 ≥53 min) but the billed duration is entered manually — 'time drift' upcoding adds 15–20 minutes to documented session lengths. A psychologist seeing 30 patients/week who bills every 45-minute session as 60 minutes generates ~$80K in improper billing annually. Session start and end times are documented in the EHR but are never cryptographically bound to the CPT code submitted on the claim.",
    chain: "PSYBIL-CR seals (session_start_hash, session_end_hash, billed_duration_minutes, billed_cpt_code, session_setting:in-person|telehealth, modifier_hash, provider_npi_hash, place_of_service, diagnosis_receipt_id, prevPsybilTag). Duration thresholds are enforced at seal time: if billed_duration falls in 90834 range but code is 90837, UPCODE-WARN-CR is issued and held for mandatory clinician confirmation. Telehealth sessions receive a GT modifier binding to the session platform attestation.",
    std: "CPT 2025 (AMA) · CMS MLN Booklet Psychotherapy Services · CMS CR 10901 (telehealth billing) · OIG Special Fraud Alert: telehealth psychotherapy · Medicare Claims Processing Manual Ch. 12 §210 · HIPAA 837P transaction set · CMS CPC+",
    icon: <Scale className="w-4 h-4" />,
  },
  {
    gp: "GP-#1323", code: "PSYTRX-CR", title: "Treatment Plan Derivation Chain",
    tag: "compliance",
    gap: "A treatment plan specifying CBT for F32.1 (Major Depressive Disorder, moderate) must be clinically coherent with the diagnosis — but treatment codes (CPT 90853 group therapy, 90845 psychoanalysis, 90875 biofeedback, H2019 therapeutic behavioral services) are submitted independently of the diagnosis receipt. High-intensity, high-cost treatment codes on low-acuity diagnoses — or conversely, low-intensity codes on high-acuity presentations requiring crisis-level care — are undetectable at submission. The treatment plan is a narrative document with no attestation.",
    chain: "PSYTRX-CR seals (treatment_modality_hash, treatment_cpt_codes, diagnosis_receipt_ids, evidence_base_citation_hash, level_of_care:outpatient|IOP|inpatient, clinical_indication_hash, auth_number_hash, prevPsytrxTag). Treatment codes must trace back to valid PSYDIA-CRs — if the diagnosis receipt specifies F41.1 (GAD) but the treatment receipt specifies inpatient hospitalization codes, LEVEL-OF-CARE-MISMATCH-CR is issued. Not a clinical override — the clinician can respond with a PSYREV-CR acknowledging the mismatch with justification.",
    std: "APA Division 12 evidence-based treatments list · SAMHSA TIP series · ASAM Level of Care criteria · CMS behavioral health integration codes · Joint Commission behavioral health standards · CARF behavioral health accreditation",
    icon: <BookOpen className="w-4 h-4" />,
  },
  {
    gp: "GP-#1324", code: "PSYMRR-CR", title: "Medical Record Reconciliation Receipt",
    tag: "compliance",
    gap: "At claims submission, billing codes are entered in a practice management system separate from clinical documentation in the EHR. The two systems rarely talk — and when they do, it is via manual reconciliation or a nightly batch job with no cryptographic integrity. This is the core mechanism of upcoding fraud: the clinical note documents a 30-minute supportive session while the billing system submits a 60-minute intensive CBT code. The OIG estimates $7.4B in improper mental health billing annually, with time-based code inflation as the primary driver.",
    chain: "PSYMRR-CR performs a reconciliation seal at submission time, binding the clinical record hash to the billing code set. Seals (ehr_note_section_hash, billing_code_set_hash, reconciliation_rule_version, duration_match_result, diagnosis_code_match, procedure_match, clinician_attestation_hash, prevPsymrrTag). A discrepancy between the EHR note and the billing codes triggers RECONCILE-HOLD-CR — the claim is held until the clinician issues a PSYREV-CR confirming the discrepancy is intentional (amended note, coding correction, etc.).",
    std: "CMS RAC audit methodology · OIG Work Plan FY2025 (behavioral health) · HIPAA §164.312(b) audit controls · AMA CPT Assistant guidance · CMS Medicare Benefit Policy Manual Ch. 15 §180 · Stark Law 42 CFR §411.357 (mental health exception)",
    icon: <GitMerge className="w-4 h-4" />,
  },
  {
    gp: "GP-#1325", code: "PSYPA-CR", title: "Prior Authorization Attestation Chain",
    tag: "compliance",
    gap: "Mental health prior authorization requests are submitted to payers as narrative documents — clinical notes, assessment summaries, and treatment justifications — via fax, portal upload, or structured form, with no cryptographic binding to the clinical evidence. Payers can deny on 'insufficient documentation' even when documentation exists and is clinically sound. Conversely, providers can inflate clinical severity in PA narratives without the payer having any way to verify the original assessment scores. Both failure modes damage patients.",
    chain: "PSYPA-CR bundles the PSYDIA-CR + PSYASS-CR + PSYBIL-CR chain into a Merkle commitment submitted with the PA request. Seals (pa_type, requested_service_codes, diagnosis_bundle_root, medical_necessity_basis_hash, level_of_care_justification_hash, requesting_provider_hash, payer_id_hash, prevPsypaTag). The payer receives a commitment root they can verify by running the same attestation algorithm against disclosed leaves — without seeing privileged clinical content (selective disclosure via the Merkle tree). Denial of a claim with a valid PSYPA-CR triggers DENIAL-EVIDENCE-CR documenting the denial against the attested evidence chain.",
    std: "CMS Interoperability and Prior Authorization Rule (CMS-0057-F) · CAQH CORE 570 (PA business rules) · No Surprises Act §105 (mental health parity) · Mental Health Parity and Addiction Equity Act · HIPAA 278 transaction set · HL7 FHIR R4 prior authorization exchange",
    icon: <Lock className="w-4 h-4" />,
  },
  {
    gp: "GP-#1326", code: "PSYCRC-CR", title: "Claims Rejection & Appeal Chain Receipt",
    tag: "novel",
    gap: "When a mental health claim is denied, the appeals process is fundamentally asymmetric: the payer has claims data and statistical models; the provider has clinical records that are not machine-verifiable. The provider cannot prove the original claim was properly coded because the original submission has no attestation chain. The payer can dispute 'insufficient medical necessity documentation' even when documentation exists — and the provider has no cryptographic anchor to contradict this. Mental health appeals have the lowest success rate of any specialty: ~12% of denied claims are ever successfully appealed.",
    chain: "PSYCRC-CR packages the full original attestation chain (PSYDIA + PSYASS + PSYREV + PSYBIL + PSYMRR roots) into an appeal bundle with a tamper-evident chain root. Seals (original_claim_id_hash, denial_reason_code, denial_date_hash, original_bundle_root, clinician_addendum_hash, appeal_basis_hash, days_in_timely_filing, prevPsycrcTag). The appeal bundle root serves as a machine-verifiable anchor for an independent arbitrator — neither party can retroactively alter the evidence. A payer denial of a claim with a valid PSYCRC-CR that contradicts stated denial reasons triggers DENIAL-CHAIN-CONTRADICTION-CR for regulatory reporting.",
    std: "CMS Medicare Managed Care Manual Ch. 13 · ERISA §503 (claims procedures) · CMS CY2025 MA Final Rule (appeal timelines) · No Surprises Act independent dispute resolution · AMA Prior Authorization Reform Principles · State prompt pay laws · 45 CFR §147.136 (MHPAEA enforcement)",
    icon: <RefreshCw className="w-4 h-4" />,
  },
  {
    gp: "GP-#1327", code: "PSYSD-CR", title: "Psychology Sovereignty Declaration",
    tag: "core",
    gap: "No unified attestation standard exists that binds the full diagnostic-to-billing chain for behavioral health encounters. The diagnostic receipt, assessment chain, billing code bridge, treatment plan derivation, reconciliation, prior authorization, and appeals chain exist as isolated documents in separate systems — EHR, practice management, clearinghouse, payer portal — with no cross-system integrity guarantee. A patient's complete behavioral health billing record cannot be audited end-to-end because there is no chain root that ties every transaction to the original encounter.",
    chain: "PSYSD-CR is the sovereignty declaration anchoring all nine prior receipts. Seals the Merkle root of (PSYDIA-CR + PSYASS-CR + PSYREV-CR + PSYAID-CR + PSYBIL-CR + PSYTRX-CR + PSYMRR-CR + PSYPA-CR + PSYCRC-CR) with tri-signature: (1) treating psychologist/clinician, (2) supervising institution or practice, (3) Guardian Posse chain authority. Patient portable: the PSYSD-CR root is the patient's own audit anchor — they can request their PSYSD-CR roots and independently verify every billing event against their clinical record.",
    std: "21st Century Cures Act (patient data access) · HIPAA Right of Access (45 CFR §164.524) · APA Record Keeping Guidelines 2007 · CMS Blue Button 2.0 · HL7 FHIR R4 Patient/$everything · ONC USCDI v4",
    icon: <ShieldCheck className="w-4 h-4" />,
  },
];

// ── FAM-SFX Vascular Gate Inventions ──────────────────────────────────────────
const SFX_VASCULAR: Inv[] = [
  {
    gp: "GP-#1331", code: "SFXPS-CR", title: "Predictive Stenosis Chain Receipt",
    tag: "novel",
    accentColor: ORA,
    gap: "AI models that classify coronary, peripheral-arterial, or cerebrovascular stenosis from fusion composites (duplex-scan waveforms, pressure gradients, angiographic frames) produce a predicted severity grade with no cryptographic binding to the specific fusion inputs that produced it. A model re-run on a different or stale composite can issue the same stenosis grade from a different evidence base — and the resulting CPT angiography or duplex-scan code is submitted with no machine-verifiable link to the composite. This extends the same unattested-AI-output gap addressed by BCIAI-CR (neural stimulation) and PSYAID-CR (behavioral diagnosis) to vascular AI, where a wrong stenosis grade can send a patient to unnecessary catheterization or deny them necessary intervention.",
    chain: "SFXPS-CR seals the exact SFXMF-CR composite root that was used as model input: (sfxmf_composite_root, model_id, model_version_hash, training_cutoff_date, stenosis_prediction_grade, affected_vessel, confidence_score, uncertainty_band, clinical_threshold_met:bool, caveat:'AI STENOSIS CLASSIFICATION — REQUIRES PHYSICIAN REVIEW BEFORE PROCEDURE AUTHORIZATION', prevSfxpsTag). Gate rule: CPT codes 93454, 93455, 93458, 93461 (coronary angiography), 93880, 93882 (cerebrovascular duplex), 93922, 93923 (peripheral arterial) cannot be released for billing without a valid SFXPS-CR linked to the study composite. The SFXMF-CR composite root is stored in the SFXPS-CR, so any retroactive change to the sensor fusion inputs breaks the prediction receipt. Honest scope: SFXPS-CR attests the AI input/output chain, not the clinical accuracy of the prediction — physician interpretation and procedural decision remain the clinician's judgment.",
    std: "CPT 93454–93461 (coronary angiography) · CPT 93880, 93882 (extracranial cerebrovascular duplex) · CPT 93922–93923 (peripheral arterial disease studies) · ACC/AHA 2021 Appropriate Use Criteria for Coronary Revascularization · AHA/ACC 2021 Chest Pain Guidelines (doi:10.1161/CIR.0000000000001029) · FDA AI/ML SaMD Action Plan 2021 · NIST AI RMF 1.0 GOVERN 1.1 · EU AI Act Art. 22 (high-risk AI in healthcare) · AHA/ACC/SCAI 2022 Guideline on Coronary Artery Revascularization · ASNC/SNMMI 2022 Appropriate Use Criteria",
    icon: <Activity className="w-4 h-4" />,
  },
  {
    gp: "GP-#1330", code: "SFXCG-CR", title: "Real-Time Cannulation Guidance Receipt",
    tag: "safety",
    accentColor: ORA,
    gap: "Central venous catheter insertions (non-tunneled, tunneled, implanted port — CPT 36555–36561) lack any cryptographic link between the real-time imaging guidance used during placement, the catheter-tip position verification performed post-insertion, and the CPT procedure code submitted on the claim. A catheter placed in a wrong anatomical site (subclavian instead of internal jugular, or malpositioned tip not confirmed by imaging) can be billed identically to a correctly placed line. There is no standard that requires the imaging-based tip-verification to be cryptographically bound to the procedure billing event. Central-line-associated bloodstream infection (CLABSI) rates correlate with placement technique adherence — and there is currently no machine-verifiable record that sterile technique, anatomical site confirmation, and tip-position verification occurred before the billing code was issued.",
    chain: "SFXCG-CR is a hard safety gate. Fields sealed: (cannulation_site_hash, device_type:non-tunneled|tunneled|port, insertion_approach:subclavian|IJ|femoral|PICC, insertion_depth_cm, tip_position_verified:bool, tip_verification_method:fluoroscopy|CXR|ECG|ultrasound, imaging_attestation_hash, sterile_technique_checklist_hash, bci_stim_state_at_insertion, prevSfxcgTag). Critical interlock: bci_stim_state_at_insertion MUST be INHIBIT — any active neurostimulator state during cannulation triggers STIM-ACTIVE-DURING-CANNULATION-CR, which is a hard block (not a warning). Gate rule: CPT codes 36555, 36556, 36560, 36561 cannot be submitted without a valid SFXCG-CR that includes tip_position_verified:true. Honest scope: SFXCG-CR attests that the verification steps occurred and were recorded — it does not substitute for physician training, does not guarantee placement accuracy, and is not a medical device.",
    std: "CPT 36555–36561 (central venous access devices) · CDC CLABSI Prevention Compendium (O'Grady 2011, updated 2017) · AHRQ Patient Safety Indicator PSI 07 (CLABSI) · Joint Commission NPSG 07.04.01 (central line insertion practices) · INS Infusion Therapy Standards of Practice 8th ed. 2021 · CHEST 2022 Guidelines for Vascular Access (doi:10.1016/j.chest.2022.02.015) · Society of Interventional Radiology (SIR) Quality Improvement Standards · HIPAA §164.312(b) audit controls · ICD-10-CM T80.211A (CLABSI, initial encounter)",
    icon: <Heart className="w-4 h-4" />,
  },
];

// ── Medical Code Registry ──────────────────────────────────────────────────────
interface CodeEntry {
  family: string; color: string;
  icd10: { code: string; desc: string }[];
  cpt: { code: string; desc: string }[];
  hcpcs: { code: string; desc: string }[];
  chain: string;
}

export const CODE_REGISTRY: CodeEntry[] = [
  {
    family: "FAM-PSY · Psychology", color: PSY,
    icd10: [
      { code: "F32.1",  desc: "MDD, single episode, moderate" },
      { code: "F41.1",  desc: "Generalized Anxiety Disorder" },
      { code: "F43.10", desc: "PTSD, unspecified" },
      { code: "F20.9",  desc: "Schizophrenia, unspecified" },
      { code: "F84.0",  desc: "Autistic disorder" },
      { code: "F90.0",  desc: "ADHD, predominantly inattentive" },
      { code: "F31.31", desc: "Bipolar I, current moderate depressed" },
    ],
    cpt: [
      { code: "90791", desc: "Psychiatric diagnostic evaluation" },
      { code: "90837", desc: "Psychotherapy, 60 min" },
      { code: "90834", desc: "Psychotherapy, 45 min" },
      { code: "90832", desc: "Psychotherapy, 30 min" },
      { code: "96130", desc: "Psychological testing evaluation, first hr" },
      { code: "90853", desc: "Group psychotherapy" },
      { code: "90875", desc: "Individual psychophysiological therapy (biofeedback)" },
    ],
    hcpcs: [
      { code: "H2019", desc: "Therapeutic behavioral services, per 15 min" },
      { code: "H0031", desc: "Mental health assessment" },
    ],
    chain: "PSYDIA-CR → PSYASS-CR → PSYREV-CR → PSYBIL-CR → PSYMRR-CR",
  },
  {
    family: "FAM-CIED · Pacemaker", color: "#e11d48",
    icd10: [
      { code: "Z45.010", desc: "Encounter: checking cardiac pacemaker battery" },
      { code: "Z45.018", desc: "Encounter: adjustment of cardiac pacemaker" },
      { code: "T82.111A", desc: "Breakdown of cardiac pacemaker, initial" },
      { code: "I49.5",   desc: "Sick sinus syndrome" },
      { code: "I44.2",   desc: "AV block, complete" },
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
    chain: "CIEDTB-CR + CIEDEC-CR binds to CPT 93288 session receipt",
  },
  {
    family: "FAM-CGM · Closed-Loop Glucose", color: "#9333ea",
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
  {
    family: "FAM-BCI · Neural Implants", color: CYA,
    icd10: [
      { code: "Z45.42",  desc: "Encounter: adjustment of neurostimulator" },
      { code: "G82.51",  desc: "Paraplegia, complete" },
      { code: "G35",     desc: "Multiple sclerosis" },
      { code: "G20",     desc: "Parkinson's disease" },
    ],
    cpt: [
      { code: "61885", desc: "Insertion, cranial nerve neurostimulator electrode" },
      { code: "61886", desc: "Insertion, multiple electrode array" },
      { code: "95836", desc: "Electrocorticography from implanted brain device" },
      { code: "95970", desc: "Electronic analysis, implanted neurostimulator" },
    ],
    hcpcs: [
      { code: "C1816", desc: "Generator, neurostimulator, implantable" },
      { code: "L8680", desc: "Implantable neurostimulator electrode, each" },
    ],
    chain: "BCISC-CR + BCIAI-CR binds to CPT 95836 session receipt",
  },
  {
    family: "FAM-SFX · Vascular", color: ORA,
    icd10: [
      { code: "I25.10",  desc: "ASHD of native coronary artery, unspecified" },
      { code: "I25.110", desc: "ASHD of native coronary artery with unstable angina" },
      { code: "I70.0",   desc: "Atherosclerosis of aorta" },
      { code: "I70.201", desc: "Atherosclerosis of native arteries of extremities, right leg" },
      { code: "I70.209", desc: "Atherosclerosis of native arteries of extremities, unspecified" },
      { code: "E11.51",  desc: "Type 2 DM with diabetic peripheral angiopathy without gangrene" },
      { code: "I65.29",  desc: "Occlusion/stenosis of carotid artery, unspecified" },
      { code: "I66.01",  desc: "Occlusion/stenosis of right middle cerebral artery" },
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
      { code: "G0278",  desc: "Iliac/femoral duplex scan at time of cardiac catheterization" },
    ],
    chain: "SFXPS-CR governs coronary/peripheral/cerebrovascular stenosis codes · SFXCG-CR governs central line / PICC / cannulation codes (CPT 36555–36561)",
  },
];

// ── DSM-5 → ICD-10 Demo ────────────────────────────────────────────────────────
interface DsmEntry {
  dsm5_code: string; name: string; icd10: string;
  criteria_count: number; threshold: number;
  instruments: string[];
  cpt_typical: string[];
}

const DSM_MAP: DsmEntry[] = [
  {
    dsm5_code: "296.21", name: "Major Depressive Disorder", icd10: "F32.1",
    criteria_count: 9, threshold: 5,
    instruments: ["PHQ-9", "BDI-II", "MADRS"],
    cpt_typical: ["90791 (initial eval)", "90837 (60 min psychotherapy)", "90834 (45 min)"],
  },
  {
    dsm5_code: "300.02", name: "Generalized Anxiety Disorder", icd10: "F41.1",
    criteria_count: 6, threshold: 3,
    instruments: ["GAD-7", "BAI", "PSWQ"],
    cpt_typical: ["90791 (initial eval)", "90837 (60 min psychotherapy)", "90875 (biofeedback)"],
  },
  {
    dsm5_code: "309.81", name: "PTSD", icd10: "F43.10",
    criteria_count: 20, threshold: 8,
    instruments: ["PCL-5", "CAPS-5", "IES-R"],
    cpt_typical: ["90791 (initial eval)", "90837 (60 min CPT/EMDR)", "90853 (group)"],
  },
  {
    dsm5_code: "314.01", name: "ADHD, combined presentation", icd10: "F90.2",
    criteria_count: 18, threshold: 6,
    instruments: ["CAARS", "ADHD Rating Scale", "Conners-3"],
    cpt_typical: ["96130 (psych testing, first hr)", "96132 (neuropsych testing)", "90801"],
  },
  {
    dsm5_code: "295.90", name: "Schizophrenia", icd10: "F20.9",
    criteria_count: 5, threshold: 2,
    instruments: ["PANSS", "BPRS", "SANS"],
    cpt_typical: ["90792 (eval with medical services)", "90837", "H2019 (therapeutic behavioral)"],
  },
];

// ── Tag badge ──────────────────────────────────────────────────────────────────
const TAG_STYLE: Record<string, string> = {
  novel:      "text-violet-300 border-violet-500/40 bg-violet-500/10",
  safety:     "text-rose-300 border-rose-500/40 bg-rose-500/10",
  compliance: "text-amber-300 border-amber-500/40 bg-amber-500/10",
  core:       "text-cyan-300 border-cyan-500/40 bg-cyan-500/10",
};

// ── Simulated receipt generator ────────────────────────────────────────────────
function makeHash(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (Math.imul(31, h) + seed.charCodeAt(i)) | 0;
  return Math.abs(h).toString(16).padStart(8, "0");
}
function fakeReceipt(entry: DsmEntry, score: number) {
  const ts = new Date().toISOString();
  const sid = `PSYDIA-${makeHash(entry.dsm5_code + ts)}`;
  return {
    receiptId: sid,
    dsm5_code: entry.dsm5_code,
    icd10_code: entry.icd10,
    criteria_met: Math.min(score, entry.criteria_count),
    threshold: entry.threshold,
    derivation_rule: `ICD10_MAP_DSM5_${entry.dsm5_code.replace(".", "")}`,
    criteria_hash: makeHash(entry.dsm5_code + score),
    session_hash: makeHash(ts + entry.name),
    prevTag: `PSYDIA-prev-${makeHash(entry.name)}`,
    chainHead: makeHash(sid + "chain"),
    ts,
    verdict: score >= entry.threshold ? "DIAGNOSIS_SUPPORTED" : "THRESHOLD_NOT_MET",
  };
}

// ── Invention card ─────────────────────────────────────────────────────────────
function InvCard({ inv }: { inv: Inv }) {
  const [open, setOpen] = useState(false);
  const accent = inv.accentColor ?? PSY;
  const accentBg  = accent + "1f"; // ~12% opacity hex
  const accentBdr = accent + "40"; // ~25% opacity hex
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-white/8 bg-white/3 overflow-hidden">
      <button type="button" onClick={() => setOpen(o => !o)}
        className="w-full text-left px-5 py-4 flex items-start gap-4 hover:bg-white/3 transition-colors">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
          style={{ background: accentBg, border: `1px solid ${accentBdr}`, color: accent }}>
          {inv.icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center flex-wrap gap-2 mb-1">
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest" style={{ color: accent }}>
              {inv.gp}
            </span>
            <span className="text-[9px] font-mono border px-1.5 py-0.5 rounded uppercase tracking-widest text-white/50 border-white/10">
              {inv.code}
            </span>
            <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded uppercase tracking-widest ${TAG_STYLE[inv.tag]}`}>
              {inv.tag}
            </span>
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
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }}
            className="overflow-hidden border-t border-white/8">
            <div className="px-5 py-5 space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[9.5px] font-mono uppercase tracking-widest text-rose-400">
                  <AlertTriangle className="w-3 h-3" /> Gap this addresses
                </div>
                <p className="text-sm text-white/60 leading-relaxed">{inv.gap}</p>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[9.5px] font-mono uppercase tracking-widest" style={{ color: accent }}>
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

// ── DSM Demo ───────────────────────────────────────────────────────────────────
export function DsmDemo() {
  const [sel, setSel]     = useState<DsmEntry>(DSM_MAP[0]);
  const [score, setScore] = useState(5);
  const [receipt, setReceipt] = useState<ReturnType<typeof fakeReceipt> | null>(null);

  function run() { setReceipt(fakeReceipt(sel, score)); }

  return (
    <div className="space-y-5">
      <p className="text-sm text-white/50 leading-relaxed">
        Simulates a PSYDIA-CR derivation receipt — showing how a DSM-5 criterion score
        deterministically maps to an ICD-10-CM code and seals into a chain receipt
        before any billing code is released.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label className="text-[10px] font-mono uppercase tracking-widest text-white/40">DSM-5 Diagnosis</label>
          <div className="grid gap-2">
            {DSM_MAP.map(d => (
              <button key={d.dsm5_code} type="button"
                onClick={() => { setSel(d); setScore(d.threshold); setReceipt(null); }}
                className={`text-left rounded-lg border px-3 py-2.5 transition-all ${
                  sel.dsm5_code === d.dsm5_code
                    ? "border-violet-500/40 bg-violet-500/8 text-white"
                    : "border-white/8 bg-white/3 text-white/50 hover:border-white/15 hover:text-white/80"
                }`}>
                <div className="text-xs font-medium">{d.name}</div>
                <div className="text-[10px] font-mono text-white/30 mt-0.5">
                  DSM-5 {d.dsm5_code} → ICD-10 {d.icd10} · ≥{d.threshold}/{d.criteria_count} criteria
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-[10px] font-mono uppercase tracking-widest text-white/40">
              Criteria met: <span style={{ color: PSY }}>{score}</span> of {sel.criteria_count}
            </label>
            <input type="range" min={0} max={sel.criteria_count} value={score}
              onChange={e => { setScore(Number(e.target.value)); setReceipt(null); }}
              className="w-full accent-violet-500 cursor-pointer" />
            <div className={`text-xs font-mono px-3 py-1.5 rounded border inline-flex items-center gap-2 ${
              score >= sel.threshold
                ? "text-emerald-400 border-emerald-600/40 bg-emerald-500/8"
                : "text-rose-400 border-rose-600/40 bg-rose-500/8"
            }`}>
              {score >= sel.threshold
                ? <><CheckCircle2 className="w-3 h-3" /> Threshold met — ICD-10 {sel.icd10} derivable</>
                : <><AlertTriangle className="w-3 h-3" /> Below threshold — code blocked until criteria met</>}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[10px] font-mono uppercase tracking-widest text-white/40">Validated instruments</div>
            <div className="flex flex-wrap gap-1.5">
              {sel.instruments.map(i => (
                <span key={i} className="text-[10px] font-mono border border-violet-500/30 bg-violet-500/8 text-violet-300 px-2 py-0.5 rounded">
                  {i}
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[10px] font-mono uppercase tracking-widest text-white/40">Typical CPT codes</div>
            <div className="space-y-1">
              {sel.cpt_typical.map(c => (
                <div key={c} className="text-[10px] font-mono text-white/50">· {c}</div>
              ))}
            </div>
          </div>

          <button type="button" onClick={run}
            className="w-full py-3 rounded-xl font-mono font-bold text-sm flex items-center justify-center gap-2 transition-all hover:-translate-y-0.5"
            style={{ background: "rgba(167,139,250,0.1)", border: "1px solid rgba(167,139,250,0.3)", color: PSYL }}>
            <Zap className="w-4 h-4" />
            Seal PSYDIA-CR →
          </button>

          <AnimatePresence>
            {receipt && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-violet-500/20 bg-violet-950/10 p-4 space-y-2">
                <div className="flex items-center gap-2 mb-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span className="text-sm font-bold text-emerald-400">PSYDIA-CR Sealed</span>
                </div>
                {[
                  ["Receipt ID",       receipt.receiptId],
                  ["DSM-5 code",       receipt.dsm5_code],
                  ["ICD-10 released",  receipt.verdict === "DIAGNOSIS_SUPPORTED" ? receipt.icd10_code : "— BLOCKED"],
                  ["Criteria met",     `${receipt.criteria_met} / ${sel.criteria_count} (threshold ${receipt.threshold})`],
                  ["Derivation rule",  receipt.derivation_rule],
                  ["Criteria hash",    receipt.criteria_hash + "…"],
                  ["Session hash",     receipt.session_hash + "…"],
                  ["Chain head",       receipt.chainHead + "…"],
                  ["Verdict",          receipt.verdict],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-start gap-3 text-[10px] font-mono">
                    <span className="text-white/30 w-28 shrink-0">{k}</span>
                    <span className={`break-all ${
                      k === "ICD-10 released"
                        ? receipt.verdict === "DIAGNOSIS_SUPPORTED" ? "text-emerald-400 font-bold" : "text-rose-400 font-bold"
                        : k === "Verdict"
                        ? receipt.verdict === "DIAGNOSIS_SUPPORTED" ? "text-emerald-400" : "text-rose-400"
                        : "text-violet-300"
                    }`}>{v}</span>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

// ── Code Registry panel ────────────────────────────────────────────────────────
export function CodeRegistry() {
  const [sel, setSel] = useState(0);
  const entry = CODE_REGISTRY[sel];
  return (
    <div className="space-y-5">
      <p className="text-sm text-white/50 leading-relaxed">
        Maps every GP medical chain family to the ICD-10-CM, CPT, and HCPCS billing codes
        that correspond to its covered encounters — and shows how chain receipts bind
        to the billing event so any audit can trace from claim to attestation.
      </p>

      {/* Family tabs */}
      <div className="flex flex-wrap gap-2">
        {CODE_REGISTRY.map((r, i) => (
          <button key={r.family} type="button" onClick={() => setSel(i)}
            className={`text-xs font-mono px-3 py-1.5 rounded-lg border transition-all ${
              sel === i ? "text-white font-bold border-opacity-60" : "text-white/40 border-white/10 hover:border-white/20 hover:text-white/60"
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
          <div className="rounded-xl border border-white/8 bg-white/3 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-white/6 flex items-center gap-2">
              <span className="text-[9.5px] font-mono uppercase tracking-widest text-white/40">ICD-10-CM Diagnosis Codes</span>
            </div>
            <div className="divide-y divide-white/5">
              {entry.icd10.map(c => (
                <div key={c.code} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="text-xs font-mono font-bold shrink-0" style={{ color: entry.color }}>{c.code}</span>
                  <span className="text-xs text-white/60">{c.desc}</span>
                </div>
              ))}
            </div>
          </div>

          {/* CPT */}
          <div className="rounded-xl border border-white/8 bg-white/3 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-white/6">
              <span className="text-[9.5px] font-mono uppercase tracking-widest text-white/40">CPT Procedure Codes</span>
            </div>
            <div className="divide-y divide-white/5">
              {entry.cpt.map(c => (
                <div key={c.code} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="text-xs font-mono font-bold w-14 shrink-0" style={{ color: entry.color }}>{c.code}</span>
                  <span className="text-xs text-white/60">{c.desc}</span>
                </div>
              ))}
            </div>
          </div>

          {/* HCPCS */}
          <div className="rounded-xl border border-white/8 bg-white/3 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-white/6">
              <span className="text-[9.5px] font-mono uppercase tracking-widest text-white/40">HCPCS Level II</span>
            </div>
            <div className="divide-y divide-white/5">
              {entry.hcpcs.map(c => (
                <div key={c.code} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="text-xs font-mono font-bold w-14 shrink-0" style={{ color: entry.color }}>{c.code}</span>
                  <span className="text-xs text-white/60">{c.desc}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Chain binding */}
          <div className="rounded-xl border bg-opacity-10 px-4 py-3 flex items-start gap-3"
            style={{ borderColor: entry.color + "30", background: entry.color + "08" }}>
            <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" style={{ color: entry.color }} />
            <div>
              <div className="text-[9.5px] font-mono uppercase tracking-widest mb-1" style={{ color: entry.color }}>
                Chain receipt binding
              </div>
              <p className="text-[11px] font-mono text-white/50 leading-relaxed">{entry.chain}</p>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ── Chain flow diagram ─────────────────────────────────────────────────────────
export const CHAIN_FLOW = [
  { code: "PSYDIA-CR", label: "DSM-5 → ICD-10",      color: PSY,  family: "FAM-PSY" },
  { code: "PSYASS-CR", label: "Assessment scores",    color: PSY,  family: "FAM-PSY" },
  { code: "PSYREV-CR", label: "Clinician gate",       color: ROS,  family: "FAM-PSY" },
  { code: "PSYAID-CR", label: "AI suggestion",        color: CYA,  family: "FAM-PSY" },
  { code: "PSYBIL-CR", label: "CPT code bridge",      color: AMB,  family: "FAM-PSY" },
  { code: "PSYTRX-CR", label: "Treatment plan",       color: PSY,  family: "FAM-PSY" },
  { code: "PSYMRR-CR", label: "Record reconcile",     color: EME,  family: "FAM-PSY" },
  { code: "PSYPA-CR",  label: "Prior auth",           color: CYA,  family: "FAM-PSY" },
  { code: "PSYCRC-CR", label: "Appeal chain",         color: ROS,  family: "FAM-PSY" },
  { code: "PSYSD-CR",  label: "Sovereignty decl.",    color: PSY,  family: "FAM-PSY" },
  { code: "SFXPS-CR",  label: "Stenosis AI gate",     color: ORA,  family: "FAM-SFX" },
  { code: "SFXCG-CR",  label: "Cannulation gate",     color: ORA,  family: "FAM-SFX" },
];

// ── Main page ──────────────────────────────────────────────────────────────────
const TABS = [
  { id: "inventions",  label: "10 Inventions" },
  { id: "dsm-demo",    label: "DSM-5 → ICD-10 Demo" },
  { id: "code-map",    label: "Medical Code Registry" },
  { id: "chain-flow",  label: "Claims Chain Flow" },
] as const;
type TabId = typeof TABS[number]["id"];

export default function PsyChain() {
  const [tab, setTab] = useState<TabId>("inventions");

  return (
    <div className="min-h-screen" style={{ background: "#030d1c", color: "#fff" }}>
      {/* Header */}
      <div className="border-b border-white/8 px-6 py-5"
        style={{ background: "linear-gradient(135deg, rgba(167,139,250,0.08) 0%, transparent 60%)" }}>
        <div className="max-w-5xl mx-auto">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
              style={{ background: "rgba(167,139,250,0.12)", border: "1px solid rgba(167,139,250,0.3)" }}>
              <Brain className="w-6 h-6" style={{ color: PSY }} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center flex-wrap gap-3 mb-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-widest" style={{ color: PSY }}>
                  FAM-PSY · GP-#1318–#1327
                </span>
                <span className="text-[9px] font-mono border px-2 py-0.5 rounded uppercase"
                  style={{ color: PSY, borderColor: PSY + "40", background: PSY + "10" }}>
                  10 inventions filed
                </span>
                <span className="text-[9px] font-mono text-white/40 border border-white/10 px-2 py-0.5 rounded uppercase tracking-widest">
                  FAM-CIED · FAM-CGM · FAM-BCI extended
                </span>
              </div>
              <h1 className="text-2xl font-serif font-medium text-white mb-1">
                Psychology Medical Code Attestation Chain
              </h1>
              <p className="text-sm text-white/50 leading-relaxed max-w-3xl">
                The first cryptographic chain-of-custody framework binding DSM-5 diagnostic criteria
                → ICD-10-CM codes → CPT billing codes → prior authorizations → claims into a single
                tamper-evident attestation record. Addresses the $7.4B/year improper mental health
                billing problem at its root: unattested code entry.
              </p>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
            {[
              { label: "Inventions",           value: "10",    color: PSY  },
              { label: "GP number range",       value: "#1318–#1327", color: PSY },
              { label: "Improper billing gap",  value: "$7.4B/yr", color: ROS },
              { label: "Chain families covered","value": "4",  color: EME  },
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
        <div className="max-w-5xl mx-auto flex gap-0 overflow-x-auto">
          {TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`px-5 py-3 text-xs font-mono uppercase tracking-widest whitespace-nowrap transition-colors ${
                tab === t.id
                  ? "border-b-2 font-bold"
                  : "text-white/40 hover:text-white/70"
              }`}
              style={tab === t.id ? { borderColor: PSY, color: PSYL } : {}}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      <div className="px-6 py-8 max-w-5xl mx-auto">
        <AnimatePresence mode="wait">
          {tab === "inventions" && (
            <motion.div key="inv" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
              {/* FAM-PSY inventions */}
              <div className="space-y-3">
                {INVENTIONS.map(inv => <InvCard key={inv.gp} inv={inv} />)}
              </div>

              {/* FAM-SFX Vascular Gates */}
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="h-px flex-1" style={{ background: ORA + "30" }} />
                  <div className="flex items-center gap-2 px-3 py-1 rounded-full"
                    style={{ background: ORA + "12", border: `1px solid ${ORA}35` }}>
                    <Activity className="w-3 h-3" style={{ color: ORA }} />
                    <span className="text-[9px] font-mono uppercase tracking-widest font-bold" style={{ color: ORA }}>
                      FAM-SFX · Vascular Gates
                    </span>
                    <span className="text-[9px] font-mono text-white/30">GP-#1330–#1331</span>
                  </div>
                  <div className="h-px flex-1" style={{ background: ORA + "30" }} />
                </div>
                <p className="text-xs text-white/40 leading-relaxed px-1">
                  Two vascular safety gates from FAM-SFX (Sensor Fusion &amp; Clinical Intelligence Chain)
                  that extend the PSY billing attestation pattern to coronary, peripheral-arterial,
                  cerebrovascular, and central-line procedures. Both gates must be satisfied before their
                  respective CPT codes can be released.
                </p>
                {SFX_VASCULAR.map(inv => <InvCard key={inv.gp} inv={inv} />)}
              </div>
            </motion.div>
          )}

          {tab === "dsm-demo" && (
            <motion.div key="dsm" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <DsmDemo />
            </motion.div>
          )}

          {tab === "code-map" && (
            <motion.div key="code" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <CodeRegistry />
            </motion.div>
          )}

          {tab === "chain-flow" && (
            <motion.div key="flow" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
              <p className="text-sm text-white/50 leading-relaxed">
                Every behavioral health encounter passes through this chain before a billing claim
                is submitted. Each receipt node seals the previous one via <code className="font-mono text-violet-300 text-xs">prevTag</code> — 
                breaking any node invalidates all downstream receipts and halts the claim.
                FAM-SFX vascular receipts extend the chain for coronary, peripheral, and central-line encounters.
              </p>

              {/* Flow */}
              <div className="flex flex-col gap-0 max-w-lg">
                {CHAIN_FLOW.map((node, i) => {
                  const prevFamily = i > 0 ? CHAIN_FLOW[i - 1].family : null;
                  const showFamilyHeader = node.family !== prevFamily;
                  return (
                    <div key={node.code}>
                      {showFamilyHeader && (
                        <div className="flex items-center gap-2 mb-2 mt-1">
                          <div className="h-px flex-1" style={{ background: node.color + "30" }} />
                          <span className="text-[9px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-full"
                            style={{ color: node.color, background: node.color + "15", border: `1px solid ${node.color}30` }}>
                            {node.family}
                          </span>
                          <div className="h-px flex-1" style={{ background: node.color + "30" }} />
                        </div>
                      )}
                      <div className="flex items-start gap-3">
                        <div className="flex flex-col items-center">
                          <div className="w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-mono font-bold shrink-0"
                            style={{ background: node.color + "15", border: `1px solid ${node.color}40`, color: node.color }}>
                            {i + 1}
                          </div>
                          {i < CHAIN_FLOW.length - 1 && (
                            <div className="w-px flex-1 my-1 min-h-[28px]"
                              style={{ background: `linear-gradient(to bottom, ${node.color}40, ${CHAIN_FLOW[i+1].color}40)` }} />
                          )}
                        </div>
                        <div className="pb-1 pt-1 flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono font-bold" style={{ color: node.color }}>{node.code}</span>
                            <span className="text-xs text-white/50">{node.label}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Gate rules */}
              <div className="rounded-2xl border border-white/8 bg-white/3 p-5 space-y-3">
                <div className="text-[10px] font-mono uppercase tracking-widest text-white/40">Gate Rules</div>
                {[
                  ["PSYREV-CR is mandatory",    "No billing code from any source — including AI — can be submitted without a licensed clinician's PSYREV-CR."],
                  ["PSYAID-CR cannot bill",      "AI diagnostic suggestions always carry an explicit caveat and cannot produce a claim without PSYREV-CR downstream."],
                  ["Duration enforcement",       "PSYBIL-CR enforces CPT time-based code thresholds at seal time. Mismatch triggers UPCODE-WARN-CR."],
                  ["Record reconciliation gate", "PSYMRR-CR holds the claim if billing codes don't match the clinical note hash. Clinician must explicitly confirm."],
                  ["Appeal anchor",              "PSYCRC-CR bundles the full prior chain as a Merkle root — payer denial contradicting the chain triggers regulatory reporting."],
                  ["SFXPS-CR stenosis gate",     "Governs coronary, peripheral, and cerebrovascular stenosis codes (CPT 93454–93882). AI stenosis classification requires SFXPS-CR before any catheterization or duplex-scan billing code is released."],
                  ["SFXCG-CR cannulation gate",  "Governs central line, PICC, and port insertion codes (CPT 36555–36561). Seals cannulation site, device type, and placement-verification hash — catheter tip position must be attested before procedure code is submitted."],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-start gap-3 text-xs">
                    <span className="font-mono font-bold shrink-0" style={{ color: PSY }}>{k}</span>
                    <span className="text-white/50 leading-relaxed">{v}</span>
                  </div>
                ))}
              </div>

              {/* Honest scope */}
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-5 py-4">
                <div className="flex items-center gap-2 mb-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-[9.5px] font-mono uppercase tracking-widest text-amber-400 font-bold">Honest Scope</span>
                </div>
                <p className="text-xs text-amber-200/60 leading-relaxed">
                  FAM-PSY attests the process, not the clinical accuracy. PSYDIA-CR proves that DSM-5
                  criteria were scored and the derivation rule was applied — it does not validate whether
                  the clinician's symptom observations were correct. Diagnosing is a licensed clinician's
                  professional judgment; the chain governs integrity of the coding and billing process
                  downstream of that judgment. Not a medical device. Not FDA-cleared. Not a substitute
                  for clinical supervision, ethics consultation, or state licensing board requirements.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
