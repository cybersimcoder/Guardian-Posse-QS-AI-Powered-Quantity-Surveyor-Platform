/**
 * FAM-RX — Pharmacy & Prescription Chain
 * Guardian Posse™ · GP-#1338–#1347
 *
 * The prescription-to-dispensing-to-administration chain is the last
 * unattested leg of the clinical workflow. No medication can reach billing
 * without a chain proving who prescribed it, what clinical receipt justified
 * it, that cross-family interactions were checked, and that it was actually
 * dispensed and administered.
 *
 * GP-#1338  RXPX-CR    Prescription Derivation Receipt
 * GP-#1339  RXDDI-CR   Drug-Drug Interaction Check Receipt
 * GP-#1340  RXNDC-CR   NDC Code & Controlled Substance Attestation
 * GP-#1341  RXDIS-CR   Dispensing Attestation
 * GP-#1342  RXADM-CR   Administration Closure Receipt
 * GP-#1343  RXREF-CR   Refill Authorization Chain
 * GP-#1344  RXPA-CR    Pharmacy Benefit Prior Authorization
 * GP-#1345  RXPBM-CR   PBM Adjudication Integrity Receipt
 * GP-#1346  RXCRC-CR   Claims Rejection & Appeal Chain
 * GP-#1347  RXSD-CR    Prescription Sovereignty Declaration
 */
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Pill, ShieldCheck, AlertTriangle, CheckCircle2, RefreshCw,
  ChevronDown, ChevronUp, Lock, FileText, BarChart3, Scale,
} from "lucide-react";

const TEA  = "#14b8a6";
const TEAL = "#5eead4";
const ROS  = "#fb7185";
const EME  = "#34d399";
const ORA  = "#f97316";
const VIO  = "#a78bfa";
const AMB  = "#f59e0b";

function hash16(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return Math.abs(h).toString(16).padStart(16, "0");
}

const FAMILY_COLOR: Record<string, string> = {
  CIED: ROS, CGM: EME, BCI: "#06b6d4", PSY: VIO, SFX: ORA,
};
const TAG_STYLE: Record<string, string> = {
  novel:      "text-teal-300 border-teal-500/40 bg-teal-500/10",
  safety:     "text-rose-300 border-rose-500/40 bg-rose-500/10",
  compliance: "text-amber-300 border-amber-500/40 bg-amber-500/10",
  core:       "text-cyan-300 border-cyan-500/40 bg-cyan-500/10",
};

interface Inv {
  gp: string; code: string; title: string;
  gap: string; chain: string; std: string;
  tag: "core" | "novel" | "safety" | "compliance";
  families: string[];
  icon: React.ReactNode;
}

const INVS: Inv[] = [
  {
    gp: "GP-#1338", code: "RXPX-CR", title: "Prescription Derivation Receipt",
    tag: "novel", families: ["CIED","CGM","BCI","PSY"],
    icon: <Pill className="w-4 h-4" />,
    gap: "A prescription is a clinical assertion — 'this medication is indicated for this patient' — but the prescription itself is never cryptographically bound to the clinical receipt that justified it. An insulin prescription cannot be proven to derive from an attested CGMCA-CR glucose reading. A benzodiazepine prescription cannot be proven to derive from an attested PSYDIA-CR anxiety diagnosis. A beta-blocker prescription cannot be proven to derive from an attested CIEDTB-CR arrhythmia detection. Prescriptions are entered freeform into EHR systems with no chain linking them to the clinical evidence that warranted them — the entire pharmacological arm of clinical care is evidence-free.",
    chain: "RXPX-CR is the prescription derivation receipt. Seals (prescriber_npi_hash, patient_id_hash, drug_ndc, indication_receipt_ref, indication_type:CIEDTB-CR|CGMCA-CR|BCIST-CR|PSYDIA-CR|SFXPS-CR|other, dose_mg, route, frequency, quantity_dispensed, refills_authorized, dea_schedule:I-V|non-scheduled, clinical_urgency:routine|urgent|stat, prevRxpxTag). The indication_receipt_ref is mandatory — a prescription without a traceable clinical receipt cannot seal. For multi-indication drugs (e.g. a beta-blocker for both arrhythmia and hypertension), multiple indication_receipt_refs are chained. Schedule II prescriptions require an additional RXNDC-CR before RXDIS-CR can proceed.",
    std: "DEA 21 CFR §1306 · FDA medication guide requirements · CMS Part D prescriber enrollment · HL7 FHIR R4 MedicationRequest · NCPDP SCRIPT Standard 2017071 · HIPAA §164.514 · PDMP requirements 21 USC §873",
  },
  {
    gp: "GP-#1339", code: "RXDDI-CR", title: "Drug-Drug Interaction Check Receipt",
    tag: "safety", families: ["CIED","CGM","BCI","PSY","SFX"],
    icon: <AlertTriangle className="w-4 h-4" />,
    gap: "A multi-family GP patient — a diabetic with a pacemaker, a BCI implant, and an anxiety disorder — is on insulin, cardiac medication, anti-epileptics, and an SSRI simultaneously. Drug-drug interaction checking exists in pharmacy systems but (1) operates on the pharmacy's known medication list, not on attested cross-system clinical receipts, and (2) produces no receipt proving it was run, what interaction database version was used, or what the result was. The most dangerous interactions are cross-specialty: no standard creates an attested multi-specialty interaction check.",
    chain: "RXDDI-CR is run before RXDIS-CR can seal — dispensing cannot proceed without a passing interaction check receipt. Seals (patient_id_hash, new_drug_ndc, active_medication_receipt_refs[], interaction_db_version, interaction_db_hash, cross_family_profiles_checked[], interactions_found[], severity_worst:none|minor|moderate|major|contraindicated, result:PASS|WARN|BLOCK, override_clinician_npi_hash, prevRxddiTag). A BLOCK result prevents RXDIS-CR from sealing — a contraindicated dispensing attempt produces DISPENSING-BLOCKED-CR. A WARN result requires a prescribing clinician override receipt. The interaction check consults all active_medication_receipt_refs from all families.",
    std: "FDA Drug Interaction Labeling guidance (2020) · NDF-RT · DrugBank interaction classification · CMS CoP §482.25(b)(4) · Joint Commission MM.01.01.03 · APhA drug interaction guidelines · ASHP medication management standards",
  },
  {
    gp: "GP-#1340", code: "RXNDC-CR", title: "NDC Code & Controlled Substance Attestation",
    tag: "compliance", families: ["CGM","PSY"],
    icon: <Lock className="w-4 h-4" />,
    gap: "National Drug Codes (NDC) in prescriptions and dispensing records are never attested as matching the actual physical drug dispensed. For Schedule II–V controlled substances (opioids, benzodiazepines, stimulants), this gap enables substitution, diversion, and fraudulent billing at scale. DEA PDMP reporting requires NDC accuracy but does not cryptographically attest it.",
    chain: "RXNDC-CR seals (ndc_prescribed, ndc_dispensed, ndc_match_result:exact|therapeutic_equivalent|generic_substitution|MISMATCH, manufacturer_dea_registration_hash, lot_number_hash, expiration_date, dea_schedule_confirmed, pdmp_report_hash, pharmacist_npi_hash, prevRxndcTag). For Schedule II–V substances, RXNDC-CR must be issued before RXDIS-CR. An NDC mismatch that isn't a therapeutic equivalent produces NDC-MISMATCH-CR and blocks dispensing until the prescriber confirms the substitution. The lot_number_hash enables post-dispensing recall matching without revealing the full patient record.",
    std: "DEA 21 CFR §1304 · PDMP requirements 21 USC §873 · FDA NDC directory 21 CFR §207 · CMS Part D drug coding · NABP · USP <795>/<797> · State PDMP interoperability (PMIX/NIEM) · 21st Century Cures Act controlled substance reporting",
  },
  {
    gp: "GP-#1341", code: "RXDIS-CR", title: "Dispensing Attestation",
    tag: "compliance", families: ["CIED","CGM","BCI","PSY"],
    icon: <FileText className="w-4 h-4" />,
    gap: "The prescribing event and the billing event are connected in pharmacy systems but the physical dispensing event is never independently attested. A billing claim can be submitted for a medication that was never dispensed (phantom billing). A medication can be dispensed to the wrong patient if the dispensing event isn't bound to the prescription chain. These are the two largest fraud categories in the $500B/year US pharmacy benefit system.",
    chain: "RXDIS-CR seals at the moment of physical dispensing: (rxpx_receipt_ref, rxddi_receipt_ref, rxndc_receipt_ref, dispensing_pharmacist_npi_hash, dispensing_pharmacy_ncpdp_id_hash, dispensing_timestamp_ns, quantity_actually_dispensed, lot_number_hash, expiration_date, patient_id_verified_method:photo_id|biometric|dob, counseling_offered, prevRxdisTag). All three upstream receipts must be valid for RXDIS-CR to seal. The quantity_actually_dispensed must match the quantity in RXPX-CR. Phantom billing (RXPBM-CR submitted without a valid RXDIS-CR) is structurally impossible.",
    std: "NABP dispensing standards · CMS Part D dispensing records requirements · USP <1>, <795>, <797> · HIPAA §164.530 · OIG Compliance Program Guidance for Pharmacies · CMS Part D final rule 42 CFR §423 · NCPDP SCRIPT eRx standards",
  },
  {
    gp: "GP-#1342", code: "RXADM-CR", title: "Administration Closure Receipt",
    tag: "safety", families: ["CIED","CGM","BCI","PSY","SFX"],
    icon: <CheckCircle2 className="w-4 h-4" />,
    gap: "For inpatient and infusion medications, the dispensing event doesn't close the loop: the medication must still be administered to the correct patient. Inpatient medication administration errors cause approximately 1.5 million preventable adverse drug events annually in the US. Administration records exist in MAR (Medication Administration Records) but are not cryptographically bound to the dispensing receipt or the original prescription receipt.",
    chain: "RXADM-CR seals at administration: (rxdis_receipt_ref, administering_clinician_npi_hash, patient_biometric_verify_hash, administration_timestamp_ns, route_confirmed, dose_confirmed, rate_confirmed_if_infusion, patient_response_observation_hash, witnessing_clinician_npi_hash_if_required, prevRxadmTag). For high-alert medications (insulin, anticoagulants, concentrated electrolytes — all relevant to CGM/CIED/BCI patients), a witnessing clinician's CO-ADMINISTRATION-CR co-signs the RXADM-CR. For infusions, SFXRT-CR monitoring continuity is co-referenced — the infusion monitoring chain is attested alongside the administration receipt.",
    std: "Joint Commission NPSG.03.04.01 · ISMP High-Alert Medications guidelines · CMS CoP §482.24(c)(2)(viii) · ASHP guidelines on preventing medication errors · IHE PCC Medication Administration Document · HL7 FHIR R4 MedicationAdministration",
  },
  {
    gp: "GP-#1343", code: "RXREF-CR", title: "Refill Authorization Chain",
    tag: "compliance", families: ["CGM","PSY","CIED"],
    icon: <RefreshCw className="w-4 h-4" />,
    gap: "Medication refills for chronic conditions (insulin for CGM, antiarrhythmics for CIED, psychiatric medications for PSY) are authorized through refill systems disconnected from clinical receipt chains. A refill authorization proves only that the original prescription had refills remaining, not that the patient still clinically requires the medication or that the dosage is still appropriate. Automatic refill programs generate hundreds of millions of prescriptions per year based on prior authorization alone.",
    chain: "RXREF-CR seals (original_rxpx_ref, refill_number, refill_authorized_by_npi_hash, current_clinical_receipt_ref, current_clinical_receipt_type, dose_change_from_original, reason_for_dose_change, new_interaction_check_ref, therapy_review_performed, therapy_review_findings_hash, prevRxrefTag). The current_clinical_receipt_ref is mandatory — a refill of insulin must reference a current CGMCA-CR; a refill of an antipsychotic must reference a current PSYDIA-CR. For chronic medications after 12 months, a therapy_review_performed flag triggers THERAPY-REVIEW-REQUIRED-CR if the review hasn't occurred.",
    std: "CMS Part D MTM requirements · FDA refill regulations 21 CFR §1306.22 · DEA refill restrictions (Schedule III-V) · NCPDP SCRIPT refill request/response · APhA MTM framework · URAC PBM standards",
  },
  {
    gp: "GP-#1344", code: "RXPA-CR", title: "Pharmacy Benefit Prior Authorization",
    tag: "compliance", families: ["CGM","PSY","CIED","BCI"],
    icon: <FileText className="w-4 h-4" />,
    gap: "Pharmacy benefit prior authorization requires clinical documentation but the submission is entirely manual — a clinical staff member enters free text into a payer portal. The payer's approval decision is based on criteria that are not publicly auditable. Denials are not required to cite specific clinical evidence contradicting the submission. The gap is structurally identical to the PSY PSYPA-CR insurance PA gap but for medications.",
    chain: "RXPA-CR bundles the clinical receipt chain into a Merkle root for PA submission. Seals (drug_ndc, formulary_exception_reason, clinical_evidence_receipts[], merkle_root_of_evidence, payer_plan_id_hash, pa_decision:approved|denied|partial|pending, pa_decision_timestamp, denial_reason_code, appeal_window_days, prevRxpaTag). The merkle_root bundles RXPX-CR + RXDDI-CR + indication_receipt_ref — the payer verifies clinical evidence was submitted without seeing raw patient data. A denial contradicting an attested chain (e.g., denying insulin for an attested CGMCA-CR severe hyperglycemia) produces DENIAL-CHAIN-CONTRADICTION-CR.",
    std: "AMA Prior Authorization Reform · CMS Prior Authorization Rule CMS-0057-F 2024 · HIPAA X12 278 · No Surprises Act §109 · CMS Interoperability Final Rule HL7 FHIR R4 PA · NCQA PA standards",
  },
  {
    gp: "GP-#1345", code: "RXPBM-CR", title: "PBM Adjudication Integrity Receipt",
    tag: "novel", families: ["CGM","PSY","CIED"],
    icon: <BarChart3 className="w-4 h-4" />,
    gap: "Pharmacy Benefit Managers process 78% of US prescription claims, applying formulary tiers, copay structures, rebate offsets, and spread pricing — all through opaque proprietary algorithms. A patient's out-of-pocket cost for the same drug can differ by 400% based on PBM adjudication decisions that are entirely unauditable. The FTC 2024 PBM report identified that spread pricing and clawback practices cost patients and plan sponsors $7.3B in 2023 alone.",
    chain: "RXPBM-CR is the first standard that cryptographically attests PBM adjudication logic. Seals (rxdis_receipt_ref, payer_plan_id_hash, pbm_processor_id_hash, formulary_version_hash, tier_assigned, copay_applied, pbm_reimbursement_to_pharmacy, patient_cost_share, spread_amount_if_applicable, rebate_contract_hash, adjudication_algorithm_version_hash, prevRxpbmTag). The formulary_version_hash proves which formulary version produced the tier assignment. The spread_amount_if_applicable is required — spread pricing must be disclosed at adjudication time, not hidden in batch settlements. A RXPBM-CR not matching the patient's expected EOB cost triggers COST-DISCREPANCY-CR.",
    std: "FTC Pharmacy Benefit Managers Report 2024 · NCPDP D.0 claim standard · CMS Part D DIR reporting · No Surprises Act §109 formulary transparency · APhA PBM transparency model legislation · ERISA §502(a) · CMS Transparency in Coverage machine-readable file requirements",
  },
  {
    gp: "GP-#1346", code: "RXCRC-CR", title: "Claims Rejection & Appeal Chain",
    tag: "novel", families: ["CGM","PSY","CIED","BCI"],
    icon: <Scale className="w-4 h-4" />,
    gap: "Pharmacy claims are rejected at rates up to 30% for specialty medications. The appeal process requires assembling clinical documentation from multiple systems with no common audit format. The structural flaw is identical to PSYCRC-CR: the plan bears no liability for denying a claim with verifiable clinical support because the patient cannot efficiently demonstrate the full chain. 80% of rejected specialty claims are never appealed.",
    chain: "RXCRC-CR packages the full chain as a machine-verifiable Merkle root for appeal. Seals (rxpbm_receipt_ref, rejection_reason_code, clinical_chain_merkle_root, chain_includes[rxpx, rxddi, rxndc, rxdis, rxpa, rxpbm], appeal_filed_by_npi_hash, appeal_timestamp, payer_response, payer_response_contradicts_chain, regulatory_flag_triggered, prevRxcrcTag). A payer denial that contradicts the clinical_chain_merkle_root (e.g., denying insulin as 'not medically necessary' when the chain includes a CGMCA-CR HbA1c > 10) produces DENIAL-CHAIN-CONTRADICTION-CR — triggering reporting to state insurance commissioner APIs and CMS Part D compliance.",
    std: "CMS Part D coverage determination appeals 42 CFR §423.580 · ERISA §503 · ACA §2719 · No Surprises Act independent dispute resolution · NCPDP Telecommunication Standard reject reason codes · CMS Part D IRE process",
  },
  {
    gp: "GP-#1347", code: "RXSD-CR", title: "Prescription Sovereignty Declaration",
    tag: "core", families: ["CIED","CGM","BCI","PSY","SFX"],
    icon: <ShieldCheck className="w-4 h-4" />,
    gap: "A patient managed across FAM-CIED, FAM-CGM, FAM-BCI, and FAM-PSY is on multiple concurrent medication regimens prescribed by different specialists, filled at potentially different pharmacies, adjudicated by potentially different PBMs. No standard provides a patient-portable root that ties every prescription derivation, interaction check, dispensing event, administration closure, refill authorization, PA bundle, and PBM adjudication into a single auditable chain.",
    chain: "RXSD-CR anchors the full prescription chain across all medications in an episode of care. Seals a Merkle root over (all RXPX-CR.chainHeads[], all RXDDI-CR.chainHeads[], all RXDIS-CR.chainHeads[], all RXADM-CR.chainHeads[]) with tri-signature: (1) prescribing clinician institution, (2) dispensing pharmacy NCPDP ID hash, (3) Guardian Posse chain authority. Patient-portable: HL7 FHIR R4 export bundles it as a DocumentReference for care transition. For GP multi-family patients, the RXSD-CR cross-references SFXSD-CR and PSYSD-CR chain heads — a single root anchors the entire clinical + medication + monitoring chain.",
    std: "21st Century Cures Act patient data rights · HIPAA Right of Access 45 CFR §164.524 · HL7 FHIR R4 MedicationStatement + DocumentReference · ONC USCDI v4 · CMS Blue Button 2.0 · DEA PDMP patient access · NCPDP SCRIPT patient medication record",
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
          style={{ background: "rgba(20,184,166,0.12)", border: "1px solid rgba(20,184,166,0.28)", color: TEA }}>
          {inv.icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center flex-wrap gap-2 mb-1">
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest" style={{ color: TEA }}>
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
                <span key={f} className="text-[8px] font-mono px-1.5 py-0.5 rounded-sm border"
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
              <div>
                <div className="text-[9.5px] font-mono uppercase tracking-widest text-rose-400 mb-1.5 flex items-center gap-1.5">
                  <AlertTriangle className="w-3 h-3" /> Gap this addresses
                </div>
                <p className="text-sm text-white/60 leading-relaxed">{inv.gap}</p>
              </div>
              <div>
                <div className="text-[9.5px] font-mono uppercase tracking-widest mb-1.5 flex items-center gap-1.5" style={{ color: TEA }}>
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

// ── DDI Demo ───────────────────────────────────────────────────────────────────
const PROFILES = [
  {
    id: "cgm-psy", label: "Diabetic + Anxiety",
    families: ["CGM", "PSY"],
    meds: [
      { name: "Metformin 1000mg",  family: "CGM", receipt: "CGMCA-CR" },
      { name: "Glipizide 10mg",    family: "CGM", receipt: "CGMCA-CR" },
      { name: "Sertraline 100mg",  family: "PSY", receipt: "PSYDIA-CR" },
      { name: "Clonazepam 0.5mg",  family: "PSY", receipt: "PSYREV-CR" },
    ],
    interactions: [
      { pair: "Glipizide + Sertraline",         sev: "moderate", detail: "SSRIs may enhance hypoglycemic effect — glucose monitoring required" },
      { pair: "Clonazepam + diabetes fall risk", sev: "warn",     detail: "Benzo + diabetes: increased injury risk during hypoglycemia" },
    ],
    result: "WARN",
  },
  {
    id: "cied-psy", label: "Cardiac + Psychiatric",
    families: ["CIED", "PSY"],
    meds: [
      { name: "Metoprolol 50mg",   family: "CIED", receipt: "CIEDTB-CR" },
      { name: "Warfarin 5mg",      family: "CIED", receipt: "CIEDTB-CR" },
      { name: "Haloperidol 5mg",   family: "PSY",  receipt: "PSYDIA-CR" },
      { name: "Amitriptyline 25mg",family: "PSY",  receipt: "PSYDIA-CR" },
    ],
    interactions: [
      { pair: "Haloperidol + QTc prolongation",  sev: "major",    detail: "Haloperidol prolongs QTc — CIEDTB-CR shows borderline QTc; CONTRAINDICATED with class III antiarrhythmics" },
      { pair: "Amitriptyline + Warfarin",         sev: "moderate", detail: "TCAs can increase warfarin effect — INR monitoring required" },
      { pair: "Metoprolol + Amitriptyline",       sev: "moderate", detail: "TCA may reduce metoprolol efficacy" },
    ],
    result: "BLOCK",
  },
  {
    id: "bci-cied", label: "Neural Implant + Cardiac",
    families: ["BCI", "CIED"],
    meds: [
      { name: "Levetiracetam 500mg", family: "BCI",  receipt: "BCIST-CR" },
      { name: "Aspirin 81mg",        family: "CIED", receipt: "CIEDTB-CR" },
      { name: "Clopidogrel 75mg",    family: "CIED", receipt: "CIEDTB-CR" },
      { name: "Dexamethasone 4mg",   family: "BCI",  receipt: "BCISC-CR" },
    ],
    interactions: [
      { pair: "Levetiracetam + CNS effects",  sev: "minor",    detail: "Additive CNS depression possible — monitor" },
      { pair: "Dexamethasone + Clopidogrel",  sev: "moderate", detail: "Corticosteroids may reduce antiplatelet effect — peri-surgical risk" },
    ],
    result: "WARN",
  },
];

const SEV_COLOR: Record<string, string> = { major: ROS, moderate: AMB, minor: "#9ca3af", warn: AMB };
const RES_COLOR: Record<string, string>  = { PASS: EME, WARN: AMB, BLOCK: ROS };

function DdiDemo() {
  const [profileId, setProfileId] = useState(PROFILES[0].id);
  const [running, setRunning] = useState(false);
  const [receipt, setReceipt] = useState<null | { p: typeof PROFILES[0]; hash: string }>(null);
  const profile = PROFILES.find(p => p.id === profileId)!;

  function runCheck() {
    setRunning(true); setReceipt(null);
    setTimeout(() => {
      setReceipt({ p: profile, hash: hash16(profile.id + JSON.stringify(profile.meds)) });
      setRunning(false);
    }, 900);
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-white/50 leading-relaxed">
        Select a multi-family patient profile. RXDDI-CR checks all active medications
        across family boundaries — dispensing is blocked until the result is attested.
      </p>
      <div className="flex flex-wrap gap-2">
        {PROFILES.map(p => (
          <button key={p.id} type="button"
            onClick={() => { setProfileId(p.id); setReceipt(null); }}
            className="px-3 py-2 rounded-xl text-xs font-mono transition-all"
            style={{
              background: profileId === p.id ? "rgba(20,184,166,0.15)" : "rgba(255,255,255,0.04)",
              border: `1px solid ${profileId === p.id ? TEA + "50" : "rgba(255,255,255,0.1)"}`,
              color: profileId === p.id ? TEAL : "#9ca3af",
            }}>
            {p.label}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-white/8 bg-white/3 p-4">
        <div className="text-[9.5px] font-mono uppercase tracking-widest text-white/30 mb-3">Active medications (attested)</div>
        <div className="grid gap-2 sm:grid-cols-2">
          {profile.meds.map(m => (
            <div key={m.name} className="flex items-center gap-2.5 text-xs font-mono">
              <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: FAMILY_COLOR[m.family] }} />
              <span className="text-white/70">{m.name}</span>
              <span className="text-white/30 ml-auto shrink-0">← {m.receipt}</span>
            </div>
          ))}
        </div>
      </div>

      <button type="button" onClick={runCheck} disabled={running}
        className="w-full py-3.5 rounded-xl font-mono font-bold text-sm flex items-center justify-center gap-2 transition-all hover:-translate-y-0.5 disabled:opacity-40"
        style={{ background: "rgba(20,184,166,0.12)", border: "1px solid rgba(20,184,166,0.35)", color: TEAL }}>
        {running
          ? <><RefreshCw className="w-4 h-4 animate-spin" /> Running interaction check…</>
          : <><AlertTriangle className="w-4 h-4" /> Run RXDDI-CR — check all cross-family interactions →</>}
      </button>

      <AnimatePresence>
        {receipt && (
          <motion.div key={receipt.p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className="space-y-3">
            {receipt.p.interactions.map(ix => (
              <div key={ix.pair} className="rounded-xl border px-4 py-3"
                style={{ borderColor: SEV_COLOR[ix.sev] + "40", background: SEV_COLOR[ix.sev] + "10" }}>
                <div className="text-xs font-mono font-bold mb-1" style={{ color: SEV_COLOR[ix.sev] }}>
                  {ix.sev.toUpperCase()} — {ix.pair}
                </div>
                <p className="text-[11px] font-mono text-white/50">{ix.detail}</p>
              </div>
            ))}
            <div className="rounded-xl border p-4 space-y-2"
              style={{ borderColor: RES_COLOR[receipt.p.result] + "40", background: RES_COLOR[receipt.p.result] + "08" }}>
              <div className="text-sm font-bold mb-2" style={{ color: RES_COLOR[receipt.p.result] }}>
                RXDDI-CR sealed — {receipt.p.result}
              </div>
              {[
                ["Receipt hash",       receipt.hash.slice(0,24) + "…"],
                ["Families checked",   receipt.p.families.join(", ")],
                ["Interactions found", receipt.p.interactions.length.toString()],
                ["Severity worst",     receipt.p.interactions[0]?.sev ?? "none"],
                ["Dispensing gate",    receipt.p.result === "BLOCK" ? "🔴 BLOCKED" : receipt.p.result === "WARN" ? "🟡 REQUIRES OVERRIDE" : "🟢 CLEARED"],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center gap-3 text-[10px] font-mono">
                  <span className="text-white/30 w-36 shrink-0">{k}</span>
                  <span style={{ color: TEAL }}>{v}</span>
                </div>
              ))}
            </div>
            {receipt.p.result === "BLOCK" && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/8 px-4 py-3">
                <div className="text-rose-400 text-xs font-mono font-bold mb-1">DISPENSING-BLOCKED-CR issued</div>
                <p className="text-[11px] font-mono text-rose-400/60 leading-relaxed">
                  Dispensing is cryptographically blocked. RXDIS-CR cannot seal until the prescribing clinician
                  issues a contraindication-override receipt or modifies the prescription.
                </p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Chain flow tab ─────────────────────────────────────────────────────────────
const CHAIN_STEPS = [
  { code: "RXPX-CR",  label: "Prescription Derivation",    desc: "Rx order → attested clinical receipt (CGMCA-CR / PSYDIA-CR / CIEDTB-CR…)",      color: TEA },
  { code: "RXDDI-CR", label: "Drug-Drug Interaction Check", desc: "Cross-family interaction check; BLOCK halts chain until clinician overrides",   color: AMB },
  { code: "RXNDC-CR", label: "NDC & Controlled Substance",  desc: "Lot + NDC match + DEA schedule + PDMP attestation",                            color: VIO },
  { code: "RXDIS-CR", label: "Dispensing Attestation",      desc: "Pharmacist NPI + physical dispensing event + patient identity verified",        color: TEA },
  { code: "RXADM-CR", label: "Administration Closure",      desc: "5 Rights attested at bedside; co-sig mandatory for high-alert medications",     color: EME },
  { code: "RXPA-CR",  label: "Prior Authorization",         desc: "Merkle bundle → payer; denial contradicting chain → DENIAL-CHAIN-CONTRADICTION-CR", color: ORA },
  { code: "RXPBM-CR", label: "PBM Adjudication",            desc: "Formulary version hash + spread amount disclosed at adjudication time",         color: AMB },
  { code: "RXCRC-CR", label: "Claims Appeal Chain",         desc: "Full chain Merkle root for appeal; plan denial vs. attested chain → regulatory flag", color: ROS },
  { code: "RXSD-CR",  label: "Sovereignty Declaration",     desc: "Patient-portable root across all medications + cross-ref SFXSD-CR, PSYSD-CR",  color: TEA },
];

// ── Main ───────────────────────────────────────────────────────────────────────
type TabId = "inventions" | "ddi" | "chain";

export default function RxChain() {
  const [tab, setTab] = useState<TabId>("inventions");
  return (
    <div className="min-h-screen" style={{ background: "#030d1c", color: "#fff" }}>
      {/* Header */}
      <div className="border-b border-white/8 px-6 py-5"
        style={{ background: "linear-gradient(135deg,rgba(20,184,166,0.07) 0%,transparent 60%)" }}>
        <div className="max-w-5xl mx-auto">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 text-2xl"
              style={{ background: "rgba(20,184,166,0.12)", border: "1px solid rgba(20,184,166,0.3)" }}>
              💊
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center flex-wrap gap-3 mb-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-widest" style={{ color: TEA }}>
                  FAM-RX · GP-#1338–#1347
                </span>
                <span className="text-[9px] font-mono border px-2 py-0.5 rounded uppercase"
                  style={{ color: TEA, borderColor: TEA + "40", background: TEA + "10" }}>
                  10 inventions filed
                </span>
                {(["CIED","CGM","BCI","PSY","SFX"] as const).map(f => (
                  <span key={f} className="text-[9px] font-mono border px-1.5 py-0.5 rounded"
                    style={{ color: FAMILY_COLOR[f], borderColor: FAMILY_COLOR[f] + "30", background: FAMILY_COLOR[f] + "08" }}>
                    FAM-{f}
                  </span>
                ))}
              </div>
              <h1 className="text-2xl font-serif font-medium text-white mb-1">
                Pharmacy &amp; Prescription Chain
              </h1>
              <p className="text-sm text-white/50 leading-relaxed max-w-3xl">
                The prescription-to-dispensing-to-administration chain is the last
                unattested leg of the clinical workflow. FAM-RX closes the loop:
                no medication can reach billing without a chain proving who prescribed
                it, what clinical receipt justified it, that cross-family interactions
                were checked, and that it was actually dispensed and administered.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
            {[
              { label: "Inventions",            value: "10",    color: TEA },
              { label: "GP range",              value: "#1338–#1347", color: TEA },
              { label: "Families integrated",   value: "5",     color: ORA },
              { label: "US pharmacy spend",     value: "$500B+", color: ROS },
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
          {(["inventions","ddi","chain"] as const).map(t => {
            const labels: Record<string,string> = { inventions: "10 Inventions", ddi: "DDI Check Demo", chain: "Prescription Chain" };
            return (
              <button key={t} type="button" onClick={() => setTab(t)}
                className={`px-5 py-3 text-xs font-mono uppercase tracking-widest whitespace-nowrap transition-colors ${
                  tab === t ? "border-b-2 font-bold" : "text-white/40 hover:text-white/70"
                }`}
                style={tab === t ? { borderColor: TEA, color: TEAL } : {}}>
                {labels[t]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Body */}
      <div className="px-6 py-8 max-w-5xl mx-auto">
        <AnimatePresence mode="wait">
          {tab === "inventions" && (
            <motion.div key="inv" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3">
              {INVS.map(inv => <InvCard key={inv.gp} inv={inv} />)}
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-5 py-4 mt-2">
                <div className="text-[9.5px] font-mono uppercase tracking-widest text-amber-400 font-bold mb-2">
                  ⚠ Honest Scope
                </div>
                <p className="text-xs text-amber-200/60 leading-relaxed">
                  FAM-RX attests the prescription chain and data provenance — it does not
                  replace clinical judgment, pharmacist professional review, or state
                  licensing requirements. RXDDI-CR proves an interaction check was run
                  against an attested medication list; it does not guarantee clinical
                  completeness or substitute for pharmacist counseling. Not a medical
                  device. Not FDA-cleared.
                </p>
              </div>
            </motion.div>
          )}
          {tab === "ddi" && (
            <motion.div key="ddi" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <DdiDemo />
            </motion.div>
          )}
          {tab === "chain" && (
            <motion.div key="chain" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
              <p className="text-sm text-white/50 leading-relaxed">
                The complete prescription chain — every gate must seal in order. No gate
                can be skipped; a BLOCK at any gate prevents the chain from advancing to billing.
              </p>
              {CHAIN_STEPS.map((step, i) => (
                <div key={step.code} className="flex items-start gap-3">
                  <div className="flex flex-col items-center">
                    <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-mono font-bold shrink-0"
                      style={{ background: step.color + "15", border: `1px solid ${step.color}40`, color: step.color }}>
                      {i + 1}
                    </div>
                    {i < CHAIN_STEPS.length - 1 && (
                      <div className="w-px h-8 my-1" style={{ background: step.color + "30" }} />
                    )}
                  </div>
                  <div className="pt-1 pb-2 flex-1">
                    <div className="text-xs font-mono font-bold" style={{ color: step.color }}>
                      {step.code} · {step.label}
                    </div>
                    <div className="text-[10px] font-mono text-white/40 mt-0.5">{step.desc}</div>
                  </div>
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
